import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { synthesizeMany, ttsAvailable } from '../server/tts.js';

const PY = path.join(process.cwd(), '.venv', 'bin', 'python');
const SCRIPT = path.join(process.cwd(), 'server', 'matcha_tts.py');
const hasPy = fs.existsSync(PY) && fs.existsSync(path.join(process.cwd(), 'models', 'matcha-icefall-zh-baker', 'lexicon.txt'));

function normalizeAll(texts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-norm-'));
  const files = texts.map((t, i) => { const f = path.join(dir, i + '.txt'); fs.writeFileSync(f, t); return f; });
  const r = spawnSync(PY, [SCRIPT, '--normalize', ...files], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').pop());
}

const TONE_FINALS = ['ā', 'á', 'ǎ', 'à', 'ō', 'ó', 'ǒ', 'ò', 'ē', 'é', 'ě', 'è', 'ī', 'í', 'ǐ', 'ì', 'ū', 'ú', 'ǔ', 'ù', 'ǖ', 'ǘ', 'ǚ', 'ǜ'];
const TONE3 = ['ǎ', 'ǒ', 'ě', 'ǐ', 'ǔ', 'ǚ'];

test('third-tone single finals normalize to Han characters, never left as tone letters', { skip: !hasPy }, () => {
  const out = normalizeAll(TONE3);
  TONE3.forEach((ch, i) => {
    assert.match(out[i], /[\u4e00-\u9fff]/, ch + ' must map to Han, got ' + out[i]);
    assert.equal(out[i].includes(ch), false, ch + ' must not keep the tone letter');
  });
  assert.deepEqual(out, ['阿', '噢', '妸', '以', '舞', '雨']);
});

test('all toned single finals normalize to a non-empty spoken form', { skip: !hasPy }, () => {
  const out = normalizeAll(TONE_FINALS);
  TONE_FINALS.forEach((ch, i) => {
    assert.ok(out[i].trim().length > 0, ch + ' became empty');
  });
  assert.deepEqual(out.slice(0, 4), ['阿', '嗄', '阿', 'à']);
  assert.deepEqual(out.slice(12, 16), ['一', '宜', '以', '意']);
});

test('toned syllables and initials keep working', { skip: !hasPy }, () => {
  const [a, b, c, d] = normalizeAll(['bā 八，bà 爸，bō 波', 'b，双唇闭紧，突然放开，声音轻短。bā 八，bà 爸，bō 波', '山，shān。地面上高高隆起的部分。高山，山水，爬山', '跟我读：b。b']);
  assert.equal(a, '八。 八，罢。 爸，波。 波');
  assert.equal(b, '玻，双唇闭紧，突然放开，声音轻短。八。 八，罢。 爸，波。 波');
  assert.equal(c, '山，山。地面上高高隆起的部分。高山，山水，爬山');
  assert.equal(d, '跟我读：玻。玻');
});

test('English words and model names are not read as pinyin initials', { skip: !hasPy }, () => {
  const [a, b, c] = normalizeAll(['Type-C 充电，续航一整天', '便携咖啡机，Type-C 充电', 'USB 接口']);
  for (const n of [a, b]) {
    assert.ok(!n.includes('雌'), n);
    assert.ok(/Type|泰普/.test(n), n);
    assert.ok(/C|西/.test(n), n);
  }
  assert.ok(!/乌思玻|乌 思/.test(c), c);
  assert.equal(a, '泰普，西， 充电，续航一整天');
});

test('narration reports failure when a word is skipped, and toned finals produce audio', { skip: !hasPy || !ttsAvailable() }, async () => {
  const res = await synthesizeMany(['ǎ', 'ǒ', 'ě', 'ǚ', 'ā', 'à', '跟我读：ǎ。ǎ', '测试 Ω 符号']);
  for (const r of res.slice(0, 7)) {
    assert.equal(r.ok, true, r.text + ' ' + (r.error || ''));
    assert.ok(r.seconds > 0.1, r.text);
    assert.deepEqual(r.skipped, []);
  }
  assert.equal(res[0].normalized, '阿');
  assert.equal(res[1].normalized, '噢');
  assert.equal(res[2].normalized, '妸');
  assert.equal(res[3].normalized, '雨');
  assert.equal(res[7].ok, false);
  assert.ok(res[7].skipped.includes('Ω'));
});

test('repeated third-tone ǎ keeps the sentence and a fall-rise contour', { skip: !hasPy || !ttsAvailable() }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-t3-'));
  const texts = ['ǎ', '跟我读：ǎ。ǎ'];
  for (let n = 0; n < 8; n++) {
    const args = [SCRIPT];
    const outs = texts.map((text, i) => {
      const src = path.join(dir, n + '-' + i + '.txt');
      const dst = path.join(dir, n + '-' + i + '.wav');
      fs.writeFileSync(src, text);
      args.push(src, dst);
      return dst;
    });
    const r = spawnSync(PY, args, { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const info = JSON.parse(r.stdout.trim().split('\n').pop());
    assert.equal(info[0].error, null, 'ǎ failed: ' + info[0].error);
    assert.equal(info[1].error, null, '跟我读 failed: ' + info[1].error);
    assert.ok(info[1].seconds > 1.2, '跟我读：ǎ。ǎ was truncated: ' + info[1].seconds);
    for (const item of info) {
      for (const meta of item.tone3 || []) {
        assert.equal(meta.ok, true, JSON.stringify(meta));
        assert.ok(meta.f0.start >= meta.f0.min + 20, JSON.stringify(meta.f0));
        assert.ok(meta.f0.end >= meta.f0.min + 25, JSON.stringify(meta.f0));
      }
    }
    assert.ok(outs.every((f) => fs.existsSync(f)));
  }
  fs.rmSync(dir, { recursive: true, force: true });
});
