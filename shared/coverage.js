/** 识字乐园教学标准自查：音、形、义、组词或短句是否在内容里出现。不代表已经达标。 */

/**
 * @param {{ tpl?: string, data?: Record<string, unknown>, scenes?: Array<{ name?: string }> }} project
 * @returns {{ sound: boolean, shape: boolean, meaning: boolean, words: boolean, ok: boolean, missing: string[] }}
 */
export function literacyCoverage(project) {
  const d = project?.data || {};
  const scenes = Array.isArray(project?.scenes) ? project.scenes : [];
  const names = scenes.map((s) => String(s?.name || ''));
  const hasScene = (label) => names.some((n) => n.includes(label));

  const sound =
    Boolean(String(d.pinyin || '').trim()) ||
    hasScene('读一读') ||
    hasScene('跟我读');
  const shape = hasScene('看字形') || hasScene('字形');
  const meaning = Boolean(String(d.meaning || '').trim()) || hasScene('意思');
  const words =
    (Array.isArray(d.words) && d.words.some((w) => String(w || '').trim())) ||
    Boolean(String(d.sentence || '').trim()) ||
    hasScene('组词') ||
    hasScene('短句');

  const missing = [];
  if (!sound) missing.push('音');
  if (!shape) missing.push('形');
  if (!meaning) missing.push('义');
  if (!words) missing.push('组词或短句');

  return { sound, shape, meaning, words, ok: missing.length === 0, missing };
}
