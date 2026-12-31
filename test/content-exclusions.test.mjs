// ユーザー作成コンテンツ（リポジトリ名・ファイル名・タイトル等）を誤訳しないためのテスト
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { bundled } from './bundled-pages.mjs';
import { loadPage, readRepoFile } from './helpers.mjs';

const DICT = {
  Code: 'コード',
  General: '一般',
  Inbox: '受信トレイ',
  'Set up job': 'ジョブのセットアップ',
  Build: 'ビルド',
  'Target:': 'ターゲット:'
};

let page;
afterEach(() => page?.close());

// 除外の判定は、1回の走査の間だけ祖先の結果を使い回す（isInExcludedArea）
describe('除外の判定結果の使い回し', () => {
  const URL = 'https://github.com/octo/repo';

  it('除外した領域と同じ親を持つ要素は訳し、除外した領域の中は深さによらず訳さない', async () => {
    page = await loadPage({
      url: URL,
      dict: DICT,
      body: `<div><button id="before">Code</button>
        <div class="markdown-body"><button id="in">Code</button><div><div><button id="deep">Code</button></div></div></div>
        <div><button id="after">Code</button></div></div>`
    });
    assert.equal(page.text('#before'), 'コード');
    assert.equal(page.text('#in'), 'Code');
    assert.equal(page.text('#deep'), 'Code');
    assert.equal(page.text('#after'), 'コード');
  });

  it('前の走査の結果は残さず、除外した領域への出入りを次の走査で判定し直す', async () => {
    page = await loadPage({
      url: URL,
      dict: DICT,
      body: `<div id="area" class="markdown-body"><button id="moved">Code</button></div>
        <div id="plain"><button id="first">Code</button></div>`
    });
    const { document } = page;
    assert.equal(page.text('#moved'), 'Code');
    assert.equal(page.text('#first'), 'コード');

    // 除外した領域の外へ移したら訳す
    document.querySelector('#plain').append(document.querySelector('#moved'));
    await page.settle();
    assert.equal(page.text('#moved'), 'コード');

    // 前の走査では除外していなかった領域でも、あとから除外した領域になったら、追加した要素を訳さない
    document.querySelector('#plain').className = 'markdown-body';
    document.querySelector('#plain').insertAdjacentHTML('beforeend', '<button id="added">Code</button>');
    await page.settle();
    assert.equal(page.text('#added'), 'Code');
  });
});

describe('PRのサイドバーの選択メニューの候補', () => {
  const dict = {
    ...DICT, Assignees: '担当者', Suggestions: '候補', 'Select assignees': '担当者を選択', 'Select projects': 'プロジェクトを選択'
  };
  const row = (id) => `<label class="select-menu-item text-normal" role="menuitemcheckbox"><span class="js-username" id="${id}">Code</span>
    <span class="description" id="${id}-name">Inbox</span></label>`;
  // PR詳細はメニューごとにフォームがありaria-labelが付く。PR作成は全体で1つのフォームで、aria-labelはない
  const PAGES = [['PR詳細', 'pull/1', (label) => ` class="js-issue-sidebar-form" aria-label="${label}"`], ['PR作成', 'compare/main...topic', () => ' id="new_pull_request"']];
  const MENUS = [['reviewers-select-menu', 'Select reviewers'], ['assignees-select-menu', 'Select assignees'], ['projects-select-menu', 'Select projects'], ['milestone-select-menu', 'Select milestones']];

  for (const [name, path, attributes] of PAGES) {
    for (const [id, label] of MENUS) {
      it(`${name}の#${id}: 最初からある候補も、あとから追加された候補も訳さない`, async () => {
        page = await loadPage({
          url: `https://github.com/octo/repo/${path}`,
          dict,
          body: `<form${attributes(label)}><details id="${id}" open><summary role="button" id="heading">Assignees</summary>
            <details-menu role="menu"><div class="select-menu-header"><span class="select-menu-title" id="title">Suggestions</span></div>
            <div id="list">${row('first')}</div></details-menu></details></form>`
        });
        page.document.querySelector('#list').insertAdjacentHTML('beforeend', row('added'));
        await page.settle();
        for (const user of ['first', 'added']) {
          assert.equal(page.text(`#${user}`), 'Code');
          assert.equal(page.text(`#${user}-name`), 'Inbox');
        }
        // 固定の見出しは訳す
        assert.equal(page.text('#heading'), '担当者');
        assert.equal(page.text('#title'), '候補');
      });
    }
  }

  // 一覧の担当者の絞り込みメニューは、サイドバーの担当者のメニューとidが同じ
  for (const path of ['issues', 'pulls']) {
    it(`一覧（/${path}）の担当者の絞り込みでは、ユーザー名だけを残して固定の選択肢を訳す`, async () => {
      const options = (id) => `<a class="select-menu-item" role="menuitemradio" id="${id}-nobody" href="/octo/repo/${path}?q=no%3Aassignee">Assigned to nobody</a>
        <a class="select-menu-item" role="menuitemradio" id="${id}-user" href="/octo/repo/${path}?q=assignee%3ACode">Code</a>`;
      page = await loadPage({
        url: `https://github.com/octo/repo/${path}`,
        dict: { ...dict, 'Assigned to nobody': '担当者なし' },
        body: `<details id="assignees-select-menu" open><summary role="button">Assignees</summary><details-menu role="menu" id="list">${options('first')}</details-menu></details>`
      });
      page.document.querySelector('#list').insertAdjacentHTML('beforeend', options('added'));
      await page.settle();
      for (const id of ['first', 'added']) {
        assert.equal(page.text(`#${id}-nobody`), '担当者なし');
        assert.equal(page.text(`#${id}-user`), 'Code');
      }
    });
  }

  // 新しいPR画面のレビュアーの候補。クラス名は、直接開いたときと、画面を移ったときで形式が変わる
  for (const className of [(name) => `${name}__bLvEK9`, (name) => `ReviewerPicker-module_bLvEK9_${name}`]) {
    it(`新しいPR画面のレビュアー（${className('reviewerOptionLogin')}）: 候補の名前を訳さない`, async () => {
      const option = (id) => `<li role="option"><span class="prc-ActionList-ItemLabel-81ohH"><span class="${className('reviewerOption')}">
        <span class="${className('reviewerOptionLogin')}" id="${id}">Code</span><span class="${className('reviewerOptionName')}" id="${id}-name">Inbox</span></span></span></li>`;
      page = await loadPage({
        url: 'https://github.com/octo/repo/pull/1',
        dict,
        body: `<div role="dialog" aria-labelledby="title" class="prc-SelectPanel-Overlay-tEbxh"><h1 id="title">Assignees</h1>
          <ul role="listbox" aria-labelledby="title" id="list"><li role="presentation"><h3 id="group">Suggestions</h3></li>${option('first')}</ul></div>`
      });
      page.document.querySelector('#list').insertAdjacentHTML('beforeend', option('added'));
      await page.settle();
      for (const user of ['first', 'added']) {
        assert.equal(page.text(`#${user}`), 'Code');
        assert.equal(page.text(`#${user}-name`), 'Inbox');
      }
      assert.equal(page.text('#title'), '担当者');
      assert.equal(page.text('#group'), '候補');
    });
  }
});

// 辞書がaria-labelを訳すと、そのaria-labelで指定した除外は一致しなくなり、中の名前が誤訳される
it('除外セレクターに使う英語のaria-labelは、辞書で訳さない', () => {
  const source = readRepoFile('content.js');
  const start = source.indexOf('const EXCLUDE_SELECTOR_BASE');
  const selectors = source.slice(start, source.indexOf('\n  ];', start));
  // 対象の要素の子孫を除外しているものだけを調べる。要素自身を除外していれば、aria-labelも訳さない
  const labels = [...selectors.matchAll(/\[aria-label="([^"]+)"\] /g)].map(([, label]) => label);
  assert.ok(labels.includes('User results'));
  // ボタンごと除外している（button[aria-label$=" branch"]）ので、aria-labelは訳されない
  const kept = new Set(['Select a branch']);
  const translations = bundled('ja');
  assert.deepEqual(labels.filter((label) => !kept.has(label) && Object.hasOwn(translations, label)), []);
});

// 辞書に載らない文字は、場所を調べる前に終える（findEntry）
describe('辞書に載らない文字の扱い', () => {
  it('その語自身が辞書になくても、別のキーの訳を使う語は訳す', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: { Dismiss: '閉じる' },
      body: '<div class="flash"><button id="flash">Dismiss alert</button></div><button id="other">Dismiss alert</button>'
    });
    assert.equal(page.text('#flash'), '閉じる');
    assert.equal(page.text('#other'), 'Dismiss alert');
  });

  it('入れ子の要素の中で訳がなかった文字も、あとから辞書の語に変わったら訳す', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: DICT,
      body: '<nav><h2><button id="b">octocat</button></h2></nav>'
    });
    const text = page.document.querySelector('#b').firstChild;
    assert.equal(page.text('#b'), 'octocat');
    text.nodeValue = 'Code';
    await page.settle();
    assert.equal(page.text('#b'), 'コード');
    text.nodeValue = 'hubot';
    await page.settle();
    assert.equal(page.text('#b'), 'hubot');
  });
});

describe('共通の除外セレクター', () => {
  it('.markdown-body・code・ユーザーのホバーカード内は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: DICT,
      body: `<nav>
        <div class="markdown-body"><span id="md">Code</span></div>
        <code id="code">Code</code>
        <span data-hovercard-type="user" id="user">Code</span>
        <span id="ok">Code</span>
      </nav>`
    });
    assert.equal(page.text('#md'), 'Code');
    assert.equal(page.text('#code'), 'Code');
    assert.equal(page.text('#user'), 'Code');
    assert.equal(page.text('#ok'), 'コード');
  });

  it('用途が明示されたlistboxの候補行（ラベル名等）は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues/1',
      dict: DICT,
      body: `<div role="dialog">
        <h2 id="title">General</h2>
        <div role="listbox" aria-label="Label results"><div role="option" id="opt">Code</div></div>
      </div>`
    });
    assert.equal(page.text('#title'), '一般');
    assert.equal(page.text('#opt'), 'Code');
  });
});

describe('グローバルヘッダーのクイック検索', () => {
  it('入力語のオーバーレイと候補行は翻訳せず、候補グループ名は翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: DICT,
      body: `<div role="dialog" aria-label="Quick search">
        <div data-testid="quick-search-input-overlay"><span id="query">Code</span></div>
        <ul role="group" aria-label="Code">
          <li data-testid="quick-search-suggestion"><span id="file">Code</span></li>
        </ul>
      </div>
      <button id="open" aria-label="Open quick search dialog, type / to search"><span id="btn">Code</span></button>`
    });
    assert.equal(page.text('#query'), 'Code');
    assert.equal(page.text('#file'), 'Code');
    assert.equal(page.text('#btn'), 'Code');
    assert.equal(page.document.querySelector('[role="group"]').getAttribute('aria-label'), 'コード');
  });
});

describe('ユーザー作成コンテンツへのリンク', () => {
  const cases = [
    ['Issue', '/octo/repo/issues/1'],
    ['Pull request', '/octo/repo/pull/2'],
    ['ファイル・ディレクトリ', '/octo/repo/tree/main/Code'],
    ['コミット', '/octo/repo/commit/abc123'],
    ['Wikiページ', '/octo/repo/wiki/Code'],
    ['マイルストーン', '/octo/repo/milestones/Code'],
    ['リリース', '/octo/repo/releases/tag/v1.0.0'],
    ['Organizationのチーム', '/orgs/octo/teams/code'],
    ['比較範囲', '/octo/repo/compare/main...Code']
  ];

  for (const [name, href] of cases) {
    it(`${name}へのリンク（${href}）は翻訳しない`, async () => {
      page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: `<nav><a id="a" href="${href}">Code</a></nav>` });
      assert.equal(page.text('#a'), 'Code');
    });
  }

  it('新規作成への固定リンクは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: DICT,
      body: '<nav><a id="wiki" href="/octo/repo/wiki/_new">Code</a><a id="ms" href="/octo/repo/milestones/new">Code</a></nav>'
    });
    assert.equal(page.text('#wiki'), 'コード');
    assert.equal(page.text('#ms'), 'コード');
  });

  it('プルリクエスト作成への比較リンク（?expand=1）は翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: DICT,
      body: '<nav><a id="cmp" href="/octo/repo/compare/feature?expand=1">Code</a><a id="range" href="/octo/repo/compare/main...Code">Code</a></nav>'
    });
    assert.equal(page.text('#cmp'), 'コード');
    assert.equal(page.text('#range'), 'Code');
  });

  it('チーム画面のタブ・ロール絞り込みとチーム作成ボタンは翻訳し、チーム名は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/orgs/octo/teams/core',
      dict: DICT,
      body: `<nav><a id="tab" href="/orgs/octo/teams/core/members">Code</a><a id="new" href="/orgs/octo/new-team">Code</a><a id="list" href="/orgs/octo/teams">Code</a>
        <a id="role" href="/orgs/octo/teams/core?query=role%3Amember">Code</a><a id="name" href="/orgs/octo/teams/code">Code</a></nav>`
    });
    assert.equal(page.text('#tab'), 'コード');
    assert.equal(page.text('#new'), 'コード');
    assert.equal(page.text('#list'), 'コード');
    assert.equal(page.text('#role'), 'コード');
    assert.equal(page.text('#name'), 'Code');
  });

  it('新しいPR画面のタブはPRへのリンクでも翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2',
      dict: DICT,
      body: `<nav>
        <a id="tab" data-dd-action-name="pull_requests.navigation.commits" href="/octo/repo/pull/2/commits"><span>Code</span></a>
        <a id="tab2" data-telemetry-action="pull_requests.navigation.conversation" href="/octo/repo/pull/2"><span>Code</span></a>
        <a id="title" href="/octo/repo/pull/2"><span>Code</span></a>
      </nav>`
    });
    // 計測用の属性名は data-dd-action-name（旧）と data-telemetry-action（新）のどちらでも判別する
    assert.equal(page.text('#tab'), 'コード');
    assert.equal(page.text('#tab2'), 'コード');
    assert.equal(page.text('#title'), 'Code');
  });

  it('表示中のPRのコメント絞り込みボタン（View your comments）は翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2',
      dict: DICT,
      body: `<section aria-label="Merge status">
        <a id="btn" data-component="LinkButton" href="/octo/repo/pull/2?comments=mode:mine#overview-comments"><span>Code</span></a>
        <a id="title" href="/octo/repo/pull/2"><span>Code</span></a>
      </section>`
    });
    assert.equal(page.text('#btn'), 'コード');
    assert.equal(page.text('#title'), 'Code');
  });

  it('ボタン形式でも、Issue/PRへのリンクに出るユーザー作成タイトルは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2',
      dict: DICT,
      body: `<section aria-label="Merge status">
        <a id="issue" data-component="LinkButton" href="/octo/repo/issues/3"><span>Code</span></a>
        <a id="other-pr" data-component="LinkButton" href="/octo/repo/pull/5?comments=mode:mine"><span>Code</span></a>
        <a id="no-query" data-component="LinkButton" href="/octo/repo/pull/2"><span>Code</span></a>
        <a id="commit" data-component="LinkButton" href="/octo/repo/commit/abc123"><span>Code</span></a>
      </section>`
    });
    assert.equal(page.text('#issue'), 'Code');
    assert.equal(page.text('#other-pr'), 'Code');
    assert.equal(page.text('#no-query'), 'Code');
    assert.equal(page.text('#commit'), 'Code');
  });

  it('表示中のPRのコンフリクト解決ボタン（Resolve conflicts）は翻訳し、別のPRへのものは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2',
      dict: DICT,
      body: `<section aria-label="Merge status">
        <a id="btn" data-component="LinkButton" href="https://github.com/octo/repo/pull/2/conflicts"><span>Code</span></a>
        <a id="other-pr" data-component="LinkButton" href="/octo/repo/pull/5/conflicts"><span>Code</span></a>
        <a id="plain" href="/octo/repo/pull/2/conflicts"><span>Code</span></a>
      </section>`
    });
    assert.equal(page.text('#btn'), 'コード');
    assert.equal(page.text('#other-pr'), 'Code');
    assert.equal(page.text('#plain'), 'Code');
  });
});

describe('旧来のブランチ選択メニュー（ref-selector）', () => {
  // リポジトリSettingsの「Switch to another branch」ダイアログと同じ構造
  const picker = (selected) => '<div role="dialog"><h1 id="title">Code</h1><details class="select-menu details-overlay">' +
    `<summary class="btn"><span id="selected" class="css-truncate-target" data-menu-button>${selected}</span></summary>` +
    '<details-menu class="select-menu-modal"><ref-selector type="branch"><div class="SelectMenu-list" role="menu"><div><div>' +
    '<label id="option" class="SelectMenu-item" role="menuitemradio" aria-checked="false">' +
    '<input type="radio" name="branch" value="Code" hidden><span class="select-menu-item-text" data-menu-button-text title="Code">Code</span>' +
    '</label></div></div></div></ref-selector></details-menu></details></div>';

  it('候補行と選択中のブランチ名は翻訳せず、ダイアログの見出しは翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/settings', dict: DICT, body: picker('Code') });
    assert.equal(page.text('#option'), 'Code');
    assert.equal(page.text('#selected'), 'Code');
    assert.equal(page.text('#title'), 'コード');
  });

  it('あとから開いた候補行のブランチ名も翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/settings', dict: DICT, body: '<div id="root"></div>' });
    page.document.querySelector('#root').insertAdjacentHTML('beforeend', picker('main'));
    await page.settle();
    assert.equal(page.text('#option'), 'Code');
  });
});

describe('リリース一覧', () => {
  // 左側の目次（On this page）はnavのaria-labelが「Releases and tags」等で変わるため、
  // リンク先のアンカー（#release-…）で判定する
  const toc = (id, name) => '<nav aria-label="Releases and tags"><div data-component="Sidebar.Item">' +
    `<a id="${id}" data-turbo="false" href="#release-untagged-abc123">${name}</a></div></nav>`;

  it('目次のリリース名は翻訳せず、ほかの固定UIは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/releases',
      dict: DICT,
      body: toc('toc', 'Code') + '<section id="release-1"><h2 id="sr" class="sr-only">Code</h2>' +
        '<button id="btn">Code</button></section>'
    });
    assert.equal(page.text('#toc'), 'Code');
    assert.equal(page.text('#sr'), 'Code');
    assert.equal(page.text('#btn'), 'コード');
  });

  it('あとから追加された目次のリリース名も翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/releases', dict: DICT, body: '<div id="root"></div>' });
    page.document.querySelector('#root').insertAdjacentHTML('beforeend', toc('toc', 'Code'));
    await page.settle();
    assert.equal(page.text('#toc'), 'Code');
  });
});

describe('リポジトリのコード画面', () => {
  it('タイトルのリポジトリ名は翻訳せず、隣のボタンは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/Code',
      dict: DICT,
      body: `<div id="repo-title-component">
        <div data-testid="repo-name-wrapper" title="Code"><strong><a id="name" data-testid="repo-name-link" href="/octo/Code">Code</a></strong></div>
        <button id="btn">Code</button>
      </div>`
    });
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#btn'), 'コード');
  });
});

describe('CSS Modulesのクラス名に依存する除外（新旧どちらの形式でも効く）', () => {
  const cases = [
    ['/repos のリポジトリ名', 'https://github.com/repos', 'ReposListItem-module__NwoTitle__a1b2c', 'ReposListItem-module_3U0AWW_NwoTitle'],
    ['/repos の説明文', 'https://github.com/repos', 'ReposListItem-module__FormattedDescription__a1b2c', 'ReposListItem-module_iipd_W_FormattedDescription'],
    ['/repos のリポジトリ名（部品の名前が入らない形式）', 'https://github.com/repos', 'ReposListItem-module__NwoTitle__a1b2c', 'NwoTitle__a1b2c3'],
    ['/repos の説明文（部品の名前が入らない形式）', 'https://github.com/repos', 'ReposListItem-module__FormattedDescription__a1b2c', 'FormattedDescription__a1b2c3'],
    ['イシューフォーム', 'https://github.com/octo/repo/issues/new', 'IssueFormElements-module__formElementsContainer__a1b2c', 'formElementsContainer__uAB4Ti']
  ];

  for (const [name, url, oldClass, newClass] of cases) {
    it(name, async () => {
      page = await loadPage({
        url,
        dict: DICT,
        body: `<nav>
          <div class="${oldClass}"><span id="old">Code</span></div>
          <div class="${newClass}"><span id="new">Code</span></div>
          <span id="ok">Code</span>
        </nav>`
      });
      assert.equal(page.text('#old'), 'Code');
      assert.equal(page.text('#new'), 'Code');
      assert.equal(page.text('#ok'), 'コード');
    });
  }

  it('テンプレート選択ダイアログのテンプレート名', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues',
      dict: DICT,
      body: `<div role="dialog"><ul data-testid="template-list">
        <li><span id="old" class="IssueTemplateItem-module__actionListTitle__a1b2c">Code</span></li>
        <li><span id="new" class="actionListTitle__MASHts">Code</span></li>
      </ul><h2 id="title">Code</h2></div>`
    });
    assert.equal(page.text('#old'), 'Code');
    assert.equal(page.text('#new'), 'Code');
    assert.equal(page.text('#title'), 'コード');
  });

  for (const [path, open, close] of [
    ['issues', '<div role="dialog"><ul data-testid="template-list">', '</ul></div>'],
    ['issues/new/choose', '<main><ul>', '</ul></main>']
  ]) {
    it(`/${path} で、テンプレートと外部リンクの名前・説明は翻訳せず、GitHubの固定の行は翻訳する`, async () => {
      // GitHubの実際のDOMと同じ形（クラス名は「IssueTemplateItem-module_<hash>_actionListTitle」）
      const row = (id, icon, href, label = '') =>
        '<li class="prc-ActionList-ActionListItem-So4vC IssueTemplateItem-module_ESPJua_templateItemContainer">' +
        `<a aria-label="x" href="${href}"><span id="${id}" class="IssueTemplateItem-module_ESPJua_actionListTitle">Code</span>${label}` +
        `<span id="${id}-desc" class="prc-ActionList-Description-Z-EZJ">General</span><svg class="octicon ${icon}"></svg></a></li>`;
      page = await loadPage({
        url: `https://github.com/octo/repo/${path}`,
        dict: DICT,
        body: open + row('template', 'octicon-arrow-right', '/octo/repo/issues') +
          row('contact', 'octicon-link-external', 'https://example.com/') +
          // 空のイシューのリンクに似たURL。外部リンクのURLとテンプレートのファイル名はリポジトリ側で自由に決められる
          row('contact-similar', 'octicon-link-external', 'https://example.org/?template=BLANK_ISSUE_extra') +
          row('contact-same', 'octicon-link-external', 'https://example.org/octo/repo/issues/new?template=BLANK_ISSUE') +
          row('template-similar', 'octicon-arrow-right', '/octo/repo/issues/new?template=BLANK_ISSUE_extra.yml') +
          row('blank-link', 'octicon-arrow-right', '/octo/repo/issues/new?template=BLANK_ISSUE') +
          // リンク先の末尾に「/」が付いていても、同じように見分ける
          row('contact-slash', 'octicon-link-external', 'https://example.org/octo/repo/issues/new/?template=BLANK_ISSUE') +
          row('template-slash', 'octicon-arrow-right', '/octo/repo/issues/new/?template=BLANK_ISSUE_extra.yml') +
          row('blank-slash', 'octicon-arrow-right', '/octo/repo/issues/new/?template=BLANK_ISSUE') +
          row('blank-slash-label', 'octicon-arrow-right', '/octo/repo/issues/new/?template=BLANK_ISSUE',
            '<span class="IssueTemplateItem-module_ESPJua_inlineLabel">Maintainers only</span>') +
          row('blank', 'octicon-arrow-right', '/octo/repo/issues', '<span class="IssueTemplateItem-module_ESPJua_inlineLabel">Maintainers only</span>') +
          row('security', 'octicon-shield', '/octo/repo/security/advisories/new') + close
      });
      for (const id of ['template', 'contact', 'contact-similar', 'contact-same', 'template-similar', 'contact-slash', 'template-slash']) {
        assert.equal(page.text(`#${id}`), 'Code', id);
        assert.equal(page.text(`#${id}-desc`), 'General');
      }
      for (const id of ['blank', 'blank-link', 'blank-slash', 'blank-slash-label', 'security']) {
        assert.equal(page.text(`#${id}`), 'コード', id);
        assert.equal(page.text(`#${id}-desc`), '一般');
      }
    });
  }
});

describe('Issueのタイプ・フィールド', () => {
  it('サイドバーのフィールド名・値と、ItemPickerの候補行は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues/8',
      dict: DICT,
      body: `<div data-testid="sidebar-section">
        <h3 id="heading">General</h3>
        <button aria-label="Set Code, none">
          <span id="label" class="issueFieldLabel__N54pYB">Code</span>
          <span id="value" class="issueFieldValueText__AruN-Y">Code</span>
        </button>
        <ul data-testid="item-picker-root" role="listbox" aria-label="Issue Type results">
          <li role="option" id="opt">Code</li>
        </ul>
      </div>`
    });
    assert.equal(page.text('#heading'), '一般');
    assert.equal(page.text('#label'), 'Code');
    assert.equal(page.text('#value'), 'Code');
    assert.equal(page.text('#opt'), 'Code');
  });

  it('設定済みのタイプ名（type:で絞り込むリンク）は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues',
      dict: DICT,
      body: `<div data-testid="issue-type-container"><div class="issueTypeTokenContainer__5d1">
        <a id="type" href="/octo/repo/issues?q=type:%22Code%22"><span class="prc-Token-TokenBase-te5-F"><span>Code</span></span></a>
      </div></div>
      <a id="nav" href="/octo/repo">Code</a>`
    });
    assert.equal(page.text('#type'), 'Code');
    assert.equal(page.text('#nav'), 'コード');
  });

  for (const base of ['/settings', '/organizations/acme/settings']) {
    it(`${base}/issue-types の一覧のタイプ名・説明文は翻訳せず、固定文言は翻訳する`, async () => {
      page = await loadPage({
        url: `https://github.com${base}/issue-types`,
        dict: DICT,
        body: `<p id="intro">General</p>
        <ul><li data-testid="1" aria-label="&quot;Code&quot; Issue type list item">
          <a id="name" href="${base}/issue-types/1"><span>Code</span></a>
          <span id="desc">General</span>
        </li></ul>`
      });
      assert.equal(page.text('#intro'), '一般');
      assert.equal(page.text('#name'), 'Code');
      assert.equal(page.text('#desc'), 'General');
    });
  }

  it('Issue fieldsの編集画面の選択肢（Token）は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/issue-fields/1',
      dict: DICT,
      body: `<label id="field">General</label>
      <ul aria-label="Single select options"><li><span class="prc-Token-TokenBase-te5-F"><span id="opt">Code</span></span></li></ul>`
    });
    assert.equal(page.text('#field'), '一般');
    assert.equal(page.text('#opt'), 'Code');
  });
});

describe('レビュー送信ポップアップの保留中コメント', () => {
  it('コメント見出しのファイル名とツールチップは翻訳せず、ダイアログの見出しは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2',
      dict: DICT,
      body: `<div role="dialog">
        <h2 id="title">General</h2>
        <h3><a id="file" href="/octo/repo/pull/2/changes#r123">Code</a><span id="tip" data-component="Tooltip" aria-hidden="true">Code</span><span>Line 1</span></h3>
      </div>`
    });
    assert.equal(page.text('#title'), '一般');
    assert.equal(page.text('#file'), 'Code');
    assert.equal(page.text('#tip'), 'Code');
  });
});

describe('Organizationのチーム作成画面の親チーム選択', () => {
  const menu = (checked) => `<dl><dt>General</dt><dd><details>
    <summary role="button" aria-haspopup="menu"><span id="team-search-button-text" data-menu-button>${checked ? 'Code' : 'General'}</span></summary>
    <details-menu role="menu">
      <span id="header">General</span>
      <div id="team-search-results">
        <button type="button" role="menuitemradio" aria-checked="${checked}" data-team-name="Code"><div data-menu-button-text><span id="team">Code</span></div></button>
      </div>
    </details-menu>
  </details></dd></dl>`;

  it('候補のチーム名は翻訳せず、未選択時のボタンの固定文言は翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/orgs/acme/new-team', dict: DICT, body: menu(false) });
    assert.equal(page.text('#team'), 'Code');
    assert.equal(page.text('#team-search-button-text'), '一般');
  });

  it('チームを選択したあとのボタンのチーム名は翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/orgs/acme/new-team', dict: DICT, body: menu(true) });
    assert.equal(page.text('#team-search-button-text'), 'Code');
  });
});

describe('Organizationのチーム設定（コードレビュー）', () => {
  it('割り当てから外すメンバーの候補（ユーザー名）は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/orgs/acme/teams/core/edit/review_assignment',
      dict: DICT,
      body: `<details><summary role="button"><span id="btn">General</span></summary>
        <details-menu role="menu"><ul class="select-menu-list"><li>
          <label class="select-menu-item" role="menuitemcheckbox"><input type="checkbox"><span id="member" class="select-menu-item-text">Code</span></label>
        </li></ul></details-menu></details>`
    });
    assert.equal(page.text('#btn'), '一般');
    assert.equal(page.text('#member'), 'Code');
  });
});

describe('入力欄の内容', () => {
  it('親要素から走査してもtextareaの初期値（子テキスト）は翻訳せず、placeholderとaria-labelは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/1/changes',
      dict: DICT,
      body: `<fieldset aria-label="General"><div><span>
        <textarea id="ta" aria-label="General" placeholder="General">Code</textarea>
      </span></div></fieldset>`
    });
    const ta = page.document.querySelector('#ta');
    assert.equal(ta.defaultValue, 'Code');
    assert.equal(ta.getAttribute('placeholder'), '一般');
    assert.equal(ta.getAttribute('aria-label'), '一般');
  });
});

describe('Issue/PRのタイトル', () => {
  it('.markdown-titleと新しい形式のmarkdownTitle__<hash>のタイトルは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/1',
      dict: DICT,
      body: `<div data-component="PageHeader"><h1 data-component="Heading">
        <span id="new" class="f1 text-normal markdownTitle__jQX53G" data-component="Text" title="Code">Code</span>
      </h1></div>
      <h2><span id="old" class="markdown-title">Code</span></h2>
      <h3 id="heading">General</h3>`
    });
    assert.equal(page.text('#new'), 'Code');
    assert.equal(page.text('#old'), 'Code');
    assert.equal(page.text('#heading'), '一般');
  });
});

describe('PRのアーティファクト', () => {
  it('アーティファクト名は、見出し・切り替えボタン・サイドバー・切り替えメニューのどこでも翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/1/artifacts/1',
      dict: DICT,
      body: `<main><div class="Toolbar__6-j_Qg"><button type="button" class="prc-Button-ButtonBase-9n-Xk Switcher__rP_Gal">
          <span data-component="text" id="switcher" title="Code">Code</span></button></div>
        <nav aria-label="Artifacts"><div class="Item__jZ1pZ3 actionRow__3EJ1CL">
          <a href="/octo/repo/pull/1/artifacts/1"><span class="SidebarArtifactName__I8wQy9" id="sidebar">Code</span></a>
          <span class="prc-TooltipV2-Tooltip-tLeuB" id="tooltip">Code</span></div></nav>
        <section aria-labelledby="selected-artifact-heading" class="Artifact__A5ShNf">
          <h2 id="selected-artifact-heading" title="Code">Code</h2><h3 id="fixed">General</h3></section>
        <div role="dialog"><nav><ul><li><a href="/octo/repo/pull/1/artifacts/2">
          <span class="ArtifactName__OMqEoj" id="menu">Code</span></a></li></ul></nav></div></main>`
    });
    for (const id of ['switcher', 'sidebar', 'tooltip', 'selected-artifact-heading', 'menu']) {
      assert.equal(page.text(`#${id}`), 'Code', id);
    }
    assert.equal(page.text('#fixed'), '一般');
  });

  it('アーティファクト画面の外では、Switcher__を含むボタンの文言を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues',
      dict: DICT,
      body: `<main><button type="button" class="ViewSwitcher__abc123"><span data-component="text" id="view">Code</span></button></main>`
    });
    assert.equal(page.text('#view'), 'コード');
  });
});

describe('リポジトリの自動化', () => {
  it('詳細画面の見出しの自動化名は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automations/00000000-0000-4000-8000-000000000001',
      dict: DICT,
      body: `<main><header class="TitleRow__KTi4W4"><h2 class="Title__yos0L9" id="name">Code</h2>
        <button type="button" id="button">General</button></header></main>`
    });
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#button'), '一般');
  });

  it('自動化の詳細画面へのリンクの自動化名は、リポジトリ名がsettingsでも翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/settings/agents/automations',
      dict: DICT,
      body: `<main><h3 id="heading">General</h3>
        <a href="/octo/settings/agents/automations/00000000-0000-4000-8000-000000000001" id="name">Code</a>
        <a href="/octo/settings/agents/automations/00000000-0000-4000-8000-000000000001/edit" id="edit">Code</a>
        <a href="/octo/settings/agents/automations/new" id="new">Code</a>
        <a href="/octo/settings/agents/automations/new/" id="new-slash">Code</a>
        <a href="/octo/settings/agents/automations/00000000-0000-4000-8000-000000000001/" id="name-slash">Code</a></main>`
    });
    assert.equal(page.text('#heading'), '一般');
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#edit'), 'コード');
    assert.equal(page.text('#new'), 'コード');
    assert.equal(page.text('#new-slash'), 'コード');
    assert.equal(page.text('#name-slash'), 'Code');
  });

  it('実行履歴の「Automation」メニューの候補は翻訳せず、ほかの絞り込みメニューは翻訳する', async () => {
    const menu = (id, button) => `<ul role="menu" aria-labelledby="${button}"><li role="menuitemcheckbox">
      <span id="${id}">Code</span></li></ul>`;
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automation-runs',
      dict: DICT,
      body: `<main><div class="filters__RTjiNq" role="group">
          <button type="button" id="automation-button">Code</button>
          <button type="button" id="status-button">Code</button></div></main>
        <div data-component="Portal">${menu('automation', 'automation-button')}</div>
        <div data-component="Portal">${menu('status', 'status-button')}</div>`
    });
    assert.equal(page.text('#automation'), 'Code');
    assert.equal(page.text('#status'), 'コード');
  });

  it('実行履歴のURLの末尾にスラッシュがあっても、「Automation」メニューの候補は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automation-runs/',
      dict: DICT,
      body: `<main><div class="filters__RTjiNq" role="group"><button type="button" id="automation-button">Code</button></div></main>
        <div data-component="Portal"><ul role="menu" aria-labelledby="automation-button"><li role="menuitemcheckbox">
          <span id="automation">Code</span></li></ul></div>`
    });
    assert.equal(page.text('#automation'), 'Code');
  });
});

describe('Actionsの実行一覧', () => {
  it('ワークフロー別の一覧では見出しと各行のワークフロー名を翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/actions/workflows/code.yml',
      dict: DICT,
      body: `<div data-component="PageHeader"><h1 id="title" data-component="PH_Title">Code</h1></div>
      <section aria-label="Workflow runs for Code"><h2 id="sr">General</h2><ul role="list"><li>
        <div><strong id="wf" title="Code">Code</strong><span>#1:</span><span>Manually run</span></div>
      </li></ul></section>`
    });
    assert.equal(page.text('#title'), 'Code');
    assert.equal(page.text('#wf'), 'Code');
    assert.equal(page.text('#sr'), '一般');
  });

  it('全ワークフローの一覧でも各行のワークフロー名を翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/actions',
      dict: DICT,
      body: `<section aria-label="Workflow runs"><ul role="list"><li><div><strong id="wf">Code</strong><span>#1:</span></div></li></ul></section>`
    });
    assert.equal(page.text('#wf'), 'Code');
  });
});

describe('Organizationのリポジトリ一覧とチーム画面', () => {
  it('/orgs/<org>/repositories のリポジトリ名・説明は翻訳せず、可視性ラベルは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/orgs/acme/repositories',
      dict: { ...DICT, Private: 'プライベート' },
      body: `<div class="ReposListContainer__20MJPz"><ul role="list"><li aria-label="Code.">
        <div class="DefaultItemTitleContainer__Wu0ri7">
          <h4 class="heading__fzQskI DefaultItemTitle__ITneTl"><a href="/acme/Code"><span id="name">Code</span></a></h4>
          <span id="label" data-component="Label">Private</span>
        </div>
        <div class="FormattedDescription__JqeVHv"><div id="desc">General</div></div>
      </li></ul></div>`
    });
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#desc'), 'General');
    assert.equal(page.text('#label'), 'プライベート');
  });

  it('チーム画面のサイドバーのチーム名は翻訳せず、Aboutの見出しは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/orgs/acme/teams/code',
      dict: DICT,
      body: `<div class="Layout-sidebar">
        <div class="d-flex border-bottom"><h2 id="name">Code</h2></div>
        <div class="d-flex"><h3 id="about">General</h3></div>
        <div><p id="desc" class="description">General</p></div>
      </div>`
    });
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#about'), '一般');
    assert.equal(page.text('#desc'), 'General');
  });
});

describe('Organization Settings > カスタムプロパティ（Set values）', () => {
  it('リポジトリの行（名前・説明文・値）は翻訳せず、見出しは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/custom-properties?tab=set-values',
      dict: DICT,
      body: `<h1 id="title">General</h1>
      <div data-testid="targets-properties-list"><ul role="list">
        <li aria-label="Code. More information available">
          <h4><a id="name" href="/acme/Code"><span>Code</span></a></h4>
          <div id="desc">General</div>
          <span id="value">Code</span>
        </li>
      </ul></div>`
    });
    assert.equal(page.text('#title'), '一般');
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#desc'), 'General');
    assert.equal(page.text('#value'), 'Code');
  });

  it('Propertiesタブのプロパティ定義（名前・説明）は翻訳せず、新規作成ボタンは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/custom-properties?tab=properties',
      dict: DICT,
      body: `<a id="new" href="/organizations/acme/settings/custom-property"><span>Code</span></a>
      <div data-testid="repos-definitions-list"><h2 id="heading">General</h2><ul role="list">
        <li aria-label="Code. Code."><h4><a id="name" href="/organizations/acme/settings/custom-property/Code"><span>Code</span></a></h4><div id="desc">General</div></li>
      </ul></div>`
    });
    assert.equal(page.text('#new'), 'コード');
    assert.equal(page.text('#heading'), '一般');
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#desc'), 'General');
  });

  it('値を設定するフォームのプロパティ行（名前・説明）は翻訳せず、ボタンは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/custom-properties?tab=set-values',
      dict: DICT,
      body: `<form data-testid="properties-editing-form"><div role="list">
        <div role="listitem" data-testid="property-row"><div data-component="FormControl">
          <label id="name" data-testid="property-name" for="v">Code</label><span id="desc">General</span><input id="v">
        </div></div>
      </div><button id="save">General</button></form>`
    });
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#desc'), 'General');
    assert.equal(page.text('#save'), '一般');
  });

  for (const path of ['/organizations/acme/settings/custom-property', '/organizations/acme/settings/custom-property/Star']) {
    it(`作成・編集フォーム（${path}）の選択肢と既定値は翻訳せず、ラベルと説明は翻訳する`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: `<div data-testid="property-definition-form">
          <label id="label">General</label>
          <span id="caption" data-component="FormControl.Caption">General</span>
          <ul><li aria-label="Code"><div id="opt">Code</div></li></ul>
          <span id="property-default-value-label">General</span>
          <button id="default" aria-labelledby="property-default-value-label"><span>Code</span></button>
        </div>
        <div data-component="Portal"><div role="dialog"><div data-testid="filtered-action-list">
          <ul role="listbox"><li role="option" id="candidate">Code</li></ul>
        </div></div></div>`
      });
      assert.equal(page.text('#label'), '一般');
      assert.equal(page.text('#caption'), '一般');
      assert.equal(page.text('#opt'), 'Code');
      assert.equal(page.text('#default'), 'Code');
      assert.equal(page.text('#candidate'), 'Code');
    });
  }

  it('値設定画面でPortalに描画される選択肢の候補は翻訳せず、フォームのボタンは翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/custom-properties?tab=set-values',
      dict: DICT,
      body: `<form data-testid="properties-editing-form"><div role="list">
        <div role="listitem" data-testid="property-row"><button id="value" aria-haspopup="true">Code</button></div>
      </div><button id="save">General</button></form>
      <div data-component="Portal"><div role="dialog"><div data-testid="filtered-action-list">
        <ul role="listbox"><li role="option" id="candidate">Code</li></ul>
      </div></div></div>`
    });
    assert.equal(page.text('#value'), 'Code');
    assert.equal(page.text('#candidate'), 'Code');
    assert.equal(page.text('#save'), '一般');
  });

  it('プロパティ詳細画面の見出しとパンくず末尾（プロパティ名）は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/custom-property/Code',
      dict: DICT,
      body: `<nav aria-label="Breadcrumbs"><ol>
        <li><a id="bc1" data-component="Breadcrumbs.Item" href="/organizations/acme/settings/custom-properties">General</a></li>
        <li><a id="bc2" data-component="Breadcrumbs.Item" aria-current="page">Code</a></li>
      </ol></nav>
      <h1 id="title" data-component="PH_Title">Code</h1><button id="edit">General</button>`
    });
    assert.equal(page.text('#bc1'), '一般');
    assert.equal(page.text('#bc2'), 'Code');
    assert.equal(page.text('#title'), 'Code');
    assert.equal(page.text('#edit'), '一般');
  });
});

describe('新しいPR画面のマージボックス', () => {
  it('カード内の<p>は翻訳し、カード外の<p>は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2',
      dict: DICT,
      body: `<section aria-label="Merge status">
        <section aria-label="Approvals" data-testid="mini-status"><div><p id="card">General</p></div></section>
        <p id="outside">General</p>
      </section>`
    });
    assert.equal(page.text('#card'), '一般');
    assert.equal(page.text('#outside'), 'General');
  });

  it('マージの状態パネルでは、セクションの説明・コマンドラインの案内・下部の問いかけを翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2?panel=mergeStatus',
      dict: DICT,
      body: `<div class="mergePartialContainer__VUMolp">
        <div data-testid="mergebox-border-container">
          <section aria-label="Conflicts"><div><p id="desc">General</p></div></section>
          <div><div class="d-flex flex-column"><span id="cli" class="f6">General</span></div></div>
          <div><span id="confirm">General</span></div>
        </div>
        <div data-component="Stack"><span id="draft">General</span></div>
      </div>
      <section aria-label="Timeline"><p id="outside">General</p></section>`
    });
    assert.equal(page.text('#desc'), '一般');
    assert.equal(page.text('#cli'), '一般');
    assert.equal(page.text('#draft'), '一般');
    // 確認文などほかの<span>と、パネル外の<p>は対象外
    assert.equal(page.text('#confirm'), 'General');
    assert.equal(page.text('#outside'), 'General');
  });

  it('マージの状態パネルと同じ構造でも、PR詳細以外の画面では翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues/2',
      dict: DICT,
      body: `<div class="mergePartialContainer__VUMolp">
        <div data-testid="mergebox-border-container">
          <section aria-label="Conflicts"><div><p id="desc">General</p></div></section>
        </div>
      </div>`
    });
    assert.equal(page.text('#desc'), 'General');
  });
});

describe('画面固有の除外', () => {
  it('マイルストーン詳細のh1（マイルストーン名）は翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/milestone/3', dict: DICT, body: '<h1 id="h">Code</h1>' });
    assert.equal(page.text('#h'), 'Code');
    page.close();

    page = await loadPage({ url: 'https://github.com/octo/repo/milestones', dict: DICT, body: '<h1 id="h">Code</h1>' });
    assert.equal(page.text('#h'), 'コード');
  });

  it('ダッシュボードのサイドバーで2番目以降のnav（保存済みビュー）は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/pulls',
      dict: DICT,
      body: `<aside>
        <nav><a id="fixed" href="/pulls/inbox">Inbox</a></nav>
        <nav><a id="saved" href="/pulls?view=1">Inbox</a></nav>
      </aside>`
    });
    assert.equal(page.text('#fixed'), '受信トレイ');
    assert.equal(page.text('#saved'), 'Inbox');
  });

  it('Actionsのジョブログでは固定Stepだけ翻訳し、ユーザー定義Stepは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/actions/runs/1/job/2',
      dict: DICT,
      body: `<nav>
        <span class="CheckStep-titleName" id="fixed">Set up job</span>
        <span class="CheckStep-titleName" id="user">Build</span>
      </nav>`
    });
    assert.equal(page.text('#fixed'), 'ジョブのセットアップ');
    assert.equal(page.text('#user'), 'Build');
  });

  it('Discussionの標準カテゴリは翻訳し、カスタムカテゴリは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/discussions',
      dict: DICT,
      body: `<nav>
        <a id="standard" href="/octo/repo/discussions/categories/general">General</a>
        <a id="custom" href="/octo/repo/discussions/categories/team-general">General</a>
      </nav>`
    });
    assert.equal(page.text('#standard'), '一般');
    assert.equal(page.text('#custom'), 'General');
  });

  it('Discussion詳細のカテゴリ変更メニューは標準カテゴリだけ翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/discussions/7',
      dict: { ...DICT, Star: 'スター' },
      body: `<details id="change-discussion-category" open>
        <summary>Category</summary>
        <div>
          <button id="standard" role="menuitemcheckbox" type="submit"><g-emoji>💬</g-emoji> <span>General</span></button>
          <button id="custom" role="menuitemcheckbox" type="submit"><g-emoji>⭐</g-emoji> <span>Star</span></button>
        </div>
      </details>`
    });
    assert.equal(page.text('#standard span'), '一般');
    assert.equal(page.text('#custom span'), 'Star');
  });

  it('カテゴリ別Discussion一覧の見出しはカスタムカテゴリなら翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/discussions/categories/star',
      dict: { ...DICT, Star: 'スター' },
      body: '<main><h2 class="Subhead-heading" id="discussions-list">Star</h2></main>'
    });
    assert.equal(page.text('#discussions-list'), 'Star');
  });

  it('カテゴリ別Discussion一覧の見出しは標準カテゴリなら翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/discussions/categories/general',
      dict: DICT,
      body: '<main><h2 class="Subhead-heading" id="discussions-list">General</h2></main>'
    });
    assert.equal(page.text('#discussions-list'), '一般');
  });

  it('Actions一覧の絞り込みパネルの候補（ワークフロー名・ブランチ名）は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/actions',
      dict: { ...DICT, Star: 'スター' },
      body: `<div role="dialog" data-component="AnchoredOverlay">
        <h2 id="heading">Code</h2>
        <div data-testid="filtered-action-list">
          <ul role="listbox"><li role="option"><span id="workflow">Star</span></li></ul>
        </div>
      </div>`
    });
    assert.equal(page.text('#workflow'), 'Star');
    assert.equal(page.text('#heading'), 'コード');
  });

  it('Pages設定の公開元ブランチ選択の候補と選択中ブランチ名は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings/pages',
      dict: { ...DICT, Star: 'スター' },
      body: `<main>
        <button id="pages_select_branch-button" type="button"><span id="selected">Star</span></button>
        <div role="dialog">
          <h2 id="heading">Code</h2>
          <ul id="pages_select_branch-list" role="listbox">
            <li role="none"><button role="option"><span id="option">Star</span></button></li>
          </ul>
        </div>
      </main>`
    });
    assert.equal(page.text('#selected'), 'Star');
    assert.equal(page.text('#option'), 'Star');
    assert.equal(page.text('#heading'), 'コード');
  });

  it('PRホバーカードのベース／ヘッドブランチ名は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo',
      dict: { ...DICT, Star: 'スター' },
      body: `<div role="region" aria-label="Pull Request Hovercard"><div>
        <tool-tip id="t-base" for="base-ref-1">Code</tool-tip><span id="base-ref-1" class="commit-ref">Code</span>
        <span>←</span>
        <tool-tip id="t-head" for="head-ref-1">Star</tool-tip><span id="head-ref-1" class="commit-ref">Star</span>
        <span id="ok">Code</span>
      </div></div>`
    });
    assert.equal(page.text('#base-ref-1'), 'Code');
    assert.equal(page.text('#head-ref-1'), 'Star');
    assert.equal(page.text('#t-base'), 'Code');
    assert.equal(page.text('#t-head'), 'Star');
    assert.equal(page.text('#ok'), 'コード');
  });

  it('リリース作成画面のTargetボタンは固定ラベルだけ訳し、ブランチ名は保持する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/releases/new',
      dict: DICT,
      body: '<div class="js-release-target-wrapper"><button id="t" aria-label="Target: Code">Target: Code</button></div>'
    });
    assert.equal(page.text('#t'), 'ターゲット: Code');
    assert.equal(page.document.querySelector('#t').getAttribute('aria-label'), 'ターゲット: Code');
  });
});

describe('右上のメニュー', () => {
  // 辞書のキーと同じ名前のアカウント（Code・Star・General）で確かめる
  const MENU_DICT = {
    ...DICT,
    'Account switcher': 'アカウント切り替え',
    'Switch account': 'アカウントを切り替え',
    'Add account': 'アカウントを追加',
    'Sign out...': 'サインアウト...'
  };

  it('ユーザーメニューの見出しは、ツールチップを訳し、アカウント名と表示名は訳さない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: MENU_DICT,
      body: `<div role="dialog" aria-labelledby="global-nav-user-menu-header">
        <div id="heading" role="heading" aria-level="1" aria-label="Code"><div>
          <div class="text-bold"><div id="login" title="Code">Code</div></div>
          <div class="fgColor-muted"><div id="name" title="Star">Star</div></div></div>
          <button aria-labelledby="tip"></button><span id="tip">Account switcher</span></div>
        <ul><li><a href="/settings/profile"><span id="item">Code</span></a></li></ul></div>`
    });
    assert.equal(page.text('#login'), 'Code');
    assert.equal(page.text('#name'), 'Star');
    assert.equal(page.document.querySelector('#heading').getAttribute('aria-label'), 'Code');
    assert.equal(page.text('#tip'), 'アカウント切り替え');
    assert.equal(page.text('#item'), 'コード');
  });

  it('アカウント切り替えメニューは、固定の文言を訳し、候補のアカウント名と表示名は訳さない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: MENU_DICT, body: '<div id="portal"></div>' });
    // メニューは、ボタンを押したあとに追加される
    page.document.getElementById('portal').innerHTML = `<ul role="menu"><li role="none">
      <div role="presentation"><span id="group">Switch account</span></div>
      <ul role="group" aria-label="Switch account">
        <li role="menuitem" data-telemetry-action="global.user_menu.switch_account">
          <span id="login">Code</span><div id="name" title="Star">Star</div></li></ul></li>
      <li role="menuitem"><span id="add">Add account</span></li>
      <li role="menuitem"><span id="out">Sign out...</span></li></ul>`;
    await page.settle();
    assert.equal(page.text('#login'), 'Code');
    assert.equal(page.text('#name'), 'Star');
    assert.equal(page.text('#group'), 'アカウントを切り替え');
    assert.equal(page.text('#add'), 'アカウントを追加');
    assert.equal(page.text('#out'), 'サインアウト...');
  });
});

describe('Organization Settings > ディスカッション', () => {
  it('説明文と注意事項は翻訳し、ソースリポジトリの候補行と選択後の表示欄は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/discussions',
      dict: DICT,
      body: `<p id="p">General</p><div class="js-org-level-discussion-form"><ul><li id="li">General</li></ul></div>
        <details class="select-menu"><summary class="select-menu-button btn" role="button">
        <span id="js-selected-repository-name">Code</span></summary>
        <details-menu role="menu"><div id="title">General</div>
        <div class="select-menu-list" id="org-level-repository-menu-list"></div></details-menu></details>`
    });
    // 候補行は検索結果として後から読み込まれる
    page.document.getElementById('org-level-repository-menu-list').innerHTML =
      `<label class="select-menu-item" role="menuitemradio"><div><input type="radio" name="repo_id" value="1"><div>
        <span id="name" class="js-repository-name">Code</span><span id="desc">General</span></div></div></label>`;
    await page.settle();
    assert.equal(page.text('#p'), '一般');
    assert.equal(page.text('#li'), '一般');
    assert.equal(page.text('#title'), '一般');
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#desc'), 'General');
    assert.equal(page.text('#js-selected-repository-name'), 'Code');
  });

  it('ソースリポジトリの選択ボタンは、未選択時の固定ラベルだけ翻訳する', async () => {
    const dict = { ...DICT, 'Choose a repository': 'リポジトリを選択' };
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/discussions',
      dict,
      body: `<details><summary role="button"><span id="js-selected-repository-name">Choose a repository</span></summary>
        <details-menu role="menu"></details-menu></details>`
    });
    assert.equal(page.text('#js-selected-repository-name'), 'リポジトリを選択');

    // 選択後はリポジトリ名に置き換わる。名前が辞書キーと一致しても翻訳しない
    page.document.getElementById('js-selected-repository-name').textContent = 'Code';
    await page.settle();
    assert.equal(page.text('#js-selected-repository-name'), 'Code');
  });
});
