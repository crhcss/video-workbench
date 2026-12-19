/** Text + image generation via user-configured OpenAI-compatible endpoints. No Vercel AI Gateway. */
import { copyVersions, defaultRead, TPL } from '../shared/samples.js';
import { imageSets } from '../shared/images.js';
import { loadSettings, textConfigured, imageConfigured, resolveTextConfig } from './settings.js';

function openaiChat(endpoint, key, model, messages) {
  const url = endpoint.replace(/\/$/, '') + (/\/chat\/completions$/.test(endpoint) ? '' : '/chat/completions');
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + key,
    },
    body: JSON.stringify({ model, messages, temperature: 0.7 }),
  }).then(async (r) => {
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error('文本模型返回 ' + r.status + (t ? ': ' + t.slice(0, 200) : ''));
    }
    const j = await r.json();
    return j.choices?.[0]?.message?.content || '';
  });
}

function poemPrompt(title) {
  return `你是儿童古诗词学习助手。用户只给了诗题「${title}」。请用 JSON 返回（不要 markdown）：
{
  "author": "朝代 · 作者",
  "lines": ["诗句1","诗句2",...],
  "explain": ["每句白话解释",...],
  "versions": [
    {"name":"原文朗读","desc":"...","intro":""},
    {"name":"加简单解释","desc":"...","intro":""},
    {"name":"给孩子讲","desc":"...","intro":"小朋友..."}
  ]
}
若不确定诗句，仍给出草稿并在 author 里注明「请核对」。`;
}

function literacyPrompt(ch) {
  return `你是识字学习助手。用户只给了一个字「${ch}」。请用 JSON 返回：
{"pinyin":"带声调拼音","meaning":"简短意思","words":["组词1","组词2","组词3"],"versions":[{"name":"标准讲解","opening":"..."},{"name":"宝宝口吻","opening":"..."}]}`;
}

function pinyinPrompt(py) {
  return `你是拼音学习助手。用户只给了「${py}」。请用 JSON 返回：
{"kind":"声母|韵母|音节","hint":"读法提示","examples":["示例"],"versions":[{"name":"标准讲解","opening":"..."},{"name":"儿歌节奏","opening":"..."}]}`;
}

function promoPrompt(title, social) {
  return `你是短视频文案助手。标题/一句话：「${title}」。${social ? '竖屏社媒短片' : '产品宣传片'}。请用 JSON 返回：
{"versions":[{"name":"...","desc":"...","opening":"...","points":["卖点"],"ending":"..."},{"name":"...","desc":"...","opening":"...","points":["卖点"],"ending":"..."}]}`;
}

function parseJsonLoose(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) throw new Error('模型未返回 JSON');
  return JSON.parse(m[0]);
}

async function llmVersions(tpl, input, settings) {
  const s = settings.text;
  let prompt;
  if (tpl === 'poem') prompt = poemPrompt(input);
  else if (tpl === 'literacy') prompt = literacyPrompt(input);
  else if (tpl === 'pinyin') prompt = pinyinPrompt(input);
  else prompt = promoPrompt(input, tpl === 'social');

  const content = await openaiChat(s.endpoint, s.key, s.model, [
    { role: 'system', content: '只输出合法 JSON，不要解释。' },
    { role: 'user', content: prompt },
  ]);
  const j = parseJsonLoose(content);

  if (tpl === 'poem') {
    const lines = j.lines || [];
    const explain = j.explain || lines.map(() => '');
    const unknown = /请核对/.test(j.author || '') || !POEM_KNOWN(input);
    const vers = (j.versions || [{ name: '标准版', desc: '', intro: '' }]).map((v) => ({
      name: v.name,
      desc: v.desc || '',
      unknown,
      data: {
        title: input,
        author: j.author,
        lines: lines.slice(),
        explain: explain.slice(),
        showExplain: /解释|孩子/.test(v.name),
        intro: v.intro || undefined,
      },
    }));
    return vers;
  }
  if (tpl === 'literacy') {
    return (j.versions || [{ name: '标准讲解', opening: '今天我们来认识一个字' }]).map((v) => ({
      name: v.name,
      desc: v.desc || '',
      data: {
        char: input,
        pinyin: j.pinyin,
        meaning: j.meaning,
        words: (j.words || []).slice(),
        opening: v.opening || '',
      },
    }));
  }
  if (tpl === 'pinyin') {
    return (j.versions || [{ name: '标准讲解', opening: '' }]).map((v) => ({
      name: v.name,
      desc: v.desc || '',
      data: {
        py: input,
        kind: j.kind,
        hint: j.hint,
        examples: (j.examples || []).slice(),
        opening: v.opening || '',
      },
    }));
  }
  return (j.versions || []).map((v) => ({
    name: v.name,
    desc: v.desc || '',
    data: {
      title: input,
      opening: v.opening,
      points: (v.points || []).slice(),
      ending: v.ending,
    },
  }));
}

function POEM_KNOWN(title) {
  return ['静夜思', '春晓', '咏鹅'].includes(title);
}

/** OpenAI-compatible image generations endpoint. Images should be text-free; overlay is done in composition. */
async function llmImages(tpl, input, settings) {
  const s = settings.image;
  const url = s.endpoint.replace(/\/$/, '') + (/\/images\/generations$/.test(s.endpoint) ? '' : '/images/generations');
  const styleHint =
    tpl === 'poem'
      ? 'Chinese ink landscape, moonlit night, no text, no characters, no letters'
      : tpl === 'literacy'
        ? 'simple educational illustration of mountains for children, no text, no Chinese characters'
        : tpl === 'pinyin'
          ? 'colorful classroom illustration for kids learning pinyin, no text, no letters'
          : 'product photography style background, clean, no text, no logo text';
  const prompt = `${styleHint}. Subject related to: ${input}. Absolutely no written text in the image.`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.key },
    body: JSON.stringify({ model: s.model, prompt, n: 3, size: '1024x1024', response_format: 'b64_json' }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw new Error('图片模型返回 ' + r.status + (t ? ': ' + t.slice(0, 200) : ''));
  }
  const j = await r.json();
  const label = '图片模型「' + (s.model || s.provider || '已配置') + '」';
  return (j.data || []).map((item, i) => ({
    id: 'gen-' + Date.now() + '-' + i,
    name: '生成配图 ' + (i + 1),
    url: item.b64_json ? 'data:image/png;base64,' + item.b64_json : item.url,
    src: label,
  }));
}

function applyLiteracySeed(versions, seed) {
  if (!seed || !versions) return versions;
  for (const v of versions) {
    if (!v.data) continue;
    if (seed.pinyin) v.data.pinyin = seed.pinyin;
    if (seed.meaning) v.data.meaning = seed.meaning;
    if (Array.isArray(seed.words) && seed.words.length) v.data.words = seed.words.slice();
    if (seed.sentence !== undefined) v.data.sentence = String(seed.sentence || '');
  }
  return versions;
}

export async function prepareContent({ tpl, input, seed, textModel, textProviderId }) {
  if (!TPL[tpl]) throw new Error('未知模板');
  if (!input || !String(input).trim()) throw new Error('请先填写一项内容');
  const saved = loadSettings();
  const resolvedText = resolveTextConfig(textProviderId, textModel, saved);
  const settings = { ...saved, text: { ...saved.text, ...resolvedText } };
  const useText = textConfigured(settings);
  const useImage = imageConfigured(settings);

  let versions;
  let textSource = 'sample';
  if (useText) {
    try {
      versions = await llmVersions(tpl, input.trim(), settings);
      textSource = 'model';
    } catch (e) {
      versions = copyVersions(tpl, input.trim());
      textSource = 'sample-fallback';
      versions._error = String(e.message || e);
    }
  } else {
    versions = copyVersions(tpl, input.trim());
  }

  if (tpl === 'literacy' && seed) applyLiteracySeed(versions, seed);

  // Ensure read scripts
  versions.forEach((v) => {
    v.data.read = defaultRead(tpl, v.data);
  });

  let images;
  let imageSource = 'sample';
  if (useImage) {
    try {
      images = await llmImages(tpl, input.trim(), settings);
      if (!images.length) throw new Error('没有返回配图');
      imageSource = 'model';
    } catch (e) {
      images = imageSets(tpl, 0, '示例配图（图片模型失败，可修改）');
      imageSource = 'sample-fallback';
      images._error = String(e.message || e);
    }
  } else {
    images = imageSets(tpl, 0);
  }

  const sampleTag =
    textSource === 'model' && imageSource === 'model'
      ? null
      : textSource.startsWith('sample') && imageSource.startsWith('sample')
        ? '示例内容（未配置模型），可以修改'
        : [
            textSource === 'model' ? '文字由文本模型「' + settings.text.model + '」生成' : '文字为示例内容（未配置文本模型），可以修改',
            imageSource === 'model' ? '配图由图片模型「' + settings.image.model + '」生成' : '配图为示例（未配置图片模型），可以修改',
          ].join(' · ');

  return {
    versions,
    images,
    textSource,
    imageSource,
    sourceTag: sampleTag || ('由文本模型「' + settings.text.model + '」准备文字，图片模型「' + settings.image.model + '」准备配图'),
    isSample: textSource.startsWith('sample') || imageSource.startsWith('sample'),
    unknownPoem: tpl === 'poem' && versions[0]?.unknown,
    defaultStyle: tpl === 'poem' ? 'ink' : 'fresh',
    defaultAspect: TPL[tpl].aspect,
  };
}

export async function regenerateImages({ tpl, input, batch = 0 }) {
  const settings = loadSettings();
  if (imageConfigured(settings)) {
    try {
      const images = await llmImages(tpl, input, settings);
      if (images.length) return { images, imageSource: 'model' };
    } catch {
      /* fall through */
    }
  }
  return { images: imageSets(tpl, batch + 1), imageSource: 'sample' };
}
