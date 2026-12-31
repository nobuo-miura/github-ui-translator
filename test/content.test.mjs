// content.jsの翻訳挙動（完全一致・属性・スコープ・設定・動的DOM）のテスト
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, readRepoFile } from './helpers.mjs';
import { toModuleClasses } from './bundled-pages.mjs';

const DICT = {
  Code: 'コード',
  'Pull requests': 'プルリクエスト',
  Settings: '設定',
  Star: 'スター',
  Name: '名前',
  Description: '説明',
  'Save changes': '変更を保存',
  'Saving…': '保存中…',
  Search: '検索'
};

const REPO_URL = 'https://github.com/octo/repo';

let page;
afterEach(() => page?.close());

describe('Repository navigation label width', () => {
  const tab = '<a data-tab-item="discussions" href="/octo/repo/discussions">' +
    '<span data-component="text" data-content="Discussions">Discussions</span></a>';
  const dict = { Discussions: '讨论', Insights: '洞察' };

  it('keeps the bold sizing label in sync and restores it when the link leaves navigation', async () => {
    page = await loadPage({ url: REPO_URL, dict, body: `<nav>${tab}</nav><div class="markdown-body"></div>` });
    const label = page.document.querySelector('span');
    assert.equal(label.textContent, '讨论');
    assert.equal(label.dataset.content, '讨论');

    label.dataset.content = 'Discussions';
    await page.settle();
    assert.equal(label.dataset.content, '讨论');

    label.textContent = 'Insights';
    label.dataset.content = 'Insights';
    await page.settle();
    assert.equal(label.textContent, '洞察');
    assert.equal(label.dataset.content, '洞察');

    page.document.querySelector('.markdown-body').append(label.parentElement);
    await page.settle();
    assert.equal(label.textContent, 'Insights');
    assert.equal(label.dataset.content, 'Insights');
  });

  it('preserves an attribute updated by the page before the label is moved', async () => {
    page = await loadPage({ url: REPO_URL, dict, body: `<nav><div>${tab}</div></nav><main></main>` });
    const label = page.document.querySelector('span');
    label.dataset.content = 'Custom';
    page.document.querySelector('main').append(page.document.querySelector('nav > div'));
    await page.settle();
    assert.equal(label.textContent, 'Discussions');
    assert.equal(label.dataset.content, 'Custom');
  });

  it('leaves unrelated attributes, mismatched labels and user content alone', async () => {
    page = await loadPage({
      url: REPO_URL, dict,
      body: `<nav>${tab.replace('data-content="Discussions"', 'data-content="Insights"')}` +
        '<span data-component="text" data-content="Discussions">Discussions</span></nav>' +
        `<div class="markdown-body"><nav>${tab}</nav></div>`
    });
    const labels = [...page.document.querySelectorAll('span')];
    assert.deepEqual(labels.map((label) => label.dataset.content), ['Insights', 'Discussions', 'Discussions']);
    assert.deepEqual(labels.map((label) => label.textContent), ['讨论', '讨论', 'Discussions']);
  });
});

describe('タブと切り替えボタンの幅', () => {
  const dict = { 'Code of conduct': '行動規範', Overview: '概要', Preview: '预览', Write: '书写', Code: 'コード' };
  const link = (text, attributes = '') => `<a href="#" ${attributes}><svg></svg><span data-component="text" data-content="${text}">${text}</span></a>`;
  const segment = (text) => `<li><button><span class="prc-SegmentedControl-Content-x"><div class="prc-SegmentedControl-Text-x segmentedControl-text" data-text="${text}">${text}</div></span></button></li>`;

  it('README欄・PR画面のタブと、切り替えボタンの幅を測る文字を、訳にそろえる', async () => {
    page = await loadPage({
      url: REPO_URL, dict,
      body: `<nav aria-label="Repository files"><ul><li>${link('Code of conduct')}</li><li>${link('Overview', 'class="prc-components-UnderlineItem-x"')}</li></ul></nav>
        <div role="tablist"><button role="tab"><span data-component="text" data-content="Write">Write</span></button></div><ul>${segment('Preview')}</ul>`
    });
    const labels = [...page.document.querySelectorAll('[data-content], [data-text]')];
    const sizing = () => labels.map((el) => el.dataset.content ?? el.dataset.text);
    assert.deepEqual(labels.map((el) => el.textContent), ['行動規範', '概要', '书写', '预览']);
    assert.deepEqual(sizing(), ['行動規範', '概要', '书写', '预览']);
    // GitHubが文字と属性を書き換えたら、新しい訳にそろえる
    labels[3].firstChild.nodeValue = 'Code';
    labels[3].dataset.text = 'Code';
    labels[0].dataset.content = 'Code of conduct';
    await page.settle();
    assert.deepEqual(sizing(), ['行動規範', '概要', '书写', 'コード']);
  });

  it('ブランチやタグを選んだ画面でも、README欄のタブを訳し、ファイル名は訳さない', async () => {
    // hrefが「#」だけのリンクは、絶対URLに直すと、表示中のフォルダーへのリンクと同じ形になる
    for (const path of ['/tree/v0.5.3', '/tree/feature/Code', '/tree/main/docs']) {
      page = await loadPage({
        url: `${REPO_URL}${path}?tab=coc-ov-file`, dict,
        body: `<table><tbody><tr><td><a id="file" href="/octo/repo${path}/Code">Code</a></td></tr></tbody></table>
          <nav aria-label="Repository files"><ul><li>${link('Code of conduct')}</li></ul></nav>
          <nav><a id="here" href="${path.slice(1)}#"><span>Code</span></a><a id="crumb" href="#"><span>Code</span></a></nav>
          <div class="markdown-body"><nav>${link('Overview')}</nav></div>`
      });
      const [tab, user] = page.document.querySelectorAll('[data-content]');
      assert.deepEqual([tab.textContent, tab.dataset.content], ['行動規範', '行動規範'], path);
      assert.equal(user.textContent, 'Overview');
      assert.deepEqual(['#file', '#crumb'].map((id) => page.text(id)), ['Code', 'Code']);
      page.close();
    }
  });

  it('文字と違う値、訳していない文字、ユーザーの内容の属性は変えない', async () => {
    page = await loadPage({
      url: REPO_URL, dict,
      body: `<nav><a href="#"><span data-component="text" data-content="Write">Preview</span></a>${link('MIT license')}</nav>
        <button><span data-content="Preview">Preview</span></button><button><span data-text="Preview">Preview</span></button>
        <div class="markdown-body"><nav>${link('Overview')}</nav><ul>${segment('Preview')}</ul></div>`
    });
    const labels = [...page.document.querySelectorAll('[data-content], [data-text]')];
    assert.deepEqual(labels.map((el) => el.dataset.content ?? el.dataset.text), ['Write', 'MIT license', 'Preview', 'Preview', 'Overview', 'Preview']);
  });
});

describe('READMEとファイル表示のアウトライン', () => {
  const dict = { Outline: 'アウトライン', 'Close outline': 'アウトラインを閉じる', 'Filter headings': '見出しを絞り込む', Features: '機能', License: 'ライセンス', Usage: '使用状況' };
  const row = (text, level, name) => `<li><a href="#${text.toLowerCase()}"><span><span><div class="${name}${level}">${text}</div></span></span></a></li>`;
  // GitHubのCSS Modulesのクラス名には、部品名が入る形式と入らない形式がある
  const panel = (box, list, toc, heading = '') => `<section class="${box}">${heading}<div><span><input placeholder="Filter headings" aria-label="Filter headings"></span></div>
    <nav class="${list}"><ul>${row('Features', 2, toc)}${row('Usage', 3, toc)}${row('License', 2, toc)}</ul></nav></section>`;
  const named = ['TableOfContentsPanel-module_x_Box', 'TableOfContentsPanel-module_x_NavList', 'TableOfContentsPanel-module_x_TocLevel'];
  const hashed = ['Box__x', 'NavList__x', 'TocLevel__'];

  for (const [name, classes] of Object.entries({ 部品名の入るクラス名: named, 部品名の入らないクラス名: hashed })) {
    it(`見出しは辞書の語と同じでも訳さず、絞り込みの欄とボタンは訳す（${name}）`, async () => {
      page = await loadPage({ url: REPO_URL, dict, body: '<button id="b" aria-label="Outline"></button><div id="portal"></div>' });
      // メニューは、ボタンを押したあとに追加される
      page.document.querySelector('#portal').innerHTML = panel(...classes);
      await page.settle();
      assert.deepEqual([...page.document.querySelectorAll('nav a')].map((el) => el.textContent), ['Features', 'Usage', 'License']);
      const input = page.document.querySelector('input');
      assert.equal(input.placeholder, '見出しを絞り込む');
      assert.equal(input.getAttribute('aria-label'), '見出しを絞り込む');
      assert.equal(page.document.querySelector('#b').getAttribute('aria-label'), 'アウトライン');
    });
  }

  it('ファイル表示の横に開くアウトラインも、題名とツールチップだけを訳す', async () => {
    page = await loadPage({
      url: `${REPO_URL}/blob/main/README.md`, dict,
      body: `<div><button class="TableOfContents-module_x"></button><span id="open" class="prc-TooltipV2-Tooltip-x">Outline</span></div>
        ${panel(...named, '<div><h3 id="outline-id">Outline</h3><button></button><span id="close" class="prc-TooltipV2-Tooltip-x">Close outline</span></div>')}`
    });
    assert.deepEqual(['#open', '#outline-id', '#close'].map((id) => page.text(id)), ['アウトライン', 'アウトライン', 'アウトラインを閉じる']);
    assert.deepEqual([...page.document.querySelectorAll('nav a')].map((el) => el.textContent), ['Features', 'Usage', 'License']);
  });
});

describe('基本の翻訳', () => {
  it('許可リスト要素内の完全一致したテキストを翻訳する', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<nav><a id="a" href="/octo/repo">Code</a></nav>' });
    assert.equal(page.text('#a'), 'コード');
  });

  it('許可リスト外の要素は翻訳しない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<p id="p">Code</p><div id="d">Code</div>' });
    assert.equal(page.text('#p'), 'Code');
    assert.equal(page.text('#d'), 'Code');
  });

  it('部分一致では翻訳しない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<button id="b">Code review</button>' });
    assert.equal(page.text('#b'), 'Code review');
  });

  it('改行やインデントを含むテキストも正規化して辞書を引く', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<button id="b">\n    Pull\n    requests\n  </button>' });
    assert.equal(page.text('#b').trim(), 'プルリクエスト');
  });

  it('aria-label・placeholder・ボタンのvalueも改行や連続空白を正規化して辞書を引く', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues',
      dict: DICT,
      body: `<button id="b" aria-label="Pull
        requests"></button>
        <input id="i" placeholder="  Save   changes ">
        <input id="s" type="submit" value="Save
          changes">`
    });
    assert.equal(page.document.querySelector('#b').getAttribute('aria-label'), 'プルリクエスト');
    assert.equal(page.document.querySelector('#i').getAttribute('placeholder'), '  変更を保存 ');
    assert.equal(page.document.querySelector('#s').value, '変更を保存');
  });

  it('aria-labelを翻訳する', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<button id="b" aria-label="Settings"></button>' });
    assert.equal(page.document.querySelector('#b').getAttribute('aria-label'), '設定');
  });

  it('訳文中の"$&"を置換パターンとして解釈しない', async () => {
    page = await loadPage({ url: REPO_URL, dict: { Star: '$& テスト' }, body: '<button id="b">Star</button>' });
    assert.equal(page.text('#b'), '$& テスト');
  });

  it('Object.prototypeのプロパティ名と一致するテキストを壊さない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<button id="a">toString</button><button id="b">constructor</button><button id="c">__proto__</button>'
    });
    assert.equal(page.text('#a'), 'toString');
    assert.equal(page.text('#b'), 'constructor');
    assert.equal(page.text('#c'), '__proto__');
    assert.deepEqual(page.consoleErrors, []);
  });

  it('送信ボタンのvalueとdata-disable-withを翻訳する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<input type="submit" id="s" value="Save changes" data-disable-with="Saving…">'
    });
    const input = page.document.querySelector('#s');
    assert.equal(input.value, '変更を保存');
    assert.equal(input.getAttribute('data-disable-with'), '保存中…');
  });

  // nameを持つ送信ボタンのvalueは送信値になる。submitイベントの外（クリック処理など）で
  // 作られる送信データでも原文が入るよう、valueもdata-disable-withも訳さない
  it('nameを持つ送信ボタンはvalueを翻訳せず、どの経路の送信データにも原文が入る', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<form id="f"><input type="text" name="commit" value="Save changes">' +
        '<input type="submit" id="named" name="commit" value="Save changes" data-disable-with="Saving…" aria-label="Search">' +
        '<input type="submit" id="unnamed" value="Save changes">' +
        '<input type="button" id="button" name="b" value="Save changes"></form>'
    });
    const { window, document } = page;
    const named = document.querySelector('#named');
    assert.equal(named.value, 'Save changes');
    assert.equal(named.getAttribute('data-disable-with'), 'Saving…');
    // aria-labelは送信されないので翻訳する
    assert.equal(named.getAttribute('aria-label'), '検索');
    // nameのない送信ボタンと、送信されないtype="button"は翻訳する
    assert.equal(document.querySelector('#unnamed').value, '変更を保存');
    assert.equal(document.querySelector('#button').value, '変更を保存');
    const form = document.querySelector('#f');
    assert.deepEqual([...new window.FormData(form, named).entries()], [['commit', 'Save changes'], ['commit', 'Save changes']]);
  });

  it('テキスト入力欄のvalue（ユーザー入力）は翻訳せず、aria-labelだけ翻訳する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<input type="text" id="t" value="Save changes" aria-label="Search">'
    });
    const input = page.document.querySelector('#t');
    assert.equal(input.value, 'Save changes');
    assert.equal(input.getAttribute('aria-label'), '検索');
  });

  it('textareaの内容（ユーザー入力）は翻訳せず、placeholderだけ翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/profile',
      dict: DICT,
      body: '<textarea id="ta" placeholder="Description">Name</textarea>'
    });
    const textarea = page.document.querySelector('#ta');
    assert.equal(textarea.value, 'Name');
    assert.equal(textarea.getAttribute('placeholder'), '説明');
  });

  it('selectのoptionは翻訳しない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<select id="sel" aria-label="Name"><option id="o">Code</option></select>'
    });
    assert.equal(page.text('#o'), 'Code');
    assert.equal(page.document.querySelector('#sel').getAttribute('aria-label'), '名前');
  });

  it('テキストノードが100を超えるlistboxは走査しない', async () => {
    const small = '<span>Code</span>'.repeat(5);
    const large = '<span>Code</span>'.repeat(101);
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: `<div role="listbox" id="small">${small}</div><div role="listbox" id="large">${large}</div>`
    });
    const texts = (id) => [...page.document.querySelectorAll(`#${id} span`)].map((el) => el.textContent);
    assert.ok(texts('small').every((t) => t === 'コード'));
    assert.ok(texts('large').every((t) => t === 'Code'));
  });

  it('実際の日本語辞書（コメント付きJSON）を読み込んで翻訳できる', async () => {
    const raw = readRepoFile('dictionaries/ja.json');
    page = await loadPage({
      url: REPO_URL,
      // 言語一覧は使わないので、言語を保存済みにして辞書の読み込みだけを確かめる
      settings: { language: 'ja' },
      fetchImpl: async () => ({ ok: true, text: async () => raw }),
      body: '<nav><a id="a" href="/octo/repo/pulls">Pull requests</a></nav>'
    });
    assert.equal(page.text('#a'), 'プルリクエスト');
  });
});

describe('ページごとの翻訳スコープ', () => {
  it('通常ページではlabelや見出しを翻訳しない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<label id="l">Name</label><h2 id="h">Code</h2>' });
    assert.equal(page.text('#l'), 'Name');
    assert.equal(page.text('#h'), 'Code');
  });

  it('Settings配下ではlabelや見出しまで翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/emails',
      dict: DICT,
      body: '<label id="l">Name</label><h2 id="h">Code</h2>'
    });
    assert.equal(page.text('#l'), '名前');
    assert.equal(page.text('#h'), 'コード');
  });

  it('Organization Settingsでは確認済みの画面でのみpを翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/organizations/acme/settings/member_privileges', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), '名前');
    page.close();

    page = await loadPage({ url: 'https://github.com/organizations/acme/settings/packages', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), '名前');
    page.close();

    // 未確認の画面（例: People）はpを許可しない
    page = await loadPage({ url: 'https://github.com/organizations/acme/settings/people', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), 'Name');
  });

  it('高度なセキュリティの全体設定では、トグルの状態・Dependabotの項目名・ランナーの種類を翻訳する', async () => {
    const body = '<span class="ToggleSwitch-status"><div id="toggle" class="ToggleSwitch-statusOff">Name</div></span>' +
      '<div id="title" class="text-medium text-semibold">Name</div>' +
      '<dependabot-runner-settings><span id="runner" class="text-small">Name</span></dependabot-runner-settings>';
    page = await loadPage({ url: 'https://github.com/organizations/acme/settings/security_analysis', dict: DICT, body });
    assert.equal(page.text('#toggle'), '名前');
    assert.equal(page.text('#title'), '名前');
    assert.equal(page.text('#runner'), '名前');
    page.close();

    // ほかの画面では対象外
    page = await loadPage({ url: 'https://github.com/organizations/acme/settings/people', dict: DICT, body });
    assert.equal(page.text('#toggle'), 'Name');
    assert.equal(page.text('#title'), 'Name');
    assert.equal(page.text('#runner'), 'Name');
  });

  it('個別に確認済みのページでのみpを翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/settings/profile', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), '名前');
    page.close();

    page = await loadPage({ url: 'https://github.com/settings/emails', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), 'Name');
  });

  it('個人のScheduled reminders作成画面では入力エラーとフォームの説明文を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/reminders/acme',
      dict: DICT,
      body: '<div id="e" class="error">Name</div><dd id="dd" class="error">Name</dd>' +
        '<span id="cap" class="FormControl-caption">Name</span><p id="note" class="note">Name</p>' +
        '<p id="pcap" class="FormControl-caption">Name</p><span id="plain">Name</span><p id="p">Name</p>'
    });
    assert.equal(page.text('#note'), '名前');
    assert.equal(page.text('#pcap'), '名前');
    assert.equal(page.text('#p'), 'Name');
    assert.equal(page.text('#e'), '名前');
    assert.equal(page.text('#dd'), '名前');
    assert.equal(page.text('#cap'), '名前');
    assert.equal(page.text('#plain'), 'Name');
    page.close();

    page = await loadPage({ url: 'https://github.com/settings/reminders', dict: DICT, body: '<div id="e" class="error">Name</div>' });
    assert.equal(page.text('#e'), 'Name');
  });

  it('Appearanceでは設定本体と送信値を明示した選択肢を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/appearance',
      dict: DICT,
      body: '<turbo-frame id="settings-frame"><p id="p">Name</p><div><span id="s">Name</span></div>' +
        '<form id="form"><select name="preference"><option id="explicit" value="fixed">Name</option>' +
        '<option id="implicit">Name</option></select></form></turbo-frame><span id="outside">Name</span>'
    });
    assert.equal(page.text('#p'), '名前');
    assert.equal(page.text('#s'), '名前');
    assert.equal(page.text('#explicit'), '名前');
    assert.equal(page.text('#implicit'), 'Name');
    const form = page.document.querySelector('#form');
    const select = form.elements.namedItem('preference');
    assert.equal(new page.window.FormData(form).get('preference'), 'fixed');
    select.selectedIndex = 1;
    assert.equal(new page.window.FormData(form).get('preference'), 'Name');
    assert.equal(page.text('#outside'), 'Name');
  });

  it('Password and authenticationでは説明文・バッジを翻訳し、登録済みセキュリティキーの一覧は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/security',
      dict: DICT,
      body: '<p id="p">Name</p><div id="n" class="note">Name</div><span id="l" class="Label">Name</span>' +
        '<dialog><div id="t" class="Overlay-titleWrap">Name</div></dialog>' +
        '<span id="w" class="webauthn-sorry">Name</span>' +
        '<div class="js-u2f-registrations"><p id="key">Name</p><span id="keylabel" class="Label">Name</span><strong id="keyname">Name</strong></div>'
    });
    for (const id of ['p', 'n', 'l', 't', 'w']) assert.equal(page.text(`#${id}`), '名前');
    assert.equal(page.text('#key'), 'Name');
    assert.equal(page.text('#keylabel'), 'Name');
    assert.equal(page.text('#keyname'), 'Name');
  });

  for (const path of ['/octo/repo/releases/new', '/octo/repo/releases/edit/v1.0.0']) {
    it(`リリースの作成・編集画面（${path}）では説明文・チェックボックスの説明・エラーを翻訳し、アセット名は翻訳しない`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: '<p id="p">Name</p><div class="form-checkbox"><span id="note" class="note">Name</span></div>' +
          '<span id="title" class="SelectMenu-title">Name</span>' +
          '<div id="blank" class="SelectMenu-blankslate">Name</div><div id="err" class="comment-form-error">Name</div>' +
          '<ul><li class="js-release-file"><span id="asset" class="text-mono">Name</span></li></ul>'
      });
      for (const id of ['p', 'note', 'title', 'blank', 'err']) assert.equal(page.text(`#${id}`), '名前');
      assert.equal(page.text('#asset'), 'Name');
    });
  }

  // CSS Modulesのクラス名は、ログイン中かどうかなどで形式が変わる
  for (const [format, cls] of [
    ['部品の名前が入る形式', (module, name) => `${module}-module_a1b2c3_${name}`],
    ['新しい形式', (module, name) => `${name}__a1b2c3`]
  ]) {
    it(`リポジトリトップでは、ツールバーとサイドバーの固定文言だけを翻訳し、ユーザーの内容は翻訳しない（${format}）`, async () => {
      const section = (inner) => `<div class="${cls('SidebarSection', 'sidebarSection')}">${inner}</div>`;
      const heading = (id) => `<h2 class="${cls('SidebarSection', 'sectionHeading')}"><span id="${id}">Name</span></h2>`;
      page = await loadPage({
        url: 'https://github.com/octo/repo',
        dict: DICT,
        body: `<header><a class="prc-TopicTag-TopicTag-LS-jX" href="/topics/name" id="topic-narrow">Name</a></header><main>
          <div class="${cls('OverviewContent', 'Box_4')}"><a class="prc-Button-ButtonBase-9n-Xk" href="/octo/repo/branches" id="branches"><strong>3 </strong>Name</a></div>
          <h2 class="sr-only ${cls('ScreenReaderHeading', 'userSelectNone')}" id="sr">Name</h2>
          <table aria-labelledby="folders-and-files"><thead><tr><th><span id="th">Name</span></th></tr></thead>
            <tbody><tr><td><a href="/octo/repo/blob/main/Name" id="file">Name</a></td><td><a href="/octo/repo/commit/abc" id="commit">Name</a></td></tr></tbody></table>
          ${section(`${heading('about')}<p id="desc">Name</p><div><a class="prc-TopicTag-TopicTag-LS-jX" href="/topics/name" id="topic">Name</a></div>
            <div class="mt-2"><a href="https://example.com" id="homepage">Name</a></div>
            <div class="mt-2"><a href="#readme-ov-file" id="readme">Name</a></div>
            <div class="mt-2"><a href="/organizations/octo/settings/audit-log?q=repo" id="audit">Name</a></div>
            <div class="${cls('SidebarAbout', 'insightStats')}"><a href="/octo/repo/stargazers"><strong>0</strong><span id="stars">Name</span></a></div>`)}
          ${section(`${heading('releases')}<a class="${cls('SidebarReleases', 'releaseLink')}" href="/octo/repo/releases/tag/v1"><span id="release">Name</span>
            <span class="${cls('SidebarReleases', 'latestLabel')}" id="latest">Name</span></a>`)}
          ${section(`${heading('contributors')}<a class="${cls('SidebarContributors', 'nameLink')}" href="/name"><strong id="user">Name</strong></a>`)}
        <p id="plain">Name</p></main><div role="none" class="prc-Overlay-Overlay-jfs-T"><div role="${format === '新しい形式' ? '' : 'tabpanel'}" class="${cls('CodeDropdownButton', 'ActionList')}"><p id="clone">Name</p></div></div>`
      });
      for (const id of ['sr', 'th', 'about', 'readme', 'audit', 'stars', 'releases', 'contributors', 'latest', 'clone']) {
        assert.equal(page.text(`#${id}`), '名前', id);
      }
      assert.equal(page.text('#branches'), '3 名前');
      for (const id of ['topic-narrow', 'file', 'commit', 'desc', 'topic', 'homepage', 'release', 'user', 'plain']) {
        assert.equal(page.text(`#${id}`), 'Name', id);
      }
    });

    it(`ブランチ表示中でも、サイドバーの固定のページ内リンクは翻訳し、ファイル・ディレクトリ名は翻訳しない（${format}）`, async () => {
      page = await loadPage({
        url: 'https://github.com/octo/repo/tree/main',
        dict: DICT,
        body: `<div class="${cls('SidebarSection', 'sidebarSection')}">
            <div class="mt-2"><a href="#contributing-ov-file" id="guide"><span>Name</span></a></div>
            <div class="mt-2"><a href="/octo/repo/blob/main/Name" id="sidebar-file"><span>Name</span></a></div></div>
          <div aria-label="Files"><a href="/octo/repo/tree/main/Name" id="dir">Name</a>
            <a href="/octo/repo/blob/main/Name" id="file">Name</a><a href="#name" id="hash">Name</a></div>`
      });
      assert.equal(page.text('#guide'), '名前');
      for (const id of ['sidebar-file', 'dir', 'file', 'hash']) assert.equal(page.text(`#${id}`), 'Name', id);
    });
  }

  it('リポジトリの自動化画面では、見出しと説明、空のときの案内を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automations',
      dict: DICT,
      body: `<main><div class="prc-PageHeader-TitleArea-2n2J0"><h2 class="prc-PageHeader-Title-p0Mgh" id="title">Name</h2></div>
        <div class="prc-PageHeader-Description-w-ejP"><span id="desc">Name</span></div>
        <section><header class="AutomationsHeader__sP3-A8"><div class="headerRow__EjGKtF">
          <h3 class="SectionHeading__Ju_vPF CountHeading__5LlxWQ" id="section">Name</h3></div>
          <p class="subtitle__3A_SwM" id="subtitle">Name</p></header>
          <div class="prc-Blankslate-Blankslate-Eihy3"><h3 class="prc-Blankslate-Heading-tVZsq" id="empty">Name</h3></div>
          <div class="header__cF8jf8"><h3 class="headerTitle__84GFfT SectionHeading__Ju_vPF" id="suggestions">Name</h3></div>
          <div><span id="item">Name</span><p id="item-desc">Name</p></div></section></main>`
    });
    for (const id of ['title', 'desc', 'section', 'subtitle', 'empty', 'suggestions']) assert.equal(page.text(`#${id}`), '名前', id);
    for (const id of ['item', 'item-desc']) assert.equal(page.text(`#${id}`), 'Name', id);
  });

  it('自動化の作成画面では、フォームのラベル・説明・プレースホルダーと各欄の案内を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automations/new',
      dict: { ...DICT, 'See <a>the docs</a>.': '<a>ドキュメント</a>を参照。', 'Enter': '入力' },
      body: `<main><h2 class="prc-PageHeader-Title-p0Mgh" id="title">Name</h2>
        <div class="prc-PageHeader-Description-w-ejP" id="desc">Name</div>
        <form><label id="label">Name</label><input id="input" placeholder="Enter" value="Name">
          <span data-component="FormControl.Caption" id="caption">Name</span>
          <fieldset><legend><span id="legend">Name</span></legend></fieldset>
          <textarea id="prompt" placeholder="Enter">Name</textarea>
          <div class="sectionHeaderContent__-iTI-J"><span class="label__6H3ZU7"><span id="section">Name</span></span>
            <span class="caption__ISynxa" id="section-caption">See <a href="https://gh.io/x">the docs</a>.</span></div>
          <div class="emptyStateContainer__eIRcKx"><div class="emptyState__wTnxNK" id="empty">Name</div>
            <div class="emptyStateFooter__EZuklc"><span id="footer">Name</span></div>
            <ul><li><span id="selected">Name</span></li></ul></div>
          <div role="group"><span class="label__6rRu79" id="group-label">Name</span>
            <p class="subtitle__DiWKln" id="group-desc">Name</p><p id="other">Name</p></div></form></main>`
    });
    for (const id of ['title', 'desc', 'label', 'caption', 'legend', 'section', 'empty', 'footer', 'group-label', 'group-desc']) {
      assert.equal(page.text(`#${id}`), '名前', id);
    }
    assert.equal(page.document.querySelector('#section-caption').innerHTML, '<a href="https://gh.io/x">ドキュメント</a>を参照。');
    assert.equal(page.document.querySelector('#input').placeholder, '入力');
    assert.equal(page.document.querySelector('#prompt').placeholder, '入力');
    assert.equal(page.document.querySelector('#input').value, 'Name');
    assert.equal(page.document.querySelector('#prompt').value, 'Name');
    for (const id of ['selected', 'other']) assert.equal(page.text(`#${id}`), 'Name', id);
  });

  it('自動化の詳細画面では、項目名・カードの見出しと説明・空のときの案内を翻訳し、指示とトリガーの設定値は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automations/00000000-0000-4000-8000-000000000001',
      dict: DICT,
      body: `<main><dl class="Rows__X047a4"><div><dt id="dt">Name</dt><dd><span class="Actor__kPnsLi" id="actor">Name</span></dd></div>
          <div><dt>Name</dt><dd><span class="ApprovalValue__XakXnn"><span id="approval">Name</span></span></dd></div></dl>
        <section class="Card__LRYjcs"><h3><span id="card">Name</span></h3><p class="EmptyCaption__DTD7tt" id="empty-caption">Name</p></section>
        <details class="Card__RJj_uf"><summary><svg class="octicon octicon-code"></svg><span class="SummaryCopy__JaW-d5"><span class="Title__a_Ju93" id="api-title">Name</span>
          <span class="Caption__BRCaQq" id="api-caption">Name</span></span></summary>
          <div><p class="Intro__BizT4o" id="intro">Name</p><pre class="CommandText__p8WMQE"><code>Name</code></pre>
          <a href="https://docs.github.com/en/rest" id="docs">Name</a></div></details>
        <details class="Card__RJj_uf"><summary><svg class="octicon octicon-issue-opened"></svg><span class="SummaryCopy__JaW-d5"><span class="Title__a_Ju93" id="trigger-title">Name</span>
          <span class="Caption__BRCaQq" id="trigger-caption">Name</span></span></summary></details>
        <section><header><h3 class="Label__mid9cC" id="section">Name</h3></header>
          <div class="markdown-body"><p id="prompt">Name</p></div>
          <p class="Footer__AbO7M0"><span class="prc-VisuallyHidden-VisuallyHidden-Q0qSB" id="model-label">Name</span><span id="model">Name</span></p>
          <p class="Message__7LTJ-K" id="message">Name</p></section>
        <div class="prc-Blankslate-Blankslate-Eihy3"><h2 class="prc-Blankslate-Heading-tVZsq" id="blank">Name</h2>
          <p class="prc-Blankslate-Description-nqiRV" id="blank-desc">Name</p></div></main>`
    });
    for (const id of ['dt', 'approval', 'card', 'empty-caption', 'api-title', 'api-caption', 'intro', 'docs', 'trigger-title',
      'section', 'message', 'blank', 'blank-desc']) {
      assert.equal(page.text(`#${id}`), '名前', id);
    }
    for (const id of ['actor', 'trigger-caption', 'prompt', 'model']) assert.equal(page.text(`#${id}`), 'Name', id);
  });

  it('自動化の詳細画面のAPI実行カードは、本体が見出しより後に描画されても説明を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automations/00000000-0000-4000-8000-000000000001',
      dict: DICT,
      body: `<main><details class="Card__RJj_uf" id="card"><summary><svg class="octicon octicon-code"></svg>
        <span class="SummaryCopy__JaW-d5"><span class="Title__a_Ju93">Name</span>
        <span class="Caption__BRCaQq" id="caption">Name</span></span></summary></details></main>`
    });
    const body = page.document.createElement('div');
    body.innerHTML = '<p class="Intro__BizT4o">Name</p><pre class="CommandText__p8WMQE"><code>Name</code></pre>';
    page.document.querySelector('#card').append(body);
    await page.settle();
    assert.equal(page.text('#caption'), '名前');
  });

  it('自動化の実行履歴では、見出し・説明・検索欄・空のときの案内を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/agents/automation-runs',
      dict: { ...DICT, Enter: '入力' },
      body: `<main><h2 class="prc-PageHeader-Title-p0Mgh" id="title">Name</h2>
        <div class="prc-PageHeader-Description-w-ejP" id="desc">Name</div>
        <div role="search"><label class="sr-only" id="label">Name</label><input id="search" placeholder="Enter"></div>
        <div class="prc-Blankslate-Blankslate-Eihy3"><h2 class="prc-Blankslate-Heading-tVZsq" id="blank">Name</h2>
          <p class="prc-Blankslate-Description-nqiRV" id="blank-desc">Name</p></div><span id="row">Name</span></main>`
    });
    for (const id of ['title', 'desc', 'label', 'blank', 'blank-desc']) assert.equal(page.text(`#${id}`), '名前', id);
    assert.equal(page.document.querySelector('#search').placeholder, '入力');
    assert.equal(page.text('#row'), 'Name');
  });

  it('Copilotのコードレビュー設定では、バナーの本文とトグルの状態表示を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings/copilot/code_review',
      dict: { ...DICT, On: 'オン', Off: 'オフ' },
      body: `<main><div data-component="Banner.Content" id="banner"><h3 class="sr-only" data-component="Banner.Title">Name</h3>Name</div>
        <div class="prc-ToggleSwitch-ToggleSwitch-rQz-0"><span class="prc-ToggleSwitch-StatusText-7fNOA">
          <span id="on">On</span><span id="off">Off</span></span></div></main>`
    });
    assert.equal(page.text('#banner'), '名前名前');
    assert.equal(page.text('#on'), 'オン');
    assert.equal(page.text('#off'), 'オフ');
  });

  it('自動化関係の画面は、URLの末尾にスラッシュがあっても翻訳する', async () => {
    const title = '<h2 class="prc-PageHeader-Title-p0Mgh" id="target">Name</h2>';
    const cases = [
      ['agents/automations/', title],
      ['agents/automations/new/', title],
      ['agents/automations/00000000-0000-4000-8000-000000000001/', '<dl class="Rows__X047a4"><dt id="target">Name</dt></dl>'],
      ['agents/automation-runs/', title]
    ];
    for (const [path, body] of cases) {
      page = await loadPage({ url: `https://github.com/octo/repo/${path}`, dict: DICT, body: `<main>${body}</main>` });
      assert.equal(page.text('#target'), '名前', path);
      page.close();
      page = null;
    }
  });

  it('PRの概要タブでは、マージ条件のカード・サイドバーの空の案内・アクティビティのリンク・Copilotの注意書きを翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/1',
      dict: DICT,
      body: `<main><ul role="list"><li data-testid="for-you-item-row"><div>
          <div data-testid="for-you-item-title" id="card-title">Name</div>
          <div data-testid="for-you-item-subtext" id="card-subtext">Name</div></div></li></ul>
        <div data-testid="sticky-sidebar"><section><span class="emptyState__116zNc" id="empty">Name</span></section>
          <ul class="flush__Zr4MmV"><li class="labelRow__KBD80b"><a href="/octo/repo/pull/1#issuecomment-1"><span id="activity">Name</span></a></li>
          <li class="labelRow__KBD80b"><a href="/octo/repo/pull/2#issuecomment-1"><span id="other-pr">Name</span></a></li>
          <li class="labelRow__KBD80b"><a href="/octo/repo/pull/1#overview"><span id="other-hash">Name</span></a></li>
          <li class="labelRow__KBD80b"><a href="/octo/repo/pull/1/#pullrequestreview-1"><span id="slash">Name</span></a></li>
          <li class="labelRow__KBD80b"><a href="https://example.com/octo/repo/pull/1#issuecomment-1"><span id="other-origin">Name</span></a></li></ul>
          <span class="effortMenu__5YM-Q0"><span class="sr-only" id="effort">Name</span></span></div>
        <div class="automatedComment__bodyContainer__b1nmhE"><div class="markdown-body"><p id="review-body">Name</p></div>
          <div class="d-flex flex-justify-between"><div class="text-small color-fg-muted" id="ai-notice">Name</div></div></div>
        <ul><li class="labelRow__KBD80b"><a href="/octo/repo/pull/1#issuecomment-1" id="outside">Name</a></li></ul></main>`
    });
    for (const id of ['card-title', 'card-subtext', 'empty', 'activity', 'slash', 'effort', 'ai-notice']) assert.equal(page.text(`#${id}`), '名前', id);
    // 別のPR・別のオリジンへのリンク、コメント以外へのハッシュ付きリンク、サイドバーの外の同じ構造のリンクは保護する
    for (const id of ['other-pr', 'other-hash', 'other-origin', 'outside', 'review-body']) assert.equal(page.text(`#${id}`), 'Name', id);
  });

  it('PRの概要タブ用の要素はほかのタブでは翻訳せず、Copilotの注意書きはFiles changedタブでも翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/1/files',
      dict: DICT,
      body: `<main><div data-testid="for-you-item-title" id="card-title">Name</div>
        <div data-testid="sticky-sidebar"><span class="emptyState__116zNc" id="empty">Name</span></div>
        <div class="automatedComment__bodyContainer__b1nmhE"><div class="d-flex flex-justify-between">
          <div class="text-small color-fg-muted" id="ai-notice">Name</div></div></div></main>`
    });
    assert.equal(page.text('#card-title'), 'Name');
    assert.equal(page.text('#empty'), 'Name');
    assert.equal(page.text('#ai-notice'), '名前');
  });

  it('別のタブでのアカウント切り替えを知らせるバナーを翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: { ...DICT, 'You switched accounts. <a>Reload</a> now.': 'アカウントを切り替えました。<a>再読み込み</a>してください。' },
      body: `<div class="js-stale-session-flash flash flash-warn"><span class="js-stale-session-flash-switched" id="flash">You switched accounts. <a href="">Reload</a> now.</span></div>`
    });
    assert.equal(page.text('#flash'), 'アカウントを切り替えました。再読み込みしてください。');
  });

  it('ディスカッション詳細では、ピン留めと移譲のダイアログの説明文と、コメント見出しのバッジを翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/discussions/5',
      dict: DICT,
      body: `<main><div class="markdown-body"><p id="body">Name</p></div>
        <dialog id="discussion-create-spotlight"><div class="Overlay-body"><form>
          <discussion-spotlight-preview><p class="note" id="pin-note">Name</p></discussion-spotlight-preview></form></div></dialog>
        <dialog id="discussion-transfer-conversation"><div class="Overlay-body"><form>
          <div class="border-bottom"><p class="text-small" id="transfer-note">Name</p></div></form></div></dialog>
        <dialog id="discussion-create-category-pin"><div class="Overlay-body"><p id="category-note">Name</p></div></dialog>
        <h3 class="timeline-comment-header-text"><div class="Truncate"><a href="/octo" data-hovercard-type="user" id="author">Name</a>
          <div class="d-sm-inline-flex"><span class="Label" id="badge">Name</span></div></div></h3></main>`
    });
    assert.equal(page.text('#pin-note'), '名前');
    assert.equal(page.text('#transfer-note'), '名前');
    assert.equal(page.text('#badge'), '名前');
    // カテゴリ名を含む説明、ディスカッションの本文、投稿者名は翻訳しない
    assert.equal(page.text('#category-note'), 'Name');
    assert.equal(page.text('#body'), 'Name');
    assert.equal(page.text('#author'), 'Name');
  });

  it('ルールセットの画面では、説明と状態バッジを翻訳し、見出しは作成画面だけ翻訳する', async () => {
    for (const [path, title] of [['new', '名前'], ['123', 'Name']]) {
      page = await loadPage({
        url: `https://github.com/octo/repo/settings/rules/${path}`,
        dict: DICT,
        body: `<main><div class="RulesetPageHeader__H562hS"><div class="d-flex h1-override-shared-component">
            <span id="title">Name</span><span class="RulesetLabel__pZNSDY" id="badge">Name</span></div></div>
          <div><div class="d-flex"><h2>General</h2></div><span class="fgColor-muted" id="description">Name</span></div>
          <div><div class="d-flex">x</div><span class="fgColor-muted" id="other">Name</span></div></main>`
      });
      assert.equal(page.text('#title'), title, path);
      assert.equal(page.text('#badge'), '名前', path);
      assert.equal(page.text('#description'), '名前', path);
      assert.equal(page.text('#other'), 'Name', path);
      page.close();
      page = null;
    }
  });

  it('リポジトリトップでは、Actionの利用を案内するバナーだけを翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: DICT,
      body: `<main><div class="UseActionBanner-module_f2dgEW_Box"><div><span class="UseActionBanner-module_f2dgEW_Text" id="title">Name</span></div>
          <a data-component="LinkButton" href="/marketplace/actions/name"><span data-component="text" id="button">Name</span></a></div>
        <div class="prc-Flash-Flash-q6HW0"><div class="Box__L2WTXZ"><span id="title2">Name</span><a data-component="LinkButton" href="/marketplace/actions/name"><span id="button2">Name</span></a></div></div>
        <div class="prc-Flash-Flash-q6HW0"><span id="other">Name</span></div><span id="outside">Name</span></main>`
    });
    for (const id of ['title', 'button', 'title2', 'button2']) assert.equal(page.text(`#${id}`), '名前', id);
    for (const id of ['other', 'outside']) assert.equal(page.text(`#${id}`), 'Name', id);
  });

  it('リリース編集画面のMarketplaceへの公開欄では、確認結果と項目名を翻訳し、action.ymlの値は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/releases/edit/v1.0.0',
      dict: DICT,
      body: `<div class="js-releases-marketplace-publish-preview"><div class="flash flash-success" id="flash">Name</div><ul>
          <li class="Box-row"><div class="color-fg-muted col-3" id="key">Name</div><div class="col-9"><span class="text-bold" id="name">Name</span></div></li>
          <li class="Box-row"><div class="color-fg-muted col-3">Name</div><div class="col-9" id="desc">Name</div></li></ul></div>
        <div class="float-left"><span class="text-bold d-inline" id="guide">Name</span></div>`
    });
    for (const id of ['flash', 'key', 'guide']) assert.equal(page.text(`#${id}`), '名前', id);
    assert.equal(page.text('#name'), 'Name');
    assert.equal(page.text('#desc'), 'Name');
  });

  it('リポジトリのSecurity概要では機能一覧の行を翻訳し、アドバイザリー一覧の行や配下のほかの画面では翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/security',
      dict: DICT,
      body: '<ul class="Box Box--responsive"><li class="Box-row d-flex"><div><span id="title" class="text-bold">Name</span></div>' +
        '<span id="desc">Name</span></li></ul>' +
        // 同じページのアドバイザリー一覧（div.Box内のul > li.Box-row）。重大度のラベル等は対象にしない
        '<div class="Box"><div><ul><li class="Box-row Box-row--focus-gray"><span id="severity" class="Label">Name</span></li></ul></div></div>'
    });
    assert.equal(page.text('#title'), '名前');
    assert.equal(page.text('#desc'), '名前');
    assert.equal(page.text('#severity'), 'Name');
    page.close();

    page = await loadPage({
      url: 'https://github.com/octo/repo/security/dependabot',
      dict: DICT,
      body: '<ul><li class="Box-row"><span id="desc">Name</span></li></ul>'
    });
    assert.equal(page.text('#desc'), 'Name');
  });

  it('リポジトリトップの最近pushしたブランチの案内では、ボタンを翻訳し、ブランチ名は翻訳しない', async () => {
    // GitHubの実際のDOMと同じ形。ブランチ名は辞書キーと一致させて確かめる
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: { ...DICT, 'Compare & pull request': '比較してプルリクエストを作成' },
      body: '<div class="prc-Flash-Flash-q6HW0 RecentlyTouchedBranches-module_a1b2c3_Flash">' +
        '<div class="RecentlyTouchedBranches-module_a1b2c3_Box"><a id="branch" class="text-bold" href="/octo/repo/tree/Name">Name</a>' +
        ' had recent pushes 36 seconds ago</div>' +
        '<a data-component="LinkButton" href="/octo/repo/compare/Name?expand=1"><span data-component="buttonContent">' +
        '<span id="compare" data-component="text">Compare &amp; pull request</span></span></a></div>' +
        // 部品の名前がクラス名に入らない形式
        '<div class="prc-Flash-Flash-q6HW0 Flash__a1b2c3"><div class="Box__a1b2c3"><a id="branch2" href="/octo/repo/tree/Name">Name</a></div>' +
        '<a data-component="LinkButton" href="/octo/repo/compare/Name?expand=1"><span id="compare2">Compare &amp; pull request</span></a></div>'
    });
    for (const id of ['compare', 'compare2']) assert.equal(page.text(`#${id}`), '比較してプルリクエストを作成');
    for (const id of ['branch', 'branch2']) assert.equal(page.text(`#${id}`), 'Name');
  });

  it('セキュリティアドバイザリーの作成フォームでは説明文とCVSSスコアの表示を翻訳し、指標の説明ダイアログの値は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/security/advisories/new',
      dict: DICT,
      body: '<div id="sub" class="Subhead-description">Name</div><p id="p">Name</p>' +
        '<severity-selection-next><severity-score><span id="label" class="Label">Name</span></severity-score>' +
        '<details><summary><span id="calc" class="text-bold">Name</span></summary></details>' +
        '<dialog class="Overlay"><div class="Overlay-body"><ul><li><strong id="def">Name</strong>: The vulnerable component …</li></ul></div></dialog>' +
        '</severity-selection-next>' +
        '<div class="discussion-sidebar-item"><div id="side" class="text-bold">Name</div></div><span id="plain">Name</span>' +
        '<div class="form-group-header"><div id="description-summary" class="markdown-body note"><p id="field">Name</p></div></div>' +
        '<div class="markdown-body"><p id="md">Name</p></div>'
    });
    for (const id of ['sub', 'p', 'label', 'calc', 'side', 'field']) assert.equal(page.text(`#${id}`), '名前');
    // 例外は固定の説明文の要素だけで、ほかの.markdown-bodyは引き続き翻訳しない
    assert.equal(page.text('#md'), 'Name');
    assert.equal(page.text('#def'), 'Name');
    assert.equal(page.text('#plain'), 'Name');
  });

  it('新しいディスカッションの作成画面では「Answers enabled」と「Helpful resources」を翻訳し、カテゴリ名と説明は翻訳しない', async () => {
    // GitHubの実際のDOMと同じ形。カテゴリ名・説明は管理者が付けるため、辞書キーと一致させて確かめる
    const card = '<div><div class="d-flex flex-items-center">' +
      '<div class="d-flex flex-column p-2">' +
      '<span class="Truncate text-bold f4"><span id="name" class="Truncate-text">Star</span></span>' +
      '<span id="desc" class="wb-break-word f5">Star</span>' +
      '<span id="answers" class="text-bold color-fg-success f5">Answers enabled</span>' +
      '</div></div></div>';
    const sidebar = '<div class="Layout-sidebar"><section>' +
      '<div class="discussion-sidebar-item"><div class="js-issue-sidebar-form"><details>' +
      '<summary class="text-bold"><span id="labels">Star</span></summary></details></div></div>' +
      '<div class="discussion-sidebar-item"><div id="resources" class="text-bold mb-2">Helpful resources</div></div>' +
      '</section></div>';
    const dict = { ...DICT, 'Answers enabled': '回答機能が有効', 'Helpful resources': '役立つリソース' };
    page = await loadPage({
      url: 'https://github.com/octo/repo/discussions/new?category=star',
      dict,
      body: `<form id="new_discussion">${card}${sidebar}</form>`
    });
    assert.equal(page.text('#answers'), '回答機能が有効');
    assert.equal(page.text('#resources'), '役立つリソース');
    assert.equal(page.text('#name'), 'Star');
    assert.equal(page.text('#desc'), 'Star');
    assert.equal(page.text('#labels'), 'Star');
  });

  describe('通知・ファイル編集・ディスカッションの固定文言', () => {
    const dict = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, '')).translations;
    const normalize = (text) => text.replace(/\s+/g, ' ').trim();

    it('通知の受信トレイで、固定文言は翻訳し、通知のタイトルとユーザーが作ったフィルターは翻訳しない', async () => {
      const filter = (id, query, label) => `<li><a id="${id}" class="ActionListContent" href="/notifications?query=${query}">` +
        `<span class="ActionListItem-label">${label}</span></a></li>`;
      page = await loadPage({
        url: 'https://github.com/notifications?query=is%3Aunread',
        dict,
        body: '<main id="js-repo-pjax-container"><nav><ul>' + filter('saved', 'is%3Asaved', 'Saved') +
          filter('assigned', 'reason%3Aassign', 'Assigned') + filter('custom', 'repo%3Aocto%2Frepo', 'Saved') +
          // 既定のフィルターと同じ条件で、別の名前を付けたフィルター
          filter('same-query', 'reason%3Aassign', 'Saved') + filter('inbox-query', '', 'Done') + '</ul>' +
          '<h2 id="filters" class="ActionList-sectionDivider-title">Filters</h2></nav>' +
          '<button><span class="Button-label" id="group"><span>Group by:</span> <span>Date</span></span></button>' +
          '<div class="QueryBuilder-InputWrapper"><input id="search" class="QueryBuilder-Input" placeholder="Search notifications"></div>' +
          '<ul><li class="notifications-list-item"><a href="/octo/repo/issues/1"><p id="title" class="m-0 markdown-title">Saved</p></a>' +
          '<button id="done" class="btn px-2" aria-label="Done"></button><tool-tip id="tip-done" for="done">Mark as done</tool-tip>' +
          '<button id="unsave" class="btn px-2" aria-label="Unsave"></button><tool-tip id="tip-unsave" for="unsave">Unsave</tool-tip></li></ul>' +
          '<div class="blankslate"><h2 id="empty" class="blankslate-heading">All caught up!</h2>' +
          '<p id="empty-desc" class="blankslate-description">Take a break, write some code, do what you do best.</p></div>' +
          '<div class="js-notifications-list-protip"><div id="tip" class="ml-1"><strong>ProTip!</strong> Filter by ' +
          '<a class="Link--inTextBlock" href="/notifications?query=is%3Aunread">is:unread</a> to see what\'s new.</div></div></main>'
      });
      assert.equal(page.text('#saved'), '保存済み');
      assert.equal(page.text('#assigned'), '自分に割り当て');
      assert.equal(page.text('#custom'), 'Saved');
      assert.equal(page.text('#same-query'), 'Saved');
      assert.equal(page.text('#inbox-query'), 'Done');
      assert.equal(page.text('#title'), 'Saved');
      assert.equal(page.text('#tip-done'), '完了にする');
      assert.equal(page.text('#tip-unsave'), '保存を取り消す');
      assert.equal(page.document.querySelector('#search').placeholder, '通知を検索');
      assert.equal(page.text('#filters'), 'フィルター');
      assert.equal(normalize(page.text('#group')), 'グループ化: 日付');
      assert.equal(page.text('#empty'), 'すべて確認しました！');
      assert.notEqual(page.text('#empty-desc'), 'Take a break, write some code, do what you do best.');
      assert.equal(normalize(page.text('#tip')), 'ヒント: 新着を確認するには、is:unreadで絞り込みます。');
    });

    it('通知の理由は受信トレイの行だけで翻訳し、ほかの画面の文の一部は翻訳しない', async () => {
      const reasons = { subscribed: '購読中', commented: 'コメント済み', assigned: '担当', author: '作成者' };
      const words = Object.keys(reasons);
      const row = (word) => '<li class="notifications-list-item"><div class="d-flex flex-row flex-md-row-reverse">' +
        `<span id="${word}" class="f6 flex-self-center ml-2">\n ${word}\n </span></div><p id="${word}-title" class="markdown-title">${word}</p></li>`;
      page = await loadPage({
        url: 'https://github.com/notifications',
        dict,
        body: `<main id="js-repo-pjax-container"><ul>${words.map(row).join('')}</ul></main>`
      });
      for (const word of words) {
        assert.equal(normalize(page.text(`#${word}`)), reasons[word]);
        assert.equal(page.text(`#${word}-title`), word);
      }
      page.close();
      // PR画面の読み上げ用の見出しと同じ形。語だけが訳されると、英語の文に訳が混ざる
      page = await loadPage({
        url: 'https://github.com/octo/repo/pull/1',
        dict,
        body: words.map((word) => `<h3 id="${word}" class="sr-only"><a href="/octocat">octocat</a> <span>${word}</span> on Dec 21, 2026</h3>`).join('')
      });
      for (const word of words) assert.equal(page.text(`#${word}`), `octocat ${word} on Dec 21, 2026`);
    });

    it('ファイルの編集画面で、固定文言は翻訳し、編集中の内容とファイル名は翻訳しない', async () => {
      // Reactは文を複数のテキストノードに分けて描画するため、コメントで区切って同じ形にする
      page = await loadPage({
        url: 'https://github.com/octo/repo/edit/main/docs/Tabs',
        dict,
        body: '<main><div id="fork" class="EditingForkBanner-module_a1b2c3_Flash" aria-live="polite">You’re making changes in a project you ' +
          'don’t have write access to. Submitting a change will write it to a new branch in your fork <b>octocat/repo</b>' +
          '<!-- -->, so you can send a pull request<!-- -->.</div>' +
          '<a id="dir" class="Breadcrumb-module_a_directoryLink" href="/octo/repo/tree/main/Tabs">Tabs</a>' +
          '<a id="cancel" class="prc-Button-ButtonBase-9n-Xk BlobEditor-module_SQyN6a_Button_1" href="/octo/repo/blob/main/docs/Tabs"><span>Cancel changes</span></a>' +
          '<button id="commit">Commit changes...</button>' +
          '<div class="BlobEditHeader-module_5oioMW_Controls"><select aria-label="Indent mode"><optgroup><option id="tabs" value="tab">Tabs</option></optgroup></select></div>' +
          '<div class="cm-editor"><div id="code" class="cm-content" contenteditable="true"><div>Tabs</div></div>' +
          '<div id="focus-trap-help-panel">Use <kbd>Control + Shift + m</kbd> to toggle the <kbd>tab</kbd> key moving focus. ' +
          'Alternatively, use <kbd>esc</kbd> then <kbd>tab</kbd> to move to the next interactive element on the page.</div></div>' +
          '<label class="drag-and-drop"><span class="default" id="attach">Attach files by <!-- -->dragging &amp; dropping, <!-- -->selecting or pasting them.</span></label></main>'
      });
      assert.match(page.text('#fork'), /^書き込み権限のない.*フォークoctocat\/repoの新しいブランチ/);
      assert.equal(page.document.querySelector('#fork b').textContent, 'octocat/repo');
      assert.equal(page.text('#cancel'), '変更をキャンセル');
      assert.equal(page.text('#commit'), '変更をコミット...');
      assert.equal(page.text('#tabs'), 'タブ');
      assert.match(page.text('#focus-trap-help-panel'), /^キー操作: Control \+ Shift \+ mで、tabキー/);
      assert.equal(page.text('#attach'), 'ドラッグ&ドロップ、選択、貼り付けでファイルを添付できます。');
      assert.equal(page.text('#dir'), 'Tabs');
      assert.equal(page.text('#code'), 'Tabs');
    });

    it('ディスカッションで、空のプレビュー・立場のラベルの説明・「Return to top」を翻訳し、本文のプレビューは翻訳しない', async () => {
      const preview = (id, p) => `<div id="${id}" class="comment-body markdown-body js-preview-body">\n ${p}\n </div>`;
      page = await loadPage({
        url: 'https://github.com/octo/repo/discussions/1',
        dict,
        body: preview('empty', '<p>Nothing to preview</p>') + preview('user', '<p dir="auto">Nothing to preview</p>') +
          '<span id="role" class="Label ml-1" title="This user is a maintainer on this repository.">Maintainer</span>' +
          '<a id="named" title="This user is a maintainer on this repository.">x</a>' +
          '<div class="sticky-header-container"><a id="sticky" class="js-issue-title css-truncate css-truncate-target Link--primary" href="#top">Return to top</a></div>' +
          '<a id="top" class="color-fg-muted ml-2 f6" href="#top">Return to top</a>'
      });
      assert.equal(normalize(page.text('#empty')), 'プレビューする内容がありません');
      assert.equal(normalize(page.text('#user')), 'Nothing to preview');
      assert.equal(page.document.querySelector('#role').title, 'このユーザーはこのリポジトリのメンテナーです。');
      assert.equal(page.document.querySelector('#named').title, 'This user is a maintainer on this repository.');
      assert.equal(page.text('#top'), '先頭に戻る');
      // 追従ヘッダーのタイトルも同じ #top へのリンク
      assert.equal(page.text('#sticky'), 'Return to top');
    });

    for (const path of ['blob/main/README.md', 'tree/main/docs', 'edit/main/README.md']) {
      it(`/${path} で、ファイルツリーの見出しは翻訳し、同じ名前のファイルとREADMEの見出しは翻訳しない`, async () => {
        page = await loadPage({
          url: `https://github.com/octo/repo/${path}`,
          dict,
          body: '<h2 id="heading" class="CodeViewFileTreeLayout-module_tX_ofa_heading">Files</h2><h2 id="heading2" class="heading__HIQ3k9">Files</h2>' +
            '<h2 id="name" class="filenameHeading__MTKryR">Files</h2>' +
            '<nav aria-label="File Tree Navigation"><ul role="tree"><li role="treeitem"><span id="file">Files</span></li></ul></nav>' +
            '<div class="markdown-body"><h2 id="md">Files</h2></div>'
        });
        assert.equal(page.text('#heading'), 'ファイル');
        assert.equal(page.text('#heading2'), 'ファイル');
        assert.equal(page.text('#name'), 'Files');
        assert.equal(page.text('#file'), 'Files');
        assert.equal(page.text('#md'), 'Files');
      });
    }

    it('イシューの新規作成画面で、見出しと空のイシューの行を翻訳する', async () => {
      page = await loadPage({
        url: 'https://github.com/octo/repo/issues/new/choose',
        dict,
        body: '<ul><li><h2 id="heading">Templates and forms</h2><ul>' +
          '<li class="IssueTemplateItem-module_ESPJua_templateItemContainer"><a aria-label="x" href="/octo/repo/issues/new">' +
          '<span id="title" class="IssueTemplateItem-module_ESPJua_actionListTitle">Blank issue<span> (Maintainers only)</span>' +
          '<span id="label" class="IssueTemplateItem-module_ESPJua_inlineLabel">Maintainers only</span></span>' +
          '<span id="desc" class="prc-ActionList-Description-Z-EZJ">Create a new issue from scratch</span></a></li></ul></li></ul>'
      });
      assert.equal(page.text('#heading'), 'テンプレートとフォーム');
      assert.equal(normalize(page.text('#title')), '空のイシュー （メンテナーのみ）メンテナーのみ');
      assert.equal(page.text('#label'), 'メンテナーのみ');
      assert.equal(page.text('#desc'), '新しいイシューを一から作成します');
    });

    it('イシュー詳細のアクティビティのボタンのツールチップだけを翻訳する', async () => {
      page = await loadPage({
        url: 'https://github.com/octo/repo/issues/1',
        dict,
        body: '<button><svg class="octicon octicon-history"></svg></button><span id="tip" class="prc-TooltipV2-Tooltip-a">Open activity panel</span>' +
          // ラベルの説明も同じツールチップに入る。ユーザーが付けた内容なので翻訳しない
          '<a href="/octo/repo/issues?q=label"><span>x</span></a><span id="other" class="prc-TooltipV2-Tooltip-a">Open activity panel</span>'
      });
      assert.equal(page.text('#tip'), 'アクティビティパネルを開く');
      assert.equal(page.text('#other'), 'Open activity panel');
    });
  });

  describe('ブランチの比較・PR作成画面（/compare）', () => {
    // GitHubの実際のDOMと同じ形。<button>の中の末尾の改行は、キーではタグの外の空白になる
    const intro = '<div class="compare-pr-header Subhead"><div id="intro" class="Subhead-description">\n' +
      '  Create a new pull request by comparing changes across two branches. If you need to, you can also   ' +
      '<button id="forks" type="button" class="btn-link">    compare across forks\n</button>.\n' +
      '  <a id="learn" href="https://docs.github.com/x">Learn more about diff comparisons here</a>.\n</div></div>';
    const status = '<div id="status" class="pre-mergability"><strong>\n Able to merge.\n </strong>\n' +
      ' These branches can be automatically merged.\n</div>';
    // ブランチの選択ボタンの<summary>にはroleがなく、リポジトリの選択ボタンにはある。
    // ブランチ名は辞書キーと一致させて、翻訳されないことを確かめる
    const selector = (id, attributes, label, value) => `<details><summary ${attributes}><span class="Button-label">` +
      `<span id="${id}" class="fgColor-muted text-bold">${label}</span>\n ` +
      `<span id="${id}-value" class="css-truncate css-truncate-target">${value}</span></span></summary></details>`;
    const range = '<div class="range-editor">' +
      selector('base-repo', 'class="Button" role="button"', 'base repository:', 'octo/repo') +
      selector('base', 'class="branch Button"', 'base:', 'main') +
      selector('compare', 'class="branch Button"', 'compare:', 'Star') + '</div>';
    const dict = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, '')).translations;
    const normalize = (text) => text.replace(/\s+/g, ' ').trim();

    for (const path of ['compare', 'compare/main...feature/x']) {
      it(`/${path} で、ボタンを含む説明文・マージの可否・範囲のラベルを翻訳する`, async () => {
        page = await loadPage({ url: `https://github.com/octo/repo/${path}`, dict, body: intro + status + range });
        const button = page.document.querySelector('#forks');
        assert.equal(button.textContent.trim(), 'フォーク間で比較');
        assert.equal(button.parentElement.id, 'intro');
        assert.equal(page.text('#learn'), '差分の比較の詳細はこちら');
        assert.match(normalize(page.text('#intro')), /^2つのブランチの変更を比較して、.*することもできます。差分の比較の詳細はこちら。$/);
        assert.equal(normalize(page.text('#status')), 'マージ可能です。 これらのブランチは自動的にマージできます。');
        assert.equal(page.text('#base-repo'), 'ベースリポジトリ:');
        assert.equal(page.text('#base'), 'ベース:');
        assert.equal(page.text('#compare'), '比較:');
        assert.equal(page.text('#base-repo-value'), 'octo/repo');
        assert.equal(page.text('#base-value'), 'main');
        assert.equal(page.text('#compare-value'), 'Star');
      });
    }

    it('自動でマージできないときの案内を翻訳する', async () => {
      page = await loadPage({
        url: 'https://github.com/octo/repo/compare/main...Star',
        dict,
        body: '<div id="status" class="pre-mergability"><strong class="color-fg-danger">\n Can’t automatically merge.\n </strong>\n' +
          ' Don’t worry, you can still create the pull request.\n</div>'
      });
      assert.equal(normalize(page.text('#status')), '自動的にマージできません。 プルリクエストは作成できます。');
    });

    for (const [path, expected] of [['compare/main...Star', 'プルリクエストを表示'], ['issues', 'View pull request']]) {
      it(`/${path} で、既存のPRを開くボタンは${path === 'issues' ? '翻訳しない' : '翻訳する'}。PRのタイトルと本文は翻訳しない`, async () => {
        page = await loadPage({
          url: `https://github.com/octo/repo/${path}`,
          dict,
          body: '<ul><li class="Box-row"><div class="h4"><a id="title" class="Link--primary" href="/octo/repo/pull/1">Star</a></div>' +
            '<div><a id="body" class="Link--primary" href="/octo/repo/pull/1">Star</a></div>' +
            '<div><a id="view" class="btn btn-primary" href="/octo/repo/pull/1">\n View pull request\n</a></div></li></ul>'
        });
        assert.equal(normalize(page.text('#view')), expected);
        assert.equal(page.text('#title'), 'Star');
        assert.equal(page.text('#body'), 'Star');
      });
    }

    it('ほかの画面では、同じクラスの説明文を翻訳しない', async () => {
      page = await loadPage({ url: 'https://github.com/octo/repo/issues', dict, body: intro + status });
      assert.match(page.text('#intro'), /Create a new pull request by comparing/);
      assert.match(page.text('#status'), /These branches can be automatically merged/);
    });
  });

  it('作成画面以外のディスカッションでは、緑の太字のspanを翻訳しない', async () => {
    const dict = { ...DICT, 'Answers enabled': '回答機能が有効' };
    page = await loadPage({
      url: 'https://github.com/octo/repo/discussions/1',
      dict,
      body: '<span id="answers" class="text-bold color-fg-success f5">Answers enabled</span>'
    });
    assert.equal(page.text('#answers'), 'Answers enabled');
  });

  for (const path of ['/octo/repo/security/advisories', '/octo/repo/security']) {
    it(`アドバイザリーのタイトルリンクは辞書キーと一致しても翻訳しない（${path}）`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: '<ul><li class="Box-row"><div class="lh-condensed flex-auto">' +
          '<a id="title" class="Link--primary h4" href="/octo/repo/security/advisories/GHSA-2586-8ghr-69fj">Name</a>' +
          '</div><a id="fixed" href="/octo/repo/security/advisories/new">Name</a></li></ul>'
      });
      assert.equal(page.text('#title'), 'Name');
      assert.equal(page.text('#fixed'), '名前');
    });
  }

  it('アドバイザリー詳細のタイトル（h1.gh-header-title）は辞書キーと一致しても翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/security/advisories/GHSA-2586-8ghr-69fj',
      dict: DICT,
      body: '<div class="gh-header issue"><div class="gh-header-show"><h1 id="t" class="gh-header-title">Name</h1></div></div>'
    });
    assert.equal(page.text('#t'), 'Name');
  });

  for (const tag of ['v1.0.0', 'storage/v1.2.3']) {
    it(`リリース詳細の表示中の見出し（リリース名）は翻訳しない（タグ: ${tag}）`, async () => {
      page = await loadPage({
        url: `https://github.com/octo/repo/releases/tag/${tag}`,
        dict: DICT,
        body: '<main><div class="Box"><div class="Box-body"><div class="flex-1"><h1 id="t" class="d-inline">Name</h1></div>' +
          '<h2 id="fixed">Name</h2></div></div></main>'
      });
      assert.equal(page.text('#t'), 'Name');
      assert.equal(page.text('#fixed'), '名前');
    });
  }

  it('リリース一覧のタイトルリンクは、スラッシュを含むタグでも翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/releases',
      dict: DICT,
      body: '<span class="f1"><a id="slash" class="Link--primary" href="/octo/repo/releases/tag/storage/v1.2.3">Name</a></span>' +
        '<span class="f1"><a id="plain" class="Link--primary" href="/octo/repo/releases/tag/v1.2.3">Name</a></span>'
    });
    assert.equal(page.text('#slash'), 'Name');
    assert.equal(page.text('#plain'), 'Name');
  });

  it('Security Advisoriesの一覧ではページの説明文だけを翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/security/advisories',
      dict: DICT,
      body: '<div id="sub" class="Subhead-description">Name</div><p id="p">Name</p>'
    });
    assert.equal(page.text('#sub'), '名前');
    assert.equal(page.text('#p'), 'Name');
  });

  it('Organizationの支払い情報では説明文を翻訳し、請求先の氏名・住所の一覧は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/billing/payment_information',
      dict: DICT,
      body: '<div class="flash"><span id="flash" class="text-normal">Name</span></div>' +
        '<div class="js-billing-information-linking-summary"><p id="confirm">Name</p>' +
        '<ul><li id="name" class="text-bold">Name</li><li id="addr" class="color-fg-muted">Name</li></ul></div>' +
        '<span id="cap" class="FormControl-caption">Name</span><div class="Box"><p id="empty">Name</p>' +
        '<div class="Box-header"><div class="Box-title"><div id="title">Name</div></div></div><span id="row" class="Box-row">Name</span></div>'
    });
    for (const id of ['flash', 'confirm', 'cap', 'empty', 'title', 'row']) assert.equal(page.text(`#${id}`), '名前');
    assert.equal(page.text('#name'), 'Name');
    assert.equal(page.text('#addr'), 'Name');
  });

  for (const path of ['/settings/billing', '/organizations/acme/settings/billing']) {
    it(`Billingの概要（${path}）では見出し・説明・列見出し・ツールチップ・詳細ダイアログを翻訳し、リポジトリ名は翻訳しない`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        // クラス名のセレクターは、pの許可に頼らず検証できるよう<span>に付けて1つずつ確かめる
        body: '<span id="heading" class="heading__B1GFd2">Name</span>' +
          '<span id="description" class="description__z9v5Qa">Name</span>' +
          '<span id="usage" class="usageHeading__9qOUm1">Name</span>' +
          '<span id="subtitle" class="subtitle__fW1V2T">Name</span>' +
          '<span id="col" class="headerText__CoRdKS">Name</span>' +
          '<span id="amount" class="headerAmount__-zpVpm">Name</span>' +
          '<span id="tip" class="prc-TooltipV2-Tooltip-abc">Name</span>' +
          '<span id="total" class="totalTextDescription__js1">Name</span>' +
          '<span id="bar" class="barTitle__b-582a">Name</span>' +
          // pの許可は、クラスを持たない<p>で別に確かめる（詳細ダイアログの文言はすべて<p>）
          '<p id="para">Name</p>' +
          '<span id="repo" class="nameText__7V22g1">Name</span><span id="plain">Name</span>'
      });
      for (const id of ['heading', 'description', 'usage', 'subtitle', 'col', 'amount', 'tip', 'total', 'bar', 'para']) {
        assert.equal(page.text(`#${id}`), '名前', `#${id}`);
      }
      assert.equal(page.text('#repo'), 'Name');
      assert.equal(page.text('#plain'), 'Name');
      page.close();

      // 表全体が aria-label 付きの要素に入り、祖先が翻訳対象になってもリポジトリ名は保持する
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: '<div role="table" aria-label="Usage by repository"><div role="row">' +
          '<span id="col" class="headerText__CoRdKS">Name</span></div>' +
          '<div role="row"><span id="repo" class="nameText__4V55g7">Name</span></div></div>'
      });
      assert.equal(page.text('#col'), '名前');
      assert.equal(page.text('#repo'), 'Name');
    });
  }

  for (const path of ['/settings/billing/budgets', '/organizations/acme/settings/billing/budgets']) {
    it(`Billingの予算一覧（${path}）では説明文とツールチップを翻訳し、予算の範囲名（アカウント・リポジトリ名）は翻訳しない`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: '<p id="desc" class="description__OsgvW0">Name</p><span id="tip" class="prc-TooltipV2-Tooltip-tLeu">Name</span>' +
          '<table aria-label="Budget table"><tr><th><span class="NameLine__mMzDSb"><strong id="scope" class="NamePart__BKZdaN">Name</strong>' +
          '<span id="product" class="NamePart__BKZdaN">Name</span></span></th></tr></table>'
      });
      assert.equal(page.text('#desc'), '名前');
      assert.equal(page.text('#tip'), '名前');
      assert.equal(page.text('#product'), '名前');
      assert.equal(page.text('#scope'), 'Name');
    });
  }

  for (const path of ['/settings/billing/budgets/new', '/organizations/acme/settings/billing/budgets/new']) {
    it(`予算の作成フォーム（${path}）では種類・範囲の説明、AIクレジット予算の補足、設定ステップの説明を翻訳する`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: '<div class="BudgetSubTitleBox__s4Joz2"><span id="sub">Name</span></div>' +
          '<label><p id="bundle" class="BundleBudgetText__jauVRp">Name</p></label>' +
          '<span id="caption" class="prc-FormControl-Caption-GNJP">Name</span>' +
          '<div class="SubTitle__tP1Goa"><span id="subtitle">Name</span></div>' +
          '<div id="banner" class="BannerDescription">Name</div>' +
          '<div class="alertText__bSWAKF"><span id="alert">Name</span></div><p id="plain">Name</p>'
      });
      for (const id of ['sub', 'bundle', 'caption', 'subtitle', 'banner', 'alert']) assert.equal(page.text(`#${id}`), '名前', `#${id}`);
      assert.equal(page.text('#plain'), 'Name');
    });
  }

  it('OrganizationのActionsポリシー一覧のポリシー名リンクは辞書キーと一致しても翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/actions/rules',
      dict: DICT,
      body: '<ul><li class="Box-row"><div class="f5"><a id="name" class="color-fg-default" href="/organizations/acme/settings/actions/rules/1">Code</a></div>' +
        '<a id="fixed" href="/organizations/acme/settings/actions/rules/new">Code</a></li></ul>'
    });
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#fixed'), 'コード');
  });

  for (const [path, href] of [
    ['/organizations/acme/settings/policies/repositories', '/organizations/acme/settings/policies/repositories/2'],
    ['/organizations/acme/settings/actions/runner-groups', '/organizations/acme/settings/actions/runner-groups/3']
  ]) {
    it(`Organizationの一覧（${path}）の名前リンクは辞書キーと一致しても翻訳しない`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: `<ul><li class="Box-row"><a id="name" href="${href}">Code</a></li></ul><h2 id="h">Code</h2>`
      });
      assert.equal(page.text('#name'), 'Code');
      assert.equal(page.text('#h'), 'コード');
    });
  }

  it('Issueビューの一覧では各ビューの説明（ユーザーの文言）を翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues/views',
      dict: DICT,
      body: '<ul role="list"><li role="listitem" aria-label="x"><span id="desc" class="viewDescription__Rq1Qjj">Code</span>' +
        '<span id="other">Code</span></li></ul>'
    });
    assert.equal(page.text('#desc'), 'Code');
    assert.equal(page.text('#other'), 'コード');
  });

  it('対象リポジトリを選ぶダイアログの候補行（リポジトリ名）は辞書キーと一致しても翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/actions/rules/12',
      dict: DICT,
      body: '<div role="dialog"><h1 id="title">Name</h1><div data-testid="repos-picker-dialog-body">' +
        '<ul role="listbox" aria-label="Repositories list"><li role="option"><span id="repo" class="prc-ActionList-ItemLabel">Code</span></li></ul>' +
        '</div></div>'
    });
    assert.equal(page.text('#repo'), 'Code');
    assert.equal(page.text('#title'), '名前');
  });

  it('OrganizationのActionsポリシーの作成画面では説明文を翻訳し、ワークフローのLabelは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/actions/rules/new',
      dict: DICT,
      body: '<div class="prc-PageHeader-PageHeader-abc"><div><span id="title">Name</span></div></div>' +
        '<p id="p">Name</p><span id="muted" class="fgColor-muted">Name</span>' +
        '<span id="caption" class="prc-FormControl-Caption-GN">Name</span>' +
        '<span id="tip" class="prc-TooltipV2-Tooltip-tLeu">Name</span>' +
        '<span id="label" class="prc-Label-Label-qG-Zu">Name</span>'
    });
    for (const id of ['title', 'p', 'muted', 'caption', 'tip']) assert.equal(page.text(`#${id}`), '名前', `#${id}`);
    assert.equal(page.text('#label'), 'Name');
    page.close();

  });

  it('リポジトリのActionsポリシーの作成・編集画面でも説明文を翻訳する', async () => {
    for (const path of ['new', '12']) {
      page = await loadPage({
        url: `https://github.com/octo/repo/settings/actions/rules/${path}`,
        dict: DICT,
        body: '<p id="p">Name</p><span id="muted" class="fgColor-muted">Name</span>' +
          '<span id="caption" class="prc-FormControl-Caption-GN">Name</span>'
      });
      for (const id of ['p', 'muted', 'caption']) assert.equal(page.text(`#${id}`), '名前', `${path} #${id}`);
      page.close();
    }
  });

  // Reactで描画されるため、リンクの前に空白のテキストノードがない。訳文がリンクの前に冠詞などを
  // 置くと書き込み先がなく、文全体の翻訳が中断される
  for (const language of ['es', 'fr', 'pt-BR']) {
    it(`Actionsポリシーの作成画面の説明文は実際の${language}辞書で文全体を翻訳する`, async () => {
      const rawDictionary = readRepoFile(`dictionaries/${language}.json`);
      page = await loadPage({
        url: 'https://github.com/octo/repo/settings/actions/rules/new',
        body: '<p id="p" class="color-fg-muted"><a href="https://docs.github.com/">Policies</a> define whether actions can run in specific contexts.</p>',
        settings: { language },
        fetchImpl: async () => ({ ok: true, text: async () => rawDictionary })
      });
      assert.doesNotMatch(page.text('#p'), /Policies|define whether/);
    });
  }

  it('作成済みのActionsポリシーの画面では説明文を翻訳し、見出し（ポリシー名）とワークフローのLabelは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/actions/rules/12',
      dict: DICT,
      body: '<div class="prc-PageHeader-PageHeader-abc"><div class="d-flex"><a href="/x">Code</a><span>/</span>' +
        '<span id="title">Name</span><span id="status" class="RulesetLabel__pZNSDY">Name</span></div></div>' +
        '<p id="p">Name</p><span id="muted" class="fgColor-muted">Name</span>' +
        '<span id="caption" class="prc-FormControl-Caption-GN">Name</span>' +
        '<span id="tip" class="prc-TooltipV2-Tooltip-tLeu">Name</span>' +
        '<div id="box" class="Box-title">Name</div>' +
        '<span id="label" class="prc-Label-Label-qG-Zu">Name</span>'
    });
    for (const id of ['p', 'muted', 'caption', 'tip', 'box', 'status']) assert.equal(page.text(`#${id}`), '名前', `#${id}`);
    assert.equal(page.text('#title'), 'Name');
    assert.equal(page.text('#label'), 'Name');
  });

  it('Organizationのリポジトリポリシーの画面では説明文・ポリシーの説明・警告を翻訳する', async () => {
    for (const path of ['new', '2']) {
      page = await loadPage({
        url: `https://github.com/organizations/acme/settings/policies/repositories/${path}`,
        dict: DICT,
        body: '<span id="muted" class="fgColor-muted">Name</span>' +
          '<span id="caption" class="prc-FormControl-Caption-GNJPU">Name</span>' +
          '<div class="prc-Flash-Flash-q6HW0"><div class="d-flex"><div></div><span id="flash">Name</span></div></div>' +
          '<span id="other">Name</span>'
      });
      for (const id of ['muted', 'caption', 'flash']) assert.equal(page.text(`#${id}`), '名前', `${path} #${id}`);
      assert.equal(page.text('#other'), 'Name');
      page.close();
    }
  });

  it('Member privilegesでは確認ダイアログの本文とアプリのリクエストの説明を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/member_privileges',
      dict: DICT,
      body: '<dialog class="Overlay"><div class="Overlay-body"><div id="body">Name</div></div></dialog>' +
        '<span id="caption" class="FormControl-caption">Name</span><span id="other">Name</span>'
    });
    for (const id of ['body', 'caption']) assert.equal(page.text(`#${id}`), '名前', `#${id}`);
    assert.equal(page.text('#other'), 'Name');
  });

  it('Organizationのプロフィールでは利用規約の種類の名前と名前の変更ダイアログの警告を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/profile',
      dict: DICT,
      body: '<div id="title" class="listgroup-item-title">Name</div><div id="flash" class="flash">Name</div><span id="other">Name</span>'
    });
    for (const id of ['title', 'flash']) assert.equal(page.text(`#${id}`), '名前', `#${id}`);
    assert.equal(page.text('#other'), 'Name');
  });

  it('Sessionsでは説明文（p）とセッションの状態表示（small）を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/sessions',
      dict: DICT,
      body: '<p id="p">Name</p><small id="s">Name</small><span id="plain">Name</span>'
    });
    assert.equal(page.text('#p'), '名前');
    assert.equal(page.text('#s'), '名前');
    assert.equal(page.text('#plain'), 'Name');
  });

  it('SSH・GPGキーの一覧ではキー名が辞書キーと一致しても翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/keys',
      dict: DICT,
      body: '<ul class="Box"><li class="Box-row" id="ssh-key-123"><div class="d-flex"><div class="flex-auto">' +
        '<strong id="ssh" class="d-block">Name</strong></div></div></li></ul>' +
        '<ul class="Box"><li class="Box-row" id="gpg-key-456"><div class="d-flex"><div class="flex-auto">' +
        '<span class="user-key-details"><strong id="gpg" class="d-block">Name</strong><strong id="label">Name</strong></span>' +
        '</div></div></li></ul><h2 id="h">Name</h2>'
    });
    assert.equal(page.text('#ssh'), 'Name');
    assert.equal(page.text('#gpg'), 'Name');
    assert.equal(page.text('#label'), '名前');
    assert.equal(page.text('#h'), '名前');
  });

  it('Sessionsの一覧ではログイン場所（都市名）が辞書キーと一致しても翻訳せず、状態表示は翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/sessions',
      dict: DICT,
      body: '<div class="Box"><div class="Box-row tmp-p-3"><div class="d-flex flex-items-center"><div class="flex-auto">' +
        '<strong id="location" class="d-block">Name</strong><span class="session-state-indicator"></span>' +
        '<small id="state">Name</small></div></div></div></div>'
    });
    assert.equal(page.text('#location'), 'Name');
    assert.equal(page.text('#state'), '名前');
  });

  it('Credentialsではページの説明文（p）を翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/settings/credentials', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), '名前');
  });

  it('Emailsでは説明文（.note）・バッジ・非公開設定の見出しを翻訳し、ほかのpは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/emails',
      dict: DICT,
      body: '<p id="pn" class="note">Name</p><div id="dn" class="note">Name</div>' +
        '<span id="labels"><span id="l" class="Label">Name</span></span>' +
        '<p id="t" class="text-bold" data-x="toggle">Name</p><p id="toggle_visibility_label">Name</p>' +
        '<span id="other" class="Label">Name</span>'
    });
    assert.equal(page.text('#pn'), '名前');
    assert.equal(page.text('#dn'), '名前');
    assert.equal(page.text('#l'), '名前');
    assert.equal(page.text('#toggle_visibility_label'), '名前');
    assert.equal(page.text('#t'), 'Name');
    assert.equal(page.text('#other'), 'Name');
  });

  it('Accessibilityでは設定の説明文と選択肢の説明を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/accessibility',
      dict: DICT,
      body: '<turbo-frame id="settings-frame"><div id="d6" class="f6">Name</div><div id="d5" class="f5">Name</div>' +
        '<span id="cap" class="FormControl-caption">Name</span><div><div id="nested" class="f6">Name</div></div></turbo-frame>' +
        '<div id="outside" class="f6">Name</div>'
    });
    assert.equal(page.text('#d6'), '名前');
    assert.equal(page.text('#d5'), '名前');
    assert.equal(page.text('#cap'), '名前');
    assert.equal(page.text('#nested'), '名前');
    assert.equal(page.text('#outside'), 'Name');
  });

  it('Public profileではフォーム項目直下の説明文（.note）を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/profile',
      dict: DICT,
      body: '<div class="form-group-body"><div id="n" class="note">Name</div><div><div id="nested" class="note">Name</div></div></div>'
    });
    assert.equal(page.text('#n'), '名前');
    assert.equal(page.text('#nested'), 'Name');
  });

  it('個人設定のトップ（/settings）は、Public profileと同じ範囲を翻訳する', async () => {
    for (const path of ['/settings/profile', '/settings', '/settings/']) {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: '<p id="p">Name</p><div class="form-group-body"><div id="n" class="note">Name</div><div><div id="nested" class="note">Name</div></div></div>' +
          '<select id="user_profile_email"><option id="o" value="">Name</option><option id="own" value="x">Name</option></select><textarea id="bio">Name</textarea>'
      });
      const texts = ['p', 'n', 'nested', 'o', 'own', 'bio'].map((id) => page.document.querySelector(`#${id}`).textContent);
      assert.deepEqual(texts, ['名前', '名前', 'Name', '名前', 'Name', 'Name'], path);
      page.close();
    }
  });

  it('パターン指定のページ（リポジトリSettings > General）でpを翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/settings', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), '名前');
  });

  it('Organizationのチーム作成画面では見出し・ラベル・説明文（p）を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/orgs/acme/new-team',
      dict: DICT,
      body: '<h1 id="h">Name</h1><label id="l">Name</label><legend id="g">Name</legend><p id="p">Name</p>'
    });
    assert.equal(page.text('#h'), '名前');
    assert.equal(page.text('#l'), '名前');
    assert.equal(page.text('#g'), '名前');
    assert.equal(page.text('#p'), '名前');
  });

  for (const sub of ['edit', 'edit/review_assignment', 'settings/reminders']) {
    it(`Organizationのチーム設定（${sub}）では説明文（p・.form-checkbox .note）を翻訳する`, async () => {
      page = await loadPage({
        url: `https://github.com/orgs/acme/teams/core/${sub}`,
        dict: DICT,
        body: '<p id="p">Name</p><div class="form-checkbox"><label>Name</label><span id="note" class="note">Name</span></div><span id="plain">Name</span>'
      });
      assert.equal(page.text('#p'), '名前');
      assert.equal(page.text('#note'), '名前');
      assert.equal(page.text('#plain'), 'Name');
    });
  }

  it('Organizationのカスタムプロパティ画面では説明文（p）を翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/organizations/acme/settings/custom-properties', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), '名前');
  });

  it('リポジトリのActions設定ではFormControl-captionの説明文を翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/settings/actions', dict: DICT, body: '<span id="c" class="FormControl-caption">Name</span><span id="plain">Name</span>' });
    assert.equal(page.text('#c'), '名前');
    assert.equal(page.text('#plain'), 'Name');
  });

  it('パッケージ設定では説明文（p）を翻訳し、パッケージ一覧では翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/users/octo/packages/container/app/settings', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), '名前');
    page.close();

    page = await loadPage({ url: 'https://github.com/users/octo/packages/container/package/app', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), 'Name');
  });

  it('パッケージ設定では直後にテキストノードがないリンクを含む説明文も同梱辞書で翻訳する', async () => {
    const raw = readRepoFile('dictionaries/ja.json');
    const dict = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, '')).translations;
    page = await loadPage({
      url: 'https://github.com/users/octo/packages/container/app/settings',
      dict,
      body: '<p id="p">Pick the repositories that can access this package using ' +
        '<a href="https://docs.github.com/">GitHub Actions.</a></p>'
    });
    const key = 'Pick the repositories that can access this package using <a>GitHub Actions.</a>';
    assert.equal(page.text('#p'), dict[key].replace(/<\/?a>/g, ''));
    const link = page.document.querySelector('#p a');
    assert.equal(link.nextSibling, null);
    assert.equal(link.getAttribute('href'), 'https://docs.github.com/');
  });

  it('Projectsの設定画面ではカード・フォームの説明文とコピーダイアログの本文を翻訳する', async () => {
    const description = 'Issues and pull requests will not be copied.';
    const translatedDescription = 'イシューとプルリクエストはコピーされません。';
    const draft = 'Draft issues will be copied if selected';
    const translatedDraft = '選択した場合は、ドラフトイシューもコピーされます';
    page = await loadPage({
      url: 'https://github.com/users/octo/projects/1/settings',
      dict: { ...DICT, [description]: translatedDescription, [draft]: translatedDraft },
      body: '<div class="ProjectSettingsCard__72pBux"><span id="card" class="Text_4__B0Uz-u">Name</span></div>' +
        '<span id="cap" class="prc-FormControl-Caption-GNJPU">Name</span>' +
        // 実際の箇条書きはアイコンの<svg>や、チェックボックスの<label>を直下に持つ
        '<div class="Overlay-body"><p id="op">Name</p><ul><li id="li"> <svg aria-hidden="true"></svg> ' + description + ' </li>' +
        '<li> <label id="draft">' + draft + '</label> </li>' +
        '<li id="owner-plain">Name</li><li><span id="owner">Name</span></li>' +
        '<li> <svg aria-hidden="true"></svg> <label id="owner-label">Name</label></li>' +
        '<li><button id="owner-button">Name</button></li></ul>' +
        '<ul role="listbox"><li role="option" id="owner-option">Name</li></ul></div>' +
        '<span id="plain">Name</span>'
    });
    assert.equal(page.text('#card'), '名前');
    assert.equal(page.text('#cap'), '名前');
    assert.equal(page.text('#op'), '名前');
    assert.equal(page.text('#li').trim(), translatedDescription);
    assert.equal(page.text('#draft'), translatedDraft);
    assert.equal(page.text('#owner-label'), 'Name');
    assert.equal(page.text('#owner-plain'), 'Name');
    assert.equal(page.text('#owner'), 'Name');
    assert.equal(page.text('#owner-button'), 'Name');
    assert.equal(page.text('#owner-option'), 'Name');
    assert.equal(page.text('#plain'), 'Name');
  });

  it('PR詳細画面ではミニヘッダーのツールチップを翻訳し、ヘッダー外のツールチップは翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/2',
      dict: DICT,
      body: '<div class="miniHeaderInner__PNUGO_"><div class="actions__tWsgi0">' +
        '<span id="tip" class="prc-TooltipV2-Tooltip-tLeu">Name</span></div></div>' +
        '<span class="branchWithButton__kbCe0K"><span id="branch" class="prc-TooltipV2-Tooltip-tLeu">Name</span></span>'
    });
    assert.equal(page.text('#tip'), '名前');
    assert.equal(page.text('#branch'), 'Name');
  });

  it('Issue/PR詳細画面ではPrimer Label（状態バッジ）を翻訳し、ほかの画面では翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/pull/2', dict: DICT, body: '<span id="l" data-component="Label">Name</span>' });
    assert.equal(page.text('#l'), '名前');
    page.close();

    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<span id="l" data-component="Label">Name</span>' });
    assert.equal(page.text('#l'), 'Name');
  });

  // CSS Modulesのクラス名は「Name-module__Local__<hash>」から「Local__<hash>」に変わった
  for (const [url, oldClass, newClass] of [
    ['https://github.com/settings/notifications', 'Row-module__rowSubtitle__a1b2c', 'rowSubtitle__vCwNVV'],
    ['https://github.com/settings/codespaces', 'DescriptionElement-module__descriptionText__a1b2c', 'descriptionText__IO_hLe'],
    ['https://github.com/octo/repo/settings/copilot/code_review', 'Description-module__Box__a1b2c', 'description__-nN65w descriptionBox'],
    ['https://github.com/organizations/acme/settings/actions/oidc-configuration', 'Description-module__Box__a1b2c', 'description__-nN65w descriptionBox'],
    ['https://github.com/octo/repo/settings/tag_protection', 'GrowthBanner-module__childrenText__a1b2c', 'childrenText__Z6DNds'],
    ['https://github.com/organizations/acme/settings/code-quality', 'CodeQualitySettingsFaq-module__answer__a1b2c', 'FAQContent__pfa5Bu']
  ]) {
    it(`${new URL(url).pathname} の説明文は新旧どちらのクラス名でも翻訳する`, async () => {
      const body = `<span id="old" class="${oldClass}">Name</span><span id="new" class="${newClass}">Name</span><span id="plain">Name</span>`;
      // リポジトリのトップなどから画面を移ると、「Name-module_<hash>_Local」になることもある
      for (const html of [body, toModuleClasses(body)]) {
        page = await loadPage({ url, dict: DICT, body: html });
        assert.equal(page.text('#old'), '名前', html);
        assert.equal(page.text('#new'), '名前', html);
        assert.equal(page.text('#plain'), 'Name');
        page.close();
      }
    });
  }

  for (const path of ['/new', '/new/import', '/organizations/acme/repositories/new']) {
    it(`${path} では説明文を翻訳し、オーナー名は翻訳しない`, async () => {
      page = await loadPage({
        url: `https://github.com${path}`,
        dict: DICT,
        body: `<main><form>
          <div><span class="fgColor-muted"><div id="intro">Name</div></span></div>
          <div class="text-italic" id="required">Name</div>
          <button id="owner-dropdown-header-button"><span data-component="text" id="owner">Name</span></button>
          <div class="timelineItemBody__WDF4iI"><div class="tmp-mt-1 tmp-mb-3" id="suggest">Name&nbsp;<span><button>super-journey</button>?</span></div></div>
          <div class="descriptionBox"><div id="desc">Name</div><p id="p">Name</p></div>
          <span class="prc-ToggleSwitch-StatusText-7fNOA"><span id="toggle">Name</span></span>
        </form></main>
        <ul role="menu" aria-labelledby="owner-dropdown-header-button"><li role="menuitemradio" id="option">Name</li></ul>`
      });
      for (const id of ['intro', 'required', 'desc', 'p', 'toggle']) assert.equal(page.text(`#${id}`), '名前', id);
      assert.match(page.text('#suggest'), /^名前\s*super-journey\?$/);
      assert.equal(page.text('#owner'), 'Name');
      assert.equal(page.text('#option'), 'Name');
    });
  }

  it('リポジトリのインポート画面では、案内・公開範囲の説明・作成先の確認文を翻訳する', async () => {
    const body = `<main><form><div data-component="Flash" id="flash">Name</div>
      <div class="sectionWrapper__ccMh0a"><span id="hint">Name</span></div>
      <span data-component="FormControl.Caption" id="caption">Name</span>
      <div class="InfoMessage__V9MbX2"><span id="info">Name</span></div></form></main>`;
    const ids = ['flash', 'hint', 'caption', 'info'];
    page = await loadPage({ url: 'https://github.com/new/import', dict: DICT, body });
    for (const id of ids) assert.equal(page.text(`#${id}`), '名前', id);
    page.close();

    // リポジトリ作成画面では対象外
    page = await loadPage({ url: 'https://github.com/new', dict: DICT, body });
    for (const id of ids) assert.equal(page.text(`#${id}`), 'Name', id);
  });

  it('OrganizationのCodespaces設定では説明文を翻訳し、選んだメンバー・チームの名前は翻訳しない', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/codespaces',
      dict: DICT,
      body: `<div id="codespaces-organization-settings"><div><div class="d-flex flex-column">
          <span id="intro">Name</span>
          <form><span id="organization-codespaces-allowed-description">Name</span>
            <span class="FormControl-caption" id="caption">Name</span>
            <ul><li><span id="member">Name</span></li></ul></form>
        </div></div></div>
        <react-partial class="loaded"><p id="p">Name</p></react-partial>`
    });
    assert.equal(page.text('#intro'), '名前');
    assert.equal(page.text('#organization-codespaces-allowed-description'), '名前');
    assert.equal(page.text('#caption'), '名前');
    assert.equal(page.text('#p'), '名前');
    assert.equal(page.text('#member'), 'Name');
  });

  it('Copilotのクラウドエージェント設定では、冒頭の紹介文と設定の移動を知らせるバナーの本文を翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/organizations/acme/settings/copilot/coding_agent',
      dict: DICT,
      body: `<div class="topBox__AEn5Y5"><span id="intro">Name</span></div>
        <div data-component="Banner.Description" id="banner">Name</div><div id="plain">Name</div>`
    });
    assert.equal(page.text('#intro'), '名前');
    assert.equal(page.text('#banner'), '名前');
    assert.equal(page.text('#plain'), 'Name');
  });
});

describe('設定', () => {
  it('無効化されている場合は何も翻訳しない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { enabled: false },
      body: '<button id="b">Code</button>'
    });
    assert.equal(page.text('#b'), 'Code');
  });

  it('グローバルヘッダーは既定で翻訳する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<header role="banner"><button id="g">Code</button></header>'
    });
    assert.equal(page.text('#g'), 'コード');
  });

  it('グローバルヘッダーの翻訳をOFFにするとヘッダー内だけ翻訳しない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { translateGlobalHeader: false },
      body: '<header role="banner"><button id="g">Code</button></header><nav><button id="n">Code</button></nav>'
    });
    assert.equal(page.text('#g'), 'Code');
    assert.equal(page.text('#n'), 'コード');
  });

  it('翻訳した要素にtitle属性を付けず、GitHub自身のtitleも変えない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<button id="b">Code</button><button id="t" title="Original title">Code</button>'
    });
    assert.equal(page.text('#b'), 'コード');
    assert.equal(page.document.querySelector('#b').hasAttribute('title'), false);
    assert.equal(page.text('#t'), 'コード');
    assert.equal(page.document.querySelector('#t').getAttribute('title'), 'Original title');
  });

  it('翻訳した文言が別の文言に変わったら、変わったあとの文言を訳す', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: { ...DICT, Issues: 'イシュー' },
      body: '<button id="b">Code</button>'
    });
    const button = page.document.querySelector('#b');

    // 同じテキストノードの書き換え
    button.firstChild.nodeValue = 'Issues';
    await page.settle();
    assert.equal(page.text('#b'), 'イシュー');

    // テキストノードの差し替え
    button.textContent = 'Settings';
    await page.settle();
    assert.equal(page.text('#b'), '設定');
  });

  it('入れ子のインライン要素を含む文を訳し、中の文言が変わったら文全体を原文に戻す', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings',
      dict: { 'Read the <a>guide</a> first.': '先に<a>ガイド</a>を読んでください。' },
      body: '<p id="p">Read the <a href="https://docs.github.com/x"><span>guide</span></a> first.</p>'
    });
    assert.equal(page.text('#p'), '先にガイドを読んでください。');
    page.document.querySelector('#p span').firstChild.nodeValue = 'manual';
    await page.settle();
    assert.equal(page.text('#p'), 'Read the manual first.');
  });

  it('辞書の読み込みに失敗しても例外を投げず原文のまま表示する', async () => {
    page = await loadPage({
      url: REPO_URL,
      settings: { language: 'ja' },
      fetchImpl: async () => { throw new Error('network error'); },
      body: '<button id="b">Code</button>'
    });
    assert.equal(page.text('#b'), 'Code');
    assert.equal(page.consoleErrors.length, 1);
  });

  it('辞書の取得がHTTPエラーの場合は本文を使わず、原文のまま表示してエラーを記録する', async () => {
    page = await loadPage({
      url: REPO_URL,
      settings: { language: 'ja' },
      // 本文がJSONとして読めてしまう場合でも、HTTPエラーの応答は辞書として扱わない
      fetchImpl: async () => ({ ok: false, status: 404, text: async () => JSON.stringify({ translations: DICT }) }),
      body: '<button id="b">Code</button>'
    });
    assert.equal(page.text('#b'), 'Code');
    assert.equal(page.consoleErrors.length, 1);
  });
});

describe('動的なDOM変更への追従', () => {
  it('後から追加された要素を翻訳する', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<div id="root"></div>' });
    page.document.querySelector('#root').innerHTML = '<button id="b">Settings</button>';
    await page.settle();
    assert.equal(page.text('#b'), '設定');
  });

  it('既存要素のテキストが書き換えられたら再翻訳する', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<button id="b">Code</button>' });
    page.document.querySelector('#b').firstChild.nodeValue = 'Settings';
    await page.settle();
    assert.equal(page.text('#b'), '設定');
  });

  it('自己マッピングの辞書でも書き込みが無限に続かない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: { Wiki: 'Wiki', Wikis: 'Wiki' },
      body: '<nav id="nav"><button id="b">Wikis</button></nav>'
    });
    assert.equal(page.text('#b'), 'Wiki');

    const records = [];
    const observer = new page.window.MutationObserver((mutations) => records.push(...mutations));
    observer.observe(page.document.documentElement, { subtree: true, characterData: true });

    // 再走査を発生させ、同じ値の書き込み（characterDataミューテーション）が起きないことを確認する
    page.document.querySelector('#nav').insertAdjacentHTML('beforeend', '<button>Wiki</button>');
    await page.settle();
    await page.settle();
    observer.disconnect();
    assert.equal(records.length, 0);
  });

  it('拡張自身の書き込みでは再走査しない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<nav id="nav"></nav>' });
    let walks = 0;
    const createTreeWalker = page.document.createTreeWalker.bind(page.document);
    page.document.createTreeWalker = (...args) => {
      walks++;
      return createTreeWalker(...args);
    };

    page.document.querySelector('#nav').insertAdjacentHTML('beforeend', '<button id="b">Code</button>');
    await page.settle();
    assert.equal(page.text('#b'), 'コード');

    // 翻訳時の書き込み（characterData）を契機とした次フレームの再走査が起きないこと
    walks = 0;
    await page.settle();
    assert.equal(walks, 0);
  });

  it('SPA遷移でパスが変わると翻訳スコープも切り替わる', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<h1 id="before">Code</h1><div id="d"></div>' });
    assert.equal(page.text('#before'), 'Code');

    page.window.history.pushState({}, '', '/octo/repo/issues');
    page.document.querySelector('#d').innerHTML = '<h1 id="after">Code</h1>';
    await page.settle();
    assert.equal(page.text('#after'), 'コード');
  });

  it('URLが変わる前に次の画面の中身が入っても、URLが変わったら訳し直し、ユーザーが付けた名前は原文に戻す', async () => {
    const dict = { Open: 'オープン', Closed: 'クローズ', Settings: '設定' };
    page = await loadPage({ url: `${REPO_URL}/milestones/new`, dict, body: '<div id="app"><h1>Settings</h1></div>' });
    const { document, window } = page;
    const show = async (path, html) => {
      document.querySelector('#app').innerHTML = html;
      await page.settle();
      window.history.pushState({}, '', path);
      // DOMを変えずにURLだけが変わったときは、一定間隔の確認で気付く
      await new Promise((resolve) => setTimeout(resolve, 600));
      await page.settle();
    };
    await show('/octo/repo/milestone/2', '<h1 id="name">Closed</h1><div data-testid="milestone-status"><span class="StateLabel" id="state">Open</span></div>');
    assert.equal(page.text('#state'), 'オープン');
    assert.equal(page.text('#name'), 'Closed');
    // 名前を守る画面から、固定の見出しの画面へ移ったとき
    await show('/octo/repo/milestones/new', '<h1 id="heading">Settings</h1>');
    assert.equal(page.text('#heading'), '設定');
  });

  it('hydration前のreact-partialは翻訳せず、loaded付与後に翻訳する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<react-partial id="rp"><button id="b">Code</button></react-partial>'
    });
    assert.equal(page.text('#b'), 'Code');

    page.document.querySelector('#rp').classList.add('loaded');
    await page.settle();
    assert.equal(page.text('#b'), 'コード');
  });

  it('許可リスト要素の内側にあるreact-partialは、loaded付与後に内側の素のspanも翻訳する', async () => {
    page = await loadPage({
      url: 'https://github.com/settings/appearance',
      dict: DICT,
      body: '<turbo-frame id="settings-frame"><react-partial id="rp"><div><span id="s">Code</span></div></react-partial></turbo-frame>'
    });
    assert.equal(page.text('#s'), 'Code');

    page.document.querySelector('#rp').classList.add('loaded');
    await page.settle();
    assert.equal(page.text('#s'), 'コード');
  });
});

// 走査の起点は、変更を受け取ったときに記録し、次のフレームでまとめて訳す（content.jsのaddPendingRoot・takePendingRoots）
describe('一度にたくさん変わったときの走査', () => {
  // 変更を受け取る処理（MutationObserver）だけを済ませ、訳すフレームは待たない
  const receiveMutations = () => new Promise((resolve) => { page.window.queueMicrotask(resolve); });

  // 要素を1つずつ追加する。1つごとに別の変更として届く
  function appendEach(parent, count, html) {
    for (let i = 0; i < count; i++) {
      const el = page.document.createElement('div');
      el.innerHTML = html;
      parent.append(el);
    }
  }

  // DOMのメソッドの呼び出しを記録する。戻り値は { target, arg } の配列
  function recordCalls(method) {
    const calls = [];
    const { prototype } = page.window.Element;
    const owner = Object.hasOwn(prototype, method) ? prototype : page.window.Node.prototype;
    const original = owner[method];
    owner[method] = function (arg) {
      calls.push({ target: this, arg });
      return original.call(this, arg);
    };
    return calls;
  }

  it('兄弟を1つずつ追加しても、すべて訳す', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main"></main>' });
    appendEach(page.document.querySelector('#main'), 50, '<button>Settings</button><span>Settings</span>');
    await page.settle();
    assert.deepEqual([...new Set([...page.document.querySelectorAll('button')].map((el) => el.textContent))], ['設定']);
    // 許可リストにない要素の文字は、これまでどおり訳さない
    assert.deepEqual([...new Set([...page.document.querySelectorAll('span')].map((el) => el.textContent))], ['Settings']);
  });

  for (const [name, order] of [['親、子', ['outer', 'inner']], ['子、親', ['inner', 'outer']]]) {
    it(`親子の両方が変わったら（${name}の順）、外側だけを走査する`, async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main><nav id="outer"><div id="inner"></div></nav></main>' });
      const { document } = page;
      const changes = {
        outer: () => document.querySelector('#outer').append('Settings'),
        inner: () => { document.querySelector('#inner').innerHTML = '<button id="button">Settings</button>'; }
      };
      const queries = recordCalls('querySelectorAll');
      order.forEach((id) => changes[id]());
      await page.settle();
      assert.equal(page.text('#button'), '設定');
      assert.equal(document.querySelector('#outer').lastChild.nodeValue, '設定');
      // 許可リストのセレクターで中を探した要素が、走査の起点
      assert.deepEqual(queries.filter(({ arg }) => arg.length > 2048).map(({ target }) => target.id), ['outer']);
    });
  }

  it('変更を受け取ってから訳すまでに要素が動いたら、動いた先で判定する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<main id="main"></main><div id="plain"></div><div id="content" class="markdown-body"></div>'
    });
    const { document } = page;
    const move = (id, target) => document.querySelector(target).append(document.getElementById(id));
    document.querySelector('#main').innerHTML = `<section id="section"><button id="stay">Settings</button>
      <button id="out">Settings</button><button id="excluded">Settings</button><button id="removed">Settings</button></section>`;
    await receiveMutations();
    move('out', '#plain');
    move('excluded', '#content');
    const removed = document.getElementById('removed');
    removed.remove();
    await page.settle();
    assert.equal(page.text('#stay'), '設定');
    assert.equal(page.text('#out'), '設定');
    assert.equal(page.text('#excluded'), 'Settings');
    assert.equal(removed.textContent, 'Settings');
    // 起点の外側ごと外れても、中から移した要素は訳す
    document.querySelector('#main').innerHTML = '<section id="next"><button id="kept">Settings</button></section>';
    await receiveMutations();
    move('kept', '#plain');
    document.querySelector('#next').remove();
    await page.settle();
    assert.equal(page.text('#kept'), '設定');
  });

  it('変更を受け取ってから訳すまでに除外した領域になったら、訳さない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main"></main>' });
    const main = page.document.querySelector('#main');
    appendEach(main, 2, '<button>Settings</button>');
    await receiveMutations();
    main.className = 'markdown-body';
    await page.settle();
    assert.deepEqual([...main.querySelectorAll('button')].map((el) => el.textContent), ['Settings', 'Settings']);
  });

  // 拡張機能がカスタム要素の属性を書き換えると、GitHubの処理が同期的に動いて、処理の途中でDOMが変わることがある
  describe('カスタム要素が、属性の書き換えに応じてDOMを変えるとき', () => {
    // 属性に拡張機能がvalueを書き込んだら、#mainのクラスをclassNameにする要素を定義する
    function defineElement(name, attribute, value, className, base = 'HTMLElement', options = '{}') {
      page.window.eval(`customElements.define('${name}', class extends ${base} {
        static observedAttributes = ['${attribute}'];
        attributeChangedCallback(name, before, after) {
          if (after === '${value}') document.querySelector('#main').className = '${className}';
        }
      }, ${options})`);
    }

    for (const [name, html, ...definition] of [
      ['独自の要素', '<x-label id="label" role="button" aria-label="Settings"></x-label>'],
      ['is属性で拡張した要素', '<button is="x-label" id="label" aria-label="Settings"></button>', 'HTMLButtonElement', "{ extends: 'button' }"]
    ]) {
      it(`訳している途中で除外した領域になったら、残りの起点は訳さない（${name}）`, async () => {
        page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main"></main>' });
        const main = page.document.querySelector('#main');
        defineElement('x-label', 'aria-label', '設定', 'markdown-body', ...definition);
        main.innerHTML = `<button id="before">Settings</button>${html}<button id="after">Settings</button>`;
        await page.settle();
        assert.equal(page.document.querySelector('#label').getAttribute('aria-label'), '設定');
        assert.equal(main.className, 'markdown-body');
        assert.equal(page.text('#before'), '設定');
        assert.equal(page.text('#after'), 'Settings');
      });
    }

    // 要素名やis属性では見分けられない場合
    for (const [name, attribute, change, create] of [
      ['createElementで拡張し、is属性がない要素', 'aria-label', '', (document) => {
        const el = document.createElement('button', { is: 'x-label' });
        el.setAttribute('aria-label', 'Settings');
        return el;
      }],
      ['処理の中でis属性を外す要素', 'aria-label', "this.removeAttribute('is');", (document) => {
        const el = document.createElement('div');
        el.innerHTML = '<button is="x-label" aria-label="Settings"></button>';
        return el.firstChild;
      }],
      ['valueを書き換えるボタン', 'value', '', (document) => {
        const el = document.createElement('input', { is: 'x-label' });
        el.type = 'button';
        el.setAttribute('value', 'Settings');
        return el;
      }]
    ]) {
      it(`訳している途中で除外した領域になったら、残りの起点は訳さない（${name}）`, async () => {
        page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main"></main>' });
        const { document } = page;
        const main = document.querySelector('#main');
        const tag = attribute === 'value' ? 'input' : 'button';
        page.window.eval(`customElements.define('x-label', class extends ${tag === 'input' ? 'HTMLInputElement' : 'HTMLButtonElement'} {
          static observedAttributes = ['${attribute}'];
          attributeChangedCallback(name, before, after) {
            if (after !== '設定') return;
            ${change}
            document.querySelector('#main').className = 'markdown-body';
          }
        }, { extends: '${tag}' })`);
        const el = create(document);
        const after = document.createElement('button');
        after.textContent = 'Settings';
        main.append(el, after);
        await page.settle();
        assert.equal(el.getAttribute(attribute), '設定');
        assert.equal(el.hasAttribute('is'), false);
        assert.equal(main.className, 'markdown-body');
        assert.equal(after.textContent, 'Settings');
      });
    }

    it('カスタム要素の属性を書き換えても、DOMが変わらなければ、共通の祖先を調べ直さない', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main"></main>' });
      const main = page.document.querySelector('#main');
      const matches = recordCalls('matches');
      appendEach(main, 50, '<x-label role="button" aria-label="Settings"></x-label>');
      await page.settle();
      assert.equal(main.querySelectorAll('[aria-label="設定"]').length, 50);
      // 変更を受け取ったときと、訳すときに1回ずつ
      assert.equal(matches.filter(({ target, arg }) => target === main && arg.length > 2048).length, 2);
    });

    it('変更を受け取っている途中で除外した領域でなくなったら、残りの要素を訳す', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main" class="markdown-body"></main>' });
      const main = page.document.querySelector('#main');
      defineElement('relative-time', 'lang', 'ja', 'plain');
      main.innerHTML = '<button id="before">Settings</button><relative-time></relative-time><button id="after">Settings</button>';
      await page.settle();
      assert.equal(main.className, 'plain');
      assert.equal(page.text('#after'), '設定');
    });
  });

  it('兄弟がいくつ追加されても、共通の祖先を除外セレクターで調べ直さない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main"></main>' });
    const main = page.document.querySelector('#main');
    const matches = recordCalls('matches');
    const closest = recordCalls('closest');
    appendEach(main, 50, '<button>Settings</button>');
    await page.settle();
    // 変更を受け取ったときと、訳すときに1回ずつ
    const onMain = matches.filter(({ target, arg }) => target === main && arg.length > 2048);
    assert.equal(onMain.length, 2);
    assert.equal(closest.filter(({ arg }) => arg === onMain[0].arg).length, 0);
  });

  it('兄弟がいくつ追加されても、起点どうしを総当たりで比べない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<main id="main"></main>' });
    const contains = recordCalls('contains');
    appendEach(page.document.querySelector('#main'), 50, '<button>Settings</button>');
    await page.settle();
    assert.ok(contains.length <= 50 * 4, `containsの呼び出し: ${contains.length}回`);
  });

  for (const [name, row, callback] of [
    ['日付なし', '<button>Settings</button>', null],
    ['日付あり', '<div><relative-time></relative-time></div>', ''],
    ['書き換えに応じてDOMを変える日付', '<div><relative-time></relative-time></div>', "this.parentElement.classList.add('updated');"]
  ]) {
    it(`イシューの一覧に行が1つずつ追加されても、クローズの理由は親ごとに一度だけ探す（${name}）`, async () => {
      page = await loadPage({ url: `${REPO_URL}/issues`, dict: DICT, body: '<main id="main"><div id="list"></div></main>' });
      if (callback !== null) {
        page.window.eval(`customElements.define('relative-time', class extends HTMLElement {
          static observedAttributes = ['lang'];
          attributeChangedCallback() { ${callback} }
        })`);
      }
      const matches = recordCalls('matches');
      appendEach(page.document.querySelector('#list'), 50, row);
      await page.settle();
      assert.equal(matches.filter(({ arg }) => arg === '[data-testid="state-reason"]').length, 50);
      if (callback !== null) assert.equal(page.document.querySelectorAll('relative-time[lang="ja"]').length, 50);
    });
  }
});

describe('インライン要素で分割された文の翻訳', () => {
  const SETTINGS_URL = 'https://github.com/octo/repo/settings';
  const MIXED_DICT = {
    'Learn more': '詳しく見る',
    'Template repositories let users generate new repositories. <a>Learn more</a>.': 'テンプレートリポジトリで新しいリポジトリを生成できます。<a>詳しく見る</a>。',
    'You can add a <code>.github/FUNDING.yml</code> file to <a>override</a>': '<code>.github/FUNDING.yml</code>を追加して<a>上書き</a>できます',
    'See <a>Code</a>.': '<a>コード</a>を参照。',
    'Swap <a>Code</a> and <strong>Star</strong>.': '<strong>スター</strong>と<a>コード</a>を入れ替え。'
  };

  it('リンクを含む文をタグ付きキーで文全体として翻訳し、リンク要素は保持する', async () => {
    page = await loadPage({
      url: SETTINGS_URL,
      dict: MIXED_DICT,
      body: '<p id="p">\n  Template repositories let users generate new repositories.\n  <a id="a" href="https://docs.github.com/x">Learn more</a>.\n</p>'
    });
    const link = page.document.querySelector('#a');
    assert.equal(page.text('#p').trim(), 'テンプレートリポジトリで新しいリポジトリを生成できます。詳しく見る。');
    assert.equal(link.getAttribute('href'), 'https://docs.github.com/x');
    assert.equal(page.document.querySelector('#p a'), link);
  });

  it('文とリンクの間の<br>は空白として扱い、<br>を残したまま翻訳する', async () => {
    page = await loadPage({
      url: SETTINGS_URL,
      dict: MIXED_DICT,
      body: '<p id="p">\n  Template repositories let users generate new repositories. <br>\n  <a id="a" href="https://docs.github.com/x">Learn more</a>.\n</p>'
    });
    const p = page.document.querySelector('#p');
    const br = p.querySelector('br');
    assert.ok(br);
    assert.equal(br.previousSibling.nodeValue, 'テンプレートリポジトリで新しいリポジトリを生成できます。');
    assert.equal(br.nextSibling.nodeValue, '\n  ');
    assert.equal(page.text('#p a'), '詳しく見る');
    assert.equal(p.lastChild.nodeValue, '。');
    assert.equal(p.querySelector('a'), page.document.querySelector('#a'));
  });

  it('リンクと文の間に<br>がある場合は改行の後ろに訳文を置く', async () => {
    const key = '<a>Learn more</a> about templates.';
    page = await loadPage({
      url: SETTINGS_URL,
      dict: { [key]: '<a>詳しく見る</a>（テンプレートについて）' },
      body: '<p id="p"><a href="https://docs.github.com/x">Learn more</a> <br>about templates.</p>'
    });
    const br = page.document.querySelector('#p br');
    assert.equal(br.previousSibling.nodeValue, ' ');
    assert.equal(br.nextSibling.nodeValue, '（テンプレートについて）');
  });

  for (const keepEnglish of [false, true]) {
    it(`改行の両側に本文がある場合はテキストを移動しない（英語のまま表示: ${keepEnglish}）`, async () => {
      const key = 'First sentence. Second sentence. <a>Learn more</a>';
      page = await loadPage({
        url: SETTINGS_URL,
        dict: { [key]: keepEnglish ? key : '最初の文。2つ目の文。<a>詳しく見る</a>', 'Learn more': '詳しく見る' },
        body: '<p id="p">First sentence.<br>Second sentence. <a href="https://docs.github.com/x">Learn more</a></p>'
      });
      const br = page.document.querySelector('#p br');
      assert.equal(br.previousSibling.nodeValue, 'First sentence.');
      assert.equal(br.nextSibling.nodeValue, 'Second sentence. ');
      if (keepEnglish) assert.equal(page.text('#p a'), 'Learn more');
    });
  }

  it('code等の除外要素は原文のまま残して文を翻訳する', async () => {
    page = await loadPage({
      url: SETTINGS_URL,
      dict: MIXED_DICT,
      body: '<p id="p">You can add a <code id="c">.github/FUNDING.yml</code> file to <a href="https://docs.github.com/x">override</a> </p>'
    });
    assert.equal(page.text('#p'), '.github/FUNDING.ymlを追加して上書きできます');
    assert.equal(page.text('#c'), '.github/FUNDING.yml');
  });

  it('訳文を置く既存テキストノードがない位置があれば、要素を生成せず翻訳を見送る', async () => {
    page = await loadPage({
      url: SETTINGS_URL,
      dict: MIXED_DICT,
      body: '<p id="p">You can add a <code>.github/FUNDING.yml</code> file to <a href="https://docs.github.com/x">override</a></p>'
    });
    assert.equal(page.text('#p'), 'You can add a .github/FUNDING.yml file to override');
  });

  it('除外セレクターに該当するリンク（ユーザーのhovercard等）の文言を変える文は翻訳しない', async () => {
    page = await loadPage({
      url: SETTINGS_URL,
      dict: MIXED_DICT,
      body: '<p id="p">See <a href="/octo" data-hovercard-type="user">Code</a>.</p>'
    });
    assert.equal(page.text('#p'), 'See Code.');
  });

  it('URL判定で除外されるリンク（blob等）でも、文全体が一致すれば翻訳する', async () => {
    page = await loadPage({
      url: SETTINGS_URL,
      dict: MIXED_DICT,
      body: '<p id="p">See <a href="/octo/.github/blob/main/FUNDING.yml">Code</a>.</p>'
    });
    assert.equal(page.text('#p'), 'コードを参照。');
  });

  it('訳文のタグ順序が原文と異なる場合は翻訳しない', async () => {
    page = await loadPage({
      url: SETTINGS_URL,
      dict: MIXED_DICT,
      body: '<p id="p">Swap <a href="https://docs.github.com/x">Code</a> and <strong>Star</strong>.</p>'
    });
    assert.equal(page.text('#p'), 'Swap Code and Star.');
  });

  it('pが許可されていないページでは翻訳しない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: MIXED_DICT,
      body: '<p id="p">Template repositories let users generate new repositories. <a href="https://docs.github.com/x">Learn more</a>.</p>'
    });
    assert.equal(page.text('#p'), 'Template repositories let users generate new repositories. Learn more.');
  });

  it('動的に追加された文も翻訳する', async () => {
    page = await loadPage({ url: SETTINGS_URL, dict: MIXED_DICT, body: '<div id="d"></div>' });
    page.document.querySelector('#d').innerHTML =
      '<p id="p">Template repositories let users generate new repositories. <a href="https://docs.github.com/x">Learn more</a>.</p>';
    await page.settle();
    assert.equal(page.text('#p'), 'テンプレートリポジトリで新しいリポジトリを生成できます。詳しく見る。');
  });
});

describe('リポジトリ設定のインタラクション制限・コードレビューの制限', () => {
  // GitHubのHTMLは文言の前後に改行や空白を含むため、除いて比べる
  const text = (selector) => page.text(selector).trim();
  const dict = () => JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, '')).translations;

  it('インタラクション制限の説明文とユーザーの種類を訳し、除外リストのユーザー名は訳さない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings/interaction_limits', dict: dict(),
      body: `<div class="Layout-main">
        <div class="Box"><div id="account" class="Box-header text-bold">
          You can restrict repository interactions across your account in your <a href="/settings/interaction_limits">account settings</a>.
        </div><ul><li class="Box-row"><div class="pr-2">
          <p id="prior" class="note">Users that have not previously <a href="/x">committed</a> to the main branch of this repository will be unable to interact with the repository.</p>
          <div class="d-flex"><span id="new"><svg></svg> New users </span><span id="users"><svg></svg> Users </span></div>
        </div><form><button id="months">6 months</button></form></li></ul></div>
        <div class="pr-cap-toggler"><span id="hint" class="sr-only">Enter a number from 1 to 1000. Users who have more open PRs than the above limit will not be able to create new PRs.</span></div>
        <div id="rules" class="Subhead-description">Users who meet any enabled rule can open pull requests regardless of the configured limit.</div>
        <div class="Box pr-cap-bypass-list">
          <div class="Box-header"><span id="count" class="pr-cap-select-all-text">Users <span class="Counter">0</span></span></div>
          <div class="Box-row"><p id="name">Users</p><button id="delete"><span class="Button-label">Delete</span></button></div>
          <div class="Box-row text-center"><span id="empty">No users have been added to the exemption list</span></div>
        </div></div>`
    });
    assert.equal(text('#account'), 'アカウント全体のリポジトリでのインタラクションは、アカウント設定で制限できます。');
    assert.equal(text('#prior'),
      'このリポジトリのmainブランチにコミットしたことがないユーザーは、このリポジトリでやり取りできなくなります。');
    assert.equal(text('#new'), '新規ユーザー');
    assert.equal(text('#users'), 'ユーザー');
    assert.equal(text('#months'), '6か月');
    assert.match(text('#hint'), /^1から1000までの数値を入力してください。/);
    assert.match(text('#rules'), /^有効なルールのいずれかを満たすユーザーは/);
    assert.match(text('#count'), /^ユーザー/);
    assert.equal(text('#empty'), '除外リストにユーザーは追加されていません');
    assert.equal(text('#name'), 'Users');
    assert.equal(text('#delete'), '削除');
  });

  it('個人設定のインタラクション制限・コードレビューの制限も訳す', async () => {
    const translations = dict();
    const find = (start) => Object.keys(translations).find((key) => key.startsWith(start));
    const recent = find('Users that have recently created their account will be unable to interact with your');
    page = await loadPage({
      url: 'https://github.com/settings/interaction_limits', dict: translations,
      body: `<li class="Box-row"><div class="pr-2"><p id="recent" class="note"> ${recent} </p>
        <div class="d-flex"><span id="new"><svg></svg> New users </span></div></div>
        <summary id="enable" class="btn" aria-label="Enable interaction limit to existing users">Enable</summary>
        <summary id="prior" aria-label="Enable interaction limit to prior contributors">Enable</summary>
        <summary id="collab" aria-label="Enable interaction limit to repository collaborators">Enable</summary></li>`
    });
    assert.equal(text('#recent'), translations[recent]);
    assert.equal(text('#new'), '新規ユーザー');
    assert.equal(page.document.querySelector('#enable').getAttribute('aria-label'), 'インタラクションを既存ユーザーに限定');
    assert.equal(page.document.querySelector('#prior').getAttribute('aria-label'), 'インタラクションを過去のコントリビューターに限定');
    assert.equal(page.document.querySelector('#collab').getAttribute('aria-label'), 'インタラクションをリポジトリのコラボレーターに限定');
    page.close();

    const managed = find('Code review limits are currently managed');
    page = await loadPage({
      url: 'https://github.com/settings/code_review_limits', dict: translations,
      body: `<p id="managed"> ${managed} </p><p><button id="limit"> Limit reviews on all repositories </button></p>`
    });
    assert.equal(text('#managed'), translations[managed]);
    assert.equal(text('#limit'), 'すべてのリポジトリでレビューを制限');
  });

  it('文言の途中にチェックボックスがある要素は、文全体としては訳さない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings/code_review_limits',
      dict: { 'Limit to <strong>read</strong> access': '<strong>読み取り</strong>に制限' },
      body: '<label id="label">Limit to <input type="checkbox"><strong>read</strong> access</label>'
    });
    assert.equal(text('#label'), 'Limit to read access');
  });

  it('コードレビューの制限の説明文と、強調を含むチェックボックスのラベルを訳す', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings/code_review_limits', dict: dict(),
      body: `<p id="lead"> Restrict users who are permitted to approve or request changes on pull requests in this repository. </p>
        <label id="label">
          <input type="checkbox" id="box">
          Limit to users explicitly granted <strong>read</strong> or higher access
        </label>
        <p id="note" class="note"> When enabled, only users explicitly granted access to this repository will be able to submit pull request reviews that "approve" or "request changes". All users able to submit comment pull request reviews will continue to be able to do so. </p>`
    });
    assert.match(text('#lead'), /^このリポジトリのプルリクエストを承認/);
    assert.equal(text('#label'), '読み取り以上の権限を明示的に付与されたユーザーに制限');
    assert.equal(page.document.querySelector('#label strong').textContent, '読み取り');
    // チェックボックスは残り、文言との間の空白も詰まらない
    assert.match(page.document.querySelector('#box').nextSibling.data, /^\s+$/);
    assert.match(text('#note'), /^有効にすると/);
  });
});

describe('ステータスの設定ダイアログ', () => {
  it('固定の文言を訳し、選択肢の値・Organization名・設定済みのステータスは変えない', async () => {
    const { translations } = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, ''));
    page = await loadPage({
      url: 'https://github.com/octo', dict: translations,
      body: `<div role="dialog"><h1 id="title">Edit status</h1><form class="js-user-status-container">
          <h2 id="heading">What's happening</h2><input id="message" value="On vacation">
          <button type="button" id="chip"><span>On vacation</span></button><label id="busy">Busy</label>
          <select name="expires_at"><option value=" ">Never</option><option value="t1">In 30 minutes</option></select>
          <select name="organization_id"><option value=" ">Everyone</option><option value="1">Focusing</option></select>
        </form><button id="clear">Clear status</button></div>
        <nav><div class="user-status-message-wrapper" id="status"><div>On vacation</div></div></nav>`
    });
    assert.equal(page.text('#title'), 'ステータスを編集');
    assert.equal(page.text('#heading'), '今の状況');
    assert.equal(page.text('#chip'), '休暇中');
    assert.equal(page.text('#busy'), '取り込み中');
    assert.equal(page.text('#clear'), 'ステータスをクリア');
    const options = [...page.document.querySelectorAll('option')];
    assert.deepEqual(options.map((option) => option.textContent), ['なし', '30分後', '全員', 'Focusing']);
    assert.deepEqual(options.map((option) => option.value), [' ', 't1', ' ', '1']);
    assert.equal(page.document.querySelector('#message').value, 'On vacation');
    assert.equal(page.text('#status'), 'On vacation');
  });
});

describe('Webhookの編集画面', () => {
  it('ボタン・説明文・確認ダイアログを訳し、URLはそのまま残す', async () => {
    const { translations } = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, ''));
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings/hooks/1', dict: translations,
      body: `<dialog open><div class="Overlay-body" id="ssl"><x-banner><p>Banner</p></x-banner>
          SSL verification helps ensure that hook payloads are delivered to your URL endpoint securely, keeping your data away from prying eyes. Disabling this option is
          <strong>not recommended</strong>.</div></dialog>
        <span id="caption" class="FormControl-caption">We will deliver event details when this hook is triggered.</span>
        <button id="update"><span class="Button-label">Update webhook</span></button>
        <button id="delete"><span class="Button-label">Delete webhook</span></button>
        <dialog open><h1 id="title" class="Overlay-title">Delete webhook?</h1><div class="Overlay-body">
          <p id="warning">This action cannot be undone. Future events will no longer be delivered to this webhook <em>(https://example.com/hook)</em>.</p>
        </div><button id="yes"><span class="Button-label">Yes, delete webhook</span></button></dialog>`
    });
    assert.match(page.text('#ssl'), /このオプションの無効化は\s+推奨されません\./);
    assert.equal(page.text('#caption'), 'このフックがトリガーされると、イベントの詳細を配信します。');
    assert.equal(page.text('#update'), 'Webhookを更新');
    assert.equal(page.text('#delete'), 'Webhookを削除');
    assert.equal(page.text('#title'), 'Webhookを削除しますか？');
    assert.equal(page.text('#warning'),
      'この操作は元に戻せません。今後のイベントは次のWebhookに配信されなくなります (https://example.com/hook).');
    assert.equal(page.text('#yes'), 'はい、Webhookを削除します');
  });
});

describe('Wikiページの固定文言', () => {
  it('作成リンク・検索欄・見出しを同梱辞書で訳し、同じ文字列のページ名は訳さない', async () => {
    const { translations } = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, ''));
    page = await loadPage({
      url: 'https://github.com/octo/repo/wiki/Guide', dict: translations,
      body: `<a id="new" href="/octo/repo/wiki/_new"><span class="Button-label">New page</span></a>
        <a id="sidebar" href="/octo/repo/wiki/_new?wiki%5Bname%5D=_Sidebar">Add a custom sidebar</a>
        <a id="footer" href="/octo/repo/wiki/_new?wiki%5Bname%5D=_Footer">Add a custom footer</a>
        <input placeholder="Find a page or section…" aria-label="Find a page or section">
        <h3 id="clone">Clone this wiki locally</h3>
        <a id="page" href="/octo/repo/wiki/New-page">New page</a>`
    });
    assert.equal(page.text('#new'), '新しいページ');
    assert.equal(page.text('#sidebar'), 'カスタムサイドバーを追加');
    assert.equal(page.text('#footer'), 'カスタムフッターを追加');
    assert.equal(page.text('#clone'), 'このWikiをローカルにクローン');
    const input = page.document.querySelector('input');
    assert.equal(input.placeholder, 'ページまたはセクションを検索…');
    assert.equal(input.getAttribute('aria-label'), 'ページまたはセクションを検索');
    assert.equal(page.text('#page'), 'New page');
  });
});

describe('表示切り替え用のspanで分かれた文の翻訳', () => {
  const URL = 'https://github.com/settings/profile';
  const SWITCH_KEY = 'Switch <span>settings</span> context';
  const MARKDOWN_KEY = 'Markdown <span>is supported</span>';
  const button = (html) => `<button><span class="Button-label" id="label">${html}</span></button>`;
  const SWITCH_HTML = button('Switch <span class="d-none d-md-inline">settings </span>context');
  const MARKDOWN_HTML = button('Markdown<span class="hide-sm"> is supported</span>');

  it('文全体で訳し、spanの内側にあった空白を訳文に残さない', async () => {
    page = await loadPage({
      url: URL, body: SWITCH_HTML,
      dict: { settings: '設定', [SWITCH_KEY]: '<span>設定</span>コンテキストの切り替え' }
    });
    assert.equal(page.text('#label'), '設定コンテキストの切り替え');
    // 狭い画面で隠れるspanはそのまま残す
    assert.equal(page.text('#label > span.d-none'), '設定');
  });

  it('訳文に空白があれば、spanの前後の空白を保つ', async () => {
    page = await loadPage({
      url: URL, body: SWITCH_HTML, dict: { [SWITCH_KEY]: 'Kontext <span>der Einstellungen</span> wechseln' }
    });
    assert.equal(page.document.querySelector('#label').textContent, 'Kontext der Einstellungen wechseln');
  });

  it('spanの内側の先頭にある空白も、訳文に合わせる', async () => {
    page = await loadPage({
      url: URL, body: MARKDOWN_HTML, dict: { [MARKDOWN_KEY]: 'Markdown<span>記法に対応しています</span>' }
    });
    assert.equal(page.document.querySelector('#label').textContent, 'Markdown記法に対応しています');
  });

  it('spanの中だけが書き換えられたら、原文に戻して引き直す', async () => {
    page = await loadPage({
      url: URL, body: SWITCH_HTML,
      dict: { [SWITCH_KEY]: '<span>設定</span>コンテキストの切り替え', 'Switch <span>billing</span> context': '<span>請求</span>の切り替え' }
    });
    page.document.querySelector('#label > span').firstChild.nodeValue = 'billing ';
    await page.settle();
    assert.equal(page.text('#label'), '請求の切り替え');
  });

  it('hide-mdのspanでも訳し、訳文のspanが空なら外側にまとめる', async () => {
    page = await loadPage({
      url: URL, body: button('Save<span class="hide-md"> changes</span>'),
      dict: { Save: '保存', 'Save <span>changes</span>': '変更を保存<span></span>' }
    });
    const label = page.document.querySelector('#label');
    assert.equal(label.textContent, '変更を保存');
    assert.equal(label.querySelector('span').textContent, '');
    // あとから中だけが書き換えられたら、原文に戻して引き直す
    label.querySelector('span').firstChild.nodeValue = ' draft';
    await page.settle();
    assert.equal(label.textContent, '保存 draft');
  });

  it('spanの内側のtextareaを文に含めず、初期値も入力値も変えない', async () => {
    page = await loadPage({
      url: URL, body: '<nav>Save<span class="hide-sm"><textarea> changes</textarea></span></nav>',
      dict: { 'Save <span>changes</span>': '変更を保存<span></span>' }
    });
    const field = page.document.querySelector('textarea');
    assert.equal(field.defaultValue, ' changes');
    assert.equal(field.value, ' changes');
    assert.equal(page.text('nav'), 'Save changes');
  });

  it('span内のcodeにある空白は、単独のノードでも語と同じノードでも書き換えない', async () => {
    page = await loadPage({
      url: URL,
      body: '<button>Save<span class="hide-sm"><code> </code>changes</span></button>' +
        '<button>Save<span class="hide-sm"><code> changes</code></span></button>',
      dict: { 'Save <span>changes</span>': '保存<span>changes</span>' }
    });
    assert.deepEqual([...page.document.querySelectorAll('code')].map((el) => el.textContent), [' ', ' changes']);
  });

  it('クラスだけの変更で文全体の翻訳と個別訳を切り替え、再挿入時にも判定し直す', async () => {
    page = await loadPage({
      url: URL, body: button('Save<span class="hide-sm"> changes</span>'),
      dict: { Save: '保存', 'Save <span>changes</span>': '変更を保存<span></span>' }
    });
    const label = page.document.querySelector('#label');
    const span = label.querySelector('span');
    assert.equal(label.textContent, '変更を保存');
    span.className = 'name';
    await page.settle();
    assert.equal(label.textContent, '保存 changes');
    span.className = 'd-none d-lg-inline';
    await page.settle();
    assert.equal(label.textContent, '変更を保存');
    const parent = label.parentElement;
    label.remove();
    span.classList.remove('d-none');
    parent.append(label);
    await page.settle();
    assert.equal(label.textContent, '保存 changes');
  });

  it('span内の前後の空白が別ノードでも訳文に合わせ、対象外に戻ったら復元する', async () => {
    page = await loadPage({
      url: URL, body: button('Switch<span class="hide-sm"> <!-- -->settings<!-- --> </span>context'),
      dict: { [SWITCH_KEY]: '<span>設定</span>コンテキストの切り替え' }
    });
    const label = page.document.querySelector('#label');
    const span = label.querySelector('span');
    const { firstChild, lastChild } = span;
    assert.equal(label.textContent, '設定コンテキストの切り替え');
    span.className = 'name';
    await page.settle();
    assert.equal(label.textContent, 'Switch settings context');
    assert.equal(firstChild.nodeValue, ' ');
    assert.equal(lastChild.nodeValue, ' ');
  });

  it('spanの末尾の独立した空白を訳文と二重に書き込まない', async () => {
    page = await loadPage({
      url: URL, body: button('Switch <span class="d-none d-md-inline">settings<!-- --> </span>context'),
      dict: { [SWITCH_KEY]: 'Kontext <span>der Einstellungen</span> wechseln' }
    });
    assert.equal(page.document.querySelector('#label').textContent, 'Kontext der Einstellungen wechseln');
  });

  it('翻訳で空になったspanが除外対象になったら原文に戻し、解除時に訳し直す', async () => {
    page = await loadPage({
      url: URL, body: '<button>Save<span class="hide-sm"> changes</span></button>',
      dict: { Save: '保存', changes: '変更', 'Save <span>changes</span>': '変更を保存<span></span>' }
    });
    const span = page.document.querySelector('button > span');
    assert.equal(span.textContent, '');
    span.classList.add('markdown-title');
    await page.settle();
    assert.equal(span.textContent, ' changes');
    assert.equal(span.parentElement.textContent, '保存 changes');
    span.classList.remove('markdown-title');
    await page.settle();
    assert.equal(span.parentElement.textContent, '変更を保存');
    assert.equal(span.textContent, '');
  });

  it('span内の子要素の除外も反映し、ページ側で更新された値は復元しない', async () => {
    page = await loadPage({
      url: URL, body: button('Switch <span class="hide-sm"><b>settings </b></span>context'),
      dict: { [SWITCH_KEY]: '<span>設定</span>コンテキストの切り替え' }
    });
    const label = page.document.querySelector('#label');
    const inner = label.querySelector('b');
    inner.classList.add('markdown-title');
    await page.settle();
    assert.equal(label.textContent, 'Switch settings context');
    inner.classList.remove('markdown-title');
    await page.settle();
    assert.equal(label.textContent, '設定コンテキストの切り替え');
    inner.classList.add('markdown-title');
    inner.firstChild.nodeValue = 'new title ';
    await page.settle();
    assert.equal(label.textContent, 'Switch new title context');
  });

  it('表示切り替え用のspanが入れ子でも、内側の除外を外側の文に反映する', async () => {
    page = await loadPage({
      url: URL, body: '<nav><p>Save<span class="hide-sm" role="button"><span class="hide-md"> changes</span></span></p></nav>',
      dict: { 'Save <span>changes</span>': '変更を保存<span></span>' }
    });
    const inner = page.document.querySelector('.hide-md');
    assert.equal(inner.textContent, '');
    inner.classList.add('markdown-title');
    await page.settle();
    assert.equal(inner.textContent, ' changes');
    inner.classList.remove('markdown-title');
    await page.settle();
    assert.equal(page.text('p'), '変更を保存');
  });

  it('文頭・文末の空白を残し、隣接する要素と訳文が詰まらないようにする', async () => {
    const html = '<button><kbd>A</kbd><span>  Save<span class="hide-sm"> changes</span> </span><kbd>Ctrl+S</kbd></button>';
    page = await loadPage({ url: URL, body: html, dict: { 'Save <span>changes</span>': 'Guardar <span>cambios</span>' } });
    page.document.body.insertAdjacentHTML('beforeend', html);
    await page.settle();
    for (const el of page.document.querySelectorAll('button')) {
      assert.equal(el.textContent, 'A  Guardar cambios Ctrl+S');
      assert.equal(el.querySelector('.hide-sm').textContent, 'cambios');
    }
  });

  it('文頭・文末にある空白だけのノードと本文の末尾の空白を残す', async () => {
    page = await loadPage({
      url: URL, body: button(' <!-- -->Switch <span class="hide-sm">settings </span>context  '),
      dict: { [SWITCH_KEY]: '<span>設定</span>コンテキストの切り替え' }
    });
    assert.equal(page.document.querySelector('#label').textContent, ' 設定コンテキストの切り替え  ');
  });

  it('文末のspanの後ろに空ノードが追加されても、外端の空白を残す', async () => {
    page = await loadPage({
      url: URL, body: button('Save<span class="hide-sm"> changes <!-- --> </span>'),
      dict: { 'Save <span>changes</span>': 'Guardar <span>cambios</span>' }
    });
    const label = page.document.querySelector('#label');
    label.append(page.document.createTextNode(''));
    await page.settle();
    assert.equal(label.textContent, 'Guardar cambios  ');
  });

  for (const gap of ['', ' ']) {
    it(`隣接するspanの間の空白を訳文に合わせる（空白${gap ? 'あり' : 'なし'}）`, async () => {
      page = await loadPage({
        url: URL,
        body: '<p>Foo<span class="hide-sm"> bar </span><span class="hide-md">baz</span></p>' +
          '<p>Foo<span class="hide-sm"> bar<!-- --> </span><span class="hide-md"> <!-- -->baz</span></p>',
        dict: { 'Foo <span>bar</span> <span>baz</span>': `甲<span>乙</span>${gap}<span>丙</span>` }
      });
      for (const el of page.document.querySelectorAll('p')) assert.equal(el.textContent, `甲乙${gap}丙`);
    });
  }

  it('隣のstrongに残る空白とspanの区切りが重複しない', async () => {
    page = await loadPage({
      url: URL,
      body: '<p>Foo <span class="hide-sm">bar</span><strong> baz</strong></p>' +
        '<p>Foo <strong>bar </strong><span class="hide-sm">baz</span></p>',
      dict: {
        'Foo <span>bar</span> <strong>baz</strong>': 'A <span>B</span> <strong>C</strong>',
        'Foo <strong>bar</strong> <span>baz</span>': 'A <strong>B</strong> <span>C</span>'
      }
    });
    for (const el of page.document.querySelectorAll('p')) assert.equal(el.textContent, 'A B C');
  });

  it('画面幅で入れ替わるspanが並んでいても、それぞれを個別に訳す', async () => {
    page = await loadPage({
      url: URL, body: button('<span class="hide-md hide-lg hide-xl">Add files</span> <span class="hide-sm">Paste files</span>'),
      dict: { 'Add files': 'ファイルを追加', 'Paste files': 'ファイルを貼り付け' }
    });
    assert.equal(page.text('#label'), 'ファイルを追加 ファイルを貼り付け');
  });

  it('表示切り替え用でないspanは、文の一部として扱わない', async () => {
    page = await loadPage({
      url: URL, body: button('Switch <span class="name">settings </span>context'),
      dict: { [SWITCH_KEY]: '<span>設定</span>コンテキストの切り替え' }
    });
    assert.equal(page.text('#label'), 'Switch settings context');
  });

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}の同梱辞書で2つの文言が訳される`, async () => {
      const { translations } = JSON.parse(readRepoFile(`dictionaries/${code}.json`).replace(/^\s*\/\/.*$/gm, ''));
      page = await loadPage({ url: URL, body: SWITCH_HTML + MARKDOWN_HTML.replace('id="label"', 'id="markdown"'), dict: translations });
      const plain = (key) => translations[key].replace(/<\/?span>/g, '');
      assert.equal(page.document.querySelector('#label').textContent.trim(), plain(SWITCH_KEY));
      assert.equal(page.document.querySelector('#markdown').textContent.trim(), plain(MARKDOWN_KEY));
    });
  }
});

describe('隣り合うテキストノードに分かれた文言の翻訳', () => {
  const DISCUSSION_URL = 'https://github.com/octo/repo/discussions/1';
  const SPLIT_DICT = { Update: '更新', 'Update comment': 'コメントを更新' };

  // Reactは {"Update "}{"comment"} のように、1つの要素の中にテキストノードを分けて作る。
  // HTMLの文字列からは作れないため、DOM APIでテキストノードを並べたボタンを追加する
  async function addSplitButton(parts, { editable = false, tag = 'span', after = null } = {}) {
    const button = page.document.createElement('button');
    const label = page.document.createElement(tag);
    label.id = 'label';
    if (tag === 'span') label.className = 'Button-label';
    if (tag === 'a') label.setAttribute('href', 'https://docs.github.com/x');
    for (const part of parts) label.append(page.document.createTextNode(part));
    button.append(label);
    if (after !== null) button.append(page.document.createTextNode(after));
    const host = page.document.querySelector('#host');
    if (editable) host.setAttribute('contenteditable', 'true');
    host.append(button);
    await page.settle();
    return label;
  }

  it('分かれたテキストノードをつなげた文言で辞書を引き、片方だけを訳さない', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment']);
    assert.equal(label.textContent, 'コメントを更新');
    // 要素の構造は変えず、既存のテキストノードに書き込む
    assert.equal(label.childNodes.length, 2);
    assert.equal(label.childNodes[1].nodeValue, '');
  });

  it('ルールセットのメニューの項目を、同梱辞書で文全体として訳す', async () => {
    const { translations } = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, ''));
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings/rules/1', dict: translations, body: '<ul role="menu" id="menu"></ul>'
    });
    const menu = page.document.querySelector('#menu');
    for (const verb of ['Export ', 'Delete ']) {
      const item = page.document.createElement('li');
      item.setAttribute('role', 'menuitem');
      const label = page.document.createElement('span');
      label.append(verb, 'ruleset');
      item.append(label);
      menu.append(item);
    }
    await page.settle();
    assert.deepEqual([...menu.children].map((item) => item.textContent), ['ルールセットをエクスポート', 'ルールセットを削除']);
  });

  it('PR画面のレビュー送信ボタンを、同梱辞書で文全体として訳す', async () => {
    const { translations } = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, ''));
    page = await loadPage({
      url: 'https://github.com/octo/repo/pull/1', dict: translations,
      body: '<button><span class="submitTextFull__VMPyTh" id="full">Submit <!-- -->review</span>' +
        '<span class="submitTextShort__ip2yEj" id="short">Review</span></button>'
    });
    assert.equal(page.text('#full'), 'レビューを送信');
    assert.equal(page.text('#short'), 'レビュー');
  });

  it('ブランチ選択メニューの検索欄と一番下のリンクを、同梱辞書で文全体として訳す', async () => {
    const { translations } = JSON.parse(readRepoFile('dictionaries/ja.json').replace(/^\s*\/\/.*$/gm, ''));
    const link = (ref) => `<ul><li><a role="link" href="/octo/repo/${ref}"><span class="prc-ActionList-ItemLabel-81ohH">` +
      `<div id="${ref}">View all <!-- -->${ref}</div></span></a></li></ul>`;
    page = await loadPage({
      url: 'https://github.com/octo/repo', dict: translations,
      body: `<div role="dialog"><input aria-label="Filter branches" placeholder="Find or create a branch...">${link('branches')}${link('tags')}</div>`
    });
    assert.equal(page.text('#branches'), 'すべてのブランチを表示');
    assert.equal(page.text('#tags'), 'すべてのタグを表示');
    assert.equal(page.document.querySelector('input').placeholder, 'ブランチを検索または作成...');
  });

  it('つなげた文言が辞書になければ、これまでどおりテキストノードごとに訳す', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update', ' ', 'discussion']);
    assert.equal(label.textContent, '更新 discussion');
  });

  it('空白だけのテキストノードは数えず、文言が1つならそのテキストノードを訳す', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['  ', 'Update', ' ']);
    assert.equal(label.textContent, '  更新 ');
  });

  it('編集できる領域の中では、つなげた文言が辞書と一致しても訳さない', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment'], { editable: true });
    assert.equal(label.textContent, 'Update comment');
  });

  it('一部のノードだけが書き換えられたら、残りのノードの原文と合わせて引き直す', async () => {
    page = await loadPage({
      url: DISCUSSION_URL,
      dict: { ...SPLIT_DICT, 'Update discussion': 'ディスカッションを更新' },
      body: '<div id="host"></div>'
    });
    const label = await addSplitButton(['Update ', 'discussion']);
    assert.equal(label.textContent, 'ディスカッションを更新');
    // Reactは変わったノードだけを書き換える
    label.childNodes[1].nodeValue = 'comment';
    await page.settle();
    assert.equal(label.textContent, 'コメントを更新');
  });

  it('一部が書き換えられて文全体が辞書になくなったら、原文に戻してノードごとに訳す', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment']);
    assert.equal(label.textContent, 'コメントを更新');
    label.childNodes[1].nodeValue = 'release notes';
    await page.settle();
    assert.equal(label.textContent, '更新 release notes');
  });

  for (const change of ['削除', '空文字への変更', '空ノードへの差し替え']) {
    it(`訳文をまとめて後半が空になったあと、後半の${change}を反映する`, async () => {
      page = await loadPage({
        url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>'
      });
      const label = await addSplitButton(['Update ', 'comment']);
      if (change === '削除') label.lastChild.remove();
      else if (change === '空ノードへの差し替え') label.lastChild.replaceWith(page.document.createTextNode(''));
      else label.lastChild.data = '';
      await page.settle();
      assert.equal(label.textContent, '更新 ');
    });
  }

  it('余分なノードを削除して初めて全文が一致したときも訳す', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment', ' extra']);
    assert.equal(label.textContent, '更新 comment extra');
    label.lastChild.remove();
    await page.settle();
    assert.equal(label.textContent, 'コメントを更新');
  });

  for (const target of ['div', 'code']) {
    it(`翻訳対象外の<${target}>へ移したノードは原文に戻し、移動先を翻訳しない`, async () => {
      page = await loadPage({
        url: DISCUSSION_URL, dict: { ...SPLIT_DICT, comment: 'コメント' },
        body: `<${target} id="outside">Update </${target}><div id="host"></div>`
      });
      const label = await addSplitButton(['Update ', 'comment']);
      const outside = page.document.querySelector('#outside');
      outside.append(label.lastChild);
      await page.settle();
      assert.equal(label.textContent, '更新 ');
      assert.equal(outside.textContent, 'Update comment');
    });
  }

  it('取り外したノードを後から走査対象外に追加しても原文が戻る', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment']);
    const moved = label.lastChild;
    moved.remove();
    await page.settle();
    page.document.querySelector('#host').append(moved);
    await page.settle();
    assert.equal(moved.data, 'comment');
  });

  it('取り外したノードを後から要素に包んでcodeに追加しても原文が戻る', async () => {
    page = await loadPage({
      url: DISCUSSION_URL, dict: { ...SPLIT_DICT, comment: 'コメント' },
      body: '<div id="host"></div><code></code>'
    });
    const label = await addSplitButton(['Update ', 'comment']);
    const moved = label.lastChild;
    moved.remove();
    await page.settle();
    const wrapper = page.document.createElement('span');
    wrapper.append(moved);
    page.document.querySelector('code').append(wrapper);
    await page.settle();
    assert.equal(page.text('code'), 'comment');
    assert.equal(label.textContent, '更新 ');
  });

  it('移動先でページが書き換えたテキストは元の文言に戻さない', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment']);
    const moved = label.lastChild;
    page.document.querySelector('#host').append(moved);
    moved.data = 'Update';
    await page.settle();
    assert.equal(moved.data, 'Update');
  });

  it('翻訳対象外のcodeを挿入したら外側だけを引き直し、取り除いたら全文で訳す', async () => {
    page = await loadPage({
      url: DISCUSSION_URL, dict: { ...SPLIT_DICT, new: '新規' }, body: '<div id="host"></div>'
    });
    const label = await addSplitButton(['Update ', 'comment']);
    const code = page.document.createElement('code');
    code.textContent = 'new ';
    label.lastChild.before(code);
    await page.settle();
    assert.equal(label.innerHTML, '更新 <code>new </code>comment');
    code.remove();
    await page.settle();
    assert.equal(label.textContent, 'コメントを更新');
  });

  for (const destinationFirst of [false, true]) {
    it(`空にしたノードを別のボタンに移すと原文が戻る（移動先を先に走査: ${destinationFirst}）`, async () => {
      page = await loadPage({
        url: DISCUSSION_URL, dict: SPLIT_DICT,
        body: '<button id="another"></button><div id="host"></div>'
      });
      const label = await addSplitButton(['Update ', 'comment']);
      const another = page.document.querySelector('#another');
      if (destinationFirst) another.append(' ');
      const moved = label.lastChild;
      another.append(moved);
      await page.settle();
      assert.equal(label.textContent, '更新 ');
      assert.equal(moved.data, 'comment');
      assert.equal(another.textContent.trim(), 'comment');
    });
  }

  it('リンク内だけが削除された場合に外側の訳文を戻す', async () => {
    const raw = readRepoFile('dictionaries/ja.json');
    page = await loadPage({
      url: DISCUSSION_URL, settings: { language: 'ja' },
      body: '<button>Learn more about <a href="https://docs.github.com/x">importing git repositories</a>.</button>',
      fetchImpl: async () => ({ ok: true, text: async () => raw })
    });
    assert.equal(page.text('button'), 'Gitリポジトリのインポートについて詳しく見る。');
    const link = page.document.querySelector('a');
    link.replaceChildren();
    await page.settle();
    assert.equal(page.text('button'), 'Learn more about .');
  });

  it('改行の挿入で個別翻訳に戻り、改行を削除すると再び全文で訳す', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment']);
    const br = page.document.createElement('br');
    label.lastChild.before(br);
    await page.settle();
    assert.equal(label.innerHTML, '更新 <br>comment');
    br.remove();
    await page.settle();
    assert.equal(label.textContent, 'コメントを更新');
  });

  it('前半だけが先に訳されても、後半の追加時に空白を含む原文で引き直す', async () => {
    page = await loadPage({
      url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>'
    });
    const label = await addSplitButton(['  Update ']);
    assert.equal(label.textContent, '  更新 ');
    label.append('comment ');
    await page.settle();
    assert.equal(label.textContent, '  コメントを更新 ');
    label.lastChild.remove();
    await page.settle();
    assert.equal(label.textContent, '  更新 ');
  });

  it('削除後に残った文言が辞書にないときは原文に戻す', async () => {
    page = await loadPage({
      url: DISCUSSION_URL, dict: { 'Update comment': 'コメントを更新' },
      body: '<div id="host"></div>'
    });
    const label = await addSplitButton(['Update ', 'comment']);
    label.lastChild.remove();
    await page.settle();
    assert.equal(label.textContent, 'Update ');
  });

  it('後から全文が「英語のまま表示」に一致したら個別訳を戻す', async () => {
    page = await loadPage({
      url: DISCUSSION_URL, dict: { ...SPLIT_DICT, 'Update comment': 'Update comment' },
      body: '<div id="host"></div>'
    });
    const label = await addSplitButton(['Update ']);
    label.append('comment');
    await page.settle();
    assert.equal(label.textContent, 'Update comment');
  });

  for (const change of ['変更', '削除']) {
    it(`英語のまま表示した文の後半を${change}したら、前半の個別翻訳に戻る`, async () => {
      page = await loadPage({
        url: DISCUSSION_URL, dict: { ...SPLIT_DICT, 'Update comment': 'Update comment' },
        body: '<div id="host"></div>'
      });
      const label = await addSplitButton(['Update ', 'comment']);
      assert.equal(label.textContent, 'Update comment');
      if (change === '削除') label.lastChild.remove();
      else label.lastChild.data = 'other';
      await page.settle();
      assert.equal(label.textContent, change === '削除' ? '更新 ' : '更新 other');
    });
  }

  it('同じ訳文のノードに差し替えたあとも、部分更新で原文を復元する', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment']);
    label.firstChild.replaceWith(label.firstChild.data);
    await page.settle();
    assert.equal(label.textContent, 'コメントを更新');
    label.lastChild.data = 'other';
    await page.settle();
    assert.equal(label.textContent, '更新 other');
  });

  for (const keepEnglish of [false, true]) {
    it(`リンク内だけの更新でも外側の個別翻訳に戻る（英語のまま表示: ${keepEnglish}）`, async () => {
      const key = 'Update <a>comment</a>';
      page = await loadPage({
        url: DISCUSSION_URL,
        dict: { Update: '更新', [key]: keepEnglish ? key : '更新 <a>コメント</a>' },
        body: '<button>Update <a href="https://docs.github.com/x">comment</a></button>'
      });
      assert.equal(page.text('button'), keepEnglish ? 'Update comment' : '更新 コメント');
      const link = page.document.querySelector('a');
      link.firstChild.data = 'other';
      await page.settle();
      assert.equal(page.text('button'), '更新 other');
      assert.equal(link.getAttribute('href'), 'https://docs.github.com/x');
    });
  }

  for (const [tag, inner] of [
    ['a', '<span>comment</span>'],
    ['a', '<span aria-label="label">comment</span>'],
    ['code', '<span>comment</span>']
  ]) {
    it(`<${tag}>内の${inner}を更新すると個別翻訳に戻り、再一致すれば全文で処理する`, async () => {
      const key = `Update <${tag}>comment</${tag}>`;
      const href = tag === 'a' ? ' href="https://docs.github.com/x"' : '';
      page = await loadPage({
        url: DISCUSSION_URL, dict: { Update: '更新', [key]: key },
        body: `<button>Update <${tag}${href}>${inner}</${tag}></button>`
      });
      assert.equal(page.text('button'), 'Update comment');
      const text = page.document.querySelector('span').firstChild;
      text.data = 'other';
      await page.settle();
      assert.equal(page.text('button'), '更新 other');
      text.data = 'comment';
      await page.settle();
      assert.equal(page.text('button'), 'Update comment');
    });
  }

  it('リンクの前の文言が削除されたら、リンク内のspanだけでも個別翻訳に戻る', async () => {
    page = await loadPage({
      url: DISCUSSION_URL, dict: { comment: 'コメント', 'Update <a>comment</a>': '更新 <a>対象コメント</a>' },
      body: '<button>Update <a href="https://docs.github.com/x"><span>comment</span></a></button>'
    });
    assert.equal(page.text('button'), '更新 対象コメント');
    page.document.querySelector('button').firstChild.remove();
    await page.settle();
    assert.equal(page.text('button'), 'コメント');
  });

  it('個別翻訳に戻ったあとも、後半の変更で再び全文を訳せる', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment'], { tag: 'a' });
    label.lastChild.data = 'other';
    await page.settle();
    assert.equal(label.textContent, '更新 other');
    label.lastChild.data = 'comment';
    await page.settle();
    assert.equal(label.textContent, 'コメントを更新');
  });

  for (const tag of ['a', 'strong']) {
    it(`<${tag}>の中で隣り合うテキストノードも文全体で訳す`, async () => {
      page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
      const label = await addSplitButton(['Update ', 'comment'], { tag });
      assert.equal(label.textContent, 'コメントを更新');
    });
  }

  it('リンク内でまとめた訳文を外側の文の原文として引き直さない', async () => {
    page = await loadPage({
      url: DISCUSSION_URL,
      dict: { Update: '更新', 'Update comment': 'Star', 'Click <a>Star</a>': 'クリック <a>スター</a>' },
      body: '<button>Click <a href="https://docs.github.com/x"></a></button>'
    });
    const link = page.document.querySelector('a');
    link.append('Update ', 'comment');
    await page.settle();
    assert.equal(page.text('button'), 'Click Star');
    link.parentElement.append(' ');
    await page.settle();
    assert.equal(page.text('button'), 'Click Star ');
    link.lastChild.data = 'other';
    await page.settle();
    assert.equal(page.text('button'), 'Click 更新 other ');
  });

  it('原文の前後の空白を残し、隣の文字と詰めない', async () => {
    page = await loadPage({ url: DISCUSSION_URL, dict: SPLIT_DICT, body: '<div id="host"></div>' });
    const label = await addSplitButton(['Update ', 'comment '], { after: 'next' });
    assert.equal(label.parentElement.textContent, 'コメントを更新 next');
  });
});

describe('日付表示（relative-time）', () => {
  it('lang属性に翻訳先の言語を設定し、未指定のprefixを空にする', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<relative-time id="a" datetime="2026-09-09T00:00:00Z"></relative-time><relative-time id="b" prefix="" datetime="2026-09-09T00:00:00Z"></relative-time><relative-time id="c" prefix="since" datetime="2026-09-09T00:00:00Z"></relative-time>'
    });
    const el = (id) => page.document.querySelector(id);
    assert.equal(el('#a').getAttribute('lang'), 'ja');
    assert.equal(el('#a').getAttribute('prefix'), '');
    // GitHubが明示したprefixは変更しない
    assert.equal(el('#c').getAttribute('prefix'), 'since');
    assert.equal(el('#b').getAttribute('lang'), 'ja');
  });

  it('設定で選んだ言語コードをそのまま使う', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { language: 'zh-CN' },
      body: '<relative-time id="a" datetime="2026-09-09T00:00:00Z"></relative-time>'
    });
    assert.equal(page.document.querySelector('#a').getAttribute('lang'), 'zh-CN');
  });

  it('後から追加された要素は、ユーザー作成コンテンツへのリンク内でも処理する', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<div id="d"></div>' });
    page.document.querySelector('#d').innerHTML =
      '<a href="/octo/repo/issues/1">Code <relative-time id="a" datetime="2026-09-09T00:00:00Z"></relative-time></a>';
    await page.settle();
    assert.equal(page.document.querySelector('#a').getAttribute('lang'), 'ja');
    // リンク文言自体は従来どおり翻訳しない
    assert.equal(page.document.querySelector('#d a').firstChild.nodeValue, 'Code ');
  });

  it('hydration前のreact-partial内は触らず、loaded付与後に処理する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      body: '<react-partial id="rp"><relative-time id="a" datetime="2026-09-09T00:00:00Z"></relative-time></react-partial>'
    });
    assert.equal(page.document.querySelector('#a').hasAttribute('lang'), false);

    page.document.querySelector('#rp').classList.add('loaded');
    await page.settle();
    assert.equal(page.document.querySelector('#a').getAttribute('lang'), 'ja');
  });

  it('拡張が無効の場合は変更しない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { enabled: false },
      body: '<relative-time id="a" datetime="2026-09-09T00:00:00Z"></relative-time>'
    });
    assert.equal(page.document.querySelector('#a').hasAttribute('lang'), false);
  });

  describe('narrowで符号だけになる表示（format="micro"）', () => {
    // 実際の要素と同じく、表示文字列をShadow DOMの<span part="root">に書き、
    // relative-time-updatedイベント（bubbles・composed）を発火する
    function render(el, text) {
      const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
      root.innerHTML = `<span part="root">${text}</span>`;
      el.dispatchEvent(new page.window.Event('relative-time-updated', { bubbles: true, composed: true }));
      return root.querySelector('span').textContent;
    }

    const BODY = '<relative-time id="a" format="micro" tense="past" datetime="2026-09-09T00:00:00Z"></relative-time>';

    it('フランス語は"-3 sem."を"il y a 3 sem."に、未来の"+3 sem."を"dans 3 sem."にする', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, settings: { language: 'fr' }, body: BODY });
      const el = page.document.querySelector('#a');
      assert.equal(render(el, '-3 sem.'), 'il y a 3 sem.');
      // shortの"h"・"j"の前はIntlの出力どおりノーブレークスペースになる
      assert.equal(render(el, '-8 h'), 'il y a 8\u00a0h');
      assert.equal(render(el, '+3 sem.'), 'dans 3 sem.');
    });

    it('ロシア語は"-3 нед."を"3 нед. назад"にする', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, settings: { language: 'ru' }, body: BODY });
      const el = page.document.querySelector('#a');
      assert.equal(render(el, '-3 нед.'), '3 нед. назад');
      assert.equal(render(el, '-5 ч'), '5 ч назад');
    });

    it('narrowで符号が付かない言語の表示は変更しない', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, settings: { language: 'de' }, body: BODY });
      assert.equal(render(page.document.querySelector('#a'), 'vor 3 Wo.'), 'vor 3 Wo.');
    });

    it('narrowの書式と一致しない文字列（絶対日付等）は変更しない', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, settings: { language: 'fr' }, body: BODY });
      const el = page.document.querySelector('#a');
      assert.equal(render(el, '9 sept.'), '9 sept.');
      assert.equal(render(el, '-3 semaines'), '-3 semaines');
    });

    it('lang属性が翻訳先の言語でない要素は変更しない', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, settings: { language: 'fr' }, body: BODY });
      const el = page.document.querySelector('#a');
      el.setAttribute('lang', 'ru');
      assert.equal(render(el, '-3 sem.'), '-3 sem.');
    });

    it('表示済みの要素が後から追加された場合も置き換える', async () => {
      page = await loadPage({ url: REPO_URL, dict: DICT, settings: { language: 'fr' }, body: '<div id="d"></div>' });
      const el = page.document.createElement('relative-time');
      el.setAttribute('lang', 'fr');
      el.attachShadow({ mode: 'open' }).innerHTML = '<span part="root">-2 j</span>';
      page.document.querySelector('#d').append(el);
      await page.settle();
      assert.equal(el.shadowRoot.textContent, 'il y a 2\u00a0j');
    });
  });
});
