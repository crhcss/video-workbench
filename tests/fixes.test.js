import test from 'node:test';
import assert from 'node:assert/strict';
import { copyVersions } from '../shared/samples.js';
import { buildScenes, fitDurationsToNarration, totalDur } from '../shared/scenes.js';
import { imageSets } from '../shared/images.js';
import { buildStageHtml, textTone } from '../shared/stage.js';

function poemProject(pace = 'short') {
  const images = imageSets('poem', 0);
  return { tpl: 'poem', input: '静夜思', data: copyVersions('poem', '静夜思')[1].data, images, imageId: images[0].id, style: 'ink', aspect: 'land', pace, readOn: true, bgmOn: true, bgm: 2 };
}

test('ink style over an image uses light text', () => {
  const p = poemProject();
  p.scenes = buildScenes(p);
  const html = buildStageHtml(p, { bgUrl: './assets/bg.svg' });
  assert.ok(html.includes('tone-light'));
  assert.equal(html.includes('class="scene style-ink tone-dark"'), false);
  assert.equal(textTone(p, true), 'light');
  assert.equal(textTone(p, false), 'dark');
});

test('scene duration covers narration and pace still changes duration', () => {
  const narr = [1.81, 3.47, 3.44, 3.34, 3.11, 5.31];
  const totals = {};
  for (const pace of ['short', 'normal', 'long']) {
    const p = poemProject(pace);
    const scenes = fitDurationsToNarration(buildScenes(p), narr, pace, true);
    scenes.forEach((s, i) => assert.ok(s.dur >= narr[i], pace + ' scene ' + i));
    totals[pace] = totalDur(scenes);
  }
  assert.ok(totals.short < totals.normal);
  assert.ok(totals.normal < totals.long);
});
