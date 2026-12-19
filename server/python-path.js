/** 解析本机 .venv 里的 Python：Windows 用 Scripts\\python.exe，Linux / Mac 用 bin/python。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './settings.js';

const WIN_VENV_PYTHON = path.join(ROOT, '.venv', 'Scripts', 'python.exe');
const UNIX_VENV_PYTHON = path.join(ROOT, '.venv', 'bin', 'python');

function existingPath(candidate) {
  return candidate && fs.existsSync(candidate) ? candidate : '';
}

export function resolveVenvPython() {
  const fromEnv = existingPath(process.env.VIDEO_WORKBENCH_PYTHON)
    || existingPath(process.env.HYPERFRAMES_PYTHON);
  if (fromEnv) return fromEnv;
  if (process.platform === 'win32') {
    return existingPath(WIN_VENV_PYTHON) || existingPath(UNIX_VENV_PYTHON) || WIN_VENV_PYTHON;
  }
  return existingPath(UNIX_VENV_PYTHON) || existingPath(WIN_VENV_PYTHON) || UNIX_VENV_PYTHON;
}
