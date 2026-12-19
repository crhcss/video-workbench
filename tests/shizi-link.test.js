import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScenes, resetSceneIds } from '../shared/scenes.js';
import { literacyCoverage } from '../shared/coverage.js';
import { defaultRead } from '../shared/samples.js';
import {
  upsertLinkSession,
  markRendered,
  markSent,
  loadSession,
  publicSession,
  newSessionId,
} from '../server/shizi-link.js';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/settings.js';

test('literacy scenes include short sentence when present', () => {
  resetSceneIds(1);
  const scenes = buildScenes({
    tpl: 'literacy',
    data: {
      char: '山',
      pinyin: 'shān',
      meaning: '高山',
      words: ['大山'],
      sentence: '前面有一座高山。',
      opening: '今天学一个字',
    },
    imageId: null,
    pace: 'normal',
  });
  assert.ok(scenes.some((s) => s.name === '短句'));
  const cov = literacyCoverage({ tpl: 'literacy', data: {
    char: '山', pinyin: 'shān', meaning: '高山', words: ['大山'], sentence: '前面有一座高山。'
  }, scenes });
  assert.equal(cov.ok, true);
});

test('literacy scenes without sentence still cover via words', () => {
  resetSceneIds(1);
  const scenes = buildScenes({
    tpl: 'literacy',
    data: { char: '山', pinyin: 'shān', meaning: '高山', words: ['大山'], opening: 'x' },
    imageId: null,
    pace: 'normal',
  });
  assert.ok(!scenes.some((s) => s.name === '短句'));
  const cov = literacyCoverage({ data: { char: '山', pinyin: 'shān', meaning: '高山', words: ['大山'] }, scenes });
  assert.equal(cov.ok, true);
});

test('coverage fails when parts missing', () => {
  const cov = literacyCoverage({
    data: { char: '山', pinyin: '', meaning: '', words: [] },
    scenes: [{ name: '开场' }],
  });
  assert.equal(cov.ok, false);
  assert.ok(cov.missing.includes('音'));
  assert.ok(cov.missing.includes('形'));
  assert.ok(cov.missing.includes('义'));
  assert.ok(cov.missing.includes('组词或短句'));
});

test('defaultRead includes sentence', () => {
  const t = defaultRead('literacy', {
    char: '山',
    pinyin: 'shān',
    meaning: '高山',
    words: ['大山'],
    sentence: '前面有一座高山。',
  });
  assert.match(t, /前面有一座高山/);
});

test('shizi session mark rendered and sent', () => {
  const id = newSessionId();
  upsertLinkSession({
    sessionId: id,
    char: '山',
    lessonId: 2,
    lessonTitle: '身边的自然',
    sentence: '前面有一座高山。',
    returnUrl: 'http://127.0.0.1:43123/',
  });
  const fake = path.join(ROOT, 'output', 'test-shizi-link-' + id + '.mp4');
  fs.mkdirSync(path.dirname(fake), { recursive: true });
  fs.writeFileSync(fake, Buffer.alloc(2048, 1));
  const rendered = markRendered(id, {
    jobId: 'job-1',
    relativePath: path.relative(ROOT, fake),
    outFile: fake,
    project: {
      tpl: 'literacy',
      data: { char: '山', pinyin: 'shān', meaning: '高山', words: ['大山'], sentence: '前面有一座高山。' },
      scenes: [
        { name: '开场' }, { name: '读一读' }, { name: '看字形' }, { name: '意思' }, { name: '组词' }, { name: '短句' }, { name: '跟我读' },
      ],
    },
  });
  assert.equal(rendered.status, 'rendered');
  assert.equal(rendered.coverage.ok, true);
  const sent = markSent(id);
  assert.equal(sent.status, 'sent');
  assert.equal(publicSession(loadSession(id)).hasVideo, true);
  fs.unlinkSync(fake);
});
