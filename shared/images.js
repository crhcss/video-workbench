/** SVG placeholder artwork for sample / fallback image candidates. Text is overlaid by layout, not baked into images. */

function svgURL(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function art(kind, c1, c2, emoji) {
  let deco = '';
  if (kind === 'ink')
    deco =
      '<ellipse cx="200" cy="360" rx="260" ry="70" fill="rgba(40,50,60,.25)"/><ellipse cx="560" cy="390" rx="320" ry="80" fill="rgba(40,50,60,.18)"/><circle cx="620" cy="110" r="46" fill="rgba(255,255,255,.55)"/>';
  else if (kind === 'night')
    deco =
      '<circle cx="600" cy="120" r="60" fill="#f7e7a8"/><circle cx="200" cy="80" r="3" fill="#fff"/><circle cx="320" cy="150" r="2" fill="#fff"/><circle cx="120" cy="200" r="2" fill="#fff"/><path d="M0 380 Q200 300 400 370 T800 350 V450 H0Z" fill="rgba(0,0,0,.35)"/>';
  else if (kind === 'hill')
    deco =
      '<path d="M0 450 L220 180 L360 330 L520 140 L800 450Z" fill="rgba(255,255,255,.35)"/><circle cx="660" cy="90" r="40" fill="rgba(255,255,255,.5)"/>';
  else if (kind === 'paper')
    deco =
      '<rect x="60" y="50" width="680" height="350" rx="18" fill="rgba(255,255,255,.35)"/><path d="M400 50 V400 M60 225 H740" stroke="rgba(0,0,0,.08)" stroke-width="3"/>';
  else if (kind === 'product')
    deco =
      '<rect x="320" y="110" width="160" height="250" rx="30" fill="rgba(255,255,255,.85)"/><rect x="320" y="110" width="160" height="56" rx="26" fill="rgba(0,0,0,.55)"/><circle cx="400" cy="290" r="20" fill="#e07a3f"/>';
  else deco = '<circle cx="680" cy="360" r="120" fill="rgba(255,255,255,.12)"/>';
  return svgURL(
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' +
      c1 +
      '"/><stop offset="1" stop-color="' +
      c2 +
      '"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/>' +
      deco +
      (emoji ? '<text x="110" y="400" font-size="90" text-anchor="middle">' + emoji + '</text>' : '') +
      '</svg>'
  );
}

export function imageSets(tpl, batch, label = '示例配图（未配置图片模型）') {
  const alt = batch % 2 === 1;
  if (tpl === 'poem')
    return alt
      ? [
          { id: 'p-b1', name: '月下小舟', url: art('night', '#243b55', '#141e30'), src: label },
          { id: 'p-b2', name: '远山明月', url: art('ink', '#dfe6e9', '#b2bec3'), src: label },
          { id: 'p-b3', name: '窗前月光', url: art('night', '#2c3e50', '#4ca1af'), src: label },
        ]
      : [
          { id: 'p-a1', name: '明月夜', url: art('night', '#1d2b64', '#0b1026'), src: label },
          { id: 'p-a2', name: '水墨山水', url: art('ink', '#ece9e6', '#a8b0b5'), src: label },
          { id: 'p-a3', name: '古风庭院', url: art('hill', '#c9d6df', '#52616b'), src: label },
        ];
  if (tpl === 'literacy')
    return alt
      ? [
          { id: 'l-b1', name: '青山云海', url: art('hill', '#56ab2f', '#a8e063'), src: label },
          { id: 'l-b2', name: '卡通小山', url: art('hill', '#f6d365', '#fda085', '⛰️'), src: label },
          { id: 'l-b3', name: '田字格', url: art('paper', '#fdfbfb', '#ebedee'), src: label },
        ]
      : [
          { id: 'l-a1', name: '高山图画', url: art('hill', '#7ec8e3', '#3a7ca5'), src: label },
          { id: 'l-a2', name: '宝宝和山', url: art('hill', '#ffd6a5', '#ff9f68', '🧒'), src: label },
          { id: 'l-a3', name: '水墨山', url: art('ink', '#ece9e6', '#a8b0b5'), src: label },
        ];
  if (tpl === 'pinyin')
    return alt
      ? [
          { id: 'y-b1', name: '彩色字母卡', url: art('paper', '#a1c4fd', '#c2e9fb'), src: label },
          { id: 'y-b2', name: '卡通教室', url: art('paper', '#fbc2eb', '#a6c1ee'), src: label },
          { id: 'y-b3', name: '气球背景', url: art('', '#fddb92', '#d1fdff', '🎈'), src: label },
        ]
      : [
          { id: 'y-a1', name: '四线三格卡片', url: art('paper', '#f6d365', '#fda085'), src: label },
          { id: 'y-a2', name: '口型示意', url: art('', '#ffecd2', '#fcb69f', '👄'), src: label },
          { id: 'y-a3', name: '宝宝学拼音', url: art('', '#ffd6a5', '#ff9f68', '🧒'), src: label },
        ];
  return alt
    ? [
        { id: 'g-b1', name: '产品 · 暖色台面', url: art('product', '#f7971e', '#7a3e00'), src: label },
        { id: 'g-b2', name: '产品 · 户外', url: art('product', '#56ab2f', '#1d3b10'), src: label },
        { id: 'g-b3', name: '产品 · 清晨', url: art('product', '#fdfbfb', '#c9d6df'), src: label },
      ]
    : [
        { id: 'g-a1', name: '产品 · 深蓝背景', url: art('product', '#3f5efb', '#1b2559'), src: label },
        { id: 'g-a2', name: '产品 · 简洁白底', url: art('product', '#e0eafc', '#cfdef3'), src: label },
        { id: 'g-a3', name: '产品 · 厨房场景', url: art('product', '#ffecd2', '#fcb69f'), src: label },
      ];
}
