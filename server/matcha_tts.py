"""Local Chinese narration: Matcha (zh-baker) + Vocos, via sherpa-onnx. Offline, no cloud."""
import sys, os, json, tempfile, re
import numpy as np
import soundfile as sf
import sherpa_onnx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'models', 'matcha-icefall-zh-baker')
VOC = os.path.join(ROOT, 'models', 'vocos.onnx')

# 带声调的单韵母：词表里没有 a3/a4、o3/o4；i/u/ü 写成 yi/wu/yu。
# 派生词表仍保留声调字母→音素，供四声 à/ò 等无同调汉字的情况使用。
TONE_FINAL_LEXICON = []
for _grp, _ph in [('āáǎà', 'a'), ('ōóǒò', 'o'), ('ēéěè', 'e'), ('īíǐì', 'yi'), ('ūúǔù', 'wu'), ('ǖǘǚǜ', 'yu')]:
    for _k, _ch in enumerate(_grp, start=1):
        TONE_FINAL_LEXICON.append((_ch, _ph + str(_k)))
TONE_FINALS = {ch for ch, _ in TONE_FINAL_LEXICON}

# 第三声单韵母：本模型直接读 a3/o3 或多数三声汉字时常变成半三声（只降不升）。
# 规范化时换成韵母接近的汉字，合成后再把基频改成「以」那种先降后升。
TONE3_FINALS = set('ǎǒěǐǔǚ')
TONE3_SAY = {
    'ǎ': '阿',  # 无 a3 汉字；用 a1「阿」再改基频
    'ǒ': '噢',
    'ě': '妸',  # e1，时长更稳，再改成第三声基频
    'ǐ': '以',  # 本身就能读出完整第三声，改基频仍保持降升
    'ǔ': '舞',
    'ǚ': '雨',
}

# 全部带调单韵母的朗读用字（第三声见上；à/ò 无同调汉字，保留字母走派生词表）
TONE_FINAL_SAY = {
    'ā': '阿', 'á': '嗄', 'ǎ': '阿', 'à': 'à',
    'ō': '噢', 'ó': '哦', 'ǒ': '噢', 'ò': 'ò',
    'ē': '妸', 'é': '俄', 'ě': '妸', 'è': '鄂',
    'ī': '一', 'í': '宜', 'ǐ': '以', 'ì': '意',
    'ū': '屋', 'ú': '无', 'ǔ': '舞', 'ù': '物',
    'ǖ': '淤', 'ǘ': '于', 'ǚ': '雨', 'ǜ': '欲',
}

def lexicon_path():
    src = os.path.join(D, 'lexicon.txt')
    dst_dir = os.path.join(ROOT, 'data', 'matcha')
    dst = os.path.join(dst_dir, 'lexicon.txt')
    try:
        os.makedirs(dst_dir, exist_ok=True)
        extra = ''.join(c + ' ' + p + '\n' for c, p in TONE_FINAL_LEXICON)
        stale = (not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src)
                 or open(dst, encoding='utf8').read()[-len(extra):] != extra)
        if stale:
            with open(src, encoding='utf8') as f:
                base = f.read()
            with open(dst, 'w', encoding='utf8') as f:
                f.write(base.rstrip('\n') + '\n' + extra)
        return dst
    except OSError:
        return src


# 朗读文本规范化：画面上的拼音字母和声调符号本模型读不出（会被跳过），朗读时换成对应的呼读音汉字。
PINYIN_SAY = {
    'b': '玻', 'p': '坡', 'm': '摸', 'f': '佛', 'd': '得', 't': '特', 'n': '讷', 'l': '勒',
    'g': '哥', 'k': '科', 'h': '喝', 'j': '鸡', 'q': '欺', 'x': '希',
    'zh': '知', 'ch': '蚩', 'sh': '诗', 'r': '日', 'z': '资', 'c': '雌', 's': '思', 'y': '衣', 'w': '乌',
    'a': '啊', 'o': '喔', 'e': '鹅', 'i': '衣', 'u': '乌', 'ü': '迂', 'v': '迂',
    'ai': '哀', 'ei': '诶', 'ui': '威', 'ao': '熬', 'ou': '欧', 'iu': '优',
    'ie': '耶', 'üe': '约', 've': '约', 'er': '儿',
    'an': '安', 'en': '恩', 'in': '因', 'un': '温', 'ün': '晕', 'vn': '晕',
    'ang': '昂', 'eng': '亨的韵母', 'ing': '英', 'ong': '轰的韵母',
}
TONE = str.maketrans('āáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ', 'aaaaooooeeeeiiiiuuuuüüüü')

TONE_MARKS = {}
for _base, _grp in [('a', 'āáǎà'), ('o', 'ōóǒò'), ('e', 'ēéěè'), ('i', 'īíǐì'), ('u', 'ūúǔù'), ('ü', 'ǖǘǚǜ')]:
    for _t, _ch in enumerate(_grp, start=1):
        TONE_MARKS[_ch] = (_base, _t)

_SYL_CHAR = None

def syllable_char_map():
    """pinyin(numbered, e.g. ba1) -> most frequent single Han character with that exact reading and tone.
    Built from the local Matcha lexicon plus jieba word frequencies shipped with the model."""
    global _SYL_CHAR
    if _SYL_CHAR is not None:
        return _SYL_CHAR
    lex = {}
    try:
        for line in open(os.path.join(D, 'lexicon.txt'), encoding='utf8'):
            parts = line.split()
            if len(parts) == 2 and len(parts[0]) == 1 and parts[1][-1:].isdigit():
                lex.setdefault(parts[0], parts[1].lower())
    except OSError:
        pass
    freq = {}
    try:
        for line in open(os.path.join(D, 'dict', 'jieba.dict.utf8'), encoding='utf8', errors='ignore'):
            parts = line.split()
            if len(parts) >= 2 and len(parts[0]) == 1:
                try:
                    freq[parts[0]] = int(parts[1])
                except ValueError:
                    pass
    except OSError:
        pass
    best = {}
    for ch, py in lex.items():
        f = freq.get(ch, 0)
        if py not in best or f > best[py][1]:
            best[py] = (ch, f)
    _SYL_CHAR = {k: v[0] for k, v in best.items()}
    return _SYL_CHAR

def split_tone(token):
    """Return (base syllable in lexicon spelling, tone or None)."""
    tone = None
    out = []
    for ch in token.lower():
        if ch in TONE_MARKS:
            base, tone = TONE_MARKS[ch]
            out.append(base)
        elif ch in '12345' and out:
            tone = int(ch)
        else:
            out.append(ch)
    base = ''.join(out).replace('u:', 'ü')
    # lexicon spells lü/nü as lv/nv
    if base.startswith(('lü', 'nü')):
        base = base[0] + 'v' + base[2:]
    return base, tone

def say_pinyin(m):
    token = m.group(0)
    base, tone = split_tone(token)
    table = syllable_char_map()
    if tone is None:
        # 声母 / 韵母本身：用呼读音（b -> 玻）；若本身也是音节且无声调，按第一声读
        if base in PINYIN_SAY and (len(base) <= 2 or base in ('zhi', 'chi', 'shi', 'ang', 'eng', 'ing', 'ong')):
            return PINYIN_SAY[base]
        for t in (1, 2, 3, 4):
            if base + str(t) in table:
                return table[base + str(t)]
        return PINYIN_SAY.get(base, token)
    # 带声调的单韵母：固定映射表（第三声用可改基频的汉字；à/ò 无汉字时保留字母）
    if len(token) == 1 and token in TONE_FINAL_SAY:
        return TONE_FINAL_SAY[token]
    # 带声调的音节：选一个读音和声调都相同的常用汉字来朗读，声调得以保留
    if base + str(tone) in table:
        return table[base + str(tone)]
    if tone == 5:
        for t in (1, 2, 3, 4):
            if base + str(t) in table:
                return table[base + str(t)]
    # 找不到对应汉字时保留原文，不删除
    return token

LATIN = r'[A-Za-züÜāáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ]+[1-5]?'
TONE_CHARS = set('āáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ')
JOINERS = '-‐‑–/'

# 英文字母名称的中文读法（不是声母呼读音）
LETTER_SAY = {
    'a': '诶', 'b': '必', 'c': '西', 'd': '第', 'e': '伊', 'f': '艾弗', 'g': '吉', 'h': '艾尺', 'i': '艾',
    'j': '杰', 'k': '凯', 'l': '艾勒', 'm': '艾姆', 'n': '恩', 'o': '欧', 'p': '批', 'q': '克由', 'r': '阿尔',
    's': '艾斯', 't': '提', 'u': '优', 'v': '维', 'w': '达不溜', 'x': '艾克斯', 'y': '歪', 'z': '贼德',
}
# 常见英文单词的近似读法
WORD_SAY = {'type': '泰普', 'usb': '优艾斯必', 'wifi': '歪艾弗艾', 'led': '艾勒伊第', 'app': '诶批批', 'ok': '欧凯'}

_PINYIN_BASES = None

def pinyin_bases():
    """All toneless pinyin syllables known to the lexicon, plus initials and finals."""
    global _PINYIN_BASES
    if _PINYIN_BASES is None:
        bases = set(PINYIN_SAY)
        for k in syllable_char_map():
            bases.add(k[:-1] if k[-1:].isdigit() else k)
        bases |= {'i', 'u', 'ü', 'v', 'yi', 'wu', 'yu'}
        _PINYIN_BASES = bases
    return _PINYIN_BASES

def _is_latin_alnum(c):
    return bool(c) and c.isascii() and c.isalnum()

def is_english(text, start, end):
    """Latin run that belongs to an English word or model name rather than pinyin."""
    tok = text[start:end]
    if any(c in TONE_CHARS for c in tok) or tok[-1:].isdigit():
        return False
    before = text[start - 1] if start > 0 else ''
    after = text[end] if end < len(text) else ''
    # 型号或连字符连接：Type-C、USB-C
    if before in JOINERS and _is_latin_alnum(text[start - 2] if start > 1 else ''):
        return True
    if after in JOINERS and _is_latin_alnum(text[end + 1] if end + 1 < len(text) else ''):
        return True
    low = tok.lower()
    if low in WORD_SAY:
        return True
    # 英文单词后面空格接的单个字母：Type C
    if before == ' ' and start > 1:
        pm = re.search(r'([A-Za-z]+)$', text[:start - 1])
        if pm and (pm.group(1).lower() in WORD_SAY or (len(pm.group(1)) > 1 and pm.group(1).lower() not in pinyin_bases())):
            return True
    # 多个字母且不是合法拼音：当作英文
    if len(low) > 1 and low not in pinyin_bases():
        return True
    return False

def say_english(tok):
    low = tok.lower()
    if low in WORD_SAY:
        return WORD_SAY[low]
    return ' '.join(LETTER_SAY.get(c, c) for c in low)

def normalize(text):
    src = re.sub(r'\s*[·•]\s*', '，', str(text))
    # 连续的单韵母或单个拼音字母之间只用空格隔开时，模型容易多读出「错、聪」之类的音，先改用逗号隔开
    single = r'(?:[' + ''.join(TONE_FINALS) + r']|[bpmfdtnlgkhjqxzcsryw]|zh|ch|sh|[aoeiuüv])'
    pat = re.compile(r'(?<![A-Za-z' + ''.join(TONE_FINALS) + r'])(' + single + r')[ \t]+(?=' + single + r'(?![A-Za-zü' + ''.join(TONE_FINALS) + r']))')
    prev = None
    while prev != src:
        prev = src
        src = pat.sub(lambda mm: mm.group(1) + '，', src)
    out = []
    pos = 0
    for m in re.finditer(LATIN, src):
        start, end = m.start(), m.end()
        out.append(src[pos:start])
        tok = src[start:end]
        if is_english(src, start, end):
            spoken_en = say_english(tok)
            if re.match(r'\s*[\u4e00-\u9fff]', src[end:]):
                spoken_en += '，'
            out.append(spoken_en)
            # 型号里的连字符模型读不出（会被记为跳过），换成停顿
            if end < len(src) and src[end] in JOINERS and end + 1 < len(src) and _is_latin_alnum(src[end + 1]):
                out.append('，')
                pos = end + 1
                continue
        else:
            spoken = say_pinyin(m)
            # 音节后面紧跟汉字时，用句号隔开，避免「八 八」这类重复被连读成多余的音
            if re.match(r'\s*[\u4e00-\u9fff]', src[end:]):
                spoken += '。'
            out.append(spoken)
        pos = end
    out.append(src[pos:])
    t = ''.join(out)
    for ch in '《》〈〉「」『』':
        t = t.replace(ch, '')
    return t

def make():
    rules = ','.join(os.path.join(D, x) for x in ['phone.fst', 'date.fst', 'number.fst'] if os.path.exists(os.path.join(D, x)))
    cfg = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            matcha=sherpa_onnx.OfflineTtsMatchaModelConfig(
                acoustic_model=os.path.join(D, 'model-steps-3.onnx'), vocoder=VOC,
                lexicon=lexicon_path(), tokens=os.path.join(D, 'tokens.txt'),
                dict_dir=os.path.join(D, 'dict')),
            num_threads=4),
        rule_fsts=rules)
    return sherpa_onnx.OfflineTts(cfg)

class _Capture:
    """Capture sherpa-onnx C++ stderr (e.g. "OOV word skipped") for the current process."""
    def __enter__(self):
        sys.stderr.flush()
        self.saved = os.dup(2)
        self.tmp = tempfile.TemporaryFile()
        os.dup2(self.tmp.fileno(), 2)
        return self
    def __exit__(self, *a):
        sys.stderr.flush()
        os.dup2(self.saved, 2)
        os.close(self.saved)
    def text(self):
        self.tmp.seek(0)
        return self.tmp.read().decode('utf8', 'ignore')


# ---- 第三声基频：用「以」的降升轮廓改写单韵母片段 ----
# 固定的第三声降升轮廓（来自一次清晰的「以」：约 275→210→338 Hz）
# 不用每次现场合成「以」，避免 Matcha 偶发半三声导致轮廓漂移。
_T3_SHAPE_FRACS = [i / 20 for i in range(21)]
_T3_SHAPE_REL = [
    1.18, 1.12, 1.06, 1.02, 0.98, 0.94, 0.90, 0.86, 0.82, 0.78,
    0.76, 0.78, 0.88, 1.05, 1.18, 1.25, 1.30, 1.32, 1.30, 1.26, 1.22,
]

def _t3_shape(tts=None):
    """Return (time_fracs, f0 / median) for a canonical third-tone contour."""
    return _T3_SHAPE_FRACS, _T3_SHAPE_REL

def apply_tone3_contour(samples, sample_rate, tts):
    """Reshape F0 of a short clip to the fall-rise of 以, keeping duration and timbre."""
    import parselmouth
    from parselmouth.praat import call
    fracs, rel = _t3_shape(tts)
    tmp = tempfile.NamedTemporaryFile(suffix='.wav', delete=False)
    out = tempfile.NamedTemporaryFile(suffix='.wav', delete=False)
    tmp.close(); out.close()
    try:
        sf.write(tmp.name, samples, sample_rate)
        src = parselmouth.Sound(tmp.name)
        sp = call(src, 'To Pitch', 0.0, 75, 500)
        svals = []
        voiced = []
        sn = int(call(sp, 'Get number of frames'))
        for i in range(1, sn + 1):
            v = call(sp, 'Get value in frame', i, 'Hertz')
            tm = call(sp, 'Get time from frame number', i)
            if v == v:
                svals.append(float(v))
                voiced.append(float(tm))
        if not svals:
            return __import__('numpy').asarray(samples, dtype='float32'), False
        s_med = float(np.median(svals))
        duration = src.get_total_duration()
        # 轮廓铺在有声段上。铺满整段时，开头的无声会被算进下降段，有声一开始就已经接近谷底。
        t0 = voiced[0]
        t1 = voiced[-1]
        span = max(0.05, t1 - t0)
        manip = call(src, 'To Manipulation', 0.01, 75, 600)
        pitch_tier = call(manip, 'Extract pitch tier')
        call(pitch_tier, 'Remove points between', 0, duration + 0.1)
        for frac, r in zip(fracs, rel):
            call(pitch_tier, 'Add point', t0 + frac * span, min(500.0, max(80.0, s_med * r)))
        call([pitch_tier, manip], 'Replace pitch tier')
        resyn = call(manip, 'Get resynthesis (overlap-add)')
        resyn.save(out.name, 'WAV')
        data, sr = sf.read(out.name, dtype='float32')
        if getattr(data, 'ndim', 1) > 1:
            data = data.mean(axis=1)
        return np.asarray(data, dtype=np.float32), True
    finally:
        for p in (tmp.name, out.name):
            try:
                os.unlink(p)
            except OSError:
                pass

def measure_f0(samples, sample_rate):
    """Return start/min/end F0 summary, or None."""
    import parselmouth
    from parselmouth.praat import call
    tmp = tempfile.NamedTemporaryFile(suffix='.wav', delete=False)
    tmp.close()
    try:
        sf.write(tmp.name, samples, sample_rate)
        snd = parselmouth.Sound(tmp.name)
        pitch = call(snd, 'To Pitch', 0.0, 75, 500)
        vals, times = [], []
        n = int(call(pitch, 'Get number of frames'))
        for i in range(1, n + 1):
            v = call(pitch, 'Get value in frame', i, 'Hertz')
            t = call(pitch, 'Get time from frame number', i)
            if v == v:
                vals.append(float(v)); times.append(float(t))
        if len(vals) < 5:
            return None
        vals = np.asarray(vals); times = np.asarray(times)
        a = max(1, len(vals) // 6)
        start = float(np.median(vals[:a]))
        end = float(np.median(vals[-a:]))
        imin = int(np.argmin(vals))
        return {
            'start': round(start, 1),
            'min': round(float(vals[imin]), 1),
            'end': round(end, 1),
            'min_frac': round(float((times[imin] - times[0]) / (times[-1] - times[0] + 1e-9)), 2),
        }
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass

def is_tone3_contour(f0):
    """Third tone: start and end clearly above the trough; trough not at the very end."""
    if not f0:
        return False
    return (
        f0['start'] >= f0['min'] + 20
        and f0['end'] >= f0['min'] + 25
        and f0['min_frac'] <= 0.85
    )

def _as_float32(samples):
    arr = np.asarray(samples, dtype=np.float32)
    if arr.ndim > 1:
        arr = arr.mean(axis=1)
    return arr

def split_tone3_segments(src):
    """Split original text into ('t3', char) | ('text', str) segments."""
    parts = []
    buf = []
    for ch in src:
        if ch in TONE3_FINALS:
            if buf:
                parts.append(('text', ''.join(buf)))
                buf = []
            parts.append(('t3', ch))
        else:
            buf.append(ch)
    if buf:
        parts.append(('text', ''.join(buf)))
    return parts

def synthesize_source(tts, src):
    """Generate audio for original text. Third-tone single finals get F0 reshaped.
    Returns (samples, sample_rate, skipped, error_or_none, tone3_meta).
    """
    parts = split_tone3_segments(src)
    sample_rate = None
    chunks = []
    skipped = []
    tone3_meta = []
    tone_error = None
    # 若没有第三声单韵母，整段一次合成（保持原路径）
    if not any(k == 't3' for k, _ in parts):
        text = normalize(src)
        with _Capture() as cap:
            try:
                a = tts.generate(text, sid=0, speed=1.0)
                samples = _as_float32(a.samples)
                sample_rate = a.sample_rate
            except Exception as e:  # noqa
                return np.zeros(0, dtype=np.float32), 22050, [], str(e), []
        log = cap.text()
        if log.strip():
            sys.stderr.write(log)
        skipped = re.findall(r"OOV word skipped: '([^']*)'", log)
        return samples, sample_rate, skipped, None, []

    for kind, seg in parts:
        if kind == 'text':
            text = normalize(seg)
            if not text.strip():
                # 保留标点停顿：短静音
                if sample_rate and any(p in seg for p in '，。、：；！？'):
                    chunks.append(np.zeros(int(sample_rate * 0.12), dtype=np.float32))
                continue
            with _Capture() as cap:
                try:
                    a = tts.generate(text, sid=0, speed=1.0)
                    samples = _as_float32(a.samples)
                    sample_rate = a.sample_rate
                    chunks.append(samples)
                except Exception as e:  # noqa
                    return np.zeros(0, dtype=np.float32), sample_rate or 22050, skipped, str(e), tone3_meta
            log = cap.text()
            if log.strip():
                sys.stderr.write(log)
            skipped.extend(re.findall(r"OOV word skipped: '([^']*)'", log))
        else:
            base = TONE3_SAY[seg]
            with _Capture() as cap:
                try:
                    a = tts.generate(base, sid=0, speed=1.0)
                    samples = _as_float32(a.samples)
                    sample_rate = a.sample_rate
                except Exception as e:  # noqa
                    return np.zeros(0, dtype=np.float32), sample_rate or 22050, skipped, str(e), tone3_meta
            log = cap.text()
            if log.strip():
                sys.stderr.write(log)
            skipped.extend(re.findall(r"OOV word skipped: '([^']*)'", log))
            try:
                shaped, ok = apply_tone3_contour(samples, sample_rate, tts)
            except Exception as e:  # noqa
                return np.zeros(0, dtype=np.float32), sample_rate, skipped, '第三声基频调整失败：' + str(e), tone3_meta
            if not ok:
                return np.zeros(0, dtype=np.float32), sample_rate, skipped, '第三声基频调整失败：没有测到基频', tone3_meta
            f0 = measure_f0(shaped, sample_rate)
            meta = {'char': seg, 'spoken': base, 'f0': f0, 'ok': is_tone3_contour(f0)}
            tone3_meta.append(meta)
            if not meta['ok'] and tone_error is None:
                tone_error = '第三声读音未达到先降后升：' + seg
            chunks.append(shaped)
            # 单韵母之间留一点空隙，避免粘连
            chunks.append(np.zeros(int(sample_rate * 0.08), dtype=np.float32))

    if not chunks or sample_rate is None:
        return np.zeros(0, dtype=np.float32), sample_rate or 22050, skipped, '没有生成音频', tone3_meta
    return np.concatenate(chunks), sample_rate, skipped, tone_error, tone3_meta

def main():
    # args: pairs of text-file, out-wav
    # stdout: JSON list of {path, seconds, normalized, skipped, error}
    # --normalize: print normalized texts as JSON and exit
    args = sys.argv[1:]
    if args and args[0] == '--normalize':
        print(json.dumps([normalize(open(f, encoding='utf8').read()) for f in args[1:]], ensure_ascii=False))
        return
    tts = make()
    out = []
    for i in range(0, len(args), 2):
        src = open(args[i], encoding='utf8').read()
        text = normalize(src)
        dst = args[i + 1]
        os.makedirs(os.path.dirname(dst) or '.', exist_ok=True)
        item = {'path': dst, 'seconds': 0, 'normalized': text, 'skipped': [], 'error': None}
        samples, sr, skipped, err, tone3_meta = synthesize_source(tts, src)
        item['skipped'] = skipped
        if tone3_meta:
            item['tone3'] = tone3_meta
        if err:
            item['error'] = err
        if len(samples):
            sf.write(dst, samples, sr)
            item['seconds'] = round(len(samples) / sr, 3)
        elif not item['error']:
            item['error'] = '没有生成音频'
        out.append(item)
    print(json.dumps(out, ensure_ascii=False))

if __name__ == '__main__':
    main()
