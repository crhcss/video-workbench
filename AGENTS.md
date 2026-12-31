# AGENTS.md — 动态视频工作台

> AI 助手项目上下文文件，每次会话自动加载。

## 项目概述
本机视频工作台：用户填写标题或汉字后，预生成文案和配图，预览成片，再在本机合成带声音的 1080P 视频。面向不会配置复杂环境的使用者。当前仓库是可运行源码，Windows 以双击 `start.bat` 启动。用户本机常见路径是 `D:\03_work\github\video-workbench`。云端 Linux 环境可用 `npm start`，但不能代替 Windows 双击验收。

## 技术栈
- 框架：Node.js + Express
- UI 库：原生 HTML / CSS / JS（`public/`）
- 数据库/后端：无独立数据库；设置保存在本机 `data/settings.json`
- 构建工具：npm
- 测试框架：Node.js 内置 `node:test`
- 部署环境：本机运行，默认 `http://127.0.0.1:8787`；Windows 用 `start.bat`
- 朗读：sherpa-onnx + Matcha zh-baker + Vocos
- 成片：HyperFrames + FFmpeg，本机合成
- Node 版本管理：用户本机可能已安装 Volta，禁止改其全局默认版本

## 常用命令
| 操作 | 命令 | 说明 |
|------|------|------|
| 启动开发服务器 | `npm start` | 仅适用于 Linux / Mac；Windows 请双击 `start.bat` |
| 构建生产包 | `npm run build` | 检查关键文件是否齐全 |
| 运行测试 | `npm test` | 单元测试 |
| 代码检查 | `npm run build` | 当前没有单独的 lint 脚本 |
| 下载朗读模型 | `.venv` 中的 Python 运行 `scripts/fetch-tts-models.py` | 模型不入库 |
| 下载便携 FFmpeg | `.venv` 中的 Python 运行 `scripts/fetch-ffmpeg.py` | 仅 Windows 便携包，放到 `tools/ffmpeg` |

## 项目结构
- `server/`：本机 HTTP 服务、文案配图、朗读、合成、识字乐园对接
- `shared/`：场景、样例、覆盖率等前后端共用逻辑
- `public/`：工作台页面
- `scripts/`：构建检查、朗读模型下载、Windows 便携 FFmpeg 下载
- `tests/`：单元测试
- `public/assets/bgm/`：背景音乐
- `start.bat`：Windows 双击启动脚本
- `models/`、`tools/`、`.venv/`、`node_modules/`、`data/`：本机运行时生成，不入库

## 开发约定
### 文件与命名
- Windows 启动脚本必须保持 CRLF 换行，中文按 GBK（CP936）保存。
- `.gitattributes` 里 `*.bat -text`，避免 Git 改写换行或编码。
- 业务变量使用有语义的名字；布尔值用 `is` / `has` / `should` 前缀。

### 代码风格
- 交流、注释、文档使用简体中文。
- 用户可见文案避免堆砌技术名词。
- 优先复用已有模块，例如 Python 路径解析走 `server/python-path.js`。

### 重要模式
- 成片由本机 HyperFrames + FFmpeg 合成，不调用视频大模型，不接入 Vercel AI Gateway。
- 文案和配图走用户在设置里配置的 OpenAI 兼容接口；未配置时使用标明的示例内容。
- 密钥只保存在本机 `data/settings.json`，接口返回时打码。
- 中文朗读走 `.venv` 中的 sherpa-onnx，以及 `models/matcha-icefall-zh-baker` 与 `models/vocos.onnx`。
- Python 路径用 `server/python-path.js` 解析：Windows 是 `.venv\Scripts\python.exe`，Linux / Mac 是 `.venv/bin/python`。
- `start.bat` 会设置 `VIDEO_WORKBENCH_PYTHON` 和 `HYPERFRAMES_PYTHON`。
- Windows 启动不要走 `npm start`，因为其中的环境变量写法只适用于 Linux / Mac。
- 本机若使用 Volta，只允许项目级 Node 选择或 `volta run`，禁止 `volta install` 改全局默认版本。
- `package.json` 的 `volta` 字段只影响本项目，不会改其他项目的 Node。

## 核心模块速查
| 模块 | 路径 | 说明 |
|------|------|------|
| 启动服务 | `server/index.js` | HTTP API 与静态页面 |
| Windows 启动 | `start.bat` | 检查 Node / Volta、依赖、Python、FFmpeg、模型后启动 |
| Python 路径 | `server/python-path.js` | 兼容 Windows 与 Unix 虚拟环境 |
| 文案配图 | `server/generate.js` | 预生成内容，未配置模型时给示例 |
| 分镜计划 | `server/plan.js` | 生成场景、时长和朗读 |
| 朗读 | `server/tts.js`、`server/matcha_tts.py` | 本机中文朗读 |
| 合成 | `server/render.js` | 调用 HyperFrames 出片 |
| 本地工具检查 | `server/tool.js` | 检查 FFmpeg / HyperFrames / 朗读是否可用 |
| 模型下载 | `scripts/fetch-tts-models.py` | 缺少模型时下载到 `models/` |
| FFmpeg 下载 | `scripts/fetch-ffmpeg.py` | 缺少 FFmpeg 时下载到 `tools/ffmpeg` |
| 设置 | `server/settings.js` | 本机保存文本/图片模型配置 |
| 模型列表 | `server/models.js` | 用接口地址和密钥读取可选模型 |
| 识字对接 | `server/shizi-link.js` | 本机会话、成片回传 |

## 重要接口
- `GET /api/health`：启动探活
- `GET /api/tool`：本机合成与朗读是否就绪
- `GET/POST /api/settings`：读写本机模型配置
- `POST /api/models`：按接口地址和密钥列出可选模型，不回传密钥
- `POST /api/prepare`：可带 `textModel`，生成文案时使用所选模型
- `POST /api/prepare`、`POST /api/preview`、成片相关接口：预生成、预览、合成
- 识字乐园对接接口在 `server/index.js` 的 `/api/shizi/*`

## 重要文件
- `package.json`：`engines.node` 要求 `>=22.19`；`volta` 固定 Node `22.24.0`
- `README.md`：启动与朗读说明
- `.gitignore`：忽略 `models/`、`tools/`、`.venv/`、`data/`、`node_modules/`
- `.gitattributes`：保护 `start.bat` 的原始字节

## Windows 启动要点
- 工作目录以脚本所在目录为准。
- Node 需要 22.19 或更新版本。用户本机当前常见版本是 Volta 管理下的 `v22.23.0`，已满足要求。
- 若检测到 Volta，且当前 Node 不够新，使用 `volta run --node 22.24.0` 临时启动。
- 不要建议用户用官网安装包覆盖已经由 Volta 管理的 Node。
- 缺少 `.venv` 时，脚本会用 `py -3` 或 `python` 创建 Windows 虚拟环境。
- 若发现 `.venv\bin\python` 这种 Unix 虚拟环境，提示删除后重建，不要直接拿来用。
- 缺少朗读模型时，脚本会调用 `scripts/fetch-tts-models.py` 自动下载。
- 缺少 FFmpeg 时，脚本会调用 `scripts/fetch-ffmpeg.py`，把便携版放到 `tools/ffmpeg`，不改系统 PATH。
- FFmpeg 除 PATH 外，还会查找 `tools\ffmpeg\bin` 以及常见安装位置，例如 `C:\ffmpeg\bin`、WinGet Links、Scoop、Chocolatey。
- 若窗口仍提示“请把 matcha-icefall-zh-baker 模型文件夹放到项目的 models 目录下”，说明运行的是旧版 `start.bat`。
- 启动成功后打开 `http://127.0.0.1:8787`。

## 禁止事项
- 不要把 API 密钥写入仓库。
- 不要在 Windows 启动流程里改用户的全局 Node / Volta 默认版本。
- 不要把 `start.bat` 存成 UTF-8 或 LF，否则中文 Windows 命令行会乱码或无法运行。
- 不要假设仓库里已经带有 `models/`、`tools/` 或 `.venv/`。
- 不要把 Linux 的 `.venv/bin/python` 当成 Windows 朗读环境。
- 不要在未确认端口占用进程身份时强行结束其他程序。
- 不要在 `start.bat` 里执行 `volta install`、`nvm use` 或全局 `npm install -g npm`。
- 不要把模型文件、便携 FFmpeg、虚拟环境或 `node_modules` 提交进 Git。

## 会话注意
- 新会话先读本文件，再改启动脚本或 Node 相关逻辑。
- 改 `start.bat` 后必须再次确认它仍是 GBK + CRLF。
- 云端可以验证服务、测试和模型下载；Windows 双击启动需要在用户本机完成。
- 用户本机若已安装 Volta，任何 Node 版本调整都只能落在本项目，不能改默认工具链。
- 合并到 `main` 后，用户本机需要 `git pull origin main`，再双击新的 `start.bat`。
