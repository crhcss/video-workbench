(function(){
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const svgURL = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  function toast(msg){ const t=$('#toast'); t.textContent=msg; t.style.display='block'; clearTimeout(toast._t); toast._t=setTimeout(()=>t.style.display='none', 2200); }
  
  // ---- API ----
  const api = (path, opts={}) => fetch(path, {
    headers: opts.body instanceof FormData ? undefined : { 'Content-Type': 'application/json', ...(opts.headers||{}) },
    ...opts,
    body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body
  }).then(async r => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('请求失败 ' + r.status));
    return j;
  });

  let settingsPublic = { text:{}, image:{}, providers:[], toolOverrideMissing:false };
  let toolStatus = { ok:true, message:'' };
  let lastSourceTag = '示例内容（未配置模型），可以修改';
  let isSampleContent = true;
  let hasApi = true;

  function hostedToolStatus(){
    return {
      ok: false,
      message: '在线预览可以看成片效果',
      detail: '生成带声音的成片，请在自己的电脑上打开工作台。',
    };
  }

  function paintToolStatus(){
    const el = $('#toolStatus');
    if (!el) return;
    el.innerHTML = '<b style="color:' + (toolStatus.ok ? 'var(--ok)' : '#d14343') + '">' + esc(toolStatus.message) + '</b><div class="hint">' + esc(toolStatus.detail || '') + '</div>';
  }

  async function refreshTool(){
    if (!hasApi) {
      toolStatus = hostedToolStatus();
      paintToolStatus();
      return toolStatus;
    }
    toolStatus = await api('/api/tool');
    paintToolStatus();
    return toolStatus;
  }

  const openModal = id => $('#'+id).classList.add('open');
  const closeModal = id => $('#'+id).classList.remove('open');

  // ---------- 模型提供商配置 ----------
  function defaultTextProvider(){
    return state.providers.find(p => p.type === 'text' && p.isDefault && p.models.length)
      || state.providers.find(p => p.type === 'text' && p.models.length) || null;
  }
  function ensureSelection(){
    const valid = state.selected && state.providers.find(p => p.id === state.selected.pid && p.models.includes(state.selected.model));
    if (valid) return;
    const p = defaultTextProvider();
    state.selected = p ? { pid:p.id, model:p.models[0] } : null;
  }
  function selectedLabel(){
    const p = state.selected && state.providers.find(x => x.id === state.selected.pid);
    if (!p || !state.selected.model) return null;
    return { provider:p.name, model:state.selected.model, full:p.name + ' · ' + state.selected.model };
  }
  function selectedTextModel(){ return state.selected ? state.selected.model : ''; }
  function selectedTextProviderId(){ return state.selected ? state.selected.pid : ''; }
  function syncModelEntry(){
    const s = selectedLabel();
    const name = $('#modelEntryName'), desc = $('#modelEntryDesc');
    if (name) name.textContent = '生成模型：' + (s ? s.full : '示例内容');
    if (desc) desc.textContent = s ? (s.provider + ' 下的模型') : '点击选择模型';
  }

  async function refreshSettings(){
    settingsPublic = await api('/api/settings');
    state.providers = settingsPublic.providers || [];
    ensureSelection();
    syncModelEntry();
    renderCfgList();
  }

  async function persistProviders(){
    const payload = state.providers.map(p => ({
      id:p.id, name:p.name, type:p.type, endpoint:p.endpoint, models:p.models.slice(),
      key: p.pendingKey || '', isDefault:!!p.isDefault,
    }));
    settingsPublic = await api('/api/settings', { method:'POST', body:{ providers: payload } });
    state.providers = settingsPublic.providers || [];
    ensureSelection();
    syncModelEntry();
    renderCfgList();
  }

  function renderCfgList(){
    const box = $('#cfgList');
    if (!box) return;
    if (!state.providers.length){
      box.innerHTML = '<div class="empty">还没有模型提供商，点上方「新增提供商」添加。</div>';
      return;
    }
    box.innerHTML = state.providers.map(p => {
      const ic = p.type === 'text' ? '✍️' : '🖼️';
      const tags = p.models.length
        ? p.models.map(m => '<span class="model-tag">' + esc(m) + '<span class="x" data-del-model="' + esc(m) + '" title="移除">×</span></span>').join('')
        : '<span class="muted" style="font-size:12px">暂无模型</span>';
      return '<div class="cfg ' + (p.isDefault?'def':'') + '" data-pid="' + esc(p.id) + '">' +
        '<div class="top"><div class="ic">' + ic + '</div>' +
        '<div class="body"><div class="t"><b>' + esc(p.name) + '</b><span class="kind ' + p.type + '">' + (p.type==='text'?'文本':'图片') + '</span>' + (p.isDefault?'<span class="pill ok">默认</span>':'') + '</div>' +
        '<div class="kv">接口：' + esc(p.endpoint || '未填') + (p.keySet ? ' · 密钥 ' + esc(p.keyMasked) : '') + '</div></div>' +
        '<div class="ops">' + (p.isDefault?'':'<button class="small" data-act="def" data-id="' + esc(p.id) + '">设为默认</button>') +
        '<button class="small" data-act="edit" data-id="' + esc(p.id) + '">编辑</button>' +
        '<button class="small danger" data-act="del" data-id="' + esc(p.id) + '">删除</button></div></div>' +
        '<div class="models">' + tags + '</div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="small link" data-act="addmodels" data-id="' + esc(p.id) + '">＋ 批量添加模型</button></div></div>';
    }).join('');
    $$('#cfgList [data-act]').forEach(b => b.onclick = () => cfgAction(b.dataset.act, b.dataset.id));
    $$('#cfgList [data-del-model]').forEach(x => x.onclick = () => delModel(x.closest('.cfg').dataset.pid, x.dataset.delModel));
  }

  function cfgAction(act, id){
    const p = state.providers.find(x => x.id === id);
    if (!p) return;
    if (act === 'def'){
      if (p.type !== 'text'){ toast('只有文本提供商能设为默认'); return; }
      state.providers.forEach(x => { x.isDefault = x.type === 'text' ? (x.id === id) : false; });
      persistProviders().then(() => toast('已设为默认')).catch(e => toast(String(e.message||e)));
    } else if (act === 'edit'){ openCfgForm(p, 'settings'); }
    else if (act === 'del'){
      if (!confirm('删除提供商「' + p.name + '」及其下所有模型？')) return;
      state.providers = state.providers.filter(x => x.id !== id);
      persistProviders().then(() => toast('已删除')).catch(e => toast(String(e.message||e)));
    } else if (act === 'addmodels'){ openBatch(id); }
  }

  function delModel(pid, model){
    const p = state.providers.find(x => x.id === pid);
    if (!p) return;
    p.models = p.models.filter(m => m !== model);
    if (state.selected && state.selected.pid === pid && state.selected.model === model) state.selected = null;
    persistProviders().then(() => toast('已移除模型')).catch(e => toast(String(e.message||e)));
  }

  function renderChecklist(hostSel, models, checked){
    const host = $(hostSel);
    if (!models || !models.length){ host.innerHTML = '<div class="empty" style="padding:14px">接口没有返回可用模型</div>'; return; }
    host.innerHTML = '<div class="chk-toolbar"><b>获取到 ' + models.length + ' 个模型</b><span class="spacer"></span>' +
      '<button class="link" data-ck="all">全选</button><button class="link" data-ck="none">清空</button></div>' +
      '<div class="chk-list">' + models.map(m => '<label class="chk"><input type="checkbox" value="' + esc(m) + '" ' + ((checked||[]).includes(m)?'checked':'') + ' /><span>' + esc(m) + '</span></label>').join('') + '</div>';
    $$('[data-ck]', host).forEach(b => b.onclick = () => { const on = b.dataset.ck === 'all'; $$('input[type=checkbox]', host).forEach(c => { c.checked = on; }); });
  }
  function checkedIn(hostSel){ return $$('input[type=checkbox]:checked', $(hostSel)).map(c => c.value); }

  let cfgEditingId = null, cfgFrom = 'settings';
  function openCfgForm(p, from){
    cfgEditingId = p ? p.id : null; cfgFrom = from || 'settings';
    $('#cfgTitle').textContent = p ? '编辑模型提供商' : '新增模型提供商';
    $('#fName').value = p ? p.name : '';
    $('#fType').value = p ? p.type : 'text';
    $('#fEndpoint').value = p ? p.endpoint : '';
    $('#fKey').value = '';
    $('#fKey').placeholder = p && p.keySet ? ('已保存 ' + (p.keyMasked || '')) : '用于读取模型列表与生成';
    $('#fetchStatus').textContent = p ? '已带出该提供商的 baseUrl，可直接获取模型列表。' : '填好 baseUrl 和密钥后，点「获取模型列表」。';
    $('#fetchResult').innerHTML = '';
    closeModal(from === 'picker' ? 'pickerModal' : 'settingsModal');
    openModal('cfgModal');
  }
  function backFromCfg(){
    closeModal('cfgModal');
    if (cfgFrom === 'picker'){ renderPicker(); openModal('pickerModal'); }
    else { renderCfgList(); openModal('settingsModal'); }
  }
  $('#btnFetch').onclick = async function(){
    const endpoint = $('#fEndpoint').value.trim(), key = $('#fKey').value.trim();
    if (!endpoint){ toast('请先填写 baseUrl'); return; }
    if (!key && !cfgEditingId){ toast('请填写密钥'); return; }
    const btn = this; const old = btn.textContent;
    btn.disabled = true; btn.innerHTML = '<span class="spinner-sm"></span>获取中…';
    try {
      const result = await api('/api/models', { method:'POST', body:{ endpoint, key } });
      const existing = cfgEditingId ? (state.providers.find(x => x.id === cfgEditingId) || {}).models || [] : [];
      renderChecklist('#fetchResult', result.models || [], existing.length ? existing : (result.models || []));
      $('#fetchStatus').textContent = '已获取 ' + (result.models || []).length + ' 个模型，勾选需要保存的（默认全选）。';
      toast('模型列表已返回');
    } catch (e) {
      $('#fetchStatus').textContent = '读取失败：' + String(e.message || e);
    } finally {
      btn.disabled = false; btn.textContent = old;
    }
  };
  $('#btnCfgSave').onclick = async () => {
    const name = $('#fName').value.trim();
    if (!name){ toast('请填写提供商名称'); return; }
    const models = checkedIn('#fetchResult');
    if (!models.length){ toast('请先获取并勾选至少一个模型'); return; }
    const type = $('#fType').value, endpoint = $('#fEndpoint').value.trim(), key = $('#fKey').value.trim();
    const data = { name, type, endpoint, models };
    let savedId;
    if (cfgEditingId){
      const p = state.providers.find(x => x.id === cfgEditingId);
      Object.assign(p, data);
      if (key) p.pendingKey = key;
      savedId = p.id;
    } else {
      savedId = 'p_' + Date.now().toString(36);
      state.providers.push(Object.assign({ id:savedId, isDefault:false, pendingKey:key }, data));
    }
    try {
      await persistProviders();
      if (cfgFrom === 'picker' && type === 'text') state.selected = { pid: savedId, model: models[0] };
      syncModelEntry();
      backFromCfg(); toast('已保存：' + models.length + ' 个模型');
    } catch (e){ toast(String(e.message||e)); }
  };

  let batchTarget = null;
  function openBatch(pid){
    batchTarget = pid;
    const p = state.providers.find(x => x.id === pid);
    if (!p) return;
    $('#batchFor').textContent = '提供商：' + p.name + '　当前已有 ' + p.models.length + ' 个模型';
    $('#bEndpoint').value = p.endpoint || ''; $('#bKey').value = '';
    $('#bKey').placeholder = p.keySet ? ('已保存 ' + (p.keyMasked || '')) : '用于读取模型列表';
    $('#batchStatus').textContent = '已带出 baseUrl，点「获取模型列表」读取该提供商的模型。';
    $('#batchResult').innerHTML = '';
    closeModal('settingsModal'); openModal('batchModal');
  }
  $('#btnBatchFetch').onclick = async function(){
    const endpoint = $('#bEndpoint').value.trim(), key = $('#bKey').value.trim();
    if (!endpoint){ toast('请先填写 baseUrl'); return; }
    const btn = this; const old = btn.textContent;
    btn.disabled = true; btn.innerHTML = '<span class="spinner-sm"></span>获取中…';
    try {
      const result = await api('/api/models', { method:'POST', body:{ endpoint, key } });
      const p = state.providers.find(x => x.id === batchTarget);
      renderChecklist('#batchResult', result.models || [], (p && p.models) || []);
      $('#batchStatus').textContent = '已获取 ' + (result.models || []).length + ' 个模型，默认勾选已有的；勾选要新增的即可。';
    } catch (e) {
      $('#batchStatus').textContent = '读取失败：' + String(e.message || e);
    } finally {
      btn.disabled = false; btn.textContent = old;
    }
  };
  $('#btnBatchSave').onclick = async () => {
    const p = state.providers.find(x => x.id === batchTarget);
    if (!p) return;
    const add = checkedIn('#batchResult');
    if (!add.length){ toast('请勾选至少一个模型'); return; }
    add.forEach(m => { if (!p.models.includes(m)) p.models.push(m); });
    const key = $('#bKey').value.trim();
    if (key) p.pendingKey = key;
    try {
      await persistProviders(); closeModal('batchModal'); renderCfgList(); openModal('settingsModal');
      toast('已保存，共 ' + p.models.length + ' 个模型');
    } catch (e){ toast(String(e.message||e)); }
  };

  function renderPicker(){
    const groups = state.providers.filter(p => p.type === 'text' && p.models.length);
    const box = $('#pickList');
    if (!groups.length){ box.innerHTML = '<div class="empty">还没有文本模型，点下方「新增模型提供商」添加。</div>'; return; }
    box.innerHTML = groups.map(p => {
      const rows = p.models.map(m => {
        const on = state.selected && state.selected.pid === p.id && state.selected.model === m;
        return '<div class="pick ' + (on?'on':'') + '" data-pid="' + esc(p.id) + '" data-model="' + esc(m) + '" tabindex="0"><span class="ic">✍️</span><span class="meta"><b>' + esc(m) + (p.isDefault?' · 默认提供商':'') + '</b><span>' + esc(p.endpoint || '') + '</span></span><span class="check">' + (on?'✓':'') + '</span></div>';
      }).join('');
      return '<div class="pick-group"><div class="ghead">🏢 ' + esc(p.name) + ' <span class="pill">' + p.models.length + ' 个模型</span></div>' + rows + '</div>';
    }).join('');
    $$('#pickList .pick').forEach(el => {
      const pick = () => {
        state.selected = { pid: el.dataset.pid, model: el.dataset.model };
        syncModelEntry(); renderPicker();
        if (P() && P().versions && P().versions.length){
          $('#regenBanner').style.display = 'block';
          $('#regenBanner').textContent = '已切换到「' + selectedLabel().full + '」，点「重新生成内容」用新模型重做。';
        }
      };
      el.onclick = pick; el.onkeydown = e => { if (e.key === 'Enter') pick(); };
    });
  }
  function openPicker(){ ensureSelection(); renderPicker(); openModal('pickerModal'); }

  // ---------- 示意配图 ----------
  function art(kind, c1, c2, emoji){
    let deco = '';
    if(kind === 'ink') deco = '<ellipse cx="200" cy="360" rx="260" ry="70" fill="rgba(40,50,60,.25)"/><ellipse cx="560" cy="390" rx="320" ry="80" fill="rgba(40,50,60,.18)"/><circle cx="620" cy="110" r="46" fill="rgba(255,255,255,.55)"/>';
    else if(kind === 'night') deco = '<circle cx="600" cy="120" r="60" fill="#f7e7a8"/><circle cx="200" cy="80" r="3" fill="#fff"/><circle cx="320" cy="150" r="2" fill="#fff"/><circle cx="120" cy="200" r="2" fill="#fff"/><path d="M0 380 Q200 300 400 370 T800 350 V450 H0Z" fill="rgba(0,0,0,.35)"/>';
    else if(kind === 'hill') deco = '<path d="M0 450 L220 180 L360 330 L520 140 L800 450Z" fill="rgba(255,255,255,.35)"/><circle cx="660" cy="90" r="40" fill="rgba(255,255,255,.5)"/>';
    else if(kind === 'paper') deco = '<rect x="60" y="50" width="680" height="350" rx="18" fill="rgba(255,255,255,.35)"/><path d="M400 50 V400 M60 225 H740" stroke="rgba(0,0,0,.08)" stroke-width="3"/>';
    else if(kind === 'product') deco = '<rect x="320" y="110" width="160" height="250" rx="30" fill="rgba(255,255,255,.85)"/><rect x="320" y="110" width="160" height="56" rx="26" fill="rgba(0,0,0,.55)"/><circle cx="400" cy="290" r="20" fill="#e07a3f"/>';
    else deco = '<circle cx="680" cy="360" r="120" fill="rgba(255,255,255,.12)"/>';
    return svgURL('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/>' + deco + (emoji ? '<text x="110" y="400" font-size="90" text-anchor="middle">' + emoji + '</text>' : '') + '</svg>');
  }

  const TPL = {
    literacy: { name:'识字学习视频', aspect:'land', ask:'想让宝宝学哪个字？', hint:'只写一个字就可以，读音、意思、组词和配图都会帮你准备好。', ph:'山', sample:'山' },
    poem:     { name:'古诗词视频', aspect:'land', ask:'想做哪一首诗？', hint:'只写诗题就可以，作者、诗句、解释、朗读稿和配图都会帮你准备好。', ph:'静夜思', sample:'静夜思' },
    pinyin:   { name:'拼音学习视频', aspect:'land', ask:'想学哪个拼音？', hint:'只写一个拼音就可以，类型、读法、示例字词和配图都会帮你准备好。', ph:'b', sample:'b' },
    promo:    { name:'产品宣传片', aspect:'land', ask:'想宣传什么？', hint:'写一个标题或一句话就可以，文案和配图都会帮你准备好。', ph:'便携咖啡机', sample:'便携咖啡机' },
    social:   { name:'社媒竖屏短片', aspect:'port', ask:'想做一条什么样的竖屏短片？', hint:'写一个标题或一句话就可以，文案和配图都会帮你准备好。', ph:'便携咖啡机', sample:'便携咖啡机' }
  };
  const STYLES = [ ['fresh','清新'], ['ink','水墨'], ['cartoon','卡通'], ['simple','简约'] ];
  const STYLE_BG = {
    fresh: 'linear-gradient(135deg,#7ed6c1,#3a9ad9)', ink: 'linear-gradient(160deg,#e8e4dc,#9aa3a8)',
    cartoon: 'linear-gradient(135deg,#ffd36b,#ff7eb3)', simple: 'linear-gradient(135deg,#2f3545,#171b26)'
  };
  const BGMS = ['轻柔钢琴', '快乐童谣', '古风古筝'];
  const PACE = { short: 0.75, normal: 1, long: 1.3 };
  const PACE_NAME = { short:'短一点', normal:'刚好', long:'长一点' };

  // ---------- 内置示例内容（原型代替模型输出） ----------
  const POEMS = {
    '静夜思': { author:'唐 · 李白', lines:['床前明月光','疑是地上霜','举头望明月','低头思故乡'], explain:['明亮的月光洒在床前','好像地上铺了一层白霜','抬头看看天上的明月','低下头思念家乡'] },
    '春晓': { author:'唐 · 孟浩然', lines:['春眠不觉晓','处处闻啼鸟','夜来风雨声','花落知多少'], explain:['春天睡得香，不知不觉天已亮','到处都能听到鸟儿的叫声','想起昨夜的风雨声','不知道花儿落了多少'] },
    '咏鹅': { author:'唐 · 骆宾王', lines:['鹅，鹅，鹅','曲项向天歌','白毛浮绿水','红掌拨清波'], explain:['鹅呀，鹅呀，鹅','弯着脖子朝着天空叫','白色的羽毛浮在绿水上','红色的脚掌划着清清的水波'] }
  };
  const LIT = {
    '山': { pinyin:'shān', meaning:'地面上高高隆起的部分', words:['高山','山水','爬山'] },
    '月': { pinyin:'yuè', meaning:'月亮，夜里天上明亮的星球', words:['月亮','月光','明月'] },
    '水': { pinyin:'shuǐ', meaning:'没有颜色、没有味道的液体', words:['河水','水果','喝水'] }
  };
  const PIN = {
    'b': { kind:'声母', hint:'双唇闭紧，突然放开，声音轻短', examples:['bā 八','bà 爸','bō 波'] },
    'p': { kind:'声母', hint:'双唇闭紧，突然放开，送出一口气', examples:['pá 爬','píng 苹'] },
    'a': { kind:'韵母', hint:'嘴巴张大，声音响亮', examples:['ā 阿姨','mā 妈'] },
    'ang': { kind:'韵母', hint:'嘴巴张大，声音从鼻腔出来', examples:['áng 昂','bāng 帮'] }
  };

  function imageSets(tpl, batch){
    const alt = batch % 2 === 1;
    const gen = '图片模型生成（示意）';
    if(tpl === 'poem') return alt ? [
      { id:'p-b1', name:'月下小舟', url: art('night','#243b55','#141e30'), src: gen },
      { id:'p-b2', name:'远山明月', url: art('ink','#dfe6e9','#b2bec3'), src: gen },
      { id:'p-b3', name:'窗前月光', url: art('night','#2c3e50','#4ca1af'), src: gen }
    ] : [
      { id:'p-a1', name:'明月夜', url: art('night','#1d2b64','#0b1026'), src: gen },
      { id:'p-a2', name:'水墨山水', url: art('ink','#ece9e6','#a8b0b5'), src: gen },
      { id:'p-a3', name:'古风庭院', url: art('hill','#c9d6df','#52616b'), src: gen }
    ];
    if(tpl === 'literacy') return alt ? [
      { id:'l-b1', name:'青山云海', url: art('hill','#56ab2f','#a8e063'), src: gen },
      { id:'l-b2', name:'卡通小山', url: art('hill','#f6d365','#fda085','⛰️'), src: gen },
      { id:'l-b3', name:'田字格', url: art('paper','#fdfbfb','#ebedee'), src: gen }
    ] : [
      { id:'l-a1', name:'高山图画', url: art('hill','#7ec8e3','#3a7ca5'), src: gen },
      { id:'l-a2', name:'宝宝和山', url: art('hill','#ffd6a5','#ff9f68','🧒'), src: gen },
      { id:'l-a3', name:'水墨山', url: art('ink','#ece9e6','#a8b0b5'), src: gen }
    ];
    if(tpl === 'pinyin') return alt ? [
      { id:'y-b1', name:'彩色字母卡', url: art('paper','#a1c4fd','#c2e9fb'), src: gen },
      { id:'y-b2', name:'卡通教室', url: art('paper','#fbc2eb','#a6c1ee'), src: gen },
      { id:'y-b3', name:'气球背景', url: art('', '#fddb92','#d1fdff','🎈'), src: gen }
    ] : [
      { id:'y-a1', name:'四线三格卡片', url: art('paper','#f6d365','#fda085'), src: gen },
      { id:'y-a2', name:'口型示意', url: art('', '#ffecd2','#fcb69f','👄'), src: gen },
      { id:'y-a3', name:'宝宝学拼音', url: art('', '#ffd6a5','#ff9f68','🧒'), src: gen }
    ];
    return alt ? [
      { id:'g-b1', name:'产品 · 暖色台面', url: art('product','#f7971e','#7a3e00'), src: gen },
      { id:'g-b2', name:'产品 · 户外', url: art('product','#56ab2f','#1d3b10'), src: gen },
      { id:'g-b3', name:'产品 · 清晨', url: art('product','#fdfbfb','#c9d6df'), src: gen }
    ] : [
      { id:'g-a1', name:'产品 · 深蓝背景', url: art('product','#3f5efb','#1b2559'), src: gen },
      { id:'g-a2', name:'产品 · 简洁白底', url: art('product','#e0eafc','#cfdef3'), src: gen },
      { id:'g-a3', name:'产品 · 厨房场景', url: art('product','#ffecd2','#fcb69f'), src: gen }
    ];
  }

  function copyVersions(tpl, input){
    if(tpl === 'poem'){
      const d = POEMS[input] || { author:'（请核对作者）', lines:['（请核对第 1 句）','（请核对第 2 句）','（请核对第 3 句）','（请核对第 4 句）'], explain:['','','',''], unknown:true };
      return [
        { name:'原文朗读', desc:'标题、作者、诗句逐句朗读', data:{ title: input, author: d.author, lines: d.lines.slice(), explain: ['','','',''], showExplain:false } },
        { name:'加简单解释', desc:'每句诗下面配一句白话解释', data:{ title: input, author: d.author, lines: d.lines.slice(), explain: d.explain.slice(), showExplain:true } },
        { name:'给孩子讲', desc:'开头先问一个小问题，再读诗', data:{ title: input, author: d.author, lines: d.lines.slice(), explain: d.explain.slice(), showExplain:true, intro: '小朋友，你听过《' + input + '》吗？' } }
      ].map(v => Object.assign(v, { unknown: !!d.unknown }));
    }
    if(tpl === 'literacy'){
      const d = LIT[input] || { pinyin:'（请填写读音）', meaning:'（请填写意思）', words:['（组词）'] };
      return [
        { name:'标准讲解', desc:'读音、字形、意思、组词', data:{ char: input, pinyin: d.pinyin, meaning: d.meaning, words: d.words.slice(), sentence: d.sentence || '', opening: '今天我们来认识一个字' } },
        { name:'宝宝口吻', desc:'像朋友一样和宝宝说话', data:{ char: input, pinyin: d.pinyin, meaning: d.meaning, words: d.words.slice(), sentence: d.sentence || '', opening: '宝宝，今天的好朋友是谁呢？' } }
      ];
    }
    if(tpl === 'pinyin'){
      const d = PIN[input] || { kind: input.length > 1 ? '音节' : '声母', hint:'（请填写读法提示）', examples:['（示例字词）'] };
      return [
        { name:'标准讲解', desc:'写法、读法、示例字词', data:{ py: input, kind: d.kind, hint: d.hint, examples: d.examples.slice(), opening: '今天我们来学' + d.kind } },
        { name:'儿歌节奏', desc:'用轻快的口吻带读', data:{ py: input, kind: d.kind, hint: d.hint, examples: d.examples.slice(), opening: '拼音王国真奇妙，今天认识 ' + input } }
      ];
    }
    const t = input;
    if(tpl === 'promo') return [
      { name:'简洁大气', desc:'突出产品与口号', data:{ title: t, opening: t + ' · 全新登场', points:['一键萃取，醇香即刻拥有','小巧机身，随身携带','Type-C 充电，续航一整天'], ending:'把咖啡馆，装进你的包里' } },
      { name:'生活场景', desc:'从日常场景切入', data:{ title: t, opening: '忙了一早上，也要好好喝杯咖啡', points:['办公室、旅途、露营都能用','30 秒出一杯现磨咖啡'], ending: t + '，陪你去每一个地方' } }
    ];
    return [
      { name:'开头抛问题', desc:'前 3 秒吸引注意', data:{ title: t, opening: '早上赶时间，也能喝到现磨？', points:['口袋大小的' + t, '一键萃取，30 秒出杯'], ending:'现在下单，立享优惠' } },
      { name:'直接讲卖点', desc:'开门见山', data:{ title: t, opening: t + '，随身的咖啡自由', points:['小巧便携','一键出杯'], ending:'点击了解更多' } }
    ];
  }

  // ---------- 状态 ----------
  const state = { view:'home', project:null, providers:[], selected:null, seq:1, play:null, shiziLink:null, previewObjectUrl:null };
  const WB_ORIGIN = location.origin;

  function parseShiziQuery(){
    const q = new URLSearchParams(location.search);
    if (q.get('from') !== 'shizi') return null;
    const wordsRaw = q.get('words') || '';
    return {
      sessionId: q.get('session') || '',
      char: q.get('char') || '',
      lessonId: Number(q.get('lessonId') || 0) || null,
      lessonTitle: q.get('lessonTitle') || '',
      sentence: q.get('sentence') || '',
      py: q.get('py') || '',
      meaning: q.get('meaning') || '',
      words: wordsRaw ? wordsRaw.split(/[,，、]/).map(s => s.trim()).filter(Boolean) : [],
      returnUrl: q.get('return') || '',
      resume: q.get('resume') === '1',
    };
  }

  function buildReturnUrl(link, event){
    if (!link?.returnUrl) return '';
    try {
      const u = new URL(link.returnUrl, WB_ORIGIN);
      u.searchParams.set('wbSession', link.sessionId);
      u.searchParams.set('wbEvent', event);
      u.searchParams.set('wbChar', link.char || '');
      return u.toString();
    } catch {
      return link.returnUrl;
    }
  }

  async function ensureShiziSession(link){
    const body = {
      sessionId: link.sessionId || undefined,
      char: link.char,
      lessonId: link.lessonId,
      lessonTitle: link.lessonTitle,
      sentence: link.sentence,
      py: link.py,
      meaning: link.meaning,
      words: link.words,
      returnUrl: link.returnUrl,
    };
    const session = await api('/api/shizi/session', { method:'POST', body });
    link.sessionId = session.id;
    state.shiziLink = { ...link, session };
    return session;
  }

  function renderLinkBar(){
    const el = $('#linkBar');
    const btn = $('#btnReturnShizi');
    const link = state.shiziLink;
    if (!el) return;
    if (!link) {
      el.style.display = 'none';
      if (btn) btn.style.display = 'none';
      return;
    }
    const lesson = link.lessonTitle
      ? ('第 ' + (link.lessonId || '') + ' 课「' + link.lessonTitle + '」')
      : (link.lessonId ? ('第 ' + link.lessonId + ' 课') : '识字乐园');
    el.style.display = 'flex';
    el.innerHTML = '<span>来自识字乐园 · ' + esc(lesson) + ' · 「' + esc(link.char) + '」</span>' +
      '<span class="note">做完后点「送回识字乐园」。中途返回不会改变这个字原来的状态。</span>';
    if (btn) {
      btn.style.display = '';
      btn.onclick = () => returnToShizi(false);
    }
  }

  async function persistShiziProject(){
    const link = state.shiziLink;
    const p = state.project;
    if (!link?.sessionId || !p) return;
    try {
      await api('/api/shizi/session/' + encodeURIComponent(link.sessionId) + '/project', {
        method: 'PUT',
        body: { project: projectPayload(p) },
      });
    } catch (e) {
      console.warn('保存对接草稿失败', e);
    }
  }

  async function returnToShizi(sent){
    const link = state.shiziLink;
    if (!link) return;
    await persistShiziProject();
    const url = buildReturnUrl(link, sent ? 'sent' : 'return');
    if (!url) { toast('没有返回地址'); return; }
    location.href = url;
  }

  function coverageHtml(cov){
    if (!cov) return '';
    const item = (ok, label) => '<li class="' + (ok ? 'ok' : 'miss') + '">' + (ok ? '✓' : '✗') + ' ' + label + '</li>';
    return '<div class="cov-box" data-testid="wb-coverage"><b>识字乐园教学标准（送回前自查）</b>' +
      '<div class="hint" style="margin-top:4px">只核对这些内容是否出现，不代表已经达标。</div>' +
      '<ul>' +
      item(cov.sound, '音：读音') +
      item(cov.shape, '形：字形 / 写法') +
      item(cov.meaning, '义：意思') +
      item(cov.words, '组词或短句') +
      '</ul>' +
      (cov.ok ? '' : '<div class="miss" style="margin-top:6px">还缺：' + esc((cov.missing || []).join('、')) + '</div>') +
      '</div>';
  }

  async function fetchCoverage(p){
    try {
      return await api('/api/shizi/coverage', { method:'POST', body:{ project: { ...projectPayload(p), scenes: p.scenes } } });
    } catch {
      return null;
    }
  }
  const P = () => state.project;
  function newProject(tpl){
    return { id: state.seq++, tpl, input:'', versions:[], ver:0, data:null, images:[], batch:0, imageId:null, style: tpl==='poem' ? 'ink' : 'fresh',
      aspect: TPL[tpl].aspect, pace:'normal', readOn:true, bgmOn:true, bgm:0, scenes:[], cur:0, changed:[], reviewed:false, uploads:0, advSel:null };
  }
  function show(view){
    stopPlay();
    state.view = view;
    $$('.view').forEach(v => v.classList.toggle('active', v.id === view));
    $('#btnHeaderHome').style.display = (view === 'viewHome' || state.shiziLink) ? 'none' : '';
    const ret = $('#btnReturnShizi');
    if (ret) ret.style.display = state.shiziLink ? '' : 'none';
    renderLinkBar();
    window.scrollTo(0,0);
  }
  function stepIndex(normalCur){
    if (!state.shiziLink) return normalCur;
    if (normalCur <= 2) return 1;
    if (normalCur === 3) return 2;
    if (normalCur === 4) return 3;
    return 4;
  }
  function renderSteps(el, cur){
    const names = state.shiziLink
      ? ['准备内容', '看成片效果', '生成成片', '送回识字乐园']
      : ['选类型', '填写并生成', '看成片效果', '生成成片'];
    cur = state.shiziLink ? stepIndex(cur) : cur;
    const target = $('#'+el);
    if (!target) return;
    target.innerHTML = names.map((n,i) => { const k = i+1; return (i ? '<span class="arrow">—</span>' : '') + '<span class="s ' + (k===cur?'cur':k<cur?'done':'') + '"><span class="n">' + (k<cur?'✓':k) + '</span>' + n + '</span>'; }).join('');
  }
  function projectName(p){
    const n = { literacy:'识字', poem:'古诗词', pinyin:'拼音', promo:'宣传片', social:'竖屏短片' }[p.tpl];
    return n + ' · ' + (p.input || '未填写');
  }

  // ---------- 首页 ----------
  $$('.tpl').forEach(c => c.onclick = () => { state.project = newProject(c.dataset.tpl); renderInput(); show('viewWork'); });
  $('#btnHeaderHome').onclick = () => {
    if (state.shiziLink) { returnToShizi(false); return; }
    state.project = null; refreshSettings().catch(()=>{}); refreshTool().catch(()=>{});
    show('viewHome');
  };

  // ---------- 填写并生成（合并页） ----------
  function renderInput(){
    const p = P(); const t = TPL[p.tpl];
    renderSteps('stepsWork', 2);
    $('#inputTitle').textContent = t.ask;
    $('#inputHint').textContent = t.hint;
    const inp = $('#oneInput'); inp.placeholder = t.ph; inp.value = p.input;
    syncModelEntry();
  }
  $('#btnTrySample').onclick = () => { const p = P(); p.input = TPL[p.tpl].sample; $('#oneInput').value = p.input; };
  $('#oneInput').oninput = e => { P().input = e.target.value; };
  $('#oneInput').onkeydown = e => { if(e.key === 'Enter') $('#btnPrepare').click(); };
  $('#modelEntry').onclick = openPicker;
  $('#modelEntry').onkeydown = e => { if (e.key === 'Enter') openPicker(); };
  $('#btnWorkPrev').onclick = () => { state.project = null; show('viewHome'); };
  $('#btnWorkBackHome').onclick = () => { state.project = null; show('viewHome'); };
  $('#btnWorkNext').onclick = () => {
    if (!P() || !P().versions || !P().versions.length){ toast('请先填写内容并点「帮我准备内容」'); return; }
    $('#btnToFilm').click();
  };

  function applyPrepareResult(p, result){
    p.versions = result.versions;
    p.ver = 0; p.data = JSON.parse(JSON.stringify(p.versions[0].data));
    p.batch = 0; p.images = result.images;
    p.imageId = p.images[0] ? p.images[0].id : null;
    p.style = result.defaultStyle || p.style;
    p.aspect = result.defaultAspect || p.aspect;
    lastSourceTag = result.sourceTag;
    isSampleContent = !!result.isSample;
  }

  function applyHostedSeed(tpl, data, seed){
    if (!seed || tpl !== 'literacy' || !data) return;
    if (seed.pinyin) data.pinyin = seed.pinyin;
    if (seed.meaning) data.meaning = seed.meaning;
    if (Array.isArray(seed.words) && seed.words.length) data.words = seed.words.slice();
    if (seed.sentence !== undefined) data.sentence = String(seed.sentence || '');
  }

  function localPrepare(tpl, input, seed){
    const versions = copyVersions(tpl, input);
    versions.forEach((version) => {
      applyHostedSeed(tpl, version.data, seed);
      if (window.hostedDefaultRead) version.data.read = window.hostedDefaultRead(tpl, version.data);
    });
    return {
      versions,
      images: imageSets(tpl, 0),
      sourceTag: '示例内容（未配置模型），可以修改',
      isSample: true,
      defaultStyle: tpl === 'poem' ? 'ink' : 'fresh',
      defaultAspect: TPL[tpl].aspect,
    };
  }

  function waitForHostedStage(){
    if (window.buildHostedStageHtml) return Promise.resolve();
    return new Promise((resolve) => {
      window.addEventListener('hosted-stage-ready', () => resolve(), { once: true });
      setTimeout(resolve, 1500);
    });
  }

  async function syncHostedPreview(p, seq){
    await waitForHostedStage();
    if (seq !== p.previewSeq) return false;
    if (!window.buildHostedStageHtml) { buildScenes(p); return true; }
    if (!p.scenes || !p.scenes.length) buildScenes(p);
    const bgmFiles = window.hostedBgmFiles || ['soft-piano.wav', 'happy-kids.wav', 'guzheng.wav'];
    const bgmFile = p.bgmOn !== false ? '/assets/bgm/' + bgmFiles[p.bgm ?? 0] : null;
    const html = window.buildHostedStageHtml(p, { bgmFile });
    if (state.previewObjectUrl) URL.revokeObjectURL(state.previewObjectUrl);
    state.previewObjectUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    p.previewUrl = state.previewObjectUrl;
    p.previewSize = p.aspect === 'port' ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };
    return true;
  }

  async function detectApi(){
    try {
      const response = await fetch('/api/health');
      hasApi = response.ok;
    } catch {
      hasApi = false;
    }
    const pill = $('#envPill');
    if (pill) pill.textContent = hasApi ? '本机工作台' : '在线预览';
  }

  function readHostedUpload(file){
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({
        id: 'up-' + Date.now(),
        name: file.name || '上传文件',
        url: reader.result,
        src: '本地上传',
        kind: /\.(mp4|webm|mov)$/i.test(file.name || '') ? 'video' : 'image',
        upload: true,
      });
      reader.onerror = () => reject(new Error('没有读到文件'));
      reader.readAsDataURL(file);
    });
  }

  async function bootWorkbench(){
    await detectApi();
    if (hasApi) refreshSettings().catch(() => {});
    refreshTool().catch(() => {});
    bootFromShizi();
  }

  async function runPrepare(){
    const p = P(); p.input = $('#oneInput').value.trim();
    if(!p.input){ toast('请先写一个' + ({literacy:'字', poem:'诗题', pinyin:'拼音'}[p.tpl] || '标题')); return; }
    $('#resultPanel').style.display = 'block';
    renderSteps('stepsWork', 2);
    $('#preparedLoading').style.display = 'block'; $('#preparedBody').style.display = 'none';
    $('#regenBanner').style.display = 'none';
    $('#loadingText').textContent = '正在根据「' + p.input + '」准备文字和配图…';
    try {
      const seed = (state.shiziLink && p.tpl === 'literacy') ? {
        pinyin: state.shiziLink.py,
        meaning: state.shiziLink.meaning,
        words: state.shiziLink.words,
        sentence: state.shiziLink.sentence,
      } : undefined;
      const result = hasApi
        ? await api('/api/prepare', { method:'POST', body:{ tpl:p.tpl, input:p.input, seed, textModel: selectedTextModel(), textProviderId: selectedTextProviderId() } })
        : localPrepare(p.tpl, p.input, seed);
      applyPrepareResult(p, result);
      if (state.shiziLink && p.tpl === 'literacy') {
        const sentence = state.shiziLink.sentence || '';
        p.versions.forEach(v => { if (v.data) v.data.sentence = v.data.sentence || sentence; });
        if (p.data) p.data.sentence = p.data.sentence || sentence;
      }
      $('#preparedLoading').style.display = 'none'; $('#preparedBody').style.display = 'block';
      renderPrepared();
      $('#resultPanel').scrollIntoView({ behavior:'smooth', block:'nearest' });
    } catch (e) {
      $('#preparedLoading').style.display = 'none';
      $('#resultPanel').style.display = 'none';
      toast(String(e.message || e));
    }
  }
  $('#btnPrepare').onclick = runPrepare;
  $('#btnRegenContent').onclick = () => {
    const s = selectedLabel();
    runPrepare().then(() => {
      if (s) { const b = $('#regenBanner'); b.style.display = 'block'; b.textContent = '已用「' + s.full + '」重新生成一批新内容，可继续修改。'; }
    });
  };

  // ---------- 预生成结果 ----------
  function sourceText(){
    return lastSourceTag || '示例内容（未配置模型），可以修改';
  }
  function renderPrepared(){
    const p = P();
    renderSteps('stepsWork', 2);
    $('#preparedTitle').textContent = '已根据「' + p.input + '」准备好内容';
    $('#sourceTag').textContent = sourceText();
    $('#copyVersions').innerHTML = p.versions.map((v,i) => '<div class="ver ' + (i===p.ver?'on':'') + '" data-ver="' + i + '" data-testid="copy-ver-' + i + '"><span>' + esc(v.name) + '</span><small>' + esc(v.desc) + '</small></div>').join('');
    $$('#copyVersions [data-ver]').forEach(el => el.onclick = () => { p.ver = +el.dataset.ver; p.data = JSON.parse(JSON.stringify(p.versions[p.ver].data)); renderPrepared(); });
    renderCopyFields($('#copyFields'), true);
    renderImageCandidates();
    $('#styleChoices').innerHTML = STYLES.map(([k,n]) => '<div class="choice ' + (p.style===k?'on':'') + '" data-style="' + k + '" data-testid="style-' + k + '" style="min-width:110px"><div style="height:40px;border-radius:8px;background:' + STYLE_BG[k] + ';margin-bottom:6px"></div><b>' + n + '</b></div>').join('');
    $$('#styleChoices [data-style]').forEach(el => el.onclick = () => { p.style = el.dataset.style; renderPrepared(); });
  }
  // 文案字段（结果页和调优面板共用）
  function copyFieldDefs(p){
    const d = p.data; const f = [];
    if(p.tpl === 'poem'){
      if(d.intro !== undefined) f.push(['intro', '开头语']);
      f.push(['title', '标题'], ['author', '作者']);
      d.lines.forEach((_, i) => f.push(['line' + i, '第 ' + (i+1) + ' 句']));
      if(d.showExplain) d.explain.forEach((_, i) => f.push(['explain' + i, '第 ' + (i+1) + ' 句解释']));
      f.push(['read', '朗读稿']);
    } else if(p.tpl === 'literacy'){
      f.push(['opening','开头语'], ['char','要学的字'], ['pinyin','读音'], ['meaning','意思'], ['words','组词']);
      if (state.shiziLink || (p.data && p.data.sentence !== undefined && p.data.sentence !== null)) {
        f.push(['sentence','短句']);
      }
      f.push(['read','朗读稿']);
    } else if(p.tpl === 'pinyin'){
      f.push(['opening','开头语'], ['py','拼音'], ['kind','类型'], ['hint','读法提示'], ['examples','示例字词'], ['read','朗读稿']);
    } else {
      f.push(['opening','开场语']);
      d.points.forEach((_, i) => f.push(['point' + i, '卖点 ' + (i+1)]));
      f.push(['ending','结尾'], ['read','朗读稿']);
    }
    return f;
  }
  function defaultRead(p){
    const d = p.data;
    if(p.tpl === 'poem') return (d.intro ? d.intro + ' ' : '') + d.title + '，' + d.author + '。' + d.lines.join('，');
    if(p.tpl === 'literacy'){
      const parts = [d.char + '，' + d.pinyin, d.meaning, (d.words || []).join('，')];
      if (String(d.sentence || '').trim()) parts.push(String(d.sentence).trim());
      return parts.filter(Boolean).join('。');
    }
    if(p.tpl === 'pinyin') return d.py + '，' + d.hint + '。' + d.examples.join('，');
    return [d.opening].concat(d.points, [d.ending]).join('。');
  }
  function getField(p, key){
    const d = p.data;
    if(key === 'read') return d.read ?? defaultRead(p);
    if(/^line\d+$/.test(key)) return d.lines[+key.slice(4)];
    if(/^explain\d+$/.test(key)) return d.explain[+key.slice(7)];
    if(/^point\d+$/.test(key)) return d.points[+key.slice(5)];
    if(key === 'words') return d.words.join('、');
    if(key === 'examples') return d.examples.join('、');
    return d[key];
  }
  function setField(p, key, val){
    const d = p.data;
    if(key === 'read') d.read = val;
    else if(/^line\d+$/.test(key)) d.lines[+key.slice(4)] = val;
    else if(/^explain\d+$/.test(key)) d.explain[+key.slice(7)] = val;
    else if(/^point\d+$/.test(key)) d.points[+key.slice(5)] = val;
    else if(key === 'words') d.words = val.split(/[、,，\s]+/).filter(Boolean);
    else if(key === 'examples') d.examples = val.split(/[、,，]+/).map(x => x.trim()).filter(Boolean);
    else d[key] = val;
    if(key !== 'read') d.read = undefined; // 朗读稿跟随文字更新，除非用户单独改过；简化处理：文字改动后重新生成朗读稿
  }
  function renderCopyFields(box, compact, live){
    const p = P();
    const unknown = p.versions[p.ver] && p.versions[p.ver].unknown;
    box.innerHTML = (unknown ? '<div class="changed" style="display:block;margin-bottom:8px">这个诗题不在示例里，下面是草稿，请核对诗句是否正确。</div>' : '')
      + copyFieldDefs(p).map(([k, label]) => '<div class="field" style="margin-top:' + (compact?'6px':'10px') + '"><label style="font-size:' + (compact?'12px':'14px') + ';font-weight:' + (compact?'400':'600') + '">' + label + '</label><input type="text" data-copy="' + k + '" data-testid="' + (live?'tune-':'copy-') + k + '" value="' + esc(getField(p, k)) + '" /></div>').join('');
    $$('[data-copy]', box).forEach(inp => inp.oninput = () => {
      setField(p, inp.dataset.copy, inp.value);
      if(live){ markChanged('修改了文字'); renderFilmStageOnly(); resyncFilm(renderFilmStageOnly); }
    });
  }
  function renderImageCandidates(){
    const p = P();
    const all = p.images.concat([{ id:'none', name:'不用配图', url:null }]);
    $('#imageCandidates').innerHTML = all.map(m => '<div class="imgc ' + (p.imageId===m.id || (!p.imageId && m.id==='none') ? 'on':'') + '" data-img="' + m.id + '" data-testid="img-' + m.id + '">' + (m.url ? '<div class="th" style="background-image:url(\'' + m.url + '\')"></div>' : '<div class="th">不使用配图</div>') + (m.src ? '<span class="src">' + esc(m.src) + '</span>' : '') + (m.kind==='video' ? '<span class="v">▶ 片段</span>' : '') + esc(m.name) + '</div>').join('');
    $$('#imageCandidates [data-img]').forEach(el => el.onclick = () => { p.imageId = el.dataset.img === 'none' ? null : el.dataset.img; renderImageCandidates(); });
  }
  function regenImages(){
    const p = P(); p.batch++;
    const ups = p.images.filter(m => m.upload);
    p.images = imageSets(p.tpl, p.batch).concat(ups);
    p.imageId = p.images[0].id;
  }
  $('#btnRegenImages').onclick = async () => {
    const p = P();
    try {
      const r = hasApi
        ? await api('/api/images/regen', { method:'POST', body:{ tpl:p.tpl, input:p.input, batch:p.batch } })
        : { images: imageSets(p.tpl, p.batch + 1) };
      p.batch++;
      const ups = p.images.filter(m => m.upload);
      p.images = r.images.concat(ups);
      p.imageId = p.images[0].id;
      renderImageCandidates();
      toast('已重新生成一批配图');
    } catch(e){ toast(String(e.message||e)); }
  };
  function projectPayload(p){
    return { tpl:p.tpl, input:p.input, data:p.data, images:p.images, imageId:p.imageId, style:p.style, aspect:p.aspect,
      pace:p.pace, readOn:p.readOn, bgmOn:p.bgmOn, bgm:p.bgm, advEdits:p.advEdits || null };
  }
  // 从服务端取得与最终渲染完全相同的画面（同一份 HTML、同一套时长，含朗读时长）
  async function syncPreview(){
    const p = P();
    const seq = (p.previewSeq = (p.previewSeq || 0) + 1);
    try {
      if (!hasApi) return syncHostedPreview(p, seq);
      const r = await api('/api/preview', { method:'POST', body:{ project: projectPayload(p) } });
      if (seq !== p.previewSeq) return false;
      p.scenes = r.scenes; p.previewUrl = r.url; p.previewSize = { w:r.width, h:r.height };
      return true;
    } catch (e) { buildScenes(); return syncHostedPreview(p, seq); }
  }
  let resyncTimer = null;
  function resyncFilm(after){
    clearTimeout(resyncTimer);
    resyncTimer = setTimeout(async () => {
      stopPlay();
      const ok = await syncPreview();
      if (ok === false) return;
      if (after) after(); else renderFilm();
    }, 250);
  }
  $('#btnToFilm').onclick = async () => {
    const p = P(); p.changed = []; p.reviewed = false;
    await syncPreview();
    p.cur = 0; renderFilm(); show('viewFilm');
  };

  // ---------- 画面编排 ----------
  function selectedImage(p){ return p.imageId ? p.images.find(m => m.id === p.imageId) : null; }
  function buildScenes(p = P()){
    const d = p.data; const img = selectedImage(p); const k = PACE[p.pace];
    const old = p.scenes;
    const S = [];
    const add = (name, dur, texts, useImg=true) => S.push({ id:'sc' + (state.seq++), name, base: dur, dur: Math.round(dur * k * 10) / 10, texts, useImg: !!img && useImg });
    if(p.tpl === 'poem'){
      add('标题', 3, { kind:'title', main: d.title, sub: d.author, intro: d.intro || '' });
      d.lines.forEach((ln, i) => add('第 ' + (i+1) + ' 句', 4, { kind:'poemline', lines: d.lines, active: i, sub: d.showExplain ? (d.explain[i] || '') : '' }));
      add('全诗回顾', 5, { kind:'review', lines: d.lines, sub: d.title + ' · ' + d.author });
    } else if(p.tpl === 'literacy'){
      add('开场', 3, { kind:'big', main: d.char, sub: d.opening });
      add('读一读', 4, { kind:'big', main: d.char, py: d.pinyin, sub: '读一读：' + d.pinyin });
      add('看字形', 5, { kind:'strokes', main: d.char, sub: '看字形，跟着写一写', strokes: 3 });
      add('意思', 4, { kind:'big', main: d.char, sub: d.meaning });
      add('组词', 5, { kind:'words', main: d.char, words: d.words || [], sub: '组词' });
      if (String(d.sentence || '').trim()) add('短句', 4, { kind:'big', main: d.char, sub: String(d.sentence).trim() });
      add('跟我读', 3, { kind:'big', main: d.char, py: d.pinyin, sub: '跟我读一遍：' + d.char });
    } else if(p.tpl === 'pinyin'){
      add('开场', 3, { kind:'big', main: d.py, sub: d.opening, serif:true });
      add('写法', 5, { kind:'grid', main: d.py, sub: '看一看，' + d.py + ' 是怎么写的' });
      add('读法', 4, { kind:'big', main: d.py, sub: d.hint, serif:true });
      add('示例字词', 5, { kind:'words', main: d.py, words: d.examples, sub: '拼一拼，读一读' });
      add('跟我读', 3, { kind:'big', main: d.py, sub: '跟我读：' + d.py, serif:true });
    } else {
      add('开场', 4, { kind:'title', main: d.opening, sub: '' });
      add('产品展示', 5, { kind:'title', main: '', sub: '展示产品外观' });
      d.points.forEach((pt, i) => add('卖点 ' + (i+1), 4, { kind:'title', main: pt, sub: '' }));
      add('结尾', 4, { kind:'title', main: d.ending, sub: '' });
    }
    // 保留进阶编辑中对单个画面的修改
    if(p.advEdits) S.forEach((s, i) => { const e = p.advEdits[i]; if(e){ if(e.sub !== undefined) s.texts.sub = e.sub; if(e.dur) s.dur = e.dur; } });
    p.scenes = S;
    if(p.cur >= S.length) p.cur = Math.max(0, S.length - 1);
  }
  const totalDur = p => Math.round(p.scenes.reduce((a,s) => a + s.dur, 0) * 10) / 10;

  // ---------- 画面渲染 ----------
  // prog: 0..1 当前画面内的进度；null 表示显示完整状态
  function sceneInner(p, sc, idx, prog){
    const t = sc.texts; const st = 'style-' + p.style;
    const pr = prog === null ? 1 : prog;
    let h = '<span class="tag">画面 ' + (idx+1) + ' · ' + esc(sc.name) + '</span>';
    h += '<span class="sound">' + (p.readOn ? '🔊 朗读' : '🔇 朗读关') + ' · ' + (p.bgmOn ? '🎵 ' + esc(BGMS[p.bgm]) : '背景音乐关') + '</span>';
    const vis = (frac) => pr >= frac;
    if(t.kind === 'title'){
      if(t.intro) h += '<div class="small">' + esc(t.intro) + '</div>';
      h += '<div class="title-main">' + esc(t.main) + '</div>';
      if(t.sub) h += '<div class="line" style="opacity:' + (vis(0.35) ? 1 : 0) + '">' + esc(t.sub) + '</div>';
    } else if(t.kind === 'poemline' || t.kind === 'review'){
      h += '<div class="poem">';
      t.lines.forEach((ln, i) => {
        let cls = '';
        if(t.kind === 'poemline'){
          if(i > t.active) cls = 'hidden';
          else if(i === t.active) cls = 'cur';
          else cls = 'dim';
        }
        let text = esc(ln);
        if(t.kind === 'poemline' && i === t.active && prog !== null){
          const n = Math.max(1, Math.ceil(Math.min(1, pr / 0.5) * ln.length));
          text = esc(ln.slice(0, n));
        }
        h += '<div class="line ' + cls + '">' + text + '</div>';
      });
      h += '</div>';
      if(t.sub) h += '<div class="small" style="opacity:' + (t.kind==='poemline' && !vis(0.55) ? 0 : 1) + '">' + esc(t.sub) + '</div>';
    } else if(t.kind === 'strokes'){
      h += '<div class="big">' + esc(t.main) + '</div><div class="strokes">' + Array.from({length: t.strokes}, (_, i) => '<span class="' + (vis((i+1)/(t.strokes+1)) ? 'on' : '') + '"></span>').join('') + '</div>';
      h += '<div class="small">' + esc(t.sub) + '</div>';
    } else if(t.kind === 'grid'){
      const reveal = prog === null ? 1 : Math.min(1, pr / 0.7);
      h += '<div class="grid4"><i style="top:0"></i><i style="top:33%"></i><i style="top:66%"></i><i style="top:100%"></i><b style="clip-path:inset(0 ' + ((1-reveal)*100) + '% 0 0)">' + esc(t.main) + '</b></div>';
      h += '<div class="small">' + esc(t.sub) + '</div>';
    } else if(t.kind === 'words'){
      h += '<div class="big" style="font-size:84px' + (p.tpl==='pinyin'?';font-family:Georgia,serif':'') + '">' + esc(t.main) + '</div><div>';
      (t.words || []).forEach((w, i) => h += '<span class="word line ' + (vis((i+1)/((t.words.length||1)+1)) ? '' : 'hidden') + '">' + esc(w) + '</span>');
      h += '</div><div class="small">' + esc(t.sub) + '</div>';
    } else {
      h += '<div class="big"' + (t.serif ? ' style="font-family:Georgia,serif"' : '') + '>' + esc(t.main) + '</div>';
      if(t.py) h += '<div class="py" style="opacity:' + (vis(0.3) ? 1 : 0) + '">' + esc(t.py) + '</div>';
      if(t.sub) h += '<div class="small">' + esc(t.sub) + '</div>';
    }
    if(p.readOn){
      const rt = readTextFor(p, sc);
      if(rt) h += '<div class="read">朗读：' + esc(rt) + '</div>';
    }
    const img = selectedImage(p);
    let bgStyle = 'background:' + STYLE_BG[p.style];
    if(img && img.url && sc.useImg) bgStyle = 'background-image:url(\'' + img.url + '\')';
    return { bgStyle, inner: '<div class="scene ' + st + '">' + h + '</div>' };
  }
  function readTextFor(p, sc){
    const t = sc.texts;
    if(t.kind === 'poemline') return t.lines[t.active];
    if(t.kind === 'review') return t.lines.join('，');
    if(t.kind === 'words') return (t.words || []).join('，');
    return [t.main, t.py, t.sub].filter(Boolean).join('，');
  }
  function sceneStart(p, idx){ let a = 0; for(let i=0;i<idx;i++) a += p.scenes[i].dur; return a; }
  // 预览直接显示服务端生成的成片画面 HTML（与最终渲染同一份），按比例缩小
  function paintStage(el, p, idx, prog, kb){
    if(!p.scenes[idx]){ el.innerHTML = '<div class="scene">没有画面</div>'; return; }
    if(!p.previewUrl){ return; }
    let f = el.querySelector('iframe.vw-frame');
    if(!f){
      el.innerHTML = '';
      f = document.createElement('iframe');
      f.className = 'vw-frame';
      f.setAttribute('data-testid', el.id === 'stage' ? 'stage-frame' : 'adv-frame');
      f.setAttribute('scrolling', 'no');
      f.style.cssText = 'position:absolute;left:0;top:0;border:0;transform-origin:0 0;pointer-events:none;background:#000';
      el.appendChild(f);
    }
    const port = p.aspect === 'port';
    const W = port ? 1080 : 1920, H = port ? 1920 : 1080;
    f.style.width = W + 'px'; f.style.height = H + 'px';
    const fit = () => { const k = el.clientWidth / W; f.style.transform = 'scale(' + k + ')'; };
    fit();
    const start = sceneStart(p, idx);
    const full = prog === null || prog === undefined;
    const time = full ? Math.max(start, start + p.scenes[idx].dur - 0.001) : start + prog * p.scenes[idx].dur;
    const send = () => { try { fit(); f.contentWindow.postMessage({ type:'vw-seek', time, full }, '*'); } catch(e){} };
    f._send = send;
    if(f.dataset.url !== p.previewUrl){
      f.dataset.url = p.previewUrl;
      f.onload = () => send();
      f.src = p.previewUrl;
    } else send();
  }

  // ---------- 成片预览 ----------
  function renderFilm(){
    const p = P();
    renderSteps('stepsFilm', 3);
    const stage = $('#stage'); stage.className = 'stage ' + p.aspect;
    const land = p.aspect === 'land';
    $('#filmAspect').textContent = (land ? '横屏 16:9 · 1920×1080' : '竖屏 9:16 · 1080×1920');
    $('#filmSound').textContent = '声音：' + ([p.readOn ? '朗读' : null, p.bgmOn ? '背景音乐（' + BGMS[p.bgm] + '）' : null].filter(Boolean).join(' + ') || '无');
    paintStage(stage, p, p.cur, null, false);
    renderTimeline(0);
    $('#sceneThumbs').innerHTML = p.scenes.map((s,i) => '<div class="t ' + (i===p.cur?'on':'') + '" data-scene="' + i + '" data-testid="scene-thumb-' + i + '"><b>' + (i+1) + '. ' + esc(s.name) + '</b>' + s.dur + ' 秒</div>').join('');
    $$('#sceneThumbs [data-scene]').forEach(el => el.onclick = () => { stopPlay(); p.cur = +el.dataset.scene; renderFilm(); });
    const img = selectedImage(p);
    const used = p.scenes.filter(s => s.useImg).length;
    $('#filmSummary').innerHTML = '<span class="pill">' + p.scenes.length + ' 个画面 · 共 ' + totalDur(p) + ' 秒 · 节奏' + PACE_NAME[p.pace] + '</span>'
      + '<span class="pill">风格：' + STYLES.find(s => s[0]===p.style)[1] + '</span>'
      + '<span class="pill">文案：' + esc(p.versions[p.ver].name) + '</span>'
      + (img ? '<span class="sharednote" data-testid="shared-note" style="padding:2px 8px">配图「' + esc(img.name) + '」用在 ' + used + ' 个画面中，同一张图，外观一致</span>' : '<span class="pill">不用配图</span>');
    renderTune();
    const covHost = $('#filmCoverage');
    if (covHost) {
      if (state.shiziLink && p.tpl === 'literacy') {
        covHost.style.display = 'block';
        covHost.innerHTML = '正在核对教学标准…';
        fetchCoverage(p).then((cov) => {
          if (P() !== p) return;
          covHost.innerHTML = coverageHtml(cov) || '';
        }).catch(() => { covHost.innerHTML = ''; });
      } else {
        covHost.style.display = 'none';
        covHost.innerHTML = '';
      }
    }
    persistShiziProject();
  }
  function renderFilmStageOnly(){ paintStage($('#stage'), P(), P().cur, null, false); renderTimeline(0); }
  function renderTimeline(elapsedTotal){
    const p = P();
    let acc = 0;
    $('#timeline').innerHTML = p.scenes.map((s,i) => {
      const start = acc; acc += s.dur;
      let cls = '', fill = 0;
      if(elapsedTotal >= acc) { cls = 'done'; }
      else if(elapsedTotal > start){ fill = (elapsedTotal - start) / s.dur * 100; cls = 'cur'; }
      return '<div class="seg ' + cls + (i===p.cur && !state.play ? ' cur' : '') + '" data-tl="' + i + '" style="flex:' + s.dur + '"><div class="fill" style="' + (fill ? 'width:' + fill + '%' : '') + '"></div><span>' + (i+1) + '</span></div>';
    }).join('');
    $$('#timeline [data-tl]').forEach(el => el.onclick = () => { stopPlay(); p.cur = +el.dataset.tl; renderFilm(); });
    const total = totalDur(p);
    let before = 0; for(let i=0;i<p.cur;i++) before += p.scenes[i].dur;
    const shown = state.play ? elapsedTotal : before;
    $('#filmTime').textContent = shown.toFixed(1) + ' 秒 / 共 ' + total + ' 秒';
  }
  function filmAudio(p, action, time){
    const f = $('#stage iframe.vw-frame');
    if(!f || !f.contentDocument) return;
    const auds = Array.from(f.contentDocument.querySelectorAll('audio'));
    auds.forEach(a => {
      if(action === 'stop'){ a.pause(); return; }
      const st = parseFloat(a.getAttribute('data-start') || '0');
      const du = parseFloat(a.getAttribute('data-duration') || '0');
      const vol = a.getAttribute('data-volume');
      a.volume = vol ? Math.max(0, Math.min(1, parseFloat(vol))) : 1;
      if(time >= st && time < st + du){
        if(a.paused){ try { a.currentTime = time - st; } catch(e){} a.play().catch(() => {}); }
      } else if(!a.paused) a.pause();
    });
  }
  function stopPlay(){
    filmAudio(P() || {}, 'stop');
    if(state.play){ cancelAnimationFrame(state.play.raf); state.play = null; }
    const b = $('#btnPlayFilm'); if(b) b.textContent = '▶ 播放整片（看成片效果）';
  }
  function playFilm(){
    const p = P();
    if(state.play){ stopPlay(); renderFilm(); return; }
    const t0 = performance.now();
    filmAudio(p, 'play', 0);
    state.play = { raf: 0 };
    $('#btnPlayFilm').textContent = '⏸ 暂停';
    const total = totalDur(p);
    const tick = () => {
      if(!state.play) return;
      const el = (performance.now() - t0) / 1000 * 4; // 示意：以 4 倍速度播放？否，按真实时间
      const time = (performance.now() - t0) / 1000;
      if(time >= total){
        p.reviewed = true;
        stopPlay(); p.cur = p.scenes.length - 1; renderFilm();
        $('#filmTime').textContent = total + ' 秒 / 共 ' + total + ' 秒 · 播放完毕';
        return;
      }
      let acc = 0, idx = 0;
      for(let i=0;i<p.scenes.length;i++){ if(time < acc + p.scenes[i].dur){ idx = i; break; } acc += p.scenes[i].dur; }
      p.cur = idx;
      const prog = (time - acc) / p.scenes[idx].dur;
      paintStage($('#stage'), p, idx, prog, true);
      filmAudio(p, 'play', time);
      renderTimeline(time);
      $$('#sceneThumbs .t').forEach((e,i) => e.classList.toggle('on', i===idx));
      state.play.raf = requestAnimationFrame(tick);
    };
    state.play.raf = requestAnimationFrame(tick);
  }
  $('#btnPlayFilm').onclick = playFilm;
  $('#btnReplay').onclick = () => { stopPlay(); P().cur = 0; playFilm(); };
  $('#btnPrevScene').onclick = () => { stopPlay(); const p = P(); p.cur = Math.max(0, p.cur-1); renderFilm(); };
  $('#btnNextScene').onclick = () => { stopPlay(); const p = P(); p.cur = Math.min(p.scenes.length-1, p.cur+1); renderFilm(); };

  // ---------- 调优 ----------
  function markChanged(what){
    const p = P();
    if(!p.changed.includes(what)) p.changed.push(what);
    p.reviewed = false;
  }
  function renderTune(){
    const p = P();
    $('#copyVerName').textContent = '当前：' + p.versions[p.ver].name;
    renderCopyFields($('#tuneText'), true, true);
    const all = p.images.concat([{ id:'none', name:'不用', url:null }]);
    $('#tuneImages').innerHTML = all.map(m => '<div class="m ' + ((p.imageId===m.id) || (!p.imageId && m.id==='none') ? 'on':'') + '" data-timg="' + m.id + '" data-testid="tune-img-' + m.id + '" style="' + (m.url ? 'background-image:url(\'' + m.url + '\')' : '') + '" title="' + esc(m.name) + '">' + (m.url ? '' : '不用') + '</div>').join('');
    $$('#tuneImages [data-timg]').forEach(el => el.onclick = () => { p.imageId = el.dataset.timg === 'none' ? null : el.dataset.timg; markChanged('换了配图'); renderFilm(); resyncFilm(); });
    $('#tuneStyles').innerHTML = STYLES.map(([k,n]) => '<button data-tstyle="' + k + '" data-testid="tune-style-' + k + '" class="' + (p.style===k?'on':'') + '">' + n + '</button>').join('');
    $$('#tuneStyles [data-tstyle]').forEach(b => b.onclick = () => { p.style = b.dataset.tstyle; markChanged('换了画面风格'); renderFilm(); resyncFilm(); });
    $$('#tunePace button').forEach(b => { b.classList.toggle('on', b.dataset.pace === p.pace); b.onclick = () => { p.pace = b.dataset.pace; markChanged('调整了节奏'); renderFilm(); resyncFilm(); }; });
    $('#tuneRead').checked = p.readOn; $('#tuneBgm').checked = p.bgmOn;
    $('#bgmName').textContent = '当前：' + BGMS[p.bgm];
    $$('#tuneAspect button').forEach(b => b.classList.toggle('on', b.dataset.aspect === p.aspect));
    const note = $('#changedNote');
    if(p.changed.length && !p.reviewed){ note.style.display = 'block'; note.textContent = '已调整：' + p.changed.join('、') + '。请先重新看一遍成片效果。'; }
    else note.style.display = 'none';
  }
  $('#btnNextCopy').onclick = () => { const p = P(); p.ver = (p.ver + 1) % p.versions.length; p.data = JSON.parse(JSON.stringify(p.versions[p.ver].data)); markChanged('换了一版文案'); renderFilm(); resyncFilm(); toast('已换成「' + p.versions[p.ver].name + '」'); };
  $('#btnTuneRegen').onclick = () => { regenImages(); markChanged('重新生成了配图'); renderFilm(); resyncFilm(); toast('已重新生成一批配图'); };
  $('#tuneRead').onchange = e => { P().readOn = e.target.checked; markChanged('调整了朗读'); renderFilm(); resyncFilm(); };
  $('#tuneBgm').onchange = e => { P().bgmOn = e.target.checked; markChanged('调整了背景音乐'); renderFilm(); resyncFilm(); };
  $('#btnNextBgm').onclick = () => { const p = P(); p.bgm = (p.bgm + 1) % BGMS.length; p.bgmOn = true; markChanged('换了背景音乐'); renderFilm(); resyncFilm(); };
  $$('#tuneAspect button').forEach(b => b.onclick = () => { P().aspect = b.dataset.aspect; markChanged('换了画幅'); renderFilm(); resyncFilm(); });
  $('#btnFilmBack').onclick = () => { renderPrepared(); show('viewWork'); };

  // ---------- 生成成片（仅确认后） ----------
  $('#btnConfirmMake').onclick = () => startMake();
  async function startMake(){
    const p = P();
    stopPlay();
    if(p.changed && p.changed.length && !p.reviewed){
      toast('调整后请先重新看一遍成片效果');
      return;
    }
    show('viewExport');
    renderSteps('stepsExport', 4);
    $('#exportTitle').textContent = '正在生成成片…';
    $('#exportSub').textContent = '正在本机合成画面、朗读和背景音乐';
    $('#exportProgressBox').style.display = 'block';
    $('#exportBar').style.width = '4%';
    $('#exportPct').textContent = '4%';
    $('#exportResult').innerHTML = '';
    $('#btnExportHome').style.display = 'none';
    try {
      if (!hasApi) {
        $('#exportTitle').textContent = '在线预览可以看成片效果';
        $('#exportSub').textContent = '生成带声音的成片，请在自己的电脑上打开工作台。';
        $('#exportProgressBox').style.display = 'none';
        return;
      }
      const tool = await refreshTool();
      if(!tool.ok){
        $('#exportTitle').textContent = '暂时不能生成';
        $('#exportSub').textContent = '';
        $('#exportProgressBox').style.display = 'none';
        $('#exportResult').innerHTML = '<div class="err" data-testid="tool-missing"><b>没有找到本地生成工具。</b><br>' + esc(tool.detail || '请确认已经安装好，然后点「重新检查」。') + '</div><div class="row" style="margin-top:10px"><button id="btnRecheck" data-testid="recheck">重新检查</button></div>';
        $('#btnRecheck').onclick = async () => {
          const t2 = await refreshTool();
          if(t2.ok){ toast('本地生成工具已就绪'); startMake(); }
          else toast(t2.message);
        };
        return;
      }
      const job = await api('/api/render', { method:'POST', body:{ project: {
        tpl:p.tpl, input:p.input, data:p.data, images:p.images, imageId:p.imageId,
        style:p.style, aspect:p.aspect, pace:p.pace, readOn:p.readOn, bgmOn:p.bgmOn, bgm:p.bgm,
        versions:p.versions, ver:p.ver, advEdits:p.advEdits || null
      }}});
      await pollJob(job.id);
    } catch(e){
      $('#exportTitle').textContent = '生成失败';
      $('#exportSub').textContent = String(e.message || e);
      $('#exportProgressBox').style.display = 'none';
      $('#exportResult').innerHTML = '<div class="err">' + esc(String(e.message || e)) + '</div>';
    }
  }

  async function pollJob(id){
    while(true){
      const job = await api('/api/render/' + id);
      $('#exportBar').style.width = (job.progress || 0) + '%';
      $('#exportPct').textContent = (job.progress || 0) + '%';
      $('#exportSub').textContent = job.message || '';
      if(job.status === 'done'){
        $('#exportTitle').textContent = '成片已保存';
        const a = (job.probe || {}).audio;
        $('#exportProgressBox').style.display = 'none';
        let sendHtml = '';
        if (state.shiziLink) {
          try {
            const session = await api('/api/shizi/session/' + encodeURIComponent(state.shiziLink.sessionId) + '/rendered', {
              method: 'POST',
              body: {
                jobId: id,
                relativePath: job.relativePath,
                outFile: job.outFile,
                project: { ...projectPayload(P()), scenes: P().scenes },
              },
            });
            state.shiziLink.session = session;
            const lesson = state.shiziLink.lessonTitle
              ? ('第 ' + (state.shiziLink.lessonId || '') + ' 课「' + state.shiziLink.lessonTitle + '」')
              : '识字乐园';
            sendHtml =
              '<div class="send-box" data-testid="send-box"><b>送回识字乐园</b>' +
              '<p>送到' + esc(lesson) + '的「' + esc(state.shiziLink.char) + '」。送回后是待确认，不会自动发布给小朋友。</p>' +
              coverageHtml(session.coverage) +
              '<button class="primary big" id="btnSendShizi" data-testid="wb-send" style="margin-top:10px">↩ 送回识字乐园</button>' +
              '<button class="small" id="btnReturnWithoutSend" data-testid="return-without-send" style="margin-top:8px;display:block">返回识字乐园（暂不送回）</button>' +
              '</div>';
          } catch (e) {
            sendHtml = '<div class="err">成片已生成，但登记送回信息失败：' + esc(String(e.message || e)) + '</div>';
          }
        }
        $('#exportResult').innerHTML =
          '<div class="ok-box" data-testid="export-done">' +
          '<div><b>保存位置</b>：' + esc(job.relativePath || job.outFile) + '</div>' +
          '<div><b>规格</b>：1080P · 本机本地工具合成 · 没有使用视频大模型</div>' +
          '<div><b>画幅</b>：' + esc(job.aspectLabel || '') + '</div>' +
          '<div><b>声音</b>：' + esc(job.soundLabel || '') + (a ? '（已含音频流）' : '') + '</div>' +
          (job.relativePath ? '<div style="margin-top:12px"><a style="display:inline-block;padding:10px 16px;border-radius:10px;color:#fff;text-decoration:none;background:var(--accent)" href="/' + esc(job.relativePath) + '" download>下载成片</a></div>' : '') +
          sendHtml +
          '</div>';
        if (state.shiziLink) {
          renderSteps('stepsExport', 4);
          const sendBtn = $('#btnSendShizi');
          if (sendBtn) sendBtn.onclick = async () => {
            try {
              await api('/api/shizi/session/' + encodeURIComponent(state.shiziLink.sessionId) + '/send', { method: 'POST', body: {} });
              await returnToShizi(true);
            } catch (e) {
              toast(String(e.message || e));
            }
          };
          const backBtn = $('#btnReturnWithoutSend');
          if (backBtn) backBtn.onclick = () => returnToShizi(false);
          $('#btnExportHome').style.display = 'none';
        } else {
          $('#btnExportHome').style.display = '';
        }
        return;
      }
      if(job.status === 'error'){
        $('#exportTitle').textContent = job.message || '生成失败';
        $('#exportSub').textContent = job.detail || '';
        $('#exportProgressBox').style.display = 'none';
        const missing = /本地生成工具/.test(job.message || '');
        $('#exportResult').innerHTML = '<div class="err" data-testid="export-error">' + esc((job.message || '') + (job.detail ? ' — ' + job.detail : '')) + '</div>' +
          (missing ? '<div class="row" style="margin-top:10px"><button id="btnRecheck" data-testid="recheck">重新检查</button></div>' : '');
        if(missing){
          $('#btnRecheck').onclick = async () => {
            const t2 = await refreshTool();
            if(t2.ok){ toast('本地生成工具已就绪'); startMake(); }
            else toast(t2.message);
          };
        }
        return;
      }
      await new Promise(r => setTimeout(r, 800));
    }
  }

  $('#btnExportBack').onclick = () => { show('viewFilm'); renderFilm(); };
  $('#btnExportHome').onclick = () => { state.project = null; show('viewHome'); };

  // ---------- 进阶编辑 ----------
  $('#btnAdvanced').onclick = () => { stopPlay(); renderAdvanced(); show('viewAdvanced'); };
  $('#btnAdvBack').onclick = () => { show('viewFilm'); renderFilm(); };
function renderAdvanced(){
    const p = P();
    $('#advProject').textContent = projectName(p);
    $('#advAspect').textContent = p.aspect === 'land' ? '横屏 16:9' : '竖屏 9:16';
    $('#advSummary').textContent = p.scenes.length + ' 个画面 · ' + totalDur(p) + ' 秒';
    const img = selectedImage(p);
    $('#advMedia').innerHTML = img && img.url
      ? '<div class="th" style="height:120px;border-radius:10px;background-image:url(\'' + img.url + '\');background-size:cover"></div><div class="muted" style="margin-top:6px">当前配图会用在多个画面；换配图请回成片预览调优。</div>'
      : '<div class="muted">当前没有使用配图</div>';
    $('#advShots').innerHTML = p.scenes.map((s,i) => '<div class="adv-item ' + ((p.advSel??0)===i?'on':'') + '" data-adv="' + i + '" data-testid="adv-shot-' + i + '"><b>' + (i+1) + '. ' + esc(s.name) + '</b><div class="muted">' + s.dur + ' 秒</div><div class="field" style="margin-top:6px"><label>停留秒数</label><input type="number" min="1" step="0.5" data-adurd="' + i + '" value="' + s.dur + '" /></div><div class="field" style="margin-top:6px"><label>画面说明</label><input type="text" data-adsub="' + i + '" value="' + esc(s.texts.sub || '') + '" /></div></div>').join('');
    $$('#advShots [data-adv]').forEach(el => el.onclick = (ev) => {
      if(ev.target.closest('input')) return;
      p.advSel = +el.dataset.adv; renderAdvanced();
    });
    $$('#advShots [data-adurd]').forEach(inp => inp.onchange = () => {
      const i = +inp.dataset.adurd;
      if(!p.advEdits) p.advEdits = {};
      p.advEdits[i] = Object.assign({}, p.advEdits[i], { dur: Number(inp.value) || p.scenes[i].dur });
      buildScenes(); markChanged('进阶编辑了单个画面'); renderAdvanced(); resyncFilm(() => { renderAdvanced(); });
    });
    $$('#advShots [data-adsub]').forEach(inp => inp.oninput = () => {
      const i = +inp.dataset.adsub;
      if(!p.advEdits) p.advEdits = {};
      p.advEdits[i] = Object.assign({}, p.advEdits[i], { sub: inp.value });
      p.scenes[i].texts.sub = inp.value;
      markChanged('进阶编辑了单个画面');
      paintStage($('#advStage'), p, i, null, false);
    });
    const i = p.advSel == null ? 0 : p.advSel; p.advSel = i;
    paintStage($('#advStage'), p, i, null, false);
    $('#advStage').className = 'adv-stage ' + p.aspect;
  }


  // ---------- 设置 ----------
  $('#btnSettings').onclick = async () => {
    if (hasApi) await refreshSettings();
    await refreshTool();
    openModal('settingsModal');
  };
  $('#btnSettingsClose').onclick = () => closeModal('settingsModal');
  $('#btnAddCfg').onclick = () => openCfgForm(null, 'settings');
  $('#btnCfgCancel').onclick = backFromCfg;
  $('#btnBatchCancel').onclick = () => { closeModal('batchModal'); openModal('settingsModal'); };
  $('#btnPickAdd').onclick = () => openCfgForm(null, 'picker');
  $('#btnPickClose').onclick = () => closeModal('pickerModal');
  $('#btnPickManage').onclick = () => { closeModal('pickerModal'); renderCfgList(); openModal('settingsModal'); };

  // ---------- 上传 ----------
  let uploadTarget = 'prepared';
  if($('#btnUploadImage')) $('#btnUploadImage').onclick = () => { uploadTarget = 'prepared'; $('#imageFile').click(); };
  if($('#btnTuneUpload')) $('#btnTuneUpload').onclick = () => { uploadTarget = 'film'; $('#imageFile').click(); };
  if($('#imageFile')) $('#imageFile').onchange = async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if(!file) return;
    const fd = new FormData(); fd.append('file', file);
    try {
      const m = hasApi ? await api('/api/upload', { method:'POST', body: fd }) : await readHostedUpload(file);
      const p = P();
      p.images = [m].concat(p.images);
      p.imageId = m.id;
      if(uploadTarget === 'film'){ markChanged('更换了配图'); renderFilm(); resyncFilm(); }
      else renderImageCandidates();
      toast('已上传');
    } catch(err){ toast(String(err.message||err)); }
  };

  // ---------- 调优重新生成配图走 API ----------
  $('#btnTuneRegen').onclick = async () => {
    const p = P();
    try {
      const r = hasApi
        ? await api('/api/images/regen', { method:'POST', body:{ tpl:p.tpl, input:p.input, batch:p.batch } })
        : { images: imageSets(p.tpl, p.batch + 1) };
      p.batch++;
      const ups = p.images.filter(m => m.upload);
      p.images = r.images.concat(ups);
      p.imageId = p.images[0].id;
      markChanged('重新生成了配图'); renderFilm(); resyncFilm();
      toast('已重新生成一批配图');
    } catch(e){ toast(String(e.message||e)); }
  };

  async function bootFromShizi(){
    const link = parseShiziQuery();
    if (!link || !link.char) {
      show('viewHome');
      return;
    }
    try {
      const session = await ensureShiziSession(link);
      renderLinkBar();
      if ((link.resume || session.project) && session.project && session.project.tpl === 'literacy') {
        const saved = session.project;
        state.project = Object.assign(newProject('literacy'), saved, {
          id: state.seq++,
          cur: 0,
          changed: [],
          reviewed: true,
          scenes: saved.scenes || [],
        });
        if (!state.project.scenes || !state.project.scenes.length) buildScenes();
        if (session.status === 'rendered' && session.hasVideo) {
          show('viewExport');
          renderSteps('stepsExport', 4);
          $('#exportTitle').textContent = '成片已保存（未送回）';
          $('#exportSub').textContent = '可以继续送回识字乐园，或返回调优后重新生成。';
          $('#exportProgressBox').style.display = 'none';
          const lesson = link.lessonTitle ? ('第 ' + (link.lessonId || '') + ' 课「' + link.lessonTitle + '」') : '识字乐园';
          $('#exportResult').innerHTML =
            '<div class="ok-box" data-testid="export-done">' +
            '<div><b>保存位置</b>：' + esc(session.relativePath || '') + '</div>' +
            coverageHtml(session.coverage) +
            '<div class="send-box" data-testid="send-box"><b>送回识字乐园</b>' +
            '<p>送到' + esc(lesson) + '的「' + esc(link.char) + '」。送回后是待确认。</p>' +
            '<button class="primary big" id="btnSendShizi" data-testid="wb-send">↩ 送回识字乐园</button>' +
            '<button class="small" id="btnReturnWithoutSend" style="margin-top:8px;display:block">返回识字乐园（暂不送回）</button>' +
            '<button class="small" id="btnResumeTune" style="margin-top:8px;display:block">回成片预览继续调优</button>' +
            '</div></div>';
          $('#btnSendShizi').onclick = async () => {
            await api('/api/shizi/session/' + encodeURIComponent(link.sessionId) + '/send', { method:'POST', body:{} });
            await returnToShizi(true);
          };
          $('#btnReturnWithoutSend').onclick = () => returnToShizi(false);
          $('#btnResumeTune').onclick = () => { show('viewFilm'); renderFilm(); };
          return;
        }
        show('viewFilm');
        renderFilm();
        resyncFilm();
        return;
      }
      state.project = newProject('literacy');
      state.project.input = link.char;
      renderInput();
      show('viewWork');
      toast('已带入「' + link.char + '」，点「帮我准备内容」开始');
    } catch (e) {
      console.error(e);
      toast('对接识字乐园失败：' + String(e.message || e));
      show('viewHome');
    }
  }

  bootWorkbench();
})();
