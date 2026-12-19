"""Download a portable Windows FFmpeg into tools/ffmpeg when it is missing."""
import hashlib
import os
import shutil
import sys
import tempfile
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST_BIN = os.path.join(ROOT, 'tools', 'ffmpeg', 'bin')
FFMPEG_EXE = os.path.join(DEST_BIN, 'ffmpeg.exe')
FFPROBE_EXE = os.path.join(DEST_BIN, 'ffprobe.exe')
ZIP_URL = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'
SHA_URL = ZIP_URL + '.sha256'
FALLBACK_ZIP_URL = 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip'
MIN_EXE_BYTES = 1_000_000


def has_ffmpeg():
    return (
        os.path.isfile(FFMPEG_EXE) and os.path.getsize(FFMPEG_EXE) > MIN_EXE_BYTES
        and os.path.isfile(FFPROBE_EXE) and os.path.getsize(FFPROBE_EXE) > MIN_EXE_BYTES
    )


def download(url, dest):
    print('正在下载：' + url, flush=True)
    urllib.request.urlretrieve(url, dest)


def read_sha256(url):
    try:
        with urllib.request.urlopen(url, timeout=30) as resp:
            text = resp.read().decode('utf-8', 'ignore').strip().split()[0]
        return text.lower()
    except Exception as exc:
        print('未能读取 FFmpeg 校验值：' + str(exc), flush=True)
        return ''


def file_sha256(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def verify_zip(path, expected):
    if not expected:
        return
    actual = file_sha256(path)
    if actual != expected:
        raise RuntimeError('FFmpeg 压缩包校验失败')


def find_exe(root, name):
    for dirpath, _, filenames in os.walk(root):
        if name in filenames:
            return os.path.join(dirpath, name)
    return ''


def install_from_zip(archive):
    extract_dir = tempfile.mkdtemp(prefix='ffmpeg-extract-')
    try:
        with zipfile.ZipFile(archive) as zipped:
            zipped.extractall(extract_dir)
        ffmpeg_src = find_exe(extract_dir, 'ffmpeg.exe')
        ffprobe_src = find_exe(extract_dir, 'ffprobe.exe')
        if not ffmpeg_src or not ffprobe_src:
            raise RuntimeError('压缩包里没有 ffmpeg.exe 或 ffprobe.exe')
        os.makedirs(DEST_BIN, exist_ok=True)
        shutil.copy2(ffmpeg_src, FFMPEG_EXE)
        shutil.copy2(ffprobe_src, FFPROBE_EXE)
    finally:
        shutil.rmtree(extract_dir, ignore_errors=True)


def download_zip(dest):
    last_error = None
    for attempt in range(1, 4):
        try:
            download(ZIP_URL, dest)
            verify_zip(dest, read_sha256(SHA_URL))
            return
        except Exception as exc:
            last_error = exc
            print('主下载地址第 ' + str(attempt) + ' 次失败：' + str(exc), flush=True)
    print('改用备用地址：' + str(last_error), flush=True)
    download(FALLBACK_ZIP_URL, dest)


def main():
    if has_ffmpeg():
        print('便携 FFmpeg 已就绪', flush=True)
        return 0
    fd, archive = tempfile.mkstemp(prefix='ffmpeg-', suffix='.zip')
    os.close(fd)
    try:
        download_zip(archive)
        install_from_zip(archive)
    finally:
        if os.path.exists(archive):
            os.remove(archive)
    if not has_ffmpeg():
        raise RuntimeError('FFmpeg 下载后仍缺少 ffmpeg.exe 或 ffprobe.exe')
    print('便携 FFmpeg 已就绪：tools\\ffmpeg\\bin', flush=True)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as exc:
        print('FFmpeg 下载失败：' + str(exc), file=sys.stderr, flush=True)
        sys.exit(1)
