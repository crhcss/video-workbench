from pathlib import Path
import re

raw = Path("/workspace/video-workbench-design/index.html").read_text()
m = re.search(r"<script>\s*(\([\s\S]*?\)\(\);\s*)</script>", raw)
if not m:
    # fallback looser
    m = re.search(r"<script>([\s\S]*?)</script>\s*</body>", raw)
if not m:
    raise SystemExit("script not found")
js = m.group(1).strip()
if not js.startswith("(function"):
    # wrap if needed
    pass

js = js.replace("视频小助手 · ", "动态视频工作台 · ")
js = js.replace("toast('已重新生成一批配图（原型示意）');", "toast('已重新生成一批配图');")
js = js.replace("· 原型示意", "")
js = js.replace("密钥只保存在本机（原型不保存）", "密钥只保存在本机")

api_inject = '''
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

  let settingsPublic = { text:{}, image:{}, toolOverrideMissing:false };
  let toolStatus = { ok:true, message:'' };
  let lastSourceTag = '示例内容（未配置模型），可以修改';
  let isSampleContent = true;

  async function refreshTool(){
    toolStatus = await api('/api/tool');
    const el = $('#toolStatus');
    if (el) el.innerHTML = '<b style="color:' + (toolStatus.ok ? 'var(--ok)' : '#d14343') + '">' + esc(toolStatus.message) + '</b><div class="hint">' + esc(toolStatus.detail || '') + '</div>';
    return toolStatus;
  }
  async function refreshSettings(){
    settingsPublic = await api('/api/settings');
    state.models.text = settingsPublic.text.model || '';
    state.models.image = settingsPublic.image.model || '';
    $('#llmProvider').value = settingsPublic.text.provider || '';
    $('#llmModel').value = settingsPublic.text.model || '';
    $('#llmEndpoint').value = settingsPublic.text.endpoint || '';
    $('#llmKey').value = '';
    $('#llmKey').placeholder = settingsPublic.text.keySet ? ('已保存 ' + (settingsPublic.text.keyMasked || '')) : '未设置';
    $('#imgProvider').value = settingsPublic.image.provider || '';
    $('#imgModel').value = settingsPublic.image.model || '';
    $('#imgEndpoint').value = settingsPublic.image.endpoint || '';
    $('#imgKey').value = '';
    $('#imgKey').placeholder = settingsPublic.image.keySet ? ('已保存 ' + (settingsPublic.image.keyMasked || '')) : '未设置';
  }
'''

js = js.replace(
    "const openModal = id => $('#'+id).classList.add('open');",
    api_inject + "\n  const openModal = id => $('#'+id).classList.add('open');",
)

js = re.sub(
    r"function sourceText\(\)\{[\s\S]*?\n  \}",
    "function sourceText(){\n    return lastSourceTag || '示例内容（未配置模型），可以修改';\n  }",
    js,
    count=1,
)

new_prepare = """$('#btnPrepare').onclick = async () => {
    const p = P(); p.input = $('#oneInput').value.trim();
    if(!p.input){ toast('请先写一个' + ({literacy:'字', poem:'诗题', pinyin:'拼音'}[p.tpl] || '标题')); return; }
    show('viewPrepared');
    renderSteps('stepsPrepared', 3);
    $('#preparedLoading').style.display = 'block'; $('#preparedBody').style.display = 'none';
    $('#loadingText').textContent = '正在根据「' + p.input + '」准备文字和配图…';
    try {
      const result = await api('/api/prepare', { method:'POST', body:{ tpl:p.tpl, input:p.input } });
      p.versions = result.versions;
      p.ver = 0; p.data = JSON.parse(JSON.stringify(p.versions[0].data));
      p.batch = 0; p.images = result.images;
      p.imageId = p.images[0] ? p.images[0].id : null;
      p.style = result.defaultStyle || p.style;
      p.aspect = result.defaultAspect || p.aspect;
      lastSourceTag = result.sourceTag;
      isSampleContent = !!result.isSample;
      $('#preparedLoading').style.display = 'none'; $('#preparedBody').style.display = 'block';
      renderPrepared();
    } catch (e) {
      toast(String(e.message || e));
      show('viewInput');
    }
  };"""
js, n = re.subn(r"\$\('#btnPrepare'\)\.onclick = \(\) => \{[\s\S]*?\n  \};", new_prepare, js, count=1)
print("prepare", n)

js, n = re.subn(
    r"\$\('#btnRegenImages'\)\.onclick = \(\) => \{[\s\S]*?\n  \};",
    """$('#btnRegenImages').onclick = async () => {
    const p = P();
    try {
      const r = await api('/api/images/regen', { method:'POST', body:{ tpl:p.tpl, input:p.input, batch:p.batch } });
      p.batch++;
      const ups = p.images.filter(m => m.upload);
      p.images = r.images.concat(ups);
      p.imageId = p.images[0].id;
      renderImageCandidates();
      toast('已重新生成一批配图');
    } catch(e){ toast(String(e.message||e)); }
  };""",
    js,
    count=1,
)
print("regen", n)

js, n = re.subn(
    r"\$\('#imageFile'\)\.onchange = e => \{[\s\S]*?\n  \};",
    """$('#imageFile').onchange = async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if(!file) return;
    const fd = new FormData(); fd.append('file', file);
    try {
      const m = await api('/api/upload', { method:'POST', body: fd });
      const p = P();
      p.images = [m].concat(p.images);
      p.imageId = m.id;
      if(uploadTarget === 'film'){ markChanged('更换了配图'); buildScenes(); renderFilm(); }
      else renderImageCandidates();
      toast('已上传');
    } catch(err){ toast(String(err.message||err)); }
  };""",
    js,
    count=1,
)
print("upload", n)

js, n = re.subn(
    r"\$\('#btnSettingsSave'\)\.onclick = \(\) => \{[\s\S]*?\n  \};",
    """$('#btnSettingsSave').onclick = async () => {
    try {
      const body = {
        text: { provider: $('#llmProvider').value.trim(), endpoint: $('#llmEndpoint').value.trim(), model: $('#llmModel').value.trim(), key: $('#llmKey').value },
        image: { provider: $('#imgProvider').value.trim(), endpoint: $('#imgEndpoint').value.trim(), model: $('#imgModel').value.trim(), key: $('#imgKey').value }
      };
      settingsPublic = await api('/api/settings', { method:'POST', body });
      state.models.text = settingsPublic.text.model || '';
      state.models.image = settingsPublic.image.model || '';
      closeModal('modalSettings');
      toast('设置已保存到本机');
      await refreshSettings();
    } catch(e){ toast(String(e.message||e)); }
  };""",
    js,
    count=1,
)
print("settings", n)

js, n = re.subn(
    r"\$\('#btnSettings'\)\.onclick = \(\) => \{[\s\S]*?openModal\('modalSettings'\); \};",
    "$('#btnSettings').onclick = async () => { await refreshSettings(); await refreshTool(); openModal('modalSettings'); };",
    js,
    count=1,
)
print("settings open", n)

new_confirm = """$('#btnConfirmMake').onclick = async () => {
    const p = P();
    if(p.changed && p.changed.length && !p.reviewed){
      toast('调整后请先重新看一遍成片效果');
      return;
    }
    show('viewExport');
    renderSteps('stepsExport', 5);
    $('#exportTitle').textContent = '正在生成成片…';
    $('#exportSub').textContent = '正在本机合成画面、朗读和背景音乐';
    $('#exportProgress').style.width = '4%';
    $('#exportPct').textContent = '4%';
    $('#exportDone').style.display = 'none';
    $('#exportFail').style.display = 'none';
    $('#btnExportHome').style.display = 'none';
    if($('#btnRecheck')) $('#btnRecheck').style.display = 'none';
    try {
      const tool = await refreshTool();
      if(!tool.ok){
        $('#exportTitle').textContent = '没有找到本地生成工具';
        $('#exportSub').textContent = tool.detail || '请确认已经安装好本地生成工具，然后点「重新检查」。';
        $('#exportFail').style.display = 'block';
        $('#exportFail').textContent = tool.message;
        if($('#btnRecheck')) $('#btnRecheck').style.display = '';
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
      $('#exportFail').style.display = 'block';
      $('#exportFail').textContent = String(e.message || e);
    }
  };

  async function pollJob(id){
    while(true){
      const job = await api('/api/render/' + id);
      $('#exportProgress').style.width = (job.progress || 0) + '%';
      $('#exportPct').textContent = (job.progress || 0) + '%';
      $('#exportSub').textContent = job.message || '';
      if(job.status === 'done'){
        $('#exportTitle').textContent = '成片已保存';
        const probe = job.probe || {};
        const a = probe.audio;
        $('#exportDone').style.display = 'block';
        $('#exportDone').innerHTML =
          '<div><b>保存位置</b>：' + esc(job.relativePath || job.outFile) + '</div>' +
          '<div><b>规格</b>：1080P · ' + esc(job.aspectLabel || '') + '</div>' +
          '<div><b>声音</b>：' + esc(job.soundLabel || '') + (a ? '（已含音频流）' : '（未检测到音频）') + '</div>' +
          (job.relativePath ? '<div style="margin-top:10px"><a style="display:inline-block;padding:10px 16px;border-radius:10px;color:#fff;text-decoration:none;background:var(--accent)" href="/' + esc(job.relativePath) + '" download>下载成片</a></div>' : '');
        $('#btnExportHome').style.display = '';
        return;
      }
      if(job.status === 'error'){
        $('#exportTitle').textContent = job.message || '生成失败';
        $('#exportSub').textContent = job.detail || '';
        $('#exportFail').style.display = 'block';
        $('#exportFail').textContent = (job.message || '') + (job.detail ? ' — ' + job.detail : '');
        if(/本地生成工具/.test(job.message || '') && $('#btnRecheck')) $('#btnRecheck').style.display = '';
        return;
      }
      await new Promise(r => setTimeout(r, 800));
    }
  }
"""
js, n = re.subn(r"\$\('#btnConfirmMake'\)\.onclick = \(\) => \{[\s\S]*?\n  \};", new_confirm, js, count=1)
print("confirm", n)

js, n = re.subn(
    r"\$\('#btnRecheck'\)\.onclick = \(\) => \{[\s\S]*?\n  \};",
    """$('#btnRecheck').onclick = async () => {
    const tool = await refreshTool();
    if(tool.ok){ toast('本地生成工具已就绪'); $('#btnConfirmMake').click(); }
    else toast(tool.message);
  };""",
    js,
    count=1,
)
print("recheck", n)

if "refreshSettings().catch" not in js:
    js = js.replace(
        "show('viewHome');",
        "refreshSettings().catch(()=>{}); refreshTool().catch(()=>{});\n  show('viewHome');",
        1,
    )

Path("/workspace/video-workbench/public/app.js").write_text(js)
print("lines", len(js.splitlines()))
for needle in ["api/prepare", "api/render", "pollJob", "lastSourceTag", "refreshTool"]:
    print(needle, needle in js)
