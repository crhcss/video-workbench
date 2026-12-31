/** Built-in sample content when text/image models are not configured. */

export const TPL = {
  literacy: { name: '识字学习视频', aspect: 'land', ask: '想让宝宝学哪个字？', hint: '只写一个字就可以，读音、意思、组词和配图都会帮你准备好。', ph: '山', sample: '山' },
  poem: { name: '古诗词视频', aspect: 'land', ask: '想做哪一首诗？', hint: '只写诗题就可以，作者、诗句、解释、朗读稿和配图都会帮你准备好。', ph: '静夜思', sample: '静夜思' },
  pinyin: { name: '拼音学习视频', aspect: 'land', ask: '想学哪个拼音？', hint: '只写一个拼音就可以，类型、读法、示例字词和配图都会帮你准备好。', ph: 'b', sample: 'b' },
  promo: { name: '产品宣传片', aspect: 'land', ask: '想宣传什么？', hint: '写一个标题或一句话就可以，文案和配图都会帮你准备好。', ph: '便携咖啡机', sample: '便携咖啡机' },
  social: { name: '社媒竖屏短片', aspect: 'port', ask: '想做一条什么样的竖屏短片？', hint: '写一个标题或一句话就可以，文案和配图都会帮你准备好。', ph: '便携咖啡机', sample: '便携咖啡机' },
};

export const STYLES = [
  ['fresh', '清新'],
  ['ink', '水墨'],
  ['cartoon', '卡通'],
  ['simple', '简约'],
];

export const STYLE_BG = {
  fresh: 'linear-gradient(135deg,#7ed6c1,#3a9ad9)',
  ink: 'linear-gradient(160deg,#e8e4dc,#9aa3a8)',
  cartoon: 'linear-gradient(135deg,#ffd36b,#ff7eb3)',
  simple: 'linear-gradient(135deg,#2f3545,#171b26)',
};

export const BGMS = [
  { id: 0, name: '轻柔钢琴', file: 'soft-piano.wav' },
  { id: 1, name: '快乐童谣', file: 'happy-kids.wav' },
  { id: 2, name: '古风古筝', file: 'guzheng.wav' },
];

export const PACE = { short: 0.75, normal: 1, long: 1.3 };
export const PACE_NAME = { short: '短一点', normal: '刚好', long: '长一点' };

export const POEMS = {
  静夜思: {
    author: '唐 · 李白',
    lines: ['床前明月光', '疑是地上霜', '举头望明月', '低头思故乡'],
    explain: ['明亮的月光洒在床前', '好像地上铺了一层白霜', '抬头看看天上的明月', '低下头思念家乡'],
  },
  春晓: {
    author: '唐 · 孟浩然',
    lines: ['春眠不觉晓', '处处闻啼鸟', '夜来风雨声', '花落知多少'],
    explain: ['春天睡得香，不知不觉天已亮', '到处都能听到鸟儿的叫声', '想起昨夜的风雨声', '不知道花儿落了多少'],
  },
  咏鹅: {
    author: '唐 · 骆宾王',
    lines: ['鹅，鹅，鹅', '曲项向天歌', '白毛浮绿水', '红掌拨清波'],
    explain: ['鹅呀，鹅呀，鹅', '弯着脖子朝着天空叫', '白色的羽毛浮在绿水上', '红色的脚掌划着清清的水波'],
  },
};

export const LIT = {
  山: { pinyin: 'shān', meaning: '地面上高高隆起的部分', words: ['高山', '山水', '爬山'] },
  月: { pinyin: 'yuè', meaning: '月亮，夜里天上明亮的星球', words: ['月亮', '月光', '明月'] },
  水: { pinyin: 'shuǐ', meaning: '没有颜色、没有味道的液体', words: ['河水', '水果', '喝水'] },
};

export const PIN = {
  b: { kind: '声母', hint: '双唇闭紧，突然放开，声音轻短', examples: ['bā 八', 'bà 爸', 'bō 波'] },
  p: { kind: '声母', hint: '双唇闭紧，突然放开，送出一口气', examples: ['pá 爬', 'píng 苹'] },
  a: { kind: '韵母', hint: '嘴巴张大，声音响亮', examples: ['ā 阿姨', 'mā 妈'] },
  ang: { kind: '韵母', hint: '嘴巴张大，声音从鼻腔出来', examples: ['áng 昂', 'bāng 帮'] },
};

export function defaultRead(tpl, data) {
  if (tpl === 'poem') return (data.intro ? data.intro + ' ' : '') + data.title + '，' + data.author + '。' + data.lines.join('，');
  if (tpl === 'literacy') {
    const parts = [data.char + '，' + data.pinyin, data.meaning, (data.words || []).join('，')];
    if (String(data.sentence || '').trim()) parts.push(String(data.sentence).trim());
    return parts.filter(Boolean).join('。');
  }
  if (tpl === 'pinyin') return data.py + '，' + data.hint + '。' + data.examples.join('，');
  return [data.opening].concat(data.points, [data.ending]).join('。');
}

export function copyVersions(tpl, input) {
  if (tpl === 'poem') {
    const d = POEMS[input] || {
      author: '（请核对作者）',
      lines: ['（请核对第 1 句）', '（请核对第 2 句）', '（请核对第 3 句）', '（请核对第 4 句）'],
      explain: ['', '', '', ''],
      unknown: true,
    };
    return [
      { name: '原文朗读', desc: '标题、作者、诗句逐句朗读', data: { title: input, author: d.author, lines: d.lines.slice(), explain: ['', '', '', ''], showExplain: false }, unknown: !!d.unknown },
      { name: '加简单解释', desc: '每句诗下面配一句白话解释', data: { title: input, author: d.author, lines: d.lines.slice(), explain: d.explain.slice(), showExplain: true }, unknown: !!d.unknown },
      { name: '给孩子讲', desc: '开头先问一个小问题，再读诗', data: { title: input, author: d.author, lines: d.lines.slice(), explain: d.explain.slice(), showExplain: true, intro: '小朋友，你听过《' + input + '》吗？' }, unknown: !!d.unknown },
    ];
  }
  if (tpl === 'literacy') {
    const d = LIT[input] || { pinyin: '（请填写读音）', meaning: '（请填写意思）', words: ['（组词）'] };
    return [
      { name: '标准讲解', desc: '读音、字形、意思、组词', data: { char: input, pinyin: d.pinyin, meaning: d.meaning, words: d.words.slice(), sentence: d.sentence || '', opening: '今天我们来认识一个字' } },
      { name: '宝宝口吻', desc: '像朋友一样和宝宝说话', data: { char: input, pinyin: d.pinyin, meaning: d.meaning, words: d.words.slice(), sentence: d.sentence || '', opening: '宝宝，今天的好朋友是谁呢？' } },
    ];
  }
  if (tpl === 'pinyin') {
    const d = PIN[input] || { kind: input.length > 1 ? '音节' : '声母', hint: '（请填写读法提示）', examples: ['（示例字词）'] };
    return [
      { name: '标准讲解', desc: '写法、读法、示例字词', data: { py: input, kind: d.kind, hint: d.hint, examples: d.examples.slice(), opening: '今天我们来学' + d.kind } },
      { name: '儿歌节奏', desc: '用轻快的口吻带读', data: { py: input, kind: d.kind, hint: d.hint, examples: d.examples.slice(), opening: '拼音王国真奇妙，今天认识 ' + input } },
    ];
  }
  const t = input;
  if (tpl === 'promo') {
    return [
      { name: '简洁大气', desc: '突出产品与口号', data: { title: t, opening: t + ' · 全新登场', points: ['一键萃取，醇香即刻拥有', '小巧机身，随身携带', 'Type-C 充电，续航一整天'], ending: '把咖啡馆，装进你的包里' } },
      { name: '生活场景', desc: '从日常场景切入', data: { title: t, opening: '忙了一早上，也要好好喝杯咖啡', points: ['办公室、旅途、露营都能用', '30 秒出一杯现磨咖啡'], ending: t + '，陪你去每一个地方' } },
    ];
  }
  return [
    { name: '开头抛问题', desc: '前 3 秒吸引注意', data: { title: t, opening: '早上赶时间，也能喝到现磨？', points: ['口袋大小的' + t, '一键萃取，30 秒出杯'], ending: '现在下单，立享优惠' } },
    { name: '直接讲卖点', desc: '开门见山', data: { title: t, opening: t + '，随身的咖啡自由', points: ['小巧便携', '一键出杯'], ending: '点击了解更多' } },
  ];
}
