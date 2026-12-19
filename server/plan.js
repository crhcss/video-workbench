/** One plan for preview and render: scenes + narration + durations fitted to narration. */
import { buildScenes, sceneNarration, fitDurationsToNarration, totalDur } from '../shared/scenes.js';
import { synthesizeMany } from './tts.js';

export async function planFilm(project, { withNarration = true } = {}) {
  let scenes = buildScenes(project);
  const texts = scenes.map((sc) => sceneNarration(project, sc));
  const readOn = project.readOn !== false;
  let narration = [];
  let ttsError = null;
  if (withNarration && readOn) {
    const res = await synthesizeMany(texts);
    narration = res;
    const bad = res.find((r) => !r.ok);
    if (bad) ttsError = bad.error;
    scenes = fitDurationsToNarration(scenes, res.map((r) => (r.ok ? r.seconds : 0)), project.pace, true);
  }
  scenes = scenes.map((s, i) => ({ ...s, narrationText: texts[i] }));
  return { scenes, narration, texts, total: totalDur(scenes), ttsError };
}
