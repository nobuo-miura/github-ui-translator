// 翻訳前の英語が一瞬見えるのを防ぐため、最初の翻訳が終わるまでページを見えなくする（document_startで実行）。
// 見えなくする方法と時間の上限はcloak.cssにある。翻訳が終わるとcontent.jsが属性を外す。
// 隠す時間を短くするため、content.jsより先に動くここで辞書を読み込み始める（preloadDictionary）
(() => {
  const {
    BUNDLED_LANGUAGES, DEFAULT_EXCLUSION_HOST, exclusionsFromItems, isGheHost, isPathExcluded, loadBundledDictionary, resolveDefaultLanguage
  } = globalThis.GitHubUITranslator;
  // content.jsが翻訳しないホストでは何もしない（content.jsの先頭の判定と揃える）
  if (location.hostname !== DEFAULT_EXCLUSION_HOST &&
    (!isGheHost(location.hostname) || location.protocol !== 'https:' || location.port)) return;

  const CLOAK_ATTRIBUTE = 'data-github-ui-translator-cloak';
  let revealed = false;

  // 設定の読み込みより先に呼ばれたら、そのあとも見えなくしない
  function show() {
    revealed = true;
    document.documentElement?.removeAttribute(CLOAK_ATTRIBUTE);
  }

  // ==== 辞書の先読み ====
  //
  // content.jsはページの解析が終わってから動き、そのころはGitHubのスクリプトも動くので、そこから読み込むと待たされる。
  // *.ghe.com では、辞書を読む前に権限の確認が必要なので先読みしない
  let canPreload = location.hostname === DEFAULT_EXCLUSION_HOST;
  // 先読みした辞書。{ language, dictionary: 辞書のPromise }
  let preload = null;

  // 失敗したらnullにし、content.jsが読み込み直す（エラーの出力もcontent.jsに任せる）
  function preloadDictionary(language) {
    if (canPreload) preload = { language, dictionary: loadBundledDictionary(language).catch(() => null) };
  }

  // 先読みを終え、それまでに先読みしたものを返す。以後は先読みせず、大きな辞書への参照も残さない
  function endPreload() {
    const ended = preload;
    preload = null;
    canPreload = false;
    return ended;
  }

  // content.jsが使う
  globalThis.GitHubUITranslatorCloak = {
    // 言語が未設定のときに、表示言語から決めた初期言語。対応する辞書がなければnull、まだ決めていなければundefined
    defaultLanguage: undefined,
    // 辞書を読み込むときに呼ぶ。先読みした辞書のPromiseを返す。先読みしていないか、言語が違えばnullを返す
    takeDictionary(language) {
      const ended = endPreload();
      return ended?.language === language ? ended.dictionary : null;
    },
    // 最初の翻訳が終わったときと、翻訳せずに終わるときに呼ぶ。使わなかった辞書は捨てる
    reveal() {
      endPreload();
      show();
    }
  };

  // 時間切れで表示に戻ったら、属性も外す。残っていると、画面の切り替えでbodyが差し替わったときにまた隠れる。
  // content.jsがまだ動いていないこともあるので、先読みした辞書は捨てない
  document.addEventListener('animationend', (event) => {
    if (event.animationName === 'github-ui-translator-cloak') show();
  });

  // ==== 隠している間の誤操作の防止 ====
  //
  // 見えないリンクやボタンを押してしまわないよう、隠している間のクリックを止める。EnterキーやSpaceキーで
  // 押したときもclickイベントになる。隠している間に押し始めて表示後に離したときも、同じ操作のクリックなので止める。
  // cloak.cssでvisibility: hiddenにすると、入力欄への自動フォーカスまで失われるので使わない

  // 属性だけが残っても操作できなくならないよう、実際に見えていないことも確かめる
  function isHidden() {
    return document.documentElement?.hasAttribute(CLOAK_ATTRIBUTE) === true &&
      Boolean(document.body) && getComputedStyle(document.body).opacity === '0';
  }

  // 隠している間に押し始めたポインター（マウス・タッチ・ペン）のid。同じポインターを押し直すと記録し直す
  const pointersPressedWhileHidden = new Set();
  function recordPointer(event) {
    if (!event.isTrusted) return;
    if (isHidden()) pointersPressedWhileHidden.add(event.pointerId);
    else pointersPressedWhileHidden.delete(event.pointerId);
  }

  // 隠している間に押し始めたSpace・Enterキー。Spaceは離したとき、Enterは押し続けたときにもクリックになる。
  // ほかのキーを挟んでも記録が変わらないよう、キーごとに持つ。押し直すと記録し直すので、keyupでは消さない
  // （押したまま別のウィンドウへ移るとkeyupは届かない）
  const keysPressedWhileHidden = new Set();
  // 最後に押したキー（離したら消す）。clickイベントからは、どのキーで押したか分からないので、これで見分ける。
  // Enterによるクリックはkeydownの処理が終わってから起きることがあるので、押している間は消さない
  let currentKey = null;
  function trackKey(event) {
    if (!event.isTrusted || (event.key !== ' ' && event.key !== 'Enter')) return;
    const key = event.code || event.key;
    // 押し続けたときの繰り返し（repeat）では、押し始めた時点の記録を変えない
    if (event.type === 'keydown' && !event.repeat) {
      if (isHidden()) keysPressedWhileHidden.add(key);
      else keysPressedWhileHidden.delete(key);
    }
    currentKey = key;
    // Spaceによるクリックはkeyupの処理の中で起きるので、それが終わってから消す
    if (event.type === 'keyup') setTimeout(() => { currentKey = null; }, 0);
  }

  function blockHiddenClick(event) {
    // GitHubのスクリプトによるクリックは止めない
    if (!event.isTrusted) return;
    // キーボードによるクリックは、押した回数（detail）が0になる
    const startedWhileHidden = event.detail === 0 ? keysPressedWhileHidden.has(currentKey) : pointersPressedWhileHidden.has(event.pointerId);
    if (!startedWhileHidden && !isHidden()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  window.addEventListener('pointerdown', recordPointer, true);
  window.addEventListener('keydown', trackKey, true);
  window.addEventListener('keyup', trackKey, true);
  // 押したまま別のウィンドウへ移ると、keyupが届かない
  window.addEventListener('blur', () => { currentKey = null; });
  window.addEventListener('click', blockHiddenClick, true);
  // 中央ボタンのクリック（新しいタブで開く）
  window.addEventListener('auxclick', blockHiddenClick, true);

  async function cloak() {
    const items = await new Promise((resolve, reject) => {
      chrome.storage.local.get(null, (result) => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve(result);
      });
    });
    // 翻訳しないページは見えなくせず、辞書も読み込まない
    if (items.enabled === false || isPathExcluded(location.pathname, exclusionsFromItems(items, location.hostname))) return;
    let { language } = items;
    if (!language) {
      language = resolveDefaultLanguage(chrome.i18n.getUILanguage(), BUNDLED_LANGUAGES);
      globalThis.GitHubUITranslatorCloak.defaultLanguage = language;
    }
    if (!language) return;
    preloadDictionary(language);
    // ポップアップでオフにしているとき
    if (items.hideUntilTranslated === false) return;
    // すでに英語が表示されていたら、いったん消えて見えるほうが目立つので何もしない
    if (revealed || performance.getEntriesByType('paint').length > 0) return;
    document.documentElement?.setAttribute(CLOAK_ATTRIBUTE, '');
  }

  cloak().catch((e) => {
    console.error('[GitHub UI Translator] 翻訳前の表示を隠せませんでした', e);
  });
})();
