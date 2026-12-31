/**
 * 画面编排（预览与成片共用）。
 * 成片预览通过 iframe 加载服务端用本文件生成的同一份 HTML，最终渲染也用这份 HTML，
 * 因此预览和成片的画面、文字颜色、时长完全一致。
 */
import { STYLE_BG, BGMS } from './samples.js';
import { selectedImage, aspectSize, sceneNarration } from './scenes.js';

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 文字颜色规则：
 * - 有配图：配图上加深色遮罩，文字一律用白色 + 深色描边阴影（深色夜景配图也清晰）。
 * - 无配图：水墨风格是浅色背景，用深色字；其余风格背景偏深，用白色字。
 */
export function textTone(project, hasImg) {
  if (hasImg) return 'light';
  return project.style === 'ink' ? 'dark' : 'light';
}

function sceneContent(project, sc) {
  const t = sc.texts;
  let h = '';
  if (t.kind === 'title') {
    if (t.intro) h += '<div class="small">' + esc(t.intro) + '</div>';
    h += '<div class="title-main">' + esc(t.main) + '</div>';
    if (t.sub) h += '<div class="line rv" data-at="0.35">' + esc(t.sub) + '</div>';
  } else if (t.kind === 'poemline' || t.kind === 'review') {
    h += '<div class="poem">';
    t.lines.forEach((ln, i) => {
      let cls = '';
      if (t.kind === 'poemline') {
        if (i > t.active) cls = 'later';
        else if (i === t.active) cls = 'cur';
        else cls = 'dim';
      }
      const chars = Array.from(String(ln));
      const text =
        t.kind === 'poemline' && i === t.active
          ? chars.map((c, j) => '<span class="ch" data-k="' + j + '" data-n="' + chars.length + '">' + esc(c) + '</span>').join('')
          : esc(ln);
      h += '<div class="line ' + cls + '">' + text + '</div>';
    });
    h += '</div>';
    if (t.sub) h += '<div class="small' + (t.kind === 'poemline' ? ' rv" data-at="0.55' : '') + '">' + esc(t.sub) + '</div>';
  } else if (t.kind === 'strokes') {
    h += '<div class="big">' + esc(t.main) + '</div><div class="strokes">';
    const n = t.strokes || 3;
    for (let i = 0; i < n; i++) h += '<span class="rv" data-at="' + ((i + 1) / (n + 1)).toFixed(3) + '"></span>';
    h += '</div><div class="small">' + esc(t.sub) + '</div>';
  } else if (t.kind === 'grid') {
    h += '<div class="grid4"><i style="top:0"></i><i style="top:33%"></i><i style="top:66%"></i><i style="top:100%"></i><b class="reveal-x">' + esc(t.main) + '</b></div>';
    h += '<div class="small">' + esc(t.sub) + '</div>';
  } else if (t.kind === 'words') {
    h += '<div class="big mid"' + (project.tpl === 'pinyin' ? ' style="font-family:Georgia,serif"' : '') + '>' + esc(t.main) + '</div><div>';
    const ws = t.words || [];
    ws.forEach((w, i) => {
      h += '<span class="word rv" data-at="' + ((i + 1) / (ws.length + 1)).toFixed(3) + '">' + esc(w) + '</span>';
    });
    h += '</div><div class="small">' + esc(t.sub) + '</div>';
  } else {
    h += '<div class="big"' + (t.serif ? ' style="font-family:Georgia,serif"' : '') + '>' + esc(t.main) + '</div>';
    if (t.py) h += '<div class="py rv" data-at="0.3">' + esc(t.py) + '</div>';
    if (t.sub) h += '<div class="small">' + esc(t.sub) + '</div>';
  }
  return h;
}

export function stageCss(width, height, port) {
  const px = (a, b) => (port ? a : b) + 'px';
  return [
    'html,body{margin:0;padding:0;background:#000;overflow:hidden}',
    '#root{position:relative;width:' + width + 'px;height:' + height + 'px;overflow:hidden;background:#111;font-family:-apple-system,"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif}',
    '.layer{position:absolute;inset:0}',
    '.bg{background-size:cover;background-position:center}',
    '.shade{background:linear-gradient(180deg,rgba(0,0,0,.28),rgba(0,0,0,.55))}',
    '.scene{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:6%;box-sizing:border-box}',
    '.scene.tone-light{color:#fff;text-shadow:0 3px 10px rgba(0,0,0,.85),0 0 4px rgba(0,0,0,.9),2px 2px 0 rgba(0,0,0,.55),-2px -2px 0 rgba(0,0,0,.55),2px -2px 0 rgba(0,0,0,.55),-2px 2px 0 rgba(0,0,0,.55)}',
    '.scene.tone-dark{color:#1f2430;text-shadow:0 1px 0 rgba(255,255,255,.5)}',
    '.scene.style-ink{font-family:"Kaiti SC","STKaiti","KaiTi","Noto Serif CJK SC",serif}',
    '.big{font-size:' + px(260, 300) + ';font-weight:800;line-height:1}',
    '.big.mid{font-size:' + px(200, 220) + '}',
    '.title-main{font-size:' + px(120, 140) + ';font-weight:800;line-height:1.2}',
    '.py{font-size:' + px(80, 90) + ';font-weight:700;letter-spacing:4px}',
    '.line{font-size:' + px(60, 72) + ';margin:8px 0}',
    '.small{font-size:' + px(48, 52) + ';opacity:.95;margin-top:22px;max-width:90%;line-height:1.45}',
    '.poem .line{font-size:' + px(76, 84) + ';margin:10px 0;line-height:1.35}',
    '.poem .line.cur{color:#ffe08a;font-weight:700}',
    '.scene.tone-dark .poem .line.cur{color:#b8410e}',
    '.poem .line.dim{opacity:.55}',
    '.poem .line.later{visibility:hidden}',
    '.ch{opacity:.18}',
    '.ch.on{opacity:1}',
    '.strokes{display:flex;gap:20px;margin-top:28px}',
    '.strokes span{width:90px;height:20px;border-radius:10px;background:rgba(255,255,255,.3)}',
    '.scene.tone-dark .strokes span{background:rgba(0,0,0,.15)}',
    '.strokes span.on{background:#fff}',
    '.scene.tone-dark .strokes span.on{background:#1f2430}',
    '.grid4{position:relative;width:60%;height:340px;margin-top:16px}',
    '.grid4 i{position:absolute;left:0;right:0;border-top:5px solid rgba(255,255,255,.75)}',
    '.scene.tone-dark .grid4 i{border-top-color:rgba(0,0,0,.45)}',
    '.grid4 b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:220px;font-family:Georgia,serif}',
    '.word{display:inline-block;margin:14px 22px;padding:10px 36px;border-radius:24px;background:rgba(0,0,0,.35);font-size:' + px(64, 72) + '}',
    '.scene.tone-dark .word{background:rgba(0,0,0,.08)}',
    '.word.hidden,.rv.hidden{visibility:hidden}',
    '.tag{position:absolute;top:24px;left:30px;font-size:32px;background:rgba(0,0,0,.5);color:#fff;padding:4px 20px;border-radius:14px;text-shadow:none}',
    '.sound{position:absolute;top:24px;right:30px;font-size:32px;background:rgba(0,0,0,.5);color:#fff;padding:4px 20px;border-radius:14px;text-shadow:none}',
    '.read{position:absolute;left:6%;right:6%;bottom:4%;font-size:40px;background:rgba(0,0,0,.55);color:#fff;border-radius:18px;padding:8px 20px;text-shadow:none}',
  ].join('\n');
}

/** Draws any time t (seconds). Driven by HyperFrames hf-seek when rendering, and by the preview player via postMessage. */
export const STAGE_SCRIPT = [
  '(function(){',
  '  var scenes = JSON.parse(document.getElementById("vw-scenes").textContent);',
  '  function renderAt(t, full){',
  '    for (var i=0;i<scenes.length;i++){',
  '      var s = scenes[i];',
  '      var el = document.getElementById("scene-" + i);',
  '      if(!el) continue;',
  '      var active = t >= s.start - 1e-6 && t < s.start + s.dur - 1e-6;',
  '      if (i === scenes.length - 1 && t >= s.start + s.dur - 1e-6) active = true;',
  '      el.style.visibility = active ? "visible" : "hidden";',
  '      var bg = document.getElementById("bg-" + i); if (bg) bg.style.visibility = active ? "visible" : "hidden";',
  '      var sh = document.getElementById("shade-" + i); if (sh) sh.style.visibility = active ? "visible" : "hidden";',
  '      if(!active) continue;',
  '      var pr = full ? 1 : Math.max(0, Math.min(1, (t - s.start) / s.dur));',
  '      var rvs = el.querySelectorAll(".rv");',
  '      for (var j=0;j<rvs.length;j++){',
  '        var at = parseFloat(rvs[j].getAttribute("data-at"));',
  '        var on = pr >= at;',
  '        if (rvs[j].classList.contains("word")) { rvs[j].classList.toggle("hidden", !on); continue; }',
  '        if (rvs[j].parentNode.classList.contains("strokes")) rvs[j].classList.toggle("on", on);',
  '        else rvs[j].style.visibility = on ? "visible" : "hidden";',
  '      }',
  '      var chs = el.querySelectorAll(".ch");',
  '      for (var k=0;k<chs.length;k++){',
  '        var n = +chs[k].getAttribute("data-n"), kk = +chs[k].getAttribute("data-k");',
  '        var cnt = full ? n : Math.max(1, Math.ceil(Math.min(1, pr / 0.5) * n));',
  '        chs[k].classList.toggle("on", kk < cnt);',
  '      }',
  '      var rx = el.querySelector(".reveal-x");',
  '      if (rx){ var rr = full ? 1 : Math.min(1, pr / 0.7); rx.style.clipPath = "inset(0 " + ((1-rr)*100) + "% 0 0)"; }',
  '    }',
  '  }',
  '  window.__vwRenderAt = renderAt;',
  '  window.addEventListener("hf-seek", function(e){ renderAt(e.detail.time, false); });',
  '  window.addEventListener("message", function(e){',
  '    var d = e.data || {};',
  '    if (d.type === "vw-seek") renderAt(+d.time || 0, !!d.full);',
  '  });',
  '  renderAt(0, false);',
  '  if (window.parent !== window) window.parent.postMessage({ type: "vw-ready" }, "*");',
  '})();',
].join('\n');

export function buildStageHtml(project, { bgUrl = '', narrationFiles = [], bgmFile = null } = {}) {
  const scenes = project.scenes || [];
  const { width, height } = aspectSize(project.aspect || 'land');
  const port = project.aspect === 'port';
  const img = selectedImage(project);
  const bgSrc = bgUrl || (img && img.url) || '';
  let t = 0;
  const parts = [];
  const timing = [];
  scenes.forEach((sc, i) => {
    const start = Math.round(t * 1000) / 1000;
    const useBg = !!(sc.useImg && img && bgSrc);
    const bg = useBg
      ? '<div class="clip layer bg" id="bg-' + i + '" data-start="' + start + '" data-duration="' + sc.dur + '" data-track-index="0" style="background-image:url(\'' + esc(bgSrc) + '\')"></div>'
      : '<div class="clip layer bg" id="bg-' + i + '" data-start="' + start + '" data-duration="' + sc.dur + '" data-track-index="0" style="background:' + (STYLE_BG[project.style] || STYLE_BG.fresh) + '"></div>';
    const shade = useBg
      ? '<div class="clip layer shade" id="shade-' + i + '" data-start="' + start + '" data-duration="' + sc.dur + '" data-track-index="1"></div>'
      : '';
    const tone = textTone(project, useBg);
    let inner = '';
    inner += '<span class="tag">画面 ' + (i + 1) + ' · ' + esc(sc.name) + '</span>';
    const bgmName = (BGMS[project.bgm ?? 0] || {}).name || '';
    inner += '<span class="sound">' + (project.readOn !== false ? '🔊 朗读' : '🔇 朗读关') + ' · ' + (project.bgmOn !== false ? '🎵 ' + esc(bgmName) : '背景音乐关') + '</span>';
    inner += sceneContent(project, sc);
    if (project.readOn !== false) {
      const rt = sceneNarration(project, sc);
      if (rt) inner += '<div class="read">朗读：' + esc(rt) + '</div>';
    }
    parts.push(
      bg + shade +
        '<section class="clip layer" id="scene-' + i + '" data-start="' + start + '" data-duration="' + sc.dur + '" data-track-index="2">' +
        '<div class="scene style-' + esc(project.style) + ' tone-' + tone + '">' + inner + '</div></section>'
    );
    if (narrationFiles[i]) {
      parts.push('<audio src="' + esc(narrationFiles[i]) + '" data-start="' + start + '" data-duration="' + sc.dur + '" data-track-index="10"></audio>');
    }
    timing.push({ start, dur: sc.dur });
    t += sc.dur;
  });
  const total = Math.round(t * 1000) / 1000;
  if (bgmFile && project.bgmOn !== false) {
    parts.push('<audio src="' + esc(bgmFile) + '" data-start="0" data-duration="' + total + '" data-track-index="11" data-volume="0.22"></audio>');
  }
  return (
    '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8" />\n<title>' + esc(project.input || '成片') + '</title>\n<style>' +
    stageCss(width, height, port) +
    '</style>\n</head>\n<body>\n<div id="root" data-composition-id="root" data-start="0" data-duration="' + total + '" data-width="' + width + '" data-height="' + height + '">\n' +
    parts.join('\n') +
    '\n</div>\n<script type="application/json" id="vw-scenes">' + JSON.stringify(timing) + '<\/script>\n<script>' + STAGE_SCRIPT + '<\/script>\n</body>\n</html>\n'
  );
}
