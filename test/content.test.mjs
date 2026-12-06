// content.jsの翻訳挙動（完全一致・属性・スコープ・設定・動的DOM）のテスト
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, readRepoFile } from './helpers.mjs';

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

    // 未確認の画面（例: People）はpを許可しない
    page = await loadPage({ url: 'https://github.com/organizations/acme/settings/people', dict: DICT, body: '<p id="p">Name</p>' });
    assert.equal(page.text('#p'), 'Name');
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
      page = await loadPage({
        url,
        dict: DICT,
        body: `<span id="old" class="${oldClass}">Name</span><span id="new" class="${newClass}">Name</span><span id="plain">Name</span>`
      });
      assert.equal(page.text('#old'), '名前');
      assert.equal(page.text('#new'), '名前');
      assert.equal(page.text('#plain'), 'Name');
    });
  }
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

  it('原文のツールチップ表示は既定でOFFで、title属性を付けない', async () => {
    page = await loadPage({ url: REPO_URL, dict: DICT, body: '<button id="b">Code</button>' });
    assert.equal(page.text('#b'), 'コード');
    assert.equal(page.document.querySelector('#b').hasAttribute('title'), false);
  });

  it('原文のツールチップ表示をONにすると、翻訳した要素のtitleに正規化した原文を入れる', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { showOriginalOnHover: true },
      body: '<button id="b">\n  Pull\n  requests\n</button><input id="s" type="submit" value="Save changes"><button id="x">Other</button>'
    });
    assert.equal(page.document.querySelector('#b').getAttribute('title'), 'Pull requests');
    assert.equal(page.document.querySelector('#s').getAttribute('title'), 'Save changes');
    // 翻訳しなかった要素には付けない
    assert.equal(page.document.querySelector('#x').hasAttribute('title'), false);
  });

  it('原文のツールチップ表示で、GitHub自身のtitleは上書きしない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { showOriginalOnHover: true },
      body: '<button id="b" title="Original title">Code</button>'
    });
    assert.equal(page.text('#b'), 'コード');
    assert.equal(page.document.querySelector('#b').getAttribute('title'), 'Original title');
  });

  it('原文のツールチップ表示で、自己マッピング（表示が変わらない訳）にはtitleを付けない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: { Wiki: 'Wiki' },
      settings: { showOriginalOnHover: true },
      body: '<button id="b">Wiki</button>'
    });
    assert.equal(page.document.querySelector('#b').hasAttribute('title'), false);
  });

  it('原文のツールチップ表示で、インライン要素を含む文はタグを除いた原文を表示する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings',
      dict: { 'Read the <a>guide</a> first.': '先に<a>ガイド</a>を読んでください。' },
      settings: { showOriginalOnHover: true },
      body: '<p id="p">Read the <a href="https://docs.github.com/x">guide</a> first.</p>'
    });
    assert.equal(page.text('#p'), '先にガイドを読んでください。');
    assert.equal(page.document.querySelector('#p').getAttribute('title'), 'Read the guide first.');
  });

  it('原文のツールチップ表示で、表示が別の訳に変わったら現在の原文だけを表示する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: { ...DICT, Issues: 'イシュー' },
      settings: { showOriginalOnHover: true },
      body: '<button id="b">Code</button>'
    });
    const button = page.document.querySelector('#b');
    assert.equal(button.getAttribute('title'), 'Code');

    // 同じテキストノードの書き換え
    button.firstChild.nodeValue = 'Issues';
    await page.settle();
    assert.equal(page.text('#b'), 'イシュー');
    assert.equal(button.getAttribute('title'), 'Issues');

    // テキストノードの差し替え
    button.textContent = 'Settings';
    await page.settle();
    assert.equal(page.text('#b'), '設定');
    assert.equal(button.getAttribute('title'), 'Settings');
  });

  it('原文のツールチップ表示で、辞書にない文言に書き換わったら古い原文のtitleを削除する', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { showOriginalOnHover: true },
      body: '<button id="a">Code</button><button id="b">Star</button><button id="c"><span>Settings</span></button>'
    });
    const [a, b, c] = ['#a', '#b', '#c'].map((selector) => page.document.querySelector(selector));
    assert.equal(a.getAttribute('title'), 'Code');
    assert.equal(b.getAttribute('title'), 'Star');
    assert.equal(c.querySelector('span').getAttribute('title'), 'Settings');

    // テキストノードの書き換え（characterData）
    a.firstChild.nodeValue = 'Unknown';
    // テキストノードの差し替え（childList）
    b.textContent = 'Unknown';
    // 子ノードの削除だけ（childList）
    c.querySelector('span').firstChild.remove();
    await page.settle();
    assert.equal(a.hasAttribute('title'), false);
    assert.equal(b.hasAttribute('title'), false);
    assert.equal(c.querySelector('span').hasAttribute('title'), false);
  });

  it('原文のツールチップ表示で、インライン要素内の文言が変わったら文全体の原文を削除する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings',
      dict: { 'Read the <a>guide</a> first.': '先に<a>ガイド</a>を読んでください。' },
      settings: { showOriginalOnHover: true },
      body: '<p id="p">Read the <a href="https://docs.github.com/x">guide</a> first.</p>'
    });
    const p = page.document.querySelector('#p');
    assert.equal(p.getAttribute('title'), 'Read the guide first.');

    p.querySelector('a').firstChild.nodeValue = 'manual';
    await page.settle();
    assert.equal(p.hasAttribute('title'), false);
  });

  it('原文のツールチップ表示で、入れ子のインライン要素内の文言が変わっても文全体の原文を削除する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/settings',
      dict: { 'Read the <a>guide</a> first.': '先に<a>ガイド</a>を読んでください。' },
      settings: { showOriginalOnHover: true },
      body: '<p id="p">Read the <a href="https://docs.github.com/x"><span>guide</span></a> first.</p>'
    });
    const p = page.document.querySelector('#p');
    assert.equal(page.text('#p'), '先にガイドを読んでください。');
    assert.equal(p.getAttribute('title'), 'Read the guide first.');

    p.querySelector('span').firstChild.nodeValue = 'manual';
    await page.settle();
    assert.equal(p.hasAttribute('title'), false);
  });

  it('原文のツールチップ表示で、記録済みの要素にページがtitleを付けたら削除しない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { showOriginalOnHover: true },
      body: '<button id="b">Code</button>'
    });
    const button = page.document.querySelector('#b');
    button.setAttribute('title', 'Page title');
    button.textContent = 'Unknown';
    await page.settle();
    assert.equal(button.getAttribute('title'), 'Page title');
  });

  it('原文のツールチップ表示で、拡張がtitleを付けたあとにページが設定したtitleは上書きしない', async () => {
    page = await loadPage({
      url: REPO_URL,
      dict: DICT,
      settings: { showOriginalOnHover: true },
      body: '<button id="b">Code</button>'
    });
    const button = page.document.querySelector('#b');
    assert.equal(button.getAttribute('title'), 'Code');

    button.setAttribute('title', 'Page title');
    button.textContent = 'Star';
    await page.settle();
    assert.equal(page.text('#b'), 'スター');
    assert.equal(button.getAttribute('title'), 'Page title');
  });

  it('原文のツールチップ表示で、翻訳したplaceholderの原文を表示する', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo/issues',
      dict: DICT,
      settings: { showOriginalOnHover: true },
      body: '<input id="i" placeholder="Description">'
    });
    const input = page.document.querySelector('#i');
    assert.equal(input.getAttribute('placeholder'), '説明');
    assert.equal(input.getAttribute('title'), 'Description');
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
});
