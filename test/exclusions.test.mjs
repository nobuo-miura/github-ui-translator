// 翻訳しないページ・リポジトリ（ポップアップ・content.js・オプションページ・shared.js）のテスト
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { loadOptions, loadPage, loadPopup, readRepoFile } from './helpers.mjs';

const DICT = { Code: 'コード' };
const NAV = '<nav><a id="a" href="/octo/repo">Code</a></nav>';

function loadShared() {
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  window.chrome = { runtime: { getURL: (p) => p }, i18n: { getMessage: () => '', getUILanguage: () => 'ja' } };
  window.eval(readRepoFile('shared.js'));
  return window.GitHubUITranslator;
}

const plain = (value) => JSON.parse(JSON.stringify(value));

// chrome.storage.localに保存済みの除外（1件ごとのキー）。並び順を決めるため、追加日時は1秒ずつずらす
function stored({ pages = [], repos = [] } = {}) {
  const items = {};
  let second = 0;
  const at = () => new Date(Date.UTC(2026, 0, 1, 0, 0, second++)).toISOString();
  for (const value of repos) items[`exclude:repo:${value}`] = { at: at() };
  for (const value of pages) items[`exclude:page:${value}`] = { at: at() };
  return items;
}

// 保存済みの除外キーの一覧（追加日時は見ない）
function storedKeys(store) {
  return Object.keys(store).filter((key) => key.startsWith('exclude:')).sort();
}

// ほかのタブ・画面で除外を追加・削除したことを、storeの更新とstorage.onChangedの通知で再現する
function changeStored(target, { add = {}, remove = [] }) {
  const changes = {};
  for (const [key, value] of Object.entries(add)) {
    target.store[key] = value;
    changes[key] = { newValue: value };
  }
  for (const key of remove) {
    changes[key] = { oldValue: target.store[key] };
    delete target.store[key];
  }
  target.fireStorageChange(changes);
}

// SPA遷移後、ページ移動の検知→翻訳の開始（辞書の読み込み）→翻訳まで待つ
async function settleNavigation(page) {
  for (let i = 0; i < 3; i++) await page.settle();
}

// URLだけが変わる遷移を、content.jsが一定間隔（500ms）でパスを比べて見つけるまで待つ
const waitForNavigationPoll = () => new Promise((resolve) => setTimeout(resolve, 600));

// リポジトリのページにだけあるheadのmeta（content.jsはこれでリポジトリのページと確かめる）
function addRepositoryMeta(page, nwo) {
  const meta = page.document.createElement('meta');
  meta.name = 'octolytics-dimension-repository_nwo';
  meta.content = nwo;
  page.document.head.appendChild(meta);
}

// resolve()を呼ぶまで完了しないPromise
function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

describe('除外の判定（shared.js）', () => {
  const shared = loadShared();

  it('パスの末尾のスラッシュを除き、オーナー名・リポジトリ名だけを小文字にする', () => {
    assert.equal(shared.normalizePagePath('/Octo/Repo/blob/Main/README.md/'), '/octo/repo/blob/Main/README.md');
    assert.equal(shared.normalizePagePath('/'), '/');
    assert.equal(shared.normalizePagePath(''), '/');
  });

  it('リポジトリのページからowner/repoを取り出す', () => {
    assert.equal(shared.repositoryFromPath('/Octo/Repo/pull/1'), 'octo/repo');
    assert.equal(shared.repositoryFromPath('/octo/repo'), 'octo/repo');
  });

  it('リポジトリでないページではnullを返す', () => {
    for (const path of ['/', '/octo', '/settings/profile', '/orgs/octo/people', '/notifications', '/marketplace/actions', '/users/octo/projects/1']) {
      assert.equal(shared.repositoryFromPath(path), null, path);
    }
  });

  it('ページはパスの完全一致、リポジトリはその配下のすべてのページで除外する', () => {
    const exclusions = { excludedPages: ['/octo/repo/pull/1'], excludedRepos: ['other/repo'] };
    assert.equal(shared.isPathExcluded('/Octo/Repo/pull/1/', exclusions), true);
    assert.equal(shared.isPathExcluded('/octo/repo/pull/2', exclusions), false);
    assert.equal(shared.isPathExcluded('/other/repo/issues', exclusions), true);
    assert.equal(shared.isPathExcluded('/other/repository', exclusions), false);
    assert.equal(shared.isPathExcluded('/octo/repo', {}), false);
  });

  it('1件ごとのキーから、追加した順の一覧を作る。ほかのキーは無視する', () => {
    const items = {
      'exclude:page:/b': { at: '2026-01-02T00:00:00.000Z' },
      'exclude:page:/a': { at: '2026-01-01T00:00:00.000Z' },
      'exclude:repo:octo/repo': { at: '2026-01-03T00:00:00.000Z' },
      'userDict:ja:Code': { t: 'コード' },
      language: 'ja'
    };
    assert.deepEqual(plain(shared.exclusionsFromItems(items)), { excludedPages: ['/a', '/b'], excludedRepos: ['octo/repo'] });
  });

  it('storage.onChangedの変更（追加・削除）を一覧に反映する', () => {
    const before = { excludedPages: ['/a'], excludedRepos: ['octo/repo'] };
    const after = shared.applyExclusionChanges(before, {
      'exclude:page:/b': { newValue: { at: 'x' } },
      'exclude:repo:octo/repo': { oldValue: { at: 'x' } },
      language: { newValue: 'ja' }
    });
    assert.deepEqual(plain(after), { excludedPages: ['/a', '/b'], excludedRepos: [] });
    assert.deepEqual(plain(before), { excludedPages: ['/a'], excludedRepos: ['octo/repo'] });
  });
});

describe('除外したページの翻訳（content.js）', () => {
  let page;
  afterEach(() => page?.close());

  it('除外したページでは翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/pull/1', dict: DICT, body: NAV, settings: stored({ pages: ['/octo/repo/pull/1'] }) });
    assert.equal(page.text('#a'), 'Code');
  });

  it('除外したリポジトリの配下のページでは翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/Octo/Repo/issues', dict: DICT, body: NAV, settings: stored({ repos: ['octo/repo'] }) });
    assert.equal(page.text('#a'), 'Code');
  });

  it('除外していないページは翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/pull/2', dict: DICT, body: NAV, settings: stored({ pages: ['/octo/repo/pull/1'] }) });
    assert.equal(page.text('#a'), 'コード');
  });

  it('ポップアップの問い合わせに、パスとリポジトリを返す', async () => {
    page = await loadPage({ url: 'https://github.com/Octo/Repo/pull/1?tab=files#diff', dict: DICT, body: NAV });
    addRepositoryMeta(page, 'Octo/Repo');
    assert.deepEqual(plain(page.sendMessage({ type: 'getPageInfo' })), { host: 'github.com', path: '/octo/repo/pull/1', repository: 'octo/repo' });
  });

  it('metaのない設定画面でも、リポジトリのヘッダーがあればリポジトリを返す', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo/settings/rules', dict: DICT, body: `<div id="repository-container-header"></div>${NAV}` });
    assert.equal(page.sendMessage({ type: 'getPageInfo' }).repository, 'octo/repo');
  });

  it('パスがリポジトリの形でも、リポジトリのページと確かめられなければリポジトリを返さない', async () => {
    page = await loadPage({ url: 'https://github.com/customer-terms/general-terms', dict: DICT, body: NAV });
    assert.deepEqual(plain(page.sendMessage({ type: 'getPageInfo' })), { host: 'github.com', path: '/customer-terms/general-terms', repository: null });
  });

  it('metaのリポジトリがパスと違えば、リポジトリを返さない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    addRepositoryMeta(page, 'other/repo');
    assert.equal(page.sendMessage({ type: 'getPageInfo' }).repository, null);
  });

  it('翻訳がOFFでも、ポップアップの問い合わせには答える', async () => {
    page = await loadPage({ url: 'https://github.com/settings/profile', dict: DICT, body: NAV, settings: { enabled: false } });
    assert.deepEqual(plain(page.sendMessage({ type: 'getPageInfo' })), { host: 'github.com', path: '/settings/profile', repository: null });
  });

  it('言語を自動で判定している間に除外されたページは、判定のあとも翻訳しない', async () => {
    const languagesLoaded = deferred();
    const languages = readRepoFile('languages.json');
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      body: NAV,
      uiLanguage: 'ja',
      fetchImpl: async (requestUrl) => {
        if (String(requestUrl).endsWith('/languages.json')) {
          await languagesLoaded.promise;
          return { ok: true, text: async () => languages, json: async () => JSON.parse(languages) };
        }
        return { ok: true, text: async () => JSON.stringify({ translations: DICT }) };
      }
    });
    changeStored(page, { add: stored({ repos: ['octo/repo'] }) });
    languagesLoaded.resolve();
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'Code');
  });

  it('辞書を読み込んでいる間に除外されたページは翻訳せず、除外を解除したら翻訳する', async () => {
    const dictionaryLoaded = deferred();
    const languages = readRepoFile('languages.json');
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      body: NAV,
      settings: { language: 'ja' },
      fetchImpl: async (requestUrl) => {
        if (String(requestUrl).endsWith('/languages.json')) {
          return { ok: true, text: async () => languages, json: async () => JSON.parse(languages) };
        }
        await dictionaryLoaded.promise;
        return { ok: true, text: async () => JSON.stringify({ translations: DICT }) };
      }
    });
    changeStored(page, { add: stored({ repos: ['octo/repo'] }) });
    dictionaryLoaded.resolve();
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'Code');
    changeStored(page, { remove: ['exclude:repo:octo/repo'] });
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'コード');
  });

  it('除外したページからSPAで移ったページは翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['octo/repo'] }) });
    page.navigate('/other/repo', NAV);
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'コード');
    assert.equal(page.reloads, 0);
  });

  it('翻訳したページからSPAで除外したページへ移ると、翻訳せずにリロードする', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['other/repo'] }) });
    page.navigate('/other/repo', NAV);
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'Code');
    assert.equal(page.reloads, 1);
  });

  it('辞書取得中に除外ページへ移ってもリロードせず、次の対象ページで翻訳を始める', async () => {
    const dictionaryLoaded = deferred();
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      body: NAV,
      settings: { language: 'ja', ...stored({ repos: ['other/repo'] }) },
      fetchImpl: async () => {
        await dictionaryLoaded.promise;
        return { ok: true, text: async () => JSON.stringify({ translations: DICT }) };
      }
    });
    page.navigate('/other/repo', NAV);
    await settleNavigation(page);
    const reloadsBeforeTranslation = page.reloads;
    dictionaryLoaded.resolve();
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'Code');
    page.navigate('/third/repo', NAV);
    await settleNavigation(page);
    assert.equal(reloadsBeforeTranslation, 0);
    assert.equal(page.text('#a'), 'コード');
  });

  it('辞書を読み込めなかったら、ページを移っても読み直さず、除外したページへ移ってもリロードしない', async () => {
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      body: NAV,
      settings: { language: 'ja', ...stored({ repos: ['other/repo'] }) },
      fetchImpl: async () => { throw new Error('broken dictionary'); }
    });
    page.navigate('/octo/repo/issues/1', NAV);
    await settleNavigation(page);
    page.navigate('/octo/repo/issues/2', NAV);
    await settleNavigation(page);
    page.navigate('/other/repo', NAV);
    await settleNavigation(page);
    assert.equal(page.fetchedUrls.filter((url) => url.includes('dictionaries/')).length, 1);
    assert.equal(page.consoleErrors.length, 1);
    assert.equal(page.reloads, 0);
  });

  // jsdomはlocation.reload()でページを読み込み直さないため、リロードが取り消された状態になる
  it('リロードが取り消されたあと、除外していないページへ移ると翻訳を再開する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['other/repo'] }) });
    page.navigate('/other/repo', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 1);
    page.navigate('/third/repo', NAV);
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'コード');
  });

  it('リロードが取り消されたあと、別の除外したページへ移るともう一度リロードする', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['other/repo', 'third/repo'] }) });
    page.navigate('/other/repo', NAV);
    await settleNavigation(page);
    page.navigate('/third/repo', NAV);
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'Code');
    assert.equal(page.reloads, 2);
  });

  it('除外したページへ移ったら、日時（relative-time）の符号だけの表示を言葉に置き換えない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: { language: 'fr', ...stored({ repos: ['other/repo'] }) } });
    // 翻訳済みの要素（lang="fr"）がSPAの移動後も残り、表示を書き換えた場合を再現する
    page.navigate('/other/repo', `${NAV}<relative-time id="time" lang="fr" format="micro" tense="past" datetime="2026-01-01T00:00:00Z"></relative-time>`);
    const time = page.document.getElementById('time');
    const root = time.attachShadow({ mode: 'open' });
    root.innerHTML = '<span part="root">-3 sem.</span>';
    // ページの移動を検知する前にイベントが届いても、そこで除外を確かめる
    time.dispatchEvent(new page.window.Event('relative-time-updated', { bubbles: true, composed: true }));
    assert.equal(root.textContent, '-3 sem.');
    await settleNavigation(page);
    assert.equal(page.reloads, 1);
    time.dispatchEvent(new page.window.Event('relative-time-updated', { bubbles: true, composed: true }));
    assert.equal(root.textContent, '-3 sem.');
  });

  it('再読み込み待ちの除外ページで追加された日時は、除外を解除するまで翻訳しない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['other/repo'] }) });
    const timeMarkup = '<relative-time id="time" datetime="2026-01-01T00:00:00Z"></relative-time>';
    page.navigate('/other/repo', `${NAV}${timeMarkup}`);
    await settleNavigation(page);
    assert.equal(page.reloads, 1);
    const time = page.document.getElementById('time');
    assert.equal(time.hasAttribute('lang'), false);
    time.insertAdjacentHTML('afterend', timeMarkup.replace('"time"', '"later"'));
    await settleNavigation(page);
    const later = page.document.getElementById('later');
    assert.equal(later.hasAttribute('lang'), false);
    assert.equal(later.hasAttribute('prefix'), false);
    changeStored(page, { remove: ['exclude:repo:other/repo'] });
    await settleNavigation(page);
    assert.equal(time.getAttribute('lang'), 'ja');
    assert.equal(later.getAttribute('lang'), 'ja');
    assert.equal(page.reloads, 1);
  });

  it('除外したページから、DOMを変えずにURLだけを変えて移ったページも翻訳する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['octo/repo'] }) });
    page.window.history.pushState({}, '', '/other/repo');
    await waitForNavigationPoll();
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'コード');
  });

  it('翻訳したページから、DOMを変えずにURLだけを変えて除外したページへ移るとリロードする', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['other/repo'] }) });
    page.window.history.pushState({}, '', '/other/repo');
    await waitForNavigationPoll();
    assert.equal(page.reloads, 1);
  });

  it('ポップアップで除外したタブはリロードする', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    page.store['exclude:page:/octo/repo'] = { at: 'x', id: 'p1' };
    page.sendMessage({ type: 'applyExclusions', added: [{ key: 'exclude:page:/octo/repo', id: 'p1' }] });
    await page.settle();
    assert.equal(page.reloads, 1);
  });

  it('ポップアップで除外を解除したタブは、リロードせずに翻訳を始める', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ pages: ['/octo/repo'] }) });
    delete page.store['exclude:page:/octo/repo'];
    page.sendMessage({ type: 'applyExclusions' });
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'コード');
    assert.equal(page.reloads, 0);
  });

  it('ポップアップからの通知では、保存済みの最新の値で判定する', async () => {
    // ページとリポジトリの両方を除外していたが、ポップアップでページを、オプション画面でリポジトリを解除した
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ pages: ['/octo/repo'], repos: ['octo/repo'] }) });
    for (const key of storedKeys(page.store)) delete page.store[key];
    // 古い値を送ってきても使わない
    page.sendMessage({ type: 'applyExclusions', excludedPages: [], excludedRepos: ['octo/repo'] });
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'コード');
    assert.equal(page.reloads, 0);
  });

  it('ポップアップで解除しただけなら、ほかの除外が残っていてもリロードしない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    // 別のタブでページ単位とリポジトリ単位の両方で除外された（このタブは翻訳済みのまま）
    changeStored(page, { add: stored({ pages: ['/octo/repo'], repos: ['octo/repo'] }) });
    // このタブのポップアップで、ページ単位の除外だけを解除した
    delete page.store['exclude:page:/octo/repo'];
    page.sendMessage({ type: 'applyExclusions', added: [] });
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'コード');
  });

  it('ポップアップが追加した除外が、読み直す前に取り消されていたら、ほかの除外が当てはまってもリロードしない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    // 別のタブでリポジトリが除外された（このタブは翻訳済みのまま）
    changeStored(page, { add: stored({ repos: ['octo/repo'] }) });
    // このタブのポップアップでページの除外を追加して通知したが、読み直す前にオプション画面で削除された
    page.sendMessage({ type: 'applyExclusions', added: [{ key: 'exclude:page:/octo/repo', id: 'p1' }] });
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'コード');
  });

  it('ポップアップが追加した除外が現在のページに当てはまらなければ、リロードしない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    changeStored(page, { add: stored({ repos: ['octo/repo'] }) });
    page.store['exclude:page:/octo/repo/issues/1'] = { at: 'x', id: 'i1' };
    page.sendMessage({ type: 'applyExclusions', added: [{ key: 'exclude:page:/octo/repo/issues/1', id: 'i1' }] });
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
  });

  it('ポップアップが追加した除外が、削除して再追加されていたら、前の追加として扱わずリロードしない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    changeStored(page, { add: stored({ repos: ['octo/repo'] }) });
    // ポップアップが追加した（id: p1）あと、ほかの画面で削除して同じページを再追加した（id: p2）
    page.store['exclude:page:/octo/repo'] = { at: 'y', id: 'p2' };
    page.sendMessage({ type: 'applyExclusions', added: [{ key: 'exclude:page:/octo/repo', id: 'p1' }] });
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
  });

  it('判定用の読み込みの途中で除外が削除・再追加されたら、新しいidで判定する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    const key = 'exclude:page:/octo/repo';
    changeStored(page, { add: { [key]: { id: 'p1' } } });
    const held = page.holdAllItemReads();
    page.sendMessage({ type: 'applyExclusions', added: [{ key, id: 'p1' }] });
    await page.settle();

    changeStored(page, { remove: [key] });
    changeStored(page, { add: { [key]: { id: 'p2' } } });
    page.stopHoldingAllItemReads();
    held.shift()();
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'コード');

    // 再追加された除外自体は反映されているので、そのページに戻ればリロードする
    page.navigate('/octo/repo/issues', NAV);
    await settleNavigation(page);
    page.navigate('/octo/repo', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 1);
  });

  it('解除の判定より遅れて終わった追加の判定で、解除済みの除外を戻さない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    const key = 'exclude:repo:octo/repo';
    page.store[key] = { id: 'r1' };
    const held = page.holdAllItemReads();
    page.sendMessage({ type: 'applyExclusions', added: [{ key, id: 'r1' }] });
    await page.settle();

    page.sendMessage({ type: 'holdExclusionReload' });
    // 解除の保存後、storage.onChangedが届く前にポップアップから通知が来る
    delete page.store[key];
    page.stopHoldingAllItemReads();
    page.sendMessage({ type: 'applyExclusions', added: [] });
    await settleNavigation(page);

    held.shift()();
    await settleNavigation(page);
    page.navigate('/octo/repo/issues', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'コード');
  });

  it('初回設定の再試行より先にポップアップの解除が反映されたら、再試行で上書きしない', async () => {
    const key = 'exclude:repo:octo/repo';
    page = await loadPage({
      url: 'https://github.com/octo/repo',
      dict: DICT,
      body: NAV,
      settings: { [key]: { id: 'r1' } },
      failAllItemReads: 1
    });
    const held = page.holdAllItemReads();
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(held.length, 1);

    // 解除の保存後、storage.onChangedが届く前にポップアップから通知が来る
    delete page.store[key];
    page.stopHoldingAllItemReads();
    page.sendMessage({ type: 'applyExclusions', added: [] });
    await settleNavigation(page);

    held.shift()();
    await settleNavigation(page);
    page.navigate('/octo/repo/issues', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'コード');
  });

  it('判定の途中でポップアップのスイッチがまた押されたら、その判定ではリロードしない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    page.store['exclude:page:/octo/repo'] = { at: 'x', id: 'p1' };
    const held = page.holdAllItemReads();
    page.sendMessage({ type: 'applyExclusions', added: [{ key: 'exclude:page:/octo/repo', id: 'p1' }] });
    await page.settle();
    // 判定のための読み込みの途中で、ポップアップのOFFが押された（OFFの保存はまだ）
    page.sendMessage({ type: 'holdExclusionReload' });
    page.stopHoldingAllItemReads();
    while (held.length > 0) held.shift()();
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
  });

  it('通知を受けたあとの読み込みに失敗しても、少しあとに読み直して判定する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    page.store['exclude:page:/octo/repo'] = { at: 'x', id: 'p1' };
    page.failNextAllItemReads(1);
    page.sendMessage({ type: 'applyExclusions', added: [{ key: 'exclude:page:/octo/repo', id: 'p1' }] });
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(page.reloads, 1);
  });

  it('除外の読み込みに失敗しても翻訳を始め、あとで読み直した除外を次のページ移動で反映する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['octo/repo'] }), failAllItemReads: 1 });
    assert.equal(page.text('#a'), 'コード');
    assert.equal(page.consoleErrors.length, 1);
    // 1秒後に読み直す
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(page.reloads, 0);
    page.navigate('/octo/repo/issues', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 1);
  });

  it('除外の読み直しの途中でほかの画面の変更を受け取ったら、その変更を含む一覧を反映する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['octo/repo'] }), failAllItemReads: 1 });
    // 1秒後の読み直しを止める（止めた読み込みは、リポジトリの除外が残っている時点の内容を返す）
    const held = page.holdAllItemReads();
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(held.length, 1);
    page.stopHoldingAllItemReads();
    // 読み直しの途中で、ほかの画面がリポジトリの除外を解除した
    changeStored(page, { remove: ['exclude:repo:octo/repo'] });
    held.pop()();
    await settleNavigation(page);
    page.navigate('/octo/repo/issues', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
    assert.equal(page.text('#a'), 'コード');
  });

  it('除外の読み直しの途中で変更を何度受け取っても、最後の変更まで反映する', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['octo/repo'] }), failAllItemReads: 1 });
    const held = page.holdAllItemReads();
    await new Promise((resolve) => setTimeout(resolve, 1100));
    page.stopHoldingAllItemReads();
    // 読み直しの途中で、ほかの画面の変更が6回届き、最後にリポジトリの除外が解除された
    for (let i = 0; i < 5; i++) changeStored(page, { add: { [`exclude:page:/other/${i}`]: { at: 'x' } } });
    changeStored(page, { remove: ['exclude:repo:octo/repo'] });
    held.pop()();
    await settleNavigation(page);
    page.navigate('/octo/repo/issues', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 0);
  });

  it('ほかのタブで除外しても、書きかけの内容を失わないようリロードしない', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    changeStored(page, { add: stored({ repos: ['octo/repo'] }) });
    assert.equal(page.reloads, 0);
  });

  it('ほかのタブで除外したあと、同じリポジトリの別のページへ移るとリロードする', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV });
    changeStored(page, { add: stored({ repos: ['octo/repo'] }) });
    page.navigate('/octo/repo/issues', NAV);
    await settleNavigation(page);
    assert.equal(page.reloads, 1);
  });

  it('ほかのタブで除外を解除すると、その場で翻訳を始める', async () => {
    page = await loadPage({ url: 'https://github.com/octo/repo', dict: DICT, body: NAV, settings: stored({ repos: ['octo/repo'] }) });
    changeStored(page, { remove: ['exclude:repo:octo/repo'] });
    await settleNavigation(page);
    assert.equal(page.text('#a'), 'コード');
    assert.equal(page.reloads, 0);
  });
});

describe('ポップアップの除外設定', () => {
  let popup;
  afterEach(() => popup?.close());

  const pageInfo = { path: '/octo/repo/pull/1', repository: 'octo/repo' };
  const $ = (selector) => popup.document.querySelector(selector);
  // スイッチを切り替え、保存→読み直し→タブへの通知が終わるまで待つ
  async function toggle(selector, checked) {
    $(selector).checked = checked;
    $(selector).dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    for (let i = 0; i < 3; i++) await popup.tick();
  }

  it('表示中のページのパスとリポジトリを表示する', async () => {
    popup = await loadPopup({ pageInfo });
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/1');
    assert.equal($('#exclude-repo-target').textContent, 'octo/repo');
    assert.equal($('#exclude-page-toggle').disabled, false);
    assert.equal($('#exclude-repo-toggle').disabled, false);
    assert.equal($('#exclusion-unavailable').hidden, true);
  });

  it('保存済みの除外設定をONで表示し、状態に「翻訳しません」を出す', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ repos: ['octo/repo'] }) });
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal($('#exclude-repo-toggle').checked, true);
    assert.equal($('#status').textContent, 'pageExcludedStatus');
  });

  it('このページを除外すると、その1件だけを保存し、タブには追加したキーだけを伝える', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/other'] }) });
    await toggle('#exclude-page-toggle', true);
    assert.equal(popup.storageCalls.length, 1);
    assert.deepEqual(Object.keys(popup.storageCalls[0].items), ['exclude:page:/octo/repo/pull/1']);
    assert.deepEqual(storedKeys(popup.store), ['exclude:page:/octo/repo/pull/1', 'exclude:page:/other']);
    // 追加した除外のキーと、保存したid
    assert.deepEqual(popup.tabMessages.at(-1), {
      tabId: 1,
      message: { type: 'applyExclusions', added: [{ key: 'exclude:page:/octo/repo/pull/1', id: popup.store['exclude:page:/octo/repo/pull/1'].id }] }
    });
    assert.equal($('#status').textContent, 'pageExcludedStatus');
  });

  it('通知のあとにスイッチが押されたら、すぐタブに判定を取り消させ、前の追加を次の通知に含め直す', async () => {
    popup = await loadPopup({ pageInfo });
    await toggle('#exclude-page-toggle', true);
    const pageKey = 'exclude:page:/octo/repo/pull/1';
    await toggle('#exclude-repo-toggle', true);
    const types = popup.tabMessages.map(({ message }) => message.type).filter((type) => type !== 'getPageInfo');
    assert.deepEqual(types, ['holdExclusionReload', 'applyExclusions', 'holdExclusionReload', 'applyExclusions']);
    const last = popup.tabMessages.at(-1).message;
    assert.deepEqual(last.added.map(({ key }) => key).sort(), [pageKey, 'exclude:repo:octo/repo']);
    assert.equal(last.added.find(({ key }) => key === pageKey).id, popup.store[pageKey].id);
  });

  it('通知のあとにOFFにしたら、前の追加は次の通知に含めない', async () => {
    popup = await loadPopup({ pageInfo });
    await toggle('#exclude-page-toggle', true);
    await toggle('#exclude-page-toggle', false);
    assert.deepEqual(popup.tabMessages.at(-1).message, { type: 'applyExclusions', added: [] });
  });

  it('解除だけの操作では、タブにリロードしないよう伝える', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/octo/repo/pull/1'] }) });
    await toggle('#exclude-page-toggle', false);
    assert.deepEqual(popup.tabMessages.at(-1), { tabId: 1, message: { type: 'applyExclusions', added: [] } });
  });

  it('開いたまま、ほかの画面で表示中のページの除外が解除されたら、表示を更新する', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/octo/repo/pull/1'] }) });
    assert.equal($('#exclude-page-toggle').checked, true);
    delete popup.store['exclude:page:/octo/repo/pull/1'];
    popup.fireStorageChange({ 'exclude:page:/octo/repo/pull/1': { oldValue: { at: 'x' } } });
    for (let i = 0; i < 5; i++) await popup.tick();
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
  });

  it('一覧を読み直している途中に届いた除外の解除も、続けて読み直して反映する', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/octo/repo/pull/1'] }) });
    const releaseReads = popup.holdStorageReads();
    // ほかの画面で別の除外を追加した通知で、読み直しが始まる（ページの除外が残っている時点の内容）
    popup.store['exclude:page:/other'] = { at: 'x' };
    popup.fireStorageChange({ 'exclude:page:/other': { newValue: { at: 'x' } } });
    for (let i = 0; i < 5; i++) await popup.tick();
    // 読み直しの途中で、ほかの画面が表示中のページの除外を解除した
    delete popup.store['exclude:page:/octo/repo/pull/1'];
    popup.fireStorageChange({ 'exclude:page:/octo/repo/pull/1': { oldValue: { at: 'x' } } });
    releaseReads();
    for (let i = 0; i < 10; i++) await popup.tick();
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
  });

  it('追加した除外がほかの画面で削除されたと届いたら、タブには追加として伝えない', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ repos: ['octo/repo'] }) });
    const releaseReads = popup.holdStorageReads();
    $('#exclude-page-toggle').checked = true;
    $('#exclude-page-toggle').dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    for (let i = 0; i < 5; i++) await popup.tick();
    // 保存したあと、タブへの通知の前に、オプション画面でページの除外が削除された
    delete popup.store['exclude:page:/octo/repo/pull/1'];
    popup.fireStorageChange({ 'exclude:page:/octo/repo/pull/1': { oldValue: { at: 'x' } } });
    releaseReads();
    for (let i = 0; i < 10; i++) await popup.tick();
    const notifications = popup.tabMessages.filter(({ message }) => message.type === 'applyExclusions');
    assert.equal(notifications.length, 1);
    assert.deepEqual(notifications[0].message.added, []);
  });

  it('追加した除外がほかの画面で削除・再追加されたと届いたら、タブには追加として伝えない', async () => {
    popup = await loadPopup({ pageInfo });
    const releaseReads = popup.holdStorageReads();
    $('#exclude-page-toggle').checked = true;
    $('#exclude-page-toggle').dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    for (let i = 0; i < 5; i++) await popup.tick();
    // 通知の前に、オプション画面で削除して同じページを再追加した（別のid）
    const key = 'exclude:page:/octo/repo/pull/1';
    popup.store[key] = { at: 'y', id: 'readded' };
    popup.fireStorageChange({ [key]: { newValue: { at: 'y', id: 'readded' } } });
    releaseReads();
    for (let i = 0; i < 10; i++) await popup.tick();
    assert.deepEqual(popup.tabMessages.at(-1).message, { type: 'applyExclusions', added: [] });
  });

  it('ONの保存のあとにOFFを押したら、OFFを保存し終えてからタブに伝える', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ repos: ['octo/repo'] }) });
    // 通知を受け取った時点で保存されている除外のキーを記録する
    const keysAtNotification = [];
    popup.onTabMessage((message) => {
      if (message.type === 'applyExclusions') keysAtNotification.push(storedKeys(popup.store));
    });
    const releaseReads = popup.holdStorageReads();
    const flip = (checked) => {
      $('#exclude-page-toggle').checked = checked;
      $('#exclude-page-toggle').dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    };
    flip(true);
    for (let i = 0; i < 5; i++) await popup.tick();
    flip(false);
    releaseReads();
    for (let i = 0; i < 10; i++) await popup.tick();
    assert.deepEqual(keysAtNotification, [['exclude:repo:octo/repo']]);
    const notifications = popup.tabMessages.filter(({ message }) => message.type === 'applyExclusions');
    assert.deepEqual(notifications[0].message.added, []);
  });

  it('開いたときに一覧を読み込んだあと、ページの情報が返る前に届いた除外の解除を、古い一覧で上書きしない', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/octo/repo/pull/1'] }), holdInitialPageInfo: true });
    delete popup.store['exclude:page:/octo/repo/pull/1'];
    popup.fireStorageChange({ 'exclude:page:/octo/repo/pull/1': { oldValue: { at: 'x' } } });
    popup.releasePageInfoResponses();
    for (let i = 0; i < 10; i++) await popup.tick();
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/1');
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
  });

  it('リポジトリの除外を解除すると、その1件だけを削除する', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ repos: ['octo/repo'] }) });
    await toggle('#exclude-repo-toggle', false);
    assert.deepEqual(popup.storageCalls, [{ method: 'remove', keys: 'exclude:repo:octo/repo' }]);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
  });

  it('ポップアップを開いたあとにほかの画面で削除した除外を、保存で戻さない', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/old'] }) });
    // オプション画面で /old の除外を削除した
    delete popup.store['exclude:page:/old'];
    await toggle('#exclude-page-toggle', true);
    assert.deepEqual(storedKeys(popup.store), ['exclude:page:/octo/repo/pull/1']);
  });

  it('保存に失敗したら、スイッチと状態を戻してエラーを出し、タブには伝えない', async () => {
    popup = await loadPopup({ pageInfo });
    popup.failStorageWrites();
    await toggle('#exclude-page-toggle', true);
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal($('#exclusion-error').hidden, false);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
    assert.equal(popup.tabMessages.some(({ message }) => message.type === 'applyExclusions'), false);
  });

  // ポップアップは開いている間、500msごとに表示中のタブのページを問い合わせ直す
  const waitForPageInfoPoll = () => new Promise((resolve) => setTimeout(resolve, 600));

  it('開いたままタブのページが変わったら、新しいページの表示に変える', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/octo/repo/pull/1'] }) });
    assert.equal($('#exclude-page-toggle').checked, true);
    popup.setPageInfo({ path: '/settings/profile', repository: null });
    await waitForPageInfoPoll();
    assert.equal($('#exclude-page-target').textContent, '/settings/profile');
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal($('#exclude-repo-option').hidden, true);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
  });

  it('開いたままGitHub以外のページへ移ったら、切り替えを無効にする', async () => {
    popup = await loadPopup({ pageInfo });
    popup.setPageInfo(null);
    await waitForPageInfoPoll();
    assert.equal($('#exclude-page-toggle').disabled, true);
    assert.equal($('#exclusion-unavailable').hidden, false);
  });

  it('表示を更新する前にページが変わっていたら、スイッチを押しても前のページを除外しない', async () => {
    popup = await loadPopup({ pageInfo });
    popup.setPageInfo({ path: '/octo/repo/pull/2', repository: 'octo/repo' });
    await toggle('#exclude-page-toggle', true);
    assert.deepEqual(storedKeys(popup.store), []);
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/2');
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal(popup.tabMessages.some(({ message }) => message.type === 'applyExclusions'), false);
  });

  it('新しいページの除外設定を読み込む間は、表示中のページのままスイッチを扱い、表示していないページを除外しない', async () => {
    popup = await loadPopup({ pageInfo });
    const releaseReads = popup.holdStorageReads();
    popup.setPageInfo({ path: '/octo/repo/pull/2', repository: 'octo/repo' });
    // 定期的な問い合わせで新しいページを受け取り、除外設定の読み込みを待っている状態
    await waitForPageInfoPoll();
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/1');
    // 画面には /pull/1 が出ている間に押す
    $('#exclude-page-toggle').checked = true;
    $('#exclude-page-toggle').dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    releaseReads();
    for (let i = 0; i < 10; i++) await popup.tick();
    assert.deepEqual(storedKeys(popup.store), []);
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/2');
    assert.equal($('#exclude-page-toggle').checked, false);
  });

  it('スイッチを続けて操作したら、ページの確認の応答が逆順でも押した順に保存し、最後の操作が残る', async () => {
    popup = await loadPopup({ pageInfo });
    const held = popup.holdPageInfoResponses();
    const flip = (checked) => {
      $('#exclude-page-toggle').checked = checked;
      $('#exclude-page-toggle').dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    };
    flip(true);
    flip(false);
    // 止めている応答を、あとの問い合わせから先に答える
    for (let round = 0; round < 10; round++) {
      await popup.tick();
      while (held.length > 0) held.pop()();
    }
    for (let i = 0; i < 5; i++) await popup.tick();
    assert.deepEqual(storedKeys(popup.store), []);
    assert.equal($('#exclude-page-toggle').checked, false);
  });

  // applyExclusionsを受け取ったタブがリロードを始め、300msの間はページの情報を取れない状態を再現する
  function reloadTabOnApply() {
    popup.onTabMessage((message) => {
      if (message.type !== 'applyExclusions') return;
      popup.setPageInfo(null);
      setTimeout(() => popup.setPageInfo(pageInfo), 300);
    });
  }

  it('ON→OFFと続けて操作したら、両方を保存してからタブに1回だけ伝え、OFFが残る', async () => {
    popup = await loadPopup({ pageInfo });
    reloadTabOnApply();
    const flip = (checked) => {
      $('#exclude-page-toggle').checked = checked;
      $('#exclude-page-toggle').dispatchEvent(new popup.window.Event('change', { bubbles: true }));
    };
    flip(true);
    flip(false);
    await new Promise((resolve) => setTimeout(resolve, 800));
    assert.deepEqual(storedKeys(popup.store), []);
    const notifications = popup.tabMessages.filter(({ message }) => message.type === 'applyExclusions');
    assert.equal(notifications.length, 1);
    // ON→OFFと戻したので、通知の時点で追加された除外はなく、タブにはリロードさせない
    assert.deepEqual(notifications[0].message.added, []);
    assert.equal($('#exclude-page-toggle').checked, false);
  });

  it('タブのリロード中にスイッチを押したら、同じページに戻ってから操作を適用する', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/octo/repo/pull/1'] }) });
    // ONで始まったリロードの途中（表示はまだ更新していない）
    popup.setPageInfo(null);
    setTimeout(() => popup.setPageInfo(pageInfo), 300);
    await toggle('#exclude-page-toggle', false);
    await new Promise((resolve) => setTimeout(resolve, 800));
    assert.deepEqual(storedKeys(popup.store), []);
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/1');
    assert.equal($('#exclude-page-toggle').checked, false);
  });

  it('保存できたあとの読み直しに失敗しても、タブに伝え、保存した内容を表示する', async () => {
    popup = await loadPopup({ pageInfo });
    popup.failStorageReads();
    await toggle('#exclude-page-toggle', true);
    assert.deepEqual(storedKeys(popup.store), ['exclude:page:/octo/repo/pull/1']);
    assert.equal(popup.tabMessages.filter(({ message }) => message.type === 'applyExclusions').length, 1);
    assert.equal($('#exclude-page-toggle').checked, true);
    assert.equal($('#status').textContent, 'pageExcludedStatus');
    assert.equal($('#exclusion-error').hidden, true);
  });

  it('保存したあとの読み直しに失敗したら暫定の表示にし、読み込めるようになったら一覧を取り直す', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ pages: ['/octo/repo/pull/1'], repos: ['octo/repo'] }) });
    // ポップアップを開いたまま、オプション画面でリポジトリの除外を解除した
    delete popup.store['exclude:repo:octo/repo'];
    popup.failStorageReads();
    await toggle('#exclude-page-toggle', false);
    // 暫定の表示: 保存したページの解除は反映し、操作もできる
    assert.equal($('#exclude-page-toggle').checked, false);
    assert.equal($('#exclude-page-toggle').disabled, false);
    // 読み込めない間は、定期的な問い合わせでも暫定の表示を残す
    await waitForPageInfoPoll();
    assert.equal($('#exclude-page-toggle').disabled, false);
    assert.equal($('#exclusion-load-error').hidden, true);
    popup.restoreStorageReads();
    await waitForPageInfoPoll();
    assert.equal($('#exclude-repo-toggle').checked, false);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
  });

  it('開いたときに除外の読み込みに失敗しても、ほかの設定は表示し、除外のスイッチだけを無効にする', async () => {
    popup = await loadPopup({ pageInfo, settings: { enabled: false, language: 'fr', showOriginalOnHover: true }, failAllItemReads: true });
    assert.equal($('#toggle').checked, false);
    assert.equal($('#language').value, 'fr');
    assert.equal($('#show-original-toggle').checked, true);
    assert.equal($('#status').textContent, 'translationDisabledStatus');
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/1');
    assert.equal($('#exclude-page-toggle').disabled, true);
    assert.equal($('#exclude-repo-toggle').disabled, true);
    assert.equal($('#exclusion-load-error').hidden, false);
  });

  it('除外を読み込めるようになったら、スイッチを有効にして保存済みの状態を表示する', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ repos: ['octo/repo'] }), failAllItemReads: true });
    popup.restoreStorageReads();
    await waitForPageInfoPoll();
    assert.equal($('#exclude-page-toggle').disabled, false);
    assert.equal($('#exclude-repo-toggle').checked, true);
    assert.equal($('#exclusion-load-error').hidden, true);
    assert.equal($('#status').textContent, 'pageExcludedStatus');
  });

  it('ページが変わったときに除外を読み込めなければ、前のページの状態を残さずスイッチを無効にする', async () => {
    popup = await loadPopup({ pageInfo, settings: stored({ repos: ['octo/repo'] }) });
    assert.equal($('#exclude-repo-toggle').checked, true);
    popup.failStorageReads();
    // 同じリポジトリの別のページへ移る（前の値が残っていれば、リポジトリの除外がONのまま見える）
    popup.setPageInfo({ path: '/octo/repo/pull/2', repository: 'octo/repo' });
    await waitForPageInfoPoll();
    assert.equal($('#exclude-page-target').textContent, '/octo/repo/pull/2');
    assert.equal($('#exclude-repo-toggle').checked, false);
    assert.equal($('#exclude-repo-toggle').disabled, true);
    assert.equal($('#exclude-page-toggle').disabled, true);
    assert.equal($('#status').textContent, 'translationEnabledStatus');
    assert.equal($('#exclusion-load-error').hidden, false);
  });

  it('リポジトリのないページでは、リポジトリの項目を出さない', async () => {
    popup = await loadPopup({ pageInfo: { path: '/settings/profile', repository: null } });
    assert.equal($('#exclude-repo-option').hidden, true);
    assert.equal($('#exclude-page-toggle').disabled, false);
  });

  it('GitHub以外のタブでは、切り替えを無効にして案内を出す', async () => {
    popup = await loadPopup();
    assert.equal($('#exclude-page-toggle').disabled, true);
    assert.equal($('#exclude-repo-toggle').disabled, true);
    assert.equal($('#exclusion-unavailable').hidden, false);
  });
});

describe('オプションページの除外一覧', () => {
  let options;
  afterEach(() => options?.close());

  const rows = () => [...options.document.querySelectorAll('#exclusions tr')].map((tr) => [...tr.cells].slice(0, 2).map((td) => td.textContent));
  const buttonOf = (value) => [...options.document.querySelectorAll('#exclusions tr')].find((tr) => tr.dataset.value === value)?.querySelector('button');

  it('除外したリポジトリとページを一覧にする', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/octo/repo/pull/1'], repos: ['other/repo'] }) });
    assert.deepEqual(rows(), [
      ['exclusionTypeRepository', 'other/repo'],
      ['exclusionTypePage', '/octo/repo/pull/1']
    ]);
    assert.equal(options.document.querySelector('#exclusions a').href, 'https://github.com/other/repo');
    assert.equal(options.document.querySelector('#exclusions-empty').hidden, true);
  });

  it('何も除外していなければ、その旨を表示する', async () => {
    options = await loadOptions();
    assert.equal(options.document.querySelector('#exclusions-table').hidden, true);
    assert.equal(options.document.querySelector('#exclusions-empty').hidden, false);
  });

  it('削除すると、その1件のキーだけを消し、一覧から消す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b'] }) });
    buttonOf('/a').click();
    await options.flush();
    assert.deepEqual(options.storageCalls, [{ method: 'remove', keys: 'exclude:page:/a' }]);
    assert.deepEqual(rows(), [['exclusionTypePage', '/b']]);
  });

  it('続けて削除しても、先に削除した項目が戻らない', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b', '/c'] }) });
    const [first, second] = options.document.querySelectorAll('#exclusions tr button');
    first.click();
    second.click();
    await options.flush();
    assert.deepEqual(storedKeys(options.store), ['exclude:page:/c']);
    assert.deepEqual(rows(), [['exclusionTypePage', '/c']]);
  });

  it('削除の保存に失敗したら、エラーを出して一覧を残す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a'] }) });
    options.failStorageWrites();
    buttonOf('/a').click();
    await options.flush();
    assert.equal(options.document.querySelector('#exclusions-error').textContent, 'exclusionSaveError');
    assert.deepEqual(rows(), [['exclusionTypePage', '/a']]);
  });

  it('削除したあと、同じ位置の行の削除ボタンにフォーカスを移す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b', '/c'] }), hash: '#exclusions' });
    buttonOf('/b').focus();
    buttonOf('/b').click();
    await options.flush();
    assert.equal(options.document.activeElement, buttonOf('/c'));
    // 最後の行を削除したら、1つ前の行へ移す
    buttonOf('/c').click();
    await options.flush();
    assert.equal(options.document.activeElement, buttonOf('/a'));
  });

  it('最後の1件を削除したら、パネルにフォーカスを移す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a'] }), hash: '#exclusions' });
    buttonOf('/a').focus();
    buttonOf('/a').click();
    await options.flush();
    assert.equal(options.document.activeElement, options.document.querySelector('#panel-exclusions'));
  });

  it('ほかの画面で別の項目が消えても、フォーカスしていた項目と操作にフォーカスを戻す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b', '/c'] }), hash: '#exclusions' });
    buttonOf('/b').focus();
    changeStored(options, { remove: ['exclude:page:/a'] });
    await options.flush();
    assert.equal(options.document.activeElement, buttonOf('/b'));

    const linkOf = (value) => buttonOf(value).closest('tr').querySelector('a');
    linkOf('/c').focus();
    changeStored(options, { remove: ['exclude:page:/b'] });
    await options.flush();
    assert.equal(options.document.activeElement, linkOf('/c'));
  });

  it('フォーカス中のリンクがほかの画面で消えたら、残っている行のリンクへ移す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b'] }), hash: '#exclusions' });
    const linkOf = (value) => buttonOf(value).closest('tr').querySelector('a');
    linkOf('/a').focus();
    changeStored(options, { remove: ['exclude:page:/a'] });
    await options.flush();
    assert.equal(options.document.activeElement, linkOf('/b'));
  });

  it('フォーカス中の削除ボタンがほかの画面で消えたら、パネルへ移す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b'] }), hash: '#exclusions' });
    buttonOf('/a').focus();
    changeStored(options, { remove: ['exclude:page:/a'] });
    await options.flush();
    assert.equal(options.document.activeElement, options.document.getElementById('panel-exclusions'));
  });

  it('除外の読み込みに失敗しても、自分の訳と辞書情報は初期化し、タブを開いたときに読み直す', async () => {
    options = await loadOptions({ dicts: { ja: { Code: 'コード' } }, settings: stored({ pages: ['/a'] }), failAllItemReads: 1 });
    assert.equal(options.document.querySelectorAll('#ud-rows tr').length, 1);
    assert.ok(options.document.querySelectorAll('#dict-info tr').length > 0);
    assert.equal(options.document.querySelector('#exclusions-load-error').textContent, 'exclusionLoadError');
    assert.equal(options.document.querySelector('#exclusions-table').hidden, true);
    options.document.querySelector('#tab-exclusions').click();
    await options.flush();
    assert.equal(options.document.querySelector('#exclusions-load-error').textContent, '');
    assert.deepEqual(rows(), [['exclusionTypePage', '/a']]);
  });

  it('読み込みの完了の順番が入れ替わっても、最後の読み込みの結果だけを描画する', async () => {
    options = await loadOptions();
    const held = options.holdAllItemReads();
    // ほかの画面で追加してすぐ解除した。追加時の読み込みが、解除時の読み込みより遅く戻る
    changeStored(options, { add: { 'exclude:page:/a': { at: 'x' } } });
    changeStored(options, { remove: ['exclude:page:/a'] });
    assert.equal(held.length, 2);
    held[1]();
    await options.flush();
    held[0]();
    await options.flush();
    assert.deepEqual(rows(), []);
    assert.equal(options.document.querySelector('#exclusions-empty').hidden, false);
  });

  it('削除のあとの描画がほかの画面からの描画に追い越されても、次の行の削除ボタンへ移す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b'] }), hash: '#exclusions' });
    const held = options.holdAllItemReads();
    buttonOf('/a').focus();
    buttonOf('/a').click();
    await options.flush();
    // 削除のあとの自分の描画と、storage.onChangedからの描画の読み込みが止まっている
    options.fireStorageChange({ 'exclude:page:/a': { oldValue: { at: 'x' } } });
    assert.ok(held.length >= 2);
    // 先に始めた（自分の）描画から1つずつ答える。自分の描画は、あとの描画に追い越されて何もしない
    while (held.length > 0) {
      held.shift()();
      await options.flush();
    }
    assert.equal(options.document.activeElement, buttonOf('/b'));
  });

  it('保存完了のコールバックより先に変更の通知で描画されても、次の行の削除ボタンへ移す', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b'] }), hash: '#exclusions' });
    const heldWrites = options.holdWriteCallbacks();
    buttonOf('/a').focus();
    buttonOf('/a').click();
    // storageは更新され、変更の通知が保存完了のコールバックより先に届いた
    options.fireStorageChange({ 'exclude:page:/a': { oldValue: { at: 'x' } } });
    await options.flush();
    assert.equal(options.document.activeElement, buttonOf('/b'));
    heldWrites.forEach((callback) => callback());
    await options.flush();
    assert.equal(options.document.activeElement, buttonOf('/b'));
  });

  it('削除した直後にほかの画面で再追加された項目も、もう一度削除できる', async () => {
    options = await loadOptions({ settings: stored({ pages: ['/a', '/b'] }), hash: '#exclusions' });
    const held = options.holdAllItemReads();
    buttonOf('/a').focus();
    buttonOf('/a').click();
    await options.flush();
    // 一覧の描画の前に、ほかの画面で同じ除外が再追加された
    changeStored(options, { add: { 'exclude:page:/a': { at: '2026-02-01T00:00:00.000Z' } } });
    options.stopHoldingAllItemReads();
    while (held.length > 0) {
      held.shift()();
      await options.flush();
    }
    assert.ok(buttonOf('/a'));
    // 再追加された行を、外から消されても、自分で削除したと取り違えない（次の行の削除ボタンへは移さない）
    buttonOf('/a').focus();
    changeStored(options, { remove: ['exclude:page:/a'] });
    await options.flush();
    assert.equal(options.document.activeElement, options.document.getElementById('panel-exclusions'));
    // 再追加された行を、もう一度削除できる
    changeStored(options, { add: { 'exclude:page:/a': { at: '2026-03-01T00:00:00.000Z' } } });
    await options.flush();
    buttonOf('/a').click();
    await options.flush();
    assert.deepEqual(storedKeys(options.store), ['exclude:page:/b']);
  });

  it('ほかの場所での変更を一覧に反映する', async () => {
    options = await loadOptions();
    changeStored(options, { add: stored({ repos: ['octo/repo'] }) });
    await options.flush();
    assert.deepEqual(rows(), [['exclusionTypeRepository', 'octo/repo']]);
  });
});
