#!/usr/bin/env bash
set -euo pipefail

OUT="mips-vlab.zip"
rm -f "$OUT"

zip -r "$OUT" \
  index.html theory.html pretest.html procedure.html simulation.html \
  posttest.html references.html contributors.html feedback.html \
  css js assets tests docs README.md vercel.json make-zip.sh make-zip.ps1

echo "Created $OUT successfully."
