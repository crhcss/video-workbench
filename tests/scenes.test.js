import test from 'node:test';
import assert from 'node:assert/strict';
import { copyVersions, defaultRead, TPL, PACE } from '../shared/samples.js';
import { buildScenes, totalDur, selectedImage, aspectSize } from '../shared/scenes.js';
import { imageSets } from '../shared/images.js';

test('five templates exist', () => {
  assert.deepEqual(Object.keys(TPL).sort(), ['literacy', 'pinyin', 'poem', 'promo', 'social'].sort());
});

test('poem jingyesi sample versions', () => {
  const v = copyVersions('poem', '静夜思');
  assert.ok(v.length >= 2);
  assert.equal(v[0].data.title, '静夜思');
  assert.equal(v[0].data.author, '唐 · 李白');
  assert.equal(v[0].data.lines.length, 4);
  assert.ok(defaultRead('poem', v[0].data).includes('床前明月光'));
});

test('unknown poem still drafts with warning flag', () => {
  const v = copyVersions('poem', '不存在的诗');
  assert.equal(v[0].unknown, true);
  assert.ok(/请核对/.test(v[0].data.lines[0]));
});

test('literacy scenes share one image', () => {
  const versions = copyVersions('literacy', '山');
  const images = imageSets('literacy', 0);
  const project = { tpl: 'literacy', data: versions[0].data, images, imageId: images[0].id, pace: 'normal', style: 'fresh', aspect: 'land' };
  const scenes = buildScenes(project);
  assert.ok(scenes.length >= 5);
  assert.ok(scenes.filter((s) => s.useImg).length >= 2);
  assert.equal(selectedImage(project).id, images[0].id);
});

test('pace changes total duration', () => {
  const versions = copyVersions('poem', '静夜思');
  const images = imageSets('poem', 0);
  const base = { tpl: 'poem', data: versions[1].data, images, imageId: images[0].id, style: 'ink', aspect: 'land' };
  const normal = totalDur(buildScenes({ ...base, pace: 'normal' }));
  const short = totalDur(buildScenes({ ...base, pace: 'short' }));
  const long = totalDur(buildScenes({ ...base, pace: 'long' }));
  assert.ok(short < normal);
  assert.ok(long > normal);
});

test('aspect sizes are 1080p', () => {
  assert.deepEqual(aspectSize('land'), { width: 1920, height: 1080 });
  assert.deepEqual(aspectSize('port'), { width: 1080, height: 1920 });
});

test('newbie jargon not in public UI sources', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  for (const bad of ['分镜', '轨道', '时间线', '命令行', 'Node.js', 'FFmpeg']) {
    assert.equal(html.includes(bad), false, 'html has ' + bad);
    assert.equal(app.includes(bad), false, 'app has ' + bad);
  }
});
