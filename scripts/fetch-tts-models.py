"""Download Matcha zh-baker and Vocos into models/ when they are missing."""
import os
import sys
import tarfile
import tempfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, 'models')
MATCHA_DIR = os.path.join(MODELS, 'matcha-icefall-zh-baker')
MATCHA_ONNX = os.path.join(MATCHA_DIR, 'model-steps-3.onnx')
VOCOS_ONNX = os.path.join(MODELS, 'vocos.onnx')
MATCHA_URL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/matcha-icefall-zh-baker.tar.bz2'
VOCOS_URL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/vocos-22khz-univ.onnx'
MIN_ONNX_BYTES = 1_000_000


def has_matcha():
    return os.path.isfile(MATCHA_ONNX) and os.path.getsize(MATCHA_ONNX) > MIN_ONNX_BYTES


def has_vocos():
    return os.path.isfile(VOCOS_ONNX) and os.path.getsize(VOCOS_ONNX) > MIN_ONNX_BYTES


def download(url, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + '.part'
    print('正在下载：' + url, flush=True)
    urllib.request.urlretrieve(url, tmp)
    os.replace(tmp, dest)


def extract_matcha(archive):
    os.makedirs(MODELS, exist_ok=True)
    with tarfile.open(archive, 'r:bz2') as tar:
        try:
            tar.extractall(MODELS, filter='data')
        except TypeError:
            tar.extractall(MODELS)


def ensure_matcha():
    if has_matcha():
        return
    fd, archive = tempfile.mkstemp(prefix='matcha-', suffix='.tar.bz2')
    os.close(fd)
    try:
        download(MATCHA_URL, archive)
        extract_matcha(archive)
    finally:
        if os.path.exists(archive):
            os.remove(archive)
    if not has_matcha():
        raise RuntimeError('Matcha 模型下载后仍缺少 model-steps-3.onnx')


def ensure_vocos():
    if has_vocos():
        return
    download(VOCOS_URL, VOCOS_ONNX)
    if not has_vocos():
        raise RuntimeError('Vocos 模型下载后文件不完整')


def main():
    os.makedirs(MODELS, exist_ok=True)
    ensure_matcha()
    ensure_vocos()
    print('朗读模型已就绪', flush=True)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as exc:
        print('朗读模型下载失败：' + str(exc), file=sys.stderr, flush=True)
        sys.exit(1)
