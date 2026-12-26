const {
  DEFAULT_EXCLUSION_HOST,
  createExclusionLoader,
  exclusionKey,
  exclusionsFromItems,
  getMessage,
  isExclusionKey,
  isPathExcluded,
  loadLanguages,
  localizeDocument,
  resolveDefaultLanguage,
  saveExclusion
} = globalThis.GitHubUITranslator;

const toggle = document.getElementById('toggle');
const status = document.getElementById('status');
const languageSelect = document.getElementById('language');
const globalHeaderToggle = document.getElementById('global-header-toggle');
const hideUntilTranslatedToggle = document.getElementById('hide-until-translated-toggle');
const altClickEditToggle = document.getElementById('alt-click-edit-toggle');
const userDictionaryLink = document.getElementById('user-dictionary-link');
const excludePageToggle = document.getElementById('exclude-page-toggle');
const excludeRepoToggle = document.getElementById('exclude-repo-toggle');
const excludePageTarget = document.getElementById('exclude-page-target');
const excludeRepoTarget = document.getElementById('exclude-repo-target');
const excludeRepoOption = document.getElementById('exclude-repo-option');
const exclusionUnavailable = document.getElementById('exclusion-unavailable');
const exclusionError = document.getElementById('exclusion-error');
const exclusionLoadError = document.getElementById('exclusion-load-error');

// 表示中のタブと、content.jsが返したそのページの情報（{ host, path, repository }）。
// GitHub以外のタブや、拡張機能の更新前から開いているタブでは取れずnullになる
let activeTabId = null;
let pageInfo = null;
// 保存済みの除外設定。除外はホストごとに保存するので、すべてのホストの除外の項目（キー -> 保存値）を持ち、
// 表示中のページのホストの一覧はcurrentExclusionsで作る。ページの情報より先に読み込み終わることがあるため、
// 読み込んだ時点ではホストを決めずに持っておく
const NO_EXCLUSION_ITEMS = {};
// 除外の一覧の読み込み。読み込みの途中で受け取った変更は、読み込んだ一覧に重ねて返す
// （shared.jsのcreateExclusionLoaderを参照）。読み込んだ結果は、受け取ってすぐexclusionItemsへ入れる
const exclusionLoader = createExclusionLoader();
// initializeが終わったか。終わる前は、storage.onChangedを受けても表示を作らない
let initialized = false;
let exclusionItems = NO_EXCLUSION_ITEMS;
// 保存済みの除外設定を読み込めたか。読み込めないうちは、スイッチの状態が分からないので操作できなくする
let exclusionsLoaded = false;
// 保存したあとの読み直しに失敗し、保存した1件だけを手元に反映した暫定の表示か。ほかの画面での変更が
// 入っていないことがあるので、次の定期的な問い合わせで、同じページでも一覧を読み直す
let exclusionsStale = false;

// 言語選択の「自動」（ブラウザの表示言語に従う）を表す<option>の値
const AUTO_LANGUAGE = '';

// 「自動」で判定した結果、対応する辞書がない（翻訳しない）かどうか
let autoLanguageUnsupported = false;

// 設定を変更したあとのGitHubタブの再読み込みは、各タブのcontent.jsが
// chrome.storage.onChangedを検知して行う。ポップアップ側からタブを探すには
// "tabs"権限かホスト権限が必要になるため、ここでは再読み込みしない

async function initialize() {
  localizeDocument();

  try {
    const languages = await loadLanguages();

    // 先頭に「自動」を置く。値は空文字で、選ぶとstorageのlanguageを削除して
    // 未設定に戻す。括弧内には、content.jsと同じ判定で決まる言語名を表示する。
    // 対応する辞書がなければ「翻訳しない」と表示する
    const defaultLanguage = resolveDefaultLanguage(
      chrome.i18n.getUILanguage(),
      languages.map(({ code }) => code)
    );
    autoLanguageUnsupported = !defaultLanguage;
    const defaultName = defaultLanguage
      ? languages.find(({ code }) => code === defaultLanguage)?.name ?? defaultLanguage
      : getMessage('noTranslationOption');
    const autoOption = document.createElement('option');
    autoOption.value = AUTO_LANGUAGE;
    autoOption.textContent = getMessage('autoLanguageOption', [defaultName]);
    languageSelect.appendChild(autoOption);

    languages.forEach(({ code, name }) => {
      const option = document.createElement('option');
      option.value = code;
      option.textContent = name;
      languageSelect.appendChild(option);
    });
  } catch (e) {
    console.error('[GitHub UI Translator] Failed to load languages', e);
    languageSelect.disabled = true;
  }

  // 除外の読み込みに失敗しても、翻訳のON/OFFや言語などほかの設定は表示する。
  // 除外の一覧は、読み込めた時点ですぐに反映する。ページの情報が返るのを待ってから入れると、
  // その間にstorage.onChangedで反映した変更を古い値で上書きしてしまう
  const [items, info] = await Promise.all([
    new Promise((resolve) => chrome.storage.local.get(
      { enabled: true, language: null, translateGlobalHeader: true, hideUntilTranslated: true, editOnAltClick: true },
      resolve
    )),
    loadPageInfo(),
    loadExclusionsForDisplay().then(setExclusions)
  ]);
  toggle.checked = items.enabled;
  languageSelect.value = items.language || AUTO_LANGUAGE;
  globalHeaderToggle.checked = items.translateGlobalHeader;
  hideUntilTranslatedToggle.checked = items.hideUntilTranslated;
  altClickEditToggle.checked = items.editOnAltClick;
  pageInfo = info;
  initialized = true;
  renderExclusions();
  updateStatus(items.enabled);
  setInterval(scheduleRefresh, PAGE_INFO_POLL_INTERVAL);
}

// 表示中のタブのcontent.jsに、ページのパスとリポジトリを問い合わせる。
// "tabs"権限なしでも、タブのidは取れ、そのタブのcontent.jsにはメッセージを送れる
async function loadPageInfo() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return null;
    activeTabId = tab.id;
  } catch {
    return null;
  }
  return requestPageInfo();
}

async function requestPageInfo() {
  if (activeTabId === null) return null;
  try {
    const info = await chrome.tabs.sendMessage(activeTabId, { type: 'getPageInfo' });
    if (!info || typeof info.path !== 'string') return null;
    return { ...info, host: typeof info.host === 'string' ? info.host : DEFAULT_EXCLUSION_HOST };
  } catch {
    // content.jsがないタブ（GitHub以外や、読み込み中のページなど）では受け手がいないため失敗する
    return null;
  }
}

function isSamePage(a, b) {
  return (a?.host ?? null) === (b?.host ?? null) &&
    (a?.path ?? null) === (b?.path ?? null) &&
    (a?.repository ?? null) === (b?.repository ?? null);
}

// 表示中のページのホストで除外したページとリポジトリの一覧
function currentExclusions() {
  return exclusionsFromItems(exclusionItems, pageInfo?.host);
}

// 除外の項目に、storage.onChangedの形の変更を反映した新しい項目を返す
function applyExclusionItemChanges(items, changes) {
  const next = { ...items };
  for (const [key, change] of Object.entries(changes)) {
    if (!isExclusionKey(key)) continue;
    if (change?.newValue === undefined) delete next[key];
    else next[key] = change.newValue;
  }
  return next;
}

// ポップアップを開いたまま、タブのページが「戻る」やリンクで変わることがある。開いたときの情報のままだと、
// 前のページを表示し続け、スイッチで前のページを除外してしまうため、開いている間は一定間隔で問い合わせ直す。
// content.jsはフルリロードで入れ替わるほか、翻訳がOFFのときはページの移動を見ていないので、ポップアップ側から聞く
const PAGE_INFO_POLL_INTERVAL = 500;

// 除外に関わる処理（ページの問い合わせ直しとスイッチの操作）は、このキューで1つずつ、起きた順に実行する。
// 並行して動かすと、応答の順番しだいで先に押した操作があとから保存され、最後の操作を打ち消してしまう
let exclusionQueue = Promise.resolve();
// キューに積まれていて、まだ終わっていない処理の数
let pendingExclusionTasks = 0;
// 保存したが、まだタブに伝えていない変更があるか
let notifyPending = false;
// まだタブに伝えていない変更のうち、追加した除外（キー -> 保存したid）。同じキーをあとで解除したら外すので、
// 通知の時点で残っているのは最終的に追加されたものだけになる（ON→OFFと戻したときはリロードさせない）
const addedExclusions = new Map();
// 最後にタブへ伝えた追加。タブがまだ判定している間にスイッチが押されたら、その判定を取り消させ、
// ここにある追加を次の通知に含め直す
let lastNotifiedExclusions = new Map();

function enqueueExclusionTask(task) {
  pendingExclusionTasks++;
  const run = exclusionQueue.then(task);
  exclusionQueue = run
    .catch((e) => console.error('[GitHub UI Translator] 除外の設定を更新できませんでした', e))
    .finally(() => {
      pendingExclusionTasks--;
      if (pendingExclusionTasks === 0) notifyTab();
    });
  return run;
}

// タブへの通知は、キューの処理がすべて終わってから1回だけ送る。ON→OFFと続けて押したときにONの時点で
// 伝えると、タブがリロードを始めてページの情報を取れなくなり、残っているOFFを適用できなくなる
function notifyTab() {
  if (!notifyPending || activeTabId === null) return;
  notifyPending = false;
  // 今回追加した除外のキーを送る。リロードするかどうかはcontent.jsが、保存済みの最新の一覧を読み込んでから、
  // このキーの除外がまだ保存されていて現在のページに当てはまるかで決める（通知のあとで取り消された場合や、
  // 別のタブで追加された除外だけが当てはまる場合はリロードしない）。キューが空になった時点で同期的に送るので、
  // 送る準備の間に次の操作が割り込むことはない
  const added = [...addedExclusions].map(([key, id]) => ({ key, id }));
  lastNotifiedExclusions = new Map(addedExclusions);
  addedExclusions.clear();
  chrome.tabs.sendMessage(activeTabId, { type: 'applyExclusions', added }).catch(() => {});
}

// 定期的な問い合わせは、前回の分がキューに残っている間は重ねて積まない
let refreshQueued = false;

function scheduleRefresh() {
  if (refreshQueued) return;
  refreshQueued = true;
  enqueueExclusionTask(async () => {
    refreshQueued = false;
    await refreshPageInfo();
  });
}

// 除外設定（すべてのホストの除外の項目）を読み込む。失敗したらnullを返す（エラーは表示で知らせる）
async function loadExclusionsForDisplay() {
  try {
    return await exclusionLoader.loadItems();
  } catch (e) {
    console.error('[GitHub UI Translator] 除外の設定を読み込めませんでした', e);
    return null;
  }
}

// 読み込んだ除外設定（失敗したときはnull）を反映する。読み込めなかったときは、前のページの値で
// スイッチや状態を表示しないよう、空にする
function setExclusions(loaded) {
  exclusionsLoaded = Boolean(loaded);
  exclusionsStale = false;
  exclusionItems = loaded ?? NO_EXCLUSION_ITEMS;
}

// ポップアップを開いたまま、オプション画面などほかの場所で除外が変わったら、手元の一覧に反映して表示を合わせる。
// 読み込みの途中なら、その読み込みの結果にも重ねる（exclusionLoader）
chrome.storage.onChanged?.addListener((changes, area) => {
  if (area !== 'local' || !Object.keys(changes).some(isExclusionKey)) return;
  exclusionLoader.recordChanges(changes);
  // ほかの画面で削除された除外は、このポップアップで追加したものでも、タブにリロードさせる根拠から外す
  for (const [key, change] of Object.entries(changes)) {
    // 削除されたか、別のidで再追加された（このポップアップの追加ではなくなった）ものを外す
    if (isExclusionKey(key) && addedExclusions.has(key) && change?.newValue?.id !== addedExclusions.get(key)) {
      addedExclusions.delete(key);
    }
  }
  if (!exclusionsLoaded) return;
  exclusionItems = applyExclusionItemChanges(exclusionItems, changes);
  if (!initialized) return;
  renderExclusions();
  updateStatus(toggle.checked);
});

async function refreshPageInfo() {
  const info = await requestPageInfo();
  // 除外設定を読み込めていないときや暫定の表示のときは、同じページでも読み込みをやり直す
  const samePage = isSamePage(info, pageInfo);
  if (samePage && exclusionsLoaded && !exclusionsStale) return;
  // ページが変わる間にほかの画面で除外が変わっていることもあるので、保存済みの値も読み直す。
  // pageInfoは読み込みが終わってから表示と同時に切り替える。先に書き換えると、その間は画面に前のページが
  // 出ているのに、スイッチを押すと新しいページを保存してしまう
  const latestExclusions = await loadExclusionsForDisplay();
  // 同じページの暫定の表示を読み直せなかったときは、暫定の表示を残して次回またやり直す
  if (!latestExclusions && samePage && exclusionsLoaded) return;
  pageInfo = info;
  setExclusions(latestExclusions);
  exclusionError.hidden = true;
  renderExclusions();
  updateStatus(toggle.checked);
}

function renderExclusions() {
  exclusionUnavailable.hidden = Boolean(pageInfo);
  exclusionLoadError.hidden = !pageInfo || exclusionsLoaded;
  excludePageToggle.disabled = !pageInfo || !exclusionsLoaded;
  excludeRepoToggle.disabled = !pageInfo?.repository || !exclusionsLoaded;
  // リポジトリのないページ（設定画面など）では、リポジトリの項目を出さない
  excludeRepoOption.hidden = Boolean(pageInfo) && !pageInfo.repository;
  excludePageTarget.textContent = pageInfo?.path ?? '';
  excludePageTarget.title = pageInfo?.path ?? '';
  excludeRepoTarget.textContent = pageInfo?.repository ?? '';
  const exclusions = currentExclusions();
  excludePageToggle.checked = Boolean(pageInfo) && exclusions.excludedPages.includes(pageInfo.path);
  excludeRepoToggle.checked = Boolean(pageInfo?.repository) && exclusions.excludedRepos.includes(pageInfo.repository);
}

// 除外を1件だけ追加・削除して保存し、表示中のタブに伝える。保存は1件ごとのキーなので、
// オプション画面などほかの場所での変更を打ち消さない（shared.jsのsaveExclusionを参照）。
// タブには値を送らず、content.jsが保存済みの最新の値を読み直して、除外したならリロードし、
// 解除したならその場で翻訳を始める（ほかのタブはstorage.onChangedで、次にページを移ったときに反映する）
async function updateExclusion(type, value, excluded, host) {
  exclusionError.hidden = true;
  const key = exclusionKey(type, value, host);
  let saved = true;
  try {
    const savedId = await saveExclusion(type, value, excluded, host);
    // 保存できたら、このあとの表示の更新が失敗しても伝えるよう、ここで予約する。
    // タブには、キューに残っている操作も終わってからnotifyTabで伝える
    notifyPending = true;
    if (excluded) addedExclusions.set(key, savedId);
    else addedExclusions.delete(key);
  } catch (e) {
    console.error('[GitHub UI Translator] 除外の設定を保存できませんでした', e);
    saved = false;
    exclusionError.hidden = false;
  }
  // スイッチと状態の表示は、保存済みの最新の値に合わせる（保存に失敗したときは元に戻る）
  try {
    setExclusions(await exclusionLoader.loadItems());
  } catch (e) {
    // 読み直せなくても、保存できた1件の変更は分かっているので、手元の一覧に反映して暫定の表示にする。
    // ほかの画面での変更は入っていないかもしれないので、次の定期的な問い合わせで一覧を読み直す
    console.error('[GitHub UI Translator] 除外の設定を読み直せませんでした', e);
    exclusionsStale = true;
    if (saved) {
      exclusionItems = applyExclusionItemChanges(exclusionItems, { [key]: excluded ? { newValue: {} } : { oldValue: {} } });
    }
  }
  renderExclusions();
  updateStatus(toggle.checked);
}

// タブがリロードしている間は、content.jsがまだ読み込まれておらず、ページの情報を取れない（nullになる）。
// スイッチを押したときに表示していたページがあるのに取れなければ、別のページへ移ったとは限らないので、
// 少し待って問い合わせ直す。リロードが終わって同じページに戻れば、押した操作をそのまま適用できる
const PAGE_INFO_RETRY_INTERVAL = 200;
const PAGE_INFO_RETRY_TIMEOUT = 5000;

async function requestPageInfoAfterReload(displayed) {
  const deadline = Date.now() + PAGE_INFO_RETRY_TIMEOUT;
  let info = await requestPageInfo();
  while (!info && displayed && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, PAGE_INFO_RETRY_INTERVAL));
    info = await requestPageInfo();
  }
  return info;
}

// スイッチを押したときも、保存の前にページを問い合わせ直す。押したときに表示していたページと違えば、
// 表示していないページを除外しないよう保存せず、表示を新しいページに合わせる。
// displayedとcheckedは押した時点の値で、キューで順番を待つ間に表示が変わっても押したときの内容で判定する
async function handleExclusionToggle(type, checked, displayed) {
  const latest = await requestPageInfoAfterReload(displayed);
  if (!isSamePage(latest, displayed)) {
    await refreshPageInfo();
    // refreshPageInfoが先に新しいページを反映していた場合も、スイッチは保存済みの値に戻す
    renderExclusions();
    return;
  }
  const value = type === 'page' ? latest?.path : latest?.repository;
  if (value) await updateExclusion(type, value, checked, latest.host);
}

// スイッチが押されたら、キューで順番を待つ前に、タブが判定中のリロードを取り消させる。前の通知でタブが
// まだ判定している間にOFFが押されると、OFFを保存する前に、まだ保存されているONでリロードしてしまうため。
// 取り消させた判定の追加は、次の通知に含め直す（押された操作でOFFにしたものは、updateExclusionで外れる）
function holdPendingReload() {
  if (activeTabId === null) return;
  chrome.tabs.sendMessage(activeTabId, { type: 'holdExclusionReload' }).catch(() => {});
  for (const [key, id] of lastNotifiedExclusions) if (!addedExclusions.has(key)) addedExclusions.set(key, id);
  if (lastNotifiedExclusions.size > 0) notifyPending = true;
  lastNotifiedExclusions = new Map();
}

excludePageToggle.addEventListener('change', () => {
  const checked = excludePageToggle.checked;
  const displayed = pageInfo;
  holdPendingReload();
  enqueueExclusionTask(() => handleExclusionToggle('page', checked, displayed));
});

excludeRepoToggle.addEventListener('change', () => {
  const checked = excludeRepoToggle.checked;
  const displayed = pageInfo;
  holdPendingReload();
  enqueueExclusionTask(() => handleExclusionToggle('repo', checked, displayed));
});

toggle.addEventListener('change', () => {
  const enabled = toggle.checked;
  updateStatus(enabled);
  chrome.storage.local.set({ enabled });
});

languageSelect.addEventListener('change', () => {
  updateStatus(toggle.checked);
  if (languageSelect.value === AUTO_LANGUAGE) {
    chrome.storage.local.remove('language');
  } else {
    chrome.storage.local.set({ language: languageSelect.value });
  }
});

globalHeaderToggle.addEventListener('change', () => {
  chrome.storage.local.set({ translateGlobalHeader: globalHeaderToggle.checked });
});

// 次にページを開いたときから反映するので、content.jsは開いているタブをリロードしない
hideUntilTranslatedToggle.addEventListener('change', () => {
  chrome.storage.local.set({ hideUntilTranslated: hideUntilTranslatedToggle.checked });
});

altClickEditToggle.addEventListener('change', () => {
  chrome.storage.local.set({ editOnAltClick: altClickEditToggle.checked });
});

// ユーザー辞書はオプションページで管理する。openOptionsPageはChrome・Firefoxの
// どちらでも、すでに開いているオプションページがあればそれを前面に出す
userDictionaryLink.addEventListener('click', (event) => {
  if (typeof chrome.runtime.openOptionsPage !== 'function') return;
  event.preventDefault();
  chrome.runtime.openOptionsPage();
  window.close();
});

// ONでも「自動」で対応する辞書がなければ翻訳されないので、言語を選ぶよう案内する
// data-stateは状態を示す点の色に使う（popup.htmlのCSSを参照）
function updateStatus(enabled) {
  if (!enabled) {
    status.textContent = getMessage('translationDisabledStatus');
    status.dataset.state = 'off';
  } else if (pageInfo && isPathExcluded(pageInfo.path, currentExclusions())) {
    status.textContent = getMessage('pageExcludedStatus');
    status.dataset.state = 'off';
  } else if (languageSelect.value === AUTO_LANGUAGE && autoLanguageUnsupported) {
    status.textContent = getMessage('unsupportedBrowserLanguageStatus');
    status.dataset.state = 'warning';
  } else {
    status.textContent = getMessage('translationEnabledStatus');
    status.dataset.state = 'on';
  }
}

initialize();
