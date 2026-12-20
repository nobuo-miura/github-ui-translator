import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { manifestFor } from '../scripts/manifest-for.mjs';
import { readRepoFile } from './helpers.mjs';

const manifest = JSON.parse(readRepoFile('manifest.json'));

describe('配布用zipのmanifest（scripts/manifest-for.mjs）', () => {
  it('Chrome・Edge用は、backgroundにservice_workerだけを残す', () => {
    const result = manifestFor(manifest, 'chromium');
    assert.deepEqual(result.background, { service_worker: manifest.background.service_worker });
  });

  it('Firefox用は、backgroundにscriptsだけを残す', () => {
    const result = manifestFor(manifest, 'firefox');
    assert.deepEqual(result.background, { scripts: manifest.background.scripts });
  });

  it('background以外は変えず、元のmanifestも変更しない', () => {
    const original = structuredClone(manifest);
    const withoutBackground = (value) => {
      const copy = structuredClone(value);
      delete copy.background;
      return copy;
    };
    for (const target of ['chromium', 'firefox']) {
      assert.deepEqual(withoutBackground(manifestFor(manifest, target)), withoutBackground(manifest));
    }
    assert.deepEqual(manifest, original);
  });

  it('知らないブラウザーや、backgroundの片方がないmanifestはエラーにする', () => {
    assert.throws(() => manifestFor(manifest, 'safari'), /Unknown target/);
    assert.throws(() => manifestFor({ ...manifest, background: { service_worker: 'background.js' } }, 'chromium'), /both/);
  });
});

// manifestFor単体ではなく、build.shが実際に書き分けたzipを作ることを確かめる
// （build.shから呼び出しを消しても、manifestForのテストだけでは気づけないため）
describe('配布用zip（build.sh）', () => {
  it('Chrome・Edge用とFirefox用の2つを作り、それぞれbackgroundの片方だけを入れる', () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'github-ui-translator-build-'));
    try {
      // リポジトリにzipを作らないよう、一時フォルダーにコピーしてビルドする
      const skipped = new Set(['.git', 'node_modules']);
      fs.cpSync(root, dir, {
        recursive: true,
        filter: (source) => !skipped.has(path.basename(source)) && !source.endsWith('.zip')
      });
      execFileSync('bash', [path.join(dir, 'build.sh')], { stdio: 'pipe' });
      const expected = {
        chromium: { service_worker: manifest.background.service_worker },
        firefox: { scripts: manifest.background.scripts }
      };
      const zips = fs.readdirSync(dir).filter((name) => name.endsWith('.zip')).sort();
      assert.deepEqual(zips, Object.keys(expected).map((target) => `github-ui-translator-v${manifest.version}-${target}.zip`));
      for (const [target, background] of Object.entries(expected)) {
        const zip = path.join(dir, `github-ui-translator-v${manifest.version}-${target}.zip`);
        const zipped = JSON.parse(execFileSync('unzip', ['-p', zip, 'manifest.json'], { encoding: 'utf8' }));
        assert.deepEqual(zipped.background, background, target);
        const files = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n');
        for (const file of [...manifest.background.scripts, 'content.js', 'manifest.json']) {
          assert.ok(files.includes(file), `${target}: ${file}`);
        }
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
