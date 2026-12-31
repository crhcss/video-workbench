import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'server/index.js',
  'server/settings.js',
  'server/generate.js',
  'server/render.js',
  'server/composition.js',
  'server/tts.js',
  'server/tool.js',
  'server/models.js',
  'shared/samples.js',
  'shared/scenes.js',
  'shared/images.js',
  'public/index.html',
  'public/app.js',
  'public/hosted-boot.js',
  'public/shared/stage.js',
  'public/assets/bgm/soft-piano.wav',
  'start.bat',
  'scripts/fetch-tts-models.py',
  'scripts/fetch-ffmpeg.py',
  'server/python-path.js',
];

let ok = true;
for (const f of required) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) {
    console.error('MISSING', f);
    ok = false;
  }
}
await import(pathToFileURL(path.join(root, 'scripts/sync-public-shared.js')).href).then((mod) => mod.syncPublicShared());
// Import shared modules
await import(pathToFileURL(path.join(root, 'shared/scenes.js')).href);
await import(pathToFileURL(path.join(root, 'shared/samples.js')).href);
await import(pathToFileURL(path.join(root, 'server/tool.js')).href);
console.log(ok ? 'build-check ok' : 'build-check failed');
process.exit(ok ? 0 : 1);
