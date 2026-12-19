import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { modelsUrlFromEndpoint, parseModelList, listRemoteModels } from '../server/models.js';
import { saveSettings } from '../server/settings.js';

test('modelsUrlFromEndpoint strips chat and image suffixes', () => {
  assert.equal(modelsUrlFromEndpoint('https://example.local/v1'), 'https://example.local/v1/models');
  assert.equal(modelsUrlFromEndpoint('https://example.local/v1/chat/completions'), 'https://example.local/v1/models');
  assert.equal(modelsUrlFromEndpoint('https://example.local/v1/images/generations/'), 'https://example.local/v1/models');
});

test('parseModelList accepts OpenAI and plain arrays', () => {
  assert.deepEqual(parseModelList({ data: [{ id: 'b-model' }, { id: 'a-model' }] }), ['a-model', 'b-model']);
  assert.deepEqual(parseModelList(['zeta', 'alpha']), ['alpha', 'zeta']);
});

test('listRemoteModels uses saved key and returns model ids', async () => {
  const server = http.createServer((req, res) => {
    assert.equal(req.url, '/v1/models');
    assert.equal(req.headers.authorization, 'Bearer saved-secret');
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ data: [{ id: 'copy-model' }, { id: 'other-model' }] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  saveSettings({
    text: { provider: 'local', endpoint: 'http://127.0.0.1:' + port + '/v1', model: 'copy-model', key: 'saved-secret' },
    image: { provider: '', endpoint: '', model: '', key: '' },
  });
  try {
    const models = await listRemoteModels({ kind: 'text' });
    assert.deepEqual(models, ['copy-model', 'other-model']);
  } finally {
    server.close();
    saveSettings({
      text: { provider: '', endpoint: '', model: '', key: '' },
      image: { provider: '', endpoint: '', model: '', key: '' },
    });
  }
});
