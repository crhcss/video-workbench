# 动态视频工作台

面向新手的本机视频工作台：只填一个标题或一个字，预生成文案和配图，先看成片效果，满意后再在本机生成带声音的 1080P 视频。

## 启动

    cd /workspace/video-workbench
    export HYPERFRAMES_PYTHON="$PWD/.venv/bin/python"
    npm start

浏览器打开 http://127.0.0.1:8787

## 说明

- 文案：在设置中配置自己的文本模型（OpenAI 兼容接口）。未配置时使用标明的示例内容。
- 配图：可配置图片模型，或上传本地图片；图片默认不含文字，文字由画面排版叠加。
- 成片：本机 HyperFrames + FFmpeg 合成，不调用视频大模型，不接入 Vercel AI Gateway。
- 密钥只保存在本机 data/settings.json（已 gitignore），不会写入仓库。

## 脚本

- npm test — 单元测试
- npm run build — 构建检查
- npm start — 启动本机服务

## 中文朗读

本地朗读使用 Matcha（zh-baker）+ Vocos，通过 sherpa-onnx 在本机运行。模型放在 models/（不入库）：models/matcha-icefall-zh-baker 和 models/vocos.onnx，并在 .venv 中安装 sherpa-onnx、soundfile、numpy、praat-parselmouth（第三声单韵母基频调整）。

## Windows 本机双击启动

在项目根目录双击 `start.bat`。脚本会检查 Node.js（需要 22.19 或更新版本），没有安装依赖时先执行 `npm install`，再检查本机合成和朗读所需环境：HyperFrames、FFmpeg、ffprobe、Python 虚拟环境 `.venv\Scripts\python.exe`、sherpa-onnx / soundfile / numpy / praat-parselmouth，以及 `models/matcha-icefall-zh-baker/model-steps-3.onnx` 和 `models/vocos.onnx`。没有 `.venv` 时，如果电脑上有 Python 3，脚本会自动创建并安装朗读依赖。模型文件不在仓库里；如果本机还没有，脚本会自动下载到 `models/`。

本机如果已经用 Volta 管理多个 Node 版本，`start.bat` 不会执行 `volta install`，也不会改全局默认 Node。项目 `package.json` 里固定了 Node 22.24.0；当前 Node 不够新时，脚本只用 `volta run --node 22.24.0` 临时启动本项目。

检查通过后，脚本设置 `VIDEO_WORKBENCH_PYTHON` 和 `HYPERFRAMES_PYTHON` 指向 `.venv\Scripts\python.exe`，再运行 `node server/index.js`，就绪后自动打开 http://127.0.0.1:8787 。这里不用 `npm start`，因为那个脚本里的环境变量写法只适用于 Linux / Mac 的命令行。

缺少上述环境时，窗口会列出缺什么并停住，不会假装已经启动。端口被其他程序占用时也会说明。

`start.bat` 使用 Windows 换行（CRLF），中文按 GBK（CP936）保存，便于在中文 Windows 的命令行里正常显示。

验收前先交付 bat；最终交付时再提供可双击的 exe，效果与 bat 启动一致。
