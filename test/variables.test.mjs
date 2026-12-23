// {user}などの変数入りのキーで、名前を含む文を訳す処理のテスト
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { variableErrors } from '../scripts/variables.mjs';
import { loadPage, readRepoFile } from './helpers.mjs';

const ADMIN_URL = 'https://github.com/settings/admin';
const bundled = (code) => JSON.parse(readRepoFile(`dictionaries/${code}.json`).replace(/^\s*\/\/.*$/gm, '')).translations;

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
        return translation.replace(/<\/?[a-z]+>/g, '').replaceAll('{user}', 'octocat').replaceAll('{user2}', 'hubot').replace(/\s+/g, '');
      };
      assert.equal(shown('#patreon'), expected('Connect a Patreon account for'));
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
      const expected = (start, email) => Object.entries(dict).find(([key]) => key.startsWith(start) && key.includes('{email}'))[1]
        .replace(/<\/?[a-z]+>/g, '').replace('{email}', email);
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
    assert.equal(page.text('#pw'), t.replace(/<\/?[a-z]+>/g, ''));
  });

  for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
    it(`${code}: パスワードの条件を文全体で訳し、条件ごとの色分けのあとも保つ`, async () => {
      const dict = bundled(code);
      const translation = Object.entries(dict).find(([key]) => key.startsWith("Make sure it's <span>at least 15"))[1];
      const parts = [...translation.matchAll(/<span>([^<]*)<\/span>/g)].map((match) => match[1]);
      page = await loadPage({ url: SECURITY_URL, dict, settings: { language: code }, body: PASSWORD });
      const check = () => {
        assert.equal(page.text('#pw'), translation.replace(/<\/?[a-z]+>/g, ''));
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
  const plainText = (html) => html.replace(/<\/?[a-z]+>/g, '');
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
      assert.equal(squash(page.text('#chars')), squash(plainText(t('Enable <a>GitHub shortcuts'))));
      assert.equal(squash(page.text('#hover')), squash(fill(plainText(t('Enable previewing link content')), ['option up', '⌥', '↑'])));
      assert.equal(squash(page.text('#paste')), squash(fill(plainText(t('Select if URLs should be formatted')), ['control shift and V', 'Ctrl', 'Shift', 'V'])));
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
  const plain = (html) => html.replace(/<\/?[a-z]+>/g, '').replace(/\s+/g, '');
  const check = (dict, sources, fill = (text) => text) => sources.forEach((key, i) => {
    assert.ok(dict[key], key);
    assert.equal(plain(page.text(`#t${i}`)), plain(fill(dict[key])), key);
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
      assert.equal(plain(page.text('#badge')), plain(dict['Built-in Office plugins for the GitHub Copilot app'] + dict.Preview));
      assert.equal(plain(page.text('#show')), plain(dict[keyOf(dict, 'Enable Copilot for all GitHub features')] + dict[keyOf(dict, 'When disabled, Copilot will be hidden')]));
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
  const flat = (text) => text.replace(/<\/?[a-z]+>/g, '').replace(/\s+/g, '');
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
  const flat = (text) => text.replace(/<\/?[a-z]+>/g, '').replace(/\s+/g, '');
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
      const flat = (text) => text.replace(/<\/?[a-z]+>/g, '').replace(/\s+/g, '');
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
