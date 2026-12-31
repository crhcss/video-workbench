/** 把前后端共用脚本同步到 public/shared，方便只提供页面文件的在线预览。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHARED_FILES = ['samples.js', 'scenes.js', 'stage.js'];

export function syncPublicShared() {
  const destDir = path.join(ROOT, 'public', 'shared');
  fs.mkdirSync(destDir, { recursive: true });
  for (const name of SHARED_FILES) {
    fs.copyFileSync(path.join(ROOT, 'shared', name), path.join(destDir, name));
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) syncPublicShared();
