// 翻訳の協力者の検査（scripts/contributors.mjs）のテスト
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { contributorErrors, hasProfileLink } from '../scripts/contributors.mjs';

describe('翻訳の協力者の形式（contributorErrors）', () => {
  it('contributorsがない言語や、正しいユーザー名だけの言語はエラーにしない', () => {
    assert.deepEqual(contributorErrors({ code: 'ja' }), []);
    assert.deepEqual(contributorErrors({ code: 'ru', contributors: [] }), []);
    assert.deepEqual(contributorErrors({ code: 'ru', contributors: ['valfutz', 'mona-lisa', 'a1'] }), []);
  });

  it('配列でなければエラーにする', () => {
    assert.deepEqual(contributorErrors({ code: 'uk', contributors: 'bigvovan' }), [
      'languages.json: contributors of uk must be an array of GitHub usernames'
    ]);
  });

  it('GitHubのユーザー名の形式でないものをエラーにする', () => {
    const invalid = ['', '-a', 'a-', 'a--b', 'a_b', 'a/b', 'a'.repeat(40), 3, null];
    assert.deepEqual(
      contributorErrors({ code: 'ru', contributors: invalid }),
      invalid.map((login) => `languages.json: contributors of ru: invalid GitHub username: ${JSON.stringify(login)}`)
    );
    assert.deepEqual(contributorErrors({ code: 'ru', contributors: ['a'.repeat(39)] }), []);
  });

  it('大文字・小文字だけが違う重複をエラーにする', () => {
    assert.deepEqual(contributorErrors({ code: 'ru', contributors: ['valfutz', 'VALFUTZ'] }), [
      'languages.json: contributors of ru: duplicate GitHub username: VALFUTZ'
    ]);
  });
});

describe('READMEのプロフィールへのリンク（hasProfileLink）', () => {
  const html = (url) => `| Русский | <a href="${url}"><img src="https://github.com/valfutz.png?size=48" alt=""> @valfutz</a> |`;

  it('href属性やMarkdownのリンク先がプロフィールのURLなら、リンクありとする', () => {
    assert.equal(hasProfileLink(html('https://github.com/valfutz'), 'valfutz'), true);
    assert.equal(hasProfileLink(html('https://github.com/valfutz/'), 'valfutz'), true);
    assert.equal(hasProfileLink(html('https://github.com/Valfutz'), 'valfutz'), true);
    assert.equal(hasProfileLink('[@valfutz](https://github.com/valfutz)', 'valfutz'), true);
  });

  it('プロフィール以外のURLは、リンクありとしない', () => {
    // リポジトリなどの下位のURL
    assert.equal(hasProfileLink(html('https://github.com/valfutz/example'), 'valfutz'), false);
    assert.equal(hasProfileLink('[@valfutz](https://github.com/valfutz/example)', 'valfutz'), false);
    // 別の名前への前方一致
    assert.equal(hasProfileLink(html('https://github.com/valfutzX'), 'valfutz'), false);
    // クエリ・ハッシュ付き、別のホスト
    assert.equal(hasProfileLink(html('https://github.com/valfutz?tab=repositories'), 'valfutz'), false);
    assert.equal(hasProfileLink(html('https://example.com/valfutz'), 'valfutz'), false);
  });

  it('アバター画像のURLや、リンクでない文字列だけでは、リンクありとしない', () => {
    assert.equal(hasProfileLink('<img src="https://github.com/valfutz.png?size=48" alt="">', 'valfutz'), false);
    assert.equal(hasProfileLink('See https://github.com/valfutz for details.', 'valfutz'), false);
  });

  it('<a>要素のhref属性（引用符はどちらでも）と、画像を中に置いたMarkdownのリンクを数える', () => {
    assert.equal(hasProfileLink(`<a title="x" href='https://github.com/valfutz'>x</a>`, 'valfutz'), true);
    assert.equal(hasProfileLink('<a\n  href="https://github.com/valfutz">x</a>', 'valfutz'), true);
    assert.equal(hasProfileLink('[![@valfutz](https://github.com/valfutz.png)](https://github.com/valfutz)', 'valfutz'), true);
  });

  it('リンクとして働かない記述は数えない', () => {
    // href以外の属性、<a>以外の要素
    assert.equal(hasProfileLink('<a data-href="https://github.com/valfutz">x</a>', 'valfutz'), false);
    assert.equal(hasProfileLink('<a data-x="1"data-href="https://github.com/valfutz">x</a>', 'valfutz'), false);
    assert.equal(hasProfileLink('<link href="https://github.com/valfutz">', 'valfutz'), false);
    // Markdownの画像の記法
    assert.equal(hasProfileLink('![x](https://github.com/valfutz)', 'valfutz'), false);
    // 表示されない部分（HTMLのコメント、コードブロック、インラインコード）
    assert.equal(hasProfileLink('<!-- <a href="https://github.com/valfutz">x</a> -->', 'valfutz'), false);
    assert.equal(hasProfileLink('```html\n<a href="https://github.com/valfutz">x</a>\n```', 'valfutz'), false);
    assert.equal(hasProfileLink('`[x](https://github.com/valfutz)`', 'valfutz'), false);
  });

  it('形式の正しくないユーザー名では、常にリンクなしとする', () => {
    assert.equal(hasProfileLink('<a href="https://github.com/.*">', '.*'), false);
  });
});
