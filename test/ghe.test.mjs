// GitHub Enterprise Cloud（*.ghe.com）への対応のテスト
// （background.jsの動的登録・ホストごとの除外・オプション画面の権限の切り替え）
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';
import { loadOptions, loadPage, loadPopup, readRepoFile } from './helpers.mjs';

const DICT = { Code: 'コード' };
const NAV = '<nav><a id="a" href="/octo/repo">Code</a></nav>';
const GHE_ORIGIN = 'https://octo.ghe.com/*';
const WILDCARD = 'https://*.ghe.com/*';
const OTHER = 'https://other.ghe.com/*';
const PAGE = { id: 'ext', url: 'https://octo.ghe.com/octo/repo' };
const plain = (value) => JSON.parse(JSON.stringify(value));

function loadShared() {
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  window.chrome = { runtime: { getURL: (p) => p }, i18n: { getMessage: () => '', getUILanguage: () => 'ja' } };
  window.eval(readRepoFile('shared.js'));
  return window.GitHubUITranslator;
}

// background.jsを、chrome.permissions・chrome.scripting・chrome.tabsを模したオブジェクトと一緒に動かす。
// useImportScripts: ChromeのService Workerと同じく、background.jsだけを読み込み、shared.jsはimportScriptsで読ませる。
// falseならFirefoxと同じく、manifest.jsonのbackground.scriptsの順に読み込む
// 翻訳前の表示を隠すスクリプト（ghe-cloak）の登録は、翻訳用の登録と分けてcloakScripts・cloakCallsに記録する
function loadBackground({ origins = [], registered = [], tabs = [], failRegister = false, failCloakRegister = false, useImportScripts = false } = {}) {
  const manifest = JSON.parse(readRepoFile('manifest.json'));
  const isCloak = (id) => id === 'ghe-cloak';
  const scripts = new Map(registered.filter(({ id }) => !isCloak(id)).map((script) => [script.id, script]));
  const cloakScripts = new Map(registered.filter(({ id }) => isCloak(id)).map((script) => [script.id, script]));
  const listeners = { installed: [], startup: [], added: [], removed: [], message: [] };
  const granted = new Set(origins);
  const calls = [];
  const cloakCalls = [];
  // idごとの記録先と、登録を失敗させるか
  const targetOf = (id) => (isCloak(id)
    ? { scripts: cloakScripts, calls: cloakCalls, fail: failCloakRegister }
    : { scripts, calls, fail: failRegister });
  // タブ（content.js）に送ったメッセージ
  const tabMessages = [];
  const signals = [];
  let failRead = false;
  const chrome = {
    runtime: {
      id: 'ext',
      getURL: (file) => 'chrome-extension://ext/' + file,
      getManifest: () => manifest,
      onMessage: { addListener: (listener) => listeners.message.push(listener) },
      onInstalled: { addListener: (listener) => listeners.installed.push(listener) },
      onStartup: { addListener: (listener) => listeners.startup.push(listener) }
    },
    permissions: {
      getAll: async () => {
        if (failRead) throw new Error('permissions.getAll failed');
        return { permissions: ['storage', 'scripting'], origins: [...granted] };
      },
      onAdded: { addListener: (listener) => listeners.added.push(listener) },
      onRemoved: { addListener: (listener) => listeners.removed.push(listener) }
    },
    scripting: {
      getRegisteredContentScripts: async ({ ids }) => [...scripts.values(), ...cloakScripts.values()].filter((script) => ids.includes(script.id)),
      registerContentScripts: async (list) => {
        const { scripts, calls, fail } = targetOf(list[0].id);
        calls.push({ method: 'register', list: plain(list) });
        if (fail) throw new Error('Failed to register');
        for (const script of list) {
          if (scripts.has(script.id)) throw new Error(`Duplicate script ID '${script.id}'`);
          scripts.set(script.id, script);
        }
      },
      updateContentScripts: async (list) => {
        const { scripts, calls, fail } = targetOf(list[0].id);
        calls.push({ method: 'update', list: plain(list) });
        if (fail) throw new Error('Failed to update');
        for (const script of list) {
          if (!scripts.has(script.id)) throw new Error(`Nonexistent script ID '${script.id}'`);
          scripts.set(script.id, { ...scripts.get(script.id), ...script });
        }
      },
      unregisterContentScripts: async ({ ids }) => {
        const { scripts, calls } = targetOf(ids[0]);
        calls.push({ method: 'unregister', ids: [...ids] });
        ids.forEach((id) => scripts.delete(id));
      }
    },
    storage: {
      local: {
        set: async (items) => signals.push(plain(items)),
        remove: async (key) => signals.push(key)
      }
    },
    tabs: {
      query: async () => tabs.map((id) => ({ id })),
      sendMessage: async (tabId, message) => {
        tabMessages.push({ tabId, message: plain(message) });
        // content.jsのないタブ（GitHub以外のページなど）では受け手がいないため失敗する
        if (tabId < 0) throw new Error('Could not establish connection. Receiving end does not exist.');
      }
    }
  };
  const errors = [];
  const imported = [];
  const fetched = [];
  const fetch = async (url) => {
    fetched.push(url);
    const text = readRepoFile(url.replace('chrome-extension://ext/', ''));
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  };
  const context = vm.createContext({ chrome, URL, fetch, console: { error: (...args) => errors.push(args) } });
  if (useImportScripts) {
    context.importScripts = (...files) => files.forEach((file) => {
      imported.push(file);
      vm.runInContext(readRepoFile(file), context);
    });
    vm.runInContext(readRepoFile(manifest.background.service_worker), context);
  } else {
    for (const file of manifest.background.scripts) vm.runInContext(readRepoFile(file), context);
  }
  // リスナーが返すPromise（登録し直しや、タブへの通知）を待つ
  const fire = (type, ...args) => Promise.all(listeners[type].map((listener) => listener(...args)));
  return {
    manifest,
    fetched,
    failPermissionRead() { failRead = true; },
    calls,
    cloakCalls,
    errors,
    imported,
    scripts,
    cloakScripts,
    listeners,
    tabMessages,
    signals,
    grant(origin) {
      granted.add(origin);
      return fire('added', { origins: [origin] });
    },
    revoke(origin) {
      granted.delete(origin);
      return fire('removed', { origins: [origin] });
    },
    install: () => fire('installed', { reason: 'update' }),
    startup: () => fire('startup'),
    setFailRegister(fail) {
      failRegister = fail;
    },
    // 拡張機能のほかの部分（オプション画面・content.js）からのメッセージを届け、応答を返す。
    // 応答しないとき（ほかの拡張機能からのメッセージなど）はundefinedを返す
    sendRuntimeMessage(message, sender = { id: 'ext', url: 'chrome-extension://ext/options.html#enterprise' }) {
      return new Promise((resolve) => {
        const keepsChannel = listeners.message.map((listener) => listener(message, sender, (response) => resolve(plain(response))));
        if (!keepsChannel.includes(true)) resolve(undefined);
      });
    }
  };
}

describe('*.ghe.com のcontent scriptの動的登録（background.js）', () => {
  it('ChromeのService Workerでは、shared.jsをimportScriptsで読み込む', async () => {
    const background = loadBackground({ useImportScripts: true });
    assert.deepEqual(background.imported, ['shared.js']);
    await background.grant(GHE_ORIGIN);
    assert.equal(background.scripts.size, 1);
    assert.deepEqual(background.errors, []);
  });

  it('権限を許可されたら、github.comと同じファイル・順番・タイミングで登録する', async () => {
    const background = loadBackground();
    await background.grant(GHE_ORIGIN);
    const [entry] = background.manifest.content_scripts;
    assert.deepEqual(background.calls, [{
      method: 'register',
      list: [{ id: 'ghe-content', matches: [GHE_ORIGIN], js: entry.js, runAt: entry.run_at }]
    }]);
    assert.deepEqual(entry.js, ['shared.js', 'content.js']);
  });

  it('*.ghe.com 以外の権限は登録の対象にしない', async () => {
    const background = loadBackground({ origins: ['https://github.com/*', 'https://ghe.com.example.com/*', 'http://octo.ghe.com/*'] });
    await background.startup();
    assert.deepEqual(background.calls, []);
  });

  it('権限を取り消されたら、登録を外す', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN] });
    await background.install();
    await background.revoke(GHE_ORIGIN);
    assert.equal(background.scripts.size, 0);
    assert.deepEqual(background.calls.at(-1), { method: 'unregister', ids: ['ghe-content'] });
  });

  it('再登録用の権限取得が失敗しても、取り消したホストだけをすぐに伝える', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN, OTHER], tabs: [1, -1] });
    background.failPermissionRead();
    await background.revoke(GHE_ORIGIN);
    assert.deepEqual(background.tabMessages, [
      { tabId: 1, message: { type: 'gheAccessRemoved', removed: [GHE_ORIGIN] } },
      { tabId: -1, message: { type: 'gheAccessRemoved', removed: [GHE_ORIGIN] } }
    ]);
    // content.jsのないタブへの送信の失敗はエラーにしない
    assert.equal(background.errors.length, 1);
  });

  it('タブへの通知に失敗したら、ページ移動がなくてもストレージの合図で再確認する', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN, OTHER], tabs: [-1] });
    const pages = await Promise.all([PAGE, { ...PAGE, url: 'https://other.ghe.com/' }].map((sender) =>
      loadPage({ url: sender.url, body: NAV, settings: { language: 'ja' },
        onRuntimeMessage: (m) => background.sendRuntimeMessage(m, sender) })));
    try {
      await background.revoke(GHE_ORIGIN);
      const [items, key] = background.signals;
      assert.equal(key, 'gheAccessRecheck');
      assert.deepEqual(Object.keys(items), [key]);
      assert.equal(typeof items[key], 'number');
      for (const page of pages) {
        page.fireStorageChange({ [key]: { newValue: items[key] } });
        page.fireStorageChange({ [key]: { oldValue: items[key] } });
        page.document.body.innerHTML = NAV;
        await page.settle();
        assert.equal(page.runtimeMessages.filter(({ type }) => type === 'getGheAccess').length, 2);
      }
      assert.deepEqual(pages.map((page) => page.text('#a')), ['Code', 'コード']);
      assert.equal(pages[0].sendMessage({ type: 'getPageInfo' }), undefined);
    } finally {
      pages.forEach((page) => page.close());
    }
  });

  it('権限がなければ、起動しても何も登録しない', async () => {
    const background = loadBackground();
    await background.startup();
    assert.deepEqual(background.calls, []);
  });

  it('オプション画面からの問い合わせで登録を合わせ直し、できたかを返す', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN], failRegister: true });
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'syncGheContentScripts' }), { ok: false });
    assert.equal(background.scripts.size, 0);
    background.setFailRegister(false);
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'syncGheContentScripts' }), { ok: true });
    assert.equal(background.scripts.size, 1);
  });

  it('企業の個別許可以外では登録も辞書の読み込みもしない', async () => {
    const background = loadBackground({ origins: [WILDCARD, 'https://auth.ghe.com/*', 'https://demo.pages.octo.ghe.com/*'] });
    await background.startup();
    assert.equal(background.scripts.size, 0);
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'getGheAccess' }, PAGE), { allowed: false });
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'getGheDictionary', language: 'ja' }, PAGE), { allowed: false });
    assert.deepEqual(background.fetched, []);
  });

  it('一括登録が残っていれば個別に許可したホストだけに切り替える', async () => {
    const background = loadBackground({ origins: [WILDCARD, GHE_ORIGIN], registered: [{ id: 'ghe-content', matches: [WILDCARD] }] });
    await background.install();
    assert.deepEqual(plain(background.scripts.get('ghe-content').matches), [GHE_ORIGIN]);
    await background.revoke(GHE_ORIGIN);
    assert.equal(background.scripts.size, 0);
  });

  it('許可された送信元にだけ辞書を返し、任意のファイル名は受け付けない', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN] });
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'getGheAccess' }, PAGE), { allowed: true });
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'getGheLanguages' }, { ...PAGE, url: 'https://other.ghe.com' }), { allowed: false });
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'getGheDictionary', language: '../manifest' }, PAGE), { allowed: false });
    assert.deepEqual(background.fetched, ['chrome-extension://ext/languages.json']);
    assert.equal(await background.sendRuntimeMessage({ type: 'syncGheContentScripts' }, PAGE), undefined);
  });

  it('実際の同梱辞書をbackground経由で読み、ページからのfetchは行わない', async () => {
    for (const useImportScripts of [true, false]) {
      const background = loadBackground({ origins: [GHE_ORIGIN], useImportScripts });
      const page = await loadPage({ url: PAGE.url, body: NAV, onRuntimeMessage: (m) => background.sendRuntimeMessage(m, PAGE) });
      try {
        assert.equal(page.text('#a'), 'コード');
        assert.deepEqual(page.fetchedUrls, []);
        assert.ok(background.fetched.includes('chrome-extension://ext/dictionaries/ja.json'));
        assert.deepEqual(background.manifest.web_accessible_resources[0].matches, ['https://github.com/*']);
      } finally {
        page.close();
      }
    }
  });

  it('個別の許可を外したタブだけで翻訳を停止し、残ったホストの登録とユーザー辞書を維持する', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN, OTHER], tabs: [0, 1] });
    await background.startup();
    const pages = await Promise.all([PAGE, { ...PAGE, url: 'https://other.ghe.com/octo/repo' }].map((sender) =>
      loadPage({
        url: sender.url, body: NAV,
        settings: { language: 'ja', 'userDict:ja:Code': { t: 'ソース', base: 'コード' } },
        onRuntimeMessage: (m) => background.sendRuntimeMessage(m, sender)
      })));
    try {
      assert.deepEqual(pages.map((p) => p.text('#a')), ['ソース', 'ソース']);
      await background.revoke(GHE_ORIGIN);
      assert.deepEqual(background.signals, []);
      for (const { tabId, message } of background.tabMessages) pages[tabId].sendMessage(message);
      assert.deepEqual(plain(background.scripts.get('ghe-content').matches), [OTHER]);
      for (const p of pages) {
        p.navigate('/octo/repo/issues', NAV + '<div class="markdown-body"><button id="user">Code</button></div>');
        for (let i = 0; i < 3; i++) await p.settle();
        assert.equal(p.text('#user'), 'Code');
      }
      assert.deepEqual(pages.map((p) => p.text('#a')), ['Code', 'ソース']);
      assert.deepEqual(await background.sendRuntimeMessage({ type: 'getGheDictionary', language: 'ja' }, PAGE), { allowed: false });
    } finally {
      for (const p of pages) p.close();
    }
  });

  it('ほかの拡張機能からのメッセージには答えない', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN] });
    assert.equal(await background.sendRuntimeMessage({ type: 'getGheAccess' }, { id: 'other' }), undefined);
    assert.equal(await background.sendRuntimeMessage({ type: 'syncGheContentScripts' }, { id: 'other' }), undefined);
    assert.deepEqual(background.calls, []);
  });

  it('起動のとき、登録済みの内容が同じなら何も変えない', async () => {
    const [entry] = JSON.parse(readRepoFile('manifest.json')).content_scripts;
    const background = loadBackground({
      origins: [GHE_ORIGIN],
      registered: [{ id: 'ghe-content', matches: [GHE_ORIGIN], js: entry.js, runAt: entry.run_at }]
    });
    await background.startup();
    assert.deepEqual(background.calls, []);
  });

  it('更新で読み込むファイルが変わっていたら、外さずに書き換える', async () => {
    const background = loadBackground({
      origins: [GHE_ORIGIN],
      registered: [{ id: 'ghe-content', matches: [GHE_ORIGIN], js: ['old.js'], runAt: 'document_idle' }]
    });
    await background.install();
    assert.deepEqual(background.calls.map(({ method }) => method), ['update']);
    assert.deepEqual(plain(background.scripts.get('ghe-content').js), ['shared.js', 'content.js']);
    assert.deepEqual(background.errors, []);
  });

  it('書き換えに失敗しても、それまでの登録を残す', async () => {
    const background = loadBackground({
      origins: [GHE_ORIGIN, OTHER],
      registered: [{ id: 'ghe-content', matches: [GHE_ORIGIN], js: ['shared.js', 'content.js'], runAt: 'document_idle' }],
      failRegister: true
    });
    await background.install();
    assert.deepEqual(plain(background.scripts.get('ghe-content').matches), [GHE_ORIGIN]);
    assert.equal(background.errors.length, 1);
  });

  it('Firefoxの更新で登録が消えていたら、登録し直す', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN] });
    await background.install();
    assert.deepEqual(background.calls.map(({ method }) => method), ['register']);
  });

  it('更新のとき、廃止した設定の保存値を削除する', async () => {
    const background = loadBackground();
    await background.install();
    assert.deepEqual(plain(background.signals), [['showOriginalOnHover']]);
  });

  it('一部のサブドメインだけ許可されたときは、そのホストだけに登録する', async () => {
    const background = loadBackground();
    await background.grant('https://octo.ghe.com/*');
    assert.deepEqual(plain(background.scripts.get('ghe-content').matches), ['https://octo.ghe.com/*']);
  });

  it('続けてイベントが届いても、登録を順番に行い、同じidの登録がぶつからない', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN] });
    background.listeners.installed.forEach((listener) => listener({ reason: 'install' }));
    background.listeners.startup.forEach((listener) => listener());
    await background.grant(OTHER);
    assert.deepEqual(background.errors, []);
    assert.deepEqual(plain(background.scripts.get('ghe-content').matches), [GHE_ORIGIN, OTHER]);
  });
});

describe('*.ghe.com で翻訳前の表示を隠すスクリプトの登録（background.js）', () => {
  const entry = JSON.parse(readRepoFile('manifest.json')).content_scripts.find(({ js }) => js.includes('cloak.js'));
  const registration = { id: 'ghe-cloak', matches: [GHE_ORIGIN], js: entry.js, css: entry.css, runAt: 'document_start' };

  it('権限を許可されたら登録し、取り消されたら外す', async () => {
    const background = loadBackground();
    await background.grant(GHE_ORIGIN);
    assert.deepEqual(background.cloakCalls, [{ method: 'register', list: [registration] }]);
    await background.revoke(GHE_ORIGIN);
    assert.deepEqual(background.cloakCalls.at(-1), { method: 'unregister', ids: ['ghe-cloak'] });
    assert.deepEqual(background.errors, []);
  });

  it('翻訳だけを登録していた版から更新したら、追加で登録する', async () => {
    const background = loadBackground({
      origins: [GHE_ORIGIN],
      registered: [{ id: 'ghe-content', matches: [GHE_ORIGIN], js: ['shared.js', 'content.js'], runAt: 'document_idle' }]
    });
    await background.install();
    assert.deepEqual(background.calls, []);
    assert.deepEqual(background.cloakCalls, [{ method: 'register', list: [registration] }]);
  });

  it('登録済みの内容が同じなら何も変えず、CSSだけが変わっていても書き換える', async () => {
    const same = loadBackground({ origins: [GHE_ORIGIN], registered: [registration] });
    await same.startup();
    assert.deepEqual(same.cloakCalls, []);
    const changed = loadBackground({ origins: [GHE_ORIGIN], registered: [{ ...registration, css: ['old.css'] }] });
    await changed.startup();
    assert.deepEqual(changed.cloakCalls, [{ method: 'update', list: [registration] }]);
  });

  it('登録に失敗しても翻訳は登録し、オプション画面には成功と答える', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN], failCloakRegister: true });
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'syncGheContentScripts' }), { ok: true });
    assert.equal(background.scripts.size, 1);
    assert.equal(background.errors.length, 1);
  });

  it('翻訳の登録に失敗したら、隠すスクリプトも登録せず、オプション画面に失敗と答える', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN], failRegister: true });
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'syncGheContentScripts' }), { ok: false });
    assert.deepEqual(background.cloakCalls, []);
    // 再試行で翻訳を登録できたら、隠すスクリプトも登録する
    background.setFailRegister(false);
    assert.deepEqual(await background.sendRuntimeMessage({ type: 'syncGheContentScripts' }), { ok: true });
    assert.deepEqual(background.cloakCalls, [{ method: 'register', list: [registration] }]);
  });

  it('翻訳の登録が消えていて登録し直せなければ、残っている隠すスクリプトを外す', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN], registered: [registration], failRegister: true });
    await background.startup();
    assert.deepEqual(background.cloakCalls, [{ method: 'unregister', ids: ['ghe-cloak'] }]);
  });

  it('ホストを追加したときに翻訳の書き換えに失敗したら、翻訳が動くホストだけで隠す', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN] });
    await background.install();
    background.setFailRegister(true);
    await background.grant(OTHER);
    assert.deepEqual(plain(background.scripts.get('ghe-content').matches), [GHE_ORIGIN]);
    assert.deepEqual(plain(background.cloakScripts.get('ghe-cloak').matches), [GHE_ORIGIN]);
  });

  it('権限を取り消したときに翻訳の書き換えに失敗しても、取り消したホストでは隠さない', async () => {
    const background = loadBackground({ origins: [GHE_ORIGIN, OTHER] });
    await background.install();
    background.setFailRegister(true);
    await background.revoke(OTHER);
    assert.deepEqual(plain(background.cloakScripts.get('ghe-cloak').matches), [GHE_ORIGIN]);
  });
});

describe('ホストごとの除外（shared.js）', () => {
  const shared = loadShared();

  it('github.comのキーにはホストを入れず、ほかのホストではキーにホストを入れる', () => {
    assert.equal(shared.exclusionKey('page', '/octo/repo'), 'exclude:page:/octo/repo');
    assert.equal(shared.exclusionKey('page', '/octo/repo', 'github.com'), 'exclude:page:/octo/repo');
    assert.equal(shared.exclusionKey('repo', 'octo/repo', 'Octo.GHE.com'), 'exclude@octo.ghe.com:repo:octo/repo');
  });

  it('キーからホスト・種類・値を取り出す', () => {
    assert.deepEqual(plain(shared.parseExclusionKey('exclude:page:/a')), { host: 'github.com', type: 'page', value: '/a' });
    assert.deepEqual(plain(shared.parseExclusionKey('exclude@octo.ghe.com:repo:octo/repo')), { host: 'octo.ghe.com', type: 'repo', value: 'octo/repo' });
    assert.equal(shared.parseExclusionKey('exclude@github.com:page:/a'), null);
    assert.equal(shared.parseExclusionKey('userDict:ja:Code'), null);
    assert.equal(shared.isExclusionKey('exclude@octo.ghe.com:page:/a'), true);
  });

  it('一覧は指定したホストの除外だけで作る', () => {
    const items = {
      'exclude:page:/a': { at: '2026-01-01T00:00:00.000Z' },
      'exclude@octo.ghe.com:page:/b': { at: '2026-01-02T00:00:00.000Z' },
      'exclude@octo.ghe.com:repo:octo/repo': { at: '2026-01-03T00:00:00.000Z' }
    };
    assert.deepEqual(plain(shared.exclusionsFromItems(items)), { excludedPages: ['/a'], excludedRepos: [] });
    assert.deepEqual(plain(shared.exclusionsFromItems(items, 'octo.ghe.com')), { excludedPages: ['/b'], excludedRepos: ['octo/repo'] });
    assert.deepEqual(plain(shared.exclusionEntriesFromItems(items)).map(({ host, value }) => `${host}${value}`),
      ['github.com/a', 'octo.ghe.com/b', 'octo.ghe.comocto/repo']);
  });

  it('サブドメイン・ホスト名・HTTPSのページURLを同じ権限に正規化する', () => {
    for (const input of ['octo', ' Octo.GHE.com ', 'octo.ghe.com/', 'https://OCTO.ghe.com/',
      'https://octo.ghe.com/orgs/x', ' HTTPS://Octo.ghe.com/orgs/x?tab=projects#abc ',
      'https://octo.ghe.com?tab=projects', 'https://octo.ghe.com/#x', 'https://octo.ghe.com#x',
      'https://octo.ghe.com/other.ghe.com/@user?url=https://other.ghe.com/']) {
      assert.equal(shared.gheOriginFromInput(input), GHE_ORIGIN, input);
    }
    assert.equal(shared.gheOriginFromInput('a-b'), 'https://a-b.ghe.com/*');
    assert.ok(shared.gheOriginFromInput('a'.repeat(63)));
  });

  it('企業ホスト以外や認証情報・ポート付きのURLはパスがあっても受け付けない', () => {
    for (const input of ['', '-a', 'a-', 'a'.repeat(64), 'auth', '*', '*.ghe.com', 'ghe.com', 'github.com', 'auth.ghe.com',
      'api.octo.ghe.com', 'demo.pages.octo.ghe.com', 'octo.ghe.com.evil.test', 'http://octo.ghe.com', 'https://a@octo.ghe.com',
      'octo.ghe.com:443', 'octo.ghe.com/path', 'octo.ghe.com?x', 'https://octo.ghe.com:443/x',
      'https://octo.ghe.com:8443/x', 'http://octo.ghe.com/orgs/x', 'https://*.ghe.com/x',
      'https://auth.ghe.com/x', 'https://api.octo.ghe.com/x', 'https://octo.ghe.com.evil.test/x',
      'https://other.ghe.com@octo.ghe.com/x', 'https://@octo.ghe.com/x', 'https:///octo.ghe.com/x',
      'https://octo.ghe.com\\@example.org/x', 'https://%6fcto.ghe.com/x', 'https://[invalid/x']) {
      assert.equal(shared.gheOriginFromInput(input), null, input);
    }
  });

  it('個別の企業ホストのHTTPS権限だけを取り出す', () => {
    const origins = ['https://github.com/*', 'http://octo.ghe.com/*', WILDCARD, 'https://auth.ghe.com/*',
      'https://api.octo.ghe.com/*', 'https://octo.ghe.com.example.com/*', OTHER, GHE_ORIGIN, OTHER];
    assert.deepEqual(plain(shared.gheOriginsOf(origins)), [GHE_ORIGIN, OTHER]);
  });

  it('storage.onChangedの変更は、指定したホストのものだけを反映する', () => {
    const before = { excludedPages: [], excludedRepos: [] };
    const changes = {
      'exclude:page:/a': { newValue: { at: 'x' } },
      'exclude@octo.ghe.com:page:/b': { newValue: { at: 'x' } }
    };
    assert.deepEqual(plain(shared.applyExclusionChanges(before, changes)), { excludedPages: ['/a'], excludedRepos: [] });
    assert.deepEqual(plain(shared.applyExclusionChanges(before, changes, 'octo.ghe.com')), { excludedPages: ['/b'], excludedRepos: [] });
  });
});

describe('*.ghe.com のページの翻訳（content.js）', () => {
  let page;
  afterEach(() => page?.close());

  it('古い登録が残ってもPages・API・認証用ホストでは何もしない', async () => {
    for (const host of ['ghe.com', 'auth.ghe.com', 'api.octo.ghe.com', 'demo.pages.octo.ghe.com']) {
      page = await loadPage({ url: `https://${host}/`, dict: DICT, body: NAV });
      page.fireStorageChange({ language: { newValue: 'fr' } });
      assert.equal(page.text('#a'), 'Code');
      assert.equal(page.reloads, 0);
      assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
      assert.deepEqual(page.runtimeMessages, []);
      page.close();
    }
  });

  it('起動時に権限がなければ辞書も設定も使わない', async () => {
    page = await loadPage({ url: PAGE.url, body: NAV, onRuntimeMessage: async () => ({ allowed: false }) });
    assert.deepEqual(page.runtimeMessages, [{ type: 'getGheAccess' }]);
    assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
    assert.equal(page.text('#a'), 'Code');
  });

  it('*.ghe.com のページも翻訳する', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: NAV });
    assert.equal(page.text('#a'), 'コード');
  });

  it('ポップアップの問い合わせに、ページのホストも返す', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/settings/profile', dict: DICT, body: NAV });
    assert.deepEqual(plain(page.sendMessage({ type: 'getPageInfo' })), { host: 'octo.ghe.com', path: '/settings/profile', repository: null });
  });

  it('github.comで除外した同じパスのページでも、*.ghe.com では翻訳する', async () => {
    page = await loadPage({
      url: 'https://octo.ghe.com/octo/repo/pull/1',
      dict: DICT,
      body: NAV,
      settings: { 'exclude:page:/octo/repo/pull/1': { at: 'x' }, 'exclude:repo:octo/repo': { at: 'x' } }
    });
    assert.equal(page.text('#a'), 'コード');
  });

  it('*.ghe.com で除外したページは、そのホストでだけ翻訳しない', async () => {
    const settings = { 'exclude@octo.ghe.com:page:/octo/repo/pull/1': { at: 'x' } };
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo/pull/1', dict: DICT, body: NAV, settings });
    assert.equal(page.text('#a'), 'Code');
    page.close();
    page = await loadPage({ url: 'https://github.com/octo/repo/pull/1', dict: DICT, body: NAV, settings });
    assert.equal(page.text('#a'), 'コード');
  });

  it('ほかのホストの除外が変わっても、表示中のページには反映しない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/pull/1', dict: DICT, body: NAV });
    page.fireStorageChange({ 'exclude@octo.ghe.com:page:/octo/repo/pull/2': { newValue: { at: 'x' } } });
    page.navigate('/octo/repo/pull/2', NAV);
    for (let i = 0; i < 3; i++) await page.settle();
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'コード');
  });

  it('同じページで二重に読み込まれても、2つ目は何もしない', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: NAV });
    // 2つ目のcontent.jsが受け手を登録したり設定を読み込んだりしないことを、呼び出しの回数で確かめる
    let added = 0;
    page.window.chrome.runtime.onMessage.addListener = () => added++;
    page.window.chrome.storage.onChanged.addListener = () => added++;
    const fetchedBefore = page.fetchedUrls.length;
    page.window.eval(readRepoFile('shared.js'));
    page.window.eval(readRepoFile('content.js'));
    await page.settle();
    assert.equal(added, 0);
    assert.equal(page.fetchedUrls.length, fetchedBefore);
    assert.equal(page.text('#a'), 'コード');
  });
});

describe('*.ghe.com の権限を取り消されたページ（content.js）', () => {
  let page;
  afterEach(() => page?.close());

  // SPAで別のページへ移り、翻訳の処理が走り終わるまで待つ
  async function navigate(pathname) {
    page.navigate(pathname, NAV);
    for (let i = 0; i < 3; i++) await page.settle();
  }

  it('ホストの権限がなくなったら、監視をやめ、以降のページは翻訳しない', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: NAV });
    assert.equal(page.text('#a'), 'コード');
    page.sendMessage({ type: 'gheAccessRemoved', removed: [GHE_ORIGIN] });
    await navigate('/octo/repo/issues');
    assert.equal(page.text('#a'), 'Code');
    // ポップアップからも、翻訳しないページと同じに見える
    assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
    // 設定が変わっても、リロードしない
    page.fireStorageChange({ language: { newValue: 'ko' } });
    assert.equal(page.reloads, 0);
  });

  it('ホストに当てはまる権限が残っていれば、翻訳を続ける', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: NAV });
    page.sendMessage({ type: 'gheAccessRemoved', removed: [OTHER] });
    await navigate('/octo/repo/issues');
    assert.equal(page.text('#a'), 'コード');
  });

  it('github.comのページは、*.ghe.com の権限が変わっても止めない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    page.sendMessage({ type: 'gheAccessRemoved', removed: [GHE_ORIGIN] });
    await navigate('/octo/repo/issues');
    assert.equal(page.text('#a'), 'コード');
  });

  it('辞書を読み込んでいる間に権限がなくなったら、翻訳を始めない', async () => {
    let resolveDictionary;
    const dictionaryLoaded = new Promise((resolve) => { resolveDictionary = resolve; });
    page = await loadPage({
      url: 'https://octo.ghe.com/octo/repo',
      body: NAV,
      settings: { language: 'ja' },
      onRuntimeMessage: async ({ type }) => {
        if (type === 'getGheAccess') return { allowed: true };
        await dictionaryLoaded;
        return { translations: DICT };
      }
    });
    page.sendMessage({ type: 'gheAccessRemoved', removed: [GHE_ORIGIN] });
    resolveDictionary();
    for (let i = 0; i < 3; i++) await page.settle();
    assert.equal(page.text('#a'), 'Code');
  });
});

describe('*.ghe.com の権限を取り消されたページの後片付け（content.js）', () => {
  let page;
  afterEach(() => page?.close());

  const editor = () => page.document.querySelector('[data-github-ui-translator-editor]')?.shadowRoot ?? null;
  const altClick = (target) => target.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true, cancelable: true, altKey: true }));
  const revoke = () => page.sendMessage({ type: 'gheAccessRemoved', removed: [GHE_ORIGIN] });

  it('開いている編集ダイアログを閉じる', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: NAV });
    altClick(page.document.querySelector('#a'));
    await page.settle();
    assert.ok(editor());
    revoke();
    assert.equal(editor(), null);
  });

  it('日付表示（relative-time）の書き換えの監視をやめる', async () => {
    page = await loadPage({
      url: 'https://octo.ghe.com/octo/repo',
      dict: DICT,
      settings: { language: 'fr' },
      body: NAV + '<relative-time id="time" format="micro" tense="past" datetime="2026-09-09T00:00:00Z"></relative-time>'
    });
    const el = page.document.querySelector('#time');
    const root = el.attachShadow({ mode: 'open' });
    // 実際の要素と同じく、Shadow DOMに表示を書いてからrelative-time-updatedを発火する
    const render = (text) => {
      root.innerHTML = `<span part="root">${text}</span>`;
      el.dispatchEvent(new page.window.Event('relative-time-updated', { bubbles: true, composed: true }));
      return root.textContent;
    };
    assert.equal(render('-3 sem.'), 'il y a 3 sem.');
    revoke();
    assert.equal(render('-3 sem.'), '-3 sem.');
  });

  it('開く途中の編集ダイアログは開かない', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: NAV });
    const reads = page.holdAllItemReads();
    altClick(page.document.querySelector('#a'));
    revoke();
    page.stopHoldingAllItemReads();
    reads.forEach((answer) => answer());
    await page.settle();
    assert.equal(editor(), null);
  });

  it('保存の途中で止まったら、保存もリロードもしない', async () => {
    page = await loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: NAV });
    altClick(page.document.querySelector('#a'));
    await page.settle();
    const root = editor();
    root.querySelector('textarea').value = 'ソース';
    const reads = page.holdAllItemReads();
    [...root.querySelectorAll('button')].find((button) => button.textContent === 'saveButton').click();
    await page.settle();
    assert.equal(reads.length, 1);
    revoke();
    page.stopHoldingAllItemReads();
    reads.forEach((answer) => answer());
    await page.settle();
    assert.deepEqual(page.storageCalls, []);
    assert.equal(page.reloads, 0);
  });

  it('設定を読み込む間に止まったら、ページの監視を始めない', async () => {
    let resolveLanguages;
    const languagesLoaded = new Promise((resolve) => { resolveLanguages = resolve; });
    const languages = readRepoFile('languages.json');
    page = await loadPage({
      url: 'https://octo.ghe.com/octo/repo',
      body: NAV,
      onRuntimeMessage: async ({ type }) => {
        if (type === 'getGheAccess') return { allowed: true };
        await languagesLoaded;
        return JSON.parse(languages);
      }
    });
    let intervals = 0;
    const { setInterval: originalSetInterval } = page.window;
    page.window.setInterval = (...args) => {
      intervals++;
      return originalSetInterval.apply(page.window, args);
    };
    revoke();
    resolveLanguages();
    for (let i = 0; i < 3; i++) await page.settle();
    assert.equal(intervals, 0);
    assert.equal(page.text('#a'), 'Code');
  });
});

describe('*.ghe.com のページの権限の再確認（content.js）', () => {
  let page;
  afterEach(() => page?.close());

  const pending = [];
  async function openEnterprise(settings = {}, body = NAV, translations = DICT) {
    pending.length = 0;
    let initial = true;
    page = await loadPage({
      url: PAGE.url, body, settings: { language: 'ja', ...settings },
      onRuntimeMessage: async ({ type }) => {
        if (type === 'getGheDictionary') return { translations };
        if (initial) {
          initial = false;
          return { allowed: true };
        }
        return new Promise((resolve, reject) => pending.push({ resolve, reject }));
      }
    });
  }

  function restoreFromBFCache() {
    for (const type of ['pagehide', 'pageshow']) {
      const event = new page.window.Event(type);
      Object.defineProperty(event, 'persisted', { value: true });
      page.window.dispatchEvent(event);
    }
  }

  async function settle() {
    for (let i = 0; i < 3; i++) await page.settle();
  }

  it('取り消し通知が届かなくても、SPA移動先の文言や日付を翻訳せずに停止する', async () => {
    // 権限はパスが変わったときだけ確かめ直す（クエリ・ハッシュだけの変化は「移動と権限の確認」のテストを参照）
    for (const path of ['/octo/repo/issues', '/octo/repo/wiki']) {
      await openEnterprise();
      page.navigate(path, NAV + '<relative-time id="time" datetime="2026-01-01T00:00:00Z"></relative-time>');
      await settle();
      assert.equal(pending.length, 1);
      assert.equal(page.text('#a'), 'Code');
      assert.equal(page.document.querySelector('#time').hasAttribute('lang'), false);
      assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
      pending[0].resolve({ allowed: false });
      await settle();
      page.navigate('/octo/repo/pulls', NAV);
      await settle();
      assert.equal(pending.length, 1);
      assert.equal(page.text('#a'), 'Code');
      assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
      page.close();
    }
  });

  it('権限の確認中は日付表示（relative-time）の符号だけの表示を置き換えず、許可されたら置き換える', async () => {
    const time = '<relative-time id="time" format="micro" tense="past" datetime="2026-01-01T00:00:00Z"></relative-time>';
    await openEnterprise({ language: 'fr' }, NAV + time);
    const el = page.document.querySelector('#time');
    const root = el.attachShadow({ mode: 'open' });
    const render = (text) => {
      root.innerHTML = `<span part="root">${text}</span>`;
      el.dispatchEvent(new page.window.Event('relative-time-updated', { bubbles: true, composed: true }));
      return root.textContent;
    };
    assert.equal(render('-3 sem.'), 'il y a 3 sem.');
    // タブの再表示で権限を問い合わせ、答えを保留する
    page.document.dispatchEvent(new page.window.Event('visibilitychange'));
    assert.equal(pending.length, 1);
    assert.equal(render('-3 sem.'), '-3 sem.');
    pending[0].resolve({ allowed: true });
    await settle();
    assert.equal(root.textContent, 'il y a 3 sem.');
  });

  it('取り消し通知が届かなくても、タブの再表示時に権限を確認する', async () => {
    await openEnterprise();
    page.document.dispatchEvent(new page.window.Event('visibilitychange'));
    page.document.body.innerHTML = NAV;
    await settle();
    assert.equal(page.text('#a'), 'Code');
    pending[0].resolve({ allowed: false });
    await settle();
    page.document.dispatchEvent(new page.window.Event('visibilitychange'));
    assert.equal(pending.length, 1);
    assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
  });

  it('確認中に別の除外ページへ移ったら、移動先の許可を確認してから一度だけリロードする', async () => {
    await openEnterprise({ 'exclude@octo.ghe.com:page:/octo/repo/pulls': { at: 'x' } });
    page.navigate('/octo/repo/issues', NAV);
    await settle();
    page.navigate('/octo/repo/pulls', NAV);
    pending[0].resolve({ allowed: true });
    await settle();
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'Code');
    pending[1].resolve({ allowed: true });
    await settle();
    assert.equal(page.reloads, 1);
    assert.equal(page.text('#a'), 'Code');
  });

  it('権限を失ったときと問い合わせに失敗したときは止まる', async () => {
    for (const fail of [false, true]) {
      await openEnterprise();
      restoreFromBFCache();
      if (fail) pending[0].reject(new Error('Extension context invalidated.'));
      else pending[0].resolve({ allowed: false });
      await settle();
      page.navigate('/octo/repo/issues', NAV);
      await settle();
      assert.equal(page.text('#a'), 'Code');
      assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
      page.close();
    }
  });

  it('権限確認中のDOM更新は許可後に反映する。前の応答が先に届いても再開しない', async () => {
    await openEnterprise();
    restoreFromBFCache();
    restoreFromBFCache();
    page.document.body.innerHTML = NAV;
    pending[0].resolve({ allowed: true });
    await settle();
    assert.equal(page.text('#a'), 'Code');
    pending[1].resolve({ allowed: true });
    await settle();
    assert.equal(page.text('#a'), 'コード');
    page.navigate('/octo/repo/issues', NAV);
    await settle();
    assert.equal(page.text('#a'), 'Code');
    pending[2].resolve({ allowed: true });
    await settle();
    assert.equal(page.text('#a'), 'コード');
  });

  it('確認中に追加された未読み込みのパーシャルも監視する', async () => {
    await openEnterprise();
    restoreFromBFCache();
    page.document.body.innerHTML = '<react-partial><button id="b">Code</button></react-partial>';
    await settle();
    pending[0].resolve({ allowed: true });
    await settle();
    assert.equal(page.text('#b'), 'Code');
    page.document.querySelector('react-partial').classList.add('loaded');
    await settle();
    assert.equal(page.text('#b'), 'コード');
  });

  it('確認中に除外が解除されたら同じパスでも翻訳を始める', async () => {
    const key = 'exclude@octo.ghe.com:page:/octo/repo';
    await openEnterprise({ [key]: { at: '1' } });
    assert.equal(page.text('#a'), 'Code');
    restoreFromBFCache();
    delete page.store[key];
    page.fireStorageChange({ [key]: { oldValue: { at: '1' } } });
    await settle();
    assert.equal(page.text('#a'), 'Code');
    pending[0].resolve({ allowed: true });
    await settle();
    assert.equal(page.text('#a'), 'コード');
  });

  it('権限確認中は設定変更によるリロードを保留し、許可されたときだけ1回行う', async () => {
    for (const allowed of [true, false]) {
      await openEnterprise();
      restoreFromBFCache();
      assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
      page.fireStorageChange({ language: { newValue: 'ko' } });
      page.fireStorageChange({ enabled: { newValue: false } });
      assert.equal(page.reloads, 0);
      pending[0].resolve({ allowed });
      await settle();
      assert.equal(page.reloads, Number(allowed));
      page.close();
    }
  });

  it('権限確認の直前や途中に届いた除外の追加は、許可後に同じidが残っていれば反映する', async () => {
    const key = 'exclude@octo.ghe.com:page:/octo/repo';
    for (const timing of ['before', 'during', 'readded', 'held', 'denied']) {
      await openEnterprise();
      page.store[key] = { id: 'first' };
      page.fireStorageChange({ [key]: { newValue: page.store[key] } });
      const notify = () => page.sendMessage({ type: 'applyExclusions', added: [{ key, id: 'first' }] });
      if (timing === 'before') notify();
      restoreFromBFCache();
      if (timing !== 'before') notify();
      await settle();
      assert.equal(page.reloads, 0);
      if (timing === 'readded') page.store[key] = { id: 'second' };
      if (timing === 'held') page.sendMessage({ type: 'holdExclusionReload' });
      pending[0].resolve({ allowed: timing !== 'denied' });
      await settle();
      assert.equal(page.reloads, Number(['before', 'during'].includes(timing)), timing);
      page.close();
    }
  });

  it('取り消し通知の後に古い許可の返事が来ても再開しない', async () => {
    await openEnterprise();
    restoreFromBFCache();
    page.sendMessage({ type: 'gheAccessRemoved', removed: [GHE_ORIGIN] });
    pending[0].resolve({ allowed: true });
    page.document.body.innerHTML = NAV;
    await settle();
    assert.equal(page.text('#a'), 'Code');
    assert.equal(page.sendMessage({ type: 'getPageInfo' }), undefined);
  });

  it('github.comのページは、問い合わせずに翻訳し直す', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    restoreFromBFCache();
    await page.settle();
    assert.deepEqual(page.runtimeMessages, []);
    assert.equal(page.text('#a'), 'コード');
  });
  const editor = () => page.document.querySelector('[data-github-ui-translator-editor]')?.shadowRoot ?? null;
  const editorButton = (name) => [...editor().querySelectorAll('button')].find((button) => button.textContent === name);
  async function openEditor() {
    page.document.querySelector('#a').dispatchEvent(new page.window.MouseEvent('click', { bubbles: true, cancelable: true, altKey: true }));
    await settle();
    const root = editor();
    root.querySelector('textarea').value = 'ソース';
    const save = editorButton('saveButton');
    return () => save.click();
  }
  const recheck = () => page.document.dispatchEvent(new page.window.Event('visibilitychange'));
  const saved = () => page.storageCalls.some(({ method, items }) => method === 'set' && Object.keys(items ?? {}).some((key) => key.startsWith('userDict:ja:')));

  // 書き込みの開始と完了の間に権限や設定を変えられるようにする
  function holdWrites() {
    const storage = page.window.chrome.storage.local;
    const originalSet = storage.set;
    const writes = [];
    storage.set = (items, callback) => {
      writes.push(() => originalSet(items, callback));
    };
    return writes;
  }

  it('権限の確認中に保存を押しても、許可されたら保存してリロードする', async () => {
    await openEnterprise({ editOnAltClick: true });
    const save = await openEditor();
    recheck();
    save();
    await settle();
    assert.equal(saved(), false);
    pending[0].resolve({ allowed: true });
    await settle();
    assert.equal(saved(), true);
    assert.equal(page.reloads, 1);
    assert.equal(editor(), null);
  });

  it('保存前の辞書の読み込み中に確認が始まっても、許可されたら保存してリロードする', async () => {
    await openEnterprise({ editOnAltClick: true });
    const save = await openEditor();
    const reads = page.holdAllItemReads();
    save();
    await page.settle();
    assert.equal(reads.length, 1);
    recheck();
    page.stopHoldingAllItemReads();
    reads.forEach((answer) => answer());
    await settle();
    assert.equal(saved(), false);
    pending[0].resolve({ allowed: true });
    await settle();
    assert.equal(saved(), true);
    assert.equal(page.reloads, 1);
  });

  it('権限の確認中に保存を押して取り消されたら、保存もリロードもしない', async () => {
    await openEnterprise({ editOnAltClick: true });
    const save = await openEditor();
    recheck();
    save();
    pending[0].resolve({ allowed: false });
    await settle();
    assert.equal(saved(), false);
    assert.equal(page.reloads, 0);
    assert.equal(editor(), null);
  });

  it('許可待ちの間に選択が変わっても、保存・リセットは押したときの原文だけに反映する', async () => {
    for (const reset of [false, true]) {
      await openEnterprise({
        'userDict:ja:Code': { t: '実装', base: 'コード' },
        'userDict:ja:Issues': { t: '課題', base: 'イシュー' }
      }, '<button id="a">Code<!-- -->Issues</button>', { ...DICT, Issues: 'イシュー' });
      await openEditor();
      const select = editor().querySelector('select');
      assert.equal(select.value, 'Code');
      recheck();
      editorButton(reset ? 'resetToBundledButton' : 'saveButton').click();
      assert.equal(select.disabled, true);
      // 選択欄の無効化とは別に、保存処理が元のキーを保持していることを確かめる
      select.value = 'Issues';
      select.dispatchEvent(new page.window.Event('change'));
      pending[0].resolve({ allowed: true });
      await page.settle();
      assert.equal(page.store['userDict:ja:Code']?.t, reset ? undefined : 'ソース');
      assert.equal(page.store['userDict:ja:Issues'].t, '課題');
      assert.equal(page.storageCalls.length, 1);
      page.close();
    }
  });

  it('書き込み前にキャンセルやEscで閉じたら、許可されても保存しない', async () => {
    for (const duringRead of [false, true]) {
      await openEnterprise();
      const save = await openEditor();
      const reads = page.holdAllItemReads();
      if (!duringRead) recheck();
      save();
      await page.settle();
      assert.equal(reads.length, Number(duringRead));
      if (duringRead) {
        recheck();
        assert.equal(editor().activeElement, editorButton('cancelButton'));
        editor().activeElement.dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      } else {
        editorButton('cancelButton').click();
      }
      assert.equal(editor(), null);
      page.stopHoldingAllItemReads();
      reads.forEach((answer) => answer());
      pending[0].resolve({ allowed: true });
      await page.settle();
      assert.deepEqual(page.storageCalls, []);
      assert.equal(page.reloads, 0);
      page.close();
    }
  });

  it('保存を連打しても、書き込みとリロードは1回ずつ行う', async () => {
    await openEnterprise();
    const save = await openEditor();
    recheck();
    save();
    save();
    pending[0].resolve({ allowed: true });
    await page.settle();
    assert.equal(page.storageCalls.length, 1);
    assert.equal(page.reloads, 1);
  });

  it('権限の確認中に編集画面がページごと差し替わったら、古い入力は保存しない', async () => {
    await openEnterprise();
    const save = await openEditor();
    recheck();
    save();
    page.document.body.innerHTML = NAV;
    pending[0].resolve({ allowed: true });
    await page.settle();
    assert.deepEqual(page.storageCalls, []);
    assert.equal(page.reloads, 0);
    page.fireStorageChange({ language: { newValue: 'ko' } });
    assert.equal(page.reloads, 1);
  });

  it('辞書の読み込みと権限確認が重なったら、ほかのタブの最新の訳で循環を確かめ直す', async () => {
    await openEnterprise({}, NAV, { ...DICT, Issues: 'イシュー' });
    const save = await openEditor();
    editor().querySelector('textarea').value = 'Issues';
    const reads = page.holdAllItemReads();
    save();
    await page.settle();
    assert.equal(reads.length, 1);
    recheck();
    page.stopHoldingAllItemReads();
    reads[0]();
    await page.settle();
    page.store['userDict:ja:Issues'] = { t: 'Code', base: 'イシュー' };
    pending[0].resolve({ allowed: true });
    await page.settle();
    assert.deepEqual(page.storageCalls, []);
    assert.equal(editor().querySelector('[role="alert"]').textContent, 'userDictErrorCycle');
    assert.equal(page.reloads, 0);
    editor().querySelector('textarea').value = 'ソース';
    save();
    await page.settle();
    assert.equal(page.store['userDict:ja:Code'].t, 'ソース');
    assert.equal(page.reloads, 1);
  });

  it('設定変更が保存と重なったら、書き込みと権限確認の両方が終わってから1回だけリロードする', async () => {
    for (const checkFirst of [true, false]) {
      await openEnterprise();
      const save = await openEditor();
      const writes = holdWrites();
      if (checkFirst) recheck();
      save();
      await page.settle();
      assert.equal(writes.length, checkFirst ? 0 : 1);
      if (!checkFirst) recheck();
      page.fireStorageChange({ language: { newValue: 'ko' } });
      if (!checkFirst) writes[0]();
      await page.settle();
      assert.equal(page.reloads, 0);
      pending[0].resolve({ allowed: true });
      await page.settle();
      assert.equal(writes.length, 1);
      if (checkFirst) {
        assert.equal(page.reloads, 0);
        writes[0]();
        await page.settle();
      }
      assert.equal(page.storageCalls.length, 1);
      assert.equal(page.reloads, 1);
      assert.equal(editor(), null);
      page.close();
    }
  });

  it('設定変更を保留中に保存が失敗しても、入力とエラーを残し、閉じたときにリロードする', async () => {
    await openEnterprise();
    const save = await openEditor();
    page.failStorageWrites();
    recheck();
    save();
    page.fireStorageChange({ language: { newValue: 'ko' } });
    pending[0].resolve({ allowed: true });
    await page.settle();
    assert.equal(page.reloads, 0);
    assert.equal(editor().querySelector('textarea').value, 'ソース');
    assert.equal(editor().querySelector('[role="alert"]').textContent, 'userDictSaveError');
    assert.equal(editorButton('saveButton').disabled, false);
    editorButton('cancelButton').click();
    assert.equal(page.reloads, 1);
  });

  for (const host of ['github.com', 'octo.ghe.com']) {
    it(`${host} で保存失敗後に除外ページへ移ったら、翻訳はすぐに止め、編集を閉じてからリロードする`, async () => {
      const path = '/octo/repo/issues';
      const key = host === 'github.com' ? `exclude:page:${path}` : `exclude@${host}:page:${path}`;
      page = await loadPage({ url: `https://${host}/octo/repo`, body: NAV, dict: DICT, settings: { language: 'ja', [key]: { id: 'test' } } });
      const save = await openEditor();
      page.failStorageWrites();
      save();
      await page.settle();
      assert.equal(editor().querySelector('[role="alert"]').textContent, 'userDictSaveError');

      // ダイアログを残したまま移動し、移動先で新しい文言と日付が追加される
      page.window.history.pushState({}, '', path);
      page.window.dispatchEvent(new page.window.PopStateEvent('popstate'));
      await settle();
      page.document.body.insertAdjacentHTML('beforeend',
        '<button id="later">Code</button><relative-time id="time" datetime="2026-01-01T00:00:00Z"></relative-time>');
      await page.settle();
      assert.equal(page.text('#later'), 'Code');
      assert.equal(page.document.querySelector('#time').hasAttribute('lang'), false);
      assert.equal(editor().querySelector('textarea').value, 'ソース');
      assert.equal(page.reloads, 0);
      editorButton('cancelButton').click();
      await page.settle();
      assert.equal(page.reloads, 1);
    });
  }

  it('保存中にポップアップから除外しても、書き込みが完了するまでリロードしない', async () => {
    await openEnterprise();
    const save = await openEditor();
    const writes = holdWrites();
    save();
    await page.settle();
    assert.equal(writes.length, 1);
    assert.equal(editorButton('cancelButton').disabled, true);
    const key = 'exclude@octo.ghe.com:page:/octo/repo';
    page.store[key] = { id: 'test' };
    page.sendMessage({ type: 'applyExclusions', added: [{ key, id: 'test' }] });
    await page.settle();
    page.document.body.insertAdjacentHTML('beforeend', '<button id="later">Code</button>');
    await page.settle();
    assert.equal(page.text('#later'), 'Code');
    assert.equal(page.reloads, 0);
    writes[0]();
    await page.settle();
    assert.equal(page.storageCalls.length, 1);
    assert.equal(page.reloads, 1);
  });

  it('保存をキャンセルする前に除外を解除したら、保留したリロードを取り消す', async () => {
    await openEnterprise();
    const save = await openEditor();
    const reads = page.holdAllItemReads();
    save();
    await page.settle();
    assert.equal(reads.length, 1);
    page.stopHoldingAllItemReads();
    const key = 'exclude@octo.ghe.com:page:/octo/repo';
    page.store[key] = { id: 'test' };
    page.sendMessage({ type: 'applyExclusions', added: [{ key, id: 'test' }] });
    await page.settle();
    page.document.body.insertAdjacentHTML('beforeend', '<button id="later">Code</button>');
    await page.settle();
    assert.equal(page.text('#later'), 'Code');
    assert.equal(page.reloads, 0);
    delete page.store[key];
    page.fireStorageChange({ [key]: { oldValue: { id: 'test' } } });
    await page.settle();
    assert.equal(page.text('#later'), 'コード');
    editorButton('cancelButton').click();
    reads[0]();
    await page.settle();
    assert.deepEqual(page.storageCalls, []);
    assert.equal(page.reloads, 0);
  });
});

describe('*.ghe.com のページでの移動と権限の確認（content.js）', () => {
  let page;
  afterEach(() => page?.close());

  // URLだけが変わる移動を、content.jsが一定間隔（500ms）で見つけ、翻訳し終えるまで待つ
  async function waitForNavigation() {
    await new Promise((resolve) => setTimeout(resolve, 600));
    for (let i = 0; i < 3; i++) await page.settle();
  }
  const accessChecks = () => page.runtimeMessages.filter(({ type }) => type === 'getGheAccess').length;

  async function open() {
    page = await loadPage({
      url: 'https://octo.ghe.com/octo/repo/pull/1',
      body: NAV,
      settings: { language: 'ja' },
      onRuntimeMessage: async ({ type }) => (type === 'getGheAccess' ? { allowed: true } : { translations: DICT })
    });
    for (let i = 0; i < 3; i++) await page.settle();
    assert.equal(accessChecks(), 1);
  }

  it('ハッシュやクエリだけが変わっても、権限を確かめ直さない', async () => {
    await open();
    page.window.location.hash = '#L10';
    await waitForNavigation();
    page.window.history.pushState({}, '', '/octo/repo/pull/1?tab=files');
    await waitForNavigation();
    assert.equal(accessChecks(), 1);
    assert.equal(page.text('#a'), 'コード');
  });

  it('パスが変わったら、権限を確かめ直してから翻訳する', async () => {
    await open();
    page.navigate('/octo/repo/issues', NAV);
    await waitForNavigation();
    assert.equal(accessChecks(), 2);
    assert.equal(page.text('#a'), 'コード');
  });

  it('中身が入れ替わったあとでパスだけが変わったら、ユーザーが付けた名前を原文に戻す', async () => {
    await open();
    page.navigate('/octo/repo/issues', '<h1 id="name">Code</h1>');
    await waitForNavigation();
    assert.equal(page.text('#name'), 'コード');
    page.window.history.pushState({}, '', '/octo/repo/milestone/2');
    await waitForNavigation();
    await page.settle();
    assert.equal(page.text('#name'), 'Code');
  });
});

describe('*.ghe.com のページの除外（ポップアップ）', () => {
  let popup;
  afterEach(() => popup?.close());

  const pageInfo = { host: 'octo.ghe.com', path: '/octo/repo/pull/1', repository: 'octo/repo' };
  const $ = (selector) => popup.document.querySelector(selector);
  async function toggle(selector, checked) {
    $(selector).checked = checked;
    $(selector).dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    for (let i = 0; i < 3; i++) await popup.tick();
  }

  it('ホストを入れたキーで保存し、タブにもそのキーを伝える', async () => {
    popup = await loadPopup({ pageInfo });
    await toggle('#exclude-repo-toggle', true);
    const key = 'exclude@octo.ghe.com:repo:octo/repo';
    assert.deepEqual(popup.storageCalls.map(({ items }) => Object.keys(items)), [[key]]);
    assert.deepEqual(popup.tabMessages.at(-1).message, { type: 'applyExclusions', added: [{ key, id: popup.store[key].id }] });
    assert.equal($('#status').textContent, 'pageExcludedStatus');
  });

  it('github.comで除外した同じリポジトリは、*.ghe.com のページではOFFで表示する', async () => {
    popup = await loadPopup({ pageInfo, settings: { 'exclude:repo:octo/repo': { at: 'x' } } });
    assert.equal($('#exclude-repo-toggle').checked, false);
    assert.notEqual($('#status').textContent, 'pageExcludedStatus');
  });

  it('*.ghe.com で除外したリポジトリは、そのホストのページでONで表示し、解除するとそのキーを消す', async () => {
    popup = await loadPopup({ pageInfo, settings: { 'exclude@octo.ghe.com:repo:octo/repo': { at: 'x' } } });
    assert.equal($('#exclude-repo-toggle').checked, true);
    await toggle('#exclude-repo-toggle', false);
    assert.deepEqual(popup.storageCalls, [{ method: 'remove', keys: 'exclude@octo.ghe.com:repo:octo/repo' }]);
  });
});

describe('オプション画面の *.ghe.com 対応', () => {
  let options;
  afterEach(() => options?.close());

  const $ = (selector) => options.document.querySelector(selector);

  it('除外の一覧では、*.ghe.com の除外にホストを付け、リンク先もそのホストにする', async () => {
    options = await loadOptions({
      settings: {
        'exclude:repo:octo/repo': { at: '2026-01-01T00:00:00.000Z' },
        'exclude@octo.ghe.com:repo:octo/repo': { at: '2026-01-02T00:00:00.000Z' },
        'exclude@octo.ghe.com:page:/settings/profile': { at: '2026-01-03T00:00:00.000Z' }
      }
    });
    const links = [...options.document.querySelectorAll('#exclusions a')].map((a) => [a.textContent, a.href]);
    assert.deepEqual(links, [
      ['octo/repo', 'https://github.com/octo/repo'],
      ['octo.ghe.com/octo/repo', 'https://octo.ghe.com/octo/repo'],
      ['octo.ghe.com/settings/profile', 'https://octo.ghe.com/settings/profile']
    ]);
  });

  it('*.ghe.com の除外を削除すると、そのホストのキーだけを消す', async () => {
    options = await loadOptions({
      settings: {
        'exclude:repo:octo/repo': { at: '2026-01-01T00:00:00.000Z' },
        'exclude@octo.ghe.com:repo:octo/repo': { at: '2026-01-02T00:00:00.000Z' }
      }
    });
    [...options.document.querySelectorAll('#exclusions tr')].find((tr) => tr.dataset.host === 'octo.ghe.com').querySelector('button').click();
    await options.flush();
    assert.deepEqual(options.storageCalls, [{ method: 'remove', keys: 'exclude@octo.ghe.com:repo:octo/repo' }]);
    assert.deepEqual([...options.document.querySelectorAll('#exclusions a')].map((a) => a.textContent), ['octo/repo']);
  });

  async function add(input) {
    $('#enterprise-host').value = input;
    $('#enterprise-allow').click();
    await options.flush();
  }

  it('複数のホストを個別に許可して選んだ1件だけを取り消す', async () => {
    options = await loadOptions({ hash: '#enterprise' });
    assert.equal($('#enterprise-firefox-note').hidden, true);
    assert.equal($('#enterprise-status').textContent, 'enterpriseNotAllowedStatus');
    await add('Octo');
    await add('https://other.ghe.com/');
    assert.deepEqual(options.permissionCalls, [
      { method: 'request', origins: [GHE_ORIGIN] },
      { method: 'request', origins: [OTHER] }
    ]);
    assert.equal($('#enterprise-status').textContent, 'enterpriseAllowedStatus');
    assert.equal($('#enterprise-host').value, '');
    assert.deepEqual([...options.document.querySelectorAll('#enterprise-sites code')].map((el) => el.textContent),
      ['octo.ghe.com', 'other.ghe.com']);
    $('#enterprise-sites button').click();
    await options.flush();
    assert.deepEqual(options.permissionCalls.at(-1), { method: 'remove', origins: [GHE_ORIGIN] });
    assert.deepEqual([...options.grantedOrigins], [OTHER]);
    assert.equal($('#enterprise-sites code').textContent, 'other.ghe.com');
  });

  it('貼り付けたURLのホストだけを許可し、別のページも同じサイトとして扱う', async () => {
    options = await loadOptions({ hash: '#enterprise' });
    await add('https://octo.ghe.com/orgs/x?tab=projects#abc');
    assert.equal($('#enterprise-sites code').textContent, 'octo.ghe.com');
    assert.equal($('#enterprise-host').value, '');
    await add('https://OCTO.ghe.com/another/path');
    assert.equal($('#enterprise-error').textContent, 'enterpriseDuplicate');
    assert.deepEqual(options.permissionCalls, [{ method: 'request', origins: [GHE_ORIGIN] }]);
    assert.deepEqual(options.storageCalls, []);
    assert.deepEqual(options.openedUrls, []);
  });

  it('不正な入力や重複では権限を求めない', async () => {
    options = await loadOptions({ grantedOrigins: [GHE_ORIGIN] });
    await add('*.ghe.com');
    assert.equal($('#enterprise-error').textContent, 'enterpriseInvalidHost');
    await add('OCTO.ghe.com');
    assert.equal($('#enterprise-error').textContent, 'enterpriseDuplicate');
    assert.deepEqual(options.permissionCalls, []);
  });

  it('許可が拒否されたら入力を保持する', async () => {
    options = await loadOptions({ permissionRequestResult: false });
    await add('octo');
    assert.equal($('#enterprise-status').textContent, 'enterpriseNotAllowedStatus');
    assert.equal($('#enterprise-error').textContent, 'enterpriseDenied');
    assert.equal($('#enterprise-host').value, 'octo');
    assert.equal($('#enterprise-allow').disabled, false);
  });

  it('Firefoxで一括許可を有効にすると、個別追加の案内から取り消し手順に切り替わる', async () => {
    options = await loadOptions({ firefox: true, hash: '#enterprise' });
    assert.equal($('#enterprise-firefox-note').hidden, false);
    options.setPermissionGranted(WILDCARD, true);
    await options.flush();
    assert.equal($('#enterprise-firefox-note').hidden, true);
    assert.equal($('#enterprise-wildcard').hidden, false);
    assert.equal($('#enterprise-status').textContent, 'enterpriseNotAllowedStatus');
    assert.equal($('#enterprise-allow').disabled, true);
    assert.equal($('#enterprise-sites code'), null);
    $('#enterprise-revoke-all').click();
    await options.flush();
    assert.equal($('#enterprise-firefox-note').hidden, false);
    assert.equal($('#enterprise-wildcard').hidden, true);
    assert.equal($('#enterprise-allow').disabled, false);
  });

  it('以前の一括許可だけを取り消してから個別に追加できる', async () => {
    options = await loadOptions({ grantedOrigins: [WILDCARD, OTHER, 'https://github.com/*'] });
    assert.equal($('#enterprise-wildcard').hidden, false);
    assert.equal($('#enterprise-allow').disabled, true);
    $('#enterprise-revoke-all').click();
    await options.flush();
    assert.deepEqual(options.permissionCalls, [{ method: 'remove', origins: [WILDCARD] }]);
    assert.equal($('#enterprise-wildcard').hidden, true);
    await add('octo');
    assert.deepEqual([...options.grantedOrigins], [OTHER, 'https://github.com/*', GHE_ORIGIN]);
  });

  it('登録や解除に失敗したら再試行できる', async () => {
    for (const grantedOrigins of [[GHE_ORIGIN], []]) {
      options = await loadOptions({ grantedOrigins, gheSyncOk: false });
      assert.deepEqual(options.runtimeMessages, [{ type: 'syncGheContentScripts' }]);
      assert.equal($('#enterprise-status').textContent, 'enterpriseRegistrationError');
      assert.equal($('#enterprise-retry').hidden, false);
      options.setGheSyncOk(true);
      $('#enterprise-retry').click();
      await options.flush();
      assert.equal($('#enterprise-status').textContent, grantedOrigins.length ? 'enterpriseAllowedStatus' : 'enterpriseNotAllowedStatus');
      assert.equal($('#enterprise-retry').hidden, true);
      options.close();
    }
  });

  it('ブラウザー側での変更を反映する', async () => {
    options = await loadOptions();
    options.setPermissionGranted(OTHER, true);
    await options.flush();
    assert.equal($('#enterprise-sites code').textContent, 'other.ghe.com');
    options.setPermissionGranted(OTHER, false);
    await options.flush();
    assert.equal($('#enterprise-sites code'), null);
  });

  it('権限取得エラーから再試行で戻れる', async () => {
    options = await loadOptions();
    options.failPermissions();
    await add('octo');
    assert.equal($('#enterprise-error').textContent, 'enterprisePermissionError');
    assert.equal($('#enterprise-status').textContent, 'enterpriseLoadError');
    assert.equal($('#enterprise-retry').hidden, false);
    options.failPermissions(null);
    $('#enterprise-retry').click();
    await options.flush();
    assert.equal($('#enterprise-allow').disabled, false);
    assert.equal($('#enterprise-retry').hidden, true);
    assert.equal($('#enterprise-error').textContent, '');
  });
});
