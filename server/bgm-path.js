/** 背景音乐路径：优先页面目录，兼容旧的 assets/bgm。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './settings.js';

export function resolveBgmFile(fileName) {
  const candidates = [
    path.join(ROOT, 'public', 'assets', 'bgm', fileName),
    path.join(ROOT, 'assets', 'bgm', fileName),
  ];
  return candidates.find((file) => fs.existsSync(file)) || candidates[0];
}
