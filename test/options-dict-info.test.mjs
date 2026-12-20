// オプションページの「辞書の情報」（言語・翻訳の協力者・収録件数）のテスト
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadOptions, readRepoFile } from './helpers.mjs';

describe('辞書の情報', () => {
  let options;
  afterEach(() => options?.close());

  // 各行の [言語, 協力者のセルの文字列, 収録件数]
  const rows = () => [...options.document.querySelectorAll('#dict-info tr')]
    .map((tr) => [...tr.cells].map((td) => td.textContent));
  const linksOf = (rowIndex) => [...options.document.querySelectorAll('#dict-info tr')[rowIndex].querySelectorAll('a')];

  it('languages.jsonの協力者を、言語ごとにGitHubのプロフィールへのリンクで表示する', async () => {
    options = await loadOptions({ hash: '#dictionaries' });
    const { languages } = JSON.parse(readRepoFile('languages.json'));
    assert.deepEqual(
      rows().map(([name, contributors]) => [name, contributors]),
      languages.map(({ name, contributors = [] }) => [name, contributors.map((login) => `@${login}`).join(', ')])
    );
    languages.forEach(({ contributors = [] }, i) => {
      assert.deepEqual(linksOf(i).map((a) => a.href), contributors.map((login) => `https://github.com/${login}`));
    });
  });

  it('協力者がいない言語は空欄にし、複数いるときはカンマで区切る', async () => {
    options = await loadOptions({
      dicts: { aa: { Code: 'A' }, bb: {} },
      languageList: [
        { code: 'aa', name: 'AA' },
        { code: 'bb', name: 'BB', contributors: ['octocat', 'mona-lisa'] },
        { code: 'cc', name: 'CC', contributors: [] }
      ]
    });
    assert.deepEqual(rows(), [
      ['AA', '', 'dictionaryCount(1)'],
      ['BB', '@octocat, @mona-lisa', 'dictionaryCount(0)'],
      ['CC', '', 'dictionaryCount(0)']
    ]);
    const [first] = linksOf(1);
    assert.equal(first.href, 'https://github.com/octocat');
    assert.equal(first.target, '_blank');
    assert.equal(first.rel, 'noopener noreferrer');
  });

  it('表の見出しは言語・協力者・収録件数の順に並べる', async () => {
    options = await loadOptions();
    const headers = [...options.document.querySelectorAll('#dict-info-table th')].map((th) => th.textContent);
    assert.deepEqual(headers, ['languageColumn', 'contributorsColumn', 'entryCountColumn']);
  });
});
