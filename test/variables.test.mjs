// {user}などの変数入りのキーで、名前を含む文を訳す処理のテスト
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import { variableErrors } from '../scripts/variables.mjs';
import { GH, PAGES, PAGE_TEST_PARTS, REPO, bundled, checkPages, toModuleClasses, closePage, fill, flat } from './bundled-pages.mjs';
import { loadPage, readRepoFile, stripTags } from './helpers.mjs';

const ADMIN_URL = 'https://github.com/settings/admin';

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

// 変数入りのキーは、文が固定の語で始まり、固定の語で終わるときだけ正規表現で照合する（shared.jsのfixedEdgesOf）
describe('変数入りのキーの絞り込み', () => {
  const VALUES = {
    user: 'octocat', owner: 'octo-org', repo: 'demo', email: 'octocat@example.com', phone: '+1 555-0100', key: 'Enter',
    category: 'Q&A', app: 'Demo App', team: 'Core Team', token: 'deploy token', branch: 'feature/x', date: 'Jan 23, 2027', count: '1,234'
  };
  const sample = (key) => fill(key, new Proxy(VALUES, { get: (values, name) => values[String(name).replace(/[2-9]$/, '')] }));

  it('同梱辞書の変数入りのキーは、どれも値を入れた文に一致する', async () => {
    page = await loadPage({ url: ADMIN_URL, body: '' });
    const { findTranslation } = page.window.GitHubUITranslator;
    const keys = Object.keys(bundled('ja')).filter((key) => /\{\w+\}/.test(key));
    assert.ok(keys.length > 300);
    const missed = keys.filter((key) => {
      const text = sample(key);
      // 固定の部分に、ページ側の改行やインデントが入っていても一致する
      return [text, sample(key.replaceAll(' ', '\n  '))].some((raw) => findTranslation({ [key]: '訳' }, text, raw)?.dictKey !== key);
    });
    assert.deepEqual(missed, []);
  });

  // 辞書全体から引くときは、文の最初と最後の文字でキーを絞り込む（shared.jsのvariableKeyCandidates）。
  // キーを1つずつ、辞書の順に照合したときと同じキーが選ばれることを確かめる
  it('最初と最後の文字で絞り込んでも、辞書の順で最初に一致するキーを使う', async () => {
    page = await loadPage({ url: ADMIN_URL, body: '' });
    const { findTranslation } = page.window.GitHubUITranslator;
    const keys = Object.keys(bundled('ja')).filter((key) => /\{\w+\}/.test(key));
    const all = Object.fromEntries(keys.map((key) => [key, '訳']));
    const singles = keys.map((key) => ({ [key]: '訳' }));
    const firstMatch = (text) => singles.map((dict) => findTranslation(dict, text)?.dictKey).find(Boolean) ?? null;
    // どのキーの固定の語にもない文字で始まる・終わる文や、一致しない文も調べる
    const texts = keys.map(sample).flatMap((text) => [text, `${text}。`, `絵${text}`, `😀 ${text} 😀`]);
    const different = texts.filter((text) => (findTranslation(all, text)?.dictKey ?? null) !== firstMatch(text));
    assert.deepEqual(different, []);
    assert.equal(findTranslation(all, ' '), null);
    // 同じ文に複数のキーが一致するとき
    assert.equal(findTranslation({ '{user} joined': '1', '{repo} joined': '2' }, 'octocat joined').dictKey, '{user} joined');
    assert.equal(findTranslation({ '{repo} joined': '2', '{user} joined': '1' }, 'octocat joined').dictKey, '{repo} joined');
  });

  it('固定の語がないキーや、記号だけのキーにも一致する', async () => {
    page = await loadPage({ url: ADMIN_URL, body: '' });
    const { findTranslation } = page.window.GitHubUITranslator;
    assert.equal(findTranslation({ '{count}': '{count} 件' }, '12').translation, '12 件');
    assert.equal(findTranslation({ '{owner}/{repo}': '{repo}（{owner}）' }, 'octo-org/demo').translation, 'demo（octo-org）');
    assert.equal(findTranslation({ '{count} comments': '{count} 件のコメント' }, '12 commits'), null);
    // 先頭と末尾の固定の部分が、変数と空白で区切られていないとき
    assert.equal(findTranslation({ '@{user} (you)!': '@{user}（自分）' }, '@octocat (you)!').translation, '@octocat（自分）');
    assert.equal(findTranslation({ '@{user} (you)!': '@{user}（自分）' }, 'octocat (you)!'), null);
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

// 言語ごとの各画面の確認は、pages-<番号>.test.mjsにある
describe('件数や名前を含む一覧・ボタン・設定の文', () => {
  afterEach(closePage);

  it('言語ごとの確認を、分割した数だけのファイルですべて実行する', () => {
    const files = fs.readdirSync(new URL('.', import.meta.url)).filter((name) => /^pages-\d+\.test\.mjs$/.test(name)).sort();
    assert.deepEqual(files, Array.from({ length: PAGE_TEST_PARTS }, (_, i) => `pages-${i + 1}.test.mjs`));
    files.forEach((name, i) => assert.match(readRepoFile(`test/${name}`), new RegExp(`^describePages\\(${i + 1}\\);$`, 'm')));
  });

  it('URLの末尾にスラッシュがあっても、すべての画面で同じものを訳し、同じ名前を残す', () => checkPages('ja', true));

  it('クラス名の書き方が変わっても、すべての画面で同じものを訳し、同じ名前を残す', () => checkPages('ja', false, toModuleClasses));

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

  it('チェックの一覧を開いている間に状態が変わっても、状態と件数だけを訳し、チェック名とアプリの説明は訳さない', async () => {
    const dict = bundled('ja');
    page = await loadPage({ url: `${REPO}/commits/main/`, dict, settings: { language: 'ja' }, body: '<main></main><div id="portal"></div>' });
    const portal = page.document.querySelector('#portal');
    portal.innerHTML = '<div role="dialog" class="CheckStatusDialog-module_x_Dialog"><h1 id="title">Loading...</h1></div>';
    await page.settle();
    assert.equal(page.text('#title'), dict['Loading...']);
    portal.firstChild.innerHTML = `<h1 id="title"><span>Some checks haven’t completed yet</span></h1><h2 id="summary" class="prc-Dialog-Subtitle-x">1 in progress and 1 successful checks</h2><ul><li data-testid="check-run-item">
      <span id="run"><span id="name">Release</span> <span id="state">In progress</span><span id="about"> - <span>This check has started...</span></span></span></li></ul>`;
    await page.settle();
    assert.equal(page.text('#title'), dict['Some checks haven’t completed yet']);
    assert.equal(page.text('#run'), `Release ${dict['In progress']} - ${dict['This check has started...']}`);
    // 完了すると、件数・状態・説明が書き換わる
    page.document.querySelector('#title span').firstChild.nodeValue = 'All checks have passed';
    page.document.querySelector('#summary').firstChild.nodeValue = '2 successful checks';
    page.document.querySelector('#name').firstChild.nodeValue = 'Details';
    page.document.querySelector('#state').replaceWith('Successful in 2m');
    page.document.querySelector('#about span').replaceWith('Release');
    await page.settle();
    assert.equal(page.text('#title'), dict['All checks have passed']);
    assert.equal(page.text('#summary'), dict['{count} successful checks'].replace('{count}', 2));
    assert.equal(page.text('#run'), `Details ${dict['Successful in {count}m'].replace('{count}', 2)} - Release`);
  });

  it('チェックの一覧の説明は、「-」やチェック名が後から追加されたり消えたりしても、アプリが書いた文言だけを原文のまま残す', async () => {
    const dict = bundled('ja');
    const row = (id, html) => `<li data-testid="check-run-item"><span id="${id}">${html}</span></li>`;
    page = await loadPage({
      url: `${REPO}/commits/main/`, dict, settings: { language: 'ja' },
      body: `<div role="dialog"><ul>${row('a', '<span>build </span><span>Pending</span><span class="about"> <span>Queued</span></span>')}
        ${row('b', '<span>build </span><span>Pending</span><span class="about"> - <span>Queued</span></span>')}
        ${row('c', '<span>Queued</span>')}${row('d', '<span>build </span>Successful in 2m<span class="about"> Success</span>')}</ul></div>`
    });
    const $ = (selector) => page.document.querySelector(selector);
    const text = (id) => $(`#${id}`).textContent;
    assert.equal(text('a'), `build ${dict.pending} ${dict.Queued}`);
    assert.equal(text('b'), `build ${dict.pending} - Queued`);
    $('#a .about').prepend(' -');
    $('#b .about').firstChild.remove();
    $('#c').prepend(Object.assign(page.document.createElement('span'), { textContent: 'Release ' }));
    $('#d .about').firstChild.nodeValue = ' - Success';
    await page.settle();
    assert.equal(text('a'), `build ${dict.pending} - Queued`);
    assert.equal(text('b'), `build ${dict.pending}${dict.Queued}`);
    assert.equal(text('c'), `Release ${dict.Queued}`);
    assert.equal(text('d'), `build ${dict['Successful in {count}m'].replace('{count}', 2)} - Success`);
  });

  it('チェックの一覧の固定の説明は、「-」と同じテキストノードにあっても、分かれていても訳す', async () => {
    const dict = bundled('ja');
    const fixed = ['This check has started...', 'Waiting to run this check...', 'Waiting for status to be reported', 'No new alerts in code changed by this pull request'];
    const shapes = [(t) => ` - ${t}`, (t) => ` <!-- -->- <!-- -->${t}`, (t) => ` - <span>${t}</span>`, (t) => `<span> - ${t}</span>`,
      (t) => ` - ${t.replace(' ', ' <!-- -->')}`, (t) => ` - <span>${t.replace(' ', ' <!-- -->')}</span>`];
    page = await loadPage({
      url: `${REPO}/commits/main/`, dict, settings: { language: 'ja' },
      body: `<div role="dialog"><ul>${[...fixed, 'Queued'].flatMap((t) => shapes.map((shape) =>
        `<li data-testid="check-run-item"><span class="run"><span>build </span><span>Pending</span><span>${shape(t)}</span></span></li>`)).join('')}</ul></div>`
    });
    const texts = () => [...page.document.querySelectorAll('.run')].map((el) => el.textContent);
    const expected = [...fixed.map((t) => dict[t]), 'Queued'].flatMap((t) => shapes.map(() => `build ${dict.pending} - ${t}`));
    assert.deepEqual(texts(), expected);
    // アプリの説明の一部だけが固定の文と同じでも、その部分だけを訳さない
    const list = page.document.querySelector('ul');
    const partial = ['Note: <!-- -->This check has started...', '<span>This check has started...</span> by Release', 'This check has started...<!-- --> Queued'];
    list.insertAdjacentHTML('beforeend', partial.map((t) =>
      `<li data-testid="check-run-item"><span class="partial"><span>build </span><span>Pending</span><span> - ${t}</span></span></li>`).join(''));
    await page.settle();
    assert.deepEqual([...page.document.querySelectorAll('.partial')].map((el) => el.textContent),
      ['Note: This check has started...', 'This check has started... by Release', 'This check has started... Queued'].map((t) => `build ${dict.pending} - ${t}`));
    // 訳したあとにアプリの説明へ変わったら、原文のまま残す
    const boxes = [...page.document.querySelectorAll('.run > :last-child')];
    boxes[0].firstChild.nodeValue = ' - Release';
    // Reactは、分かれたテキストノードのうち説明のノードだけを書き換える
    boxes[1].lastChild.nodeValue = 'Release';
    boxes[2].lastChild.firstChild.nodeValue = 'Release';
    await page.settle();
    assert.deepEqual(texts().slice(0, 3).map((text) => text.replace(/\s+/g, ' ')), Array(3).fill(`build ${dict.pending} - Release`));
    // 固定の文に戻ったら、また訳す
    boxes[1].lastChild.nodeValue = fixed[1];
    await page.settle();
    assert.equal(texts()[1].replace(/\s+/g, ' '), `build ${dict.pending} - ${dict[fixed[1]]}`);
  });

  it('リリースの編集画面で、タグを選んだり見出しの名前が変わったりしても、名前は訳さず、選択を外すとまた訳す', async () => {
    const dict = bundled('ja');
    page = await loadPage({
      url: `${REPO}/releases/edit/v1`, dict, settings: { language: 'ja' },
      body: `<h1 class="Subhead-heading"><strong id="title">Edit v1</strong></h1>
        <button aria-label="Tag: Select tag"><span class="fgColor-muted">Tag:</span><span id="tag"> <!-- -->Select tag</span></button>`
    });
    const tag = page.document.querySelector('#tag');
    const select = async (name) => {
      // Reactは、同じ更新でaria-labelと、名前のテキストノードだけを書き換える
      page.document.querySelector('button').setAttribute('aria-label', `Tag: ${name}`);
      tag.lastChild.nodeValue = name;
      await page.settle();
      return tag.textContent.trim();
    };
    assert.equal(page.text('#title'), `${dict['Edit release:']} v1`);
    assert.equal(tag.textContent.trim(), dict['Select tag']);
    assert.equal(await select('Release'), 'Release');
    assert.equal(await select('Select tag'), dict['Select tag']);
    page.document.querySelector('#title').firstChild.nodeValue = 'Edit Release';
    await page.settle();
    assert.equal(page.text('#title'), `${dict['Edit release:']} Release`);
  });

  it('リリースの見出しと添付ファイルの削除のツールチップは、名前の空白を変えずに訳す', async () => {
    const dict = bundled('ja');
    const names = ['A  B', 'a　b.zip', 'a\u00a0b', '　v1　', ' v1', 'A\tB'];
    page = await loadPage({
      url: `${REPO}/releases/edit/v1`, dict, settings: { language: 'ja' },
      body: `<h1 class="Subhead-heading">${names.map((name) => `<strong>Edit ${name}</strong>`).join('')}<strong id="edges">\n  Edit A  B\n  </strong></h1>
        <ul><li class="js-release-file">${names.map((name) => `<tool-tip>Remove attached binary ${name}</tool-tip>`).join('')}</li></ul>`
    });
    const texts = (selector) => [...page.document.querySelectorAll(selector)].map((el) => el.textContent);
    assert.deepEqual(texts('strong:not(#edges)'), names.map((name) => `${dict['Edit release:']} ${name}`));
    assert.deepEqual(texts('tool-tip'), names.map((name) => `${dict['Remove attached binary:']} ${name}`));
    // HTMLの字下げの改行は、名前に含めない
    assert.equal(texts('#edges')[0].trim(), `${dict['Edit release:']} A  B`);
  });

  // Reactは、リンクの中の「23 commits」と「 ahead of」を別々のテキストノードにする
  const branchSentence = (parts, name, tag = 'a') => {
    const inner = parts.map(([count, word]) => `<${tag} href="/octo-org/demo/compare/main...Release">${count}<!---->${word}</${tag}>`).join(' and ');
    return `<span>This branch is<!----> ${inner} <span class="prc-BranchName-BranchName-x" data-component="BranchName">${name}</span>.</span>`;
  };

  it('ブランチの進み・遅れの案内を、すべての言語で、件数とブランチ名を残して訳す', async () => {
    const ahead = (count) => [count === '1' ? '1 commit' : `${count} commits`, ' ahead of'];
    const behind = (count) => [count === '1' ? '1 commit' : `${count} commits`, ' behind'];
    const forms = [
      ['This branch is <a>{count} commits ahead of</a> and <a>{count2} commits behind</a> <span>{branch}</span>.', [ahead('23'), behind('52,315')], { count: '23', count2: '52,315' }],
      ['This branch is <a>1 commit ahead of</a> and <a>{count} commits behind</a> <span>{branch}</span>.', [ahead('1'), behind('4')], { count: '4' }],
      ['This branch is <a>{count} commits ahead of</a> and <a>1 commit behind</a> <span>{branch}</span>.', [ahead('2'), behind('1')], { count: '2' }],
      ['This branch is <a>1 commit ahead of</a> and <a>1 commit behind</a> <span>{branch}</span>.', [ahead('1'), behind('1')], {}],
      ['This branch is <a>{count} commits ahead of</a> <span>{branch}</span>.', [ahead('2')], { count: '2' }],
      ['This branch is <a>1 commit ahead of</a> <span>{branch}</span>.', [ahead('1')], {}],
      ['This branch is <a>{count} commits behind</a> <span>{branch}</span>.', [behind('2')], { count: '2' }],
      ['This branch is <a>1 commit behind</a> <span>{branch}</span>.', [behind('1')], {}]
    ];
    const name = '<span class="prc-BranchName-BranchName-x" data-component="BranchName">Release</span>';
    // フォークでは、ブランチ名の前に元のリポジトリの名前が付く
    const names = ['Release', 'octocat/Star:feature/Code', 'octocat:main'];
    for (const { code: language } of JSON.parse(readRepoFile('languages.json')).languages) {
      const dict = bundled(language);
      page = await loadPage({
        url: `${REPO}/tree/Release`, dict, settings: { language },
        body: names.flatMap((branch) => forms.map(([, parts]) => `<div data-testid="branch-info-bar" class="sentence">${branchSentence(parts, branch)}</div>`)).join('') +
          `<div data-testid="branch-info-bar" id="same"><span>This branch is up to date with ${name}.</span><div><button id="contribute">Contribute</button></div></div>
          <div data-component="ActionMenu.Overlay" id="none"><h2><span>This branch is not ahead of the upstream ${name}.</span></h2><span><p>No new commits yet. Enjoy your day!</p></span></div>
          <div data-component="ActionMenu.Overlay" id="some"><h2 class="sentence">${branchSentence([ahead('2')], 'Release', 'span')}</h2><span><p>Open a pull request to contribute your changes upstream.</p></span>
            <a data-component="LinkButton" data-testid="compare-button" href="/octo-org/demo/compare/main...Release">Compare</a><a data-component="LinkButton" data-testid="open-pr-button" href="/octo-org/demo/compare/main...Release?expand=1">Open pull request</a></div>`
      });
      const { document } = page;
      const expected = (key, values) => flat(fill(dict[key], values));
      const shown = (el) => flat(el.textContent);
      const bars = [...document.querySelectorAll('div.sentence > span')];
      names.forEach((branch, i) => forms.forEach(([key, , values], j) =>
        assert.equal(shown(bars[i * forms.length + j]), expected(key, { ...values, branch }), `${language}: ${key}`)));
      assert.deepEqual([...new Set([...document.querySelectorAll('[data-component="BranchName"]')].map((el) => el.textContent))].sort(), [...names].sort());
      assert.equal(shown(document.querySelector('#same > span')), expected('This branch is up to date with <span>{branch}</span>.', { branch: 'Release' }));
      assert.equal(shown(document.querySelector('#none h2')), expected('This branch is not ahead of the upstream <span>{branch}</span>.', { branch: 'Release' }));
      assert.equal(shown(document.querySelector('#some h2')), expected('This branch is <span>{count} commits ahead of</span> <span>{branch}</span>.', { count: '2', branch: 'Release' }));
      for (const [selector, key] of [['#contribute', 'Contribute'], ['#none p', 'No new commits yet. Enjoy your day!'], ['#some p', 'Open a pull request to contribute your changes upstream.'],
        ['[data-testid="compare-button"]', 'Compare'], ['[data-testid="open-pr-button"]', 'Open pull request']]) assert.equal(page.text(selector), dict[key], `${language}: ${key}`);
      page.close();
    }
  });

  it('ブランチの案内は、件数やブランチ名が書き換わると訳し直し、知らない文と名前は原文のまま残す', async () => {
    const dict = bundled('ja');
    page = await loadPage({
      url: `${REPO}/tree/Release`, dict, settings: { language: 'ja' },
      body: `<div data-testid="branch-info-bar" class="sentence" id="bar">${branchSentence([['23 commits', ' ahead of'], ['4 commits', ' behind']], 'Release')}</div>
        <div data-testid="branch-info-bar" class="sentence" id="other"><span>This branch is somewhere near <a href="/x">1 commit</a> <span data-component="BranchName">Release</span>.</span></div>
        <div data-testid="other-bar" class="sentence" id="outside">${branchSentence([['2 commits', ' ahead of']], 'Release')}</div>`
    });
    const { document } = page;
    const text = (selector) => document.querySelector(selector).textContent.replace(/\s+/g, ' ').trim();
    const both = (count, count2, branch) => stripTags(fill(dict['This branch is <a>{count} commits ahead of</a> and <a>{count2} commits behind</a> <span>{branch}</span>.'], { count, count2, branch }));
    assert.equal(text('#bar'), both('23', '4', 'Release'));
    assert.equal(text('#other'), 'This branch is somewhere near 1 commit Release.');
    assert.equal(text('#outside'), 'This branch is 2 commits ahead of Release.');
    // Reactは、変わったテキストノードだけを書き換える
    const [link] = document.querySelectorAll('#bar a');
    link.firstChild.nodeValue = '24 commits';
    await page.settle();
    assert.equal(text('#bar'), both('24', '4', 'Release'));
    document.querySelector('#bar [data-component="BranchName"]').firstChild.nodeValue = 'Star';
    await page.settle();
    assert.equal(text('#bar'), both('24', '4', 'Star'));
    // 知らない文に変わったら、訳した部分も原文に戻す
    link.lastChild.nodeValue = ' away from';
    await page.settle();
    assert.equal(text('#bar'), 'This branch is 24 commits away from and 4 commits behind Star.');
  });

  it('ブランチの案内は、空白だけのテキストノードがどこにあっても訳し、書き換わっても原文の空白に戻す', async () => {
    const dict = bundled('ja');
    const splits = ['23 commits<!----> ahead of', '23 commits<!----> <!---->ahead of', '23<!----> <!---->commits<!----> <!---->ahead<!----> <!---->of', '\n 23 commits<!---->\n<!---->ahead of<!---->\n '];
    const name = '<span data-component="BranchName">Release</span>';
    page = await loadPage({
      url: `${REPO}/tree/Release`, dict, settings: { language: 'ja' },
      body: splits.map((inner) => `<div data-testid="branch-info-bar"><span>This branch is <a href="/x">${inner}</a> ${name}.</span></div>
        <div data-component="ActionMenu.Overlay"><h2><span>This branch is <span>${inner}</span> ${name}.</span></h2></div>`).join('')
    });
    const sentences = [...page.document.querySelectorAll('[data-testid] > span, h2 > span')];
    const shown = () => sentences.map((el) => el.textContent.replace(/\s+/g, ' ').trim());
    const expected = stripTags(fill(dict['This branch is <a>{count} commits ahead of</a> <span>{branch}</span>.'], { count: '23', branch: 'Release' }));
    assert.deepEqual(shown().map((text) => text.replace(/\s/g, '')), sentences.map(() => expected.replace(/\s/g, '')));
    // 知らない文に変わったら、語の間の空白も元に戻す
    for (const el of sentences) el.lastChild.nodeValue = ' now.';
    await page.settle();
    assert.deepEqual(shown(), sentences.map(() => 'This branch is 23 commits ahead of Release now.'));
  });

  it('ブランチの案内ではないメニューの見出しは、今までどおり訳す', async () => {
    const dict = bundled('ja');
    // リポジトリトップの見出しは、もともと翻訳の対象ではない
    for (const path of ['/issues', '/pulls', '/settings']) {
      page = await loadPage({
        url: `${REPO}${path}`, dict, settings: { language: 'ja' },
        body: '<div data-component="ActionMenu.Overlay"><h2><span>Settings</span></h2><h2 id="nested"><span><span>Settings</span></span></h2></div>'
      });
      assert.deepEqual([...page.document.querySelectorAll('h2')].map((el) => el.textContent), [dict.Settings, dict.Settings], path);
      page.close();
    }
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

  describe('以前の形のPR画面の「added 2 commits」', () => {
    const row = (count, word) => `<div class="TimelineItem-body" id="row"><a class="author" href="/Release" data-hovercard-type="user">Release</a> added <span id="count">${count}</span> ${word} <a href="#e">now</a></div>`;
    const load = (code, body, dict = bundled(code)) => loadPage({ url: `${REPO}/pull/1`, dict, settings: { language: code }, body });
    // 件数の前後の空白も訳文のとおりになることを確かめるので、空白は取り除かずに比べる
    const expected = (dict, count) => `Release ${stripTags(fill(dict[count === '1' ? 'added <span>1</span> commit' : 'added {count} commits'], { count }))} now`;

    it('件数や単位があとから変わっても、行全体を訳し直す', async () => {
      for (const code of ['ja', 'zh-CN', 'zh-TW', 'ko', 'es', 'de', 'fr', 'pt-BR', 'ru', 'uk']) {
        const dict = bundled(code);
        page = await load(code, row('', 'commits'));
        const count = page.document.querySelector('#count');
        count.textContent = '2';
        await page.settle();
        assert.equal(page.text('#row'), expected(dict, '2'), code);
        // 件数の文字だけが書き換わる場合と、単位も一緒に変わる場合
        count.firstChild.nodeValue = '15';
        await page.settle();
        assert.equal(page.text('#row'), expected(dict, '15'), code);
        count.firstChild.nodeValue = '1';
        count.nextSibling.nodeValue = ' commit ';
        await page.settle();
        assert.equal(page.text('#row'), expected(dict, '1'), code);
        page.close();
      }
    });

    it('1件の訳文から件数のタグを取り除くと、保存できない', async () => {
      page = await load('ja', row('1', 'commit'));
      const { validateTranslation } = page.window.GitHubUITranslator;
      assert.equal(validateTranslation('added <span>1</span> commit', 'がコミットを一つ追加しました'), 'userDictErrorTags');
      assert.equal(validateTranslation('added <span>1</span> commit', 'がコミットを <span>1</span> つ追加しました'), null);
    });

    it('ユーザー辞書に保存できる訳文は、書いたとおりに表示する', async () => {
      const ONE = 'added <span>1</span> commit';
      const MANY = 'added {count} commits';
      for (const [source, translation, shown] of [
        [MANY, 'が{count}件を追加（計{count}件）', 'が2件を追加（計2件）'],
        [MANY, 'がコミットを追加（件数: {{count}}）', 'がコミットを追加（件数: {2}）'],
        [ONE, 'が<span>1件のコミット</span>を追加しました', 'が1件のコミットを追加しました'],
        [ONE, 'がコミットを<span>一つ</span>追加しました', 'がコミットを一つ追加しました'],
        [ONE, 'がコミットを一つ<span></span>追加しました', 'がコミットを一つ追加しました']
      ]) {
        const isOne = source === ONE;
        page = await load('ja', isOne ? row('1', 'commit') : row('2', 'commits'), { ...bundled('ja'), [source]: translation });
        assert.equal(page.window.GitHubUITranslator.validateTranslation(source, translation), null);
        assert.equal(page.text('#row'), `Release ${shown} now`);
        // 件数の部分も書き換えたあとで、ページが件数を変えた場合と、元に戻した場合
        const count = page.document.querySelector('#count');
        const unit = count.nextSibling;
        for (const number of ['3', isOne ? '1' : '2']) {
          count.textContent = number;
          unit.nodeValue = number === '1' ? ' commit ' : ' commits ';
          await page.settle();
          const expectedText = number === '3' ? (isOne ? 'が3件のコミットを追加しました' : shown.replaceAll('2', '3')) : shown;
          assert.equal(page.text('#row'), `Release ${expectedText} now`, `${translation} ${number}`);
        }
        page.close();
      }
    });

    it('数字だけのユーザー名や、ほかの場所の数字を件数と取り違えない', async () => {
      for (const code of ['ja', 'ru']) {
        for (const [name, count, word] of [['22', '3', 'commits'], ['1', '3', 'commits'], ['22', '1', 'commit']]) {
          const dict = { ...bundled(code), 'added {count} commits': 'A {count} B {count}', 'added <span>1</span> commit': 'C <span>one</span> D' };
          page = await load(code, `<div class="TimelineItem-body" id="row"><span class="author">${name}</span> <span>7</span> added <!-- --><span>${count}</span> ${word} <span>8</span></div>`, dict);
          assert.equal(flat(page.text('#row')), flat(`${name} 7 ${count === '1' ? 'C one D' : `A ${count} B ${count}`} 8`), `${code} ${name} ${count}`);
          page.close();
        }
      }
    });

    it('作成者のリンクがなくなった行は、全体を原文に戻す', async () => {
      const inStrong = row('2', 'commits').replace(/(<a class="author".*?<\/a>)/, '<strong>$1</strong>');
      for (const [code, body] of [['ja', row('2', 'commits')], ['ru', row('2', 'commits')], ['ja', inStrong]]) {
        page = await load(code, body);
        assert.equal(page.text('#row'), expected(bundled(code), '2'));
        page.document.querySelector('.author').replaceWith('ghost');
        await page.settle();
        assert.equal(page.text('#row'), 'ghost added 2 commits now');
        const count = page.document.querySelector('#count');
        count.textContent = '1';
        count.nextSibling.nodeValue = ' commit ';
        await page.settle();
        assert.equal(page.text('#row'), 'ghost added 1 commit now');
        page.close();
      }
    });

    it('作成者のリンクのクラスだけが変わっても、行全体を原文に戻し、付け直すと訳す', async () => {
      const inStrong = row('2', 'commits').replace(/(<a class="author".*?<\/a>)/, '<strong>$1</strong>');
      for (const body of [row('2', 'commits'), inStrong]) {
        const dict = bundled('ja');
        page = await load('ja', body);
        const author = page.document.querySelector('.author');
        const count = page.document.querySelector('#count');
        author.classList.remove('author');
        await page.settle();
        assert.equal(page.text('#row'), 'Release added 2 commits now');
        count.textContent = '1';
        count.nextSibling.nodeValue = ' commit ';
        await page.settle();
        assert.equal(page.text('#row'), 'Release added 1 commit now');
        author.classList.add('author');
        await page.settle();
        assert.equal(page.text('#row'), expected(dict, '1'));
        page.close();
      }
    });

    it('件数の前後の空白が別のテキストノードでも、訳文のとおりに表示する', async () => {
      const withoutComments = (html) => html.split('<!-- -->').join('');
      for (const code of ['ja', 'de', 'ru']) {
        const dict = bundled(code);
        for (const [before, after] of [['<!-- --> ', ' <!-- -->'], [' <!-- --> ', ' <!-- --> '], ['<!-- --> <!-- --> ', '']]) {
          page = await load(code, row('2', 'commits').replace(' added <span', ` <!-- -->added${before}<span`).replace('</span> commits ', `</span>${after}commits<!-- --> `));
          assert.equal(page.text('#row'), expected(dict, '2'), `${code} ${before}`);
          // 単位が変わって訳し直しても、空白は増えない
          page.document.querySelector('#count').textContent = '15';
          await page.settle();
          assert.equal(page.text('#row'), expected(dict, '15'), `${code} ${before}`);
          // 行の対象から外れたら、空白も原文に戻す
          page.document.querySelector('.author').classList.remove('author');
          await page.settle();
          assert.equal(page.text('#row'), `Release added${withoutComments(before)}15${withoutComments(after)}commits now`, `${code} ${before}`);
          page.close();
        }
      }
    });

    it('「added」と「commit」がない行の数字には、件数の訳を使わない', async () => {
      page = await load('ja', '<div class="TimelineItem-body" id="row"><a class="author" href="/x">Release</a> Pinned <span>1</span> commit</div>',
        { ...bundled('ja'), 'added <span>1</span> commit': 'がコミットを<span>一つ</span>追加' });
      assert.equal(page.text('#row'), 'Release Pinned 1 commit');
    });
  });

  it('削除済みリポジトリの「Deleted」と「by <ユーザー名>」は、一覧の日時の前後だけで訳す', async () => {
    const dict = bundled('ja');
    const body = '<h2 id="word">Deleted</h2><h2 id="user">by octocat</h2><button id="button">Deleted</button>';
    for (const path of ['/settings/deleted_repositories', '/octocat/demo/issues/1']) {
      page = await loadPage({ url: `${GH}${path}`, dict, settings: { language: 'ja' }, body });
      assert.deepEqual(['#word', '#user', '#button'].map((selector) => page.text(selector)), ['Deleted', 'by octocat', 'Deleted'], path);
      page.close();
    }
  });

  it('トークン名を含む文は、Organizationの個人アクセストークンの画面だけで訳す', async () => {
    const dict = bundled('ja');
    const source = 'Are you sure you want to revoke access for the token "{token}"?';
    const original = source.replace('{token}', 'Star & Fork');
    for (const [path, expected] of [['/organizations/octo-org/settings/personal-access-tokens/1', dict[source].replace('{token}', 'Star & Fork')], ['/settings/profile', original], ['/octo-org/demo/issues/1', original]]) {
      page = await loadPage({ url: `${GH}${path}`, dict, settings: { language: 'ja' }, body: `<h2 id="title">${original}</h2>` });
      assert.equal(page.text('#title'), expected, path);
      page.close();
    }
  });

  it('アプリとトークンの権限の行は、権限の種類と対象を並べて訳す', async () => {
    const body = `<ul><li class="Box-row" id="app"><strong>Read</strong> and <strong>write</strong> access to actions, commit statuses, and Dependabot alerts</li>
      <li class="Box-row" id="token"><span class="text-bold">Read</span> access to code</li></ul>`;
    const expected = {
      ja: ['読み取り、書き込み: アクション、コミットステータス、Dependabotアラート', '読み取り: コード'],
      de: ['Lesen und Schreiben: Actions, Commit-Status und Dependabot-Warnungen', 'Lesen: Code'],
      es: ['Lectura y escritura: actions, estados de los commits y alertas de Dependabot', 'Lectura: código']
    };
    for (const [language, texts] of Object.entries(expected)) {
      page = await loadPage({ url: `${GH}/organizations/octo-org/settings/personal-access-tokens/1`, dict: bundled(language), settings: { language }, body });
      assert.deepEqual(['#app', '#token'].map((selector) => page.text(selector).trim()), texts);
      assert.equal(page.document.querySelectorAll('#app strong').length, 2);
      page.close();
    }
  });

  it('チーム名を含む文は、Organizationのチームの画面だけで訳す', async () => {
    const dict = bundled('ja');
    const translated = dict['Add member to {team}'].replace('{team}', 'Star & Fork');
    for (const [path, expected] of [['/orgs/octo-org/teams/star', translated], ['/orgs/octo-org/teams/star/repositories', translated],
      ['/orgs/octo-org/teams', 'Add member to Star & Fork'], ['/octo-org/demo/issues/1', 'Add member to Star & Fork']]) {
      page = await loadPage({ url: `${GH}${path}`, dict, settings: { language: 'ja' }, body: '<h2 id="title">Add member to Star & Fork</h2>' });
      assert.equal(page.text('#title'), expected, path);
      page.close();
    }
  });

  it('チーム名が「team」でも、リポジトリを追加するダイアログの見出しに名前を残し、送信ボタンとは別に訳す', async () => {
    for (const { code } of JSON.parse(readRepoFile('languages.json')).languages) {
      const dict = bundled(code);
      page = await loadPage({
        url: `${GH}/orgs/octo-org/teams/team/repositories`, dict, settings: { language: code },
        body: `<details open><summary>Add repository</summary><details-dialog id="dialog" role="dialog" aria-label="Add repository to team"><div class="Box-header"><h3 class="Box-title" id="title">Add repository to team</h3></div>
          <button id="submit"> Add repository to team </button></details-dialog></details>`
      });
      const title = fill(dict['Add repository to {team}'], { team: 'team' });
      assert.equal(page.text('#title'), title, code);
      assert.equal(page.document.querySelector('#dialog').getAttribute('aria-label'), title, code);
      assert.equal(page.text('#submit').trim(), dict['Add repository to team'], code);
      page.close();
    }
  });

  it('リポジトリのGitHub Appの一覧は、アプリ名と開発者がどの順で描画されても、名前を訳さない', async () => {
    const dict = bundled('ja');
    const name = '<strong id="app">Projects</strong>';
    const developer = '<div class="text-small color-fg-subtle" id="developed"> Developed by <a class="Link--inTextBlock" id="developer" href="/octo-org">Star</a> </div>';
    for (const [first, second, position] of [[name, developer, 'beforeend'], [developer, name, 'afterbegin'], ['', name + developer, 'beforeend']]) {
      page = await loadPage({
        url: `${REPO}/settings/installations`, dict, settings: { language: 'ja' },
        body: `<ul><li class="Box-row d-flex"><div class="flex-auto" id="cell">${first}</div></li></ul>`
      });
      const check = (step) => {
        if (page.document.querySelector('#app')) assert.equal(page.text('#app'), 'Projects', step);
        if (page.document.querySelector('#developed')) assert.equal(flat(page.text('#developed')), flat(`${dict['Developed by']}Star`), step);
      };
      check('最初');
      page.document.querySelector('#cell').insertAdjacentHTML(position, second);
      await page.settle();
      check('追加した後');
      page.document.querySelector('#developed').remove();
      await page.settle();
      check('開発者を消した後');
      page.close();
    }
  });

  it('リンク先だけが変わったときも、訳すかどうかを決め直す', async () => {
    const dict = bundled('ja');
    for (const [text, kept, translated] of [
      // 設定のサイドバーの「Dashboard」と、イシューへのリンク（タイトルなので訳さない）
      ['Dashboard', 'https://example.org/rules/dashboard', '/octo-org/demo/settings/rules/dashboard'],
      ['Releases', '/octo-org/demo/issues/1', '/octo-org/demo/releases']
    ]) {
      page = await loadPage({
        url: `${REPO}/settings`, dict, settings: { language: 'ja' },
        body: `<ul><li><a class="ActionListContent" id="link" href="${kept}"><span class="ActionListItem-label" id="label">${text}</span></a></li></ul>`
      });
      assert.equal(page.text('#label'), text);
      for (const [href, expected] of [[translated, dict[text]], [`${translated}?q=1`, dict[text]], [kept, text], [translated, dict[text]], [kept, text]]) {
        page.document.querySelector('#link').setAttribute('href', href);
        await page.settle();
        assert.equal(page.text('#label'), expected, `${text} ${href}`);
      }
      page.close();
    }
  });

  it('名前を訳さないリンクの中の固定の文言は、リンク先が変わっても、リンクごと後から追加されても訳す', async () => {
    const dict = bundled('ja');
    for (const [path, href, moved, inner, translated, kept] of [
      ['/issues/1', '/octo-org/demo/releases/tag/Latest', '/octo-org/demo/releases/tag/v2',
        '<span id="name">Latest</span><span class="prc-Label-Label-x" id="fixed">Latest</span>', dict.Latest, 'Latest'],
      ['/issues/1', '/octo-org/demo/milestone/2', '/octo-org/demo/milestone/3',
        '<span id="name">Closed</span><div class="MilestoneDescription-module_x_subtle" id="fixed">Closed<!-- --> <relative-time>now</relative-time></div>', `${dict.Closed} now`, 'Closed'],
      ['/pull/1', '/octo-org/demo/pull/1/artifacts/2', '/octo-org/demo/pull/1/artifacts/3',
        '<span id="name">Outdated</span><span class="prc-Label-Label-x" id="fixed">Current commit</span>', dict['Current commit'], 'Outdated']
    ]) {
      const html = `<a class="LinkedPullRequests-module_x_ReleaseLink" id="link" href="${href}">${inner}</a>`;
      for (const isAdded of [false, true]) {
        page = await loadPage({ url: REPO + path, dict, settings: { language: 'ja' }, body: `<section id="box">${isAdded ? '' : html}</section>` });
        if (isAdded) {
          page.document.querySelector('#box').insertAdjacentHTML('beforeend', html);
          await page.settle();
        }
        for (const next of [null, `${href}?q=1`, moved, href]) {
          if (next) page.document.querySelector('#link').setAttribute('href', next);
          await page.settle();
          assert.equal(page.text('#fixed'), translated, `${isAdded ? '追加' : '最初から'} ${next}`);
          assert.equal(page.text('#name'), kept, `${isAdded ? '追加' : '最初から'} ${next}`);
        }
        page.close();
      }
    }
  });

  it('文の中のリンクは、リンク先だけが変わっても、文全体の訳のまま表示する', async () => {
    const dict = bundled('ja');
    const key = 'We will also send events from this repository to your <a>organization webhooks</a>.';
    page = await loadPage({
      url: `${REPO}/settings/hooks`, dict, settings: { language: 'ja' },
      body: '<p id="also">We will also send events from this repository to your <a id="link" href="/organizations/octo-org/settings/hooks">organization webhooks</a>.</p>'
    });
    for (const href of ['/organizations/octo-org/settings/hooks?page=2', '/octo-org/Star', 'https://docs.github.com/x']) {
      page.document.querySelector('#link').setAttribute('href', href);
      await page.settle();
      assert.equal(page.text('#also'), stripTags(dict[key]), href);
    }
  });

  it('SVGの中のリンクや、URLとして正しくないリンクがあっても、翻訳が止まらない', async () => {
    const dict = bundled('ja');
    page = await loadPage({
      url: `${REPO}/pull/1`, dict, settings: { language: 'ja' },
      body: '<nav><svg><a href="/foo"><text>Release</text></a></svg><a href="https://[">Release</a></nav><button id="button">Settings</button>'
    });
    assert.equal(page.text('#button'), dict.Settings);
  });

  it('アーティファクトの一覧は、リンク先の末尾に「/」やクエリ、フラグメントが付いていても訳す', async () => {
    const dict = bundled('ja');
    for (const suffix of ['', '/', '?foo=1', '#fragment', '/?foo=1#fragment']) {
      page = await loadPage({
        url: `${REPO}/pull/1`, dict, settings: { language: 'ja' },
        body: `<a href="/octo-org/demo/pull/1/artifacts/2${suffix}"><span id="name">Outdated</span><span class="prc-Label-Label-x" id="state">Current commit</span>
          <span class="Attribution__MrgXEr" id="by"><span>Added by <span class="Login__a14Ncl">updated</span><span>,</span></span> <span>updated <time>Dec 18, 2026</time></span></span></a>
          <a class="footerLink__x" id="all" href="/octo-org/demo/pull/1/artifacts${suffix}">View all artifacts</a>
          <a class="footerLink__x" href="/octo-org/demo/pull/2${suffix}"><span class="prc-Label-Label-x" id="other">Outdated</span></a>`
      });
      assert.equal(page.text('#state'), dict['Current commit'], suffix);
      assert.equal(page.text('#by'), `${dict['Added by']} updated, ${dict['artifact updated']} Dec 18, 2026`, suffix);
      assert.equal(page.text('#all'), dict['View all artifacts'], suffix);
      assert.equal(page.text('#name'), 'Outdated', suffix);
      assert.equal(page.text('#other'), 'Outdated', suffix);
      page.close();
    }
  });
});
