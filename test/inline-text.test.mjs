import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { missingTextTargets } from '../scripts/inline-text.mjs';
import { loadPage, readRepoFile } from './helpers.mjs';

describe('インラインタグの外側の書き込み先', () => {
  it('先頭・隣接するタグの間・末尾の追加を検出する', () => {
    assert.deepEqual(missingTextTargets(
      '<a>A</a><strong>B</strong> and <a>C.</a>',
      '前<a>A</a>と<strong>B</strong>と<a>C</a>。'
    ), ['before the first inline tag', 'between inline tags 1 and 2', 'after the last inline tag']);
  });

  it('原文の空白を置き換える場合や訳文が空白だけの区間は許可する', () => {
    assert.deepEqual(missingTextTargets(
      'See <a>A</a> <a>B</a>', ' <a>A</a>と<a>B</a> '
    ), []);
  });
});

describe('全言語のインライン翻訳', () => {
  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 初期表示と動的追加で辞書どおりに翻訳し、リンクを保持する`, async (t) => {
      const raw = readRepoFile(`dictionaries/${code}.json`);
      const dict = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, '')).translations;
      const keys = Object.keys(dict).filter((key) => /<[a-z]+>/.test(key));
      assert.ok(keys.length > 0);
      // タグの前後に余分な空白ノードを作らず、原文の構造だけで翻訳できるか確認する
      // spanは画面幅で表示を切り替えるものだけが対象なので、実際のページと同じクラスを付ける
      const rowsHtml = (texts) => texts.map((text) => `<p>${text
        .replaceAll('<a>', '<a href="/test">').replaceAll('<span>', '<span class="hide-sm">')}</p>`).join('');
      const html = `<nav>${rowsHtml(keys)}</nav>`;
      const page = await loadPage({
        url: 'https://github.com/octo/repo/settings',
        body: html,
        settings: { language: code },
        fetchImpl: async () => ({ ok: true, text: async () => raw })
      });
      t.after(() => page.close());
      // & や > のエスケープを実際のDOMと揃える
      const expected = page.document.createElement('template');
      expected.innerHTML = rowsHtml(keys.map((key) => dict[key]));
      const expectedRows = expected.content.querySelectorAll('p');
      for (const phase of ['初期表示', '動的追加']) {
        if (phase === '動的追加') page.document.body.insertAdjacentHTML('beforeend', html);
        await page.settle();
        const rows = page.document.querySelectorAll('nav:last-child > p');
        assert.equal(rows.length, keys.length);
        for (const [i, key] of keys.entries()) {
          assert.equal(rows[i].innerHTML, expectedRows[i].innerHTML, `${phase}: ${key}`);
        }
      }
    });
  }
});
