@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
title 动态视频工作台 - 本机启动
if not defined PORT set "PORT=8787"
set "URL=http://127.0.0.1:%PORT%/"
set "HEALTH=http://127.0.0.1:%PORT%/api/health"
set "MISSING="
set "PYEXE="

echo ================================================
echo   动态视频工作台  本机启动
echo   项目目录：%~dp0
echo ================================================
echo.

if not exist "%~dp0package.json" goto :nopkg
if not exist "%~dp0server\index.js" goto :nopkg

where node >nul 2>nul
if errorlevel 1 goto :nonode
where npm >nul 2>nul
if errorlevel 1 goto :nonpm

set "NODEV="
for /f "delims=" %%v in ('node -v 2^>nul') do set "NODEV=%%v"
if not defined NODEV goto :nonode
set "NMAJ="
set "NMIN="
for /f "tokens=1,2 delims=." %%a in ("%NODEV:~1%") do (
  set "NMAJ=%%a"
  set "NMIN=%%b"
)
if not defined NMIN set "NMIN=0"
set /a "NMAJ=NMAJ+0" 2>nul
set /a "NMIN=NMIN+0" 2>nul
if %NMAJ% GTR 22 goto :nodeok
if %NMAJ% LSS 22 goto :oldnode
if %NMIN% LSS 19 goto :oldnode
:nodeok
echo [1/5] Node.js 已找到：%NODEV%

if exist "%~dp0node_modules\express\package.json" if exist "%~dp0node_modules\hyperframes\bin\hyperframes.mjs" goto :depsok
echo [2/5] 还没有安装项目依赖，正在执行 npm install，第一次可能需要几分钟……
call npm install
if errorlevel 1 goto :installfail
if not exist "%~dp0node_modules\express\package.json" goto :installfail
echo [2/5] 依赖安装完成
goto :depsdone
:depsok
echo [2/5] 项目依赖已安装
:depsdone

if not exist "%~dp0node_modules\hyperframes\bin\hyperframes.mjs" call :miss_hf

where ffmpeg >nul 2>nul
if errorlevel 1 call :miss_ffmpeg
where ffprobe >nul 2>nul
if errorlevel 1 call :miss_ffprobe
if not defined MISSING echo [3/5] 本机合成工具已找到：HyperFrames、FFmpeg、ffprobe

call :find_python

if defined PYEXE goto :havevenv
if exist "%~dp0.venv\bin\python" goto :linuxvenv
if exist "%~dp0.venv" goto :brokenvenv
if not defined PYCMD goto :nopython
echo [4/5] 还没有 Python 虚拟环境 .venv，正在创建……
%PYCMD% -m venv "%~dp0.venv"
if not exist "%~dp0.venv\Scripts\python.exe" goto :venvfail
set "PYEXE=%~dp0.venv\Scripts\python.exe"
:havevenv
"%PYEXE%" -c "import sys" >nul 2>nul
if errorlevel 1 goto :venvbroken

"%PYEXE%" -c "import sherpa_onnx, soundfile, numpy, parselmouth" >nul 2>nul
if not errorlevel 1 goto :pyok
echo [4/5] 朗读所需的 Python 包还没装好，正在安装 sherpa-onnx、soundfile、numpy、praat-parselmouth……
"%PYEXE%" -m pip install sherpa-onnx soundfile numpy praat-parselmouth
"%PYEXE%" -c "import sherpa_onnx, soundfile, numpy, parselmouth" >nul 2>nul
if errorlevel 1 call :miss_pypkg
:pyok
if not defined MISSING echo [4/5] 朗读用的 Python 环境已就绪：.venv\Scripts\python.exe
goto :models

:linuxvenv
echo [缺少] 项目里的 .venv 不是 Windows 的 Python 虚拟环境，里面只有 .venv\bin\python。
echo         它可能是从 Linux 或 Mac 复制过来的，在 Windows 上不能用来朗读。
echo         请删除项目里的 .venv 文件夹，安装好 Python 3 后重新双击 start.bat，脚本会重新创建。
set "MISSING=1"
goto :models

:brokenvenv
echo [缺少] 项目里有 .venv 文件夹，但里面没有 Windows 用的 .venv\Scripts\python.exe。
echo         请删除项目里的 .venv 文件夹，安装好 Python 3 后重新双击 start.bat，脚本会重新创建。
set "MISSING=1"
goto :models

:nopython
echo [缺少] 没有找到 Python，也没有 .venv\Scripts\python.exe。
echo         中文朗读需要 Python 3 和项目里的 .venv 虚拟环境。
echo         请到 https://www.python.org 安装 Python 3.10 或更新版本，安装时勾选 Add python.exe to PATH，
echo         然后重新双击 start.bat，脚本会自动创建 .venv 并安装朗读依赖。
set "MISSING=1"
goto :models

:venvfail
echo [缺少] 创建 Python 虚拟环境 .venv 没有成功。
echo         请确认 Python 3 安装完整，然后在本目录打开命令行执行 python -m venv .venv 查看具体报错。
set "MISSING=1"
goto :models

:venvbroken
echo [缺少] .venv\Scripts\python.exe 存在，但无法运行。
echo         这个虚拟环境可能是在另一台电脑上创建的，或者 Python 已被卸载。
echo         请删除项目里的 .venv 文件夹，安装好 Python 3 后重新双击 start.bat，脚本会重新创建。
set "MISSING=1"
goto :models

:models
if not exist "%~dp0models\matcha-icefall-zh-baker\model-steps-3.onnx" call :miss_matcha
if not exist "%~dp0models\vocos.onnx" call :miss_vocos
if defined MISSING goto :missing
echo [5/5] 朗读模型已找到：models\matcha-icefall-zh-baker、models\vocos.onnx

call :port_busy
if errorlevel 1 goto :startnew

echo %PORT% 端口已经有程序在运行，正在确认是不是动态视频工作台……
call :probe_self
if not errorlevel 1 goto :already
goto :occupied

:already
echo 动态视频工作台已经在运行。直接打开浏览器。
start "" "%URL%"
echo.
echo 已打开 %URL%
echo 按任意键关闭本窗口，动态视频工作台会继续运行。
pause >nul
exit /b 0

:startnew
echo.
echo 正在启动动态视频工作台，端口 %PORT% ……
echo 启动成功后会自动打开浏览器：%URL%
echo 使用期间请不要关闭本窗口。关闭本窗口，动态视频工作台就会停止。
echo.
set "VIDEO_WORKBENCH_PYTHON=%PYEXE%"
set "HYPERFRAMES_PYTHON=%PYEXE%"
set "HYPERFRAMES_TELEMETRY=0"
start "" /b powershell -NoProfile -ExecutionPolicy Bypass -Command "$h='%HEALTH%'; $u='%URL%'; for($i=0;$i -lt 120;$i++){ try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 $h; if($r.Content -match 'ok'){ Start-Process $u; exit 0 } } catch {}; Start-Sleep -Seconds 1 }; exit 1"
node server\index.js
set "RC=%ERRORLEVEL%"
echo.
echo ------------------------------------------------
if "%RC%"=="0" goto :stopped
echo 动态视频工作台已退出，退出代码 %RC%。
echo 如果上面出现 EADDRINUSE，说明 %PORT% 端口被其他程序占用了。
echo 如果上面出现其他报错，请把本窗口的内容截图发给维护人员。
goto :endpause
:stopped
echo 动态视频工作台已停止。
:endpause
echo 按任意键关闭本窗口。
pause >nul
exit /b %RC%

:find_python
if exist "%~dp0.venv\Scripts\python.exe" set "PYEXE=%~dp0.venv\Scripts\python.exe"
set "PYCMD="
py -3 -c "import sys" >nul 2>nul
if not errorlevel 1 set "PYCMD=py -3"
if defined PYCMD exit /b 0
python -c "import sys" >nul 2>nul
if not errorlevel 1 set "PYCMD=python"
exit /b 0

:port_busy
netstat -ano -p TCP 2>nul | findstr /R /C:":%PORT% .*LISTENING" >nul
exit /b %ERRORLEVEL%

:probe_self
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 '%HEALTH%'; if($r.Content -match 'ok'){ exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>nul
exit /b %ERRORLEVEL%

:miss_hf
echo [缺少] 没有找到本机合成组件 HyperFrames：node_modules\hyperframes\bin\hyperframes.mjs
echo         请在本目录打开命令行执行 npm install 后重试。
set "MISSING=1"
exit /b 0

:miss_ffmpeg
echo [缺少] 没有找到 FFmpeg。本机合成视频需要 FFmpeg。
echo         请安装 FFmpeg，并把它的 bin 目录加入系统 PATH，然后重新打开本脚本。
set "MISSING=1"
exit /b 0

:miss_ffprobe
echo [缺少] 没有找到 ffprobe。它随 FFmpeg 一起安装，用于读取音频时长。
echo         请安装完整的 FFmpeg，并把它的 bin 目录加入系统 PATH。
set "MISSING=1"
exit /b 0

:miss_pypkg
echo [缺少] 朗读所需的 Python 包没有装好：sherpa-onnx、soundfile、numpy、praat-parselmouth。
echo         请检查网络后重新双击本脚本，或在本目录打开命令行执行：
echo         .venv\Scripts\python.exe -m pip install sherpa-onnx soundfile numpy praat-parselmouth
set "MISSING=1"
exit /b 0

:miss_matcha
echo [缺少] 没有找到中文朗读模型：models\matcha-icefall-zh-baker\model-steps-3.onnx
echo         请把 matcha-icefall-zh-baker 模型文件夹放到项目的 models 目录下。
set "MISSING=1"
exit /b 0

:miss_vocos
echo [缺少] 没有找到中文朗读声码器模型：models\vocos.onnx
echo         请把 vocos.onnx 放到项目的 models 目录下。
set "MISSING=1"
exit /b 0

:missing
echo.
echo [启动失败] 动态视频工作台缺少上面列出的本机合成或朗读环境，所以没有启动。
echo 补齐后请重新双击 start.bat。
goto :fail

:nopkg
echo [启动失败] 没有在脚本所在目录找到动态视频工作台的项目文件 package.json 或 server\index.js。
echo 请把 start.bat 放在动态视频工作台项目的根目录，再双击运行。
goto :fail

:nonode
echo [启动失败] 没有找到 Node.js。
echo 动态视频工作台需要 Node.js 22.19 或更新版本。
echo 请到 https://nodejs.org 下载并安装 Node.js LTS，安装时保持默认选项，这样会自动加入 PATH。
echo 安装完成后关闭本窗口，再重新双击 start.bat。
goto :fail

:nonpm
echo [启动失败] 找到了 Node.js，但没有找到 npm。
echo 请重新安装 Node.js LTS，下载地址 https://nodejs.org ，安装时保持默认选项，然后重新双击 start.bat。
goto :fail

:oldnode
echo [启动失败] Node.js 版本太低：当前是 %NODEV%，动态视频工作台需要 22.19 或更新版本。
echo 请到 https://nodejs.org 安装新版 Node.js LTS，然后重新双击 start.bat。
goto :fail

:installfail
echo [启动失败] 依赖安装没有成功，npm install 失败。
echo 请检查电脑能否上网、是否需要设置代理，然后重新双击 start.bat。
echo 也可以在本目录打开命令行，手动执行 npm install 查看具体报错。
goto :fail

:occupied
echo [启动失败] %PORT% 端口已被其他程序占用，而且那个程序不是动态视频工作台。
echo 请关闭占用该端口的程序，再重新双击 start.bat。
echo 可以在命令行执行下面的命令，查看是哪个程序占用了端口：
echo     netstat -ano ^| findstr :%PORT%
goto :fail

:fail
echo.
echo 动态视频工作台没有启动。请按上面的说明处理后，再重新双击 start.bat。
echo 按任意键关闭本窗口。
pause >nul
exit /b 1
