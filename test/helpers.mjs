// content.jsをjsdom上で実行するためのテストヘルパー
//
// content.jsは即時関数で何もexportしないため、関数単位ではなく
// 「疑似的なGitHubページにスクリプトを注入し、翻訳後のDOMを検証する」形でテストする。
// chrome.* APIとfetchは最小限のモックに差し替える。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharedSource = fs.readFileSync(path.join(root, 'shared.js'), 'utf8');
const contentSource = fs.readFileSync(path.join(root, 'content.js'), 'utf8');
const cloakSource = fs.readFileSync(path.join(root, 'cloak.js'), 'utf8');

// 辞書の文から<a>などのタグを取り除き、画面に表示される文字だけにする。比較のためだけに使い、結果をHTMLとして扱わない
export function stripTags(text) {
  return text.split(/<\/?[a-z]+>/).join('');
}

export function readRepoFile(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

// jsdomは解析したセレクターをキャッシュするが、content.jsの対象・除外のセレクターは長すぎてキャッシュに入らず、
// 要素を調べるたびに解析し直す。長いセレクターリストだけトップレベルのカンマで分け、短いセレクターとして
// 評価するようにDOM APIを包む（テスト環境専用の回避策）
const LONG_SELECTOR_LENGTH = 2048;

// 前後の空白は、エスケープされた空白のこともあるので取り除かない
function splitSelectorList(selector) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '\\') {
      // エスケープされた文字は、カンマ・かっこ・引用符でも区切りとして扱わない
      i++;
    } else if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(' || ch === '[') {
      depth++;
    } else if (ch === ')' || ch === ']') {
      depth--;
    } else if (ch === ',' && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts;
}

// セレクターに一致する要素が必ず持つ、タグ名・id・クラス・属性名の条件を取り出す。一番右の、要素そのものの条件だけを
// 見る。:is()や:not()の中は見ないので、条件を満たしても一致するとは限らない（満たさなければ必ず一致しない）。
// エスケープやASCII以外の文字を含む名前は正しく取り出せないので、条件なしにして必ずmatchesで調べる
function requirementsOf(selector) {
  if (selector.includes('\\')) return [];
  const unquoted = selector.replace(/"[^"]*"|'[^']*'/g, '');
  if (/[^\x00-\x7f]/.test(unquoted)) return [];
  let rest = unquoted.replace(/\[\s*([\w-]+)[^\]]*\]/g, '[$1]');
  for (let previous; previous !== rest;) {
    previous = rest;
    rest = rest.replace(/\([^()]*\)/g, '');
  }
  const target = rest.trim().split(/[\s>+~]+/).at(-1).replace(/::?[\w-]+/g, '');
  const names = (pattern) => [...target.matchAll(pattern)].map(([, name]) => name);
  return [
    ...names(/^([a-z][\w-]*)/gi).map((name) => (el) => el.localName.toLowerCase() === name.toLowerCase()),
    ...names(/#([\w-]+)/g).map((name) => (el) => el.id === name),
    ...names(/\.([\w-]+)/g).map((name) => (el) => el.classList.contains(name)),
    ...names(/\[([\w-]+)/g).map((name) => (el) => el.hasAttribute(name))
  ];
}

// 分けたセレクターと、その条件。セレクターの文字列ごとに一度だけ作る。条件を満たさないとmatchesを呼ばず、構文の
// 誤りに気づけないので、作るときにすべてcheckSyntaxで確かめる（誤りがあれば例外になり、記録も残らない）
const selectorParts = new Map();
function partsOf(selector, checkSyntax) {
  if (!selectorParts.has(selector)) {
    const parts = splitSelectorList(selector);
    parts.forEach(checkSyntax);
    selectorParts.set(selector, parts.map((part) => ({ part, requirements: requirementsOf(part) })));
  }
  return selectorParts.get(selector);
}

function patchLongSelectors(window) {
  const isLong = (selector) => typeof selector === 'string' && selector.length > LONG_SELECTOR_LENGTH;
  const { Element, Document } = window;
  const { matches, closest, querySelectorAll: elementQsa } = Element.prototype;
  const documentQsa = Document.prototype.querySelectorAll;
  // ほとんどのセレクターは条件を満たさないので、時間のかかるmatchesを呼ばずに済む
  const matchesLong = (el, selector) => partsOf(selector, (part) => matches.call(el, part)).some(({ part, requirements }) =>
    requirements.every((isMet) => isMet(el)) && matches.call(el, part));

  Element.prototype.matches = function (selector) {
    return isLong(selector) ? matchesLong(this, selector) : matches.call(this, selector);
  };
  Element.prototype.closest = function (selector) {
    if (!isLong(selector)) return closest.call(this, selector);
    for (let el = this; el; el = el.parentElement) {
      if (matchesLong(el, selector)) return el;
    }
    return null;
  };
  // 戻り値はNodeListではなく配列だが、content.jsはforEachしか使わない
  const patchQsa = (original) => function (selector) {
    if (!isLong(selector)) return original.call(this, selector);
    // 調べる要素がなくても、構文の誤りはエラーにする
    partsOf(selector, (part) => original.call(this, part));
    return [...original.call(this, '*')].filter((el) => matchesLong(el, selector));
  };
  Element.prototype.querySelectorAll = patchQsa(elementQsa);
  Document.prototype.querySelectorAll = patchQsa(documentQsa);
}

// マクロタスク1回分待つ。初回翻訳（設定取得→辞書fetch→translateAll）の
// Promiseチェーンはこれで完了する
// chrome.storageの書き込み失敗と同じく、コールバックの実行中だけchrome.runtime.lastErrorを設定する
function failWithLastError(window, message, callback) {
  window.chrome.runtime.lastError = { message };
  try {
    callback?.();
  } finally {
    delete window.chrome.runtime.lastError;
  }
}

function tick(window) {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

/**
 * popup.htmlをjsdom上で開き、shared.jsとpopup.jsを実行する。
 * chrome.storage.localへの書き込みはstorageCallsに記録する。
 *
 * @param {object} [options]
 * @param {object} [options.settings] chrome.storage.localに保存済みの値
 * @param {string} [options.uiLanguage] chrome.i18n.getUILanguage()の戻り値
 * @param {{ host?: string, path: string, repository: string | null } | null} [options.pageInfo]
 *   表示中のタブのcontent.jsが返すページの情報。nullならcontent.jsのないタブ
 * @param {boolean} [options.failAllItemReads] 開いた時点から、全項目の読み込み（除外の読み込み）を失敗させる
 * @param {boolean} [options.holdInitialPageInfo] 開いた時点から、ページの情報の問い合わせへの応答を止める
 */
export async function loadPopup({ settings = {}, uiLanguage = 'ja', pageInfo = null, failAllItemReads = false, holdInitialPageInfo = false } = {}) {
  const dom = new JSDOM(readRepoFile('popup.html'), {
    url: 'chrome-extension://test/popup.html',
    runScripts: 'outside-only'
  });
  const { window } = dom;
  const storageCalls = [];
  // chrome.tabs.sendMessageで表示中のタブに送ったメッセージ
  const tabMessages = [];
  const languages = readRepoFile('languages.json');

  // 書き込みはstoreにも反映し、あとの読み込みで返す。ほかの画面での変更はstoreを直接書き換えて再現する
  const store = JSON.parse(JSON.stringify(settings));
  // failStorageWrites()で設定する、書き込み失敗時のエラーメッセージ
  let writeError = null;
  // failStorageReads()で設定する、読み込み失敗時のエラーメッセージ。
  // failAllItemReadsなら、全項目の読み込み（get(null)。除外の読み込みに使う）だけを開いた時点から失敗させる
  let readError = failAllItemReads ? 'Storage read failed' : null;
  let readErrorOnlyAllItems = failAllItemReads;
  // holdStorageReads()・holdPageInfoResponses()で止めている応答。nullなら止めずにすぐ返す
  let heldReads = null;
  let heldPageInfo = holdInitialPageInfo ? [] : null;
  // onTabMessage()で設定する、タブ（content.js）がメッセージを受け取ったときの動き
  let tabMessageHandler = null;
  const popupChangeListeners = [];
  window.chrome = {
    runtime: { getURL: (p) => `chrome-extension://test/${p}`, openOptionsPage: () => storageCalls.push({ method: 'openOptionsPage' }) },
    i18n: {
      // 置換文字列がどう渡されたか分かるよう、"キー(置換文字列)"の形で返す
      getMessage: (key, substitutions) =>
        substitutions ? `${key}(${[].concat(substitutions).join(',')})` : key,
      getUILanguage: () => uiLanguage
    },
    storage: {
      local: {
        // 実際のstorageと同じく、呼ばれた時点のstoreを返す（止めている間の読み込みも、呼ばれた時点の内容）
        get: (defaults, callback) => {
          if (readError && (!readErrorOnlyAllItems || defaults === null)) return failWithLastError(window, readError, callback);
          const snapshot = { ...defaults, ...JSON.parse(JSON.stringify(store)) };
          const respond = () => callback(snapshot);
          if (heldReads) heldReads.push(respond);
          else respond();
        },
        // jsdom側で作られたオブジェクトはプロトタイプが別物でdeepEqualが通らないため詰め替える
        set: (items, callback) => {
          if (writeError) return failWithLastError(window, writeError, callback);
          storageCalls.push({ method: 'set', items: JSON.parse(JSON.stringify(items)) });
          Object.assign(store, JSON.parse(JSON.stringify(items)));
          callback?.();
        },
        remove: (keys, callback) => {
          if (writeError) return failWithLastError(window, writeError, callback);
          storageCalls.push({ method: 'remove', keys });
          [].concat(keys).forEach((key) => delete store[key]);
          callback?.();
        }
      },
      onChanged: { addListener: (listener) => popupChangeListeners.push(listener) }
    },
    // 表示中のタブ（id: 1）。pageInfoがnullなら、content.jsのないタブ（GitHub以外）として
    // sendMessageを失敗させる
    tabs: {
      query: async () => [{ id: 1 }],
      sendMessage: async (tabId, message) => {
        tabMessages.push({ tabId, message: JSON.parse(JSON.stringify(message)) });
        tabMessageHandler?.(message);
        // 問い合わせた時点のページの情報を返す（止めている場合は、解除されるまで待ってから返す）
        const info = pageInfo;
        if (message.type === 'getPageInfo' && heldPageInfo) await new Promise((resolve) => heldPageInfo.push(resolve));
        if (!info) throw new Error('Could not establish connection. Receiving end does not exist.');
        return message.type === 'getPageInfo' ? info : undefined;
      }
    }
  };
  window.fetch = async () => ({ ok: true, json: async () => JSON.parse(languages) });

  window.eval(sharedSource);
  // popup.jsは開いている間、表示中のタブのページを一定間隔で問い合わせ直す（setInterval）。
  // テストがinitializeの完了前にclose()しても、あとから登録されたタイマーでプロセスが
  // 終わらなくならないよう、登録したタイマーを覚えてclose()で止め、閉じたあとは登録しない
  let closed = false;
  const intervals = [];
  const originalSetInterval = window.setInterval.bind(window);
  window.setInterval = (...args) => {
    if (closed) return 0;
    const id = originalSetInterval(...args);
    intervals.push(id);
    return id;
  };

  window.eval(readRepoFile('popup.js'));
  // 言語一覧→保存済み設定・除外・ページの情報の順に非同期で読み込むため、数回待つ
  for (let i = 0; i < 5; i++) await tick(window);

  return {
    window,
    document: window.document,
    storageCalls,
    store,
    tabMessages,
    tick: () => tick(window),
    // 以降のchrome.storage.localへの書き込みを失敗させる（容量超過など）
    failStorageWrites(message = 'QUOTA_BYTES quota exceeded') {
      writeError = message;
    },
    // 以降のchrome.storage.localからの読み込みを失敗させる（書き込みは成功する）
    failStorageReads(message = 'Storage read failed') {
      readError = message;
      readErrorOnlyAllItems = false;
    },
    // failStorageReads()・failAllItemReadsで失敗させていた読み込みを、成功するように戻す
    restoreStorageReads() {
      readError = null;
    },
    // ポップアップを開いたまま、タブのページが変わったこと（「戻る」など）を再現する。
    // 以降の問い合わせにはinfoを返す（nullならcontent.jsのないページ）
    setPageInfo(info) {
      pageInfo = info;
    },
    // ほかの画面でchrome.storage.localが変わったことを通知する（storeは呼び出し側で更新する）
    fireStorageChange(changes) {
      popupChangeListeners.forEach((listener) => listener(changes, 'local'));
    },
    // タブがメッセージを受け取ったときの動きを設定する（applyExclusionsでリロードを始める、など）
    onTabMessage(handler) {
      tabMessageHandler = handler;
    },
    // 以降のchrome.storage.localの読み込みを止める。戻り値の関数で解除し、止めていた読み込みに答える
    holdStorageReads() {
      heldReads = [];
      return () => {
        const pending = heldReads;
        heldReads = null;
        pending.forEach((respond) => respond());
      };
    },
    // 以降のページの情報の問い合わせ（getPageInfo）への応答を止める。戻り値は止めている応答の配列で、
    // 要素を呼ぶとその問い合わせに答える（順番を入れ替えて答えられる）
    holdPageInfoResponses() {
      heldPageInfo = [];
      return heldPageInfo;
    },
    // 止めているページの情報の問い合わせにすべて答え、以降は止めない
    releasePageInfoResponses() {
      const pending = heldPageInfo ?? [];
      heldPageInfo = null;
      pending.forEach((respond) => respond());
    },
    // <select>の値を変えてchangeイベントを発火する
    select(selector, value) {
      const el = window.document.querySelector(selector);
      el.value = value;
      el.dispatchEvent(new window.Event('change', { bubbles: true }));
    },
    close() {
      closed = true;
      intervals.forEach((id) => window.clearInterval(id));
      window.close();
    }
  };
}

/**
 * @param {object} options
 * @param {string} options.url ページのURL（パスで翻訳スコープが変わる）
 * @param {string} options.body <body>の中身
 * @param {Record<string, string>} [options.dict] 辞書（translationsの中身）
 * @param {object} [options.settings] chrome.storage.localの値（既定値を上書き）
 * @param {() => Promise<Response>} [options.fetchImpl] fetchの差し替え
 * @param {(message: object) => Promise<unknown>} [options.onRuntimeMessage] chrome.runtime.sendMessage（background.jsへの問い合わせ）への応答
 * @param {number} [options.failAllItemReads] 最初のこの回数だけ、全項目の読み込み（get(null)）を失敗させる
 * @param {string} [options.uiLanguage] chrome.i18n.getUILanguage()の戻り値
 * @param {{ painted?: boolean, holdRead?: boolean, beforeContent?: (page: { store: object, window: Window }) => void }} [options.cloak] content.jsの前にcloak.jsを実行する。
 *   paintedなら、すでに画面が描画されたことにする。holdReadなら、cloak.jsの設定の読み込みをanswerCloakRead()まで待たせる。
 *   beforeContentは、content.jsの直前に呼ぶ（保存済みの設定などを変えられる）
 */
export async function loadPage({ url, body, dict = {}, settings = {}, fetchImpl, uiLanguage = 'ja', failAllItemReads = 0, onRuntimeMessage, cloak } = {}) {
  // fetchされたURL。どの言語の辞書を読みに行ったかの確認に使う
  const fetchedUrls = [];
  // console.error()の出力（辞書読み込み失敗時など、content.jsが意図して出すもの）
  const consoleErrors = [];
  // タイマー・requestAnimationFrame・MutationObserver等のコールバック内で発生した
  // 未捕捉例外。jsdomはこれを'error'ではなく'jsdomError'として通知するため、
  // 購読しないと握りつぶされ、「翻訳されないこと」を確認するテストが例外による
  // 処理中断でも誤って成功してしまう。検出したらテストを失敗させる
  const exceptions = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('error', (...args) => consoleErrors.push(args));
  // location.reload()の回数。jsdomは画面遷移を実装しておらず'not-implemented'として通知する
  let reloads = 0;
  virtualConsole.on('jsdomError', (error) => {
    if (error.type === 'unhandled-exception') exceptions.push(error.cause ?? error);
    else if (error.type === 'not-implemented' && /navigation/.test(error.message)) reloads++;
  });

  const dom = new JSDOM(`<!doctype html><html><head></head><body>${body}</body></html>`, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole
  });
  const { window } = dom;
  patchLongSelectors(window);

  // chrome.storage.localへの書き込みと、window.openで開いたURL
  const storageCalls = [];
  const openedUrls = [];
  // 書き込みはstoreにも反映し、あとの読み込みで返す
  const store = JSON.parse(JSON.stringify(settings));
  const changeListeners = [];
  const messageListeners = [];
  // chrome.runtime.sendMessageでbackground.jsへ送ったメッセージ
  const runtimeMessages = [];
  // failStorageWrites()で設定する、書き込み失敗時のエラーメッセージ
  let writeError = null;
  // holdAllItemReads()で止めている全項目の読み込み。nullなら止めずにすぐ返す
  let heldAllItemReads = null;
  // 全項目の読み込み（get(null)）の回数
  let allItemReads = 0;
  window.chrome = {
    runtime: {
      id: 'test',
      getURL: (p) => `chrome-extension://test/${p}`,
      getManifest: () => ({ version: '9.9.9' }),
      onMessage: { addListener: (listener) => messageListeners.push(listener) },
      sendMessage: async (message) => {
        runtimeMessages.push(JSON.parse(JSON.stringify(message)));
        if (onRuntimeMessage) return onRuntimeMessage(message);
        if (message.type === 'getGheAccess') return { allowed: true };
        if (message.type === 'getGheLanguages') return JSON.parse(readRepoFile('languages.json'));
        if (message.type === 'getGheDictionary') return { translations: dict };
      }
    },
    i18n: { getMessage: () => '', getUILanguage: () => uiLanguage },
    storage: {
      local: {
        get: (defaults, callback) => {
          if (defaults === null) allItemReads++;
          // 全項目の読み込み（get(null)。除外やユーザー辞書の読み込みに使う）を、最初のfailAllItemReads回だけ失敗させる
          if (defaults === null && failAllItemReads > 0) {
            failAllItemReads--;
            return failWithLastError(window, 'Storage read failed', callback);
          }
          // 呼ばれた時点の内容を返す。holdAllItemReads()で止めている間の全項目の読み込みは、解除まで待たせる
          const snapshot = { ...defaults, ...JSON.parse(JSON.stringify(store)) };
          if (defaults === null && heldAllItemReads) heldAllItemReads.push(() => callback(snapshot));
          else callback(snapshot);
        },
        // jsdom側で作られたオブジェクトはプロトタイプが別物でdeepEqualが通らないため詰め替える
        set: (items, callback) => {
          if (writeError) return failWithLastError(window, writeError, callback);
          storageCalls.push({ method: 'set', items: JSON.parse(JSON.stringify(items)) });
          Object.assign(store, JSON.parse(JSON.stringify(items)));
          callback?.();
        },
        remove: (keys, callback) => {
          if (writeError) return failWithLastError(window, writeError, callback);
          storageCalls.push({ method: 'remove', keys });
          [].concat(keys).forEach((key) => delete store[key]);
          callback?.();
        }
      },
      onChanged: { addListener: (listener) => changeListeners.push(listener) }
    }
  };
  window.open = (openUrl) => {
    openedUrls.push(String(openUrl));
    return null;
  };
  // languages.jsonだけは実ファイルを返し、それ以外（辞書）はdictを返す
  const defaultFetch = async (requestUrl) => {
    if (String(requestUrl).endsWith('/languages.json')) {
      const languages = readRepoFile('languages.json');
      return { ok: true, text: async () => languages, json: async () => JSON.parse(languages) };
    }
    return { ok: true, text: async () => JSON.stringify({ translations: dict }) };
  };
  window.fetch = (requestUrl, ...rest) => {
    fetchedUrls.push(String(requestUrl));
    return (fetchImpl || defaultFetch)(requestUrl, ...rest);
  };

  function throwIfExceptions() {
    if (exceptions.length === 0) return;
    const [first] = exceptions;
    throw new Error(`Unhandled exception in page: ${first?.message ?? first}`, { cause: first });
  }

  window.eval(sharedSource);
  // cloak.jsが付け外しした属性の記録。{ hidden, text }（textはその時点のbodyの文字）
  const cloakChanges = [];
  // cloak.jsがwindowに登録したリスナー（種類ごと）
  const cloakListeners = {};
  // content.jsを実行する前に、cloak.jsがfetchしたURL
  let cloakFetchedUrls = [];
  // holdReadで待たせている、cloak.jsの設定の読み込み
  let heldCloakReads = [];
  if (cloak) {
    const html = window.document.documentElement;
    new window.MutationObserver(() => {
      cloakChanges.push({ hidden: html.hasAttribute('data-github-ui-translator-cloak'), text: window.document.body.textContent });
    }).observe(html, { attributes: true });
    window.performance.getEntriesByType = (type) => (type === 'paint' && cloak.painted ? [{ name: 'first-paint' }] : []);
    const { addEventListener } = window;
    window.addEventListener = (type, listener, options) => {
      cloakListeners[type] = listener;
      addEventListener.call(window, type, listener, options);
    };
    if (cloak.holdRead) heldAllItemReads = heldCloakReads;
    window.eval(cloakSource);
    heldAllItemReads = null;
    window.addEventListener = addEventListener;
    await tick(window);
    cloakFetchedUrls = [...fetchedUrls];
    cloak.beforeContent?.({ store, window });
  }
  window.eval(contentSource);
  await tick(window);
  throwIfExceptions();

  return {
    window,
    document: window.document,
    consoleErrors,
    exceptions,
    cloakChanges,
    cloakListeners,
    cloakFetchedUrls,
    fetchedUrls,
    runtimeMessages,
    storageCalls,
    openedUrls,
    store,
    get reloads() {
      return reloads;
    },
    get allItemReads() {
      return allItemReads;
    },
    // cloak.holdReadで待たせた読み込みに答える
    answerCloakRead() {
      heldCloakReads.forEach((answer) => answer());
      heldCloakReads = [];
    },
    // 以降のchrome.storage.localへの書き込みを失敗させる（容量超過など）
    failStorageWrites(message = 'QUOTA_BYTES quota exceeded') {
      writeError = message;
    },
    // ほかのタブ等でchrome.storage.localが変わったことを通知する（storeは呼び出し側で更新する）
    fireStorageChange(changes) {
      changeListeners.forEach((listener) => listener(changes, 'local'));
    },
    // 以降の全項目の読み込み（get(null)）を止める。戻り値は止めている読み込みの配列で、要素を呼ぶと
    // その読み込みに（呼ばれた時点の内容で）答える。止めるのをやめるにはstopHoldingAllItemReads()を呼ぶ
    holdAllItemReads() {
      heldAllItemReads = [];
      return heldAllItemReads;
    },
    stopHoldingAllItemReads() {
      heldAllItemReads = null;
    },
    // 以降の全項目の読み込み（get(null)）を、count回だけ失敗させる
    failNextAllItemReads(count) {
      failAllItemReads = count;
    },
    // ポップアップからchrome.tabs.sendMessageで送られたメッセージを届け、応答を返す
    sendMessage(message) {
      let response;
      messageListeners.forEach((listener) => listener(message, { id: 'test' }, (value) => { response = value; }));
      return response;
    },
    // GitHubのSPA遷移と同じく、URLを変えてbodyの中身を差し替える
    navigate(pathname, body) {
      window.history.pushState({}, '', pathname);
      window.document.body.innerHTML = body;
    },
    // DOM変更後、MutationObserver→requestAnimationFrame→再翻訳が終わるまで待つ
    async settle() {
      await tick(window);
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      await tick(window);
      throwIfExceptions();
    },
    text(selector) {
      return window.document.querySelector(selector).textContent;
    },
    // afterEachから呼ぶ。settle()を挟まずに終わるテストでも例外を見逃さない
    close() {
      window.close();
      throwIfExceptions();
    }
  };
}

/**
 * options.htmlをjsdom上で開き、shared.jsとoptions.jsを実行する。
 * chrome.storage.localは読み書きできるメモリ上のストアで、書き込みはstorageCallsにも記録する。
 *
 * @param {object} [options]
 * @param {Record<string, Record<string, string>>} [options.dicts] 言語コードごとの辞書（translationsの中身）
 * @param {Array<object>|null} [options.languageList] languages.jsonのlanguagesの代わりに使う一覧（nullなら実ファイル）
 * @param {object} [options.settings] chrome.storage.localに保存済みの値
 * @param {string} [options.uiLanguage] chrome.i18n.getUILanguage()の戻り値
 * @param {boolean} [options.confirmResult] window.confirm()の戻り値
 * @param {string} [options.hash] 開くURLのハッシュ（"#exclusions" など。開くタブが変わる）
 * @param {boolean} [options.firefox] Firefoxの拡張機能のURLで開く
 * @param {number} [options.failAllItemReads] 最初のこの回数だけ、全項目の読み込み（get(null)）を失敗させる
 * @param {string[]} [options.grantedOrigins] 許可済みの任意のホスト権限
 * @param {boolean} [options.permissionRequestResult] chrome.permissions.request()で利用者が許可するか
 * @param {boolean} [options.gheSyncOk] background.jsが *.ghe.com のcontent scriptを登録できたか
 */
export async function loadOptions({ dicts = {}, languageList = null, settings = {}, uiLanguage = 'ja', confirmResult = true, hash = '', firefox = false, failAllItemReads = 0, grantedOrigins = [], permissionRequestResult = true, gheSyncOk = true } = {}) {
  const dom = new JSDOM(readRepoFile('options.html'), {
    url: `${firefox ? 'moz' : 'chrome'}-extension://test/options.html${hash}`,
    runScripts: 'outside-only'
  });
  const { window } = dom;
  const store = JSON.parse(JSON.stringify(settings));
  const storageCalls = [];
  const openedUrls = [];
  const languages = languageList ? JSON.stringify({ languages: languageList }) : readRepoFile('languages.json');
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const changeListeners = [];
  // failStorageWrites()で設定する、書き込み失敗時のエラーメッセージ
  let writeError = null;
  // holdAllItemReads()で止めている全項目の読み込み。nullなら止めずにすぐ返す
  let heldAllItemReads = null;
  // holdWriteCallbacks()で止めている、書き込み完了のコールバック。nullなら止めずにすぐ呼ぶ
  let heldWriteCallbacks = null;
  const completeWrite = (callback) => {
    if (heldWriteCallbacks) heldWriteCallbacks.push(() => callback?.());
    else callback?.();
  };

  window.chrome = {
    runtime: { getURL: (p) => `chrome-extension://test/${p}`, getManifest: () => ({ version: '9.9.9' }) },
    i18n: {
      getMessage: (key, substitutions) =>
        substitutions ? `${key}(${[].concat(substitutions).join(',')})` : key,
      getUILanguage: () => uiLanguage
    },
    storage: {
      local: {
        // nullを渡すと、chrome.storageと同じくすべての値を返す
        get: (defaults, callback) => {
          // 全項目の読み込み（get(null)）を、最初のfailAllItemReads回だけ失敗させる
          if (defaults === null && failAllItemReads > 0) {
            failAllItemReads--;
            return failWithLastError(window, 'Storage read failed', callback);
          }
          if (defaults === null) {
            // 呼ばれた時点の内容を返す。holdAllItemReads()で止めている間は、解除まで待たせる
            const snapshot = copy(store);
            if (heldAllItemReads) heldAllItemReads.push(() => callback(snapshot));
            else callback(snapshot);
            return;
          }
          const result = { ...defaults };
          for (const key of Object.keys(defaults)) if (key in store) result[key] = copy(store[key]);
          callback(result);
        },
        set: (items, callback) => {
          if (writeError) return failWithLastError(window, writeError, callback);
          storageCalls.push({ method: 'set', items: copy(items) });
          Object.assign(store, copy(items));
          completeWrite(callback);
        },
        remove: (keys, callback) => {
          if (writeError) return failWithLastError(window, writeError, callback);
          storageCalls.push({ method: 'remove', keys });
          [].concat(keys).forEach((key) => delete store[key]);
          completeWrite(callback);
        }
      },
      onChanged: { addListener: (listener) => changeListeners.push(listener) }
    }
  };
  window.fetch = async (requestUrl) => {
    const url = String(requestUrl);
    if (url.endsWith('/languages.json')) {
      return { ok: true, text: async () => languages, json: async () => JSON.parse(languages) };
    }
    const code = url.match(/dictionaries\/(.+)\.json$/)?.[1];
    const name = JSON.parse(languages).languages.find((language) => language.code === code)?.name;
    return { ok: true, text: async () => JSON.stringify({ language: code, name, translations: dicts[code] || {} }) };
  };
  window.open = (openUrl) => {
    openedUrls.push(String(openUrl));
    return null;
  };
  window.chrome.tabs = {
    create: async ({ url }) => {
      openedUrls.push(String(url));
    }
  };
  window.confirm = () => confirmResult;
  // chrome.runtime.sendMessage（background.jsへの問い合わせ）。送ったメッセージはruntimeMessagesに記録する
  const runtimeMessages = [];
  let syncOk = gheSyncOk;
  window.chrome.runtime.sendMessage = async (message) => {
    runtimeMessages.push(JSON.parse(JSON.stringify(message)));
    if (message?.type === 'syncGheContentScripts') return { ok: syncOk };
    return undefined;
  };
  // chrome.permissions。許可済みの権限はoriginsで持ち、request・removeの呼び出しはpermissionCallsに記録する
  const origins = new Set(grantedOrigins);
  const permissionCalls = [];
  const permissionListeners = { added: [], removed: [] };
  let permissionError = null;
  const firePermissions = (type, changed) => permissionListeners[type].forEach((listener) => listener({ origins: changed }));
  window.chrome.permissions = {
    getAll: async () => {
      if (permissionError) throw new Error(permissionError);
      return { permissions: ['storage', 'scripting'], origins: [...origins] };
    },
    request: ({ origins: wanted }) => {
      permissionCalls.push({ method: 'request', origins: [...wanted] });
      if (permissionError) return Promise.reject(new Error(permissionError));
      if (!permissionRequestResult) return Promise.resolve(false);
      wanted.forEach((origin) => origins.add(origin));
      firePermissions('added', wanted);
      return Promise.resolve(true);
    },
    remove: ({ origins: wanted }) => {
      permissionCalls.push({ method: 'remove', origins: [...wanted] });
      if (permissionError) return Promise.reject(new Error(permissionError));
      wanted.forEach((origin) => origins.delete(origin));
      firePermissions('removed', wanted);
      return Promise.resolve(true);
    },
    onAdded: { addListener: (listener) => permissionListeners.added.push(listener) },
    onRemoved: { addListener: (listener) => permissionListeners.removed.push(listener) }
  };

  window.eval(sharedSource);
  window.eval(readRepoFile('options.js'));
  // 言語一覧→保存済み設定→辞書→ユーザー辞書の順に非同期で読み込むため、数回待つ
  for (let i = 0; i < 5; i++) await tick(window);

  return {
    window,
    document: window.document,
    store,
    storageCalls,
    openedUrls,
    permissionCalls,
    runtimeMessages,
    grantedOrigins: origins,
    // 以降、background.jsが *.ghe.com のcontent scriptを登録できたかを変える
    setGheSyncOk(ok) {
      syncOk = ok;
    },
    // ブラウザーの拡張機能の設定画面など、ほかの場所で権限を変えたことを再現する
    setPermissionGranted(origin, granted) {
      if (granted) origins.add(origin);
      else origins.delete(origin);
      firePermissions(granted ? 'added' : 'removed', [origin]);
    },
    // 以降のchrome.permissionsの呼び出しを失敗させる
    failPermissions(message = 'Permission error') {
      permissionError = message;
    },
    // ほかのタブ等でchrome.storage.localが変わったことを通知する（storeは呼び出し側で更新する）
    fireStorageChange(changes) {
      changeListeners.forEach((listener) => listener(changes, 'local'));
    },
    // 以降の全項目の読み込み（get(null)）を止める。戻り値は止めている読み込みの配列で、要素を呼ぶと
    // その読み込みに（呼ばれた時点の内容で）答える（順番を入れ替えて答えられる）
    holdAllItemReads() {
      heldAllItemReads = [];
      return heldAllItemReads;
    },
    stopHoldingAllItemReads() {
      heldAllItemReads = null;
    },
    // 以降の書き込みは、storeへはすぐ反映するが、完了のコールバックを止める（storage.onChangedが
    // 完了のコールバックより先に届く順番を再現する）。戻り値は止めているコールバックの配列
    holdWriteCallbacks() {
      heldWriteCallbacks = [];
      return heldWriteCallbacks;
    },
    // 以降のchrome.storage.localへの書き込みを失敗させる（容量超過など）
    failStorageWrites(message = 'QUOTA_BYTES quota exceeded') {
      writeError = message;
    },
    tick: () => tick(window),
    async flush() {
      for (let i = 0; i < 5; i++) await tick(window);
    },
    close() {
      window.close();
    }
  };
}
