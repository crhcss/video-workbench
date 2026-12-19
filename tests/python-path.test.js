import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveVenvPython } from '../server/python-path.js';

test('resolveVenvPython prefers an existing env path', () => {
  const previous = process.env.VIDEO_WORKBENCH_PYTHON;
  const fakePython = path.join(process.cwd(), 'package.json');
  process.env.VIDEO_WORKBENCH_PYTHON = fakePython;
  try {
    assert.equal(resolveVenvPython(), fakePython);
  } finally {
    if (previous === undefined) delete process.env.VIDEO_WORKBENCH_PYTHON;
    else process.env.VIDEO_WORKBENCH_PYTHON = previous;
  }
});

test('resolveVenvPython falls back to a platform venv path', () => {
  const previousWorkbench = process.env.VIDEO_WORKBENCH_PYTHON;
  const previousHyper = process.env.HYPERFRAMES_PYTHON;
  delete process.env.VIDEO_WORKBENCH_PYTHON;
  delete process.env.HYPERFRAMES_PYTHON;
  try {
    const resolved = resolveVenvPython();
    const winPython = path.join(process.cwd(), '.venv', 'Scripts', 'python.exe');
    const unixPython = path.join(process.cwd(), '.venv', 'bin', 'python');
    if (fs.existsSync(winPython) || fs.existsSync(unixPython)) {
      assert.equal(fs.existsSync(resolved), true);
    } else {
      assert.equal(resolved === winPython || resolved === unixPython, true);
    }
  } finally {
    if (previousWorkbench === undefined) delete process.env.VIDEO_WORKBENCH_PYTHON;
    else process.env.VIDEO_WORKBENCH_PYTHON = previousWorkbench;
    if (previousHyper === undefined) delete process.env.HYPERFRAMES_PYTHON;
    else process.env.HYPERFRAMES_PYTHON = previousHyper;
  }
});
