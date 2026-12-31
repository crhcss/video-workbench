import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { syncPublicShared } from '../scripts/sync-public-shared.js';
import { resolveBgmFile } from '../server/bgm-path.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('public shared copies stay in sync with shared modules', () => {
  syncPublicShared();
  for (const name of ['samples.js', 'scenes.js', 'stage.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'shared', name), 'utf8');
    const dest = fs.readFileSync(path.join(ROOT, 'public', 'shared', name), 'utf8');
    assert.equal(dest, src);
  }
});

test('hosted stage html can be built from public copies', async () => {
  syncPublicShared();
  const stage = await import(pathToFileURL(path.join(ROOT, 'public/shared/stage.js')).href);
  const scenes = await import(pathToFileURL(path.join(ROOT, 'public/shared/scenes.js')).href);
  const project = {
    tpl: 'literacy',
    input: '山',
    style: 'fresh',
    aspect: 'land',
    pace: 'normal',
    readOn: true,
    bgmOn: true,
    bgm: 0,
    imageId: 'l-a1',
    images: [{ id: 'l-a1', name: '高山图画', url: 'data:image/svg+xml,test' }],
    data: { char: '山', pinyin: 'shān', meaning: '地面上高高隆起的部分', words: ['高山'], opening: '今天我们来认识一个字' },
  };
  project.scenes = scenes.buildScenes(project);
  const html = stage.buildStageHtml(project, { bgmFile: '/assets/bgm/soft-piano.wav' });
  assert.match(html, /今天我们来认识一个字/);
  assert.match(html, /soft-piano\.wav/);
});

test('bgm files resolve from public assets', () => {
  const file = resolveBgmFile('soft-piano.wav');
  assert.equal(fs.existsSync(file), true);
});
