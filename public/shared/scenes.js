/** Shared scene composition — used by preview UI and final HyperFrames render. */
import { PACE } from './samples.js';

let seq = 1;
export function resetSceneIds(n = 1) { seq = n; }

/**
 * Build the ordered list of scenes from project state.
 * Same function drives in-app preview and final render.
 */
export function buildScenes(project) {
  const d = project.data;
  const hasImg = !!(project.imageId && project.imageId !== 'none' && selectedImage(project));
  const k = PACE[project.pace] || 1;
  const S = [];
  const add = (name, dur, texts, useImg = true) =>
    S.push({
      id: 'sc' + (seq++),
      name,
      base: dur,
      dur: Math.round(dur * k * 10) / 10,
      texts,
      useImg: !!hasImg && useImg,
    });

  if (project.tpl === 'poem') {
    add('标题', 3, { kind: 'title', main: d.title, sub: d.author, intro: d.intro || '' });
    d.lines.forEach((ln, i) =>
      add('第 ' + (i + 1) + ' 句', 4, {
        kind: 'poemline',
        lines: d.lines.slice(),
        active: i,
        sub: d.showExplain ? (d.explain[i] || '') : '',
      })
    );
    add('全诗回顾', 5, { kind: 'review', lines: d.lines.slice(), sub: d.title + ' · ' + d.author });
  } else if (project.tpl === 'literacy') {
    add('开场', 3, { kind: 'big', main: d.char, sub: d.opening });
    add('读一读', 4, { kind: 'big', main: d.char, py: d.pinyin, sub: '读一读：' + d.pinyin });
    add('看字形', 5, { kind: 'strokes', main: d.char, sub: '看字形，跟着写一写', strokes: 3 });
    add('意思', 4, { kind: 'big', main: d.char, sub: d.meaning });
    add('组词', 5, { kind: 'words', main: d.char, words: (d.words || []).slice(), sub: '组词' });
    if (String(d.sentence || '').trim()) {
      add('短句', 4, { kind: 'big', main: d.char, sub: String(d.sentence).trim() });
    }
    add('跟我读', 3, { kind: 'big', main: d.char, py: d.pinyin, sub: '跟我读一遍：' + d.char });
  } else if (project.tpl === 'pinyin') {
    add('开场', 3, { kind: 'big', main: d.py, sub: d.opening, serif: true });
    add('写法', 5, { kind: 'grid', main: d.py, sub: '看一看，' + d.py + ' 是怎么写的' });
    add('读法', 4, { kind: 'big', main: d.py, sub: d.hint, serif: true });
    add('示例字词', 5, { kind: 'words', main: d.py, words: d.examples.slice(), sub: '拼一拼，读一读' });
    add('跟我读', 3, { kind: 'big', main: d.py, sub: '跟我读：' + d.py, serif: true });
  } else {
    add('开场', 4, { kind: 'title', main: d.opening, sub: '' });
    add('产品展示', 5, { kind: 'title', main: '', sub: '展示产品外观' });
    d.points.forEach((pt, i) => add('卖点 ' + (i + 1), 4, { kind: 'title', main: pt, sub: '' }));
    add('结尾', 4, { kind: 'title', main: d.ending, sub: '' });
  }

  if (project.advEdits) {
    S.forEach((s, i) => {
      const e = project.advEdits[i];
      if (e) {
        if (e.sub !== undefined) s.texts.sub = e.sub;
        if (e.dur) s.dur = e.dur;
      }
    });
  }
  return S;
}

export function selectedImage(project) {
  if (!project.imageId || project.imageId === 'none') return null;
  return (project.images || []).find((m) => m.id === project.imageId) || null;
}

export function totalDur(scenes) {
  return Math.round(scenes.reduce((a, s) => a + s.dur, 0) * 10) / 10;
}

export function aspectSize(aspect) {
  return aspect === 'port' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
}

export function readTextFor(sc) {
  const t = sc.texts;
  if (t.kind === 'poemline') return t.lines[t.active];
  if (t.kind === 'review') return t.lines.join('，');
  if (t.kind === 'words') return (t.words || []).join('，');
  return [t.main, t.py, t.sub].filter(Boolean).join('，');
}

/** Narration script for a single scene (for TTS). */
export function sceneNarration(project, sc) {
  const t = sc.texts;
  if (project.tpl === 'poem') {
    if (t.kind === 'title') return (t.intro ? t.intro + '。' : '') + t.main + '，' + t.sub;
    if (t.kind === 'poemline') return t.lines[t.active] + (t.sub ? '。' + t.sub : '');
    if (t.kind === 'review') return t.lines.join('，');
  }
  if (t.kind === 'words') return (t.words || []).join('，');
  if (t.kind === 'strokes' || t.kind === 'grid') return t.sub || t.main;
  return [t.sub, t.main, t.py].filter(Boolean).join('。');
}

/**
 * 让每个画面至少覆盖它的朗读：
 *   dur = max(基础时长 × 节奏系数, 朗读时长 + 收尾停顿)
 * 收尾停顿随节奏变化（短一点 0.3s / 刚好 0.6s / 长一点 1.1s），所以即使画面被朗读时长托底，节奏仍会改变时长。
 * 进阶编辑手动设置的时长若短于朗读，也会延长到覆盖朗读。
 * 预览（/api/scenes）与成片（render）都调用本函数，使用同一套时长。
 */
export const PACE_TAIL = { short: 0.3, normal: 0.6, long: 1.1 };
export function fitDurationsToNarration(scenes, narrationSeconds, pace, readOn = true) {
  const tail = PACE_TAIL[pace] ?? PACE_TAIL.normal;
  return scenes.map((s, i) => {
    const n = readOn ? Number(narrationSeconds?.[i] || 0) : 0;
    if (!n) return { ...s, narrationSec: 0 };
    const need = Math.ceil((n + tail) * 10) / 10;
    return { ...s, dur: Math.max(s.dur, need), narrationSec: Math.round(n * 100) / 100 };
  });
}
