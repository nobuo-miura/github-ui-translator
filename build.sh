#!/usr/bin/env bash
# 公開用のzipを、Chrome・Edge用（chromium）とFirefox用（firefox）の2つ生成する。
# 違いはmanifest.jsonのbackgroundだけ（scripts/manifest-for.mjsを参照）。
# バージョンはmanifest.jsonから自動取得する。
# 使い方: ./build.sh
set -euo pipefail
cd "$(dirname "$0")"

version=$(node -p "require('./manifest.json').version")
files=(
  manifest.json
  background.js cloak.css cloak.js content.js shared.js languages.json
  popup.html popup.js
  options.html options.js
  _locales
  dictionaries
  icons
)

staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT

for target in chromium firefox; do
  out="github-ui-translator-v${version}-${target}.zip"
  rm -f "$out"
  mkdir "$staging/$target"
  cp -R "${files[@]}" "$staging/$target/"
  node scripts/manifest-for.mjs "$target" > "$staging/$target/manifest.json"
  (cd "$staging/$target" && zip -qr - . -x "*.DS_Store") > "$out"
  echo "Created: $out"
done
