#!/usr/bin/env bash
# Convert the Arabic PP-OCRv5 mobile recogniser (medyas) to ONNX for the browser engine.
#
# Why Linux: paddle2onnx 2.1.0 refuses any paddlepaddle older than
# 3.0.0.dev20250426, and on Windows its native module fails to load against the
# stable 3.x wheels ("DLL load failed ... procedure could not be found").
# Run this in WSL, a Linux container, or CI, then commit nothing: the produced
# tar is a build artifact and is gitignored.
#
#   bash scripts/convert_arabic_rec.sh
#
# Output: web/public/models/PP-OCRv5_ar_rec.tar  (inference.onnx + inference.yml)
set -euo pipefail

BASE="https://huggingface.co/medyas/arabic_PP-OCRv5_mobile_rec/resolve/main"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/web/public/models"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "== fetching Paddle inference files"
for f in inference/inference.json inference/inference.pdiparams inference/inference.yml; do
  curl -fsSL -o "$WORK/$(basename "$f")" "$BASE/$f"
done
ls -l "$WORK"

echo "== installing converter"
python3 -m venv "$WORK/venv"
# shellcheck disable=SC1091
. "$WORK/venv/bin/activate"
pip install --quiet --upgrade pip
pip install --quiet "paddlepaddle>=3.0.0" "paddle2onnx>=2.1.0" onnx packaging

echo "== converting to ONNX (opset 14)"
python -c "import paddle, paddle2onnx; print('paddle', paddle.__version__, '| paddle2onnx', paddle2onnx.__version__)"
paddle2onnx \
  --model_dir "$WORK" \
  --model_filename inference.json \
  --params_filename inference.pdiparams \
  --save_file "$WORK/inference.onnx" \
  --opset_version 14

test -s "$WORK/inference.onnx" || { echo "conversion produced no ONNX"; exit 1; }

echo "== packaging tar the SDK expects (inference.onnx + inference.yml at root)"
mkdir -p "$OUT"
tar -C "$WORK" -cf "$OUT/PP-OCRv5_ar_rec.tar" inference.onnx inference.yml
ls -l "$OUT/PP-OCRv5_ar_rec.tar"

cat <<'NEXT'

Next, in web/src/ocr/engines.ts:
  1. add an option with id "pp-ocrv5-ar", ready: true
  2. create a paddle engine whose rec asset is
       { url: "/models/PP-OCRv5_ar_rec.tar" }
     with textRecognitionModelName "PP-OCRv5_ar_rec", keeping the v6 detector
  3. run one real page and confirm lines come back before shipping it
NEXT
