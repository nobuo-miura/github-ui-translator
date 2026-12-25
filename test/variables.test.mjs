// {user}などの変数入りのキーで、名前を含む文を訳す処理のテスト
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { variableErrors } from '../scripts/variables.mjs';
import { loadPage, readRepoFile, stripTags } from './helpers.mjs';

const ADMIN_URL = 'https://github.com/settings/admin';
const bundled = (code) => JSON.parse(readRepoFile(`dictionaries/${code}.json`).replace(/^\s*\/\/.*$/gm, '')).translations;
// タグと空白を除いて比べる。原文の改行やインデントは、訳しても残ることがあるため
const flat = (text) => stripTags(text).replace(/\s+/g, '');

let page;
afterEach(() => page?.close());

describe('変数入りのキーの翻訳', () => {
  const DICT = {
    'Export data for <strong>@{user}</strong>. Done.': '<strong>@{user}</strong> のデータを書き出します。',
    'Invite {user} to {owner}/{repo}': '{owner}/{repo} に {user} を招待',
    '{user} follows {user}': '{user} は自分をフォロー',
    '{user} follows {user2}': '{user} は {user2} をフォロー',
    'Invite everyone': '全員を招待'
  };
  const load = (body, options = {}) => loadPage({ url: ADMIN_URL, dict: DICT, body, ...options });

  it('タグの中の名前を残して文全体を訳し、要素は作り直さない', async () => {
    page = await load('<p id="p">\n  Export data for <strong id="name">@octo-cat</strong>. Done.\n</p>');
    assert.equal(page.document.querySelector('#p').textContent.trim(), '@octo-cat のデータを書き出します。');
    assert.equal(page.text('#name'), '@octo-cat');
  });

  it('地の文の名前は、訳文の語順に合わせて動かす', async () => {
    page = await load('<p id="p">Invite octocat to github/docs.github.com</p>');
    assert.equal(page.text('#p'), 'github/docs.github.com に octocat を招待');
  });

  it('属性値の中の名前も扱う', async () => {
    page = await load('<button id="b" aria-label="Invite octocat to github/docs"></button>');
    assert.equal(page.document.querySelector('#b').getAttribute('aria-label'), 'github/docs に octocat を招待');
  });

  it('名前に使えない文字を含む文や、前後に別の文言がある文は訳さない', async () => {
    page = await load(`<p id="a">Export data for <strong>@some free text</strong>. Done.</p>
      <p id="b">Please Invite octocat to github/docs</p><p id="c">Invite octo.cat to github/docs</p>`);
    assert.equal(page.text('#a'), 'Export data for @some free text. Done.');
    assert.equal(page.text('#b'), 'Please Invite octocat to github/docs');
    assert.equal(page.text('#c'), 'Invite octo.cat to github/docs');
  });

  it('同じ変数は同じ名前にだけ一致し、番号付きの変数は別の名前に使える', async () => {
    page = await load('<p id="a">octocat follows octocat</p><p id="b">octocat follows hubot</p>');
    assert.equal(page.text('#a'), 'octocat は自分をフォロー');
    assert.equal(page.text('#b'), 'octocat は hubot をフォロー');
  });

  it('ユーザーの内容など除外対象の中では訳さない', async () => {
    page = await load('<div class="markdown-body"><p id="p">Invite octocat to github/docs</p></div>');
    assert.equal(page.text('#p'), 'Invite octocat to github/docs');
  });

  it('後から名前が変わったら、新しい名前で訳し直す', async () => {
    page = await load('<p id="p">Export data for <strong id="name">@octocat</strong>. Done.</p>');
    page.document.querySelector('#name').textContent = '@hubot';
    await page.settle();
    assert.equal(page.text('#p'), '@hubot のデータを書き出します。');
  });
});

describe('アカウント設定（/settings/admin）の名前を含む文', () => {
  // 実際のページと同じ改行・要素の並び
  const BODY = `<main><p id="patreon">
      Connect a Patreon account for <strong>@octocat</strong> to sponsor maintainers with.
      Get recognition on GitHub for sponsorships made on Patreon when the sponsored person has linked Patreon and GitHub, too, and has a public GitHub Sponsors profile.
    </p>
    <p id="export">
      Export all repositories and profile metadata for <strong>@octocat</strong>. Exports will be available for 7 days.
    </p>
    <p id="successor">
  By clicking "Add Successor" below, I acknowledge that I am the owner of the @octocat account, and am authorizing GitHub to transfer content within that account to my GitHub Successor, <span class="js-designated-user wb-break-word" data-autocomplete-text="designated below">designated below</span>, in the event
  of my death. I understand that this appointment of a successor does not override legally binding next-of-kin rules or estate laws of any relevant jurisdiction, and does not create a binding will.
  <a class="Link--inTextBlock" href="https://docs.github.com/x">
    Learn more about account successors.
  </a>
</p></main>`;

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 3つの文を訳し、選んだ後継者の名前にも追従する`, async () => {
      const dict = bundled(code);
      page = await loadPage({ url: ADMIN_URL, dict, body: BODY, settings: { language: code } });
      // リンクの内側にある原文の改行は残るので、空白を除いて比べる
      const shown = (id) => page.document.querySelector(id).textContent.replace(/\s+/g, '');
      const expected = (start, successor) => {
        const [, translation] = Object.entries(dict).find(([key]) => key.startsWith(start) && (!successor || key.includes(`<span>${successor}<`)));
        return stripTags(translation).replaceAll('{user}', 'octocat').replaceAll('{user2}', 'hubot').replace(/\s+/g, '');
      };
      assert.equal(shown('#patreon'), expected('Connect a Patreon account for <strong>@{user}</strong> to sponsor maintainers with.'));
      assert.equal(shown('#export'), expected('Export all repositories and profile metadata for'));
      assert.equal(shown('#successor'), expected('By clicking "Add Successor"', 'designated below'));

      // GitHubは後継者を選ぶとspanの文字を "@名前" に、選択を外すとdata属性の文言に書き換える
      const span = page.document.querySelector('.js-designated-user');
      span.textContent = '@hubot';
      await page.settle();
      assert.equal(shown('#successor'), expected('By clicking "Add Successor"', '@{user2}'));
      span.textContent = span.getAttribute('data-autocomplete-text');
      await page.settle();
      assert.equal(shown('#successor'), expected('By clicking "Add Successor"', 'designated below'));
    });
  }
});

describe('アカウント設定（/settings/admin）のダイアログとアイコン付きの文', () => {
  it('ユーザー名変更ダイアログの見出し・警告・ラベル・ボタンを訳す', async () => {
    const dict = bundled('ja');
    page = await loadPage({ url: ADMIN_URL, dict, body: `<dialog class="Overlay">
      <h1 id="title" class="Overlay-title">\n Really change your username?\n </h1>
      <div class="Overlay-body"><div id="flash" class="flash flash-error"><svg></svg>
        Unexpected bad things will happen if you don’t read this!
      </div><label id="label">\n Enter a new username\n <span>*</span></label></div>
      <button><span id="ok">I understand, let’s change my username</span></button>
      <button><span id="change">Change my username</span></button></dialog>` });
    assert.equal(page.text('#title').trim(), dict['Really change your username?']);
    assert.equal(page.text('#flash').trim(), dict['Unexpected bad things will happen if you don’t read this!']);
    assert.match(page.text('#label'), new RegExp(`^\\s*${dict['Enter a new username']}\\s+\\*$`));
    assert.equal(page.text('#ok'), dict['I understand, let’s change my username']);
    assert.equal(page.text('#change'), dict['Change my username']);
  });

  it('先頭にアイコンがある文も全体で訳し、アイコンとの間の空白を残す', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: bundled('ja'), body: `<p id="p"><svg id="icon"></svg>
      Looking to manage account security settings? You can find them in the <a href="/settings/security">Password and authentication</a> page.
    </p>` });
    const p = page.document.querySelector('#p');
    assert.equal(p.textContent.trim(), 'アカウントのセキュリティ設定は、パスワードと認証のページで管理できます。');
    assert.equal(p.firstElementChild.id, 'icon');
    assert.match(p.childNodes[1].nodeValue, /^\s/);
  });

  it('文の途中にアイコンがあるときは、これまでどおり文全体としては訳さない', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: { 'See the <a>docs</a>': '<a>文書</a>を見る' }, body: '<p id="p">See the <svg></svg><a href="/x">docs</a></p>' });
    assert.equal(page.text('#p'), 'See the docs');
  });
});

describe('メール設定（/settings/emails）のメールアドレスを含む文', () => {
  const EMAILS_URL = 'https://github.com/settings/emails';

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: アドレスを残して、説明文・ツールチップ・削除ボタンを訳す`, async () => {
      const dict = bundled(code);
      const address = '1234+octo-cat@users.noreply.github.com';
      page = await loadPage({ url: EMAILS_URL, dict, settings: { language: code }, body: `<div id="settings-emails"><p id="intro">
          Emails you can use to sign in to your account. Your emails will not be used as the 'from' address for web-based Git operations, e.g. edits and merges. All web-based Git operations will be linked to ${address}.
        </p><tool-tip id="tip">Manage email octo.cat+x@example.co.jp</tool-tip>
        <button id="del" aria-label="Delete octo.cat+x@example.co.jp"></button></div>
        <p id="note" class="note">We’ll remove your public profile email and use <strong>${address}</strong> when performing web-based Git operations (e.g. edits and merges) and sending email on your behalf. If you want command line Git operations to use your private email you must <a href="/x">set your email in Git</a>.</p>` });
      const expected = (start, email) => stripTags(Object.entries(dict).find(([key]) => key.startsWith(start) && key.includes('{email}'))[1])
        .replace('{email}', email);
      assert.equal(page.text('#intro').trim(), expected('Emails you can use', address));
      assert.equal(page.text('#note'), expected('We’ll remove your public profile email', address));
      assert.equal(page.text('#note strong'), address);
      assert.equal(page.text('#tip'), expected('Manage email', 'octo.cat+x@example.co.jp'));
      assert.equal(page.document.querySelector('#del').getAttribute('aria-label'), expected('Delete', 'octo.cat+x@example.co.jp'));
    });
  }

  it('メールアドレスでない文字列には一致しない', async () => {
    page = await loadPage({ url: EMAILS_URL, dict: bundled('ja'), body: '<button id="a">Delete repository</button><button id="b">Delete @octocat</button><button id="c">Delete a b@example.com</button>' });
    assert.equal(page.text('#a'), 'Delete repository');
    assert.equal(page.text('#b'), 'Delete @octocat');
    assert.equal(page.text('#c'), 'Delete a b@example.com');
  });

  it('バックアップの固定の選択肢とトグルの状態を訳し、アドレスの選択肢と値は変えない', async () => {
    const dict = bundled('ja');
    page = await loadPage({ url: EMAILS_URL, dict, body: `<select id="backup_email_select">
      <option value="primary_only">Only allow primary email</option><option value="1">octocat@example.com</option></select>
      <span class="ToggleSwitch-status"><div id="on" class="ToggleSwitch-statusOn">On</div></span>` });
    const options = page.document.querySelectorAll('option');
    assert.equal(options[0].textContent, dict['Only allow primary email']);
    assert.equal(options[0].value, 'primary_only');
    assert.equal(options[1].textContent, 'octocat@example.com');
    assert.equal(page.text('#on'), dict.On);
  });
});

describe('確認ダイアログの文（data-confirm）', () => {
  const DICT = { 'Remove this?': '削除しますか？', 'Remove {user} from this repository?': '{user} をこのリポジトリから削除しますか？', Remove: '削除' };
  const confirmOf = (id) => page.document.querySelector(id).getAttribute('data-confirm');

  it('自分で書いた確認文は再翻訳せず、削除後に同じ文字列が原文として戻れば訳す', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: { A: 'B', B: 'C' }, body: '<button id="b" data-confirm="A"></button>' });
    const button = page.document.querySelector('#b');
    await page.settle();
    assert.equal(confirmOf('#b'), 'B');
    delete button.dataset.confirm;
    await page.settle();
    button.dataset.confirm = 'B';
    await page.settle();
    assert.equal(confirmOf('#b'), 'C');
  });

  it('確認文だけの追加・変更・削除に追従し、送信値と除外対象は変更しない', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: DICT, body: `<form><input id="s" type="submit" name="commit" value="Remove"></form>
      <div class="markdown-body"><button id="excluded"></button></div><div id="outside"></div>` });
    const submit = page.document.querySelector('#s');
    for (const id of ['s', 'excluded', 'outside']) page.document.getElementById(id).dataset.confirm = 'Remove this?';
    await page.settle();
    assert.equal(confirmOf('#s'), '削除しますか？');
    assert.equal(confirmOf('#excluded'), 'Remove this?');
    assert.equal(confirmOf('#outside'), 'Remove this?');
    submit.dataset.confirm = 'Remove octocat from this repository?';
    await page.settle();
    assert.equal(confirmOf('#s'), 'octocat をこのリポジトリから削除しますか？');
    assert.equal(new page.window.FormData(submit.form, submit).get('commit'), 'Remove');
    delete submit.dataset.confirm;
    await page.settle();
    assert.equal(confirmOf('#s'), null);
  });

  it('ボタンの確認文を訳し、名前はそのまま残す', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: DICT, body: `<button id="a" data-confirm="Remove this?">Remove</button>
      <button id="b" data-confirm="Remove octocat from this repository?">Remove</button>
      <a id="c" href="/x" data-confirm="Remove this?">Remove</a>` });
    assert.equal(confirmOf('#a'), '削除しますか？');
    assert.equal(confirmOf('#b'), 'octocat をこのリポジトリから削除しますか？');
    assert.equal(confirmOf('#c'), '削除しますか？');
  });

  it('自由に付けた名前を含む文や、除外対象の中の確認文は、全体を英語のまま残す', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: DICT, body: `<button id="a" data-confirm="Remove My team from this repository?">Remove</button>
      <div class="markdown-body"><button id="b" data-confirm="Remove this?">Remove</button></div>` });
    assert.equal(confirmOf('#a'), 'Remove My team from this repository?');
    assert.equal(confirmOf('#b'), 'Remove this?');
  });

  it('nameを持つ送信ボタンは、確認文だけを訳して送信値を変えない', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: DICT, body: '<input id="s" type="submit" name="commit" value="Remove" data-confirm="Remove this?">' });
    assert.equal(confirmOf('#s'), '削除しますか？');
    assert.equal(page.document.querySelector('#s').value, 'Remove');
  });

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: メール設定の削除の確認文を訳す`, async () => {
      const dict = bundled(code);
      const sources = Object.keys(dict).filter((key) => key.startsWith('Are you sure you want to remove this email') || key === 'At least one non-backup email is required.');
      assert.equal(sources.length, 2);
      page = await loadPage({
        url: 'https://github.com/settings/emails', dict, settings: { language: code },
        body: sources.map((source, i) => `<button id="b${i}" data-confirm="${source}"></button>`).join('')
      });
      sources.forEach((source, i) => assert.equal(confirmOf(`#b${i}`), dict[source]));
    });
  }
});

describe('件数を含む文言', () => {
  const SECURITY_URL = 'https://github.com/settings/security';

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: サインイン方法の件数を、単数・複数とも訳す`, async () => {
      const dict = bundled(code);
      page = await loadPage({ url: SECURITY_URL, dict, settings: { language: code }, body: `
        <div class="note mt-1"><span id="emails"> 2 verified emails configured </span></div>
        <div class="note mt-1"><details><summary class="btn-link color-fg-muted"><div><span id="passkey">1 passkey configured</span></div></summary></details></div>
        <span id="keys" class="Label">1 key</span><span id="devices" class="Label">12 devices</span>` });
      assert.equal(page.text('#emails').trim(), dict['{count} verified emails configured'].replace('{count}', '2'));
      assert.equal(page.text('#passkey'), dict['1 passkey configured']);
      assert.equal(page.text('#keys'), dict['1 key']);
      assert.equal(page.text('#devices'), dict['{count} devices'].replace('{count}', '12'));
    });
  }

  it('桁区切りの件数に一致し、整数でない数や数字以外には一致しない', async () => {
    page = await loadPage({ url: SECURITY_URL, dict: { '{count} keys': 'キー {count}個' }, body:
      ['1,234 keys', '0 keys', '1.5 keys', '12,34 keys', '-2 keys', 'My keys'].map((text, i) => `<p id="p${i}">${text}</p>`).join('') });
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => page.text(`#p${i}`)),
      ['キー 1,234個', 'キー 0個', '1.5 keys', '12,34 keys', '-2 keys', 'My keys']);
  });
});

describe('サインイン方法（/settings/security）の固定の文言', () => {
  const SECURITY_URL = 'https://github.com/settings/security';
  const PASSWORD = `<password-strength><p id="pw" class="note">Make sure it's <span id="s15" data-more-than-n-chars="">at least 15 characters</span> OR <span id="s8" data-min-chars="">at least 8 characters</span> <span id="num" data-number-requirement="">including a number</span> <span id="low" data-letter-requirement="">and a lowercase letter</span>. <a class="Link--inTextBlock" href="/x">Learn more</a>.</p></password-strength>`;

  it('パスワード条件の区切りがspanの内側でも、編集した訳を文全体に反映する', async () => {
    const dict = bundled('ja');
    const source = Object.keys(dict).find((key) => key.startsWith("Make sure it's <span>"));
    const t = dict[source].replace('詳しく見る', '詳細を見る');
    page = await loadPage({
      url: SECURITY_URL, dict, settings: { [`userDict:ja:${source}`]: { t, base: dict[source] } },
      body: PASSWORD.replace('</span> <span id="num"', ' </span><span id="num"')
        .replace('</span> <span id="low" data-letter-requirement="">', '</span><span id="low" data-letter-requirement=""> ')
    });
    assert.equal(page.text('#pw'), stripTags(t));
  });

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: パスワードの条件を文全体で訳し、条件ごとの色分けのあとも保つ`, async () => {
      const dict = bundled(code);
      const translation = Object.entries(dict).find(([key]) => key.startsWith("Make sure it's <span>at least 15"))[1];
      const parts = [...translation.matchAll(/<span>([^<]*)<\/span>/g)].map((match) => match[1]);
      page = await loadPage({ url: SECURITY_URL, dict, settings: { language: code }, body: PASSWORD });
      const check = () => {
        assert.equal(page.text('#pw'), stripTags(translation));
        assert.deepEqual(['#s15', '#s8', '#num', '#low'].map((id) => page.text(id)), parts);
      };
      check();
      page.document.querySelector('#s8').classList.add('color-fg-danger');
      page.document.querySelector('#num').classList.add('color-fg-success');
      await page.settle();
      check();
    });
  }

  it('SMSの注意文を訳し、電話番号の表示を切り替えても追従する', async () => {
    const dict = bundled('ja');
    const key = Object.keys(dict).find((source) => source.includes('{phone}'));
    page = await loadPage({ url: SECURITY_URL, dict, body: `<div class="note"><span class="js-note">${key.replace('{phone}', '+81 XXXXXX5678')}</span></div>` });
    const note = page.document.querySelector('.js-note');
    assert.equal(note.textContent, dict[key].replace('{phone}', '+81 XXXXXX5678'));
    // GitHubは表示ボタンを押すと、data-contentの原文でinnerHTMLを置き換える
    note.innerHTML = key.replace('{phone}', '+81 9012345678');
    await page.settle();
    assert.equal(note.textContent, dict[key].replace('{phone}', '+81 9012345678'));
    // 電話番号の形でないものには一致しない
    note.innerHTML = key.replace('{phone}', 'unknown');
    await page.settle();
    assert.equal(note.textContent, key.replace('{phone}', 'unknown'));
  });

  it('パスキーの状態・ダイアログ・選択肢を訳し、ユーザーが付けたパスキー名は訳さない', async () => {
    const dict = bundled('ja');
    page = await loadPage({ url: SECURITY_URL, dict, body: `<div class="note mt-1">
      <div id="name" class="text-bold js-passkey-nickname">Code</div><span id="synced" class="Label">Synced</span>
      <tool-tip id="edit">Edit passkey nickname</tool-tip><tool-tip id="del">Delete \`Code\` passkey</tool-tip></div>
      <div id="two-factor-summary"><tool-tip id="manage">Manage Authenticator app</tool-tip></div>
      <select id="login_preference"><option id="opt" value="webauthn_preferred">Passkeys or security keys</option></select>` });
    assert.equal(page.text('#name'), 'Code');
    assert.equal(page.text('#del'), 'Delete `Code` passkey');
    assert.equal(page.text('#synced'), dict.Synced);
    assert.equal(page.text('#edit'), dict['Edit passkey nickname']);
    assert.equal(page.text('#manage'), dict['Manage Authenticator app']);
    assert.equal(page.text('#opt'), dict['Passkeys or security keys']);
    assert.equal(page.document.querySelector('#opt').value, 'webauthn_preferred');
  });
});

describe('キーボードのキーを含む文（/settings/accessibility）', () => {
  const ACCESSIBILITY_URL = 'https://github.com/settings/accessibility';
  const squash = (text) => text.replace(/\s+/g, '');
  const fill = (text, keys) => keys.reduce((result, key, i) => result.replaceAll(i ? `{key${i + 1}}` : '{key}', key), text);

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 読み上げ用のキー名とkbdを含む説明文を、文全体で訳す`, async () => {
      const dict = bundled(code);
      const t = (start) => Object.entries(dict).find(([key]) => key.startsWith(start))[1];
      page = await loadPage({ url: ACCESSIBILITY_URL, dict, settings: { language: code }, body: `<turbo-frame id="settings-frame">
        <span id="chars" class="FormControl-caption"> Enable <a class="Link--inTextBlock" href="/x">GitHub shortcuts</a> that don't use modifier keys in their activation. For example, the <kbd>g</kbd><kbd>n</kbd> shortcut to navigate notifications, or <span class="sr-only">question mark</span><kbd>?</kbd> to view context relevant shortcuts. </span>
        <span id="hover" class="FormControl-caption"> Enable previewing link content via mouse hover or keyboard focus before navigation. Move focus to hovercard content using <span class="sr-only">option up</span><kbd>⌥</kbd><kbd>↑</kbd>. </span>
        <div id="paste" class="f6"> Select if URLs should be formatted on paste. You can use <span class="sr-only">control shift and V</span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>V</kbd> to paste a link in the opposite way. </div></turbo-frame>` });
      assert.equal(squash(page.text('#chars')), squash(stripTags(t('Enable <a>GitHub shortcuts'))));
      assert.equal(squash(page.text('#hover')), squash(fill(stripTags(t('Enable previewing link content')), ['option up', '⌥', '↑'])));
      assert.equal(squash(page.text('#paste')), squash(fill(stripTags(t('Select if URLs should be formatted')), ['control shift and V', 'Ctrl', 'Shift', 'V'])));
      assert.deepEqual([...page.document.querySelectorAll('kbd')].map((kbd) => kbd.textContent), ['g', 'n', '?', '⌥', '↑', 'Ctrl', 'Shift', 'V']);
    });
  }

  it('ショートカットの選択肢は「(default)」「Disabled」だけを訳し、値とキー名は変えない', async () => {
    const dict = bundled('ja');
    page = await loadPage({ url: ACCESSIBILITY_URL, dict, body: `<select id="user_search_mode_shortcut">
      <option value="Mod+k,Mod+Alt+k">command + k or command + alt + k (default)</option><option value="Mod+k">command + k</option><option value="none">Disabled</option></select>
      <select id="user_command_mode_shortcut"><option value="Mod+Shift+K">command + shift + k (default)</option></select>` });
    const options = [...page.document.querySelectorAll('option')];
    assert.deepEqual(options.map((option) => option.textContent), [
      'command + k または command + alt + k（デフォルト）', 'command + k', dict.Disabled, 'command + shift + k（デフォルト）'
    ]);
    assert.deepEqual(options.map((option) => option.value), ['Mod+k,Mod+Alt+k', 'Mod+k', 'none', 'Mod+Shift+K']);
  });

  it('空白が続くキー名を含む文を「英語のまま表示」にしても、ほかの翻訳を止めない', async () => {
    const dict = bundled('ja');
    const source = Object.keys(dict).find((key) => key.startsWith('Enable previewing link content'));
    const sentence = 'Enable previewing link content via mouse hover or keyboard focus before navigation. Move focus to hovercard content using ';
    page = await loadPage({
      url: ACCESSIBILITY_URL, dict, settings: { [`userDict:ja:${source}`]: { t: null, base: dict[source] } },
      body: `<span id="hover" class="FormControl-caption">${sentence}<span class="sr-only">option  up</span><kbd>⌥</kbd><kbd>↑</kbd>.</span><h2 id="after">Settings</h2>`
    });
    assert.equal(page.document.querySelector('#hover').textContent, `${sentence}option  up⌥↑.`);
    assert.equal(page.text('#after'), dict.Settings);
  });

  it('キーの名前でない語には一致しない', async () => {
    page = await loadPage({ url: ADMIN_URL, dict: bundled('ja'), body: '<p id="a">main (default)</p><p id="b">my branch (default)</p>' });
    assert.equal(page.text('#a'), 'main (default)');
    assert.equal(page.text('#b'), 'my branch (default)');
  });
});

describe('所属するOrganizationの一覧（/settings/organizations）', () => {
  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 説明文・ロール・脱退の確認を訳し、Organization名は訳さない`, async () => {
      const dict = bundled(code);
      const t = (start) => Object.entries(dict).find(([key]) => key.startsWith(start))[1].replace('{owner}', 'Projects');
      const note = Object.keys(dict).find((key) => key.startsWith('Your personal account cannot be converted'));
      page = await loadPage({ url: 'https://github.com/settings/organizations', dict, settings: { language: code }, body: `<div class="Box-row"><div class="py-1">
        <strong class="ml-1"><a id="name" href="/Projects">Projects</a></strong> <span id="role" class="Label">Owner</span></div>
        <div class="py-1"><a id="settings" class="btn" href="/organizations/Projects/settings/profile" aria-label="Settings for Projects">Settings</a>
        <dialog class="Overlay"><h1 id="title" class="Overlay-title"> Leave organization </h1><div id="body" class="Overlay-body">Are you positive you want to leave Projects? You will lose access to all repositories and teams.</div></dialog></div></div>
        <p id="note">${note}</p>` });
      assert.equal(page.text('#name'), 'Projects');
      assert.equal(page.text('#role'), dict.Owner);
      assert.equal(page.document.querySelector('#settings').getAttribute('aria-label'), t('Settings for {owner}'));
      assert.equal(page.text('#title').trim(), dict['Leave organization']);
      assert.equal(page.text('#body'), t('Are you positive you want to leave'));
      assert.equal(page.text('#note'), dict[note]);
    });
  }
});

describe('個人のCopilot設定（/settings/copilot/…）', () => {
  it('評価用モデルとモデル自動選択のリンク先に対応する文言を保つ', async () => {
    const body = '<p>If enabled, you may be served <a href="/evaluation">evaluation models</a> through <a href="/auto">Copilot Auto model selection</a> .</p>';
    for (const [code, label] of Object.entries({ ja: '評価用モデル', 'zh-CN': '评估模型', 'zh-TW': '評估模型', ko: '평가 모델' })) {
      page = await loadPage({ url: 'https://github.com/settings/copilot/features', dict: bundled(code), settings: { language: code }, body });
      assert.equal(page.text('a[href="/evaluation"]'), label, code);
      assert.match(page.text('a[href="/auto"]'), /Copilot/, code);
      page.close();
    }
  });

  // タグと空白の違いを除いて、画面の表示と辞書の訳文を比べる
  const check = (dict, sources, fill = (text) => text) => sources.forEach((key, i) => {
    assert.ok(dict[key], key);
    assert.equal(flat(page.text(`#t${i}`)), flat(fill(dict[key])), key);
  });
  const keyOf = (dict, start) => Object.keys(dict).find((key) => key.startsWith(start));

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 機能一覧の説明文を文全体で訳し、Organization名は訳さない`, async () => {
      const dict = bundled(code);
      const paragraphs = [
        'Use Copilot on GitHub.com and GitHub Mobile.', 'If enabled you can use <a>Semantic', 'You can use <a>GitHub Copilot for assistance in terminal',
        'You can use <a>GitHub Copilot for assistance in GitHub Desktop', 'You can use the <a>GitHub Copilot app', 'You can use the built-in Word',
        'Copilot can answer questions', 'If enabled, you may be served', 'Allow Copilot to suggest commit messages', 'Organizations can provide their members'
      ].map((start) => keyOf(dict, start));
      const spans = ['Cloud Sandbox paid usage', 'You cannot use Cloud Sandbox beyond your included usage.', 'GitHub Copilot app', 'Allowed', 'Blocked'];
      const charged = keyOf(dict, 'When enabled, you will be charged');
      const delay = keyOf(dict, 'It can take up to 30 minutes');
      const sources = [...paragraphs, ...spans, charged, delay];
      const tag = (key, i) => key === charged ? `<div id="t${i}" class="color-fg-muted"> ${key} </div>`
        : key === delay ? `<div id="t${i}" class="tmp-mb-4 mt-1"><svg></svg> ${key} </div>`
          : i < paragraphs.length ? `<p id="t${i}"> ${key} </p>` : `<span id="t${i}"> ${key} </span>`;
      page = await loadPage({ url: 'https://github.com/settings/copilot/features', dict, settings: { language: code }, body: `<turbo-frame id="settings-frame">
        <ul><li class="Box-row">${sources.map(tag).join('')}<span id="used"> 2% used </span>
        <span id="badge"> Built-in Office plugins for the GitHub Copilot app <span class="Label">Preview</span> </span>
        <p id="show"> Enable Copilot for all GitHub features, including navigation bar, search, and dashboard.<br> When disabled, Copilot will be hidden and unavailable. This setting does not apply to Copilot search on GitHub Docs. </p></li></ul>
        <span id="org" class="f5 text-bold">Projects</span><a id="buy" class="Button" aria-label="Buy Copilot Business for Projects"><span class="Button-label">Buy Copilot Business</span></a></turbo-frame>` });
      check(dict, sources);
      assert.equal(page.text('#used').trim(), dict['{count}% used'].replace('{count}', '2'));
      assert.equal(flat(page.text('#badge')), flat(dict['Built-in Office plugins for the GitHub Copilot app'] + dict.Preview));
      assert.equal(flat(page.text('#show')), flat(dict[keyOf(dict, 'Enable Copilot for all GitHub features')] + dict[keyOf(dict, 'When disabled, Copilot will be hidden')]));
      assert.equal(page.text('#org'), 'Projects');
      assert.equal(page.document.querySelector('#buy').getAttribute('aria-label'), dict['Buy Copilot Business for {owner}'].replace('{owner}', 'Projects'));
    });

    it(`${code}: クラウドエージェントとエージェントシークレットの説明文を訳す`, async () => {
      const dict = bundled(code);
      const agent = ['From researching a repository', 'Choose which repositories Copilot in the cloud should be enabled in. Cloud', 'Choose which repositories Copilot cloud agent',
        'With Agent Merge', 'Turn on Agent Merge when'].map((start) => keyOf(dict, start));
      const sync = keyOf(dict, 'Use the skills, custom agents');
      page = await loadPage({ url: 'https://github.com/settings/copilot/coding_agent', dict, settings: { language: code }, body: `${agent.map((key, i) => `<p id="t${i}"> ${key} </p>`).join('')}
        <span id="t${agent.length}" data-component="FormControl.Caption">${sync.replace('. <a>', '.<!-- --> <a>')}</span>
        <span class="prc-ToggleSwitch-StatusText-7fNOA"><span id="off" class="prc-ToggleSwitch-StatusTextItem-VE86e">Off</span></span>` });
      check(dict, [...agent, sync]);
      assert.equal(page.text('#off'), dict.Off);
      page.close();

      const secrets = ['Manage encrypted secrets used by Copilot', 'Used only to authenticate personal MCP servers', 'There are no personal MCP server secrets'].map((start) => keyOf(dict, start));
      const captions = ['Must start with <code>COPILOT_MCP_', 'Secret values are encrypted and cannot be viewed'].map((start) => keyOf(dict, start));
      page = await loadPage({ url: 'https://github.com/settings/copilot/agent-secrets', dict, settings: { language: code }, body: `${secrets.map((key, i) => `<p id="t${i}">${key}</p>`).join('')}
        ${captions.map((key, i) => `<span id="t${secrets.length + i}" data-component="FormControl.Caption">${key}</span>`).join('')}
        <p id="who" class="PersonalMcpCaption__2xnSj4"><strong>Projects</strong></p><ul class="PersonalMcpAccounts__N_PMnn"><li><span id="account">Projects</span></li></ul>` });
      check(dict, [...secrets, ...captions]);
      assert.equal(page.text('#who'), 'Projects');
      assert.equal(page.text('#account'), 'Projects');
    });
  }
});

describe('個人のコードセキュリティ設定（/settings/security_analysis）', () => {
  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 見出しの下の説明と、アカウント名を含む確認ダイアログを訳す`, async () => {
      const dict = bundled(code);
      const about = (verb) => `You're about to ${verb} private vulnerability reporting on all public repositories in {owner}.`;
      const description = 'Security and analysis features help keep your repositories secure and updated.';
      page = await loadPage({ url: 'https://github.com/settings/security_analysis', dict, settings: { language: code }, body: `<turbo-frame id="settings-frame">
        <div class="Subhead"><div id="description" class="Subhead-description"> ${description} </div></div>
        <button id="open" class="Button" aria-label="Disable all private vulnerability reporting"><span class="Button-label">Disable all</span></button>
        <dialog class="Overlay"><h1 id="title" class="Overlay-title"> Disable private vulnerability reporting </h1>
          <div class="Overlay-body"><p id="disable"> ${about('disable').replace('{owner}', 'octo-cat')} </p><p id="enable"> ${about('enable').replace('{owner}', 'octo-cat')} </p>
          <input type="checkbox" id="default"><label id="label" for="default"> Enable by default for new public repositories </label></div></dialog></turbo-frame>` });
      const text = (selector) => page.text(selector).trim();
      assert.equal(text('#description'), dict[description]);
      assert.equal(page.document.querySelector('#open').getAttribute('aria-label'), dict['Disable all private vulnerability reporting']);
      assert.equal(text('#title'), dict['Disable private vulnerability reporting']);
      assert.equal(text('#disable'), dict[about('disable')].replace('{owner}', 'octo-cat'));
      assert.equal(text('#enable'), dict[about('enable')].replace('{owner}', 'octo-cat'));
      assert.equal(text('#label'), dict['Enable by default for new public repositories']);
    });
  }
});

describe('ディスカッション詳細（/<owner>/<repo>/discussions/<番号>）', () => {
  const PATH = '/octo/repo/discussions/149';
  const URL_149 = `https://github.com${PATH}`;
  const user = (name) => `<a class="Link--secondary text-bold" data-hovercard-type="user" href="/${name}">${name}</a>`;
  const REMEMBER = 'Remember, contributions to this repository should follow its <a>contributing guidelines</a>, <a>security policy</a>, and <a>code of conduct</a>.';

  it('回答者の前の区切りを編集しても、名前のリンクを変更しない', async () => {
    const dict = bundled('ja');
    const source = '<a>Answered</a> <span>by</span> <a>{user}</a>';
    const t = '<a>回答済み</a>・<span>回答者:</span> <a>{user}</a>';
    page = await loadPage({
      url: URL_149, dict, settings: { [`userDict:ja:${source}`]: { t, base: dict[source] } },
      body: '<span class="State"><a class="js-discussions-goto-answer-button" href="#discussioncomment-1">Answered</a><span class="color-fg-muted"> by</span> <a data-hovercard-type="user" href="/Star">Star</a></span>'
    });
    assert.equal(page.text('.State'), '回答済み・回答者: Star');
    assert.equal(page.text('a[href="/Star"]'), 'Star');
  });

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 固定の文言を訳し、名前・タイトル・カテゴリ名・ラベルは訳さない`, async () => {
      const dict = bundled(code);
      page = await loadPage({ url: URL_149, dict, settings: { language: code }, body: `
        <div id="partial-discussion-header"><span id="title" class="js-issue-title markdown-title">Star</span>
          <span id="state" class="State"><svg></svg> <a class="js-discussions-goto-answer-button" href="#discussioncomment-1"> Answered </a> <span class="color-fg-muted">by</span> ${user('octo-cat')}</span>
          <div id="asked" class="color-fg-muted my-1"><a data-hovercard-type="user" href="/hubot"><span> hubot </span></a> asked this question in <a class="text-bold" href="/octo/repo/discussions/categories/star">Star</a></div></div>
        <div class="sticky-header-container"><div class="meta"><div id="meta"><relative-time>Dec 21, 2026</relative-time> <span>·</span> 5 comments <span>·</span> 3 replies</div></div>
          <span class="State"><span id="sticky" class="f6"><svg></svg> <a class="js-discussions-goto-answer-button" href="#discussioncomment-1"> Answered </a>
          <span class="d-none d-sm-inline-block"><span class="color-fg-muted">by</span> ${user('octo-cat')}</span></span></span></div>
        <div class="color-bg-success"><span id="answered" class="color-fg-success"> Answered by ${user('octo-cat')}</span></div>
        <div id="selected" class="mt-2 color-fg-success"><span>Answer selected by</span> ${user('octo-cat')}</div>
        <a id="full" class="js-discussions-goto-answer-button" href="#discussioncomment-1"> View full answer <svg></svg></a>
        <h2 id="discussion-comment-count"><span class="sr-only">Replies: </span><span id="comments"> 5 comments </span><span>·</span><span id="replies"> 1 reply </span></h2>
        <nav id="discussion-comment-header"><a class="Button" href="${PATH}?sort=old"><span class="Button-label" id="oldest">Oldest</span></a><a class="Button" href="${PATH}?sort=top"><span class="Button-label" id="top">Top</span></a></nav>
        <div class="f6"><span id="none" class="color-fg-muted no-wrap"> 0 replies </span><span id="new" class="Label Label--info">1 new</span></div>
        <div class="discussion-timeline-actions"><div class="text-small"><svg></svg><span id="remember"> ${REMEMBER} </span></div></div>
        <div class="js-discussion-sidebar-item"><div id="empty" class="d-flex flex-wrap"> None yet </div></div>
        <div class="js-discussion-sidebar-item"><div class="d-flex flex-wrap"><a id="label" class="IssueLabel" href="/octo/repo/discussions?discussions_q=label%3AStar"><span>Star</span></a></div></div>
        <div class="participation"><div id="participants" class="discussion-sidebar-heading"> 2 participants </div></div>
        <div class="thread-subscription-status"><p id="reason" class="reason"> You’re receiving notifications because you’re watching this repository. </p><p id="author" class="reason"> You’re receiving notifications because you authored the thread. </p></div>
        <button id="pin" class="Button"><span class="Button-label">Pin discussion to Star &amp; tell</span></button>
        <div class="discussion-event-wrapper"><div id="event" class="TimelineItem-body"><strong><a class="author" data-hovercard-type="user" href="/hubot"> hubot </a></strong> Marked <span> an <a href="${PATH}#discussioncomment-1"> Answer </a></span> <span class="color-fg-muted"></span></div></div>
        <action-bar><tool-tip id="bold">Bold</tool-tip></action-bar><tool-tip id="label-tip">Star</tool-tip>` });
      const same = (selector, expected) => assert.equal(flat(page.text(selector)), flat(expected), selector);
      same('#title', 'Star');
      same('#state', dict['<a>Answered</a> <span>by</span> <a>{user}</a>'].replace('{user}', 'octo-cat'));
      same('#sticky', dict.Answered + dict['<span>by</span> <a>{user}</a>'].replace('{user}', 'octo-cat'));
      same('#asked', `hubot${dict['asked this question in']}Star`);
      same('#meta', `Dec 21, 2026·${dict['{count} comments'].replace('{count}', '5')}·${dict['{count} replies'].replace('{count}', '3')}`);
      same('#answered', `${dict['Answered by']}octo-cat`);
      same('#selected', `${dict['Answer selected by']}octo-cat`);
      same('#full', dict['View full answer']);
      same('#comments', dict['{count} comments'].replace('{count}', '5'));
      same('#replies', dict['1 reply']);
      same('#oldest', dict.Oldest);
      same('#top', dict.Top);
      same('#none', dict['{count} replies'].replace('{count}', '0'));
      const singular = { es: '1 nuevo', fr: '1 nouveau', 'pt-BR': '1 novo' };
      same('#new', singular[code] ?? dict['1 new']);
      page.document.querySelector('#new').textContent = '2 new';
      await page.settle();
      same('#new', dict['{count} new'].replace('{count}', '2'));
      same('#remember', dict[REMEMBER]);
      same('#empty', dict['None yet']);
      same('#label', 'Star');
      same('#participants', dict['{count} participants'].replace('{count}', '2'));
      same('#reason', dict['You’re receiving notifications because you’re watching this repository.']);
      same('#author', dict['You’re receiving notifications because you authored the thread.']);
      same('#pin', dict['Pin discussion to {category}'].replace('{category}', 'Star & tell'));
      same('#event', `hubot${dict.Marked}${dict['an <a>Answer</a>']}`);
      same('#bold', dict.Bold);
      same('#label-tip', 'Star');
    });
  }

  it('カテゴリ名の空白と絵文字は、元の表示のまま残す', async () => {
    const FACE = '\u{1F600}';
    const names = ['A\u3000B', 'A  B', 'A B', '\u3000A', 'A\u3000', '\u3000A\u3000', FACE.repeat(31), FACE.repeat(60)];
    const button = (name, i) => `<button id="b${i}">\n  Pin\n  to ${name}\n</button>`;
    page = await loadPage({ url: URL_149, dict: bundled('ja'), body: [...names, 'x'.repeat(61)].map(button).join('') });
    names.forEach((name, i) => assert.equal(page.document.querySelector(`#b${i}`).textContent, `\n  ${name} にピン留め\n`));
    // 60文字を超えるものは対象外
    assert.match(page.text(`#b${names.length}`), /to x{61}/);
  });

  it('タグを含む文でも、名前の空白を変えずに訳す', async () => {
    page = await loadPage({
      url: URL_149, dict: { 'Pinned to <strong>{category}</strong> by <a>{user}</a>.': '<strong>{category}</strong> に <a>{user}</a> がピン留めしました。' },
      body: ['A  \u3000B', 'A\u3000', '\u3000A'].map((name, i) => `<button id="x${i}">Pinned to
        <strong>${name}</strong> by <a data-hovercard-type="user" href="/hubot">hubot</a>.</button>`).join('')
    });
    ['A  \u3000B', 'A\u3000', '\u3000A'].forEach((name, i) => {
      assert.equal(page.document.querySelector(`#x${i} strong`).textContent, name);
      assert.equal(page.document.querySelector(`#x${i}`).textContent, `${name} に hubot がピン留めしました。`);
    });
  });

  it('固定の文では、タグの内側に全角スペースや特殊な空白があっても訳す（初期表示・動的追加）', async () => {
    const spaces = [' ', '\u00a0', '\u2003', '\u202f', '\u3000'];
    const html = (id) => spaces.map((s, i) => `<button id="${id}a${i}">Learn <a href="https://docs.github.com/x">${s}more${s}</a> now</button>
      <button id="${id}s${i}">Markdown<span class="hide-sm">${s}is supported</span></button>`).join('');
    page = await loadPage({
      url: URL_149,
      dict: { 'Learn <a>more</a> now': '今すぐ<a>詳細</a>を見る', 'Markdown <span>is supported</span>': 'Markdown<span>記法に対応しています</span>' },
      body: `${html('x')}<div id="added"></div>`
    });
    page.document.querySelector('#added').innerHTML = html('y');
    await page.settle();
    for (const id of ['x', 'y']) {
      spaces.forEach((s, i) => {
        assert.equal(page.document.querySelector(`#${id}a${i}`).textContent, `今すぐ${s}詳細${s}を見る`);
        assert.equal(page.document.querySelector(`#${id}s${i}`).textContent, 'Markdown記法に対応しています');
      });
    }
  });

  it('名前の端に全角スペースがある文を「英語のまま表示」にしても、表示を変えない', async () => {
    const source = 'Pinned to <strong>{category}</strong> now';
    page = await loadPage({
      url: URL_149, dict: { [source]: '<strong>{category}</strong> にピン留め' },
      settings: { [`userDict:ja:${source}`]: { t: null, base: '<strong>{category}</strong> にピン留め' } },
      body: '<button id="x">Pinned to <strong>\u3000A\u3000</strong> now</button>'
    });
    assert.equal(page.document.querySelector('#x').innerHTML, 'Pinned to <strong>\u3000A\u3000</strong> now');
  });

  it('名前が文の端にあり、隣にspanがあっても、全角スペースを重ねたり消したりしない', async () => {
    page = await loadPage({
      url: URL_149, dict: { 'Pinned <span>now</span> to {category}': '<span>今</span> ピン留め: {category}', 'Pin <span>now</span>': '<span>今すぐ</span>ピン留め' },
      body: `<button id="x">Pinned <span class="hide-sm">now</span> to A\u3000\n</button><button id="y">\n Pin <span class="hide-sm">now</span>\n </button>`
    });
    assert.match(page.document.querySelector('#x').textContent, /A\u3000\n$/);
    assert.doesNotMatch(page.document.querySelector('#x').textContent, /\u3000\s*\u3000/);
  });

  it('ほかのディスカッションへのリンク（タイトル）は訳さない', async () => {
    page = await loadPage({ url: URL_149, dict: bundled('ja'), body: `<nav id="discussion-comment-header"><a id="other" href="/octo/repo/discussions/150?sort=top">Top</a></nav>
      <a id="self" href="${PATH}">Top</a>` });
    assert.equal(page.text('#other'), 'Top');
    assert.equal(page.text('#self'), 'Top');
  });
});

describe('リポジトリの一覧画面と設定', () => {
  const REPO = 'https://github.com/octo-org/demo';
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const tip = (rest) => `<strong>ProTip!</strong> ${rest}`;
  // 各画面のHTMLは実際の画面の構造に合わせる。checksは [セレクター, 辞書のキー, 変数の値]、
  // keepsは [セレクター, 訳さずに残す文字列]
  const PAGES = [
    {
      name: 'リリース一覧', path: '/releases',
      body: `<h2><span id="toc">On this page</span></h2><a id="draft" class="btn" href="${REPO}/releases/new"> Draft a new release </a><input id="find" placeholder="Find a release">
        <section aria-label="Releases results"><div class="tmp-mr-4"><img alt=""> <a id="author" href="/apps/github-actions">github-actions</a> <span id="by">released this</span></div>
        <div id="signed"> This commit was created on GitHub.com and signed with GitHub’s <strong>verified signature</strong>. </div><button id="delete"> Delete this release </button></section>`,
      checks: [['#toc', 'On this page'], ['#draft', 'Draft a new release'], ['#by', 'released this'], ['#delete', 'Delete this release'],
        ['#signed', 'This commit was created on GitHub.com and signed with GitHub’s <strong>verified signature</strong>.']],
      placeholders: [['#find', 'Find a release']], keeps: [['#author', 'github-actions']]
    },
    {
      name: 'Actionsの実行一覧', path: '/actions',
      body: `<section id="actions-survey"><h2 id="survey">Help us improve GitHub Actions</h2><div id="ask" class="BannerDescription">Tell us how to make GitHub Actions work better for you with three quick questions.</div></section>
        <div class="prc-PageHeader-Description-w-ejP"><span id="desc">Showing runs from all workflows</span></div><input id="search" placeholder="Search runs">
        <h3 id="count">1,343 workflow runs</h3><h3 id="one">1 workflow run</h3><ul><li aria-label="run"><strong id="workflow">Dependencies</strong></li></ul>`,
      checks: [['#survey', 'Help us improve GitHub Actions'], ['#ask', 'Tell us how to make GitHub Actions work better for you with three quick questions.'],
        ['#desc', 'Showing runs from all workflows'], ['#count', '{count} workflow runs', { count: '1,343' }], ['#one', '1 workflow run']],
      placeholders: [['#search', 'Search runs']], keeps: [['#workflow', 'Dependencies']]
    },
    {
      name: '0件のイシュー一覧', path: '/issues',
      body: `<h2 id="none">No results matched your search</h2><p id="try" class="Blankslate-Description">Try a different search query. <a id="learn" href="https://docs.github.com/x">Learn more about searching and filtering issues and pull requests<!-- -->.</a></p>
        <div id="issues-index-tip"><svg></svg> <strong>ProTip!</strong> Find everything you created by searching <a href="/x"><code>author:octocat</code></a>.</div>`,
      checks: [['#none', 'No results matched your search'], ['#learn', 'Learn more about searching and filtering issues and pull requests.'],
        ['#issues-index-tip', tip('Find everything you created by searching <a>author:{user}</a>.'), { user: 'octocat' }]],
      keeps: [['#issues-index-tip code', 'author:octocat']]
    },
    {
      name: 'ブランチ一覧', path: '/branches',
      body: `<input id="search" placeholder="Search branches..."><table><thead><tr><th id="check">Check status</th><th><div><span id="behind">Behind</span><span id="ahead">Ahead</span></div></th><th><span id="menu" class="sr-only">Action menu</span></th></tr></thead>
        <tbody><tr><td id="branch"><a href="/octo-org/demo/tree/Ahead"><div>Ahead</div></a></td></tr></tbody></table>`,
      checks: [['#check', 'Check status'], ['#behind', 'Behind'], ['#ahead', 'Ahead'], ['#menu', 'Action menu']],
      placeholders: [['#search', 'Search branches...']], keeps: [['#branch', 'Ahead']]
    },
    {
      name: '依存関係', path: '/network/dependencies',
      body: `<div id="dependencies"><div class="tmp-mb-3"><span id="checked">Dependency files checked</span></div><nav><a id="tab" href="/x"> Dependents </a></nav>
        <div class="Box"><div class="Box-header d-flex"><div id="total" class="d-flex flex-items-center"><svg></svg> 34 Total </div></div><ul><li class="Box-row"><span id="kind" class="Label ml-2">Transitive</span><span id="direct" class="Label ml-2">Direct</span><span id="license" class="text-small color-fg-muted">Manifest</span></li></ul></div>
        <div class="Popover-message"><p id="paths"> You can view transitive paths for packages within supported ecosystems. <a href="/x">Learn more</a> </p></div>
        <div id="tip" class="tmp-mt-3 ml-2 color-fg-muted"><svg></svg> <strong class="color-fg-default">ProTip!</strong> Supported ecosystems will have transitivity labels on their packages. </div></div>`,
      checks: [['#checked', 'Dependency files checked'], ['#tab', 'Dependents'], ['#total', '{count} Total', { count: '34' }], ['#kind', 'Transitive'], ['#direct', 'Direct'],
        ['#paths', 'You can view transitive paths for packages within supported ecosystems. <a>Learn more</a>'],
        ['#tip', tip('Supported ecosystems will have transitivity labels on their packages.')]],
      keeps: [['#license', 'Manifest']]
    },
    {
      name: '依存元', path: '/network/dependents',
      body: `<a id="repos" class="btn-link" href="/x"><svg></svg> 0 Repositories </a><a id="one" class="btn-link" href="/y"><svg></svg> 1 Package </a><h2 id="none"> We haven’t found any dependents for this repository yet. </h2><p id="keep" class="blankslate-description"> We’ll keep looking! </p>`,
      checks: [['#repos', '{count} Repositories', { count: '0' }], ['#one', '1 Package'], ['#none', 'We haven’t found any dependents for this repository yet.'], ['#keep', 'We’ll keep looking!']]
    },
    {
      name: 'Dependabotアラート', path: '/security/dependabot',
      body: `<input id="search" placeholder="Search or filter alerts"><button id="package">Package</button><h3 id="none">No open alerts</h3><p id="empty" class="Blankslate-Description">There are no open Dependabot alerts for this repository.</p>
        <p id="tip" class="text-center color-fg-muted"><svg></svg> <strong>ProTip!</strong> Add <a href="/x">-has:patch</a> to see alerts without an available fix.</p>`,
      checks: [['#package', 'Package'], ['#none', 'No open alerts'], ['#empty', 'There are no open Dependabot alerts for this repository.'],
        ['#tip', tip('Add <a>-has:patch</a> to see alerts without an available fix.')]],
      placeholders: [['#search', 'Search or filter alerts']], keeps: [['#tip a', '-has:patch']]
    },
    {
      name: 'トラフィック', path: '/graphs/traffic',
      body: `<div id="views" class="ChartCardDescriptionText__7Lo3AT">1,140 Views</div><div id="cloners" class="ChartCardDescriptionText__7Lo3AT">243 Unique cloners</div>
        <table><thead><tr><th id="site">Site</th><th id="column">Views</th><th id="unique">Unique Visitors</th></tr></thead><tbody><tr><th id="host"><div>Site</div></th></tr></tbody></table>`,
      checks: [['#views', '{count} Views', { count: '1,140' }], ['#cloners', '{count} Unique cloners', { count: '243' }], ['#site', 'Site'], ['#unique', 'Unique Visitors']],
      keeps: [['#column', 'Views'], ['#host', 'Site']]
    },
    {
      name: '設定（一般）', path: '/settings',
      body: `<div id="options_bucket"><span id="preview" class="Label"> Preview </span><ul><li class="Box-row"><div class="flex-auto"><div id="now" class="mb-0"> This repository is currently public. </div></div></li></ul><h1 id="make"> Make octo-org/demo private </h1></div>`,
      checks: [['#preview', 'Preview'], ['#now', 'This repository is currently public.'], ['#make', 'Make {owner}/{repo} private', { owner: 'octo-org', repo: 'demo' }]]
    },
    {
      name: '設定（コラボレーター）', path: '/settings/access',
      body: `<div class="gap-3"><div><span id="open" class="flex-1 color-fg-muted">This repository is public and visible to anyone</span></div></div>
        <div class="border color-border-muted"><div><span id="direct" class="flex-auto f5">Direct access</span></div><p id="zero" class="f6 color-fg-muted"> <strong>0</strong> collaborators have access to this repository. Only you can contribute to this repository. </p></div>`,
      checks: [['#open', 'This repository is public and visible to anyone'], ['#direct', 'Direct access'],
        ['#zero', '<strong>0</strong> collaborators have access to this repository. Only you can contribute to this repository.']]
    },
    {
      name: '設定（Actions）', path: '/settings/actions',
      body: `<label id="allow"> Allow octo-org, and select non-octo-org, actions and reusable workflows </label>
        <span id="any" class="FormControl-caption"> Any action or reusable workflow that matches the specified criteria, plus those defined in a repository within octo-org, can be used. <a href="/x"> Learn more about allowing specific actions and reusable workflows to run. </a> </span>
        <div class="form-group"><div class="d-flex"><input><span id="unit">days</span></div></div><p><span id="max"> There is a maximum limit of <strong>90</strong> days. </span> <a href="/y">x</a></p>`,
      checks: [['#allow', 'Allow {owner}, and select non-{owner}, actions and reusable workflows', { owner: 'octo-org' }],
        ['#any', 'Any action or reusable workflow that matches the specified criteria, plus those defined in a repository within {owner}, can be used. <a>Learn more about allowing specific actions and reusable workflows to run.</a>', { owner: 'octo-org' }],
        ['#unit', 'days'], ['#max', 'There is a maximum limit of <strong>{count}</strong> days.', { count: '90' }]]
    },
    {
      name: '設定（環境）', path: '/settings/environments',
      body: `<a id="new" class="btn" href="/x">New environment</a><h2 id="none"> There are no environments for this repository </h2><p id="use" class="blankslate-description"> Environments are used by your workflows for deployments. </p>`,
      checks: [['#new', 'New environment'], ['#none', 'There are no environments for this repository'], ['#use', 'Environments are used by your workflows for deployments.']]
    },
    {
      name: '設定（Pages）', path: '/settings/pages',
      body: `<p id="off"> GitHub Pages is currently disabled. Select a source below to enable GitHub Pages for this repository. <a href="/x">Learn more about configuring the publishing source for your site</a>. </p>`,
      checks: [['#off', 'GitHub Pages is currently disabled. Select a source below to enable GitHub Pages for this repository. <a>Learn more about configuring the publishing source for your site</a>.']]
    },
    {
      name: '設定（高度なセキュリティ）', path: '/settings/security_analysis',
      body: `<p class="ControlGroup-item-title"><span id="title" class="ControlGroup-item-title">Malware alerts</span></p><div class="ControlGroup-item-trailingVisual"><span id="rules" class="tmp-mr-3 color-fg-muted"> 1 rule enabled </span></div>
        <p id="auto" class="ControlGroup-item-description"> Automatically open pull requests for alerts with a patch. For advanced configuration, disable this setting and use <a href="/x">Dependabot rules</a>. </p>
        <div class="text-small color-fg-muted"> <span id="setup">Default setup</span><br> <span id="last">Last scan</span></div>`,
      checks: [['#title', 'Malware alerts'], ['#rules', '1 rule enabled'], ['#setup', 'Default setup'], ['#last', 'Last scan'],
        ['#auto', 'Automatically open pull requests for alerts with a patch. For advanced configuration, disable this setting and use <a>Dependabot rules</a>.']]
    }
  ];

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 固定の文言を訳し、名前と値は残す`, async () => {
      const dict = bundled(code);
      for (const { name, path, body, checks, placeholders = [], keeps = [] } of PAGES) {
        page = await loadPage({ url: REPO + path, dict, settings: { language: code }, body });
        for (const [selector, key, values = {}] of checks) {
          assert.ok(dict[key], `${name}: ${key}`);
          assert.equal(flat(page.document.querySelector(selector).textContent), flat(fill(dict[key], values)), `${name}: ${selector}`);
        }
        for (const [selector, key] of placeholders) assert.equal(page.document.querySelector(selector).placeholder, dict[key], `${name}: ${selector}`);
        for (const [selector, text] of keeps) assert.equal(page.text(selector), text, `${name}: ${selector}`);
        page.close();
      }
    });
  }
});

describe('トラフィックの件数が1のとき', () => {
  // GitHubは件数が1でも「1 Clones」のように複数形で出す（トラフィック画面のスクリプトで確認）
  const EXPECTED = {
    de: ['1 Klon', '1 eindeutige klonende Person', '1 Aufruf', '1 eindeutiger Besucher'],
    es: ['1 clon', '1 clonador único', '1 vista', '1 visitante único'],
    fr: ['1 clone', '1 cloneur unique', '1 vue', '1 visiteur unique'],
    'pt-BR': ['1 clone', '1 clonador único', '1 visualização', '1 visitante único']
  };
  const card = (text) => `<div class="ChartCardDescriptionText__7Lo3AT">${text}</div>`;

  for (const [code, singular] of Object.entries(EXPECTED)) {
    it(`${code}: 1は単数形、2は複数形で訳す`, async () => {
      const dict = bundled(code);
      const names = ['Clones', 'Unique cloners', 'Views', 'Unique visitors'];
      page = await loadPage({
        url: 'https://github.com/octo-org/demo/graphs/traffic',
        dict, settings: { language: code },
        body: [...names.map((name) => card(`1 ${name}`)), ...names.map((name) => card(`2 ${name}`))].join('')
      });
      const texts = [...page.document.querySelectorAll('[class^="ChartCard"]')].map((el) => el.textContent);
      assert.deepEqual(texts.slice(0, 4), singular);
      assert.deepEqual(texts.slice(4), names.map((name) => dict[`{count} ${name}`].replace('{count}', '2')));
    });
  }
});

describe('依存関係グラフのパッケージ名', () => {
  // 名前はどれも、辞書のキーと同じ文字にしている
  const row = (id) => `<li class="Box-row"><div data-test-selector="dg-repo-pkg-dependency">
    <a id="${id}-name" class="h4 Link--primary Link" data-hovercard-type="dependendency_graph_package" href="/octo-org/manifest">Manifest</a>
    <a href="/octo-org/demo/network/dependencies?q=relationship%3Atransitive"><span id="${id}-label" class="Label ml-2">Transitive</span></a></div>
    <span class="text-small color-fg-muted"><a id="${id}-file" data-test-selector="dg-repo-pkg-manifest" href="/octo-org/demo/blob/main/Manifest">Manifest</a> · Detected by <strong id="${id}-tool">Manifest</strong></span></li>`;

  it('依存関係の一覧では、初期表示でも後から追加された行でも訳さず、ラベルは訳す', async () => {
    const dict = bundled('ja');
    page = await loadPage({
      url: 'https://github.com/octo-org/demo/network/dependencies',
      dict, settings: { language: 'ja' },
      body: `<div id="dependencies"><ul id="list">${row('first')}</ul></div>`
    });
    page.document.querySelector('#list').insertAdjacentHTML('beforeend', row('added'));
    await page.settle();
    for (const id of ['first', 'added']) {
      assert.equal(page.text(`#${id}-name`), 'Manifest', id);
      assert.equal(page.text(`#${id}-file`), 'Manifest', id);
      assert.equal(page.text(`#${id}-tool`), 'Manifest', id);
      assert.equal(page.text(`#${id}-label`), dict.Transitive, id);
    }
  });

  it('依存元の画面では、パッケージの候補・オーナー名・リポジトリ名を訳さず、件数は訳す', async () => {
    const dict = bundled('ja');
    page = await loadPage({
      url: 'https://github.com/octo-org/demo/network/dependents',
      dict, settings: { language: 'ja' },
      body: `<details-menu><a id="option" class="select-menu-item" role="menuitemradio" aria-checked="false" href="/octo-org/demo/network/dependents?package_id=abc"><span class="select-menu-item-text"> Manifest </span></a></details-menu>
        <a id="count" class="btn-link" href="/octo-org/demo/network/dependents?dependent_type=PACKAGE&package_id=abc"><svg></svg> 2 Packages </a>
        <div class="Box-row" data-test-id="dg-repo-pkg-dependent"><span class="f5 color-fg-muted"><a id="org" data-hovercard-type="organization" href="/Manifest">Manifest</a> /
        <a id="repo" class="text-bold" data-hovercard-type="repository" href="/Manifest/Package">Package</a></span></div>`
    });
    assert.equal(page.text('#option').trim(), 'Manifest');
    assert.equal(page.text('#org'), 'Manifest');
    assert.equal(page.text('#repo'), 'Package');
    assert.equal(page.text('#count').trim(), dict['{count} Packages'].replace('{count}', '2'));
  });

  it('依存元の画面では、選択中のパッケージ名を選び直したあとも訳さず、隣の「Owner」は訳す', async () => {
    const dict = bundled('ja');
    const names = ['Manifest', 'Site', 'Package'];
    const menus = (selected) => `<details class="select-menu details-overlay">
        <summary id="selected" role="button" aria-label="Filter by Package" class="select-menu-button btn-sm btn"> <i>Package:</i> ${selected} </summary>
        <details-menu class="select-menu-modal"><div class="select-menu-list">${names.map((name) => `<a class="select-menu-item" role="menuitemradio" aria-checked="${name === selected}" href="/octo-org/demo/network/dependents?package_id=${name}"><span class="select-menu-item-text"> ${name} </span></a>`).join('')}</div></details-menu></details>
      <details id="owner-filter-select-menu" class="details-overlay"><summary id="owner" role="button" class="btn-link"> Owner<svg></svg> </summary></details>`;
    const check = (selected) => {
      const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
      assert.equal(text(page.document.querySelector('#selected')), `Package: ${selected}`);
      assert.deepEqual([...page.document.querySelectorAll('.select-menu-item-text')].map(text), names);
      assert.equal(text(page.document.querySelector('#owner')), dict.Owner);
    };
    page = await loadPage({
      url: 'https://github.com/octo-org/demo/network/dependents',
      dict, settings: { language: 'ja' },
      body: `<div id="dependents">${menus(names[0])}</div>`
    });
    check(names[0]);
    // 選び直すと、画面の中身が置き換わる
    for (const name of names.slice(1)) {
      page.document.querySelector('#dependents').innerHTML = menus(name);
      await page.settle();
      check(name);
    }
    // 表示の文字だけが変わる場合
    page.document.querySelector('#selected').lastChild.nodeValue = ' Manifest ';
    await page.settle();
    check('Manifest');
  });
});

describe('Organizationのモデレーション設定', () => {
  const BASE = 'https://github.com/organizations/acme/settings/';

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: Organization向けの説明文と、上限の件数を含む文を訳す`, async () => {
      const dict = bundled(code);
      const keyOf = (start) => Object.keys(dict).find((key) => key.startsWith(start));
      const same = (selector, expected) => assert.equal(flat(page.text(selector)), flat(expected), selector);
      const recent = keyOf('Users that have recently created their account will be unable to interact with this organization');
      const limit = 'Currently, users without write access can have up to <strong>{count}</strong> open pull requests at a time in each public repository in this organization. Draft pull requests do not count toward this limit.';
      const one = limit.replace('{count}', '1').replace('pull requests at', 'pull request at');
      const hint = keyOf('Enter a number from 1 to 1000. Users who have more open pull requests');
      page = await loadPage({ url: `${BASE}interaction_limits`, dict, settings: { language: code }, body: `<ul><li class="Box-row"><div class="pr-2">
        <p id="recent"> ${recent} </p><div class="d-flex"><span id="members"><svg></svg> Organization members </span></div></div></li></ul>
        <div class="org-pr-cap-toggler"><p id="one"> ${one} </p><p id="many"> ${limit.replace('{count}', '25')} </p><span id="hint" class="sr-only">${hint}</span></div>` });
      same('#recent', dict[recent]);
      same('#members', dict['Organization members']);
      same('#one', dict[one]);
      same('#many', dict[limit].replace('{count}', '25'));
      same('#hint', dict[hint]);
      page.close();

      const restrict = keyOf('Restrict users who are permitted to approve or request changes on pull requests in public repositories within');
      page = await loadPage({ url: `${BASE}code_review_limits`, dict, settings: { language: code }, body: `<p id="restrict"> ${restrict} </p>` });
      same('#restrict', dict[restrict]);
      page.close();

      const add = keyOf('You can add organization members or teams as moderators');
      page = await loadPage({ url: `${BASE}moderators`, dict, settings: { language: code }, body: `<p id="add"> ${add} </p>
        <input id="input" placeholder="Add a member or team"><div class="Box"><div id="empty" class="Box-body text-center"> You don't have any moderators for this organization. </div></div>` });
      same('#add', dict[add]);
      same('#empty', dict["You don't have any moderators for this organization."]);
      assert.equal(page.document.querySelector('#input').placeholder, dict['Add a member or team']);
    });
  }
});

describe('変数の検査', () => {
  it('変数の抜け・余分な変数・未対応の変数・固定の文言がないキーをエラーにする', () => {
    assert.deepEqual(variableErrors('Invite {user}', '{user} を招待'), []);
    assert.deepEqual(variableErrors('Code', 'コード'), []);
    assert.deepEqual(variableErrors('Install {app}', '{app} をインストール'), []);
    assert.deepEqual(variableErrors('Expires on {date}', '有効期限: {date}'), []);
    assert.deepEqual(variableErrors('On {branch},', '{branch} では、'), []);
    assert.equal(variableErrors('Invite {user}', '招待').length, 1);
    assert.equal(variableErrors('Invite', '{user} を招待').length, 1);
    assert.deepEqual(variableErrors('{count} keys', 'キー {count}個'), []);
    assert.equal(variableErrors('Invite {name}', '{name} を招待').length, 1);
    // 訳文だけに未対応の変数がある場合。そのまま画面に表示されてしまう
    assert.equal(variableErrors('Invite {user}', '{user} を招待 {name}').length, 1);
    assert.equal(variableErrors('Invite', '{name} を招待').length, 1);
    assert.equal(variableErrors('<strong>@{user}</strong>', '<strong>@{user}</strong>').length, 1);
  });
});

describe('件数や名前を含む一覧・ボタン・設定の文', () => {
  const GH = 'https://github.com';
  const REPO = `${GH}/octo-org/demo`;
  const NWO = { owner: 'octo-org', repo: 'demo' };
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const WATCHING = 'users are watching this repository. Click to change subscription settings.';
  const LAST_USED = 'Last used within the last';
  const MAXIMUM = 'Your enterprise has set a maximum limit of <strong>{count}</strong>';
  const tooltip = (id, text) => `<span id="${id}" class="prc-TooltipV2-Tooltip-tLeuB">${text}</span>`;
  // 各画面のHTMLは実際の画面の構造に合わせる。checksは [セレクター, 辞書のキー, 変数の値]、ariaは同じ形でaria-labelを、
  // keepsは [セレクター, 訳さずに残す文字列]。残す名前は、どれも辞書のキーと同じ文字にしている
  // GitHub Appの「権限とイベント」に並ぶ権限の名前と説明、イベントの名前
  const APP_PERMISSION_NAMES = [
    'GitHub App installation repository access',
    'Repository license policy',
    'Single file',
    'API Insights',
    'Blocking users',
    'Campaigns',
    'Copilot content exclusion',
    'Custom organization roles',
    'Custom properties for organizations',
    'Custom repository roles',
    'External custom properties for repositories',
    'Hosted runner custom images',
    'Issue Fields',
    'Issue Types',
    'Network configurations',
    'Organization Copilot metrics',
    'Organization IP allow list',
    'Organization announcement banners',
    'Organization bypass requests for secret scanning',
    'Organization codespaces',
    'Organization codespaces secrets',
    'Organization codespaces settings',
    'Organization credentials',
    'Organization dependabot secrets',
    'Organization dismissal requests for Dependabot',
    'Organization dismissal requests for code scanning',
    'Organization innersource vulnerabilities',
    'Organization private registries',
    'Organization verifiable domains',
    'Self-hosted runners',
    'Plugin gateway connections',
    'Copilot usage records',
    'Custom enterprise roles',
    'Enterprise AI controls',
    'Enterprise Copilot license management',
    'Enterprise Copilot metrics',
    'Enterprise IP allow list',
    'Enterprise Organization and Repository Policies',
    'Enterprise Ruleset',
    'Enterprise SCIM',
    'Enterprise access restrictions',
    'Enterprise billing',
    'Enterprise bypass requests',
    'Enterprise credentials',
    'Enterprise custom organization roles',
    'Enterprise custom properties for organizations',
    'Enterprise innersource vulnerabilities',
    'Enterprise license policy',
    'Enterprise organization installation repositories',
    'Enterprise organization installations',
    'Enterprise organizations',
    'Enterprise people',
    'Enterprise security products',
    'Enterprise settings',
    'Enterprise single sign-on',
    'Enterprise teams',
    'Enterprise two-factor authentication',
    'Enterprise verifiable domains'
  ];
  const APP_PERMISSION_TEXTS = [
    'Workflows, workflow runs and artifacts.',
    'Repository creation, deletion, settings, teams, and collaborators.',
    'Manage agent repository secrets.',
    'View, create, and manage agent tasks in a repository.',
    'Manage agent repository variables.',
    'Create and retrieve artifact metadata for a repository.',
    'Create and retrieve attestations for a repository.',
    'Checks on code.',
    'Access and manage code quality data for a repository.',
    'View and manage code scanning alerts.',
    'Create, edit, delete and list Codespaces.',
    'Manage the lifecycle of Codespaces, including starting and stopping.',
    'Access Codespaces metadata including the devcontainers and machine type.',
    'Restrict Codespaces user secrets modifications to specific repositories.',
    'Commit statuses.',
    'Repository contents, commits, branches, downloads, releases, and merges.',
    'View and manage Copilot cloud agent settings for a repository.',
    'Read and write repository custom properties values at the repository level, when allowed by the property.',
    'Retrieve Dependabot alerts.',
    'Manage Dependabot repository secrets.',
    'Deployments and deployment statuses.',
    'Discussions and related comments and labels.',
    'Manage repository environments.',
    'Manage which GitHub Apps can access a repository',
    'Issues and related comments, assignees, labels, and milestones.',
    'Retrieve license compliance alerts.',
    'Manage a repository\'s merge queues',
    'Search repositories, list collaborators, and access repository metadata.',
    'Packages published to the GitHub Package Platform.',
    'Retrieve Pages statuses, configuration, and builds, as well as create new builds.',
    'Manage classic projects within a repository.',
    'Pull requests and related comments, assignees, labels, milestones, and merges.',
    'Create repositories.',
    'View the repository license policy and check package compliance.',
    'View and manage repository security advisories.',
    'View and manage secret scanning alert dismissal requests',
    'View and manage secret scanning alerts.',
    'Review and manage repository secret scanning push protection bypass requests.',
    'Manage Actions repository secrets.',
    'Manage just a single file.',
    'Manage Actions repository variables.',
    'Manage the post-receive hooks for a repository.',
    'Update GitHub Action workflow files.',
    'View statistics on how the API is being used for an organization.',
    'Manage access to an organization.',
    'Manage agent organization secrets.',
    'Manage agent organization variables.',
    'View and manage users blocked by the organization.',
    'Manage campaigns.',
    'Allow this GitHub App to make Copilot requests billed to the organization where it is installed.',
    'View and manage Copilot Spaces for an organization.',
    'Manage Copilot cloud agent settings for an organization.',
    'Manage Copilot content exclusion rules for the organization.',
    'Create, edit, delete and list custom organization roles. View system organization roles.',
    'Read and write repository custom properties values and administer definitions at the organization level.',
    'Read and write organization custom properties values at the organization level, when allowed by the property.',
    'Create, edit, delete and list custom repository roles.',
    'View events triggered by an activity in an organization.',
    'View and edit external custom properties for repositories, and manage the app installations that provide them, at the organization level.',
    'Manage Copilot Business seats and settings',
    'View and manage hosted runner custom images available to an organization.',
    'Manage issue fields for an organization.',
    'Manage issue types for an organization.',
    'Organization members and teams.',
    'Manage model access for an organization.',
    'View and manage hosted compute network configurations available to an organization.',
    'View organization Copilot metrics.',
    'View and manage an organization IP allow list',
    'View and modify announcement banners for an organization.',
    'Review and manage secret scanning push protection bypass requests.',
    'Manage Codespaces for an organization.',
    'Manage Codespaces Secrets for an organization.',
    'Manage Codespaces settings for an organization.',
    'View and manage organization credentials',
    'Manage Dependabot organization secrets.',
    'Review and manage Dependabot alert dismissal requests.',
    'Review and manage code scanning alert dismissal requests.',
    'View and manage innersource vulnerabilities across the organization',
    'Manage private registries for an organization.',
    'Manage verifiable domains for an organization',
    'Manage personal access token requests from organization members.',
    'View and revoke personal access tokens that have been granted access to an organization.',
    'View an organization\'s plan.',
    'Manage projects for an organization.',
    'Review and manage secret scanning alert dismissal requests',
    'Manage Actions organization secrets.',
    'View and manage Actions self-hosted runners available to an organization.',
    'Manage Actions organization variables.',
    'Manage the post-receive hooks for an organization.',
    'View and manage users blocked by the user.',
    'Manage Codespaces user secrets.',
    'This application will receive your GitHub ID, your GitHub Copilot Chat session messages (not including messages sent to another application), and timestamps of provided GitHub Copilot Chat session messages. This permission must be enabled for Copilot Extensions.',
    'This application will receive bits of Editor Context (e.g. currently opened file) whenever you send it a message through Copilot Chat.',
    'Manage a user\'s email addresses.',
    'View events triggered by a user\'s activity.',
    'A user\'s followers',
    'View and manage a user\'s GPG keys.',
    'Create and modify a user\'s gists and comments.',
    'Interaction limits on repositories',
    'Manage issue fields for a user.',
    'Manage issue types for a user.',
    'Allows access to GitHub Models.',
    'View a user\'s plan.',
    'Manage plugin gateway connections, their MCP configuration, and MCP invocation through them.',
    'Manage a user\'s profile settings.',
    'View and manage a user\'s SSH signing keys.',
    'List and manage repositories a user is starring.',
    'List and change repositories a user is subscribed to.',
    'View enterprise Copilot API usage records.',
    'Manage enterprise custom roles and assignments.',
    'View repository custom properties and administer definitions at the enterprise level.',
    'Manage enterprise-wide AI controls configuration',
    'View Copilot subscription information and manage enterprise Copilot licenses',
    'View enterprise Copilot metrics.',
    'View and manage an enterprise IP allow list',
    'Allows GitHub Apps to manage enterprise policies governing repository and organization actions like creation, permissions, deploy keys, etc.',
    'View and manage rules for enterprise repositories',
    'View and manage enterprise SCIM configuration in an Enterprise Managed User enterprise.',
    'Manage enterprise access restrictions',
    'Access usage, budgets, cost centers, and payment information, and download GitHub Enterprise Server licenses for the enterprise',
    'View delegated bypass requests for enterprise rulesets',
    'View and manage enterprise credentials',
    'Create, edit, delete and list custom organization roles at the enterprise level. View system organization roles.',
    'View organization custom properties and administer definitions at the enterprise level.',
    'View and manage innersource vulnerabilities across the enterprise',
    'View and manage the enterprise license policy',
    'Manage repository access of GitHub Apps on Enterprise-owned organizations. Requesting this permission will prevent it from being installed on other enterprises.',
    'Manage installation of GitHub Apps on Enterprise-owned organizations. Requesting this permission will prevent it from being installed on other enterprises.',
    'Create and remove enterprise organizations',
    'Manage user access to the enterprise',
    'View and manage security products for the enterprise',
    'View and manage general enterprise settings',
    'View and manage enterprise single sign-on configuration',
    'Create, edit, remove and view enterprise teams',
    'View and manage enterprise two-factor authentication configuration',
    'Manage verifiable domains for an enterprise',
    'A GitHub App installation target is renamed.',
    'When this App is deleted and the associated hook is removed.',
    'Security advisory published, updated, or withdrawn.',
    'Deployment protection rule requested for an environment.',
    'Deployment review requested, approved or rejected',
    'License compliance alert closure request was created, cancelled, or received a response (approved or rejected).',
    'Merge Queue entry added',
    'Custom property values are changed for an organization',
    'When a message is dispatched from a repository.',
    'A manual workflow run is requested.'
  ];
  const APP_EVENTS = [
    'Installation target',
    'Security advisory',
    'Branch protection configuration',
    'Branch protection rule',
    'Code scanning alert',
    'Code scanning analysis',
    'Check run',
    'Check suite',
    'Commit comment',
    'Custom property',
    'Discussion',
    'Discussion comment',
    'Dependabot alert',
    'Deploy key',
    'Deployment',
    'Deployment protection rule',
    'Deployment review',
    'Deployment status',
    'Dismissal request code scanning',
    'Dismissal request dependabot',
    'Dismissal request license compliance',
    'Dismissal request secret scanning',
    'Exemption request push ruleset',
    'Exemption request secret scanning',
    'Issue comment',
    'Merge group',
    'Merge queue entry',
    'Organization custom property values',
    'Page build',
    'Personal access token request',
    'Projects v2 item',
    'Projects v2 status update',
    'Pull request review',
    'Pull request review comment',
    'Pull request review thread',
    'Push',
    'Registry package',
    'Release',
    'Repository dispatch',
    'Repository ruleset',
    'Security and analysis',
    'Secret scanning alert',
    'Secret scanning alert location',
    'Secret scanning custom pattern',
    'Secret scanning scan',
    'Team',
    'Team add',
    'Workflow dispatch',
    'Workflow job',
    'Workflow run',
    'Issue relates to',
    'Org block',
    'Repository advisory',
    'Create',
    'Custom property values',
    'Delete',
    'Fork',
    'Gollum',
    'Issues',
    'Label',
    'Meta',
    'Milestone',
    'Member',
    'Membership',
    'Organization',
    'Projects v2',
    'Public',
    'Pull request',
    'Repository',
    'Star',
    'Status',
    'Watch',
    'Issue dependencies',
    'Sub issues'
  ];
  // コントリビューターの画面の期間は、GitHubがブラウザーの言語で表示する
  const CONTRIBUTOR_DATES = [
    ['ja', '2026年9月19日', '2026年12月20日'], ['ko', '2026년 9월 19일', '2026년 12월 20일'], ['pt', '19 de setembro de 2026', '20 de dezembro de 2026'],
    ['de', '19. September 2026', '20. Dezember 2026'], ['en', 'September 19, 2026', 'December 20, 2026'], ['ru', '19 сентября 2026 г.', '20 декабря 2026 г.']
  ];
  const PULSE_ITEMS = [
    ['releases published', 'release published'], ['pull requests merged', 'pull request merged'], ['pull requests opened', 'pull request opened'],
    ['issues closed', 'issue closed'], ['issues opened', 'issue opened']
  ];
  const COMMUNITY_CHARTS = [
    ['Contribution activity', 'Count of total contribution activity to Discussions, Issues, and PRs'],
    ['Discussions page views', 'Total page views to Discussions segmented by logged in vs anonymous users.'],
    ['Discussions daily contributors', 'Count of unique users who have reacted, upvoted, marked an answer, commented, or posted in the selected period.'],
    ['Discussions new contributors', 'Count of unique new users to Discussions who have reacted, upvoted, marked an answer, commented, or posted in the selected period.']
  ];
  // 期間の日付は、GitHubがブラウザーの言語の数字だけの表記で表示する
  const METRICS_DATES = [['2026/12/1', '2026/12/31'], ['12/1/2026', '12/31/2026'], ['1.12.2026', '31.12.2026'], ['01/12/2026', '31/12/2026'], ['2026. 12. 1.', '2026. 12. 31.']];
  const METRICS_CARDS = [
    ['Avg job run time', 'Average run time of jobs in this repository'],
    ['Avg job queue time', 'Average queue time of jobs in this repository'],
    ['Job failure rate', 'Failure rate across jobs in this repository'],
    ['Failed job usage', 'Total minutes used across failed jobs in this repository']
  ];
  const METRICS_COLUMNS = ['Job', 'Has job failures', 'Avg run time', 'Avg queue time', 'Failure rate', 'Runner labels'];
  const CODE_SCANNING_TIPS = Object.keys(bundled('ja')).filter((key) => key.startsWith('<strong>ProTip!</strong>') && /CodeQL|code scanning/.test(key));
  const PAGES = [
    {
      name: 'Actionsの使用状況メトリクス', url: 'https://github.com/octocat/Star/actions/metrics/usage',
      body: `<div class="ContentBody__x"><span class="prc-TooltipV2-Tooltip-tLeuB" id="sidebar">Open sidebar</span></div><button><span class="prc-Button-Label-FWkx3"><span class="f5" id="period">Period: Current week (Mon-Sun)</span></span></button>
        ${METRICS_DATES.map((_, i) => `<div class="prc-PageHeader-Description-w-ejP"><span id="from${i}"></span></div><div class="prc-PageHeader-Description-w-ejP"><span id="range${i}"></span></div>`).join('')}
        <div class="DataCard__C mx-2"><p class="Text__b" id="minutes">Total minutes across all workflows in this repository for current week (mon-sun)</p></div><nav aria-label="Metrics" id="nav"><h2 id="heading">Metrics navigation</h2></nav>
        <button aria-label="Advanced filter dialog" id="filter"></button><div><button aria-label="Download report" id="download"></button><span role="tooltip" class="prc-TooltipV2-Tooltip-tLeuB" id="tip">Download report</span></div>
        <table><thead><tr><th class="TableHeader"><button id="runs">Job runs</button></th><th class="TableHeader" id="labels">Runner labels</th></tr></thead><tbody><tr><td><div class="truncateFull__V prc-Truncate-Truncate-2G1eo"><a href="/octocat/Star/actions/workflows/x.yml" id="workflow">Release</a></div></td>
          <td><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="row">Row Actions</span></td></tr></tbody></table>
        <ul role="menu"><li role="menuitemradio" id="month">Current month</li><li role="menuitem" id="performance">View performance</li></ul>
        <div role="dialog"><h1 id="advanced">Advanced filters</h1><h3 id="build">Build complex filter queries</h3><span id="start">To start building your query add your first filter using the button below.</span><button id="add">Add a filter</button></div>`,
      prepare: (document) => METRICS_DATES.forEach(([date, date2], i) => {
        document.querySelector(`#from${i}`).append(`Showing data from ${date} to `, document.createElement('relative-time'));
        document.querySelector(`#range${i}`).append(`Showing data from ${date} to ${date2}`);
      }),
      checks: [['#sidebar', 'Open sidebar'], ['#period', 'Period: Current week (Mon-Sun)'], ...METRICS_DATES.flatMap(([date, date2], i) => [[`#from${i}`, 'Showing data from {date} to', { date }], [`#range${i}`, 'Showing data from {date} to {date2}', { date, date2 }]]),
        ['#minutes', 'Total minutes across all workflows in this repository for current week (mon-sun)'], ['#heading', 'Metrics navigation'], ['#tip', 'Download report'], ['#runs', 'Job runs'], ['#labels', 'Runner labels'], ['#row', 'Row Actions'], ['#month', 'Current month'],
        ['#performance', 'View performance'], ['#advanced', 'Advanced filters'], ['#build', 'Build complex filter queries'], ['#start', 'To start building your query add your first filter using the button below.'], ['#add', 'Add a filter']],
      aria: [['#nav', 'Metrics'], ['#filter', 'Advanced filter dialog'], ['#download', 'Download report']],
      keeps: [['#workflow', 'Release']]
    },
    {
      name: 'Actionsのパフォーマンスメトリクス', url: 'https://github.com/octocat/Star/actions/metrics/performance',
      body: `${METRICS_CARDS.map(([title, text], i) => `<div class="DataCard__C"><div><h2 id="title${i}">${title}</h2></div><p class="Text__b" id="text${i}">${text} for last 90 days</p></div>`).join('')}
        <table><thead><tr>${METRICS_COLUMNS.map((name, i) => `<th class="TableHeader"><button id="column${i}">${name}</button></th>`).join('')}</tr></thead></table>`,
      checks: [...METRICS_CARDS.flatMap(([title, text], i) => [[`#title${i}`, title], [`#text${i}`, `${text} for last 90 days`]]), ...METRICS_COLUMNS.map((name, i) => [`#column${i}`, name])]
    },
    {
      name: 'コードスキャンの一覧', url: 'https://github.com/octocat/Star/security/code-scanning',
      body: `<header><div class="js-stale-session-flash flash"><button></button><tool-tip role="tooltip" class="sr-only" id="flash">Dismiss alert</tool-tip></div></header>
        <a class="Button" href="#"><span class="Button-label"><span id="open">9 Open</span></span></a><button><span class="Button-label"><span id="closed">1 Closed</span></span></button><button id="language">Language</button><button id="tool">Tool</button><button id="rule">Rule</button>
        <label class="sr-only" id="all">Select all alerts</label><div class="js-scanning-alert-bulk-actions"><span role="status" id="selected"> <span>2</span> selected </span><form><button id="dismiss">Dismiss alerts</button><tool-tip role="tooltip" id="some">Some selected alerts have been fixed and cannot be reopened.</tool-tip></form></div>
        <ul role="menu"><li role="presentation"><div id="reason">Filter by closure reason</div></li><li role="menuitemradio" id="positive">False positive</li><li role="menuitemradio" id="important">Most important</li></ul>
        <ul role="menu"><li role="none"><div class="ActionList-sectionDivider-title" id="severity"> Filter by severity </div></li>${'<li role="none"><a role="menuitemcheckbox" href="#"> <span>x</span> </a></li>'.repeat(60)}</ul>
        <ul class="js-alert-list"><li class="Box-row"><label class="sr-only" id="select"> Select alert #11 </label><a class="Link--primary" href="/octocat/Star/security/code-scanning/11" id="title">Releases</a>
            <tool-tip role="tooltip" class="sr-only" id="high">Filter alerts by 'high' severity.</tool-tip><a class="Label Label--secondary" id="test"> Test </a>
            <div class="text-small color-fg-muted mt-1" id="row"> <span>#11</span> opened <relative-time></relative-time> • <a class="Link--secondary" href="#">Detected by
          <b id="name">Projects</b></a> in <span><a class="Link--secondary" href="#" id="path">Star</a> :891</span> </div></li>
          <li class="Box-row"><div class="text-small color-fg-muted mt-1" id="fixed"> <span>#1</span> closed as <a class="Link--secondary" href="#">fixed</a> <relative-time></relative-time> </div></li></ul>
        ${CODE_SCANNING_TIPS.map((tip, i) => `<div class="protip" id="protip${i}"> <svg></svg> ${tip.replace('<a>', '<a href="#">')} </div>`).join('')}
        <h2 class="blankslate-heading" id="none">No results matched your search.</h2><div role="dialog"><span id="tools">All tools working correctly</span><a href="#" id="manage">Manage tools</a><div role="option" id="candidate">Releases</div></div>
        <h3 id="word">fixed</h3><h3 id="in">in</h3><h3 id="label">Test</h3>`,
      checks: [['#flash', 'Dismiss'], ['#open', '{count} Open', { count: 9 }], ['#closed', '{count} Closed', { count: 1 }], ['#language', 'Language'], ['#tool', 'Tool'], ['#rule', 'Rule'], ['#all', 'Select all alerts'], ['#dismiss', 'Dismiss alerts'],
        ['#some', 'Some selected alerts have been fixed and cannot be reopened.'], ['#reason', 'Filter by closure reason'], ['#positive', 'False positive'], ['#important', 'Most important'], ['#severity', 'Filter by severity'], ['#select', 'Select alert #{count}', { count: 11 }],
        ['#high', "Filter alerts by 'high' severity."], ['#test', 'Test'], ...CODE_SCANNING_TIPS.map((tip, i) => [`#protip${i}`, tip]), ['#none', 'No results matched your search.'], ['#tools', 'All tools working correctly'], ['#manage', 'Manage tools']],
      keeps: [['#title', 'Releases'], ['#name', 'Projects'], ['#path', 'Star'], ['#candidate', 'Releases'], ['#word', 'fixed'], ['#in', 'in'], ['#label', 'Test']],
      extra: (dict) => {
        assert.equal(flat(page.text('#selected')), flat(`2${dict.selected}`));
        assert.equal(flat(page.text('#row')), flat(`#11${dict.opened}•${dict['Detected by']}Projects${dict.in}Star:891`));
        assert.equal(flat(page.text('#fixed')), flat(`#1${dict['closed as']}${dict.fixed}`));
      }
    },
    {
      name: 'コードスキャンのアラート', url: 'https://github.com/octocat/Star/security/code-scanning/11',
      body: `<h1 class="h2 text-wrap-balance"><span id="title">Releases</span> <span>#11</span></h1><button id="dismiss">Dismiss alert</button><span class="prc-StateLabel-StateLabel-Iawzp" id="state"><svg></svg>Fixed</span>
        <span class="fgColor-muted lh-condensed" id="branch">On branch <span class="branch-name">Star</span><span>•</span><relative-time></relative-time></span>
        <div class="js-suggested-fix-partial"><p class="m-0 tmp-m-0" id="autofix"> Speed up the remediation of this alert with <a href="https://docs.github.com/x">Copilot Autofix for CodeQL</a> </p><button id="generate">Generate fix</button></div><h2 class="sr-only" id="snippet">Code snippet</h2>
        <div class="flex-self-center lh-default py-1"><a class="Link--primary" href="/octocat/Star/blob/abc/Star#L1" id="path">Star</a><span class="Label" id="test">Test</span></div>
        <h3 id="ruleId">Rule ID</h3><div class="Box-header"><div><h3 id="query">Query</h3><a class="Link--primary d-block f6" href="https://github.com/github/codeql/blob/abc/x.ql" id="source">View source</a></div></div><button id="less">Show less</button><div class="Box-body markdown-body"><h2 id="help">Security</h2></div>
        <div class="code-scanning-timeline"><div class="TimelineItem-body"><div><span class="text-bold" id="first"> First detected in commit </span><relative-time></relative-time></div></div>
          <div class="TimelineItem-body"><div><span class="text-bold" id="appeared"> Appeared in branch <span class="branch-name text-bold">Star</span> </span></div></div><div class="TimelineItem-body"><div><a class="Link--primary Link text-bold" href="#" id="run">Release</a></div><dialog><div class="signed-commit-footer"><a class="Link--inTextBlock" href="https://docs.github.com/x" id="vigilant">Learn about vigilant mode</a></div></dialog></div></div>
        <h3 id="affected">Affected branches</h3><div class="MetadataSidebarContent__D"><ul><li><span class="branch-name f6" id="name">Star</span><span class="ml-1 prc-Label-Label-qG-Zu" id="default">default</span><span class="prc-ActionList-Description-Z-EZJ" id="detected">First detected <relative-time></relative-time></span>
            <span class="prc-ActionList-Description-Z-EZJ" id="via">Fixed <relative-time></relative-time> via commit 40f1ace</span></li></ul></div>
        <div class="MetadataSidebarContent__D"><span id="nobody">No one - <button id="assign">assign yourself</button></span><ul><li><a href="/Projects" id="person">Projects</a></li></ul></div><div class="MetadataSidebarContent__D"><span id="issue">Link an issue to this alert.</span></div>
        <div class="MetadataSidebarContent__D"><div class="MetadataSidebarContent__D" id="link"></div></div><div class="MetadataSidebarContent__D"><div class="color-fg-muted" id="nothing">No linked branches or pull requests.</div><ul><li><a href="/octocat/Star/pull/1" id="pull">Releases</a></li></ul></div>
        <button><span class="prc-Button-Label-FWkx3"><span class="pl-1"><span class="sr-only" id="weakness">Weakness</span> CWE-20</span></span></button>
        <div role="dialog"><h1 id="heading">Dismiss alert</h1><div id="select">Select a reason to dismiss this alert.</div><label id="tests">Used in tests</label><span id="valid">This alert is not valid</span><span id="max"></span><textarea placeholder="Add a comment about this dismissal" id="comment"></textarea>
          <div class="prc-Dialog-Footer-PMeQk"><button id="cancel">Cancel</button><div><button id="confirm">Dismiss</button></div></div></div><div role="dialog"><h1 id="people">Assign up to 10 people to this alert</h1><div role="option" id="candidate">Star</div></div>
        <button id="banner">Dismiss</button><h3 id="word">default</h3><button aria-label="Star branch" id="current">Star</button>`,
      prepare: (document) => {
        document.querySelector('#max').append('Max ', '280', ' characters');
        document.querySelector('#link').innerHTML = 'Link a branch, pull request, or<!-- --> <button aria-label="Create a new branch"><span class="prc-Button-ButtonContent-Iohp5"><span class="prc-Button-Label-FWkx3">create a new branch</span></span></button> <!-- -->to start working on this alert.';
      },
      checks: [['#dismiss', 'Dismiss alert'], ['#state', 'Fixed'], ['#autofix', 'Speed up the remediation of this alert with <a>Copilot Autofix for CodeQL</a>'], ['#generate', 'Generate fix'], ['#snippet', 'Code snippet'], ['#test', 'Test'], ['#ruleId', 'Rule ID'],
        ['#query', 'Query'], ['#source', 'View source'], ['#less', 'Show less'], ['#vigilant', 'Learn about vigilant mode'], ['#first', 'First detected in commit'], ['#affected', 'Affected branches'], ['#default', 'default'], ['#detected', 'First detected'], ['#issue', 'Link an issue to this alert.'], ['#nothing', 'No linked branches or pull requests.'],
        ['#weakness', 'Weakness'], ['#heading', 'Dismiss alert'], ['#select', 'Select a reason to dismiss this alert.'], ['#tests', 'Used in tests'], ['#valid', 'This alert is not valid'], ['#max', 'Max {count} characters', { count: 280 }], ['#cancel', 'Cancel'],
        ['#confirm', 'Dismiss alert'], ['#people', 'Assign up to {count} people to this alert', { count: 10 }], ['#banner', 'Dismiss']],
      keeps: [['#title', 'Releases'], ['#path', 'Star'], ['#help', 'Security'], ['#run', 'Release'], ['#name', 'Star'], ['#person', 'Projects'], ['#pull', 'Releases'], ['#candidate', 'Star'], ['#via', 'Fixed  via commit 40f1ace'], ['#current', 'Star'], ['#word', 'default']],
      extra: (dict) => {
        assert.equal(flat(page.text('#branch')), flat(`${dict['On branch']}Star•`));
        assert.equal(flat(page.text('#appeared')), flat(`${dict['Appeared in branch']}Star`));
        assert.equal(flat(page.text('#nobody')), flat(dict['No one -'] + dict['assign yourself']));
        assert.equal(flat(page.text('#link')), flat(dict['Link a branch, pull request, or'] + dict['create a new branch'] + dict['to start working on this alert.']));
        assert.equal(page.document.querySelector('#comment').placeholder, dict['Add a comment about this dismissal']);
      }
    },
    {
      name: 'プルリクエストの受信トレイ', url: 'https://github.com/pulls/inbox',
      body: `<aside><nav><a href="/pulls/inbox">Inbox</a></nav><div class="container__X"><div class="headerRow__9"><button>+</button><span class="prc-TooltipV2-Tooltip-tLeuB" id="create">Create view</span></div><p class="emptyState__m" id="saved">No saved views</p></div></aside>
        <button aria-label="Filter by age: Last month" id="age"><span class="prc-Button-Label-FWkx3" id="updated">Updated: Last month</span></button>
        <ul role="menu"><li role="menuitemcheckbox"><span id="default">Set as default view</span><span id="visiting"></span></li><li role="menuitem" id="customize">Customize sections</li><li role="menuitemradio" id="year">Last year</li><li role="menuitemradio" id="any">Any time</li></ul>
        <section><div class="sectionHeader__V"><button aria-label="Expand Needs your teams' review" id="expand"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="expandTip">Expand</span><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="about">About the “Ready to merge” section</span></div>
          <div role="status"><div class="prc-Blankslate-Container-Vr9Ce"><div class="prc-Blankslate-Blankslate-Eihy3"><h3 id="caught">All caught up</h3><p id="appear">Pull requests that are ready to merge will appear here.</p></div></div></div></section>
        <ul><li aria-label="Releases. octo-org/Star#9"><a href="/octo-org/Star/pull/9" id="title">Releases</a><div class="container__W description__X"><div class="default__o" id="meta"></div></div></li>
          <li aria-label="Releases. octo-org/Star#8"><span data-testid="timestamp-container"><span>·</span><button class="filterLink__O" id="author">Projects</button><span id="opened"> opened </span><relative-time>Dec 18, 2026</relative-time></span></li></ul>
        <div><div class="content__k"><p class="description__u" id="popover">Your pull requests that are ready to merge</p><ul><li><div class="queryLabel__T" id="label">Failing checks</div><div class="queryRow__8"><code id="query">Star</code>
          <button aria-label="Copy query for Failing checks to clipboard" id="copy"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="search">Open search for Failing checks</span></div></li></ul></div></div>
        <div role="dialog"><h1 id="sections">Customize sections</h1><section><h3 id="customize-sections-visible-heading">Visible</h3><div><button aria-label="Move Merging" id="move"></button><span id="merging">Merging</span><span id="queue">Your pull requests that are currently merging or are in the merge queue</span><span id="more">More options for Merging</span></div>
          <div id="drag">
    To pick up a draggable item, press the space bar.
    While dragging, use the arrow keys to move the item.
    Press space again to drop the item in its new position, or press escape to cancel.
  </div></section><h3 id="hidden">Hidden</h3><button id="reset">Reset to default</button></div><h3 id="word">opened</h3>`,
      prepare: (document) => {
        document.querySelector('#visiting').append('Default to this view when visiting ', '/pulls');
        document.querySelector('#meta').append('octo-org/Star', '#', '9', ' •', ' ', 'Projects', ' ', '• Updated ', document.createElement('relative-time'));
      },
      checks: [['#create', 'Create view'], ['#saved', 'No saved views'], ['#updated', 'Updated: Last month'], ['#default', 'Set as default view'], ['#visiting', 'Default to this view when visiting /pulls'], ['#customize', 'Customize sections'],
        ['#year', 'Last year'], ['#any', 'Any time'], ['#expandTip', 'Expand'], ['#about', 'About the “Ready to merge” section'], ['#caught', 'All caught up'], ['#appear', 'Pull requests that are ready to merge will appear here.'],
        ['#opened', 'opened'], ['#popover', 'Your pull requests that are ready to merge'], ['#label', 'Failing checks'], ['#search', 'Open search for Failing checks'], ['#sections', 'Customize sections'], ['#customize-sections-visible-heading', 'Visible'],
        ['#merging', 'Merging'], ['#queue', 'Your pull requests that are currently merging or are in the merge queue'], ['#more', 'More options for Merging'], ['#hidden', 'Hidden'], ['#reset', 'Reset to default'],
        ['#drag', 'To pick up a draggable item, press the space bar. While dragging, use the arrow keys to move the item. Press space again to drop the item in its new position, or press escape to cancel.']],
      aria: [['#age', 'Filter by age: Last month'], ['#expand', "Expand Needs your teams' review"], ['#copy', 'Copy query for Failing checks to clipboard'], ['#move', 'Move Merging']],
      keeps: [['#title', 'Releases'], ['#author', 'Projects'], ['#query', 'Star'], ['#word', 'opened']],
      extra: (dict) => assert.equal(flat(page.text('#meta')), flat(`octo-org/Star#9 • Projects ${dict['• Updated']}`))
    },
    {
      name: 'プルリクエストの検索', url: 'https://github.com/pulls/search',
      body: '<div class="prc-Blankslate-Blankslate-Eihy3"><div id="enter">Enter a query to start searching.</div><p id="learn"><a href="https://docs.github.com/x">Learn more about searching and filtering pull requests.</a></p></div>',
      checks: [['#enter', 'Enter a query to start searching.'], ['#learn', 'Learn more about searching and filtering pull requests.']]
    },
    {
      name: 'コミュニティのグラフ', url: 'https://github.com/octocat/Star/graphs/community',
      body: `<button><span id="period"><b>Last 30 days</b></span></button><div class="ContentBody__x"><span class="prc-TooltipV2-Tooltip-tLeuB" id="sidebar">Open sidebar</span></div>
        ${COMMUNITY_CHARTS.map(([title, description], i) => `<div class="Subhead"><h3 class="Subhead-heading" id="title${i}">        ${title}\n</h3><div class="Subhead-description" id="description${i}">        ${description}\n</div></div>`).join('')}
        <div class="graph-canvas js-graph"><div class="graph-loading msg"><p id="crunching">Crunching the latest data, just for you. Hang tight…</p></div><div class="graph-empty msg"><h4 id="empty">Not enough data yet.</h4><p id="week">It usually takes about a week to populate this chart.</p>
          <p><a class="Link" href="https://docs.github.com/x" id="read">Read more about insights</a></p></div><div class="graph-error flash"><p id="error">We tried our best, but the graph wouldn’t load. Try reloading the page.</p></div><svg class="viz"><text id="legend">issues</text></svg></div>`,
      checks: [['#period', 'Last 30 days'], ['#sidebar', 'Open sidebar'], ...COMMUNITY_CHARTS.flatMap(([title, description], i) => [[`#title${i}`, title], [`#description${i}`, description]]),
        ['#crunching', 'Crunching the latest data, just for you. Hang tight…'], ['#empty', 'Not enough data yet.'], ['#week', 'It usually takes about a week to populate this chart.'], ['#read', 'Read more about insights'],
        ['#error', 'We tried our best, but the graph wouldn’t load. Try reloading the page.']],
      keeps: [['#legend', 'issues']]
    },
    {
      name: 'コントリビューター', url: 'https://github.com/octocat/Star/graphs/contributors',
      body: `<nav><a href="/octocat/Star/graphs/x" id="nav">Repository insights</a></nav><h1 id="insights"></h1><div class="prc-PageHeader-Description-w-ejP" id="weekly"></div><div class="prc-PageHeader-Description-w-ejP" id="named"></div>
        <button><span class="prc-Button-Label-FWkx3"><span id="period">Period</span>: <!-- --><b id="range">Last 3 months</b></span></button><button><span class="color-fg-muted" id="kind">Contributions:</span></button>
        <ul role="menu"><li role="menuitem" id="m1">Last month</li><li role="menuitem" id="m6">Last 6 months</li><li role="menuitem" id="m12">Last 12 months</li><li role="menuitem" id="m24">Last 24 months</li><li role="menuitem" id="additions">Additions</li><li role="menuitem" id="deletions">Deletions</li></ul>
        ${['Commits', 'Additions', 'Deletions'].map((kind) => `<h3 id="over${kind}"></h3><h3><a href="/Release" id="user${kind}">Release</a><span class="sr-only" id="of${kind}">'s ${kind}</span></h3>`).join('')}
        ${['ja', 'ko', 'pt', 'de', 'en', 'ru'].map((code) => `<div class="ChartCardDescriptionText__7Lo3AT"><span id="date-${code}"></span></div>`).join('')}
        <div class="ChartCardDescriptionText__7Lo3AT"><a href="/octocat/Star/commits?author=octocat" id="many"></a><a href="/octocat/Star/commits?author=octocat" id="single"></a></div>`,
      prepare: (document) => {
        const add = (selector, ...texts) => document.querySelector(selector).append(...texts);
        add('#insights', 'Insights: ', 'octocat/Star');
        add('#weekly', 'Contributions per week to ', 'feature/star-1.0', ', excluding merge commits');
        add('#named', 'Contributions per week to ', 'Star', ', excluding merge commits');
        for (const kind of ['Commits', 'Additions', 'Deletions']) add(`#over${kind}`, kind, ' over time');
        for (const [code, from, to] of CONTRIBUTOR_DATES) add(`#date-${code}`, 'Weekly from ', from, ' to ', to);
        add('#many', '1,058', ' commit', 's');
        add('#single', '1', ' commit');
      },
      checks: [['#nav', 'Repository insights'], ['#insights', 'Insights: {owner}/{repo}', { owner: 'octocat', repo: 'Star' }],
        ...[['#weekly', 'feature/star-1.0'], ['#named', 'Star']].map(([selector, branch]) => [selector, 'Contributions per week to {branch}, excluding merge commits', { branch }]),
        ['#period', 'Period'], ['#range', 'Last 3 months'], ['#kind', 'Contributions:'], ['#m1', 'Last month'], ['#m6', 'Last 6 months'], ['#m12', 'Last 12 months'], ['#m24', 'Last 24 months'],
        ['#additions', 'Additions'], ['#deletions', 'Deletions'],
        ...['Commits', 'Additions', 'Deletions'].flatMap((kind) => [[`#over${kind}`, `${kind} over time`], [`#of${kind}`, `'s ${kind}`]]),
        ...CONTRIBUTOR_DATES.map(([code, date, date2]) => [`#date-${code}`, 'Weekly from {date} to {date2}', { date, date2 }]),
        ['#many', '{count} commits', { count: '1,058' }], ['#single', '1 commit']],
      keeps: ['Commits', 'Additions', 'Deletions'].map((kind) => [`#user${kind}`, 'Release'])
    },
    {
      name: 'パルスの集計', url: 'https://github.com/octocat/Star/pulse',
      body: `<ul><li class="Box-row p-0 d-flex"><div class="col-12 col-md-6"><div class="mt-2" id="active"><span>22</span> Active pull requests</div></div></li></ul>
        <p class="text__7QDnh9"><span id="excluding">Excluding merges, </span><strong id="authors"></strong><span id="pushed"></span><strong><span id="commits"></span></strong><span id="to"></span><strong id="one">1 commit</strong><span id="all"> to all branches.</span></p>
        <p class="text__7QDnh9"><span id="on"></span><strong id="files"></strong><span id="changed"></span><a class="lines-changed Link--muted" id="lines" href="/octocat/Star/compare/main@%7B1%7D...main"><strong>1,864</strong> <strong>additions</strong><span> and </span><strong>2,243</strong> <strong>deletions</strong></a></p>
        <p class="text__7QDnh9"><strong id="author">1 author</strong><span id="has"> has pushed </span></p><p class="text__7QDnh9"><strong id="file">1 file</strong><span id="hasChanged"> has changed and there have been </span></p>
        ${PULSE_ITEMS.flatMap(([many, single], i) => [[many, 3, 'people'], [many, 1, 'person'], [single, 1, 'person']].map(([item, people, word], j) =>
          `<h3><span class="inner__x" id="h${i}${j}"><svg></svg> <strong>${j === 2 ? 1 : 16}</strong> ${item} by <strong>${people}</strong> ${word}</span></h3>`)).join('')}
        <h3><span id="unresolved"><svg></svg> <strong>45</strong> Unresolved conversations</span></h3><h3><span id="unresolved1"><svg></svg> <strong>1</strong> Unresolved conversation</span></h3>
        <ul>${['merged', 'opened', 'closed'].map((word) => `<li><a class="h4" href="/octocat/Star/pull/1" id="title-${word}">Releases</a><p class="color-fg-muted text-small"><span class="num">#1</span> <span></span><relative-time>Dec 23, 2026</relative-time></p></li>`).join('')}</ul>
        <section><p class="description__8NIH2l" id="sometimes">Sometimes conversations happen on old items that aren't yet closed. Here is a list of all the Issues and Pull Requests with unresolved conversations.</p><ul><li><p class="color-fg-muted text-small" id="commented"><span class="num">#2</span></p></li></ul></section><h3 id="word">merged</h3><h3 id="comments">new comments</h3>`,
      prepare: (document) => {
        const add = (selector, ...texts) => document.querySelector(selector).append(...texts);
        add('#authors', '6', ' ', 'authors');
        add('#pushed', ' ', 'have', ' pushed ');
        add('#commits', '17', ' ', 'commits');
        add('#to', ' to ', 'Star', ' and ');
        add('#on', 'On ', 'Star', ', ');
        add('#files', '84', ' ', 'files');
        add('#changed', ' ', 'have', ' changed and there have been ');
        add('#commented', ' commented on', ' ', document.createElement('relative-time'), ' • ', ' ', 'new comments');
        for (const word of ['merged', 'opened', 'closed']) document.querySelector('li p > span:empty').replaceWith(word, ' ');
      },
      checks: [['#excluding', 'Excluding merges,'], ['#authors', '{count} authors', { count: 6 }], ['#pushed', 'have pushed'], ['#commits', '{count} commits', { count: 17 }], ['#to', 'to {branch} and', { branch: 'Star' }],
        ['#one', '1 commit'], ['#all', 'to all branches.'], ['#on', 'On {branch},', { branch: 'Star' }], ['#files', '{count} files', { count: 84 }], ['#changed', 'have changed and there have been'],
        ['#lines', '<strong>{count}</strong> <strong>additions</strong> <span>and</span> <strong>{count2}</strong> <strong>deletions</strong>', { count: '1,864', count2: '2,243' }],
        ['#author', '1 author'], ['#has', 'has pushed'], ['#file', '1 file'], ['#hasChanged', 'has changed and there have been'],
        ...PULSE_ITEMS.flatMap(([many, single], i) => [
          [`#h${i}0`, `<strong>{count}</strong> ${many} by <strong>{count2}</strong> people`, { count: 16, count2: 3 }],
          [`#h${i}1`, `<strong>{count}</strong> ${many} by <strong>1</strong> person`, { count: 16 }], [`#h${i}2`, `<strong>1</strong> ${single} by <strong>1</strong> person`]]),
        ['#unresolved', '<strong>{count}</strong> Unresolved conversations', { count: 45 }], ['#unresolved1', '<strong>1</strong> Unresolved conversation'],
        ['#sometimes', "Sometimes conversations happen on old items that aren't yet closed. Here is a list of all the Issues and Pull Requests with unresolved conversations."]],
      keeps: [['#title-merged', 'Releases'], ['#title-opened', 'Releases'], ['#title-closed', 'Releases'], ['#word', 'merged'], ['#comments', 'new comments']],
      extra: (dict) => {
        assert.equal(flat(page.text('#commented')), flat(`#2 ${dict['commented on']} • ${dict['new comments']}`));
        assert.equal(flat(page.text('#active')), flat(`22 ${dict['Active pull requests']}`));
        for (const [i, word] of ['merged', 'opened', 'closed'].entries()) {
          assert.equal(flat(page.document.querySelectorAll('li p')[i].textContent), flat(`#1 ${dict[word]} Dec 23, 2026`), word);
        }
      }
    },
    {
      name: 'ネットワーク', url: 'https://github.com/octocat/Star/network',
      body: `<h2 id="title">Network graph</h2><react-partial class="loaded"><div><button>x</button><span id="options" class="prc-TooltipV2-Tooltip-tLeuB">Chart options</span><span class="prc-VisuallyHidden-VisuallyHidden-Q0qSB" id="hidden">The network graph is also available as a data table.</span></div></react-partial>
        <ul role="menu"><li role="menuitem" id="table">View graph data as a table</li></ul><div class="clearfix"><p class="info" id="info">Timeline of the most recent commits to this repository and its network ordered by most recently pushed to and updated daily.</p></div>`,
      checks: [['#title', 'Network graph'], ['#options', 'Chart options'], ['#hidden', 'The network graph is also available as a data table.'], ['#table', 'View graph data as a table'],
        ['#info', 'Timeline of the most recent commits to this repository and its network ordered by most recently pushed to and updated daily.']]
    },
    {
      name: 'フォークの一覧', url: 'https://github.com/octocat/Star/forks',
      body: `<h1 id="repos-insights-page-heading">Insights: octocat/Star</h1><h2 class="prc-PageHeader-Title-p0Mgh" id="title">Forks</h2><div><a class="Link text-small color-fg-muted" id="tree" href="/octocat/Star/network/members">Switch to tree view</a></div>
        <details><summary role="button" class="btn-sm btn"><span class="color-fg-muted" id="type">Repository type:</span> <span class="text-semibold" id="inactive">Inactive</span></summary><div class="SelectMenu"><div class="SelectMenu-modal"><header class="SelectMenu-header"><h2 class="SelectMenu-title" id="by">Filter by period</h2></header>
          ${['1 year', '2 years', '5 years', 'All time', 'Most starred'].map((text, i) => `<a role="menuitemcheckbox" class="SelectMenu-item Link" id="item${i}" href="/octocat/Star/forks?x=${i}"><svg></svg> ${text}</a>`).join('')}
          ${['Repositories with push activity', 'Repositories with no push activity', 'Forks of other forks', 'Archived repositories', 'Repositories with at least 1 star'].map((text, i) => `<a role="menuitemcheckbox" class="SelectMenu-item Link" href="/octocat/Star/forks?y=${i}"><div><span class="color-fg-muted f6" id="note${i}">${text}</span></div></a>`).join('')}
          <footer class="SelectMenu-footer" id="excluded"> Any repository that has not been created or
            updated during this period will be excluded. </footer></div></div></details>
        <summary role="button" class="btn-sm btn"><span class="color-fg-muted" id="sort"> Sort: </span></summary><button><span class="Button-label" id="saved">Defaults Saved</span></button><button><span class="Button-label" id="save">Save Defaults</span></button>
        <h3 class="f4"><a class="no-underline" href="/Projects"><span id="owner">Projects</span></a> / <a class="Link f4" id="repo" href="/Projects/Star">Star</a></h3>
        <div class="tmp-mr-4 f6"><span id="created"> Created <relative-time>December 14, 2026 11:46</relative-time> </span></div>
        <h3 class="blankslate-heading" id="none">No one has forked this repository yet</h3><h3 class="blankslate-heading" id="missing">No forked repositories found</h3>
        <p class="blankslate-description"><span class="f4" id="great"> Forks are a great way to contribute to a repository.
          After <a href="https://docs.github.com/x">forking a repository</a>, you can send the original author a <a href="https://docs.github.com/y">pull request</a>. </span></p>
        <p class="blankslate-description"><span class="f4" id="try">Try changing your filters, or search for <a href="/search?q=x">active forked repositories</a>.</span></p>`,
      checks: [['#repos-insights-page-heading', 'Insights: {owner}/{repo}', { owner: 'octocat', repo: 'Star' }], ['#title', 'Forks'], ['#tree', 'Switch to tree view'], ['#type', 'Repository type:'], ['#inactive', 'Inactive'], ['#by', 'Filter by period'],
        ...['1 year', '2 years', '5 years', 'All time', 'Most starred'].map((text, i) => [`#item${i}`, text]),
        ...['Repositories with push activity', 'Repositories with no push activity', 'Forks of other forks', 'Archived repositories', 'Repositories with at least 1 star'].map((text, i) => [`#note${i}`, text]),
        ['#excluded', 'Any repository that has not been created or updated during this period will be excluded.'], ['#sort', 'Sort:'], ['#saved', 'Defaults Saved'], ['#save', 'Save Defaults'],
        ['#none', 'No one has forked this repository yet'], ['#missing', 'No forked repositories found'],
        ['#great', 'Forks are a great way to contribute to a repository. After <a>forking a repository</a>, you can send the original author a <a>pull request</a>.'],
        ['#try', 'Try changing your filters, or search for <a>active forked repositories</a>.']],
      keeps: [['#owner', 'Projects'], ['#repo', 'Star']],
      extra: (dict) => assert.equal(flat(page.text('#created')), flat(`${dict.Created} December 14, 2026 11:46`))
    },
    {
      name: 'コード頻度', url: 'https://github.com/octocat/Star/graphs/code-frequency',
      body: `<div class="ContentBody__x4nGqi"><button>x</button><span id="sidebar" class="prc-TooltipV2-Tooltip-tLeuB">Open sidebar</span><h2 id="heading">Code frequency</h2>
        <h3 class="text-normal"><div><span id="history">Code frequency over the history of </span><strong id="name"></strong></div></h3></div>
        <h3 id="card">Code frequency</h3><div class="ChartCardDescriptionText__7Lo3AT" id="description">Additions and deletions per week</div>
        <div class="ChartCardActionsContainer__F-oH47"><button>x</button><span id="options" class="prc-TooltipV2-Tooltip-tLeuB">Chart options</span><button>y</button><span id="customize" class="prc-TooltipV2-Tooltip-tLeuB">Customization settings</span></div>
        <ul role="menu"><li role="menuitem" id="table">View as table</li><li role="menuitem" id="csv">Download CSV</li><li role="menuitem" id="png">Download PNG</li></ul>
        <div aria-label="Code frequency. Interactive chart."><svg><g class="highcharts-legend-item"><text id="legend">Deletions</text></g></svg></div>
        <h3 id="rendered">Projects<!-- -->/<!-- -->Star</h3><h3 id="single">Star</h3>`,
      prepare: (document) => document.querySelector('#name').append('Projects', '/', 'Star'),
      checks: [['#sidebar', 'Open sidebar'], ['#heading', 'Code frequency'], ['#history', 'Code frequency over the history of'], ['#card', 'Code frequency'], ['#description', 'Additions and deletions per week'],
        ['#options', 'Chart options'], ['#customize', 'Customization settings'], ['#table', 'View as table'], ['#csv', 'Download CSV'], ['#png', 'Download PNG'], ['#single', 'Star']],
      keeps: [['#name', 'Projects/Star'], ['#rendered', 'Projects/Star'], ['#legend', 'Deletions']]
    },
    {
      name: 'コミットのグラフ', url: 'https://github.com/octocat/Star/graphs/commit-activity',
      body: '<div class="prc-PageHeader-Description-w-ejP" id="year">Commits over the last year of <strong id="name">octocat/Star</strong></div><div class="ChartCardDescriptionText__7Lo3AT" id="description">Number of commits per week</div>',
      checks: [['#year', 'Commits over the last year of <strong>{owner}/{repo}</strong>', { owner: 'octocat', repo: 'Star' }], ['#description', 'Number of commits per week']],
      keeps: [['#name', 'octocat/Star']]
    },
    {
      name: 'パルス', url: 'https://github.com/octocat/Star/pulse',
      body: '<h2 id="p0"></h2><h2 id="p1"></h2><h2 id="p2"></h2><h2 id="p3"></h2><h2 id="unknown"></h2>',
      prepare: (document) => {
        for (const [i, period] of ['24 hours', '3 days', '1 week', '1 month'].entries()) {
          document.querySelector(`#p${i}`).append("There hasn't been any commit activity on ", 'octocat', '/', 'Star', ' over the last ', period);
        }
        document.querySelector('#unknown').append('Unknown sentence on ', 'octocat', '/', 'Star');
      },
      checks: ['24 hours', '3 days', '1 week', '1 month'].map((period, i) =>
        [`#p${i}`, `There hasn't been any commit activity on {owner}/{repo} over the last ${period}`, { owner: 'octocat', repo: 'Star' }]),
      keeps: [['#unknown', 'Unknown sentence on octocat/Star']]
    },
    {
      name: 'トークンの作成画面', url: `${GH}/settings/personal-access-tokens/new`,
      body: `<select-panel id="resource-owner-select-panel"><button><span class="Button-content"><span class="Button-label" id="owner">Releases</span></span></button>
          <dialog><h1 id="who">Select resource owner</h1><h2 class="Overlay-description" id="only">You may only select resource owners with fine-grained PATs enabled.</h2></dialog></select-panel>
        <action-menu><button><span class="Button-label"><span id="current">30 days (Jan 23, 2027)</span></span></button><button role="menuitemradio"><span class="ActionListItem-label" id="week">7 days (Dec 31, 2026)</span></button>
          <button role="menuitemradio"><span class="ActionListItem-label" id="none">No expiration</span></button></action-menu>
        <dl><dt><label id="pick">Select date *</label></dt></dl><div class="js-custom-expiration-date-error"><span id="blank">Expiration date can't be blank</span></div>
        <span id="no-expiration-warning"><span class="color-fg-attention" id="warn">GitHub strongly recommends that you set an expiration date for your token to help keep your information secure.</span></span>
        <div class="integrations-repository-picker"><select-panel id="repository-menu-list" class="integrations-repository-picker-select-panel"><button><span class="Button-label" id="open">Select repositories</span></button>
            <dialog><h1 id="title">Select repositories</h1><p class="Banner-title" id="limit">You have reached your maximum of 50 selected repositories.</p>
              <ul><li class="ActionListItem" role="none"><button class="ActionListContent" role="option"><span class="ActionListItem-label" id="candidate">Star</span><span class="ActionListItem-description" id="description">Your repositories</span></button></li></ul></dialog></select-panel>
          <div class="integrations-select-repos js-integrations-install-repo-picked" aria-label="repositories"><div class="js-repository-picker-result"><div class="mini-repo-list-item css-truncate"><button class="js-repository-picker-remove" aria-label="Close"></button>
            <span class="repo-and-owner"><span class="owner" id="repo-owner">Projects</span> / <span class="repo" id="repo">Star</span></span></div></div></div>
          <div class="js-max-repository-warning flash" id="more">Finish installing to select more than <strong>50</strong> repositories.</div>
          <div class="js-min-repository-error"><span id="least">Select at least one repository.</span></div></div>
        <h1 id="new">New personal access token</h1><h3 id="check">Authorization check</h3><button id="retry">Retry check</button><h3 id="failed">Authorization failed</h3><h2 id="wait">Authorizing...</h2>`,
      checks: [['#who', 'Select resource owner'], ['#only', 'You may only select resource owners with fine-grained PATs enabled.'], ['#current', '{count} days ({date})', { count: 30, date: 'Jan 23, 2027' }],
        ['#week', '{count} days ({date})', { count: 7, date: 'Dec 31, 2026' }], ['#none', 'No expiration'], ['#pick', 'Select date *'], ['#blank', "Expiration date can't be blank"],
        ['#warn', 'GitHub strongly recommends that you set an expiration date for your token to help keep your information secure.'], ['#open', 'Select repositories'], ['#title', 'Select repositories'],
        ['#limit', 'You have reached your maximum of {count} selected repositories.', { count: 50 }], ['#more', 'Finish installing to select more than <strong>{count}</strong> repositories.', { count: 50 }],
        ['#least', 'Select at least one repository.'], ['#new', 'New personal access token'], ['#check', 'Authorization check'], ['#retry', 'Retry check'], ['#failed', 'Authorization failed'], ['#wait', 'Authorizing...']],
      keeps: [['#owner', 'Releases'], ['#candidate', 'Star'], ['#description', 'Your repositories'], ['#repo-owner', 'Projects'], ['#repo', 'Star']]
    },
    {
      name: 'アプリのインストール画面で選んだリポジトリ', url: `${GH}/settings/installations/1`,
      body: '<div class="integrations-repository-picker"><div class="mini-repo-list-item"><strong><span class="owner">octocat</span>/<span class="repo" id="repo">Star</span></strong></div></div><strong id="other">Star</strong>',
      checks: [['#other', 'Star']], keeps: [['#repo', 'Star']]
    },
    {
      name: 'Fine-grained tokenの一覧の有効期限と削除', url: `${GH}/settings/personal-access-tokens`,
      body: `<div class="Subhead-actions"><a class="btn btn-sm" id="generate" href="/settings/personal-access-tokens/new">Generate new token</a></div>
        <p id="about">These are fine-grained, repository-scoped tokens suitable for personal <a href="https://docs.github.com/x">API</a> use and for using Git over HTTPS.</p>
        <div class="js-revoke-item"><h3 class="h5"><a id="token" href="/settings/personal-access-tokens/1">Releases</a></h3><div class="d-flex flex-wrap">
          <span class="text-small color-fg-muted"> <span class="position-relative"><a class="Link color-fg-attention" id="never" href="/settings/personal-access-tokens/1">This token has no expiration date</a> <tool-tip id="tip">To set a new expiration date, you must regenerate the token.</tool-tip></span></span>
          <span class="text-small color-fg-muted" id="on"> Expires on Tue, Sep 28 2027 </span><span class="text-small color-fg-muted" id="past"> Expired on Thu, Jul 2 2026 </span>
          <span class="text-small color-fg-muted"><span class="color-fg-muted" id="loading">Loading expiration ...</span></span></div>
          <details-dialog class="Box" id="dialog" aria-label="Confirm token deletion"><div class="Box-header"><h3 class="Box-title" id="sure">Are you sure you want to delete this token?</h3></div>
            <div class="flash flash-warn" id="lose">Any applications or scripts using this token will no longer be able to access the GitHub API. You cannot undo this action.</div>
            <button><span class="Button-label" id="yes">I understand, delete this token</span></button></details-dialog></div>`,
      checks: [['#generate', 'Generate new token'], ['#about', 'These are fine-grained, repository-scoped tokens suitable for personal <a>API</a> use and for using Git over HTTPS.'],
        ['#never', 'This token has no expiration date'], ['#tip', 'To set a new expiration date, you must regenerate the token.'], ['#on', 'Expires on {date}', { date: 'Tue, Sep 28 2027' }],
        ['#past', 'Expired on {date}', { date: 'Thu, Jul 2 2026' }], ['#loading', 'Loading expiration ...'], ['#sure', 'Are you sure you want to delete this token?'],
        ['#lose', 'Any applications or scripts using this token will no longer be able to access the GitHub API. You cannot undo this action.'], ['#yes', 'I understand, delete this token']],
      aria: [['#dialog', 'Confirm token deletion']], keeps: [['#token', 'Releases']]
    },
    {
      name: 'トークン（クラシック）の一覧', url: `${GH}/settings/tokens`,
      body: `<div class="container-md"><details><summary class="btn btn-sm select-menu-button"><span id="generate">Generate new token</span></summary><details-menu class="SelectMenu"><div><a href="/settings/personal-access-tokens/new"><div>
            <div class="f5 text-bold" id="fine">Generate new token</div><div class="color-fg-muted" id="scoped">Fine-grained, repo-scoped</div></div></a>
          <a href="/settings/tokens/new"><div><div class="f5 text-bold" id="classic">Generate new token (classic)</div><div class="color-fg-muted" id="general">For general use</div></div></a></div></details-menu></details>
        <div class="blankslate"><h3 id="empty">No personal access token created</h3><p id="need">Need an API token for scripts or testing? Generate a personal access token for quick access to the GitHub API.</p></div>
        <div class="listgroup-item"><strong><a id="token" href="/settings/tokens/123">Releases</a></strong></div>
        <div class="text-small color-fg-muted Box Box-body" id="about">Personal access tokens (classic) function like ordinary OAuth access tokens. They can be used instead of a password for Git over HTTPS, or can be used to <a href="https://docs.github.com/x">authenticate to the API over Basic Authentication</a>.</div></div>`,
      checks: [['#generate', 'Generate new token'], ['#fine', 'Generate new token'], ['#scoped', 'Fine-grained, repo-scoped'], ['#classic', 'Generate new token (classic)'], ['#general', 'For general use'],
        ['#empty', 'No personal access token created'], ['#need', 'Need an API token for scripts or testing? Generate a personal access token for quick access to the GitHub API.'],
        ['#about', 'Personal access tokens (classic) function like ordinary OAuth access tokens. They can be used instead of a password for Git over HTTPS, or can be used to <a>authenticate to the API over Basic Authentication</a>.']],
      keeps: [['#token', 'Releases']]
    },
    ...['/settings/apps', '/organizations/octo-org/settings/apps'].map((path) => ({
      name: `GitHub Appの一覧 ${path}`, url: `${GH}${path}`,
      body: '<div class="Subhead-actions"><a class="btn btn-sm" id="new" href="/settings/apps/new">New GitHub App</a></div><div class="Box-row"><div><a class="text-bold" id="app" href="/settings/apps/x">Releases</a></div></div>',
      checks: [['#new', 'New GitHub App']], keeps: [['#app', 'Releases']]
    })),
    {
      name: 'GitHub Appのクライアントシークレット', url: 'https://github.com/settings/apps/x/client_secrets',
      body: `<p class="blankslate-description" id="t0">Client secrets authenticate this GitHub App using the OAuth client flow.</p>`,
      checks: [['#t0', 'Client secrets authenticate this GitHub App using the OAuth client flow.']],
      aria: [], keeps: []
    },
    {
      name: 'GitHub Appのキーペア', url: 'https://github.com/settings/apps/x/key_pairs',
      body: `<p id="t0">You need a private key to sign access token requests. <a href="https://docs.github.com/x">Learn more about private keys</a>.</p><button><span class="Button-label" id="t1">New key</span></button><div class="flash"><span class="js-error-message" id="t2">There was a problem...</span></div><h5 id="t3">Private key</h5><h5 id="t4">Private key (generating)</h5><p id="t5">Added just now by <strong>octocat</strong></p><details-dialog class="Box"><h3 class="Box-title" id="t6">Delete private key?</h3></details-dialog><details-dialog class="Box"><div class="flash flash-warn flash-full" id="t7">This action cannot be undone. This key will stop working immediately. Are you sure you want to delete this private key?</div></details-dialog><nav class="UnderlineNav"><ul><li><a class="UnderlineNav-item" href="/settings/apps/x/client_secrets"><span id="cs">Client secrets</span></a></li><li><a class="UnderlineNav-item" href="/settings/apps/x/key_pairs"><span id="kp">Key pairs</span></a></li></ul></nav><code id="fp">Releases</code><button id="reload" aria-label="Reload keys"></button><button id="only" aria-label="You cannot delete the only private key. Generate a new key first."></button>`,
      checks: [['#t0', 'You need a private key to sign access token requests. <a>Learn more about private keys</a>.'], ['#t1', 'New key'], ['#t2', 'There was a problem...'], ['#t3', 'Private key'], ['#t4', 'Private key (generating)'], ['#t5', 'Added just now by <strong>{user}</strong>', { user: 'octocat' }], ['#t6', 'Delete private key?'], ['#t7', 'This action cannot be undone. This key will stop working immediately. Are you sure you want to delete this private key?']],
      aria: [['#reload', 'Reload keys'], ['#only', 'You cannot delete the only private key. Generate a new key first.']], keeps: [['#fp', 'Releases']],
      extra: (dict) => ['Client secrets', 'Key pairs'].forEach((text, i) => assert.equal(page.text(['#cs', '#kp'][i]), dict[text]))
    },
    {
      name: 'GitHub Appの詳細（配信がないときの案内と公開ボタン）', url: 'https://github.com/settings/apps/x/advanced',
      body: `<p id="t0">Detailed delivery information will be shown here once the hook has been triggered.</p><form><input type="submit" class="btn btn-danger" id="go" value="Make public"></form>`,
      checks: [['#t0', 'Detailed delivery information will be shown here once the hook has been triggered.']],
      aria: [], keeps: [],
      extra: (dict) => assert.equal(page.document.querySelector('#go').value, dict['Make public'])
    },
    {
      name: 'GitHub Appの新規登録', url: 'https://github.com/settings/apps/new',
      body: `<h2 class="Subhead-heading" id="t0">Create GitHub App</h2><label class="FormControl-label" id="t1">Expire user authorization tokens</label><fieldset><legend class="FormControl-label" id="t2">Where can this GitHub App be installed?</legend></fieldset><label class="FormControl-label" id="t3">Only on this account</label><span class="FormControl-radio-labelWrap"><span class="FormControl-caption" id="t4">Only allow this GitHub App to be installed on the @octocat account.</span></span><label class="FormControl-label" id="t5">Any account</label><span class="FormControl-radio-labelWrap"><span class="FormControl-caption" id="t6">Allow this GitHub App to be installed by any user or organization.</span></span><input type="submit" name="commit" id="commit" value="Create GitHub App">`,
      checks: [['#t0', 'Create GitHub App'], ['#t1', 'Expire user authorization tokens'], ['#t2', 'Where can this GitHub App be installed?'], ['#t3', 'Only on this account'], ['#t4', 'Only allow this GitHub App to be installed on the @{user} account.', { user: 'octocat' }], ['#t5', 'Any account'], ['#t6', 'Allow this GitHub App to be installed by any user or organization.']],
      aria: [], keeps: [],
      extra: () => assert.equal(page.document.querySelector('#commit').value, 'Create GitHub App')
    },
    ...['/settings/apps/x/permissions', '/organizations/octo-org/settings/apps/x/permissions', '/settings/apps/new'].map((path) => ({
      name: `GitHub Appの権限とイベント ${path}`, url: `https://github.com${path}`,
      body: `<div class="js-integration-permissions-selector">
        <p class="mb-4" id="intro">These <a href="https://docs.github.com/a">user permissions</a> are granted on an individual user basis as part of the
          <a href="https://docs.github.com/b">user authorization flow</a>.</p>
        <section class="js-permissions-selector"><div class="Box-header"><h3 class="Subhead-heading" id="head">Repository permissions</h3>
          <div class="Subhead-description"><span class="Label js-permission-list-selected-label"><span id="count">4</span> <span id="selected">selected</span></span>
            <span class="Label js-permission-list-mandatory-label"><span>1</span> <span id="mandatory">mandatory</span></span></div>
          <p class="text-small" id="about">Repository permissions permit access to repositories and related resources.</p></div>
        <ul>${APP_PERMISSION_NAMES.map((text, i) => `<li class="Box-row"><div class="flex-1"><div class="d-flex"><strong id="pn${i}">${text}</strong></div></div></li>`).join('')}
          ${APP_PERMISSION_TEXTS.map((text, i) => `<li class="Box-row"><div class="flex-1"><div class="text-small mr-2"><span class="color-fg-subtle" id="pt${i}">${text}</span></div></div></li>`).join('')}
          <li class="Box-row"><span class="Label js-selected-label" id="on">Selected</span><span class="Label js-mandatory-label" id="must">Mandatory</span>
            <button><span class="Button-label"><span class="color-fg-muted" id="access">Access:</span> <span id="value">Read-only</span></span></button>
            <button role="menuitemradio"><span class="ActionListItem-label" id="write">Read and write</span><span class="js-agentic-inactive-reason" id="agentic">Can't be used for Agentic Apps</span></button>
            <tool-tip id="tip">This is a mandatory permission and cannot be changed</tool-tip></li></ul>
        <div class="form-group"><div class="form-group-header"><label id="path">Path</label></div><div class="form-group-body"><div class="f6 py-1" id="paths">The content paths to single files your app can access.</div></div>
          <div class="sub-permissions-error error" id="long">One or more paths were too long (maximum is 255 characters)</div><div class="sub-permissions-error error" id="invalid">One or more paths contain invalid characters</div></div></section></div>
        <h2 id="subscribe">Subscribe to events</h2><p id="based">Based on the permissions you’ve selected, what events would you like to subscribe to?</p>
        <span class="flash flash-error js-integration-hook-event-permission-error" id="privilege">Change privileges to be able to select events</span>
        ${APP_EVENTS.map((text, i) => `<div class="col-6"><label><input type="checkbox"><span></span></label><label id="ev${i}">${text}</label><a id="ea${i}" href="https://docs.github.com/x" aria-label="Learn more about the ${text} event"></a></div>`).join('')}
        <h2><label id="note">Add a note to users</label></h2><div class="Subhead-description" id="shown">This note will be displayed on the permissions update approval page.</div>
        <textarea id="developer_note" aria-label="Add a note to your users explaining why you are requesting these changes."></textarea>
        <div class="flash flash-error"><h5 id="sure">Are you sure you want to update permissions?</h5><p id="prompt">Current users will be prompted to accept these changes and enable the new permissions on their installation.</p></div>
        <p id="broken">Releases <a href="https://docs.github.com/b">flow</a>. <br><br> Changes to permissions will be applied to all future installations. Current users will be prompted to accept any changes and enable the new permissions on their installation.</p>`,
      checks: [
        ['#intro', 'These <a>user permissions</a> are granted on an individual user basis as part of the <a>user authorization flow</a>.'],
        ['#head', 'Repository permissions'], ['#selected', 'selected'], ['#mandatory', 'mandatory'], ['#about', 'Repository permissions permit access to repositories and related resources.'],
        ...APP_PERMISSION_NAMES.map((text, i) => [`#pn${i}`, text]), ...APP_PERMISSION_TEXTS.map((text, i) => [`#pt${i}`, text]),
        ['#on', 'Selected'], ['#must', 'Mandatory'], ['#access', 'Access:'], ['#value', 'Read-only'], ['#write', 'Read and write'], ['#agentic', "Can't be used for Agentic Apps"],
        ['#tip', 'This is a mandatory permission and cannot be changed'], ['#path', 'Path'], ['#paths', 'The content paths to single files your app can access.'],
        ['#long', 'One or more paths were too long (maximum is 255 characters)'], ['#invalid', 'One or more paths contain invalid characters'],
        ['#subscribe', 'Subscribe to events'], ['#based', 'Based on the permissions you’ve selected, what events would you like to subscribe to?'], ['#privilege', 'Change privileges to be able to select events'],
        ...APP_EVENTS.filter((text) => !['Gollum', 'Meta'].includes(text)).map((text) => [`#ev${APP_EVENTS.indexOf(text)}`, text]),
        ['#note', 'Add a note to users'], ['#shown', 'This note will be displayed on the permissions update approval page.'],
        ['#sure', 'Are you sure you want to update permissions?'], ['#prompt', 'Current users will be prompted to accept these changes and enable the new permissions on their installation.']
      ],
      aria: [['#developer_note', 'Add a note to your users explaining why you are requesting these changes.'],
        ...APP_EVENTS.map((text, i) => [`#ea${i}`, `Learn more about the ${text} event`])],
      keeps: [['#count', '4']],
      // 途中に改行がある説明は、改行の後ろの段落だけを訳す
      extra: (dict) => assert.ok(flat(page.text('#broken')).endsWith(flat(dict['Changes to permissions will be applied to all future installations. Current users will be prompted to accept any changes and enable the new permissions on their installation.'])))
    })),
    {
      name: 'GitHub Appの名前が入る文', url: 'https://github.com/settings/apps/x/advanced',
      body: `<h2 id="activate">Activate optional features for Star & Fork</h2><p id="choose">Choose a feature to activate for Star & Fork:</p>
        <details-dialog class="Box" id="dialog" aria-label="Where should we transfer Star & Fork?"><div class="Box-header"><h3 id="where">Where should we transfer Star & Fork?</h3></div></details-dialog>
        <h2 id="install">Install Star & Fork</h2><p id="account">Choose an account to install Star & Fork on:</p><span class="tooltipped" id="state" aria-label="Star & Fork is installed on this account."></span>
        <button id="public" data-confirm="Any user or organization will be able to install this GitHub App. Are you sure you want to make Star & Fork public?"></button>
        <p id="delete">This action <strong>CANNOT</strong> be undone. This will permanently delete the
          <span class="branch-name text-bold ws-pre-wrap" id="app">Releases</span> GitHub App.</p>
        <span class="color-fg-muted" id="plain">selected</span>`,
      checks: [
        ['#activate', 'Activate optional features for {app}'], ['#choose', 'Choose a feature to activate for {app}:'], ['#where', 'Where should we transfer {app}?'],
        ['#install', 'Install {app}'], ['#account', 'Choose an account to install {app} on:']
      ].map(([selector, key]) => [selector, key, { app: 'Star & Fork' }]).concat([
        ['#delete', 'This action <strong>CANNOT</strong> be undone. This will permanently delete the <span>{app}</span> GitHub App.', { app: 'Releases' }]
      ]),
      aria: [['#dialog', 'Where should we transfer {app}?', { app: 'Star & Fork' }], ['#state', '{app} is installed on this account.', { app: 'Star & Fork' }]],
      keeps: [['#app', 'Releases'], ['#plain', 'selected']],
      extra: (dict) => assert.equal(page.document.querySelector('#public').getAttribute('data-confirm'),
        dict['Any user or organization will be able to install this GitHub App. Are you sure you want to make {app} public?'].replace('{app}', 'Star & Fork'))
    },
    ...['/settings/apps/new', '/settings/installations', '/octo-org/demo'].map((path) => ({
      name: `アプリの設定画面でなければ、アプリ名の変数を使わない ${path}`, url: `https://github.com${path}`,
      body: '<h2 id="heading">Install the toolchain</h2><button id="button">Install the toolchain</button><button id="word">selected</button>',
      keeps: [['#heading', 'Install the toolchain'], ['#button', 'Install the toolchain'], ['#word', 'selected']]
    })),
    {
      name: 'GitHub Appの設定（一般）', url: 'https://github.com/settings/apps/x',
      body: `<p><strong id="t0">Owned by:</strong> <a href="/octocat">@octocat</a></p>
        <p><strong id="t1">App ID:</strong> 123</p>
        <p class="text-small" id="t2">Using your App ID to get installation tokens? You can now <a href="https://docs.github.com/x">use your Client ID instead</a>.</p>
        <p><strong id="t3">Client ID:</strong> x</p>
        <details><summary class="btn btn-danger" id="t4">Revoke all user tokens</summary></details>
        <details-dialog class="Box"><div class="Box-header"><h3 class="Box-title" id="t5">Revoke all user tokens?</h3></div></details-dialog>
        <details-dialog class="Box"><div class="flash flash-warn" id="t6">Are you sure you want to revoke <strong>all</strong> user tokens for this application?</div></details-dialog>
        <p id="t7">All users of this application will be forced back through the <a href="https://docs.github.com/x">authorization flow</a> before they can use your application again.</p>
        <p id="t8">All SSH keys created by this application will also be deleted.</p>
        <p id="t9">This action is not reversible.</p>
        <button><span class="Button-content"><span class="Button-label" id="t10">I understand, revoke all user tokens</span></span></button>
        <p class="note" id="t11">GitHub Apps can use OAuth credentials to identify users. Learn more about identifying users by reading our <a href="https://docs.github.com/x">integration developer documentation</a>.</p>
        <h2 class="Subhead-heading" id="t12">Basic information</h2>
        <label id="t13">GitHub App name</label>
        <p class="note" id="t14">The name of your GitHub App.</p>
        <a class="tabnav-extra" id="t15" href="https://docs.github.com/md">Markdown supported</a>
        <label id="t16">Homepage URL</label>
        <p class="note" id="t17">The full URL to your GitHub App’s website.</p>
        <h2 class="Subhead-heading" id="t18">Identifying and authorizing users</h2>
        <div class="Subhead"><div class="Subhead-description" id="t19">The URIs to redirect to after a user authorizes your application. You may add up to 10 redirect URIs. Wildcard matching allows tokens to be sent to all subdomains and additional paths of the redirect URI. Only enable this if you are sure you have control over all possible matches. <a href="https://docs.github.com/x">Learn more about secure use of redirect URIs</a>.</div></div>
        <button class="btn-sm btn" id="t20">Add redirect URI</button>
        <label id="t21">Redirect URI</label>
        <label id="t22">Allow wildcard matching</label>
        <label id="t23">Request user authorization (OAuth) during installation</label>
        <label id="t24">Enable Device Flow</label>
        <h2 class="Subhead-heading" id="t25">Post installation</h2>
        <label id="t26">Setup URL (optional)</label>
        <p class="note" id="t27">Users will be redirected to this URL after installing your GitHub App to complete additional setup.</p>
        <label id="t28">Redirect on update</label>
        <p class="note" id="t29">Redirect users to the 'Setup URL' after installations are updated (E.g. repositories added/removed).</p>
        <label id="t30">Webhook URL</label>
        <label><span class="FormControl-caption" id="t31">We will deliver event details when this hook is triggered.</span></label>
        <p id="t32">There is currently a secret configured for this webhook. If you've lost or forgotten this secret, you can change it, but be aware that any integrations using this secret will need to be updated.</p>
        <button><span class="Button-content"><span class="Button-label" id="t33">Change secret</span></span></button>
        <h2 class="Subhead-heading" id="t34">Display information</h2>
        <p id="t35">Drag & drop</p>
        <label class="btn" id="t36">Upload a logo...</label>
        <p id="t37">You can also drag and drop a picture from your computer.</p>
        <button class="btn-danger btn" id="t38">Delete this image</button>
        <p id="upload-app-logo-message" class="drag-and-drop"><span class="loading" id="t39">Uploading…</span></p>
        <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t40">Only images, please. Try again.</span></p>
        <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t41">1MB or less, please. Try again.</span></p>
        <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t42">Whoops! Try again.</span></p>
        <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t43">File contents don’t match the file extension. Try again.</span></p>
        <label id="t44">Badge background color</label>
        <p class="note" id="t45">The hex value of the badge background color. Hex colors should only contain numbers and letters from a-f.</p>
        <span class="d-inline-block js-app-bgcolor-save-notice" id="t46">Saved</span>
        <h2 class="Subhead-heading" id="t47">IP allow list</h2>
        <p id="t48">Enter the IP addresses of your GitHub App to allow organizations with <a href="https://docs.github.com/x">IP allow lists</a> to selectively inherit the App's IP allow list when installed. <a href="https://docs.github.com/x">Learn more about App IP allow lists</a>.</p>
        <div class="Box"><div class="Box-body text-center color-fg-muted" id="t49">There are no IP addresses on the allow list yet.</div></div>
        <div class="Box-body"><div class="listgroup-item-title" id="t50">Check IP address</div></div>
        <p id="t51">Enter an IP address to check whether it is permitted by enabled entries on the IP allow list.</p>
        <nav aria-label="GitHub App settings" id="nav"><ul><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/0"><span class="ActionListItem-label" id="n0">Permissions & events</span></a></li><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/1"><span class="ActionListItem-label" id="n1">Optional features</span></a></li><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/2"><span class="ActionListItem-label" id="n2">Install App</span></a></li><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/3"><span class="ActionListItem-label" id="n3">Public page</span></a></li></ul></nav><nav aria-label="Breadcrumb" id="crumbs"><ol><li class="breadcrumb-item breadcrumb-item-selected"><a class="Link" id="app" href="/settings/apps/x">Releases</a></li></ol></nav><textarea id="desc" aria-label="This is displayed to users of your GitHub App"></textarea><input id="hex" placeholder="Hex color code" aria-label="IP address or range in CIDR notation"><input id="ip" aria-label="Short description of IP address or range"><div class="Box-row"><div id="entry">Releases</div></div>`,
      checks: [['#t0', 'Owned by:'],
        ['#t1', 'App ID:'],
        ['#t2', 'Using your App ID to get installation tokens? You can now <a>use your Client ID instead</a>.'],
        ['#t3', 'Client ID:'],
        ['#t4', 'Revoke all user tokens'],
        ['#t5', 'Revoke all user tokens?'],
        ['#t6', 'Are you sure you want to revoke <strong>all</strong> user tokens for this application?'],
        ['#t7', 'All users of this application will be forced back through the <a>authorization flow</a> before they can use your application again.'],
        ['#t8', 'All SSH keys created by this application will also be deleted.'],
        ['#t9', 'This action is not reversible.'],
        ['#t10', 'I understand, revoke all user tokens'],
        ['#t11', 'GitHub Apps can use OAuth credentials to identify users. Learn more about identifying users by reading our <a>integration developer documentation</a>.'],
        ['#t12', 'Basic information'],
        ['#t13', 'GitHub App name'],
        ['#t14', 'The name of your GitHub App.'],
        ['#t15', 'Markdown supported'],
        ['#t16', 'Homepage URL'],
        ['#t17', 'The full URL to your GitHub App’s website.'],
        ['#t18', 'Identifying and authorizing users'],
        ['#t19', 'The URIs to redirect to after a user authorizes your application. You may add up to 10 redirect URIs. Wildcard matching allows tokens to be sent to all subdomains and additional paths of the redirect URI. Only enable this if you are sure you have control over all possible matches. <a>Learn more about secure use of redirect URIs</a>.'],
        ['#t20', 'Add redirect URI'],
        ['#t21', 'Redirect URI'],
        ['#t22', 'Allow wildcard matching'],
        ['#t23', 'Request user authorization (OAuth) during installation'],
        ['#t24', 'Enable Device Flow'],
        ['#t25', 'Post installation'],
        ['#t26', 'Setup URL (optional)'],
        ['#t27', 'Users will be redirected to this URL after installing your GitHub App to complete additional setup.'],
        ['#t28', 'Redirect on update'],
        ['#t29', 'Redirect users to the \'Setup URL\' after installations are updated (E.g. repositories added/removed).'],
        ['#t30', 'Webhook URL'],
        ['#t31', 'We will deliver event details when this hook is triggered.'],
        ['#t32', 'There is currently a secret configured for this webhook. If you\'ve lost or forgotten this secret, you can change it, but be aware that any integrations using this secret will need to be updated.'],
        ['#t33', 'Change secret'],
        ['#t34', 'Display information'],
        ['#t35', 'Drag & drop'],
        ['#t36', 'Upload a logo...'],
        ['#t37', 'You can also drag and drop a picture from your computer.'],
        ['#t38', 'Delete this image'],
        ['#t39', 'Uploading…'],
        ['#t40', 'Only images, please. Try again.'],
        ['#t41', '1MB or less, please. Try again.'],
        ['#t42', 'Whoops! Try again.'],
        ['#t43', 'File contents don’t match the file extension. Try again.'],
        ['#t44', 'Badge background color'],
        ['#t45', 'The hex value of the badge background color. Hex colors should only contain numbers and letters from a-f.'],
        ['#t46', 'Saved'],
        ['#t47', 'IP allow list'],
        ['#t48', 'Enter the IP addresses of your GitHub App to allow organizations with <a>IP allow lists</a> to selectively inherit the App\'s IP allow list when installed. <a>Learn more about App IP allow lists</a>.'],
        ['#t49', 'There are no IP addresses on the allow list yet.'],
        ['#t50', 'Check IP address'],
        ['#t51', 'Enter an IP address to check whether it is permitted by enabled entries on the IP allow list.'],
        ['#n0', 'Permissions & events'],
        ['#n1', 'Optional features'],
        ['#n2', 'Install App'],
        ['#n3', 'Public page']],
      aria: [['#nav', 'GitHub App settings'], ['#crumbs', 'Breadcrumb'], ['#desc', 'This is displayed to users of your GitHub App'], ['#hex', 'IP address or range in CIDR notation'], ['#ip', 'Short description of IP address or range']], keeps: [['#app', 'Releases'], ['#entry', 'Releases']]
    },
    {
      name: 'GitHub Appの設定（認証情報）', url: 'https://github.com/settings/apps/x/credentials',
      body: `<div class="blankslate"><h2 class="blankslate-heading" id="t0">You have no client secrets</h2></div>
        <p class="blankslate-description" id="t1">Client secrets authenticate this GitHub App using the OAuth client flow.</p>
        `,
      checks: [['#t0', 'You have no client secrets'],
        ['#t1', 'Client secrets authenticate this GitHub App using the OAuth client flow.']],
      aria: [], keeps: []
    },
    {
      name: 'GitHub Appの設定（オプション機能）', url: 'https://github.com/organizations/octo-org/settings/apps/x/beta',
      body: `<strong class="mb-2" id="t0">User-to-server token expiration</strong>
        <p class="note" id="t1">User-to-server access tokens will expire after 8 hours. A Refresh Token will be provided which can be exchanged for a new access token.</p>
        <button class="btn" id="out" aria-label="Disable user-to-server token expiration for this app.">Opt-out</button>`,
      checks: [['#t0', 'User-to-server token expiration'],
        ['#t1', 'User-to-server access tokens will expire after 8 hours. A Refresh Token will be provided which can be exchanged for a new access token.'],
        ['#out', 'Opt-out']],
      aria: [['#out', 'Disable user-to-server token expiration for this app.']], keeps: []
    },
    {
      name: 'GitHub Appの設定（詳細）', url: 'https://github.com/settings/apps/x/advanced',
      body: `<label id="t0">Type the name of the GitHub App to confirm:</label>
        <label id="t1">New owner's GitHub username, organization, or enterprise name:</label>
        <label id="t2">Type in the name of the new owner</label>
        <p id="t3">When the transfer is completed, this app will be automatically uninstalled from your account.</p>
        <button><span class="Button-content"><span class="Button-label" id="t4">Transfer this GitHub App</span></span></button>
        <div class="Box-row"><strong id="t5">Transfer ownership of this GitHub App</strong></div>
        <button><span class="Button-content"><span class="Button-label" id="t6">Delete GitHub App</span></span></button>
        <h1 class="Overlay-title" id="t7">Delete GitHub App?</h1>
        <p id="t8">This will also uninstall the GitHub App from <strong>1 account</strong>.</p>
        <label id="t9">Please type in the name of the GitHub App to confirm</label>
        <button><span class="Button-content"><span class="Button-label" id="t10">I understand the consequences, delete this GitHub App</span></span></button>
        <div class="Box-row"><strong id="t11">Delete this GitHub App</strong></div>
        <div class="Box-row"><div id="t12">This cannot be undone. Please be certain.</div></div>
        <div class="Box-row"><strong id="t13">Make this GitHub App public</strong></div>
        <div class="Box-row"><div id="t14">Allow this GitHub App to be installed on other accounts.</div></div>
        <p id="many">This will also uninstall the GitHub App from <strong>12 accounts</strong>.</p><p>This action <strong>CANNOT</strong> be undone. This will permanently delete the <span class="branch-name text-bold ws-pre-wrap" id="name">Releases</span> GitHub App.</p><input id="who" placeholder="Search for new owner" aria-label="Type in the name of the GitHub App to confirm that you want to transfer this owner.">`,
      checks: [['#t0', 'Type the name of the GitHub App to confirm:'],
        ['#t1', 'New owner\'s GitHub username, organization, or enterprise name:'],
        ['#t2', 'Type in the name of the new owner'],
        ['#t3', 'When the transfer is completed, this app will be automatically uninstalled from your account.'],
        ['#t4', 'Transfer this GitHub App'],
        ['#t5', 'Transfer ownership of this GitHub App'],
        ['#t6', 'Delete GitHub App'],
        ['#t7', 'Delete GitHub App?'],
        ['#t8', 'This will also uninstall the GitHub App from <strong>1 account</strong>.'],
        ['#t9', 'Please type in the name of the GitHub App to confirm'],
        ['#t10', 'I understand the consequences, delete this GitHub App'],
        ['#t11', 'Delete this GitHub App'],
        ['#t12', 'This cannot be undone. Please be certain.'],
        ['#t13', 'Make this GitHub App public'],
        ['#t14', 'Allow this GitHub App to be installed on other accounts.'],
        ['#many', 'This will also uninstall the GitHub App from <strong>{count} accounts</strong>.', { count: '12' }]],
      aria: [['#who', 'Type in the name of the GitHub App to confirm that you want to transfer this owner.']], keeps: [['#name', 'Releases']]
    },
    {
      name: 'GitHub Appの設定（インストール）', url: 'https://github.com/settings/apps/x/installations',
      body: `<div class="BtnGroup"><span class="tooltipped" id="t0">Installed</span></div>
        <div class="Box-row"><span class="text-bold" id="account">Releases</span><a class="btn" id="gear" href="/settings/installations/1" aria-label="Installation settings"></a></div>`,
      checks: [['#t0', 'Installed']],
      aria: [['#gear', 'Installation settings']], keeps: [['#account', 'Releases']]
    },
    // CSS Modulesのクラス名の形式ごとに確かめる
    ...[['QuickSetupBox-module_mMHnnG_', 'GitCommandsBlock-module_enubWG_', 'SidebarAbout-module_eqNI3a_', ''], ['QuickSetupBox-module__', 'GitCommandsBlock-module__', 'SidebarAbout-module__', '__abc12']].map(([box, commands, about, hash]) => ({
      name: `空のリポジトリのトップ（${box}）`, url: REPO,
      body: `<ul class="list-style-none d-flex flex-shrink-0 flex-wrap"><li><button aria-labelledby="pin"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="pin">Pin octocat/Releases to your profile</span></li>
          <li><button id="fork" aria-label="Cannot fork because octocat/Releases is empty"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="empty">Cannot fork because octocat/Releases is empty</span></li>
          <li><div><div class="prc-ButtonGroup-Item-PqvDl"><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="lists">Star lists</span></div></div></li></ul>
        <div class="${about}noDescription${hash}"><span id="none">No description, website, or topics provided.</span></div><button id="edit" aria-label="Edit repository metadata"></button>
        <div class="prc-Card-Card-pYjuL OnboardingPrompts-module_2cbdmW_Prompt"><h3 id="copilot">Set up GitHub Copilot</h3><p id="agent">AI coding agent for tasks, projects, and automated work.</p><a class="prc-Button-ButtonBase-9n-Xk" href="/copilot"><span><span id="start">Get started with GitHub Copilot</span></span></a></div>
        <div class="prc-Card-Card-pYjuL OnboardingPrompts-module_2cbdmW_Prompt"><h3 id="add">Add collaborators to this repository</h3><p id="search">Search for people using their GitHub username or email address.</p><a class="prc-Button-ButtonBase-9n-Xk" href="${REPO}/settings/access"><span><span id="invite">Invite collaborators</span></span></a></div>
        <div class="${box}QuickSetup${hash}"><div class="${box}Header${hash}"><h3 class="${box}Title${hash}" id="quick"><strong>Quick setup</strong> — if you’ve done this kind of thing before</h3>
          <div><a class="prc-Button-ButtonBase-9n-Xk" href="x-github-client://x"><span><span id="desktop">Set up in GitHub Desktop</span></span></a><strong class="${box}OrSeparator${hash}" id="or">or</strong><ul id="protocol" aria-label="Clone protocol"></ul>
          <span class="${box}CloneInput${hash}"><input id="url" aria-label="Clone URL" value="https://github.com/octocat/Releases.git"><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="copy" aria-label="Copy URL to clipboard">Copy URL to clipboard</span></span></div>
          <p class="${box}Intro${hash}" id="intro">Get started by<!-- --> <a href="${REPO}/new/main">creating a new file</a> <!-- -->or<!-- --> <a href="${REPO}/upload">uploading an existing file</a>. We recommend every repository include a<!-- --> <a href="${REPO}/new/main?readme=1">README</a>,<!-- --> <a href="${REPO}/community/license/new">LICENSE</a>, and<!-- --> <a href="${REPO}/new/main?filename=.gitignore">.gitignore</a>.</p></div>
          <div class="${commands}CommandRow${hash}"><h3 class="${commands}CommandRowHeading${hash}" id="create">…or create a new repository on the command line</h3><div class="${commands}CommandRowBodyWrapper${hash}"><pre><code id="code">git init</code></pre><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="copyCreate">Copy create commands to clipboard</span></div></div>
          <div class="${commands}CommandRow${hash}"><h3 class="${commands}CommandRowHeading${hash}" id="push">…or push an existing repository from the command line</h3><div class="${commands}CommandRowBodyWrapper${hash}"><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="copyPush">Copy push commands to clipboard</span></div></div></div>
        <p class="${commands}ProTip${hash}"><svg></svg><span id="tip"><strong>ProTip!</strong> Use the URL for this page when adding GitHub as a remote.</span></p><h3 id="other"><strong>or</strong></h3><a class="btn" id="button" href="/x">or</a>`,
      checks: [['#pin', 'Pin {owner}/{repo} to your profile', { owner: 'octocat', repo: 'Releases' }], ['#empty', 'Cannot fork because {owner}/{repo} is empty', { owner: 'octocat', repo: 'Releases' }], ['#lists', 'Star lists'],
        ['#none', 'No description, website, or topics provided.'], ['#copilot', 'Set up GitHub Copilot'], ['#agent', 'AI coding agent for tasks, projects, and automated work.'], ['#start', 'Get started with GitHub Copilot'],
        ['#add', 'Add collaborators to this repository'], ['#search', 'Search for people using their GitHub username or email address.'], ['#invite', 'Invite collaborators'],
        ['#quick', '<strong>Quick setup</strong> — if you’ve done this kind of thing before'], ['#desktop', 'Set up in GitHub Desktop'], ['#or', 'or'], ['#copy', 'Copy URL to clipboard'],
        ['#intro', 'Get started by <a>creating a new file</a> or <a>uploading an existing file</a>. We recommend every repository include a <a>README</a>, <a>LICENSE</a>, and <a>.gitignore</a>.'],
        ['#create', '…or create a new repository on the command line'], ['#copyCreate', 'Copy create commands to clipboard'], ['#push', '…or push an existing repository from the command line'], ['#copyPush', 'Copy push commands to clipboard'],
        ['#tip', '<strong>ProTip!</strong> Use the URL for this page when adding GitHub as a remote.']],
      aria: [['#fork', 'Cannot fork because {owner}/{repo} is empty', { owner: 'octocat', repo: 'Releases' }], ['#edit', 'Edit repository metadata'], ['#protocol', 'Clone protocol'], ['#url', 'Clone URL'], ['#copy', 'Copy URL to clipboard']],
      keeps: [['#code', 'git init'], ['#other', 'or'], ['#button', 'or']],
      extra: () => assert.equal(page.document.querySelector('#url').value, 'https://github.com/octocat/Releases.git')
    })),
    {
      name: '公開リポジトリの設定（一般）', url: `${REPO}/settings`,
      body: `<div class="avatar-upload">${['Uploading...', 'This file is empty.', 'Please upload a picture smaller than 1 MB.', 'Please upload a picture smaller than 10,000x10,000.', 'We only support PNG, GIF, or JPG pictures.',
          'Something went really wrong and we can’t process that picture.', 'File contents don’t match the file extension.'].map((text, i) => `<div class="upload-state" id="state${i}"> ${text} </div>`).join('')}</div>
        <dialog class="Overlay" id="visibility-menu-dialog-private"><h1 class="Overlay-title" id="title">Make octocat/Releases private</h1><div class="Overlay-body" id="body" aria-label="Effects of making this repository private"><div id="repo-visibility-warning-private-container"><div class="mt-2">
          ${['Any custom Dependabot alert rules will be disabled unless GitHub Advanced Security is enabled for this repository.', 'Current forks will remain public and will be detached from this repository.', 'Advanced Security will be disabled.'
          ].map((text, i) => `<div class="TimelineItem repository-visibility-change-warning"><div class="TimelineItem-body" id="effect${i}"> ${text} </div></div>`).join('')}</div></div></div>
          <button type="submit"><span class="Button-content"><span class="Button-label" id="private">Make this repository private</span></span></button></dialog>
        <dialog class="Overlay"><div class="Overlay-body"><div class="flex-1"><p class="overflow-hidden mb-1" id="stop">Security features will be interrupted:</p><ul class="tmp-ml-3"><li><span id="scan">Code scanning will be paused</span></li></ul></div></div></dialog>`,
      checks: [['#state0', 'Uploading...'], ['#state1', 'This file is empty.'], ['#state2', 'Please upload a picture smaller than 1 MB.'], ['#state3', 'Please upload a picture smaller than 10,000x10,000.'],
        ['#state4', 'We only support PNG, GIF, or JPG pictures.'], ['#state5', 'Something went really wrong and we can’t process that picture.'], ['#state6', 'File contents don’t match the file extension.'],
        ['#title', 'Make {owner}/{repo} private', { owner: 'octocat', repo: 'Releases' }], ['#private', 'Make this repository private'], ['#stop', 'Security features will be interrupted:'], ['#scan', 'Code scanning will be paused'],
        ['#effect0', 'Any custom Dependabot alert rules will be disabled unless GitHub Advanced Security is enabled for this repository.'], ['#effect1', 'Current forks will remain public and will be detached from this repository.'],
        ['#effect2', 'Advanced Security will be disabled.']],
      aria: [['#body', 'Effects of making this repository private']]
    },
    {
      name: '公開範囲の変更と削除の確認ダイアログ', url: `${REPO}/settings`,
      body: `<dialog class="Overlay" id="visibility-menu-dialog-public"><div class="Overlay-body"><div id="repo-visibility-warning-public-container"><div class="mt-2">
          ${['The code will be visible to everyone who can visit https://github.com', 'Anyone can fork your repository.', 'All push rulesets will be disabled.', 'Your changes will be published as activity.',
            'Actions history and logs will be visible to everyone.'].map((text, i) => `<div class="TimelineItem TimelineItem--condensed repository-visibility-change-warning"><div class="TimelineItem-badge"></div><div class="TimelineItem-body" id="effect${i}"> ${text} </div></div>`).join('')}</div></div></div>
          <button type="button"><span class="Button-content"><span class="Button-label" id="read">I have read and understand these effects</span></span></button><button type="submit"><span class="Button-content"><span class="Button-label" id="public">Make this repository public</span></span></button></dialog>
        <dialog class="Overlay" id="repo-delete-menu-dialog"><div class="Overlay-body"><div id="repo-delete-warning-container"><div class="text-center"><p class="text-bold f3" id="target">octocat/Releases</p></div><div class="flash flash-warn" id="warn"> Unexpected bad things will happen if you don’t read this! </div>
          <div class="mt-2"><div class="TimelineItem repository-delete-warning"><div class="TimelineItem-badge"></div><div class="TimelineItem-body" id="lose"> This will permanently delete the <strong>octocat/Releases</strong> repository, wiki, issues, comments, packages, secrets, workflow runs, and remove all collaborator associations. </div></div>
          <div class="TimelineItem repository-delete-warning"><div class="TimelineItem-body" id="plan"> This will not change your billing plan. If you want to downgrade, you can do so in your Billing Settings. </div></div></div></div></div>
          <primer-text-field><label class="FormControl-label" id="type"> To confirm, type "octocat/Releases" in the box below </label></primer-text-field></dialog>`,
      checks: [['#effect0', 'The code will be visible to everyone who can visit https://github.com'], ['#effect1', 'Anyone can fork your repository.'], ['#effect2', 'All push rulesets will be disabled.'],
        ['#effect3', 'Your changes will be published as activity.'], ['#effect4', 'Actions history and logs will be visible to everyone.'], ['#read', 'I have read and understand these effects'], ['#public', 'Make this repository public'],
        ['#warn', 'Unexpected bad things will happen if you don’t read this!'], ['#plan', 'This will not change your billing plan. If you want to downgrade, you can do so in your Billing Settings.'],
        ['#lose', 'This will permanently delete the <strong>{owner}/{repo}</strong> repository, wiki, issues, comments, packages, secrets, workflow runs, and remove all collaborator associations.', { owner: 'octocat', repo: 'Releases' }],
        ['#type', 'To confirm, type "{owner}/{repo}" in the box below', { owner: 'octocat', repo: 'Releases' }]],
      keeps: [['#target', 'octocat/Releases']]
    },
    {
      name: '無料プランのプライベートリポジトリの設定（一般）', url: `${REPO}/settings`,
      body: `<div id="options_bucket"><article class="d-flex"><div><h1 class="h4" id="wiki">Upgrade or make this repository public to enable Wikis</h1><p class="color-fg-muted" id="about">GitHub Wikis is a simple way to let others contribute content. Any GitHub user can create and edit pages to use for documentation, examples, support, or anything you wish.</p>
          <div class="d-flex"><a class="f6" id="learn" href="https://docs.github.com/x">Learn more about wikis</a></div></div></article>
        <div class="flash"><div><h3 class="h5" id="show">Display a "Sponsor" button</h3><p class="mb-0" id="links">Add links to GitHub Sponsors or third-party methods your repository accepts for financial contributions to your project.</p></div><a class="btn btn-primary" id="set" href="${REPO}/new/main">Set up sponsor button</a></div>
        <p class="note" id="auto">Waits for merge requirements to be met and then merges automatically. <a class="small" href="https://docs.github.com/y">Why is this option disabled?</a></p></div>`,
      checks: [['#wiki', 'Upgrade or make this repository public to enable Wikis'], ['#learn', 'Learn more about wikis'], ['#show', 'Display a "Sponsor" button'], ['#set', 'Set up sponsor button'],
        ['#about', 'GitHub Wikis is a simple way to let others contribute content. Any GitHub user can create and edit pages to use for documentation, examples, support, or anything you wish.'],
        ['#links', 'Add links to GitHub Sponsors or third-party methods your repository accepts for financial contributions to your project.'],
        ['#auto', 'Waits for merge requirements to be met and then merges automatically. <a>Why is this option disabled?</a>']]
    },
    ...[false, true].map((selected) => ({
      name: `リポジトリの移譲（移譲先を${selected ? '選んだ後' : '選ぶ前'}）`, url: `${REPO}/transfer`,
      body: `<react-app><div><form class="container-md"><div><div class="prc-Stack-Stack-UQ9k6"><div><h1 class="f2 prc-Heading-Heading-MtWFE" id="title">Transfer repository: octocat/Releases</h1></div></div>
          <span class="fgColor-muted" id="about">Transfer this repository to another user or to an organization where you have the ability to create repositories.</span></div><div class="text-italic" id="required">Required fields are marked with an asterisk (*).</div>
        <div><div class="sectionWithBorder__MDYgwl"><section id="more" aria-label="Further information on repository transfers"><div class="prc-Flash-Flash-q6HW0" id="see"><svg></svg>To understand admin access, teams, issue assignments, and redirects after a repository is transferred, see<!-- --> <a class="prc-Link-Link-9ZwDx" href="https://docs.github.com/x">Transferring a repository</a> <!-- -->in GitHub Help.</div></section>
          <span class="inlineBlockText__IG2LHC" id="delay">Transferring may be delayed until the new owner approves the transfer.</span></div>
        <fieldset class="prc-CheckboxOrRadioGroup-GroupFieldset-wQbrJ"><legend class="prc-CheckboxOrRadioGroup-GroupLegend-qbh-X"><span class="prc-CheckboxOrRadioGroup-RadioGroupLabel-C-0pm"><div><div class="prc-CheckboxOrRadioGroup-GroupLabelChildren-ObjCg" id="new">New owner</div><span>*</span></div></span><span class="prc-src-InternalVisuallyHidden-2YaI6" id="must">, required</span></legend>
          <label class="prc-components-Label-2mrqP"><p id="select">Select one of my organizations</p><button type="button" id="owner-dropdown-header-button" aria-label="${selected ? 'Releases, Owner (Required)' : 'Choose an owner'}"><span data-component="buttonContent">${selected ? '<span data-component="leadingVisual"><img></span>' : ''}<span data-component="text" id="owner">${selected ? 'Releases' : 'Choose an owner'}</span></span></button></label>
          <label class="prc-components-Label-2mrqP"><p id="specify">Specify an organization or username</p></label></fieldset>
          ${selected ? '<div><label class="prc-components-Label-2mrqP"><span class="prc-components-RequiredText-7UsHS"><span id="name">Repository name</span><span>*</span></span></label><span class="prc-components-InputValidation-kbli-"><span class="prc-components-ValidationText-JEfut" id="free">Settings<!-- --> is available.</span></span></div>' : ''}
          <label class="prc-components-Label-2mrqP"><span class="prc-components-RequiredText-7UsHS"><span id="type">Type <b>octocat/Releases</b> to confirm.</span><span>*</span></span></label><input type="text" id="field" aria-label="Type octocat/Releases to confirm"></div>
        <button type="submit"><span><span id="submit">I understand, transfer this repository.</span></span></button></form></div></react-app>
        <div class="ownerDropdownFilter__JvTDUW"><input type="text" id="search" aria-label="Search owner"></div><div id="group" role="group" aria-label="Owners"><ul role="menu" aria-labelledby="owner-dropdown-header-button"><li role="menuitemradio"><span id="option">Releases</span></li></ul></div>`,
      checks: [['#title', 'Transfer repository: {owner}/{repo}', { owner: 'octocat', repo: 'Releases' }], ['#about', 'Transfer this repository to another user or to an organization where you have the ability to create repositories.'],
        ['#required', 'Required fields are marked with an asterisk (*).'], ['#see', 'To understand admin access, teams, issue assignments, and redirects after a repository is transferred, see <a>Transferring a repository</a> in GitHub Help.'],
        ['#delay', 'Transferring may be delayed until the new owner approves the transfer.'], ['#new', 'New owner'], ['#must', ', required'], ['#select', 'Select one of my organizations'], ['#specify', 'Specify an organization or username'],
        ['#type', 'Type <b>{owner}/{repo}</b> to confirm.', { owner: 'octocat', repo: 'Releases' }], ['#submit', 'I understand, transfer this repository.'],
        ...(selected ? [['#name', 'Repository name'], ['#free', '{repo} is available.', { repo: 'Settings' }]] : [['#owner', 'Choose an owner']])],
      aria: [['#more', 'Further information on repository transfers'], ['#field', 'Type {owner}/{repo} to confirm', { owner: 'octocat', repo: 'Releases' }], ['#search', 'Search owner'], ['#group', 'Owners'],
        ['#owner-dropdown-header-button', ...(selected ? ['{owner}, Owner (Required)', { owner: 'Releases' }] : ['Choose an owner'])]],
      keeps: [['#option', 'Releases'], ...(selected ? [['#owner', 'Releases']] : [])]
    })),
    {
      name: 'プルリクエストのポリシーが1つもないとき', url: `${REPO}/settings/pull-requests`,
      body: `<h1 class="Subhead-heading" id="title">Pull request policies</h1><div class="d-flex"><div><h2 id="none">No pull request policies yet</h2>
        <p class="color-fg-muted" id="about">Create a policy to automatically enroll matching pull requests in Agent merge.</p><a class="prc-Button-ButtonBase-9n-Xk" href="${REPO}/settings/pull-requests/new"><span><span id="new">New pull request policy</span></span></a></div></div>`,
      checks: [['#title', 'Pull request policies'], ['#none', 'No pull request policies yet'], ['#new', 'New pull request policy'],
        ['#about', 'Create a policy to automatically enroll matching pull requests in Agent merge.']]
    },
    {
      name: 'ブランチ保護ルールが1つもないとき', url: `${REPO}/settings/branches`,
      body: `<div class="prc-Banner-BannerContent-LraS2"><h2 id="title">Protect your branches with repository rulesets</h2><div class="BannerDescription" id="about"><a href="https://docs.github.com/a">Rulesets</a> <!-- -->are the recommended way to protect branches, with required deployments, bypass lists, org-level enforcement, and more.<!-- --> <a href="https://docs.github.com/b">Classic branch protections</a> <!-- -->are also available but offer fewer capabilities.</div></div>
        <a class="prc-Button-ButtonBase-9n-Xk BannerPrimaryAction" href="${REPO}/settings/rules/new"><span><span id="ruleset">Add branch ruleset</span></span></a><a class="prc-Button-ButtonBase-9n-Xk BannerPrimaryAction" href="${REPO}/settings/branch_protection_rules/new"><span><span id="classic">Add classic branch protection rule</span></span></a>`,
      checks: [['#title', 'Protect your branches with repository rulesets'], ['#ruleset', 'Add branch ruleset'], ['#classic', 'Add classic branch protection rule'],
        ['#about', '<a>Rulesets</a> are the recommended way to protect branches, with required deployments, bypass lists, org-level enforcement, and more. <a>Classic branch protections</a> are also available but offer fewer capabilities.']]
    },
    {
      name: '保護されたタグの設定', url: `${REPO}/settings/tag_protection`,
      body: `<div class="innerRow__xKs-31"><div class="textWrapper__GcZpdB"><p class="titleText__OCDb-1" id="level">Level up your tag protections with Repository Rules</p></div></div><h1 class="Subhead-heading" id="title">Protected tags</h1>
        <div class="blankslate"><h3 class="blankslate-heading" id="old">Protected tags have been deprecated</h3><div class="blankslate-action"><a class="Link" id="go" href="${REPO}/settings/rules">Go to rulesets to create new tag rules</a></div></div>`,
      checks: [['#level', 'Level up your tag protections with Repository Rules'], ['#title', 'Protected tags'], ['#old', 'Protected tags have been deprecated'], ['#go', 'Go to rulesets to create new tag rules']]
    },
    {
      name: 'Actionsの全般設定', url: `${REPO}/settings/actions`,
      body: `<div class="FormControl"><span class="FormControl-caption"><span class="text-small color-fg-muted" id="patterns">Wildcards, tags, and SHAs are allowed. Use <code>!</code> prefix to block.<br> Action examples: <code id="code">octo-org/octo-repo@*</code>, <code>!octo-org/octo-repo@v2</code><br> Reusable workflow examples: <code>octo-org/octo-repo/.github/workflows/build.yml@main</code><br> Entire organization or repository examples: <code>octo-org/*</code>, <code>octo-org/octo-repo/*</code></span></span></div>
        <form><div class="form-checkbox"><label id="access"><input type="radio"> Accessible from repositories owned by the user 'Releases' <p class="note" id="note">Workflows in other repositories that are owned by the user 'Releases' can access the actions and reusable workflows in this repository. Access is allowed only from private repositories.</p></label></div></form>`,
      checks: [['#note', "Workflows in other repositories that are owned by the user '{user}' can access the actions and reusable workflows in this repository. Access is allowed only from private repositories.", { user: 'Releases' }]],
      keeps: [['#code', 'octo-org/octo-repo@*']],
      extra: (dict) => {
        assert.ok(flat(page.text('#access')).startsWith(flat(fill(dict["Accessible from repositories owned by the user '{user}'"], { user: 'Releases' }))));
        assert.equal(flat(page.text('#patterns')), flat(`${dict['Wildcards, tags, and SHAs are allowed. Use']}!${dict['prefix to block.']}${dict['Action examples:']}octo-org/octo-repo@*,!octo-org/octo-repo@v2
          ${dict['Reusable workflow examples:']}octo-org/octo-repo/.github/workflows/build.yml@main${dict['Entire organization or repository examples:']}octo-org/*,octo-org/octo-repo/*`));
      }
    },
    {
      name: 'Actionsのポリシーが1つもないとき', url: `${REPO}/settings/actions/rules`,
      body: `<div class="d-flex"><div><p class="color-fg-muted" id="about">Define whether actions can run in specific contexts. <a id="learn" href="https://docs.github.com/x">Learn more about <!-- -->policies<!-- -->.</a></p></div></div>`,
      checks: [['#learn', 'Learn more about policies.']],
      extra: (dict) => assert.ok(flat(page.text('#about')).startsWith(flat(dict['Define whether actions can run in specific contexts.'])))
    },
    {
      name: 'Actionsポリシーのインサイト', url: `${REPO}/settings/actions/rules/insights`,
      body: `<h1 class="Subhead-heading" id="title">Actions policy insights</h1><div><h1 class="Heading__wT3EQl" id="see">See how rulesets are affecting this <!-- -->repository</h1>
        <span class="color-fg-muted Text__WZj9jl" id="about">Enterprise accounts enable you to review commits against rulesets to track pass, fail, or bypass status for greater oversight and understanding.</span><a class="btn-premium prc-Button-ButtonBase-9n-Xk" href="/account/enterprises/new"><span><span id="try">Try GitHub Enterprise</span></span></a></div>`,
      checks: [['#title', 'Actions policy insights'], ['#see', 'See how rulesets are affecting this repository'], ['#try', 'Try GitHub Enterprise'],
        ['#about', 'Enterprise accounts enable you to review commits against rulesets to track pass, fail, or bypass status for greater oversight and understanding.']]
    },
    {
      name: 'OIDCの設定', url: `${REPO}/settings/actions/oidc-configuration`,
      body: `<div class="sectionContainer__pNZVij"><p class="subtitleText__mvylBC" id="about">Customize the subject (sub) claim in the OIDC token, used to identify the workflow run context.</p></div>
        <span class="prc-FormControl-Caption-GNJPU" data-component="FormControl.Caption" id="template">When selected, use upstream template for the subject claim. Unselect to set a custom template.</span>
        <div class="subClaimPrefixControl__v3adhG"><span class="snippetLabel__I0ZZkL" id="label">Default subject claim prefix</span><div class="snippetRow__Mc8TSc"><code class="snippet__3_zHjl" id="value">Releases</code><button aria-labelledby="copy"></button>
        <span class="prc-TooltipV2-Tooltip-tLeuB tooltip__XwO6MO" id="copy" aria-label="Copy subject claim prefix">Copy subject claim prefix</span></div><span class="snippetCaption__CtEWpO" id="use">Use this prefix when configuring trust policies in your cloud provider.</span></div>`,
      checks: [['#about', 'Customize the subject (sub) claim in the OIDC token, used to identify the workflow run context.'], ['#label', 'Default subject claim prefix'], ['#copy', 'Copy subject claim prefix'],
        ['#template', 'When selected, use upstream template for the subject claim. Unselect to set a custom template.'], ['#use', 'Use this prefix when configuring trust policies in your cloud provider.']],
      aria: [['#copy', 'Copy subject claim prefix']], keeps: [['#value', 'Releases']]
    },
    {
      name: 'Webhookの一覧', url: `${REPO}/settings/hooks`,
      body: `<ul><li class="listgroup-item hook-item"><div class="mb-2 flex-auto"><span class="item-status"><a id="status" href="${REPO}/settings/hooks/1?tab=deliveries" aria-label="Deliveries"></a></span>
        <a class="css-truncate" href="${REPO}/settings/hooks/1"><span class="hook-url css-truncate-target" id="hook">https://example.com/Releases</span></a> <em class="description css-truncate" id="events">(<span class="css-truncate-target" id="all">all events</span>)</em><p class="mb-n1" id="never">This hook has never been triggered.</p></div></li></ul>`,
      checks: [['#all', 'all events'], ['#never', 'This hook has never been triggered.']], aria: [['#status', 'Deliveries']], keeps: [['#hook', 'https://example.com/Releases']]
    },
    {
      name: 'Codespacesのプリビルドが1つもないとき', url: `${REPO}/settings/codespaces`,
      body: `<div class="Subhead"><h3 class="Subhead-heading" id="title">Prebuild configuration</h3><div class="Subhead-actions"><a class="btn-primary btn" id="set" href="${REPO}/settings/codespaces/prebuild_configurations/new">Set up prebuild</a></div></div>
        <div class="Box-body text-center"><div class="container-sm"><div><h4 id="none">There are no prebuilds configured for this repository</h4></div><p class="color-fg-subtle" id="about">Prebuild configurations speed up Codespace creations significantly by pre-executing all the tasks required to build your development environment.</p><div><a class="Link--inTextBlock Link" id="learn" href="https://docs.github.com/x">Learn more about setting up prebuilds</a></div></div></div>`,
      checks: [['#title', 'Prebuild configuration'], ['#set', 'Set up prebuild'], ['#none', 'There are no prebuilds configured for this repository'], ['#learn', 'Learn more about setting up prebuilds'],
        ['#about', 'Prebuild configurations speed up Codespace creations significantly by pre-executing all the tasks required to build your development environment.']]
    },
    {
      name: 'GitHub Pagesの設定', url: `${REPO}/settings/pages`,
      body: `<svg id="saved" class="octicon" aria-label="Page source has been saved"></svg><ul id="branches" class="ActionListWrap" aria-label="Select branch options"></ul><ul id="folders" class="ActionListWrap" aria-label="Select folder options"></ul>`,
      checks: [], aria: [['#saved', 'Page source has been saved'], ['#branches', 'Select branch options'], ['#folders', 'Select folder options']]
    },
    {
      name: '高度なセキュリティの設定', url: `${REPO}/settings/security_analysis`,
      body: `<a class="Button--secondary Button" href="${REPO}/new/main"><span class="Button-content"><span class="Button-label" id="create">Create dependabot.yml</span></span></a><dependabot-runner-settings><div><tool-tip class="sr-only" id="tip">Edit runner type</tool-tip></div></dependabot-runner-settings>
        ${['alerts', 'updates', 'grouping'].map((id, i) => `<dialog class="Overlay" id="vulnerability-${id}-dialog"><scrollable-region><div class="Overlay-body" id="${id}"> ${["Dependabot alerts needs the dependency graph to be enabled, so we'll turn that on too.", "Dependabot security updates needs the dependency graph and Dependabot alerts to be enabled, so we'll turn them on too.",
          "Grouped security updates needs the dependency graph, Dependabot alerts and Dependabot security updates to be enabled, so we'll turn them on too"][i]} </div></scrollable-region></dialog>`).join('')}`,
      checks: [['#create', 'Create dependabot.yml'], ['#tip', 'Edit runner type'], ['#alerts', "Dependabot alerts needs the dependency graph to be enabled, so we'll turn that on too."],
        ['#updates', "Dependabot security updates needs the dependency graph and Dependabot alerts to be enabled, so we'll turn them on too."],
        ['#grouping', "Grouped security updates needs the dependency graph, Dependabot alerts and Dependabot security updates to be enabled, so we'll turn them on too"]]
    },
    ...[['secrets/actions', 'secrets', 'Anyone with collaborator access to this repository can use these secrets and variables for actions. They are not passed to workflows that are triggered by a pull request from a fork.'],
      ['secrets/dependabot', 'secrets', 'Secrets are not passed to forks.'], ['variables/actions', 'variables', 'Anyone with collaborator access to this repository can use these secrets and variables for actions. They are not passed to workflows that are triggered by a pull request from a fork.'],
      ['variables/agents', 'variables', 'Anyone with collaborator access to this repository can use these secrets and variables for the Copilot cloud agent.']
    ].map(([path, kind, about]) => ({
      name: `シークレットと変数の設定（${path}）`, url: `${REPO}/settings/${path}`,
      body: `<h1 class="Subhead-heading" id="title">Agents secrets and variables</h1><p id="about">${about}</p>
        ${['environment', 'repository'].map((id) => `<div class="prc-Blankslate-Blankslate-Eihy3"><p class="Blankslate-Description"><span class="emptyMessage__1F6cno" id="${id}">This ${id} has no ${kind}.</span></p></div>`).join('')}<table><tbody><tr><td><code id="name">Releases</code></td></tr></tbody></table>`,
      checks: [['#title', 'Agents secrets and variables'], ['#about', about], ['#environment', `This environment has no ${kind}.`], ['#repository', `This repository has no ${kind}.`]], keeps: [['#name', 'Releases']]
    })),
    {
      name: 'GitHub Appが1つもないとき', url: `${REPO}/settings/installations`,
      body: `<div class="Subhead"><div class="Subhead-description" id="about"> GitHub Apps augment and extend your workflows on GitHub with commercial, open source, and homegrown tools. </div></div><div class="blankslate"><h2 class="blankslate-heading" id="none">There aren't any GitHub Apps installed on this repository.</h2></div>`,
      checks: [['#about', 'GitHub Apps augment and extend your workflows on GitHub with commercial, open source, and homegrown tools.'], ['#none', "There aren't any GitHub Apps installed on this repository."]]
    },
    {
      name: 'オートリンク参照が1つもないとき', url: `${REPO}/settings/key_links`,
      body: `<div class="Subhead"><div class="Subhead-actions"><a class="btn btn-sm" id="add" href="${REPO}/settings/key_links/new">Add autolink reference</a></div></div><div class="blankslate"><h2 class="blankslate-heading" id="none">No custom autolink references have been created yet.</h2></div>`,
      checks: [['#add', 'Add autolink reference'], ['#none', 'No custom autolink references have been created yet.']]
    },
    {
      name: 'Copilotのインターネットアクセスの設定', url: `${REPO}/settings/copilot/internet_access`,
      body: `<div class="descriptionBox"><a id="learn" href="https://docs.github.com/x" aria-label="Learn more about the recommended allowlist">Learn more</a></div>`,
      checks: [], aria: [['#learn', 'Learn more about the recommended allowlist']]
    },
    {
      name: 'ルールセットが1つもないとき', url: `${REPO}/settings/rules`,
      // リンクの文言は、Reactが「rulesets」を別のテキストノードに分ける
      body: `<div class="d-flex"><div><h2 id="none">You haven't created any rulesets</h2><p class="color-fg-muted" id="about">Define whether collaborators can delete or force push and set requirements for any pushes, such as passing status checks or a linear commit history. <a id="learn" href="https://docs.github.com/x">Learn more about <!-- -->rulesets<!-- -->.</a></p>
        <button><span id="new">New ruleset</span></button></div></div>`,
      checks: [['#none', "You haven't created any rulesets"], ['#learn', 'Learn more about rulesets.'], ['#new', 'New ruleset']],
      extra: (dict) => assert.ok(flat(page.text('#about')).startsWith(flat(dict['Define whether collaborators can delete or force push and set requirements for any pushes, such as passing status checks or a linear commit history.'])))
    },
    ...[[
      ['{count} branch rules • targeting {count2} branches', { count: '5', count2: '0' }], ['{count} branch rules • targeting 1 branch', { count: '5' }],
      ['1 branch rule • targeting {count} branches', { count: '3' }], ['1 branch rule • targeting 1 branch', {}],
      ['{count} tag rules • targeting {count2} tags', { count: '5', count2: '30' }], ['{count} tag rules • targeting 1 tag', { count: '5' }],
      ['1 tag rule • targeting {count} tags', { count: '3' }], ['1 tag rule • targeting 1 tag', {}]
    ]].map((rules) => ({
      name: 'ルールセットの一覧', url: `${REPO}/settings/rules`,
      body: `<ul>${rules.map(([text, values], i) => `<li class="Box-row d-flex"><div><div class="f5 text-bold"><a id="name${i}" class="color-fg-default" href="${REPO}/settings/rules/${i}">Releases</a></div>
          <div class="d-flex"><span class="text-small color-fg-muted mr-1"><span id="rules${i}">${fill(text, values)}</span></span></div></div><button aria-labelledby="menu${i}"></button><span id="menu${i}" class="prc-TooltipV2-Tooltip-tLeuB">Ruleset menu</span></li>`).join('')}</ul>`,
      checks: rules.flatMap(([text, values], i) => [[`#rules${i}`, text, values], [`#menu${i}`, 'Ruleset menu']]),
      keeps: rules.map((_, i) => [`#name${i}`, 'Releases'])
    })),
    {
      name: 'プライベートリポジトリの設定（一般）', url: `${REPO}/settings`,
      body: `<h1 class="sr-only" id="title">Settings: octocat/Releases</h1><div id="options_bucket">
        <form><tool-tip id="tip" role="tooltip">Rename branch</tool-tip></form><div class="flash"><h3 id="start">Get started with Discussions</h3></div>
        <div class="js-select-one-warning flash" id="one"> You must select at least one option </div>
        <div class="js-no-merge-commit-warning flash" id="linear"> You must select squashing or rebasing option. This is because linear history is required on at least one protected branch. </div>
        <label id="limit">Up to <input type="number" value="5"> branches and tags can be updated in a push</label>
        <ul><li class="Box-row"><div class="flex-auto"><strong>Change repository visibility</strong><div class="mb-0" id="private"> This repository is currently private. </div></div></li></ul></div>
        <dialog class="Overlay"><h1 class="Overlay-title" id="public">Make octocat/Releases public</h1><div class="Overlay-body" role="region" id="effects" aria-label="Effects of making this repository public"></div></dialog>
        <dialog class="Overlay"><div class="Overlay-body"><ul class="tmp-ml-4 mb-2"><li id="rule">Branch protection rule enforcement</li><li id="api">Branch protection rule APIs</li></ul></div></dialog>
        <dialog class="Overlay"><h1 class="Overlay-title" id="archive">Archive repository</h1><div class="Overlay-body"><ul class="tmp-ml-3"><li id="update">Updating any repository settings</li>
        <li id="close">Closing all open issues and pull requests</li><li id="note">Making a note in your README</li></ul><p id="type">Please type <strong>octocat/Releases</strong> to confirm.</p></div>
        <button><span class="Button-label"><span class="d-md-inline-block d-none" id="confirm">I understand the consequences, archive this repository</span></span></button></dialog>
        <dialog class="Overlay"><div class="Overlay-body"><ul class="ActionListWrap"><li><span id="branch">Releases</span></li></ul></div></dialog>`,
      checks: [['#title', 'Settings: {owner}/{repo}', { owner: 'octocat', repo: 'Releases' }], ['#tip', 'Rename branch'], ['#start', 'Get started with Discussions'],
        ['#one', 'You must select at least one option'], ['#private', 'This repository is currently private.'],
        ['#linear', 'You must select squashing or rebasing option. This is because linear history is required on at least one protected branch.'],
        ['#public', 'Make {owner}/{repo} public', { owner: 'octocat', repo: 'Releases' }], ['#rule', 'Branch protection rule enforcement'], ['#api', 'Branch protection rule APIs'],
        ['#archive', 'Archive repository'], ['#update', 'Updating any repository settings'], ['#close', 'Closing all open issues and pull requests'],
        ['#note', 'Making a note in your README'], ['#type', 'Please type <strong>{owner}/{repo}</strong> to confirm.', { owner: 'octocat', repo: 'Releases' }],
        ['#confirm', 'I understand the consequences, archive this repository']],
      aria: [['#effects', 'Effects of making this repository public']], keeps: [['#branch', 'Releases']],
      extra: (dict) => assert.equal(flat(page.text('#limit')), flat(`${dict['Up to']} ${dict['branches and tags can be updated in a push']}`))
    },
    {
      name: 'プライベートリポジトリの設定（コラボレーター）', url: `${REPO}/settings/access`,
      body: `<div class="gap-3 d-flex"><div><strong id="kind">Private repository</strong><span class="flex-1 color-fg-muted" id="only">Only those with access to this repository can view it</span></div></div><span id="name">Releases</span>
        <dialog open role="dialog" id="add-access-dialog-team-dialog"><ul role="listbox"><li role="none"><button role="option"><span><img class="avatar avatar-small circle" src="data:,"></span>
          <span class="ActionListItem-descriptionWrap"><span class="ActionListItem-label" id="team">Star</span><span class="ActionListItem-description">octo-org/star</span></span></button></li>
          <li role="none"><button role="option"><span class="ActionListItem-label" id="fixed">Teams</span></button></li></ul></dialog>`,
      checks: [['#kind', 'Private repository'], ['#only', 'Only those with access to this repository can view it'], ['#fixed', 'Teams']], keeps: [['#name', 'Releases'], ['#team', 'Star']]
    },
    {
      name: 'Organizationのリポジトリのアクセス権', url: `${REPO}/settings/access`,
      body: `<div class="border color-border-muted"><div class="d-flex"><span class="flex-auto f5" id="base">Base role</span><span class="Label" id="value">Write</span></div>
          <p class="f6 color-fg-muted" id="unset"> <strong>No base role set.</strong> Only <a href="/orgs/o/people">Owners</a> and those with direct access can access this repository. <a href="/x">Set base role</a>. </p></div>
        <div class="border color-border-muted"><p class="f6 color-fg-muted" id="direct"> <strong>2 entities</strong> have access to this repository. <a href="/x">2 members</a>. </p></div>
        <div class="border color-border-muted"><p class="f6 color-fg-muted" id="through"> <strong> 0 users and </strong> <strong> <a href="/x">0 teams</a> </strong> can access this repository through the organization. <a href="/x">Manage</a>. </p></div>
        <button id="role-filter-menu-button"><span id="filter">Role</span></button><ul role="menu" id="role-filter-menu-list"><li><a role="menuitemradio" id="write">Write</a></li></ul>
        <button id="current">Role: write</button><button id="tab">Write</button><button id="role">Role</button>
        <div id="repository-access-table"><div class="Box"><div class="sr-only" id="loaded"> 2 results loaded </div>
          <div class="col-6"><a href="/octocat"><strong id="display">Releases</strong></a><span class="f6 color-fg-muted" id="login"> star </span></div>
          <div class="col-6"><span class="f6 color-fg-muted" id="collaborator"> octocat • Collaborator </span></div><a id="mixed-role-1"><span class="f6" id="mixed">Mixed roles</span></a></div></div>
        <dialog open role="dialog" id="permission-select-user-1-dialog"><h1 class="h5" id="option">Write</h1><span class="f6 text-normal" id="can">Can read, clone, and push to this repository. Can also manage issues, pull requests, and repository settings, including adding collaborators.</span>
          <p id="granular">Enterprise accounts offer organizations granular control over permissions, and up to three custom repository roles.</p><div class="h5" id="custom">Add custom roles with <span class="color-text-premium">GitHub Enterprise</span></div></dialog>
        <dialog open role="dialog" id="add-access-dialog-user-dialog"><h1 id="add">Add teams to Star</h1><ul role="listbox"><li role="none"><button role="option"><img class="avatar" src="data:,"><span class="ActionListItem-label" id="person">Star</span>
          <span class="ActionListItem-description" id="already">•Already has access to this repository</span></button></li></ul><div class="SelectPanel-emptyPanel"><h2 id="empty">No matching team found</h2></div></dialog>
        <div class="SelectMenu-title" id="menu">Filter by member type</div><a class="SelectMenu-item" id="outside"> Outside Collaborators </a><input placeholder="Search by name" id="search">
        <div class="col-lg-8"><p class="color-fg-muted" id="enterprise">Enterprise accounts offer organizations more granular control over permissions by allowing you to configure up to 20 custom repository roles. This enables greater control over who and how your users access code and data in your organization.</p></div>
        <div class="remove-button-container"><details-dialog role="dialog"><p>Another sentence about <span class="text-bold" id="team">Star</span> here.</p><p id="removed"> Once removed, <span class="text-bold">octocat</span> will no longer have direct access to this repository. However, they may still have access to this repository if they are a member of a team that is granted access. </p>
          <button id="remove">Remove octocat from this repository</button></details-dialog></div>
        <div id="panel-organization-access-tab"><div class="d-flex"><span id="actors">0 actors</span></div><div class="d-flex flex-column"><span id="nobody">No people or teams have organization-based access to this repository</span></div>
          <div><span id="inner">Releases</span></div></div>`,
      checks: [['#base', 'Base role'], ['#value', 'Write role'], ['#write', 'Write role'], ['#option', 'Write role'], ['#custom', 'Add custom roles with <span>GitHub Enterprise</span>'],
        ['#can', 'Can read, clone, and push to this repository. Can also manage issues, pull requests, and repository settings, including adding collaborators.'],
        ['#granular', 'Enterprise accounts offer organizations granular control over permissions, and up to three custom repository roles.'],
        ['#add', 'Add teams to {repo}', { repo: 'Star' }], ['#already', '•Already has access to this repository'], ['#empty', 'No matching team found'],
        ['#menu', 'Filter by member type'], ['#outside', 'Outside Collaborators'],
        ['#enterprise', 'Enterprise accounts offer organizations more granular control over permissions by allowing you to configure up to 20 custom repository roles. This enables greater control over who and how your users access code and data in your organization.'], ['#tab', 'Write'], ['#filter', 'Role'], ['#current', 'Role: write'],
        ['#unset', '<strong>No base role set.</strong> Only <a>Owners</a> and those with direct access can access this repository. <a>Set base role</a>.'],
        ['#direct', '<strong>{count} entities</strong> have access to this repository. <a>{count2} members</a>.', { count: 2, count2: 2 }],
        ['#through', '<strong>{count} users and</strong> <strong>{count2} teams</strong> can access this repository through the organization. <a>Manage</a>.', { count: 0, count2: 0 }],
        ['#loaded', '{count} results loaded', { count: 2 }], ['#collaborator', '{user} • Collaborator', { user: 'octocat' }], ['#mixed', 'Mixed roles'],
        ['#removed', 'Once removed, <span>{user}</span> will no longer have direct access to this repository. However, they may still have access to this repository if they are a member of a team that is granted access.', { user: 'octocat' }],
        ['#remove', 'Remove {user} from this repository', { user: 'octocat' }], ['#actors', '{count} actors', { count: 0 }],
        ['#nobody', 'No people or teams have organization-based access to this repository']],
      keeps: [['#role', 'Role'], ['#display', 'Releases'], ['#login', 'star'], ['#inner', 'Releases'], ['#team', 'Star'], ['#person', 'Star']]
    },
    ...['IssuesIndexSearch-module_32Hskq_FilterRow', 'FilterRow__32Hskq'].map((className) => ({
      name: `イシュー一覧の操作（${className}）`, url: `${REPO}/issues`,
      body: `<div class="${className}"><button aria-labelledby="view"></button><span id="view" class="prc-TooltipV2-Tooltip-tLeuB">View options</span></div>
        <div id="state" aria-label="Filter issues by state"></div><div id="controls" aria-label="Issue list controls"></div><ul id="density" aria-label="Issues display density"></ul>
        <span id="other" class="prc-TooltipV2-Tooltip-tLeuB">Releases</span>`,
      checks: [['#view', 'View options']], keeps: [['#other', 'Releases']],
      aria: [['#state', 'Filter issues by state'], ['#controls', 'Issue list controls'], ['#density', 'Issues display density']]
    })),
    {
      name: 'リリースが1つもないとき', url: `${REPO}/releases`,
      body: `<div class="blankslate mx-auto"><h2 id="none">There aren’t any releases here</h2>
        <p id="about">You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a class="Link--inTextBlock" href="https://docs.github.com/x">our docs</a>.</p></div>
        <div class="blankslate"><h3 id="missing">No releases found</h3><p id="query">There are no releases containing "Releases".</p></div>`,
      checks: [['#none', 'There aren’t any releases here'], ['#missing', 'No releases found'],
        ['#about', 'You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a>our docs</a>.']],
      keeps: [['#query', 'There are no releases containing "Releases".']]
    },
    {
      name: 'タグが1つもないとき', url: `${REPO}/tags`,
      body: `<div class="blankslate mx-auto"><h2 id="none">There aren’t any releases here</h2>
        <p id="about">You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a href="https://docs.github.com/x">our docs</a>.</p></div>`,
      checks: [['#none', 'There aren’t any releases here'],
        ['#about', 'You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a>our docs</a>.']]
    },
    {
      name: '0件のPR一覧', url: `${REPO}/pulls`,
      // Reactは「pull requests」を別のテキストノードに分ける
      body: `<aside id="nav" aria-label="Pull requests navigation"><nav><a href="${REPO}/stacks"><span id="stacks">Stacks</span></a></nav></aside>
        <button aria-labelledby="types"><span id="types" class="sr-only">Change the <!-- -->pull requests<!-- --> type filter</span></button>
        <button id="sort" aria-label="Sort by Newest descending"><span><span class="sr-only">Sort by </span><span id="by">Newest</span><span class="sr-only" id="order"> <!-- -->descending</span></span></button>
        <button id="updated" aria-label="Sort by Updated ascending"></button>
        <ul id="density" aria-label="Pull requests display density"><li><button aria-label="Compact display density" id="compact"></button></li></ul>
        <h2 id="none">No pull requests matched your search</h2>
        <p class="Blankslate-Description">Try a different search query.<!-- --> <a id="learn" href="https://docs.github.com/x">Learn more about searching and filtering <!-- -->pull requests<!-- -->.</a></p>`,
      checks: [['#stacks', 'Stacks'], ['#types', 'Change the pull requests type filter'], ['#by', 'Newest'], ['#order', 'descending'],
        ['#none', 'No pull requests matched your search'], ['#learn', 'Learn more about searching and filtering pull requests.']],
      aria: [['#nav', 'Pull requests navigation'], ['#sort', 'Sort by Newest descending'], ['#updated', 'Sort by Updated ascending'],
        ['#density', 'Pull requests display density'], ['#compact', 'Compact display density']]
    },
    ...[
      ['Type <kbd>g</kbd> <kbd>p</kbd> on any issue or pull request to go back to the pull request listing page.'],
      ['Type <kbd>g</kbd> <kbd>i</kbd> on any issue or pull request to go back to the issue listing page.'],
      ['Exclude your own issues with <a>-author:{user}</a>.', { user: 'octocat' }]
    ].map(([text, values = {}]) => ({
      // 語の「Type」だけが「タイプ」と訳されて、文が混ざらないことも確かめる
      name: `一覧の下のヒント（${text}）`, url: `${REPO}/issues`,
      body: `<div id="issues-index-tip"><svg></svg> <strong>ProTip!</strong> ${fill(text, values)}</div>`,
      checks: [['#issues-index-tip', `<strong>ProTip!</strong> ${text}`, values]]
    })),
    {
      name: 'マイルストーンが1つもないとき', url: `${REPO}/milestones`,
      body: `<h2 id="none">You haven’t created any Milestones.</h2><p id="about" class="Blankslate-Description">Use Milestones to create collections of Issues and Pull Requests for a particular release or project.</p>
        <a class="btn" href="${REPO}/milestones/new"><span id="create">Create a milestone</span></a><p id="description">Releases</p>`,
      checks: [['#none', 'You haven’t created any Milestones.'], ['#create', 'Create a milestone'],
        ['#about', 'Use Milestones to create collections of Issues and Pull Requests for a particular release or project.']],
      keeps: [['#description', 'Releases']]
    },
    {
      name: '個人のプライベートリポジトリのSecurityの概要', url: `${REPO}/security`,
      body: `<h1 class="sr-only" id="title">Security: octocat/Releases</h1><ul class="Box Box--responsive"><li class="Box-row d-flex"><div><span class="color-fg-muted"><span id="only">Advanced Security is only available for Organizations</span></span></div>
        <div class="d-flex flex-column"><a id="more" href="https://docs.github.com/x">Find out more</a></div></li></ul>`,
      checks: [['#title', 'Security: {owner}/{repo}', { owner: 'octocat', repo: 'Releases' }], ['#only', 'Advanced Security is only available for Organizations'], ['#more', 'Find out more']]
    },
    {
      name: 'リポジトリトップ', url: REPO,
      body: `<div class="Box__B2eZet"><a id="message" class="Link--secondary" href="/octo-org/demo/commit/0123456">Releases</a><a id="author" href="/octo-org/demo/commits?author=x">Commits</a>
        <div class="d-flex gap-2"><a class="d-none d-lg-flex linkButton__rBg5F1" href="/octo-org/demo/commits/main/"><span><span id="commits" class="fgColor-default">1,094 Commits</span></span></a>
        <div class="d-flex d-lg-none"><a href="/octo-org/demo/commits/main/"><svg></svg></a>${tooltip('tip', '1 Commit')}</div></div></div>
        <div class="SidebarSection-module_TOhNLG_moreLink"><a href="/octo-org/demo/releases"><span id="releases">+ 29 releases</span></a></div>
        ${[['seconds', '36 seconds'], ['second', '1 second'], ['minutes', '5 minutes'], ['minute', '1 minute'], ['hours', '2 hours'], ['hour', '1 hour']].map(([id, time]) => `<div class="prc-Flash-Flash-x RecentlyTouchedBranches-module_x_Flash"><div class="RecentlyTouchedBranches-module_x_Box" id="push-${id}"><svg></svg><a class="text-bold branch" href="/octo-org/demo/tree/Release">Release</a> had recent pushes ${time} ago</div><a data-component="LinkButton" href="/octo-org/demo/compare/Release?expand=1"><span>Compare &amp; pull request</span></a></div>`).join('')}
        <div class="prc-Flash-Flash-x"><div id="push-other">had recent pushes 1 hour ago</div></div>
        <button id="star" aria-label="Star octo-org/demo"></button><button id="unstar" aria-label="Unstar octo-org/demo"></button>
        <button id="pin" aria-label="Pin octo-org/demo"></button><button id="unpin" aria-label="Unpin octo-org/demo"></button>
        <button id="sponsor" aria-label="Sponsor octo-org/demo"></button><a id="fork" aria-label="Fork your own copy of octo-org/demo" href="/octo-org/demo/fork"></a>
        <button id="all" aria-label="Unwatch: All Activity in octo-org/demo. 2 ${WATCHING}"></button>
        <button id="one" aria-label="Unwatch: All Activity in octo-org/demo. 1 user is watching this repository. Click to change subscription settings."></button>
        <button id="some" aria-label="Watch: Participating in octo-org/demo. 0 ${WATCHING}"></button><button id="ignore" aria-label="Stop ignoring in octo-org/demo. 3 ${WATCHING}"></button>`,
      checks: [['#commits', '{count} Commits', { count: '1,094' }], ['#tip', '1 Commit'], ['#releases', '+ {count} releases', { count: 29 }]],
      aria: [['#star', 'Star {owner}/{repo}', NWO], ['#unstar', 'Unstar {owner}/{repo}', NWO], ['#pin', 'Pin {owner}/{repo}', NWO], ['#unpin', 'Unpin {owner}/{repo}', NWO],
        ['#sponsor', 'Sponsor {owner}/{repo}', NWO], ['#fork', 'Fork your own copy of {owner}/{repo}', NWO],
        ['#all', `Unwatch: All Activity in {owner}/{repo}. {count} ${WATCHING}`, { ...NWO, count: 2 }],
        ['#one', 'Unwatch: All Activity in {owner}/{repo}. 1 user is watching this repository. Click to change subscription settings.', NWO],
        ['#some', `Watch: Participating in {owner}/{repo}. {count} ${WATCHING}`, { ...NWO, count: 0 }],
        ['#ignore', `Stop ignoring in {owner}/{repo}. {count} ${WATCHING}`, { ...NWO, count: 3 }]],
      keeps: [['#message', 'Releases'], ['#author', 'Commits'], ['#push-other', 'had recent pushes 1 hour ago']],
      extra: (dict) => {
        for (const [id, key, count] of [['seconds', '{count} seconds', 36], ['second', '1 second'], ['minutes', '{count} minutes', 5], ['minute', '1 minute'], ['hours', '{count} hours', 2], ['hour', '1 hour']]) {
          assert.equal(flat(page.text(`#push-${id}`)), flat(`Release${fill(dict[`had recent pushes ${key} ago`], { count })}`), id);
        }
      }
    },
    {
      name: 'プルリクエスト一覧の、最近pushしたブランチの案内', url: `${REPO}/pulls`,
      body: `<div class="prc-Flash-Flash-x Flash__x"><div class="Box__x" id="push"><svg></svg><a class="text-bold" id="branch" href="/octo-org/demo/tree/Release">Release</a> had recent pushes 2 minutes ago</div><a data-component="LinkButton" href="/octo-org/demo/compare/Release?expand=1"><span id="compare">Compare &amp; pull request</span></a></div>`,
      // 同じ見た目の、ほかの通知。クラス名が「Box」で終わっていても、ブランチへのリンクがあっても、ユーザーが付けた名前は訳さない
      prepare: (document) => ['', 'Box__x', 'MessageBox__x', 'Other-module__Box__x'].forEach((name) => {
        document.body.insertAdjacentHTML('beforeend', `<div class="prc-Flash-Flash-x"><div class="${name} notice">Release</div></div>
          <div class="prc-Flash-Flash-x"><div class="${name}"><a href="/octo-org/demo/tree/main">main</a><span class="notice">Release</span></div></div>
          <div class="prc-Flash-Flash-x"><div class="${name} notice2"><a href="/octo-org/demo/tree/main">main</a> Release</div></div>`);
      }),
      checks: [['#compare', 'Compare & pull request']],
      keeps: [['#branch', 'Release']],
      extra: (dict) => {
        const texts = (selector) => [...page.document.querySelectorAll(selector)].map((el) => el.textContent.trim());
        assert.deepEqual(texts('.notice'), Array(8).fill('Release'));
        assert.deepEqual(texts('.notice2'), Array(4).fill('main Release'));
        assert.equal(flat(page.text('#push')), flat(`Release${fill(dict['had recent pushes {count} minutes ago'], { count: 2 })}`));
      }
    },
    {
      name: 'イシュー一覧', url: `${REPO}/issues`,
      body: `<div id="_R_1_-list-view-select-all-container"><p class="count__x sr-only"><span id="of" class="sr-only">0 of 41 selected</span><span id="issues" class="sr-only">0 issues of 41 selected</span></p></div>
        <h2><span id="results">41 results</span></h2><h2><span id="one">1 result</span></h2><a id="page" aria-label="Page 2" href="?page=2">2</a><a id="more" aria-label="Page 7..." href="?page=7">…</a>
        <button id="assignee" class="IssueListItem-module_-giDzW_assigneeFilterButton" data-hovercard-type="user" aria-label="Filter by assignee octocat"><span id="inner">Releases</span></button>
        <button id="user" data-hovercard-type="user" aria-label="Releases">Releases</button><p id="text">41 results</p>`,
      checks: [['#of', '{count} of {count2} selected', { count: 0, count2: 41 }], ['#issues', '{count} issues of {count2} selected', { count: 0, count2: 41 }],
        ['#results', '{count} results', { count: 41 }], ['#one', '1 result']],
      aria: [['#page', 'Page {count}', { count: 2 }], ['#more', 'Page {count}...', { count: 7 }], ['#assignee', 'Filter by assignee {user}', { user: 'octocat' }]],
      extra: () => assert.equal(page.document.querySelector('#user').getAttribute('aria-label'), 'Releases'),
      keeps: [['#text', '41 results'], ['#inner', 'Releases'], ['#user', 'Releases']]
    },
    {
      name: 'PR一覧', url: `${REPO}/pulls`,
      body: `<div id="_R_1_-list-view-select-all-container"><p class="sr-only"><span id="pulls">3 pull requests of 120 selected</span></p></div><span data-testid="timestamp-container"><a id="author" class="filterLink__O Link__H" data-testid="author-filter-link" aria-label="Filter by author Release" href="?q=x">Release</a></span>
        <button id="assignee" class="assigneeFilterButton__jTgqFx" aria-label="Filter by assignee Release">Release</button><button id="signedOut" data-testid="author-filter-link"><span class="sr-only" id="by">Filter by author </span>Release</button>
        <span id="owner" aria-label="This user is the owner of the demo repository."></span><span id="committed" aria-label="This user has previously committed to the demo repository."></span>
        <span id="member" aria-label="This user is a member of the octo-org organization."></span><span id="you" aria-label="You are the owner of the demo repository."></span>`,
      checks: [['#pulls', '{count} pull requests of {count2} selected', { count: 3, count2: 120 }], ['#by', 'Filter by author']],
      keeps: [['#author', 'Release'], ['#assignee', 'Release']],
      extra: () => assert.equal(page.document.querySelector('#signedOut').lastChild.nodeValue, 'Release'),
      aria: [['#author', 'Filter by author {user}', { user: 'Release' }], ['#assignee', 'Filter by assignee {user}', { user: 'Release' }], ['#owner', 'This user is the owner of the {repo} repository.', NWO],
        ['#committed', 'This user has previously committed to the {repo} repository.', NWO], ['#member', 'This user is a member of the {owner} organization.', NWO],
        ['#you', 'You are the owner of the {repo} repository.', NWO]]
    },
    {
      name: 'マイルストーン一覧', url: `${REPO}/milestones`,
      body: `<li><h3><a id="name" href="/octo-org/demo/milestone/2">complete</a></h3><div class="overDue__x"><span id="overdue">Overdue by 3 day(s)</span></div><div class="milestoneData__x"><span id="due">Due by<!-- --> <!-- -->December 24, 2026</span></div><div class="milestoneIssueCount__x"><span>•</span><span id="issues">2/6 issues closed</span></div>
        <div class="listMetadata__x"><span id="complete"><span class="progressPercentage__x">33<!-- -->%</span> complete</span><a id="open" class="link__x" href="/octo-org/demo/milestone/2"><span class="progressPercentage__x">4</span> open</a>
        <a id="closed" class="link__x" href="/octo-org/demo/milestone/2?closed=1"><span class="progressPercentage__x">2</span> closed</a></div></li>`,
      checks: [['#due', 'Due by {date}', { date: 'December 24, 2026' }], ['#overdue', 'Overdue by {count} day(s)', { count: 3 }], ['#issues', '{count}/{count2} issues closed', { count: 2, count2: 6 }],
        ['#open', '<span>{count}</span> open', { count: 4 }], ['#closed', '<span>{count}</span> closed', { count: 2 }]],
      extra: (dict) => assert.equal(page.text('#complete'), `33% ${dict.complete}`),
      keeps: [['#name', 'complete']]
    },
    {
      name: 'マイルストーンの一覧に、条件に合うものがないとき', url: `${REPO}/milestones`,
      body: `<h2 class="sr-only" id="list">List view</h2><h2 class="Blankslate-Heading" id="none">We couldn’t find anything!</h2><p class="Blankslate-Description" id="again">There aren't any milestones that match. Give it another shot above.</p>`,
      checks: [['#list', 'List view'], ['#none', 'We couldn’t find anything!'], ['#again', "There aren't any milestones that match. Give it another shot above."]]
    },
    {
      name: '保存済みのビューの一覧', url: `${REPO}/issues/views`,
      body: '<main><a href="/x"><span class="RepositoryViews-module_x_viewDescription" id="new">Release</span></a><a href="/x"><span class="viewDescription__x" id="old">Release</span></a><a href="/x" id="link">Release</a><button id="create">New view</button><div class="RepositoryViews-module_x_sectionTitleGroup"><span class="prc-TooltipV2-Tooltip-x" id="expand">Expand Private</span></div></main>',
      checks: [['#link', 'Release'], ['#create', 'New view'], ['#expand', 'Expand Private']], keeps: [['#new', 'Release'], ['#old', 'Release']]
    },
    {
      name: '自分のプロフィール', url: `${GH}/octocat`,
      body: `<div class="js-profile-editable-replace"><span class="position-relative"><a href="/x"></a><tool-tip id="avatar">Change your avatar</tool-tip></span><button id="edit" name="button">Edit profile</button><a class="btn" id="sponsorships-profile-button" href="/sponsors/octocat/dashboard">Sponsors dashboard</a>
          <div><h2 class="h4" id="highlights">Highlights</h2><ul><li class="mt-2"><a class="Link--primary" id="program" href="https://docs.github.com/x">Developer Program Member</a></li></ul></div><div><a class="Link--primary" id="other" href="/orgs/x">Release</a></div></div>
        <form class="js-profile-editable-form"><label id="bio-label">Bio</label><label id="badge"> Display <span class="Label Label--purple"> Pro </span> badge. </label><p class="note" id="note">You can <strong>@mention</strong> other users and organizations to link to them.</p>
          <select class="js-profile-editable-pronouns-select"><option value="" id="none">Don't specify</option><option value="they/them" id="they">they/them</option><option value="Custom" id="custom-pronouns">Custom</option></select><textarea placeholder="Add a bio">Release</textarea></form>
        <button id="customize">Customize your pins</button><dialog open><h1 class="Overlay-title" id="items">Edit pinned items</h1><profile-pins><p class="color-fg-muted" id="select">Select up to six public repositories or gists you'd like to show to anyone.</p><span class="text-bold" id="show">Show:</span>
          <label class="text-normal" id="gists">Gists</label><div class="flex-self-center text-small" id="remaining">0 remaining</div><form><ul><li><label class="pinned-item-name"><strong id="pin">Release</strong></label></li></ul><div class="color-fg-muted" id="nothing">No repositories or gists found.</div></form></profile-pins></dialog>
        <button id="settings">Contribution settings</button><ul role="menu"><li><button role="menuitemcheckbox"><span id="private">Private contributions</span><span class="ActionListItem-description" id="off">Turning off private contributions will show only public activity on your profile.</span></button></li></ul>`,
      checks: [['#avatar', 'Change your avatar'], ['#edit', 'Edit profile'], ['#sponsorships-profile-button', 'Sponsors dashboard'], ['#highlights', 'Highlights'], ['#program', 'Developer Program Member'], ['#bio-label', 'Bio'],
        ['#badge', 'Display <span>Pro</span> badge.'], ['#note', 'You can <strong>@mention</strong> other users and organizations to link to them.'], ['#none', "Don't specify"], ['#custom-pronouns', 'Custom'], ['#customize', 'Customize your pins'], ['#items', 'Edit pinned items'],
        ['#select', "Select up to six public repositories or gists you'd like to show to anyone."], ['#show', 'Show:'], ['#gists', 'Gists'], ['#remaining', '{count} remaining', { count: 0 }], ['#nothing', 'No repositories or gists found.'],
        ['#settings', 'Contribution settings'], ['#private', 'Private contributions'], ['#off', 'Turning off private contributions will show only public activity on your profile.']],
      keeps: [['#other', 'Release'], ['#they', 'they/them'], ['#pin', 'Release'], ['textarea', 'Release']]
    },
    {
      name: 'マイルストーンの作成', url: `${REPO}/milestones/new`,
      body: `<p class="milestonePageDescription__x" id="about">Create a new milestone to help organize your issues and pull requests. <!-- --> <!-- -->Learn more about <!-- --> <a href="https://docs.github.com/x">milestones and issues</a>.</p>
        <div role="dialog"><div><span class="sr-only" id="grid">Select a date from the grid.</span><button aria-label="Go to previous month" id="previous"></button><button aria-label="Go to next month" id="next"></button>
          <div role="dialog"><span class="title__x" id="month">December 2026</span><div role="grid"><div role="row"><div role="columnheader" aria-label="Sunday" id="sunday">Su</div><div role="columnheader" aria-label="Monday">Mo</div><div role="columnheader" aria-label="Tuesday">Tu</div><div role="columnheader" aria-label="Wednesday">We</div><div role="columnheader" aria-label="Thursday">Th</div><div role="columnheader" aria-label="Friday">Fr</div><div role="columnheader" aria-label="Saturday" id="saturday">Sa</div></div></div></div><button id="clear" aria-label="Clear selected date"></button><button id="today" aria-label="Go to today's date"><span>Today</span></button></div></div>
        <h2 id="title">December 2026</h2><button id="other">Su</button>
        <div role="dialog"><h1 class="title__x" id="heading">December 2026</h1><div role="grid"><div role="row">${'<div role="columnheader"><button class="column">Su</button></div>'.repeat(3)}</div></div></div>
        <div role="dialog"><span class="title__x" id="heading2">December 2026</span></div>
        <div role="dialog"><span class="title__x" id="heading3">December 2026</span><div role="grid"><div role="row">${['Release', 'Mo', 'Fork', 'Star', 'Su', 'Tu', 'We'].map((name) => `<div role="columnheader" class="field">${name}</div>`).join('')}</div></div></div>
        <div role="grid"><div role="row">${'<div role="columnheader"><button class="column">Su</button></div>'.repeat(7)}</div></div>`,
      checks: [['#about', 'Create a new milestone to help organize your issues and pull requests. Learn more about <a>milestones and issues</a>.'], ['#grid', 'Select a date from the grid.'],
        ['#month', 'December {count}', { count: 2026 }], ['#sunday', 'Su'], ['#saturday', 'Sa'], ['#today', 'Today']],
      aria: [['#previous', 'Go to previous month'], ['#next', 'Go to next month'], ['#clear', 'Clear selected date'], ['#today', "Go to today's date"]], keeps: [['#title', 'December 2026'], ['#other', 'Su'], ['#heading', 'December 2026'], ['#heading2', 'December 2026'], ['#heading3', 'December 2026']],
      extra: () => {
        assert.deepEqual([...page.document.querySelectorAll('.field')].map((el) => el.textContent).filter((name) => /^[A-Z][a-z]$/.test(name)), ['Mo', 'Su', 'Tu', 'We']);
        assert.deepEqual([...new Set([...page.document.querySelectorAll('.column')].map((el) => el.textContent))], ['Su']);
      }
    },
    {
      name: 'マイルストーンの詳細', url: `${REPO}/milestone/2`,
      body: `<h1 id="name">Closed</h1><button id="reopen"><span>Reopen Milestone</span></button>
        <div class="status__x" data-testid="milestone-status"><span class="prc-StateLabel-StateLabel-x milestoneStatus__x" id="state">Closed </span><div class="milestoneDataContainer__x"><div class="milestoneData__x"><span id="due">Due by<!-- --> <!-- -->December 24, 2026</span></div>
          <span class="middot__x">•</span><span id="closed">Closed <relative-time>now</relative-time></span><span id="updated">Last updated <relative-time>now</relative-time></span></div></div>
        <div class="progressSection__x"><span id="progress"><span class="progressPercentage__x">100<!-- -->%</span> complete</span></div><div id="description">Closed</div>
        <ul class="stateFilters__x"><li><a class="container__x" href="/octo-org/demo/milestone/2"><div class="title__x" id="openTab">Open</div></a></li><li><a class="container__x" href="/octo-org/demo/milestone/2?closed=1"><div class="title__x" id="closedTab">Closed</div></a></li></ul>
        <a href="/octo-org/demo/milestone/3"><span id="other">Closed</span></a>
        <p class="Blankslate-Description" id="empty">Try a different search query. <a id="learn" href="https://docs.github.com/x">Learn more about searching and filtering issues and pull requests.</a></p>`,
      checks: [['#reopen', 'Reopen Milestone'], ['#state', 'Closed'], ['#due', 'Due by {date}', { date: 'December 24, 2026' }], ['#openTab', 'Open'], ['#closedTab', 'Closed'],
        ['#learn', 'Learn more about searching and filtering issues and pull requests.']],
      keeps: [['#name', 'Closed'], ['#description', 'Closed'], ['#other', 'Closed']],
      extra: (dict) => {
        assert.equal(page.text('#progress'), `100% ${dict.complete}`);
        assert.equal(flat(page.text('#closed')), flat(`${dict.Closed}now`));
        assert.equal(flat(page.text('#updated')), flat(`${dict['Last updated']}now`));
        assert.ok(flat(page.text('#empty')).startsWith(flat(dict['Try a different search query.'])));
      }
    },
    {
      name: 'イシュー詳細の右の欄', url: `${REPO}/issues/1`,
      body: `<div class="ActivityHeader-module__x__footer IssueBodyHeader-module_x_footerSection"><span id="opened">opened </span><a href="#x"><relative-time>now</relative-time></a></div>
        <div class="IssueBodyHeader-module_x_actionsSection"><span class="prc-TooltipV2-Tooltip-x" id="actions">Issue body actions</span></div><h2 id="mentioned">Mentioned in</h2>
        <div data-testid="issue-comments-header"><div><span class="prc-TooltipV2-Tooltip-x" id="sort">Sort comments: Oldest</span></div></div><span id="outside">None yet</span>
        <div data-testid="sticky-sidebar"><div class="Section-module_x_headerContentWrapper"><span class="Section-module_x_emptyText" id="type">No type</span></div><span class="Section-module_x_emptyText" id="projects">No projects</span><span class="Section-module_x_emptyText" id="relations">None yet</span>
          <button><span class="IssueFieldItem-module_x_issueFieldLabel" id="field">Release</span><span class="IssueFieldItem-module_x_issueFieldValueText" id="value">Choose an option</span></button>
          <button><span class="issueFieldLabel__x" id="field2">Today</span><span class="issueFieldValueText__x" id="value2">Choose an option</span></button><button><span class="issueFieldValueText__x" id="chosen3">Release</span></button>
          <div class="IssueTypeToken-module_x_issueTypeTokenContainer"><a href="/octo-org/demo/issues?q=x"><span class="IssueTypeToken-module_x_tokenText" id="typename">Release</span></a></div>
          <button><span class="FieldWrapper-module_x_fieldValueText"><span class="prc-Token-TokenTextContainer-x" id="status">Release</span></span></button>
          <button><span class="FieldWrapper-module_x_fieldValueText"><span class="prc-Token-TokenTextContainer-x" id="option1">Choose an option</span></span></button>
          <button><span class="IssueFieldItem-module_x_issueFieldValueText IssueFieldItem-module_x_hasValue" id="option2">Choose an option</span></button><button><span class="FieldWrapper-module_x_fieldValueText" id="value3">Choose an option</span></button>
          <button><span class="IssueFieldItem-module_x_issueFieldValueText" id="chosen">Open</span><span class="IssueFieldItem-module_x_issueFieldValueText"><span id="chosen2">Release</span></span></button>
          <a data-testid="issue-milestone-container" href="/octo-org/demo/milestone/2"><span id="milestone">Closed</span><div class="MilestoneDescription-module_x_subtle" id="ms1">Closed<!-- --> <relative-time>now</relative-time>, 100% complete</div></a>
          <a class="LinkedPullRequests-module_x_ReleaseLink" href="/octo-org/demo/releases/tag/Latest"><span id="release">Latest</span><span class="prc-Label-Label-x" id="latest">Latest</span></a><p class="my-2 f6 fgColor-muted" id="subscribed">You're receiving notifications because you're subscribed to this thread.</p>
          <button class="ActivityComment-module__x_Toggle"><span class="ActivityComment-module__x_Summary" id="commented"><strong>octocat</strong> commented</span></button>
          <div class="MilestoneDescription-module_x_danger" id="ms2">Past due by<!-- --> <relative-time>now</relative-time>, 97% complete</div><div class="MilestoneDescription-module_x_subtle" id="ms3">Due by<!-- --> <!-- -->January 4, 2027</div>
          <div class="MilestoneDescription-module_x_subtle" id="ms4">Due by<!-- --> <!-- -->January 4, 2027<!-- -->, 20% complete</div>
          <span class="DevelopmentSection-module_x_developmentHelpText"><span id="dev">No branches or pull requests</span></span><span class="DevelopmentSection-module_x_developmentHelpText" id="branch"><button><span><span>Create a branch</span></span></button> <!-- -->for this issue or link a pull request.<span></span></span>
          <button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph1">Choose options</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph2">Choose a date</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph3">Choose an iteration</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph4">Enter text…</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph5">Enter number…</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText IssueFieldItem-module_x_hasValue" id="typed">Enter text…</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText IssueFieldItem-module_x_hasValue" id="typed2">Choose a date</span></button>
          <span class="IssueFieldItem-module_x_issueFieldValueText" id="ph6">None yet</span><button><span class="FieldWrapper-module_x_fieldPlaceholderText"><div class="SingleSelectField-module_x_statusPlaceholder" id="ph7">No status<svg></svg></div></span></button><span class="fieldPlaceholderText__x" id="ph8">No status</span>
          <div class="ProjectItemSectionView-module_x_statusFieldContainer"><button></button><span class="prc-TooltipV2-Tooltip-x" id="morefields">Show more project fields</span><button></button><span class="prc-TooltipV2-Tooltip-x" id="hidefields">Hide project fields</span></div>
          <div class="HeaderParentTitle-module_x_parentTitleContainer"><span class="HeaderParentTitle-module_x_parentLabel" id="parent">Parent:</span><a class="HeaderParentTitle-module_x_parentTitleLink" href="/octo-org/demo/issues/2"><span class="markdown-title" id="parentname">Release</span></a></div><p class="my-2 f6 fgColor-muted" id="notify">You're not receiving notifications from this thread.</p></div>`,
      checks: [['#latest', 'Latest'], ['#subscribed', "You're receiving notifications because you're subscribed to this thread."], ['#commented', '<strong>{user}</strong> commented', { user: 'octocat' }], ['#opened', 'opened'], ['#actions', 'Issue body actions'], ['#mentioned', 'Mentioned in'], ['#sort', 'Sort comments: Oldest'], ['#type', 'No type'], ['#projects', 'No projects'], ['#relations', 'None yet'], ['#value', 'Choose an option'],
        ['#ms3', 'Due by {date}', { date: 'January 4, 2027' }], ['#ms4', 'Due by {date}, {count}% complete', { date: 'January 4, 2027', count: 20 }], ['#dev', 'No branches or pull requests'], ['#branch', '<button>Create a branch</button> for this issue or link a pull request.'], ['#parent', 'Parent:'], ['#ph1', 'Choose options'], ['#ph2', 'Choose a date'], ['#ph3', 'Choose an iteration'], ['#ph4', 'Enter text…'], ['#ph5', 'Enter number…'], ['#ph6', 'None yet'], ['#ph7', 'No status'], ['#ph8', 'No status'], ['#morefields', 'Show more project fields'], ['#hidefields', 'Hide project fields'], ['#value2', 'Choose an option'], ['#value3', 'Choose an option'], ['#notify', "You're not receiving notifications from this thread."]],
      keeps: [['#outside', 'None yet'], ['#field', 'Release'], ['#field2', 'Today'], ['#chosen3', 'Release'], ['#typename', 'Release'], ['#parentname', 'Release'], ['#option1', 'Choose an option'], ['#option2', 'Choose an option'], ['#typed', 'Enter text…'], ['#typed2', 'Choose a date'], ['#status', 'Release'], ['#chosen', 'Open'], ['#chosen2', 'Release'], ['#milestone', 'Closed'], ['#release', 'Latest']],
      extra: (dict) => {
        const percent = (count) => dict[', {count}% complete'].replace('{count}', count);
        assert.equal(flat(page.text('#ms1')), flat(`${dict.Closed}now${percent(100)}`));
        assert.equal(flat(page.text('#ms2')), flat(`${dict['Past due by']}now${percent(97)}`));
      }
    },
    {
      name: 'イシューの履歴', url: `${REPO}/issues/1`,
      body: [
        ['label', 'added <div class="labelContainer__x"><a href="#l"><span>added</span></a></div> <!-- -->'],
        ['both', '<span>added <div class="labelContainer__x"><a href="#l"><span>bug</span></a></div> <span>and </span>removed <div class="labelContainer__x"><a href="#l"><span>to</span></a></div> </span>'],
        ['more', '<span>added </span><button class="summaryButton__x">and 9 more</button> '],
        ['more2', '<span>added </span><button class="summaryButton__x">and 12 more (10 added, 2 removed)</button> '],
        ['title', 'changed the title<!-- --> <span class="defaultColor__x"><del><span>[-]</span>closed this<span>[/-]</span></del></span> <span class="defaultColor__x"><ins>to</ins></span> '],
        ['mention', 'mentioned this<!-- --> '],
        ['mentions', '<span>mentioned this in 1 pull request, 2 issues and 3 commits</span> <span class="mentionCount__x"><span>·</span><button><span>4 pull requests and 1 issue</span></button></span>'],
        ['closed', 'closed this <!-- -->as <a class="stateReasonLink__x" data-testid="state-reason-link" href="/octo-org/demo/issues?q=x">completed</a>in <a class="closerLink__x" href="/octo-org/demo/pull/3">#3</a>'],
        ['duplicate', 'closed this <!-- -->as  a <a class="stateReasonLink__x" href="/octo-org/demo/issues?q=x">duplicate</a>of <a href="/octo-org/demo/issues/3">#3</a> '],
        ['self', '<div class="assigneeEventContainer__x"><span>self-assigned this</span></div>'],
        ['assigned', 'assigned <div class="assigneeEventContainer__x"><a class="assigneeLink__x" href="/to">to</a><div class="O__x">and</div><a class="assigneeLink__x" href="/and">and</a></div>'],
        ['milestone', 'added this to the<!-- --> <a class="milestoneLink__x" href="/octo-org/demo/milestone/2">milestone</a> <!-- -->milestone '],
        ['type', 'added the<div class="issueTypeTokenWrapper__x"><a href="#t"><span>Bug</span></a></div>issue type '],
        ['field', 'set<div class="issueFieldTokenWrapper__x">Priority</div>to<div class="issueFieldTokenWrapper__x"><a href="#f"><span>Medium</span></a></div>'],
        ['status', 'moved this from Backlog to <!-- -->In progress in <span class="projectWrapper__x"> <a class="projectLink__x" href="/orgs/octo-org/projects/1">Release</a></span>'],
        ['status2', 'moved this to <!-- -->Backlog in <span class="projectWrapper__x"> <a class="projectLink__x" href="/orgs/octo-org/projects/1">Release</a></span>'],
        ['status3', 'moved this from In　progress to <!-- -->A  B in <span class="projectWrapper__x"> <a href="/orgs/octo-org/projects/1">Release</a></span>'],
        ['status4', 'moved this from Backlog to <!-- -->by moving to Done in <span class="projectWrapper__x"> <a href="/orgs/octo-org/projects/1">Release</a></span>'],
        ['closing', 'closed this <!-- -->as <a class="stateReasonLink__x" href="/octo-org/demo/issues?q=x">completed</a>by moving to Check　 in <!-- -->in <span class="projectWrapper__x"> <a href="/orgs/octo-org/projects/1">Release</a></span>'],
        ['locked', 'locked <!-- -->as spam <!-- -->and limited conversation to collaborators '],
        ['marked', 'marked <a href="/octo-org/demo/issues/3">#3</a> <!-- -->as a duplicate of this issue<!-- --> '],
        ['blocked', '<span>marked this as blocked</span> '],
        ['blocks', '<span>marked this as blocking 3 issues</span> '],
        ['commits', 'added 2 commits that reference this issue '],
        ['ban', '<span>temporarily  blocked </span><a href="/removed">removed</a>']
      ].map(([id, html]) => `<li><div class="EventRow-module_x_timelineBodyContent" id="${id}"><div class="eventActorContainer__x"><a href="/added"><span>added</span></a></div>${html}<a class="timelineAgoLink__x" href="#e"><relative-time>now</relative-time></a></div></li>`).join('') +
        '<div><span id="outside">added</span><button id="issues">3 issues</button><button id="to">to</button></div>',
      checks: [],
      keeps: [['#outside', 'added'], ['#issues', '3 issues'], ['#to', 'to']],
      extra: (dict, code) => {
        const row = (id, ...parts) => assert.equal(flat(page.text(`#${id}`)), flat(`added${parts.join('')}now`), `#${id}`);
        const [comma, and] = ['ja', 'zh-CN', 'zh-TW'].includes(code) ? ['、', dict.and] : [',', dict.and];
        const n = (key, ...counts) => counts.reduce((text, count, i) => text.replace(`{count${i ? i + 1 : ''}}`, count), dict[key]);
        row('label', dict.added, 'added');
        row('both', dict.added, 'bug', dict.and, dict.removed, 'to');
        row('more', dict.added, n('and {count} more', 9));
        row('more2', dict.added, n('and {count} more ({count2} added, {count3} removed)', 12, 10, 2));
        row('title', dict['changed the title'], '[-]closed this[/-]', 'to');
        row('mention', dict['mentioned this']);
        row('mentions', dict['mentioned this in'], dict['1 pull request'], comma, n('{count} issues', 2), and, n('{count} commits', 3), '·', n('{count} pull requests', 4), and, dict['1 issue']);
        row('closed', dict['closed this'], dict.as, dict.completed, dict['Closed by:'], '#3');
        row('duplicate', dict['closed this'], dict['as a'], dict.duplicate, dict.of, '#3');
        row('self', dict['self-assigned this']);
        row('assigned', dict['Assigned:'], 'to', dict.and, 'and');
        row('milestone', dict['added this to the'], 'milestone', dict.milestone);
        row('type', dict['added the'], 'Bug', dict['issue type']);
        row('field', dict.set, 'Priority', dict.to, 'Medium');
        row('status', dict['moved this from'], 'Backlog', dict.to, 'In progress', dict['Project:'], 'Release');
        row('status2', dict['moved this to'], 'Backlog', dict['Project:'], 'Release');
        row('status3', dict['moved this from'], 'In progress', dict.to, 'A B', dict['Project:'], 'Release');
        row('status4', dict['moved this from'], 'Backlog', dict.to, 'by moving to Done', dict['Project:'], 'Release');
        row('closing', dict['closed this'], dict.as, dict.completed, dict['by moving to'], 'Check in', dict['Project:'], 'Release');
        // 名前の中の空白は、全角・連続する半角のどちらも変えない
        for (const [id, name] of [['status3', 'In　progress'], ['status3', 'A  B'], ['closing', 'Check　 in']]) assert.ok(page.text(`#${id}`).includes(name), `#${id} ${name}`);
        row('locked', dict.locked, dict['as spam'], dict['and limited conversation to collaborators']);
        row('marked', dict.marked, '#3', dict['as a duplicate of this issue']);
        row('blocked', dict['marked this as blocked']);
        row('blocks', n('marked this as blocking {count} issues', 3));
        row('commits', n('added {count} commits that reference this issue', 2));
        row('ban', dict['temporarily blocked'], 'removed');
      }
    },
    {
      name: 'コミットの詳細', url: `${REPO}/commit/0123abc`,
      body: `<h1 class="prc-PageHeader-Title-x" id="title">Commit <span>0123abc</span></h1><div class="commit-header-actions__x"><div><a class="browseFilesButton__x" id="browse" href="/octo-org/demo/tree/0123abc"><span>Browse files</span></a></div></div>
        <div class="CommitAttributionContainer__x"><a href="/authored">authored</a><span id="authored">authored</span><span id="and">and</span><span id="committed">committed</span></div><header><h2 id="top">Comments</h2><div class="commitMessageContainer__x"><span><div id="message">Star</div></span><span class="extended-commit-description-container" id="description">My repositories</span></div></header>
        <div class="commitFilesChangedContainer__x"><div><p id="files">61<!-- --> file<!-- -->s<!-- --> changed</p><p id="file">1<!-- --> file<!-- --> changed</p></div></div>
        <h2 class="prc-Banner-BannerTitle-x" id="hidden">Some content is hidden</h2><div class="react-comments-container"><div class="h4" id="comments">Comments</div><p class="f6" id="notify">You're not receiving notifications from this thread.</p></div>`,
      checks: [['#browse', 'Browse files'], ['#authored', 'authored'], ['#and', 'and'], ['#committed', 'committed'], ['#files', '{count} files changed', { count: 61 }], ['#file', '1 file changed'],
        ['#hidden', 'Some content is hidden'], ['#top', 'Comments'], ['#comments', 'Comments'], ['#notify', "You're not receiving notifications from this thread."]],
      keeps: [['#message', 'Star'], ['#description', 'My repositories'], ['a[href="/authored"]', 'authored']],
      extra: (dict) => assert.equal(flat(page.text('#title')), flat(`${dict.Commit}0123abc`))
    },
    {
      name: 'コミットの一覧', url: `${REPO}/commits/main`,
      body: '<h3 data-testid="commit-group-title" id="day">Commits on Dec 24, 2026</h3><h4><a id="commit" href="/octo-org/demo/commit/0123abc">Commit</a></h4><div class="CommitAttributionContainer__x"><span id="authored">authored</span></div><button id="outside">Commit</button><nav><a id="tab" href="/x">Downloads</a></nav>',
      checks: [['#day', 'Commits on {date}', { date: 'Dec 24, 2026' }], ['#authored', 'authored']], keeps: [['#commit', 'Commit'], ['#outside', 'Commit'], ['#tab', 'Downloads']]
    },
    {
      name: 'ブランチ・ファイル表示・タグ・リリース', url: `${REPO}/tags`,
      body: `<ul class="list-style-none f6"><li><div class="color-fg-muted"><span id="immutable"> Immutable <span class="sr-only">. This tag is bound to an immutable release and cannot be reused.</span></span></div></li>
        <li><a class="Link--muted" id="notes" href="/octo-org/demo/releases/tag/v1"><svg></svg> Notes </a></li><li><a class="Link--muted" id="downloads" href="/octo-org/demo/releases/tag/v1"> Downloads </a></li></ul><h2><a id="tag" href="/octo-org/demo/releases/tag/Notes">Notes</a></h2>
        <dialog id="delete_release_1_Star"><div class="Overlay-body"><div class="flash flash-error">This will delete the information for the tag <strong id="name">Star</strong> and cannot be undone.</div></div></dialog>`,
      checks: [['#notes', 'Notes'], ['#downloads', 'Downloads']], keeps: [['#tag', 'Notes'], ['#name', 'Star']],
      extra: (dict) => assert.equal(flat(page.text('#immutable')), flat(dict.Immutable + dict['. This tag is bound to an immutable release and cannot be reused.']))
    },
    {
      name: 'リリースの一覧の要約', url: `${REPO}/releases`,
      body: `<div class="d-flex flex-wrap color-fg-muted"><div><span id="immutable"> Immutable <span class="sr-only">release. Only release title and notes can be modified.</span></span></div></div>
        <div class="Box-footer"><div><div class="mt-2 color-fg-muted" id="people"> octocat, dependabot, and 2 other contributors </div></div></div>
        <div class="Box-footer"><div><div class="mt-2 color-fg-muted" id="three"> octocat, dependabot, and hubot </div></div></div><div class="Box-footer"><div><div class="mt-2 color-fg-muted" id="two"> octocat and hubot </div></div></div><h2 id="outside">Terms and conditions</h2>
        <div class="d-flex flex-wrap color-fg-muted"><div id="draft"><a href="/Star" id="author">Star</a> drafted this <relative-time>now</relative-time></div></div><dialog id="delete-release-1-dialog"><div class="flash flash-error"><strong id="name">Star</strong></div></dialog>`,
      checks: [['#people', '{user}, {user2}, and {count} other contributors', { user: 'octocat', user2: 'dependabot', count: 2 }],
        ['#three', '{user}, {user2}, and {user3}', { user: 'octocat', user2: 'dependabot', user3: 'hubot' }], ['#two', '{user} and {user2}', { user: 'octocat', user2: 'hubot' }]],
      keeps: [['#outside', 'Terms and conditions'], ['#name', 'Star'], ['#author', 'Star']],
      extra: (dict) => {
        assert.equal(flat(page.text('#immutable')), flat(dict.Immutable + dict['release. Only release title and notes can be modified.']));
        assert.equal(flat(page.text('#draft')), flat(`Star${dict['drafted this']}now`));
      }
    },
    {
      name: 'ファイル表示の行数', url: `${REPO}/blob/main/a.md`,
      body: '<div data-testid="blob-size"><span id="size">1,122 lines (77 loc) · 6.15 KB</span><span id="one">1 line (1 loc) · 6 Bytes</span></div><div class="markdown-body"><p id="body">Commit</p></div>', checks: [], keeps: [['#body', 'Commit']],
      extra: (dict) => {
        assert.equal(page.text('#size'), `${dict['{count} lines ({count2} loc)'].replace('{count}', '1,122').replace('{count2}', '77')} · 6.15 KB`);
        assert.equal(page.text('#one'), `${dict['1 line ({count} loc)'].replace('{count}', '1')} · 6 Bytes`);
      }
    },
    {
      name: 'PRのマージ済みの表示とレビュー', url: `${REPO}/pull/1`,
      body: `<div data-testid="for-you-item-subtext" id="merged"><span><a href="/in">in</a> merged<!-- --> in <a href="/octo-org/demo/commit/0123abc">0123abc</a> <relative-time>now</relative-time></span></div>
        <div data-testid="comment-header-left-side-items"><div><a href="/approved" id="user">approved</a><span class="HeaderMutedText__x" id="approved">approved<!-- --> </span></div><div><span class="HeaderMutedText__x" id="commented">commented</span></div></div><span class="helpText__x" id="close">Merging this pull request may close these issues.</span>`,
      checks: [['#close', 'Merging this pull request may close these issues.'], ['#commented', 'left a comment']], keeps: [['#user', 'approved']],
      extra: (dict) => {
        assert.equal(flat(page.text('#merged')), flat(`in${dict.merged}0123abcnow`));
        assert.equal(page.text('#approved').trim(), dict.approved);
      }
    },
    {
      name: 'イシューの一覧の案内', url: `${REPO}/issues`,
      body: `<div class="text-center rounded-2"><div class="col-8"><h2 id="want">👋 Want to contribute to <!-- -->octo-org/demo<!-- -->?</h2><span id="read"><span>If you have a bug or an idea, read the </span><a data-testid="contributing-guidelines" href="/octo-org/demo/blob/HEAD/CONTRIBUTING.md">contributing guidelines</a><span> before opening an issue. </span></span></div></div>
        <span class="issueMetadata__x"><span id="opened">opened </span></span><span id="outside">opened</span>`,
      checks: [['#want', '👋 Want to contribute to {owner}/{repo}?', { owner: 'octo-org', repo: 'demo' }]], keeps: [['#outside', 'opened']],
      extra: (dict) => {
        assert.equal(page.text('#opened').trim(), dict.opened);
        assert.equal(flat(page.text('#read')), flat(['If you have a bug or an idea, read the', 'contributing guidelines', 'before opening an issue.'].map((key) => dict[key]).join('')));
      }
    },
    {
      name: 'ディスカッションの非表示のコメント', url: `${REPO}/discussions/1`,
      body: `<div id="partial-discussion-header"><div class="color-fg-muted my-1" id="where"> <span><a href="/and">and</a></span> announced in <a href="/octo-org/demo/discussions/categories/team-general">General</a> </div></div>
        <summary><div><h3 class="timeline-comment-header-text"><div id="spam"> This comment was marked as spam. </div></h3><div class="Details-content--closed" id="show"><svg></svg>Show comment</div></div></summary>
        <button id="replies"><span>Show 3 previous replies</span></button><button id="items"> 35 hidden items </button><div class="discussion-sidebar-heading" id="category"> Category </div><span class="participation-more" id="others">and others</span>`,
      checks: [['#spam', 'This comment was marked as spam.'], ['#show', 'Show comment'], ['#replies', 'Show {count} previous replies', { count: 3 }], ['#items', '{count} hidden items', { count: 35 }], ['#category', 'Category'], ['#others', 'and others']],
      extra: (dict) => assert.equal(flat(page.text('#where')), flat(`and${dict['announced in']}General`))
    },
    {
      name: 'Organizationのディスカッション', url: `${GH}/orgs/octo-org/discussions/1`,
      body: `<span class="State" id="pinned"><svg></svg> Pinned </span><div class="discussion-sidebar-heading" id="labels"> Labels </div><h3 class="timeline-comment-header-text"><div id="topic"> This comment was marked as off-topic. </div></h3><div class="markdown-body"><p id="body">Labels</p></div>`,
      checks: [['#pinned', 'Pinned'], ['#labels', 'Labels'], ['#topic', 'This comment was marked as off-topic.']], keeps: [['#body', 'Labels']]
    },
    {
      name: 'PRのコミットの一覧', url: `${REPO}/pull/1/commits`,
      body: '<div class="CommitAttributionContainer__x"><a href="/committed" id="author">committed</a><span id="committed">committed</span></div>', checks: [['#committed', 'committed']], keeps: [['#author', 'committed']]
    },
    {
      name: 'Actionsの実行の一覧', url: `${REPO}/actions`,
      body: `<h3 id="runs">2500+ workflow runs</h3><h4><a href="/octo-org/demo/actions/runs/1"><span id="run">Scheduled</span></a></h4><div class="MainContent__x"><div><div class="d-flex flex-wrap"><strong id="workflow">Release</strong><span>#12:</span><span id="scheduled">Scheduled</span><span id="manual">Manually run</span></div>
        <div class="d-flex flex-wrap"><span id="sync">synchronize</span><span id="opened">opened</span><span id="by">by</span><a href="/labeled">labeled</a></div></div></div>`,
      checks: [['#runs', '{count}+ workflow runs', { count: 2500 }], ['#scheduled', 'Scheduled'], ['#manual', 'Manually run'], ['#sync', 'synchronize'], ['#opened', 'Opened'], ['#by', 'Run by']],
      keeps: [['#run', 'Scheduled'], ['#workflow', 'Release'], ['a[href="/labeled"]', 'labeled']]
    },
    {
      name: 'Actionsの実行の詳細', url: `${REPO}/actions/runs/12`,
      body: `<ul><li><a class="prc-ActionList-ActionListContent-x" href="/octo-org/demo/actions/runs/12"><span id="summary">Summary</span></a></li><li><a class="prc-ActionList-ActionListContent-x" href="/octo-org/demo/actions/runs/12/job/3"><span id="job">Summary</span></a></li></ul>
        <span class="mb-1 d-block text-small" id="via"> Triggered via schedule <relative-time>now</relative-time></span>`,
      checks: [['#summary', 'Summary']], keeps: [['#job', 'Summary']], extra: (dict) => assert.equal(flat(page.text('#via')), flat(`${dict['Triggered via schedule']}now`))
    },
    {
      name: 'セキュリティアドバイザリ', url: `${REPO}/security/advisories/GHSA-x`,
      body: `<h1 class="gh-header-title" id="name">Attack vector</h1><div class="TableObject-item" id="published"> <a href="/by">by</a> published <span>GHSA-x</span> <relative-time>now</relative-time></div><div class="d-flex"><span class="Label" id="low"> Low </span></div>
        <div class="d-flex flex-column mt-2"><h4 id="base">CVSS v3 base metrics</h4><div class="d-flex p-1" id="vector"> Attack vector <div id="network"> Network </div></div></div><div class="Overlay-body"><span class="text-small" id="simple">More severe for the least complex attacks.</span></div>
        <div class="d-flex flex-column mt-2"><h5 id="exploit">Exploitability Metrics</h5><div class="d-flex p-1"> Attack Requirements <span id="present">Present</span></div><div class="d-flex p-1"> User interaction <span id="active">Active</span></div></div>
        <div class="Overlay-body"><h5 id="dialog">Exploitability Metrics</h5><div><span class="text-small" id="term">Integrity:</span></div></div><div class="discussion-sidebar-item"><h3 id="cve">CVE ID</h3><div class="color-fg-muted" id="none"> No known CVE </div></div>`,
      checks: [['#low', 'Low'], ['#base', 'CVSS v3 base metrics'], ['#network', 'Network'], ['#simple', 'More severe for the least complex attacks.'],
        ['#exploit', 'Exploitability Metrics'], ['#present', 'Present'], ['#active', 'Active user interaction'], ['#cve', 'CVE ID'], ['#none', 'No known CVE']],
      keeps: [['#name', 'Attack vector'], ['#dialog', 'Exploitability Metrics'], ['#term', 'Integrity:']],
      extra: (dict) => {
        assert.equal(flat(page.text('#published')), flat(`by${dict.published}GHSA-xnow`));
        assert.equal(flat(page.text('#vector')), flat(dict['Attack vector'] + dict.Network));
      }
    },
    {
      name: 'プロフィール', url: `${GH}/octocat`,
      body: `<h1><span class="p-name" id="name">Pinned</span></h1><div class="user-profile-bio"><div id="bio">More</div></div><a class="Link--secondary" id="followers" href="https://github.com/octocat?tab=followers"><span>335k</span> followers</a>
        <h2 class="h4"><a class="Link--primary" id="achievements" href="/octocat?tab=achievements">Achievements</a></h2><h2 class="f4" id="pinned"> Pinned <span></span></h2>
        <div class="pinned-item-list-item"><a href="/octocat/Less"><span class="repo" id="repo">Less</span></a><span class="Label" id="public">Public</span><p class="pinned-item-desc" id="desc">More</p></div>
        <div class="js-yearly-contributions"><h2 class="f4" id="year"> 4,105
          contributions in the last year </h2><h2 class="f4" id="year2"> 58 contributions in 2025 </h2><h2 class="f4" id="year3"> 1 contribution in 2025 </h2><div class="pinned-item-list-item-content"><p class="pinned-item-desc color-fg-muted text-small" id="about-pinned"> Public </p></div><table><tr><td class="ContributionCalendar-label"><span class="sr-only">December</span><span id="month">Dec</span></td><td class="ContributionCalendar-label"><span id="day"> Mon </span></td></tr></table>
          <div class="float-left"><a id="learn" href="https://docs.github.com/x"> Learn how we count contributions</a></div><div class="float-right"><span id="less">Less</span><span id="more">More</span></div></div>
        <h3 class="f5" id="overview"> Activity overview </h3><div class="d-flex"><div class="wb-break-word" id="to"> Contributed to <a href="/octo-org/demo">octo-org/demo</a><span class="no-wrap" id="others"> and 6 other repositories </span></div></div>
        <div class="contribution-activity"><h2 class="f4" id="activity"> Contribution activity </h2><h3 class="h6"><span id="when">December <span>2026</span></span></h3>
          <details><summary><span class="color-fg-default" id="commits"> Created 324 commits in 1 repository </span></summary></details><details><summary><span class="color-fg-default" id="prs"> Opened 6 other pull requests in 4 repositories </span></summary></details>
          <a class="Link" id="link" href="/octo-org/Created">More</a><a class="Link color-fg-muted" id="count" href="/octo-org/demo/commits?author=octocat"> 324 commits </a>
          <h4 id="created"> Created a pull request in <a href="/octo-org/demo">octo-org/demo</a> that received 14 comments </h4></div><button id="show">Show more activity</button>`,
      checks: [['#achievements', 'Achievements'], ['#pinned', 'Pinned'], ['#public', 'Public'], ['#year', '{count} contributions in the last year', { count: '4,105' }], ['#year2', '{count} contributions in {count2}', { count: 58, count2: 2025 }], ['#year3', '1 contribution in {count}', { count: 2025 }],
        ['#month', 'Dec'], ['#day', 'Mon'], ['#learn', 'Learn how we count contributions'], ['#less', 'Less'], ['#more', 'More'], ['#overview', 'Activity overview'], ['#others', 'and {count} other repositories', { count: 6 }],
        ['#activity', 'Contribution activity'], ['#commits', 'Created {count} commits in 1 repository', { count: 324 }], ['#prs', 'Opened {count} other pull requests in {count2} repositories', { count: 6, count2: 4 }],
        ['#count', '{count} commits', { count: 324 }], ['#created', 'Created a pull request in <a>{owner}/{repo}</a> that received {count} comments', { owner: 'octo-org', repo: 'demo', count: 14 }], ['#show', 'Show more activity']],
      keeps: [['#about-pinned', 'Public'], ['#name', 'Pinned'], ['#bio', 'More'], ['#repo', 'Less'], ['#desc', 'More'], ['#link', 'More']],
      extra: (dict) => {
        assert.equal(flat(page.text('#followers')), flat(`335k${dict.followers}`));
        assert.equal(flat(page.text('#to')), flat(`${dict['Contributed to']}octo-org/demo${dict['and {count} other repositories'].replace('{count}', 6)}`));
        assert.equal(flat(page.text('#when')), flat(`${dict.December}2026`));
      }
    },
    {
      name: '組織のトップ', url: `${GH}/octo-org`,
      body: `<h1 class="h2" id="name">People</h1><a class="Link--primary no-wrap" id="followers" href="/orgs/octo-org/followers"><span>2k</span> followers</a><h3 class="f4" id="repos"> Repositories </h3>
        <div id="org-repositories"><a class="Link f4" id="repo" href="/octo-org/Public">Public</a><span class="Label" id="public"> Public </span><p id="desc">People</p><span class="color-fg-muted d-block" id="fork"> Forked from <a href="/a/b">a/b</a></span>
          <a class="no-wrap" id="help" href="/octo-org/demo/issues?q=x">(2 issues need help)</a><span class="no-wrap" id="updated"> Updated <relative-time>now</relative-time></span><div class="Box-footer"><a id="all" href="/orgs/octo-org/repositories">View all repositories</a></div></div>
        <a href="/orgs/octo-org/people"><h4 class="f4" id="people">People</h4></a><div class="mt-2"><a class="Link" id="view" href="/orgs/octo-org/people">View all</a></div><h4 class="f4" id="languages">Top languages</h4><h4 class="f4" id="topics">Most used topics</h4><a class="topic-tag" id="topic" href="/topics/people">People</a>`,
      checks: [['#repos', 'Repositories'], ['#public', 'Public'], ['#help', '({count} issues need help)', { count: 2 }], ['#all', 'View all repositories'], ['#people', 'People'], ['#view', 'View all'], ['#languages', 'Top languages'], ['#topics', 'Most used topics']],
      keeps: [['#name', 'People'], ['#repo', 'Public'], ['#desc', 'People'], ['#topic', 'People']],
      extra: (dict) => {
        assert.equal(flat(page.text('#followers')), flat(`2k${dict.followers}`));
        assert.equal(flat(page.text('#fork')), flat(`${dict['Forked from']}a/b`));
        assert.equal(flat(page.text('#updated')), flat(`${dict.Updated}now`));
      }
    },
    {
      name: 'ラベル一覧', url: `${REPO}/labels`,
      body: '<h2 class="sr-only"><span id="labels">12 labels</span></h2><h2><span id="one">1 label</span></h2>',
      checks: [['#labels', '{count} labels', { count: 12 }], ['#one', '1 label']]
    },
    {
      name: 'PRの変更ファイル', url: `${REPO}/pull/1/files`,
      body: `<div class="file-controls__x"><span id="viewed" class="ml-1 ProgressContainer__x"><span class="FilesCountText__x">0</span> / <span class="FilesCountText__x">53</span> <span class="ViewedText__x">viewed</span></span>
        <span id="files" class="sr-only">0 of 53 files viewed</span></div><div class="diff-file-header__x"><h3><a id="file" href="#diff-1">Releases</a></h3><div class="hide-on-mobile__x"><div>
        ${['9 additions &amp; 3 deletions', '9 additions &amp; 1 deletion', '1 addition &amp; 3 deletions', '1 addition &amp; 1 deletion'].map((text, i) => `<span id="lines${i}" class="sr-only">Lines changed: ${text}</span>`).join('')}</div></div></div>
        <button id="up" aria-label="Expand file up from line 54"></button><button id="down" aria-label="Expand file down from line 78"></button><button id="range" aria-label="Expand file from line 64 to line 68"></button>`,
      checks: [['#viewed', '<span>{count}</span> / <span>{count2}</span> <span>viewed</span>', { count: 0, count2: 53 }], ['#files', '{count} of {count2} files viewed', { count: 0, count2: 53 }],
        ['#lines0', 'Lines changed: {count} additions & {count2} deletions', { count: 9, count2: 3 }], ['#lines1', 'Lines changed: {count} additions & 1 deletion', { count: 9 }],
        ['#lines2', 'Lines changed: 1 addition & {count} deletions', { count: 3 }], ['#lines3', 'Lines changed: 1 addition & 1 deletion']],
      aria: [['#up', 'Expand file up from line {count}', { count: 54 }], ['#down', 'Expand file down from line {count}', { count: 78 }],
        ['#range', 'Expand file from line {count} to line {count2}', { count: 64, count2: 68 }]],
      keeps: [['#file', 'Releases']]
    },
    {
      name: 'リリース一覧', url: `${REPO}/releases`,
      body: `<div class="js-reactions-container"><button><span id="reactions">28 reactions</span></button><button><span id="reaction">1 reaction</span></button><div id="people" class="color-fg-muted">45 people reacted</div></div>
        <div class="js-reactions-container"><div id="person" class="color-fg-muted">1 person reacted</div></div>`,
      checks: [['#reactions', '{count} reactions', { count: 28 }], ['#reaction', '1 reaction'], ['#people', '{count} people reacted', { count: 45 }], ['#person', '1 person reacted']]
    },
    {
      name: '依存元', url: `${REPO}/network/dependents`,
      body: '<div id="dependents"><p role="status">Repositories that depend on <strong id="package">Package</strong></p></div>',
      extra: (dict) => assert.equal(page.text('p').replace(/\s+/g, ' ').trim(), `${dict['Repositories that depend on']} Package`),
      keeps: [['#package', 'Package']]
    },
    {
      name: 'Securityの概要', url: `${REPO}/security`,
      body: '<div id="repo-content-pjax-container"><div id="more" class="color-fg-muted text-small"><svg></svg> Learn more about advisories related to <strong>octo-org/demo</strong> in the <a href="/advisories">GitHub Advisory Database</a> </div></div>',
      checks: [['#more', 'Learn more about advisories related to <strong>{owner}/{repo}</strong> in the <a>GitHub Advisory Database</a>', NWO]]
    },
    {
      name: 'ディスカッション一覧', url: `${REPO}/discussions`,
      body: `<nav><a href="/x"><span id="all">All discussions</span></a></nav><h2 class="sr-only" id="pinned">Pinned Discussions</h2><label class="sr-only" id="search"> Search all discussions </label>
        <div class="PageHeader-LeadingAction-x"><span class="prc-TooltipV2-Tooltip-x" id="open">Open Discussion categories</span></div><span class="Content__x"><span class="prc-TooltipV2-Tooltip-x" id="manage">Manage categories</span></span>
        <div aria-label="Discussion categories"></div><button id="vote" aria-label="Upvote: 12">12</button><a id="participant" aria-label="Release (participant)" href="/Release"></a>
        ${['Open', 'Closed', 'Locked', 'Unlocked', 'Answered', 'Unanswered', 'Verified', 'All'].map((state) => `<button id="filter${state}"><span class="Button-label">Filter: ${state}</span></button>`).join('')}
        <div class="SelectPanel-emptyPanel"><h2 id="none">No labels found. Sorry about that.</h2></div><div class="Overlay-footer"><p id="exclude">Use <kbd>⌥</kbd> + <kbd>click/return</kbd> to exclude labels.</p></div>
        <div class="blankslate"><h3 id="empty">There are no matching discussions.</h3><p id="help">You can open a <a href="/x">new discussion</a> to ask questions about this repository or get help.</p></div>
        ${['started', 'asked', 'announced'].map((verb) => `<h3><a class="markdown-title" id="title${verb}" href="/octocat/Star/discussions/1">Release</a></h3><div class="text-small color-fg-muted mt-1" id="${verb}">
          <a id="author${verb}" aria-label="Release (author)" href="/Release">Release</a> ${verb} <relative-time datetime="2026-01-01T00:00:00Z"></relative-time> <span class="in"> in </span> <a class="category" aria-label="Tips (category)" href="/octocat/Star/discussions/categories/tips">Tips</a>
          <a class="standard" aria-label="Ideas (category)" href="/octocat/Star/discussions/categories/ideas">Ideas</a>
          <span class="text-bold"><span class="closed"> · Closed </span><span class="answered"> · Answered </span><span class="unanswered"> · Unanswered </span></span></div>`).join('')}
        <h3 id="word1">started</h3><h3 id="word2">in</h3><h3 id="word3">by</h3>`,
      checks: [['#all', 'All discussions'], ['#pinned', 'Pinned Discussions'], ['#search', 'Search all discussions'], ['#open', 'Open Discussion categories'], ['#manage', 'Manage categories'],
        ...['Open', 'Closed', 'Locked', 'Unlocked', 'Answered', 'Unanswered', 'Verified', 'All'].map((state) => [`#filter${state}`, `Filter: ${state}`]),
        ['#none', 'No labels found. Sorry about that.'], ['#exclude', 'Use <kbd>{key}</kbd> + <kbd>click/return</kbd> to exclude labels.', { key: '⌥' }], ['#empty', 'There are no matching discussions.'],
        ['#help', 'You can open a <a>new discussion</a> to ask questions about this repository or get help.'],
        ...['started', 'asked', 'announced'].flatMap((verb) => [[`#${verb} .in`, 'Category:'], [`#${verb} .standard`, 'Ideas'], [`#${verb} .closed`, '· Closed'], [`#${verb} .answered`, '· Answered'], [`#${verb} .unanswered`, '· Unanswered']])],
      aria: [['#vote', 'Upvote: {count}', { count: 12 }], ['[aria-label]:empty', 'Discussion categories'], ['#participant', '{user} (participant)', { user: 'Release' }],
        ['#authorasked', '{user} (author)', { user: 'Release' }], ['#asked .standard', '{category} (category)', { category: 'Ideas' }]],
      keeps: [...['started', 'asked', 'announced'].flatMap((verb) => [[`#title${verb}`, 'Release'], [`#author${verb}`, 'Release'], [`#${verb} .category`, 'Tips']]), ['#word1', 'started'], ['#word2', 'in'], ['#word3', 'by']],
      extra: (dict) => {
        for (const verb of ['started', 'asked', 'announced']) {
          assert.equal(page.document.querySelector(`#author${verb}`).nextSibling.nodeValue.trim(), dict[verb]);
        }
      }
    },
    {
      name: 'イシュー一覧の各行', url: `${REPO}/issues`,
      body: `<div class="container__x"><span>demo#1</span><span> · <button id="author1" class="filterLink__x" data-testid="author-filter-link" data-hovercard-type="user"><span id="by1">Filter by author </span>Release</button> <span id="opened">opened</span> <relative-time></relative-time></span></div>
        <div class="container__x"><span>demo#2</span><span> · <span id="by">by </span><button id="author2" data-testid="author-filter-link" data-hovercard-type="user">Release</button> <span id="closed">was closed</span> <relative-time></relative-time></span><span id="duplicate" data-testid="state-reason"> · Duplicate</span></div>
        <div class="container__x"><span> · <button data-testid="author-filter-link">octocat</button> <relative-time></relative-time></span><span id="planned" data-testid="state-reason"> · Not planned</span></div>
        <h3 id="word">was closed</h3><h3 id="word2">opened</h3>`,
      checks: [['#by1', 'Filter by author'], ['#opened', 'opened'], ['#by', 'by'], ['#closed', 'was closed'], ['#duplicate', '· Duplicate'], ['#planned', '· Not planned']],
      keeps: [['#author2', 'Release'], ['#word', 'was closed'], ['#word2', 'opened']],
      extra: () => assert.equal(page.document.querySelector('#author1').lastChild.nodeValue, 'Release')
    },
    {
      name: 'PR一覧の各行', url: `${REPO}/pulls`,
      body: `<li id="_r_a_-list-view-node-_r_j_" class="listItem__x" aria-label="Releases"><span data-testid="timestamp-container"><span>·</span><span id="by">by </span><a id="author" class="filterLink__x" data-testid="author-filter-link" href="?q=x">Release</a><span id="merged"> was merged </span><relative-time></relative-time></span>
        <span class="taskListProgress__x"><span>·</span><span id="tasks">2 of 6 tasks</span><span id="task">0 of 1 task</span></span></li>`,
      checks: [['#by', 'by'], ['#merged', 'was merged'], ['#tasks', '{count} of {count2} tasks', { count: 2, count2: 6 }], ['#task', '{count} of 1 task', { count: 0 }]],
      keeps: [['#author', 'Release']],
      // 行のaria-labelは「<タイトル>. More information available below.」。タイトルはユーザーが書いたもの
      extra: () => assert.equal(page.document.querySelector('li').getAttribute('aria-label'), 'Releases')
    },
    {
      name: 'Organizationのリポジトリ一覧', url: `${GH}/orgs/octo-org/repositories`,
      body: `<h2><span id="count">7 repositories</span></h2><h2><span id="single">1 repository</span></h2><div class="ReposListContainer__x"><li><h4><a id="name" href="/octo-org/Releases">Releases</a></h4><div class="LabelsContainer__x">
        ${['fork', 'star', 'issue', 'pull request'].map((kind, i) => tooltip(`many${i}`, `2 ${kind}s in octo-org/demo`) + tooltip(`one${i}`, `1 ${kind} in octo-org/demo`)).join('')}</div></li></div>`,
      checks: [['#count', '{count} repositories', { count: 7 }], ['#single', '1 repository'],
        ...['fork', 'star', 'issue', 'pull request'].flatMap((kind, i) => [[`#many${i}`, `{count} ${kind}s in {owner}/{repo}`, { ...NWO, count: 2 }], [`#one${i}`, `1 ${kind} in {owner}/{repo}`, NWO]])],
      keeps: [['#name', 'Releases']]
    },
    {
      name: 'Organizationのチーム一覧', url: `${GH}/orgs/octo-org/teams`,
      body: `<ul><li class="js-team-row"><a id="name" href="/orgs/octo-org/teams/releases">Releases</a><div class="team-buttons"><a id="members" class="Link--secondary" href="/orgs/octo-org/teams/releases/members">2 members</a>
        <a id="member" class="Link--secondary" href="/orgs/octo-org/teams/releases/members">1 member</a><a id="roles" class="Link--secondary" href="/x">0 roles</a><a id="role" href="/x">1 role</a>
        <span class="d-none d-sm-inline"><span id="teams" class="mr-2"> 0 teams </span><span id="team" class="mr-2"> 1 team </span></span></div></li></ul>`,
      checks: [['#members', '{count} members', { count: 2 }], ['#member', '1 member'], ['#roles', '{count} roles', { count: 0 }], ['#role', '1 role'], ['#teams', '{count} teams', { count: 0 }], ['#team', '1 team']],
      keeps: [['#name', 'Releases']]
    },
    {
      name: 'プロフィール', url: `${GH}/octocat`,
      body: `<h1><span id="name">Releases</span></h1><div id="bio">followers</div><div><a id="followers" href="${GH}/octocat?tab=followers"><svg></svg> <span class="text-bold">3</span> followers </a> · <a id="following" href="${GH}/octocat?tab=following"> <span class="text-bold">4</span> following </a></div>`,
      checks: [['#followers', '<span>{count}</span> followers', { count: 3 }], ['#following', '<span>{count}</span> following', { count: 4 }]],
      keeps: [['#name', 'Releases'], ['#bio', 'followers']]
    },
    {
      name: '個人のリポジトリ設定', url: `${GH}/settings/repositories`,
      body: `<a id="many" href="/x">2 collaborators</a><a id="one" href="/x">1 collaborator</a><details-dialog id="dialog" aria-label="Are you sure you want to leave octo-org/demo?"><h3 id="title">Are you sure you want to leave octo-org/demo?</h3>
        <div id="lose" class="flash"> You will lose push and pull access. </div><ul><li id="commits">Your commits won’t be lost</li><li id="view">You will not be able to view this repository anymore</li>
        <li id="ask"> You can always ask <strong>octo-org</strong> for access again </li></ul><button id="leave"> I understand, leave this repository </button></details-dialog>`,
      checks: [['#many', '{count} collaborators', { count: 2 }], ['#one', '1 collaborator'], ['#title', 'Are you sure you want to leave {owner}/{repo}?', NWO], ['#lose', 'You will lose push and pull access.'],
        ['#commits', 'Your commits won’t be lost'], ['#view', 'You will not be able to view this repository anymore'],
        ['#ask', 'You can always ask <strong>{owner}</strong> for access again', NWO], ['#leave', 'I understand, leave this repository']],
      aria: [['#dialog', 'Are you sure you want to leave {owner}/{repo}?', NWO]]
    },
    {
      name: '認可済みのアプリ', url: `${GH}/settings/applications`,
      body: ['week', '3 weeks', 'month', '8 months'].map((time, i) => `<div class="js-revoke-item"><p id="used${i}" class="text-small color-fg-muted"> ${LAST_USED} ${time} · Owned by <a id="owner${i}" href="/x">Releases</a> </p></div>`).join('') +
        '<div class="js-revoke-item"><p id="never" class="text-small color-fg-muted"> Never used · Owned by <a href="/x">github</a> </p></div>',
      extra: (dict) => {
        for (const [i, [key, count]] of [['week'], ['{count} weeks', 3], ['month'], ['{count} months', 8]].entries()) {
          assert.equal(flat(page.text(`#used${i}`)), flat(`${fill(dict[`${LAST_USED} ${key} · Owned by`], { count })} Releases`));
        }
        assert.equal(flat(page.text('#never')), flat(`${dict['Never used · Owned by']} github`));
      },
      keeps: [['#owner0', 'Releases']]
    },
    {
      name: 'トークンの一覧', url: `${GH}/settings/personal-access-tokens`,
      body: ['week', '3 weeks', 'month', '8 months'].map((time, i) => `<div class="js-revoke-item"><span id="used${i}" class="text-small color-fg-muted mr-1"> ${LAST_USED} ${time} • </span></div>`).join(''),
      checks: [['week'], ['{count} weeks', { count: 3 }], ['month'], ['{count} months', { count: 8 }]].map(([key, values], i) => [`#used${i}`, `${LAST_USED} ${key} •`, values])
    },
    {
      name: 'スポンサーのダッシュボードの概要', url: `${GH}/sponsors/octocat/dashboard`,
      body: `<ol><li class="breadcrumb-item"><a class="Link" id="accounts" href="/x">GitHub Sponsors accounts</a></li><li class="breadcrumb-item breadcrumb-item-selected"><a class="Link" id="crumb" href="/x">Release</a></li></ol>
        <h2 class="f4 Truncate-text" id="account">Release</h2><h3 id="type">User account</h3><summary role="button" id="menu"> Sponsors dashboard menu <div></div> </summary>
        <div class="color-fg-muted text-small text-uppercase" id="total">Total Sponsors</div><div class="text-uppercase" id="income">Monthly Estimated Income</div><a href="/x" id="all">View all →</a>
        <p id="probation"> Payouts to newly approved GitHub Sponsors accounts have a probation period of up to 90 days. Read more about payouts in the <a href="/x">GitHub Sponsors Additional Terms</a>. </p>
        <p class="Banner-title" id="live"> Your profile is live at <a href="https://github.com/sponsors/octocat">https://github.com/sponsors/octocat</a> </p>
        <details class="sponsors-foldable-details"><div class="Box-row d-flex"><div><div class="text-bold mb-1" id="enable">Enable the sponsor button</div>
          <p id="button"> <span id="b1">The sponsor button is now live on</span> <a href="/octocat">@octocat</a><span id="b2">’s user profile! You can also customize the sponsor button on all</span> <a href="/octocat">@octocat</a><span id="b3">’s repositories by</span> <a id="edit" href="/octo-org/.github/edit/main/FUNDING.yml">editing the <code>.github/FUNDING.yml</code> file in octo-org/.github</a>. </p>
          <div class="text-mono color-fg-muted text-small" id="preview"> Preview </div></div></div>
          <div class="Box-row d-flex"><div class="flex-auto" id="fill"> Fill out your <a href="/x">profile details</a> </div></div>
          <div class="Box-row d-flex"><div class="flex-auto" id="confirm"> Confirm your <button id="identity"><span>identity</span></button> <dialog-helper><h1 id="who"> Confirm Your Identity </h1><span class="FormControl-caption" id="required"> Required for certain countries </span></dialog-helper> </div></div>
          <div class="d-flex"><div class="flex-auto" id="stripe"> Create a <a href="/x"> Stripe Connect account <svg></svg> </a> </div></div><div class="d-flex"><div class="flex-auto" id="publish"> Publish your GitHub Sponsors profile </div></div></details>`,
      checks: [['#accounts', 'GitHub Sponsors accounts'], ['#type', 'User account'], ['#menu', 'Sponsors dashboard menu'], ['#total', 'Total Sponsors'], ['#income', 'Monthly Estimated Income'], ['#all', 'View all →'],
        ['#probation', 'Payouts to newly approved GitHub Sponsors accounts have a probation period of up to {count} days. Read more about payouts in the <a>GitHub Sponsors Additional Terms</a>.', { count: 90 }],
        ['#live', 'Your profile is live at <a>https://github.com/sponsors/{user}</a>', { user: 'octocat' }], ['#enable', 'Enable the sponsor button'], ['#b1', 'The sponsor button is now live on'],
        ['#b2', '’s user profile! You can also customize the sponsor button on all'], ['#b3', '’s repositories by'], ['#preview', 'Preview'], ['#fill', 'Fill out your <a>profile details</a>'],
        ['#identity', 'identity'], ['#who', 'Confirm Your Identity'], ['#required', 'Required for certain countries'], ['#stripe', 'Create a <a>Stripe Connect account</a>'], ['#publish', 'Publish your GitHub Sponsors profile']],
      keeps: [['#crumb', 'Release'], ['#account', 'Release'], ['#edit code', '.github/FUNDING.yml']],
      extra: (dict) => {
        const edit = page.document.querySelector('#edit');
        assert.deepEqual([edit.firstChild, edit.lastChild].map((node) => node.nodeValue.trim()), [dict['editing the'], dict['file in {owner}/.github'].replace('{owner}', 'octo-org')]);
        assert.equal(page.document.querySelector('#confirm').firstChild.nodeValue.trim(), dict['Confirm your']);
      }
    },
    {
      name: 'スポンサーのプロフィールの詳細', url: `${GH}/sponsors/octocat/dashboard/profile`,
      body: `<h3 id="work">Featured work <span>(optional)</span></h3><div class="Overlay-body"><div class="flash flash-error" id="limit"> Please select 6 or fewer repositories </div></div>
        <div class="Overlay-footer"><span role="status" id="added"> 5 out of 6 repos added </span></div><tool-tip role="tooltip" id="tip">Heading</tool-tip>
        <dialog id="edit-featured-sponsorships-dialog"><h1 id="title"> Add up to 10 funders to your GitHub Sponsors profile </h1><label id="search">Search @octocat sponsors:</label><div class="auto-search-group"><input placeholder="Search by username" id="find"><span><span class="sr-only" id="loading">Loading</span></span></div><div class="ActionList-sectionDivider"><h3 id="others"> Other sponsors </h3></div>
          <ul><li class="ActionListItem"><button><span class="ActionListItem-label" id="sponsor"> Release </span></button></li></ul><div class="Overlay-footer"><span id="remaining">9 remaining</span></div><button id="save"><span>Save</span></button></dialog>
        <label class="d-flex"><div id="opt"> Optional: Opt-in to get featured on <a href="/x">github.com/sponsors</a> <p id="why"> If we choose to feature you, we'll show your avatar and short bio on the Sponsors page—another way for potential sponsors to find you! </p></div></label>`,
      checks: [['#limit', 'Please select {count} or fewer repositories', { count: 6 }], ['#added', '{count} out of {count2} repos added', { count: 5, count2: 6 }], ['#tip', 'Heading'],
        ['#title', 'Add up to {count} funders to your GitHub Sponsors profile', { count: 10 }], ['#search', 'Search @{user} sponsors:', { user: 'octocat' }], ['#others', 'Other sponsors'], ['#remaining', '{count} remaining', { count: 9 }], ['#save', 'Save'], ['#loading', 'Loading'],
        ['#why', "If we choose to feature you, we'll show your avatar and short bio on the Sponsors page—another way for potential sponsors to find you!"]],
      keeps: [['#sponsor', 'Release']],
      extra: (dict) => {
        assert.equal(page.document.querySelector('#find').placeholder, dict['Search by username']);
        assert.equal(page.document.querySelector('#work').firstChild.nodeValue.trim(), dict['Featured work']);
        assert.equal(page.document.querySelector('#opt').firstChild.nodeValue.trim(), dict['Optional: Opt-in to get featured on']);
      }
    },
    {
      name: 'スポンサーの目標', url: `${GH}/sponsors/octocat/dashboard/goals`,
      body: `<div class="tmp-mb-3"><a class="btn" id="set" href="/x">Set a goal</a><span class="color-fg-muted" id="one"> You can set <strong>1</strong> goal at a time. If you reach your goal, you'll be able to set a new one. </span></div>
        <details><summary role="button" id="ideas"> <svg></svg> Need ideas? </summary><div class="tmp-my-3" id="examples"> Here are examples of goals to start with on your Sponsors profile. When starting, it can be helpful to have a smaller goal, such as reaching 10 sponsors or $50 a month. </div>
          <label id="g1">@snowtocat's goal is to have 10 sponsors</label><p id="q1"> It would mean the world to me if I had 10 sponsors. 💖 </p><label id="g2">@dinocat's goal is to earn $5,000 per month</label></details>`,
      checks: [['#set', 'Set a goal'], ['#one', "You can set <strong>1</strong> goal at a time. If you reach your goal, you'll be able to set a new one."], ['#ideas', 'Need ideas?'],
        ['#examples', 'Here are examples of goals to start with on your Sponsors profile. When starting, it can be helpful to have a smaller goal, such as reaching {count} sponsors or ${count2} a month.', { count: 10, count2: 50 }],
        ['#g1', "@{user}'s goal is to have {count} sponsors", { user: 'snowtocat', count: 10 }], ['#q1', 'It would mean the world to me if I had {count} sponsors. 💖', { count: 10 }], ['#g2', "@{user}'s goal is to earn ${count} per month", { user: 'dinocat', count: '5,000' }]]
    },
    {
      name: 'スポンサーティア', url: `${GH}/sponsors/octocat/dashboard/tiers`,
      body: `<div class="container-md"><ul class="mt-2"><li id="total"> You can have a total of <strong>10</strong> published monthly tiers and <strong>10</strong> published one-time tiers. </li><li id="max">The maximum tier amount is <strong>$12,000</strong>.</li></ul>
        <h4 id="tier">$5 a month</h4><span class="Label" id="draft">Draft</span><a class="Link--inTextBlock" id="none" href="/x" aria-label="0 sponsors for $5 a month">0 sponsors</a><nav id="tabs" aria-label="Tier frequency"></nav><a id="embed" href="/x" aria-label="Sponsor @octocat"></a>
        <h2 id="empty">You haven't published any one-time tiers yet</h2><p class="blankslate-description" id="publish">When you publish tiers, they will be visible on your GitHub Sponsors profile.</p><a class="Link--inTextBlock" id="single" href="/x">1 sponsor</a><div class="markdown-body" id="reward"><p>Release</p></div>
        <div class="tmp-pt-4 color-fg-muted" id="left"> You have 0 published tiers and 1 draft tier. You can publish up to <strong>10</strong> more monthly tiers. </div><div class="color-fg-muted" id="left2"> You have 2 published tiers and 3 draft tiers. You can publish up to <strong>1</strong> more one-time tier. </div></div>
        <div class="border"><div class="h4 tmp-mb-3"> <g-emoji>🎉</g-emoji> <strong id="heading">Recognition</strong> </div><div class="d-flex"><div class="markdown-body"><p>x</p></div><div class="no-wrap" id="price"> $1,000 one time </div></div></div>`,
      checks: [['#total', 'You can have a total of <strong>{count}</strong> published monthly tiers and <strong>{count2}</strong> published one-time tiers.', { count: 10, count2: 10 }], ['#max', 'The maximum tier amount is <strong>${count}</strong>.', { count: '12,000' }],
        ['#tier', '${count} a month', { count: 5 }], ['#draft', 'Draft'], ['#none', '{count} sponsors', { count: 0 }], ['#single', '1 sponsor'],
        ['#left', 'You have {count} published tiers and 1 draft tier. You can publish up to <strong>{count2}</strong> more monthly tiers.', { count: 0, count2: 10 }],
        ['#left2', 'You have {count} published tiers and {count2} draft tiers. You can publish up to <strong>1</strong> more one-time tier.', { count: 2, count2: 3 }], ['#empty', "You haven't published any one-time tiers yet"], ['#publish', 'When you publish tiers, they will be visible on your GitHub Sponsors profile.'], ['#heading', 'Recognition'], ['#price', '${count} one time', { count: '1,000' }]],
      aria: [['#none', '{count} sponsors for ${count2} a month', { count: 0, count2: 5 }], ['#tabs', 'Tier frequency'], ['#embed', 'Sponsor @{user}', { user: 'octocat' }]], keeps: [['#reward', 'Release']]
    },
    {
      name: 'スポンサー一覧', url: `${GH}/sponsors/octocat/dashboard/your_sponsors`,
      body: `<nav><a href="/x" id="active">Active sponsors</a><a href="/x" id="feed">Activity feed</a></nav><button><span id="filter">Filter: <!-- -->All sponsors (1 sponsor)</span></button><ul role="menu"><li role="menuitemradio" id="tier">$6 one time (12 sponsors)</li></ul>
        <table><tr><th class="sponsor-cell sponsor-header-cell" id="amount">Amount</th><th class="sponsor-header-cell" id="start">Start</th></tr><tr><td class="sponsor-cell"><a class="Link" href="/x"><span id="name">Release</span></a></td><td class="sponsor-cell"><span id="once"> One time </span><span id="custom"> (custom) </span></td></tr></table>
        <div class="Overlay-body"><form><p id="mail"> We'll start the export process and email you at <strong>octocat@example.com</strong> with the export attached when it's done. Update your <a href="/x">contact email settings</a> to change where the file is sent. </p></form></div><select aria-label="sponsorships export year"><option value="2026">2026</option></select>`,
      checks: [['#active', 'Active sponsors'], ['#feed', 'Activity feed'], ['#tier', '${count} one time ({count2} sponsors)', { count: 6, count2: 12 }], ['#amount', 'Amount'], ['#start', 'Start'], ['#once', 'One time'], ['#custom', '(custom)'],
        ['#mail', "We'll start the export process and email you at <strong>{email}</strong> with the export attached when it's done. Update your <a>contact email settings</a> to change where the file is sent.", { email: 'octocat@example.com' }]],
      aria: [['select', 'sponsorships export year']], keeps: [['#name', 'Release']],
      extra: (dict) => assert.equal(flat(page.text('#filter')), flat(dict['Filter:'] + dict['All sponsors (1 sponsor)']))
    },
    {
      name: 'スポンサーのアクティビティ', url: `${GH}/sponsors/octocat/dashboard/activity`,
      body: `<div class="tmp-mx-4"><div class="d-flex"><details><summary role="button"><i>Period:</i> <span id="period">All-time</span></summary><div role="listbox"><a role="option" id="option">All-time</a></div></details><span class="ml-2 color-fg-muted" id="range"> Dec 17, 2026 to Dec 24, 2026 </span><span><tool-tip id="note">Note: activity is not retroactive and is only available from December 2019</tool-tip></span></div>
        <div class="TimelineItem"><div class="TimelineItem-body color-fg-muted" id="row"> <a href="/x"></a> <a id="name" href="/Release">Release</a> sponsored you for <span>$6</span> <a class="Link--inTextBlock Link" id="once" href="/x">one-time</a> <relative-time></relative-time> </div></div></div>`,
      checks: [['#period', 'All-time'], ['#option', 'All-time'], ['#range', '{date} to {date2}', { date: 'Dec 17, 2026', date2: 'Dec 24, 2026' }], ['#note', 'Note: activity is not retroactive and is only available from December 2019'], ['#once', 'one-time']],
      keeps: [['#name', 'Release']],
      extra: (dict) => assert.equal(page.document.querySelector('#name').nextSibling.nodeValue.trim(), dict['sponsored you for'])
    },
    {
      name: 'スポンサーのWebhookと設定', url: `${GH}/sponsors/octocat/dashboard/settings`,
      body: `<h3 id="hooks">You haven't created any webhooks yet</h3><p id="post"> Webhooks can allow notifications to external services when certain events happen. When you receive new sponsors OR existing sponsors make changes to their sponsorships, you'll receive a <code>POST</code> request to each of the URLs you provide. </p>
        <p class="note" id="patreon"> Connect a Patreon account for <strong>@octocat</strong> to give credit on GitHub to those sponsoring the linked Patreon account via Patreon. </p><span class="text-bold d-block" id="stripe">Stripe Connect accounts</span><span class="Label" id="state">Active</span>
        <div class="Overlay-body"><p id="only"> You can't delete @octocat's only active Stripe Connect account. </p></div><a id="edit" href="/x">Edit in Stripe Connect account settings <svg></svg></a><button id="unpublish"><span>Unpublish profile</span></button><a id="bank" href="/x"> Edit your bank information <svg></svg> </a>
        <p id="disable"> To disable your GitHub Sponsors account entirely, please <a href="/x">contact support</a>. </p>`,
      checks: [['#hooks', "You haven't created any webhooks yet"], ['#post', "Webhooks can allow notifications to external services when certain events happen. When you receive new sponsors OR existing sponsors make changes to their sponsorships, you'll receive a <code>POST</code> request to each of the URLs you provide."],
        ['#patreon', 'Connect a Patreon account for <strong>@{user}</strong> to give credit on GitHub to those sponsoring the linked Patreon account via Patreon.', { user: 'octocat' }], ['#stripe', 'Stripe Connect accounts'], ['#state', 'Active'],
        ['#only', "You can't delete @{user}'s only active Stripe Connect account.", { user: 'octocat' }], ['#edit', 'Edit in Stripe Connect account settings'], ['#unpublish', 'Unpublish profile'], ['#bank', 'Edit your bank information'],
        ['#disable', 'To disable your GitHub Sponsors account entirely, please <a>contact support</a>.']]
    },
    {
      name: 'スポンサーのダッシュボード以外にある、同じ文字の名前', url: `${REPO}`,
      body: `<div role="menu"><a role="menuitemradio" id="w0">identity</a><a role="menuitemradio" id="w1">Select</a><a role="menuitemradio" id="w2">Amount</a><a role="menuitemradio" id="w3">Start</a><a role="menuitemradio" id="w4">One time</a><a role="menuitemradio" id="w5">one-time</a><a role="menuitemradio" id="w6">(custom)</a><a role="menuitemradio" id="w7">Recognition</a><a role="menuitemradio" id="w8">Project work</a><a role="menuitemradio" id="w9">All-time</a></div>`,
      checks: [], keeps: [['#w0', 'identity'], ['#w1', 'Select'], ['#w2', 'Amount'], ['#w3', 'Start'], ['#w4', 'One time'], ['#w5', 'one-time'], ['#w6', '(custom)'], ['#w7', 'Recognition'], ['#w8', 'Project work'], ['#w9', 'All-time']]
    },
    {
      name: 'PRの状態のカード（CIの実行中・失敗）', url: `${REPO}/pull/1`,
      body: `<div class="CondensedForYouContainer__x"><ul><li><div id="counts" data-testid="for-you-item-subtext">3 in progress, 1 queued, 1 successful checks.</div><div id="expected" data-testid="for-you-item-subtext">1 expected check.</div><div id="expected2" data-testid="for-you-item-subtext">1 queued, 2 expected checks.</div><div id="counts2" data-testid="for-you-item-subtext">1,234 skipped, 1 frobnicated checks.</div><span role="tooltip" id="blocked">Merging is blocked due to pending merge requirements</span></li></ul><span id="outside">3 in progress, 1 queued, 1 successful checks.</span><div class="MiniStatusGrid___x"><section aria-label="Merge status" class="MiniStatusWrapper__x"><section class="MiniStatus__x" data-testid="mini-status">
          <button><span id="toggle">Collapse comments</span></button><button aria-label="1 failing. Expand checks" id="failing">1 failing</button>
          <div data-testid="multicolor-progress"><span class="sr-only" id="total" aria-label="15 of 16 checks successful or skipped. 8 successful checks, 7 skipped checks, 1 optional failing check"></span><span aria-label="x"><span id="bar">8 successful checks</span></span></div>
          <button id="pending">2 workflow approvals pending, 3 required pending</button><p class="sr-only" id="blocking">1 unresolved comment</p><span id="unknown">3 pending, 2 frobnicated</span></section></section>
        <section class="StatusDrawer__x"><div class="checksContainer__x"><button aria-label="Collapse 1 in progress check group" id="group"><span id="head">1 in progress check</span></button><h3 class="sr-only" id="list">in progress checks</h3>
          <ul aria-label="in progress checks"><li aria-label="Test in progress"><div><h4><a id="linked" href="/octo-org/demo/actions/runs/1/job/2"><span>Test</span></a></h4><span class="titleDescription__x"><span id="started">Started </span><relative-time>now</relative-time> <span id="about">— This check has started...</span></span></div></li>
          <li aria-label="Queued queued"><div><h4><span id="plain">Queued</span></h4><span class="titleDescription__x"><span id="queued">Queued</span><span id="waiting">— Waiting for status to be reported</span><span id="waiting2">— Waiting to run this check...</span></span></div></li>
          <li aria-label="x"><h4><span id="named">Release</span></h4><span class="titleDescription__x"><span id="success">Successful in 45s</span><span id="success2">Failing after 12m</span><span id="app">— Release</span><span id="combined">3 pending, Release</span></span></li></ul></div>
          <div class="ScrollRegion__x"><h3><button>1<span id="other">other unresolved</span></button></h3><ul><li><a href="/octo-org/demo/pull/1#discussion_r1"><span>Copilot</span><span id="excerpt">Approved</span></a></li></ul></div>
          <ul><li class="reviewerRow__x"><a href="/Release"><span id="reviewer">Release</span></a><span id="review">approved</span><span class="indicators__x"><span id="note">octocat approved these changes</span><span id="bot">github-actions[bot] left review comments</span><span id="notbot">github-actions[app] left review comments</span><span id="owner">octocat is a code owner</span></span></li></ul></section>
        <div class="BlockedSectionMessage__x"><div id="push">You're not authorized to push to this branch. Visit <a href="https://docs.github.com/x">https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches</a> for more information.</div></div></div></div>`,
      checks: [['#toggle', 'Collapse comments'], ['#failing', '{count} failing', { count: 1 }], ['#bar', '{count} successful checks', { count: 8 }], ['#blocking', '1 unresolved comment'], ['#head', '1 in progress check'], ['#list', 'in progress checks'],
        ['#started', 'Started'], ['#about', '— This check has started...'], ['#queued', 'Queued'], ['#waiting', '— Waiting for status to be reported'], ['#waiting2', '— Waiting to run this check...'], ['#blocked', 'Merging is blocked due to pending merge requirements'], ['#success', 'Successful in {count}s', { count: 45 }], ['#success2', 'Failing after {count}m', { count: 12 }],
        ['#other', 'other unresolved'], ['#review', 'approved'], ['#note', '{user} approved these changes', { user: 'octocat' }], ['#bot', '{user} left review comments', { user: 'github-actions[bot]' }], ['#owner', '{user} is a code owner', { user: 'octocat' }],
        ['#push', "You're not authorized to push to this branch. Visit <a>https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches</a> for more information."]],
      aria: [['#group', 'Collapse 1 in progress check group']],
      keeps: [['#counts2', '1,234 skipped, 1 frobnicated checks.'], ['#outside', '3 in progress, 1 queued, 1 successful checks.'], ['#notbot', 'github-actions[app] left review comments'], ['#linked', 'Test'], ['#plain', 'Queued'], ['#named', 'Release'], ['#app', '— Release'], ['#excerpt', 'Approved'], ['#reviewer', 'Release'], ['#unknown', '3 pending, 2 frobnicated'], ['#combined', '3 pending, Release']],
      extra: (dict, code) => {
        const [comma, period] = { ja: ['、', '。'], 'zh-CN': ['，', '。'], 'zh-TW': ['，', '。'] }[code] || [', ', '. '];
        const t = (key, count, count2) => dict[key].replaceAll('{count}', count).replaceAll('{count2}', count2);
        const aria = (id) => page.document.querySelector(id).getAttribute('aria-label');
        assert.equal(page.text('#expected'), dict['1 expected check'] + period.trim());
        assert.equal(page.text('#expected2'), [dict['1 queued check'], t('{count} expected checks', 2)].join(comma) + period.trim());
        assert.equal(page.text('#counts'), [t('{count} in progress checks', 3), dict['1 queued check'], dict['1 successful check']].join(comma) + period.trim());
        assert.equal(aria('#failing'), t('{count} failing', 1) + period + dict['Expand checks']);
        assert.equal(page.text('#pending'), t('{count} workflow approvals pending', 2) + comma + t('{count} required pending', 3));
        assert.equal(aria('#total'), t('{count} of {count2} checks successful or skipped', 15, 16) + period +
          [t('{count} successful checks', 8), t('{count} skipped checks', 7), dict['1 optional failing check']].join(comma));
      }
    },
    {
      name: 'PRの状態のカードにある、辞書の語と同じチェック名・説明・ユーザー名', url: `${REPO}/pull/1`,
      body: `<div class="CondensedForYouContainer__x"><section class="StatusDrawer__x"><div class="checksContainer__x"><ul>
          <li id="row1" aria-label="1 pending"><h4><span>1</span></h4><span class="titleDescription__x"><span id="d1">— optional</span><span id="d2">— <!-- -->optional</span><span id="d3">— Waiting to run this check...</span></span></li>
          <li><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d5">Queued</span> <span id="d6">— <span>Release</span></span></span></li>
          <li><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d7"><span>Skipped</span></span> — <b id="d8"><span>Skipped</span></b></span><span id="d9">Required</span></li>
          <li><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d10">Failing after 1m — <span>Release</span></span></span></li>
          <li><h4><span>Test</span></h4><span class="titleDescription__x" id="d11">Failing after 1m — <!-- -->Release</span></li>
          <li id="row2" aria-label="Test requested changes"><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d4">Failing after 2m</span></span></li></ul></div>
          <ul><li class="reviewerRow__x"><span class="reviewerName__x" id="team">Release</span><span class="indicators__x"><span id="digits">123 requested changes</span></span></li>
          <li class="reviewerRow__x"><span class="indicators__x"><span id="digit">1 requested changes</span></span></li></ul></section>
        <div id="split" data-testid="for-you-item-subtext">3 in progress, <!-- -->1 successful checks.</div>
        <section data-testid="mini-status"><span id="split2">2 failing, <!-- -->1 pending</span><span id="many">123 requested changes</span><span id="one">1 requested changes</span><span id="pending">1 pending</span><span id="open">1 unresolved</span><span id="still">1 still required</span><span id="required">1 required pending</span></section></div>
        <div class="identity__x"><span class="attribution__y" id="created"><span>Created</span> by <span class="actorLogin__x" id="login">Release</span></span></div>`,
      checks: [['#d3', '— Waiting to run this check...'], ['#d4', 'Failing after {count}m', { count: 2 }], ['#d5', 'Queued'], ['#d7', 'Skipped'], ['#d9', 'Required'], ['#digits', '{user} requested changes', { user: '123' }], ['#digit', '{user} requested changes', { user: '1' }],
        ['#many', '{count} requested changes', { count: 123 }], ['#one', '1 requested changes'], ['#pending', '1 pending'], ['#open', '1 unresolved'], ['#still', '1 still required'], ['#required', '1 required pending']],
      keeps: [['#d1', '— optional'], ['#d2', '— optional'], ['#d6', '— Release'], ['#d8', 'Skipped'], ['#d10', 'Failing after 1m — Release'], ['#d11', 'Failing after 1m — Release'], ['#team', 'Release'], ['#login', 'Release']],
      extra: (dict, code) => {
        const [comma, period] = { ja: ['、', '。'], 'zh-CN': ['，', '。'], 'zh-TW': ['，', '。'] }[code] || [', ', '.'];
        const count = (key, value) => dict[key].replace('{count}', value);
        assert.equal(page.text('#split'), `${count('{count} in progress checks', 3)}${comma}${dict['1 successful check']}${period}`);
        assert.equal(page.text('#split2'), `${count('{count} failing', 2)}${comma}${dict['1 pending']}`);
        assert.equal(page.document.querySelector('#row1').getAttribute('aria-label'), '1 pending');
        assert.equal(page.document.querySelector('#row2').getAttribute('aria-label'), 'Test requested changes');
        assert.equal(flat(page.text('#created')), flat(`${dict['Created by']}Release`));
      }
    },
    {
      name: 'PRの見出しと説明欄', url: `${REPO}/pull/1`,
      body: `<div class="actorGroup__x"><span class="attribution__x"><a class="text-bold" href="/Release" id="author">Release</a><span id="opened"> opened <relative-time>now</relative-time></span><span><span id="merged"> and merged </span><relative-time>now</relative-time></span></span></div>
        <div class="identity__x"><span class="attribution__y" id="created"><span>Created</span> by <span class="actorLogin__x">octocat</span> <relative-time>now</relative-time></span></div>
        <div class="identity__x"><span class="attribution__y" id="edited"><span>Last edited</span> by <span class="actorLogin__x">octocat</span> <relative-time>now</relative-time></span></div>
        <div class="body__x"><div><div class="fgColor-muted text-italic" id="nodesc">No description provided.</div></div></div>
        <p class="emptyDescription__x" id="empty">Artifacts shared with this pull request will be available in this section. <a href="https://docs.github.com/x">Learn how to create your first artifact</a>.</p><span class="skipLinkContainer__x"><a class="skipLink__x" id="skip" href="#x">Skip comments</a></span>`,
      checks: [['#nodesc', 'No description provided.'], ['#merged', 'and merged'], ['#skip', 'Skip comments']], keeps: [['#author', 'Release']],
      extra: (dict) => {
        const text = (id) => flat(page.text(id));
        assert.equal(text('#opened'), flat(`${dict.opened}now`));
        assert.equal(text('#created'), flat(`${dict['Created by']}octocatnow`));
        assert.equal(text('#edited'), flat(`${dict['Last edited by']}octocatnow`));
        assert.ok(text('#empty').startsWith(flat(dict['Artifacts shared with this pull request will be available in this section.'])));
      }
    },
    {
      name: 'PRのレビュー・コメントの送信ボタン', url: `${REPO}/pull/1`,
      body: `<button><span><span class="submitTextFull__x" id="full">Submit <!-- -->comments</span><span class="submitTextShort__x" id="short">Comments</span></span></button><button><span id="review">Submit <!-- -->review</span></button><span id="await" aria-label="Awaiting requested review from octocat"></span>
        <div role="dialog"><h1 id="title">Finish your comments</h1><label><span id="approve">Only users with explicit access to this repository may approve pull requests</span></label><button><span><div class="d-flex" id="send">Submit comments</div></span></button></div>`,
      prepare: (document) => {
        // ログイン直後の画面では、間にコメントのない別々のテキストノードになる
        document.querySelector('#send').replaceChildren('Submit ', 'comments');
      },
      checks: [['#full', 'Submit comments'], ['#short', 'Comments'], ['#review', 'Submit review'], ['#title', 'Finish your comments'], ['#send', 'Submit comments'],
        ['#approve', 'Only users with explicit access to this repository may approve pull requests']],
      aria: [['#await', 'Awaiting requested review from {user}', { user: 'octocat' }]]
    },
    {
      name: 'PRの右の欄の操作と、上部のツールチップ', url: `${REPO}/pull/1`,
      body: `<ul><li><button id="archive"><span class="prc-ActionList-ItemLabel-x">Archive <!-- -->pull request</span></button></li><li><button id="unarchive"><span class="prc-ActionList-ItemLabel-x">Unarchive <!-- -->pull request</span></button></li></ul>
        <div class="actions__x"><span class="prc-TooltipV2-Tooltip-x" id="wait">Waiting for checks to finish. Click to view details in the merge panel.</span><span class="prc-TooltipV2-Tooltip-x" id="loading">Loading merge status</span><span class="prc-TooltipV2-Tooltip-x" id="run">Waiting for required checks to run. Click to view details in the merge panel.</span><span class="prc-TooltipV2-Tooltip-x" id="ready">Ready to merge when you are. Click to view details in the merge panel.</span></div>
        <div class="editMetadata__x"><span class="prc-TooltipV2-Tooltip-x" id="edit">Edit description</span></div><span class="sortNoticeAnchor__x"><span class="prc-TooltipV2-Tooltip-x" id="sort">Sort comments: Newest</span></span>
        <div class="branch__x"><span class="prc-TooltipV2-Tooltip-x" id="branch">Release</span></div>
        <span class="branchWithButton__x"><a href="/octo-org/demo/tree/Release" id="head">Release</a><span class="prc-TooltipV2-Tooltip-x" id="update">Update branch</span><span class="prc-TooltipV2-Tooltip-x" id="head2">Release</span><span class="prc-TooltipV2-Tooltip-x" id="head3"> Update\u3000branch </span>
          <span class="prc-TooltipV2-Tooltip-x" id="head4">Pull&nbsp;requests</span><span class="prc-TooltipV2-Tooltip-x" id="head5">Update\u3000<!-- -->branch</span></span><button id="rebase"><span class="prc-Button-Label-x">Rebase branch</span></button>`,
      checks: [['#archive', 'Archive pull request'], ['#unarchive', 'Unarchive pull request'], ['#wait', 'Waiting for checks to finish. Click to view details in the merge panel.'],
        ['#run', 'Waiting for required checks to run. Click to view details in the merge panel.'], ['#ready', 'Ready to merge when you are. Click to view details in the merge panel.'], ['#edit', 'Edit description'], ['#sort', 'Sort comments: Newest'],
        ['#loading', 'Loading merge status'], ['#update', 'Update branch'], ['#rebase', 'Rebase branch']],
      keeps: [['#branch', 'Release'], ['#head', 'Release'], ['#head2', 'Release'], ['#head3', 'Update\u3000branch'], ['#head4', 'Pull\u00a0requests'], ['#head5', 'Update\u3000branch']]
    },
    {
      name: 'PRの作成画面', url: `${REPO}/compare/main...topic?expand=1`,
      body: `<div class="text-small color-fg-muted mt-3"><svg></svg><span id="rules"> Remember, contributions to this repository should follow its <a class="Link--inTextBlock" href="/octo-org/demo/blob/main/CONTRIBUTING.md">contributing guidelines</a>. </span></div>
        <markdown-toolbar><tool-tip class="sr-only" id="bold">Bold</tool-tip></markdown-toolbar>
        <div class="discussion-sidebar-item"><div class="js-issue-sidebar-form"><details><summary>x</summary><details-menu><span class="select-menu-title" id="request">Request up to 15 reviewers</span><div class="warning" id="limit"> You can only select 15 reviewers. </div></details-menu></details><span class="css-truncate" id="none"> No reviews—at least 0 approving reviews are required. </span></div></div>
        <div class="discussion-sidebar-item js-discussion-sidebar-item"><div class="js-issue-sidebar-form"><div class="js-issue-labels" id="labels"> None yet </div></div></div>
        <div class="discussion-sidebar-item js-discussion-sidebar-item"><div class="js-issue-sidebar-form"><div class="js-issue-labels"><a class="IssueLabel" id="label" href="/octo-org/demo/labels/Release"><span>Release</span></a></div><a class="assignee" id="assignee" href="/Release"><span>Release</span></a></div></div>
        <div class="discussion-sidebar-item"><div class="js-issue-sidebar-form"> No milestone </div><p id="closing"> Use <a class="Link--inTextBlock" href="https://docs.github.com/x">Closing keywords</a> in the description to automatically close issues </p></div>
        <div class="discussion-sidebar-item"><div class="text-bold mb-2" id="help">Helpful resources</div><ul class="list-style-none"><li><a id="conduct" href="/octo-org/demo/blob/main/CODE_OF_CONDUCT.md">Code of conduct</a></li></ul></div>
        <ul class="d-block list-style-none"><li class="flex-1 text-left"><span class="text-emphasized"> 1 </span><span class="color-fg-muted" id="commit">commit</span></li><li class="flex-1"><span class="color-fg-muted" id="files">files changed</span></li></ul>
        <div class="TimelineItem-body"><h3 id="date">Commits on Dec 24, 2026</h3><p class="mb-1"><a class="Link--primary" id="title" href="/octo-org/demo/commit/abc123">commit</a></p><div class="f6 color-fg-muted" id="by"><a class="commit-author user-mention" href="/octo-org/demo/commits?author=x">Release</a> committed <relative-time>now</relative-time></div></div>
        <div class="toc-diff-stats" id="stats"> Showing <button class="btn-link"> 1 changed file </button> with <strong>3 additions</strong> and <strong>1 deletion</strong>. </div>`,
      checks: [['#rules', 'Remember, contributions to this repository should follow its <a>contributing guidelines</a>.'], ['#bold', 'Bold'], ['#request', 'Request up to {count} reviewers', { count: 15 }], ['#limit', 'You can only select {count} reviewers.', { count: 15 }],
        ['#none', 'No reviews—at least {count} approving reviews are required.', { count: 0 }], ['#labels', 'None yet'], ['#closing', 'Use <a>Closing keywords</a> in the description to automatically close issues'], ['#help', 'Helpful resources'], ['#conduct', 'Code of conduct'],
        ['#commit', 'commit'], ['#files', 'files changed'], ['#date', 'Commits on {date}', { date: 'Dec 24, 2026' }], ['#stats', 'Showing <button>1 changed file</button> with <strong>{count} additions</strong> and <strong>1 deletion</strong>.', { count: 3 }]],
      keeps: [['#label', 'Release'], ['#assignee', 'Release'], ['#title', 'commit']],
      extra: (dict) => {
        assert.equal(page.document.querySelector('#by').childNodes[1].nodeValue.trim(), dict.committed);
        assert.equal(page.document.querySelector('#by a').textContent, 'Release');
      }
    },
    {
      name: 'PRの画面以外にある、状態の語と同じ文字の名前', url: `${REPO}`,
      body: `<div role="menu"><a role="menuitemradio" id="p0">approved</a><a role="menuitemradio" id="p1">requested changes</a><a role="menuitemradio" id="p2">merge conflicts</a><a role="menuitemradio" id="p3">Started</a><a role="menuitemradio" id="p4">Queued</a><a role="menuitemradio" id="p5">Expected</a><a role="menuitemradio" id="p6">commit</a><a role="menuitemradio" id="p7">commits</a><a role="menuitemradio" id="p8">contributors</a><a role="menuitemradio" id="p9">committed</a><a role="menuitemradio" id="p10">opened</a></div>`,
      checks: [], keeps: [['#p0', 'approved'], ['#p1', 'requested changes'], ['#p2', 'merge conflicts'], ['#p3', 'Started'], ['#p4', 'Queued'], ['#p5', 'Expected'], ['#p6', 'commit'], ['#p7', 'commits'], ['#p8', 'contributors'], ['#p9', 'committed'], ['#p10', 'opened']]
    },
    {
      name: '個人のスポンサーシップログ', url: `${GH}/settings/sponsors-log`,
      body: `<div class="Subhead"><h2>Sponsorship log</h2><div class="Subhead-description" id="lead">New sponsorships, changes, and cancellations</div></div>
        <details><summary class="btn-sm btn" role="button"><i>Period:</i> <span id="period">All-time</span></summary><div class="SelectMenu-modal"><header class="SelectMenu-header"><h3 class="SelectMenu-title" id="filter"> Filter activity </h3></header>
        <div role="listbox">${['day', 'week', 'month', 'year'].map((unit) => `<a class="SelectMenu-item" role="option" href="/x" id="${unit}"><svg></svg> Past ${unit}</a>`).join('')}</div></div></details>
        <div class="blankslate"><h2 class="blankslate-heading" id="none"> No sponsorship activity in this time period </h2><p class="blankslate-description" id="about"> This is where you can review activity from your sponsorships. </p></div>
        <h3><a href="/All-time" id="sponsor">All-time</a></h3><p class="color-fg-muted border-top" id="dashboard"> You can see activity for sponsorships you receive in your <a class="Link--inTextBlock" href="/x">Sponsors dashboard</a>. </p>`,
      checks: [['#lead', 'New sponsorships, changes, and cancellations'], ['#period', 'All-time'], ['#filter', 'Filter activity'],
        ...['day', 'week', 'month', 'year'].map((unit) => [`#${unit}`, `Past ${unit}`]), ['#none', 'No sponsorship activity in this time period'],
        ['#about', 'This is where you can review activity from your sponsorships.'], ['#dashboard', 'You can see activity for sponsorships you receive in your <a>Sponsors dashboard</a>.']],
      keeps: [['#sponsor', 'All-time']]
    },
    {
      name: 'Organizationのスポンサーシップログ', url: `${GH}/organizations/octo-org/settings/sponsors-log`,
      body: `<div class="Subhead"><h2>Sponsorship log</h2><div class="Subhead-description" id="lead">New sponsorships, changes, and cancellations</div></div>
        <details><summary class="btn-sm btn" role="button"><i>Period:</i> <span id="period">All-time</span></summary><div class="SelectMenu-modal"><header class="SelectMenu-header"><h3 class="SelectMenu-title" id="filter"> Filter activity </h3></header>
        <div role="listbox">${['day', 'week', 'month', 'year'].map((unit) => `<a class="SelectMenu-item" role="option" href="/x" id="${unit}"><svg></svg> Past ${unit}</a>`).join('')}</div></div></details>
        <div class="blankslate"><h2 class="blankslate-heading" id="none"> No sponsorship activity in this time period </h2><p class="blankslate-description" id="about"> This is where you can review activity from Star's sponsorships. </p></div>`,
      checks: [['#lead', 'New sponsorships, changes, and cancellations'], ['#period', 'All-time'], ['#filter', 'Filter activity'],
        ...['day', 'week', 'month', 'year'].map((unit) => [`#${unit}`, `Past ${unit}`]), ['#none', 'No sponsorship activity in this time period'],
        ['#about', "This is where you can review activity from {owner}'s sponsorships.", { owner: 'Star' }]]
    },
    {
      name: '個人のパッケージ', url: `${GH}/settings/packages`,
      body: '<div id="deleted-packages-empty"><b id="none">No recoverable packages were found for octocat.</b></div>',
      checks: [['#none', 'No recoverable packages were found for {user}.', { user: 'octocat' }]]
    },
    {
      name: '個人のCodespaces', url: `${GH}/settings/codespaces`,
      body: `<h3 id="selected"> Selected 3 repositories. </h3><h3 id="one"> Selected 1 repository. </h3><p class="note error"><span id="less">Timeout must be 240 minutes or less.</span><span id="more">Timeout must be 5 minutes or more.</span></p>
        <p class="note error"><span id="days">Retention period must be 30 days or less.</span><span id="between">Retention period must be between 0 and 30 days.</span></p>`,
      checks: [['#selected', 'Selected {count} repositories.', { count: 3 }], ['#one', 'Selected 1 repository.'], ['#less', 'Timeout must be {count} minutes or less.', { count: 240 }],
        ['#more', 'Timeout must be {count} minutes or more.', { count: 5 }], ['#days', 'Retention period must be {count} days or less.', { count: 30 }],
        ['#between', 'Retention period must be between {count} and {count2} days.', { count: 0, count2: 30 }]]
    },
    {
      name: 'Billing', url: `${GH}/settings/billing`,
      body: `<p id="reset" class="description__x">Included usage limits reset in 8 days.</p><p id="tomorrow" class="description__x">Included usage limits reset in 1 day.</p>
        <p id="credits" class="subtitle__x">Based on 0 additional AI credits beyond your included usage.</p><p id="credit" class="subtitle__x">Based on 1 additional AI credit beyond your included usage.</p>`,
      checks: [['#reset', 'Included usage limits reset in {count} days.', { count: 8 }], ['#tomorrow', 'Included usage limits reset in 1 day.'],
        ['#credits', 'Based on {count} additional AI credits beyond your included usage.', { count: 0 }], ['#credit', 'Based on 1 additional AI credit beyond your included usage.']]
    },
    {
      name: 'OrganizationのActions', url: `${GH}/organizations/octo-org/settings/actions`,
      body: `<span id="any" class="FormControl-caption"> Any action or reusable workflow defined in a repository within the octo-org organization can be used. </span>
        <span id="match" class="FormControl-caption"> Any action or reusable workflow that matches the specified criteria, plus those defined in a repository within the octo-org organization, can be used. <a href="/x">Learn more about allowing specific actions and reusable workflows to run.</a> </span>
        <span id="approve" class="FormControl-caption">All users that are not a member or owner of the repository and not a member of the octo-org organization will require approval to run workflows.</span>
        ${['versions per image.', 'days for unused version retention.', 'days for maximum version age.'].map((rest, i) => `<span class="prc-FormControl-Caption-GNJPU"><span id="max${i}">${fill(MAXIMUM, { count: 90 })} ${rest}</span></span>`).join('')}
        <p><span id="set">You can set a maximum limit of <strong>400</strong> days.</span></p><p class="note error"><span id="less">Duration must be 400 or less</span><span id="more">Duration must be 1 or more.</span></p>`,
      checks: [['#any', 'Any action or reusable workflow defined in a repository within the {owner} organization can be used.', NWO],
        ['#match', 'Any action or reusable workflow that matches the specified criteria, plus those defined in a repository within the {owner} organization, can be used. <a>Learn more about allowing specific actions and reusable workflows to run.</a>', NWO],
        ['#approve', 'All users that are not a member or owner of the repository and not a member of the {owner} organization will require approval to run workflows.', NWO],
        ...['versions per image.', 'days for unused version retention.', 'days for maximum version age.'].map((rest, i) => [`#max${i}`, `${MAXIMUM} ${rest}`, { count: 90 }]),
        ['#set', 'You can set a maximum limit of <strong>{count}</strong> days.', { count: 400 }], ['#less', 'Duration must be {count} or less', { count: 400 }], ['#more', 'Duration must be {count} or more.', { count: 1 }]]
    },
    {
      name: 'Organizationのプロフィール', url: `${GH}/organizations/octo-org/settings/profile`,
      body: `<p id="type" class="tmp-mt-4">Please type <strong>octo-org</strong> to confirm.</p><p id="delete" class="Banner-title"> Deleting the <strong>octo-org</strong> organization will delete all of its repositories. The <strong>octo-org</strong> username will be unavailable for 90 days. </p>
        <span class="form-checkbox-details"><span id="business" class="note">This business — not <strong>octocat</strong> (your user account), will own and/or control any content posted to the organization</span></span>`,
      checks: [['#type', 'Please type <strong>{owner}</strong> to confirm.', NWO],
        ['#delete', 'Deleting the <strong>{owner}</strong> organization will delete all of its repositories. The <strong>{owner}</strong> username will be unavailable for {count} days.', { ...NWO, count: 90 }],
        ['#business', 'This business — not <strong>{user}</strong> (your user account), will own and/or control any content posted to the organization', { user: 'octocat' }]]
    },
    {
      name: 'メンバー権限', url: `${GH}/organizations/octo-org/settings/member_privileges`,
      body: `<p id="enabled" class="note"> If enabled, all users with read access can create and comment on discussions in octo-org’s repositories. </p>
        ${[['2 members have', '7 repositories'], ['2 members have', '1 repository'], ['1 member has', '7 repositories'], ['1 member has', '1 repository']].map(([members, repositories], i) => `<div id="change${i}" class="Overlay-body"> This may change the permission that the organization’s ${members} on its ${repositories}. <form></form></div>`).join('')}`,
      checks: [['#enabled', 'If enabled, all users with read access can create and comment on discussions in {owner}’s repositories.', NWO],
        ['#change0', 'This may change the permission that the organization’s {count} members have on its {count2} repositories.', { count: 2, count2: 7 }],
        ['#change1', 'This may change the permission that the organization’s {count} members have on its 1 repository.', { count: 2 }],
        ['#change2', 'This may change the permission that the organization’s 1 member has on its {count} repositories.', { count: 7 }],
        ['#change3', 'This may change the permission that the organization’s 1 member has on its 1 repository.']]
    },
    {
      name: 'リポジトリの設定', url: `${REPO}/settings`,
      body: `<dialog id="visibility-menu-dialog-private"><div class="text-center"><p class="text-bold f3 mt-2" id="name">Releases</p><div id="counts" class="mt-2"><svg></svg> 34 stars <svg></svg> 1 watcher </div></div></dialog>
        <dialog id="repo-delete-menu-dialog"><h1 id="delete"> Delete octo-org/demo </h1><div class="text-center"><p class="text-bold f3 mt-2" id="name2">Tool</p><div id="counts2" class="mt-2"><svg></svg> 1 star <svg></svg> 2 watchers </div></div></dialog>
        <p id="rules"> <strong>2 branch protection rules</strong> will be disabled as part of this action </p><p id="rule"> <strong>1 branch protection rule</strong> will be disabled as part of this action </p>`,
      checks: [['#delete', 'Delete {owner}/{repo}', NWO], ['#rules', '<strong>{count} branch protection rules</strong> will be disabled as part of this action', { count: 2 }],
        ['#rule', '<strong>1 branch protection rule</strong> will be disabled as part of this action']],
      keeps: [['#name', 'Releases'], ['#name2', 'Tool']],
      extra: (dict) => {
        assert.equal(flat(page.text('#counts')), flat(fill(dict['{count} stars'], { count: 34 }) + dict['1 watcher']));
        assert.equal(flat(page.text('#counts2')), flat(dict['1 star'] + fill(dict['{count} watchers'], { count: 2 })));
      }
    }
  ];

  async function checkPages(code, addSlash) {
    const dict = bundled(code);
    const expected = (key, values = {}) => {
      assert.ok(Object.hasOwn(dict, key), key);
      return flat(fill(dict[key], values));
    };
    for (const { name, url, body, checks = [], aria = [], keeps = [], extra, prepare } of PAGES) {
      const pageUrl = new URL(url);
      if (addSlash && !pageUrl.pathname.endsWith('/')) pageUrl.pathname += '/';
      page = await loadPage({ url: pageUrl.href, dict, settings: { language: code }, body });
      // HTMLでは作れない、隣り合った別々のテキストノードを足す
      if (prepare) {
        prepare(page.document);
        await page.settle();
      }
      for (const [selector, key, values] of checks) assert.equal(flat(page.text(selector)), expected(key, values), `${name} ${selector}`);
      for (const [selector, key, values] of aria) {
        assert.equal(flat(page.document.querySelector(selector).getAttribute('aria-label')), expected(key, values), `${name} ${selector}`);
      }
      for (const [selector, text] of keeps) assert.equal(page.text(selector).trim(), text, `${name} ${selector}`);
      extra?.(dict, code);
      page.close();
    }
  }

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 件数や名前を残して訳し、ユーザーが付けた名前は訳さない`, () => checkPages(code, false));
  }

  it('URLの末尾にスラッシュがあっても、すべての画面で同じものを訳し、同じ名前を残す', () => checkPages('ja', true));

  // 訳し分けのために別のキーの訳を使う語（「Write」→「Write role」）や、区切りごとにつなぐ文でも、「英語のまま表示する」に
  // した項目は、辞書のキーではなく画面の元の文字のまま表示する
  it('すべての項目を英語のまま表示にすると、どの画面の文字も変わらない', async () => {
    const kept = Object.fromEntries(Object.keys(bundled('ja')).map((key) => [key, key]));
    const snapshot = async (dict, { url, body, prepare }) => {
      page = await loadPage({ url, dict, settings: { language: 'ja' }, body });
      if (prepare) {
        prepare(page.document);
        await page.settle();
      }
      const lines = [...page.document.body.querySelectorAll('*')].map((el) => [
        el.id, el.localName, flat(el.textContent), ...['aria-label', 'placeholder', 'title', 'value', 'data-confirm'].map((name) => flat(el.getAttribute(name) ?? ''))
      ].join('|'));
      page.close();
      return lines;
    };
    for (const target of PAGES) assert.deepEqual(await snapshot(kept, target), await snapshot({}, target), target.name);
  });

  it('リンク先のURLの末尾にスラッシュがあっても、ユーザーが付けた名前は訳さない', async () => {
    const dict = bundled('ja');
    for (const slash of ['', '/']) {
      for (const [name, url, body, text] of [
        ['プロフィールのユーザー名', `${REPO}/issues`, `<h3><a href="/Release${slash}" id="name">Release</a></h3>`, 'Release'],
        ['分かれたユーザー名', `${REPO}/issues`, `<h3><a href="/Release${slash}" id="name"><span>Release</span></a></h3>`, 'Release'],
        ['カテゴリ', `${REPO}/discussions`, `<nav><a href="${REPO}/discussions/categories/load-more${slash}" id="name">Load more</a></nav>`, 'Load more'],
        ['カテゴリの選択', `${REPO}/discussions/new/choose`, `<ul><li><h3 id="name">Load more</h3><a href="${REPO}/discussions/new${slash}?category=load-more">x</a></li></ul>`, 'Load more'],
        ['カテゴリの検索条件', `${REPO}/discussions/1`, `<nav><a href="${REPO}/discussions${slash}?discussions_q=category%3A%22Load+more%22" id="name">Load more</a></nav>`, 'Load more'],
        ['依存元のパッケージ', `${REPO}/network/dependents`, `<div role="menu"><a role="menuitemradio" href="${REPO}/network/dependents${slash}?package_id=x" id="name">Load more</a></div>`, 'Load more'],
        ['イシューテンプレート', `${REPO}/issues/new/choose`, `<nav><a href="${REPO}/issues/new${slash}?template=x.md" id="name">Load more</a></nav>`, 'Load more'],
        ['通知のフィルター', `${GH}/notifications`, `<nav><a class="ActionListContent" href="/notifications${slash}?query=reason%3Aassign" id="name">Load more</a></nav>`, 'Load more']
      ]) {
        page = await loadPage({ url, dict, settings: { language: 'ja' }, body: `${body}<button id="fixed">Load more</button>` });
        assert.equal(page.text('#name'), text, `${name} ${slash}`);
        assert.equal(page.text('#fixed'), dict['Load more'], `${name} ${slash}`);
        page.close();
      }
    }
  });

  it('番号付きの変数にも、アプリ名とブランチ名を使える画面の制限をかける', async () => {
    const dict = { 'Install {app2} now': '{app2} を今すぐインストール', 'to {branch2} then': '次に {branch2} へ', 'Follow {user2} now': '{user2} をフォロー' };
    const body = '<h3 id="app">Install Foo now</h3><h3 id="branch">to main then</h3><h3 id="user">Follow octocat now</h3>';
    for (const [path, app, branch] of [
      ['/octocat/Star/issues', 'Install Foo now', 'to main then'],
      ['/octocat/Star/pulse', 'Install Foo now', '次に main へ'],
      ['/settings/apps/foo', 'Foo を今すぐインストール', 'to main then']
    ]) {
      page = await loadPage({ url: `https://github.com${path}`, dict, settings: { language: 'ja' }, body });
      assert.deepEqual([page.text('#app'), page.text('#branch'), page.text('#user')], [app, branch, 'octocat をフォロー'], path);
      page.close();
    }
  });

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 文言が複数のテキストノードに分かれていても、場所による制限と訳し分けは変わらない`, async () => {
      const dict = bundled(code);
      // 同じ文言を、1つのテキストノードと、Reactのようにコメントで分かれたものとで比べる
      const pair = (id, tag, text) => `<${tag} id="${id}">${text}</${tag}><${tag} id="${id}-split">${text.replace(' ', '<!-- --> ')}</${tag}>`;
      page = await loadPage({
        url: 'https://github.com/settings/profile', dict, settings: { language: code },
        body: `${pair('pushed', 'h3', 'have pushed')}${pair('closed', 'h3', 'closed as')}<header><div class="flash">${pair('flash', 'button', 'Dismiss alert')}</div>${pair('alert', 'button', 'Dismiss alert')}</header>`
      });
      for (const [id, text] of [['pushed', 'have pushed'], ['closed', 'closed as'], ['flash', dict.Dismiss], ['alert', dict['Dismiss alert']]]) {
        assert.equal(page.text(`#${id}`), text, id);
        assert.equal(page.text(`#${id}-split`), text, `${id}-split`);
      }
    });

    it(`${code}: ユーザー名は、複数のテキストノードや内側の要素に分かれていても訳さず、リンクの説明は訳す`, async () => {
      const dict = bundled(code);
      page = await loadPage({
        url: 'https://github.com/octocat/Star/issues', dict, settings: { language: code },
        body: `<h3><a class="name" href="/Release">Re<!-- -->lease</a></h3><h3><a class="name" href="/Release"><span>Release</span></a></h3>
          <a class="name" data-testid="author-filter-link" href="?q=x"><span>Release</span></a><a class="name" data-testid="author-filter-link" href="?q=x">Re<!-- -->lease</a>
          <button class="name assigneeFilterButton__x">Re<!-- -->lease</button>
          <button data-testid="author-filter-link" id="described"><span class="sr-only">Filter by <!-- -->author </span>Re<!-- -->lease</button>
          <h3><a id="other" href="/octocat/Star/releases">Release</a></h3>`
      });
      for (const [i, el] of [...page.document.querySelectorAll('.name')].entries()) assert.equal(el.textContent, 'Release', String(i));
      assert.equal(flat(page.text('#described')), flat(`${dict['Filter by author']}Release`));
      assert.equal(page.text('#other'), dict.Release);
    });

    it(`${code}: 翻訳済みの要素やテキストを移動すると、移動先に合わせて訳し直すか、原文に戻す`, async () => {
      const dict = bundled(code);
      page = await loadPage({
        url: 'https://github.com/octocat/Star/pulse', dict, settings: { language: code },
        body: `<header><div class="flash" id="flash"></div><button id="one">Dismiss alert</button><button id="split">Dismiss<!-- --> alert</button></header>
          <p class="text__x" id="summary"><span id="pushed">have pushed</span><span id="pushed-split">have<!-- --> pushed</span></p><h3 id="heading"></h3>
          <h3 id="release">Release</h3><h3><a id="user" href="/Release"></a></h3>
          <nav><ul id="list"><li id="first">Projects</li><li id="second">Create <!-- -->issue</li></ul></nav><div id="outside"></div>`
      });
      const $ = (id) => page.document.getElementById(id);
      assert.deepEqual(['one', 'split', 'pushed', 'pushed-split', 'release'].map((id) => $(id).textContent),
        [dict['Dismiss alert'], dict['Dismiss alert'], dict['have pushed'], dict['have pushed'], dict.Release]);

      $('flash').append($('one'), $('split'));
      $('heading').append($('pushed'), $('pushed-split'));
      $('user').append($('release').firstChild);
      $('list').append($('first'));
      await page.settle();
      assert.deepEqual(['one', 'split', 'pushed', 'pushed-split', 'user'].map((id) => $(id).textContent),
        [dict.Dismiss, dict.Dismiss, 'have pushed', 'have pushed', 'Release']);
      // 同じ場所の中で並び替えただけなら、訳は変わらない
      assert.deepEqual([$('first').textContent, $('second').textContent], [dict.Projects, dict['Create issue']]);

      // 元の場所に戻せば、もう一度訳す。翻訳の対象にならない場所へ移したものは原文に戻す
      $('summary').append($('pushed'), $('pushed-split'));
      $('outside').append($('first').firstChild, $('second').firstChild);
      await page.settle();
      assert.deepEqual([$('pushed').textContent, $('pushed-split').textContent], [dict['have pushed'], dict['have pushed']]);
      assert.equal($('outside').textContent, 'ProjectsCreate ');
    });

    it(`${code}: 名前の途中まで訳したあとに残りが描画されたら、原文に戻す`, async () => {
      const dict = bundled(code);
      page = await loadPage({
        url: 'https://github.com/octocat/Star/issues', dict, settings: { language: code },
        body: '<h3><a id="single" href="/Releases">Release</a></h3><h3><a id="split" href="/Releases">Re<!-- -->lease</a></h3><h3><a id="page" href="/octocat/Star/releases">Release</a></h3><h3><a id="nested" href="/Releases"><span>Re<!-- -->lease</span></a></h3><h3><a id="nestedPage" href="/octocat/Star/releases"><span>Re<!-- -->lease</span></a></h3>'
      });
      const $ = (id) => page.document.getElementById(id);
      assert.equal(page.text('#single'), dict.Release);
      assert.equal(page.text('#nested'), dict.Release);
      for (const id of ['single', 'split', 'page', 'nested']) $(id).append('s');
      // 残りが、それ自身も翻訳の対象になる要素で追加された場合
      const parts = ['<strong>Notes</strong>', '<span aria-label="x">Notes</span>', '<strong><em>No</em>tes</strong>'].map((html) => {
        const heading = page.document.createElement('h3');
        heading.innerHTML = '<a href="/ReleaseNotes">Release</a>';
        $('page').parentElement.after(heading);
        return [heading.firstChild, html];
      });
      await page.settle();
      for (const [link, html] of parts) {
        assert.equal(link.textContent, dict.Release);
        link.insertAdjacentHTML('beforeend', html);
      }
      await page.settle();
      assert.equal(page.text('#single'), 'Releases');
      assert.equal(page.text('#split'), 'Releases');
      assert.equal(page.text('#nested'), 'Releases');
      assert.equal(page.text('#nestedPage'), dict.Release);
      for (const [link, html] of parts) assert.equal(link.textContent, 'ReleaseNotes', html);
      assert.equal(page.text('#page'), dict.Releases);
    });

    it(`${code}: 要素を移動すると、aria-labelなどの属性も移動先に合わせて訳し直すか、原文に戻す`, async () => {
      const dict = bundled(code);
      page = await loadPage({
        url: 'https://github.com/octocat/Star/issues', dict, settings: { language: code },
        body: `<header><div class="flash" id="flash"></div><div class="markdown-body" id="body"></div>
          <span id="group"><button id="one" aria-label="Dismiss alert" data-confirm="Dismiss alert">Dismiss alert</button><input id="input" type="button" value="Dismiss alert"></span>
          <button id="label" aria-label="Dismiss alert"></button><button id="changed" aria-label="Dismiss alert"></button></header>`
      });
      const $ = (id) => page.document.getElementById(id);
      const values = () => [$('one').textContent, $('one').getAttribute('aria-label'), $('one').getAttribute('data-confirm'), $('input').value];
      assert.deepEqual(values(), Array(4).fill(dict['Dismiss alert']));
      $('flash').append($('group'));
      $('body').append($('label'));
      // ページ側が書き換えた値は、古い原文に戻さない
      $('changed').setAttribute('aria-label', 'octocat');
      $('flash').append($('changed'));
      await page.settle();
      assert.deepEqual(values(), Array(4).fill(dict.Dismiss));
      assert.equal($('label').getAttribute('aria-label'), 'Dismiss alert');
      assert.equal($('changed').getAttribute('aria-label'), 'octocat');
      $('body').after($('group'), $('label'));
      await page.settle();
      assert.deepEqual([...values(), $('label').getAttribute('aria-label')], Array(5).fill(dict['Dismiss alert']));
    });

    it(`${code}: 一覧の行に作成者や日付が後から追加されたり消えたりしたら、隣の語も訳し直すか、原文に戻す`, async () => {
      const dict = bundled(code);
      const shown = (ids) => ids.map((id) => page.text(`#${id}`).trim());
      page = await loadPage({
        url: 'https://github.com/octocat/Star/issues', dict, settings: { language: code },
        body: `<div><span id="row"> · <span id="by">by </span><span id="closed">was closed</span></span><span id="reason" data-testid="state-reason"> · Duplicate</span></div>
          <div><span id="row2"><span id="merged"> was merged </span></span></div>`
      });
      const words = ['by', 'closed', 'reason', 'merged'];
      const originals = ['by', 'was closed', '· Duplicate', 'was merged'];
      assert.deepEqual(shown(words), originals);
      const authors = ['row', 'row2'].map((id) => {
        const author = page.document.createElement('button');
        author.setAttribute('data-testid', 'author-filter-link');
        author.textContent = 'Release';
        page.document.getElementById(id).firstElementChild.after(author);
        return author;
      });
      await page.settle();
      assert.deepEqual(shown(words), originals.map((key) => dict[key]));
      assert.deepEqual(authors.map((el) => el.textContent), ['Release', 'Release']);
      authors.forEach((el) => el.remove());
      await page.settle();
      assert.deepEqual(shown(words), originals);
      page.close();

      // 作成者の段ごと追加されたり消えたりしても、外にあるクローズの理由を引き直す
      page = await loadPage({
        url: 'https://github.com/octocat/Star/issues', dict, settings: { language: code },
        body: '<div><span>demo#2</span><span id="reason" data-testid="state-reason"> · Duplicate</span></div>'
      });
      const line = page.document.createElement('span');
      line.innerHTML = '<span id="by">by </span><button data-testid="author-filter-link">Release</button><span id="closed"> was closed</span>';
      page.document.getElementById('reason').before(line);
      await page.settle();
      assert.deepEqual(shown(['by', 'closed', 'reason']), [dict.by, dict['was closed'], dict['· Duplicate']]);
      line.remove();
      await page.settle();
      assert.deepEqual(shown(['reason']), ['· Duplicate']);
      // 作成者と段が同時に消えると、処理する時点で段の中に作成者がいない
      page.document.getElementById('reason').before(line);
      await page.settle();
      assert.deepEqual(shown(['reason']), [dict['· Duplicate']]);
      line.querySelector('button').remove();
      line.remove();
      await page.settle();
      assert.deepEqual(shown(['reason']), ['· Duplicate']);
      page.close();

      page = await loadPage({
        url: 'https://github.com/octocat/Star/discussions', dict, settings: { language: code },
        body: '<div class="text-small color-fg-muted" id="row"><a href="/Release">Release</a> asked <span id="in"> in </span><span id="state">· Answered</span></div>'
      });
      const row = page.document.getElementById('row');
      const verb = () => row.querySelector('a').nextSibling.nodeValue.trim();
      assert.deepEqual([verb(), ...shown(['in', 'state'])], ['asked', 'in', '· Answered']);
      const time = page.document.createElement('relative-time');
      page.document.getElementById('in').before(time);
      await page.settle();
      assert.deepEqual([verb(), ...shown(['in', 'state'])], [dict.asked, dict['Category:'], dict['· Answered']]);
      time.remove();
      await page.settle();
      assert.deepEqual([verb(), ...shown(['in', 'state'])], ['asked', 'in', '· Answered']);
      assert.equal(row.querySelector('a').textContent, 'Release');
    });

    it(`${code}: 「オーナー名/リポジトリ名」に分かれた名前は、固定の文言と一致しても、後から続きが足されても訳さない`, async () => {
      const dict = bundled(code);
      page = await loadPage({
        url: 'https://github.com/settings/profile', dict, settings: { language: code },
        body: '<h3 id="name">Import<!-- -->/<!-- -->Export</h3><h3 id="fixed">Import/Export</h3><h3 id="later">Projects</h3>'
      });
      assert.equal(page.text('#name'), 'Import/Export');
      assert.equal(page.text('#fixed'), dict['Import/Export']);
      assert.equal(page.text('#later'), dict.Projects);
      page.document.querySelector('#later').append('/', 'Star');
      await page.settle();
      assert.equal(page.text('#later'), 'Projects/Star');
    });

    it(`${code}: パルスのブランチ名は、Gitで使える記号を含んでいても文ごと訳し、一部だけを訳さない`, async () => {
      const dict = bundled(code);
      const branches = ['main', 'feature/{id}', 'feature/<id>', 'feature/<a>'];
      page = await loadPage({
        url: 'https://github.com/octocat/Star/pulse', dict, settings: { language: code },
        body: `<p class="text__x">${branches.map((_, i) => `<span id="on${i}"></span>`).join('')}</p>`
      });
      branches.forEach((branch, i) => page.document.querySelector(`#on${i}`).append('On ', branch, ', '));
      await page.settle();
      const shown = (i) => page.text(`#on${i}`).replace(/\s+/g, '');
      for (const i of [0, 1, 2]) assert.equal(shown(i), dict['On {branch},'].replace('{branch}', branches[i]).replace(/\s+/g, ''));
      // 文の中のタグと同じ文字列を含む名前は区別できないので、文ごと原文のまま残す
      assert.equal(shown(3), 'Onfeature/<a>,');
    });
  }

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: 公開プロフィールの設定で、バッジの説明と固定の選択肢を訳し、メールアドレスと送信値は変えない`, async () => {
      const dict = bundled(code);
      page = await loadPage({
        url: 'https://github.com/settings/profile', dict, settings: { language: code },
        body: `<div><h1 id="settings-header"><a>Releases</a></h1><div><p id="account">Your personal account</p></div></div>
          <div class="form-checkbox"><span class="note" id="badge">
            This will display the
            <span title="Label: Pro" class="Label Label--purple text-uppercase">
  Pro
</span>
            badge on your public profile page.
          </span></div>
          <select id="user_profile_email"><option value="" id="email">Select a verified email to display</option><option value="Releases" id="address">Releases</option></select>
          <select id="user_profile_pronouns_select"><option value="" id="none">Don't specify</option><option value="Custom" id="custom">Custom</option></select>
          <select id="user_profile_spoken_language_preference_code"><option value="" id="any">No Preference</option></select>
          <form><input type="submit" name="commit" id="commit" value="Save Trending settings" data-disable-with="Save Trending settings"></form>`
      });
      assert.equal(flat(page.text('#account')), flat(dict['Your personal account']));
      assert.equal(flat(page.text('#badge')), flat(dict['This will display the <span>Pro</span> badge on your public profile page.']));
      for (const [id, key] of [['email', 'Select a verified email to display'], ['none', "Don't specify"], ['custom', 'Custom'], ['any', 'No Preference']]) {
        assert.equal(page.text(`#${id}`), dict[key], id);
      }
      assert.equal(page.document.querySelector('#custom').value, 'Custom');
      assert.equal(page.text('#address'), 'Releases');
      // nameを持つ送信ボタンは、表示している文字がそのまま送られるため訳さない
      assert.equal(page.document.querySelector('#commit').value, 'Save Trending settings');
    });

    it(`${code}: 返信テンプレートの設定で、固定の文を訳し、登録済みのタイトルと本文は訳さない`, async () => {
      const dict = bundled(code);
      page = await loadPage({
        url: 'https://github.com/settings/replies', dict, settings: { language: code },
        body: `<turbo-frame id="settings-frame"><p id="intro">Saved replies are re-usable text snippets that you can use throughout GitHub comment fields. Saved replies can save you time if you’re often typing similar responses. <a href="https://docs.github.com/x">Learn more about working with saved replies</a>.</p>
          <div class="js-saved-reply-container"><div class="listgroup js-saved-reply-list"><div><a href="/settings/replies/1/edit" id="link"><strong id="title">Releases</strong> <span id="body">Settings</span></a><button id="delete"><span>Delete</span></button></div></div>
          <div class="js-saved-reply-empty-container" id="empty"> No saved replies yet. </div></div>
          <h2 id="heading">Add a saved reply</h2>
          <form><label id="label">Saved reply title</label><input id="field" type="text" placeholder="Add a short title to your reply">
          <p class="CommentBox-placeholder" id="hint">Add your saved reply</p><div class="comment-form-error" id="error"> There was an error creating your SavedReply. </div>
          <div class="js-preview-body markdown-body"><p dir="auto" id="preview">Nothing to preview</p></div>
          <div class="js-preview-body markdown-body"><p id="nothing">Nothing to preview</p></div>
          <button type="submit"><span class="Button-label" id="add">Add saved reply</span></button></form></turbo-frame>`
      });
      const intro = Object.keys(dict).find((key) => key.startsWith('Saved replies are re-usable'));
      for (const [id, key] of [
        ['intro', intro], ['empty', 'No saved replies yet.'], ['heading', 'Add a saved reply'], ['label', 'Saved reply title'],
        ['hint', 'Add your saved reply'], ['error', 'There was an error creating your SavedReply.'], ['add', 'Add saved reply'], ['nothing', 'Nothing to preview'], ['delete', 'Delete']
      ]) assert.equal(flat(page.text(`#${id}`)), flat(dict[key]), id);
      assert.equal(page.document.querySelector('#field').placeholder, dict['Add a short title to your reply']);
      for (const [id, text] of [['title', 'Releases'], ['body', 'Settings'], ['preview', 'Nothing to preview']]) assert.equal(page.text(`#${id}`), text, id);
    });
  }

  it('PRのチェックの説明は、「—」が後から追加されたり消えたりしても、アプリが書いた文言だけを原文のまま残す', async () => {
    const dict = { Release: 'リリース', 'Merge branch': 'ブランチをマージ', Queued: '待機中', 'Failing after {count}m': '{count}分後に失敗' };
    const row = (id, html) => `<li><h4>Test</h4><span class="titleDescription__x" id="${id}">${html}</span></li>`;
    page = await loadPage({
      url: `${REPO}/pull/1`, dict,
      body: `<div class="CondensedForYouContainer__x"><div class="checksContainer__x"><ul>
        ${row('a', '<span>Queued</span><span class="name">Release</span>')}
        ${row('b', '<span class="state">Queued</span> <span class="name">Merge <!-- -->branch</span>')}
        ${row('c', '<span>Queued</span><span class="dash"> — </span><span class="name">Release</span>')}
        </ul></div></div>`
    });
    const text = (selector) => page.document.querySelector(selector).textContent;
    assert.equal(text('#a'), '待機中リリース');
    assert.equal(text('#b'), '待機中 ブランチをマージ');
    assert.equal(text('#c'), '待機中 — Release');
    // 要素の追加、文字だけの書き換え、要素の削除
    page.document.querySelector('#a .name').before(' — ');
    page.document.querySelector('#b .state').firstChild.nodeValue = 'Failing after 1m — ';
    page.document.querySelector('#c .dash').remove();
    await page.settle();
    assert.equal(text('#a'), '待機中 — Release');
    assert.equal(text('#b'), 'Failing after 1m —  Merge branch');
    assert.equal(text('#c'), '待機中リリース');
    page.document.querySelector('#b .state').firstChild.nodeValue = 'Failing after 1m';
    await page.settle();
    assert.equal(text('#b'), '1分後に失敗 ブランチをマージ');
  });

  it('PRのチェックの状態は、説明が同じ文字や、状態の一部と同じ文字でも訳す', async () => {
    const box = (id, html) => `<li><h4>Test</h4><span class="titleDescription__x" id="${id}">${html}</span></li>`;
    page = await loadPage({
      url: `${REPO}/pull/1`, dict: { Skipped: 'スキップ', Skip: 'スキップする', Release: 'リリース' },
      body: `<div class="CondensedForYouContainer__x"><div class="checksContainer__x"><ul>
        ${box('a', 'Skipped<span> — <span>Release</span></span>')}${box('b', 'Skipped<span> — <span>Skipped</span></span>')}
        ${box('c', 'Skipped<span> — <span>Skip</span></span>')}${box('d', 'Skipped<!-- --> — <!-- -->Skipped')}
        ${box('e', '<span>Skipped</span> — <span>Skipped</span>')}</ul></div></div>`
    });
    const texts = ['a', 'b', 'c', 'd', 'e'].map((id) => page.document.querySelector(`#${id}`).textContent);
    assert.deepEqual(texts, ['スキップ — Release', 'スキップ — Skipped', 'スキップ — Skip', 'スキップ — Skipped', 'スキップ — Skipped']);
  });

  it('PRの確認済みのファイル数は、件数だけが書き換わっても訳した表示を保つ', async () => {
    const dict = bundled('ja');
    page = await loadPage({
      url: `${REPO}/pull/1/changes`, dict, settings: { language: 'ja' },
      body: `<div class="file-controls__x"><span id="viewed" class="ProgressContainer__x"><span id="count">0</span> / <span>53</span> <span class="ViewedText__x">viewed</span></span></div>`
    });
    assert.equal(page.text('#viewed'), '0 / 53 確認済み');
    // Reactは、件数のテキストノードだけを書き換える
    page.document.querySelector('#count').firstChild.nodeValue = '1';
    await page.settle();
    assert.equal(page.text('#viewed'), '1 / 53 確認済み');
  });

  it('カレンダーの月を変えたり、曜日の一部だけが描き直されたりしても、年月と曜日を訳す', async () => {
    const dict = bundled('ja');
    const days = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    page = await loadPage({
      url: `${REPO}/milestones/new`, dict, settings: { language: 'ja' },
      body: `<div role="dialog"><span class="title__x" id="month">December 2026</span><div role="grid"><div role="row">${days.map((day) => `<div role="columnheader">${day}</div>`).join('')}</div></div></div>`
    });
    const headers = [...page.document.querySelectorAll('[role="columnheader"]')];
    const expected = days.map((day) => dict[day]);
    assert.deepEqual(headers.map((el) => el.textContent), expected);
    page.document.querySelector('#month').firstChild.nodeValue = 'January 2027';
    headers[2].textContent = 'Tu';
    await page.settle();
    assert.equal(page.text('#month'), fill(dict['January {count}'], { count: 2027 }));
    assert.deepEqual(headers.map((el) => el.textContent), expected);
  });

  it('候補のアバターが後から付いたり消えたりしても、名前は訳さず、固定の選択肢は訳す', async () => {
    const dict = bundled('ja');
    const option = '<ul role="listbox"><li role="option" id="option"><span class="visual"></span><span class="ActionListItem-label" id="name">Star</span></li></ul>';
    page = await loadPage({ url: `${REPO}/settings/access`, dict, settings: { language: 'ja' }, body: `<dialog open role="dialog" id="add-access-dialog-user-dialog">${option}</dialog>` });
    assert.equal(page.text('#name'), dict.Star);
    const visual = page.document.querySelector('.visual');
    visual.innerHTML = '<img class="avatar" src="data:,">';
    await page.settle();
    assert.equal(page.text('#name'), 'Star');
    visual.firstChild.className = 'icon';
    await page.settle();
    assert.equal(page.text('#name'), dict.Star);
    visual.firstChild.className = 'avatar';
    await page.settle();
    assert.equal(page.text('#name'), 'Star');
    visual.textContent = '';
    await page.settle();
    assert.equal(page.text('#name'), dict.Star);
  });

  it('最近pushしたブランチの案内は、比較ボタンが後から追加されても、時間だけが書き換わっても訳す', async () => {
    const dict = bundled('ja');
    const expected = (count) => flat(`Release${fill(dict['had recent pushes {count} minutes ago'], { count })}`);
    for (const [path, flash, box] of [['', 'RecentlyTouchedBranches-module_x_Flash', 'RecentlyTouchedBranches-module_x_Box'], ['/pulls', 'Flash__x', 'Box__x']]) {
      page = await loadPage({
        url: `${REPO}${path}`, dict, settings: { language: 'ja' },
        body: `<div class="prc-Flash-Flash-x ${flash}" id="flash"><div class="${box}" id="push"><a class="text-bold" href="/octo-org/demo/tree/Release">Release</a> had recent pushes 2 minutes ago</div></div>`
      });
      assert.equal(flat(page.text('#push')), expected(2));
      page.document.querySelector('#flash').insertAdjacentHTML('beforeend', '<a data-component="LinkButton" id="compare" href="/octo-org/demo/compare/Release?expand=1"><span>Compare &amp; pull request</span></a>');
      await page.settle();
      assert.equal(page.text('#compare'), dict['Compare & pull request']);
      page.document.querySelector('#push').lastChild.nodeValue = ' had recent pushes 3 minutes ago';
      await page.settle();
      assert.equal(flat(page.text('#push')), expected(3));
      page.close();
    }
  });

  it('隣の文字で訳が決まる語は、隣だけが書き換わっても引き直す', async () => {
    const dict = bundled('ja');
    const kept = { 'userDict:ja:Last edited by': { t: null, base: dict['Last edited by'] } };
    const author = '<div class="identity__x"><span class="attribution__y" id="row"><span id="verb">Created</span> by <span class="actorLogin__x">octocat</span></span></div>';
    for (const [settings, edited] of [[{}, `${dict['Last edited by']}octocat`], [kept, 'Last edited by octocat']]) {
      page = await loadPage({ url: `${REPO}/pull/1`, dict, settings: { language: 'ja', ...settings }, body: author });
      const verb = page.document.querySelector('#verb').firstChild;
      for (const [text, expected] of [[null, `${dict['Created by']}octocat`], ['Last edited', edited], ['Created', `${dict['Created by']}octocat`]]) {
        if (text) verb.nodeValue = text;
        await page.settle();
        assert.equal(flat(page.text('#row')), flat(expected));
      }
      page.close();
    }
    // 履歴の「in」は、クローズしたPRへのリンクがあるかで、使う訳が変わる
    page = await loadPage({
      url: `${REPO}/issues/1`, dict, settings: { language: 'ja' },
      body: '<div class="timelineBodyContent__x"><span id="in">in</span> <span id="target"><a href="/orgs/octo-org/projects/1">Release</a></span></div>'
    });
    assert.equal(page.text('#in'), dict['Project:']);
    page.document.querySelector('#target').innerHTML = '<a class="closerLink__x" href="/octo-org/demo/pull/3">#3</a>';
    await page.settle();
    assert.equal(page.text('#in'), dict['Closed by:']);
  });

  it('イシューのフィールドの値を選び直しても、未選択の表示だけを訳し、同じ名前の選択肢は原文のまま残す', async () => {
    const dict = bundled('ja');
    const placeholder = 'Choose an option';
    page = await loadPage({
      url: `${REPO}/issues/8`, dict, settings: { language: 'ja' },
      body: `<div data-testid="sticky-sidebar"><button><span class="IssueFieldItem-module_x_issueFieldLabel">Priority</span><span id="value" class="IssueFieldItem-module_x_issueFieldValueText">${placeholder}</span></button></div>`
    });
    const value = page.document.querySelector('#value');
    // GitHubの画面では、未選択なら文字を直接、選択済みならトークンの部品を入れる。Reactは、クラスの変更と
    // 中身の入れ替えを同じ更新で行う
    const select = (name) => {
      value.className = `IssueFieldItem-module_x_issueFieldValueText${name ? ' IssueFieldItem-module_x_hasValue' : ''}`;
      value.textContent = '';
      if (name) value.innerHTML = `<span class="prc-Token-x"><span class="IssueFieldSingleSelectValueToken-module_x_tokenText">${name}</span></span>`;
      else value.textContent = placeholder;
    };
    assert.equal(page.text('#value'), dict[placeholder]);
    for (const name of [placeholder, null, 'Release', null]) {
      select(name);
      await page.settle();
      assert.equal(page.text('#value'), name ?? dict[placeholder]);
    }
  });

  it('イシューの文字のフィールドに、未入力のときの文言と同じ文字を入力しても、値は原文のまま残す', async () => {
    const empty = 'IssueFieldItem-module_x_issueFieldValueText';
    for (const code of ['ja', 'zh-CN', 'zh-TW', 'ko', 'es', 'de', 'fr', 'pt-BR', 'ru', 'uk']) {
      const dict = bundled(code);
      page = await loadPage({
        url: `${REPO}/issues/8`, dict, settings: { language: code },
        body: `<div data-testid="sticky-sidebar"><button><span id="value" class="${empty}">Enter text…</span></button></div>`
      });
      const value = page.document.querySelector('#value');
      const translated = dict['Enter text…'];
      assert.equal(page.text('#value'), translated, code);
      // 表示する文字が同じなので、Reactは文字を書き換えず、クラスだけを変える
      for (const [className, expected] of [[`${empty} IssueFieldItem-module_x_hasValue`, 'Enter text…'], [empty, translated]]) {
        value.className = className;
        await page.settle();
        assert.equal(page.text('#value'), expected, code);
      }
      page.close();
    }
  });

  it('「open」「closed」「followers」は、対象の場所以外では訳さない', async () => {
    const dict = bundled('ja');
    page = await loadPage({
      url: `${REPO}/issues`, dict, settings: { language: 'ja' },
      body: ['open', 'closed', 'followers', 'following', 'viewed'].map((word) => `<h3 id="${word}"><span>3</span> ${word}</h3>`).join('')
    });
    for (const word of ['open', 'closed', 'followers', 'following', 'viewed']) assert.equal(page.text(`#${word}`), `3 ${word}`);
  });
});
