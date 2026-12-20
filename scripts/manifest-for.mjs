// 配布用zipに入れるmanifest.jsonを、ブラウザーごとに書き分ける。
// リポジトリのmanifest.jsonは、展開したフォルダーをどのブラウザーでも読み込めるよう、backgroundに
// Chrome・Edge用のservice_workerとFirefox用のscriptsを両方書いている。ストアの検証はもう一方を
// 警告（Chrome・Firefox）やエラー（Edge Add-ons）にするので、zipにはそのブラウザーが使う方だけを残す。
// 使い方: node scripts/manifest-for.mjs <chromium|firefox>  （標準出力に書き出す）
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const TARGETS = ['chromium', 'firefox'];

/**
 * @param {object} manifest リポジトリのmanifest.json
 * @param {'chromium' | 'firefox'} target
 * @returns {object} 書き分けたmanifest（引数は変更しない）
 */
export function manifestFor(manifest, target) {
  if (!TARGETS.includes(target)) throw new Error(`Unknown target: ${target}`);
  const result = structuredClone(manifest);
  const background = result.background;
  if (!background?.service_worker || !background?.scripts) {
    throw new Error('manifest.json: background must have both service_worker and scripts');
  }
  if (target === 'chromium') delete background.scripts;
  else delete background.service_worker;
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  process.stdout.write(JSON.stringify(manifestFor(manifest, process.argv[2]), null, 2) + '\n');
}
