import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLocalTool } from '../server/tool.js';
import { publicSettings, saveSettings } from '../server/settings.js';

test('local tool detection', () => {
  const t = checkLocalTool();
  assert.equal(typeof t.ok, 'boolean');
  assert.ok(t.message);
  assert.equal(t.message.includes('FFmpeg'), false);
  assert.equal(t.message.includes('Node'), false);
});

test('settings mask keys', () => {
  saveSettings({
    text: { provider: 'x', endpoint: 'http://example.local/v1', model: 'm', key: 'secret-key-123456' },
    image: { provider: '', endpoint: '', model: '', key: '' },
  });
  const pub = publicSettings();
  assert.equal(pub.text.keySet, true);
  assert.equal(JSON.stringify(pub).includes('secret-key-123456'), false);
  saveSettings({ text: { provider: '', endpoint: '', model: '', key: '' }, image: { provider: '', endpoint: '', model: '', key: '' } });
});
