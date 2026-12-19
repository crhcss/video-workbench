/** Detect local generation tool (HyperFrames + FFmpeg). User-facing copy avoids tech jargon. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSettings, ROOT } from './settings.js';
import { ttsAvailable } from './tts.js';

export function checkLocalTool() {
  const settings = loadSettings();
  if (settings.toolOverrideMissing) {
    return {
      ok: false,
      message: '没有找到本地生成工具',
      detail: '演示：本地生成工具不可用（设置中的开关）',
      ffmpeg: false,
      hyperframes: false,
      chrome: false,
      tts: false,
    };
  }

  const ffmpeg = !!spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).stdout?.includes('ffmpeg version');
  const ffprobe = !!spawnSync('ffprobe', ['-version'], { encoding: 'utf8' }).stdout?.includes('ffprobe');
  const hfBin = path.join(ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
  const hyperframes = fs.existsSync(hfBin);
  const chrome =
    !!(spawnSync('google-chrome', ['--version'], { encoding: 'utf8' }).stdout || '') ||
    !!(spawnSync('chromium', ['--version'], { encoding: 'utf8' }).stdout || '');

  const tts = ttsAvailable();

  const ok = ffmpeg && ffprobe && hyperframes;
  return {
    ok,
    message: ok ? '本地生成工具已就绪' : '没有找到本地生成工具',
    detail: ok
      ? '可以在这台电脑上合成带声音的 1080P 视频。'
      : '请确认已经安装好本地生成工具，然后点「重新检查」。',
    ffmpeg,
    ffprobe,
    hyperframes,
    chrome: !!chrome,
    tts,
  };
}
