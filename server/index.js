/**
 * 动态视频工作台 · 本机服务
 * 文案/配图走用户自配模型；成片由 HyperFrames + FFmpeg 本机合成。
 */
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSettings, saveSettings, publicSettings, ROOT, DATA_DIR } from './settings.js';
import { prepareContent, regenerateImages } from './generate.js';
import { listRemoteModels } from './models.js';
import { checkLocalTool } from './tool.js';
import { startRender, getJob } from './render.js';
import { totalDur, selectedImage, aspectSize, buildScenes } from '../shared/scenes.js';
import { planFilm } from './plan.js';
import { buildStageHtml } from '../shared/stage.js';
import { materializeBackground } from './composition.js';
import { BGMS, TPL, STYLES, PACE_NAME, defaultRead } from '../shared/samples.js';
import { resolveBgmFile } from './bgm-path.js';
import { ensureTtsEnv, probeChineseTts } from './tts.js';
import {
  upsertLinkSession,
  loadSession,
  saveProjectSnapshot,
  markRendered,
  markSent,
  publicSession,
  resolveVideoPath,
  newSessionId,
} from './shizi-link.js';
import { literacyCoverage } from '../shared/coverage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

ensureTtsEnv();
fs.mkdirSync(path.join(ROOT, 'uploads'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'output'), { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

const upload = multer({ dest: path.join(ROOT, 'uploads') });
const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));
app.use('/assets', express.static(path.join(ROOT, 'public', 'assets')));
app.use('/assets', express.static(path.join(ROOT, 'assets')));
app.use('/output', express.static(path.join(ROOT, 'output')));
app.use('/uploads', express.static(path.join(ROOT, 'uploads')));
app.use('/preview', express.static(path.join(ROOT, 'compositions', 'preview')));
app.use(express.static(path.join(ROOT, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: '动态视频工作台', time: new Date().toISOString() });
});

app.get('/api/tool', (_req, res) => {
  res.json(checkLocalTool());
});

app.get('/api/settings', (_req, res) => {
  res.json(publicSettings());
});

app.post('/api/settings', (req, res) => {
  const body = req.body || {};
  const cur = loadSettings();
  const next = {
    text: {
      provider: body.text?.provider ?? cur.text.provider,
      endpoint: body.text?.endpoint ?? cur.text.endpoint,
      model: body.text?.model ?? cur.text.model,
      key: body.text?.key !== undefined && body.text.key !== '' ? body.text.key : cur.text.key,
    },
    image: {
      provider: body.image?.provider ?? cur.image.provider,
      endpoint: body.image?.endpoint ?? cur.image.endpoint,
      model: body.image?.model ?? cur.image.model,
      key: body.image?.key !== undefined && body.image.key !== '' ? body.image.key : cur.image.key,
    },
    toolOverrideMissing: body.toolOverrideMissing !== undefined ? !!body.toolOverrideMissing : cur.toolOverrideMissing,
  };
  if (Array.isArray(body.providers)) next.providers = body.providers;
  // Allow clearing key with special flag
  if (body.text?.clearKey) next.text.key = '';
  if (body.image?.clearKey) next.image.key = '';
  res.json(saveSettings(next));
});

app.post('/api/models', async (req, res) => {
  try {
    const models = await listRemoteModels(req.body || {});
    res.json({ models });
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/prepare', async (req, res) => {
  try {
    const { tpl, input, seed, textModel, textProviderId } = req.body || {};
    const result = await prepareContent({ tpl, input, seed, textModel, textProviderId });
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/images/regen', async (req, res) => {
  try {
    const { tpl, input, batch } = req.body || {};
    const result = await regenerateImages({ tpl, input, batch });
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '没有文件' });
  const ext = path.extname(req.file.originalname || '') || '';
  const finalPath = req.file.path + ext;
  fs.renameSync(req.file.path, finalPath);
  const isVideo = /\.(mp4|webm|mov)$/i.test(ext);
  res.json({
    id: 'up-' + path.basename(finalPath),
    name: req.file.originalname || '上传文件',
    url: '/uploads/' + path.basename(finalPath),
    localPath: finalPath,
    src: '本地上传',
    kind: isVideo ? 'video' : 'image',
    upload: true,
  });
});

app.post('/api/scenes', async (req, res) => {
  try {
    const project = req.body || {};
    if (!project.data) return res.status(400).json({ error: '缺少文案数据' });
    const plan = await planFilm(project, { withNarration: true });
    res.json({
      scenes: plan.scenes,
      total: plan.total,
      image: selectedImage(project),
      narrationReady: !plan.ttsError,
    });
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

// 成片预览：返回与最终渲染完全相同的画面 HTML（同一套编排、颜色、时长、朗读）
app.post('/api/preview', async (req, res) => {
  try {
    const project = req.body?.project || req.body || {};
    if (!project.data) return res.status(400).json({ error: '缺少文案数据' });
    const plan = await planFilm(project, { withNarration: true });
    project.scenes = plan.scenes;
    const id = 'pv-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const dir = path.join(ROOT, 'compositions', 'preview', id);
    fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
    const img = selectedImage(project);
    const bgUrl = materializeBackground(img, dir, './assets/');
    const narr = plan.narration.map((r, i) => {
      if (!r?.ok) return null;
      const name = 'narration-' + i + '.wav';
      fs.copyFileSync(r.path, path.join(dir, 'assets', name));
      return './assets/' + name;
    });
    let bgm = null;
    if (project.bgmOn !== false) {
      const meta = BGMS[project.bgm ?? 0] || BGMS[0];
      fs.copyFileSync(resolveBgmFile(meta.file), path.join(dir, 'assets', 'bgm.wav'));
      bgm = './assets/bgm.wav';
    }
    const html = buildStageHtml(project, { bgUrl, narrationFiles: project.readOn !== false ? narr : [], bgmFile: bgm });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    const { width, height } = aspectSize(project.aspect || 'land');
    res.json({
      url: '/preview/' + id + '/index.html',
      scenes: plan.scenes,
      total: plan.total,
      width,
      height,
      narration: plan.narration.map((r) => (r?.ok ? r.seconds : 0)),
    });
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/render', async (req, res) => {
  try {
    const project = req.body?.project;
    if (!project?.data || !project?.tpl) return res.status(400).json({ error: '缺少项目数据' });
    // Ensure read script
    if (!project.data.read) project.data.read = defaultRead(project.tpl, project.data);
    const job = await startRender(project);
    res.json(job);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

app.get('/api/render/:id', (req, res) => {
  const job = getJob(req.params.id);
  if (!job) return res.status(404).json({ error: '任务不存在' });
  res.json(job);
});

app.get('/api/tts/probe', async (_req, res) => {
  try {
    const dir = path.join(ROOT, 'output');
    const r = await probeChineseTts(dir);
    res.json(r);
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e.message || e) });
  }
});

// ----- 识字乐园对接 -----
app.post('/api/shizi/session', (req, res) => {
  try {
    const session = upsertLinkSession(req.body || {});
    res.json(publicSession(session));
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.get('/api/shizi/session/:id', (req, res) => {
  const session = loadSession(req.params.id);
  if (!session) return res.status(404).json({ error: '对接会话不存在' });
  res.json(publicSession(session));
});

app.put('/api/shizi/session/:id/project', (req, res) => {
  try {
    const session = saveProjectSnapshot(req.params.id, req.body?.project || null);
    res.json(publicSession(session));
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/shizi/session/:id/rendered', (req, res) => {
  try {
    const body = req.body || {};
    const session = markRendered(req.params.id, {
      jobId: body.jobId,
      relativePath: body.relativePath,
      outFile: body.outFile,
      project: body.project,
    });
    res.json(publicSession(session));
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post('/api/shizi/session/:id/send', (req, res) => {
  try {
    const session = markSent(req.params.id);
    res.json(publicSession(session));
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.get('/api/shizi/session/:id/video', (req, res) => {
  const session = loadSession(req.params.id);
  if (!session) return res.status(404).json({ error: '对接会话不存在' });
  const file = resolveVideoPath(session);
  if (!file) return res.status(404).json({ error: '成片还不存在' });
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Content-Disposition', "inline; filename=\"workbench-video.mp4\"; filename*=UTF-8''" + encodeURIComponent((session.char || 'video') + '-workbench.mp4'));
  fs.createReadStream(file).pipe(res);
});

app.post('/api/shizi/coverage', (req, res) => {
  try {
    const project = req.body?.project || {};
    const scenes = project.scenes || buildScenes(project);
    res.json(literacyCoverage({ ...project, scenes }));
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.get('/api/shizi/new-id', (_req, res) => {
  res.json({ sessionId: newSessionId() });
});

app.listen(PORT, HOST, () => {
  console.log('动态视频工作台 http://127.0.0.1:' + PORT);
});
