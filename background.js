// GitHub UI Translator - background
//
// GitHub Enterprise Cloud（データレジデンシー）は github.com ではなく <サブドメイン>.ghe.com で動く。
// *.ghe.com へのアクセスは、利用者が許可したときだけ使う任意の権限（optional_host_permissions）に
// しているので、manifest.jsonのcontent_scriptsには書けない。許可されている *.ghe.com のホストに合わせて、
// content scriptを動的に登録する。
//
// 登録し直すのは次のとき:
// - 権限の許可・取り消し（オプション画面のほか、ブラウザーの拡張機能の設定画面から変えた場合も含む）
// - 拡張機能のインストール・更新（Firefoxでは更新で動的に登録したcontent scriptが消える）
// - ブラウザーの起動

// ChromeはService Workerでこのファイルだけを読み込むので、shared.jsをここで読み込む。
// Firefoxはmanifest.jsonのbackground.scriptsでshared.jsを先に読み込む（importScriptsはない）
if (typeof importScripts === 'function' && !globalThis.GitHubUITranslator) importScripts('shared.js');

(() => {
  const { GHE_RECHECK_KEY, gheOriginsOf, isGheOrigin, loadLanguages, loadBundledDictionary } = globalThis.GitHubUITranslator;
  // 登録のidと、そのスクリプトで動かす主なファイル（翻訳と、翻訳前の表示を隠す処理）
  const GHE_CONTENT_SCRIPT = { id: 'ghe-content', file: 'content.js' };
  const GHE_CLOAK_SCRIPT = { id: 'ghe-cloak', file: 'cloak.js' };

  // 読み込むファイルとタイミングは、github.com用のcontent_scriptsと同じにする（shared.js → content.jsの順番を含む）
  function gheScript({ id, file }, matches) {
    const entry = chrome.runtime.getManifest().content_scripts.find(({ js }) => js.includes(file));
    return { id, matches, js: entry.js, ...(entry.css && { css: entry.css }), runAt: entry.run_at };
  }

  const sameList = (a = [], b = []) => a.length === b.length && a.every((value, i) => value === b[i]);

  function isSameRegistration(registered, wanted) {
    return sameList([...(registered.matches ?? [])].sort(), wanted.matches) &&
      sameList(registered.js, wanted.js) &&
      sameList(registered.css, wanted.css) &&
      registered.runAt === wanted.runAt;
  }

  // 許可されている権限に合わせて登録を変える。登録済みのものは外さずに書き換える。
  // 外してから登録し直すと、登録に失敗したときに、それまで動いていた翻訳まで止まってしまう
  async function syncGheScript(script, matches) {
    const [registered] = await chrome.scripting.getRegisteredContentScripts({ ids: [script.id] });
    if (matches.length === 0) {
      if (registered) await chrome.scripting.unregisterContentScripts({ ids: [script.id] });
      return;
    }
    const wanted = gheScript(script, matches);
    if (!registered) await chrome.scripting.registerContentScripts([wanted]);
    // 更新で読み込むファイルが変わったときや、許可されたホストが変わったときに書き換える
    else if (!isSameRegistration(registered, wanted)) await chrome.scripting.updateContentScripts([wanted]);
  }

  // 翻訳と、翻訳前の表示を隠す処理を登録する。隠す処理は登録できなくても翻訳には影響しないので、
  // 失敗は記録するだけにする
  async function syncGheContentScripts() {
    const { origins } = await chrome.permissions.getAll();
    const matches = gheOriginsOf(origins);
    try {
      await syncGheScript(GHE_CONTENT_SCRIPT, matches);
    } finally {
      await syncGheCloakScript(matches).catch((e) => {
        console.error('[GitHub UI Translator] *.ghe.com の表示を隠すスクリプトを登録できませんでした', e);
      });
    }
  }

  // 翻訳が登録されていないホストで隠すと、翻訳されないまま待たせるだけになる。翻訳の登録や書き換えに
  // 失敗したときも含めて、許可されていて、翻訳が実際に登録されているホストだけに合わせる（なければ登録を外す）
  async function syncGheCloakScript(matches) {
    const [content] = await chrome.scripting.getRegisteredContentScripts({ ids: [GHE_CONTENT_SCRIPT.id] });
    await syncGheScript(GHE_CLOAK_SCRIPT, matches.filter((match) => content?.matches?.includes(match)));
  }

  // 登録を解除しても読み込み済みのスクリプトは止まらない。再登録やgetAllの成否にかかわらず、
  // onRemovedが通知した個別の権限をすぐに伝える。タブのURLは参照しない。
  // 知らせは2つの経路で届ける。1つ目は全タブへの直接の送信。2つ目はstorageの合図で、受け取った
  // Enterpriseのタブは権限を確かめ直す。content.jsのないタブ（新しいタブやGitHub以外のサイトなど）への
  // 送信は必ず失敗し、Promise.allはそれでrejectするので、通常は直接の送信と合図の両方が届く
  async function notifyGheAccessRemoved(removed) {
    try {
      const tabs = await chrome.tabs.query({});
      const message = { type: 'gheAccessRemoved', removed };
      await Promise.all(tabs.filter((tab) => tab.id != null).map((tab) =>
        chrome.tabs.sendMessage(tab.id, message)));
    } catch {
      // 受け手のないタブと、送信に失敗したEnterpriseのタブは区別できないので、合図で全Enterpriseタブに
      // 確かめ直させる。同時に複数の取り消しがあっても変更イベントが発生するよう、毎回違う値を使う
      await chrome.storage.local.set({ [GHE_RECHECK_KEY]: Math.random() });
      await chrome.storage.local.remove(GHE_RECHECK_KEY);
    }
  }

  // 送信元のページ自身に対する個別の許可を確認する。メッセージから任意のURLやファイル名は受け取らない
  async function respondToGhePage(message, sender) {
    const origin = `${new URL(sender.url).origin}/*`;
    if (!isGheOrigin(origin) || !(await chrome.permissions.getAll()).origins?.includes(origin)) {
      return { allowed: false };
    }
    if (message.type === 'getGheAccess') return { allowed: true };
    const languages = await loadLanguages();
    if (message.type === 'getGheLanguages') return { languages };
    if (!languages.some(({ code }) => code === message.language)) return { allowed: false };
    return { translations: await loadBundledDictionary(message.language) };
  }

  // 処理を1つずつ順番に行う。重ねて動かすと、同じidの登録がぶつかって失敗する。
  // 戻り値はその処理の結果で、失敗したらrejectする（エラーはここで記録し、次の処理は続ける）
  let queue = Promise.resolve();
  function enqueue(task, errorMessage) {
    const run = queue.then(task);
    queue = run.catch((e) => console.error(`[GitHub UI Translator] ${errorMessage}`, e));
    return run;
  }

  const scheduleSync = () => enqueue(syncGheContentScripts, '*.ghe.com のcontent scriptを登録できませんでした');
  // イベントから呼ぶときは、失敗をenqueueが記録するので、ここでは結果を捨てる
  const ignoreResult = (promise) => promise.catch(() => {});

  // 廃止した設定（原文のツールチップ表示）の保存値。更新のときに削除する
  const OBSOLETE_SETTING_KEYS = ['showOriginalOnHover'];

  chrome.runtime.onInstalled.addListener(() => Promise.all([
    ignoreResult(scheduleSync()),
    ignoreResult(chrome.storage.local.remove(OBSOLETE_SETTING_KEYS))
  ]));
  chrome.runtime.onStartup.addListener(() => ignoreResult(scheduleSync()));
  chrome.permissions.onAdded.addListener(() => ignoreResult(scheduleSync()));
  chrome.permissions.onRemoved.addListener(({ origins }) => {
    const removed = gheOriginsOf(origins);
    const sync = ignoreResult(scheduleSync());
    if (!removed.length) return sync;
    const notify = notifyGheAccessRemoved(removed).catch((e) => {
      console.error('[GitHub UI Translator] 権限の取り消しを通知できませんでした', e);
    });
    return Promise.all([sync, notify]);
  });

  // オプション画面は登録に失敗したときに再試行できる。ページからは権限と同梱辞書だけを問い合わせる
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return false;
    if (message?.type === 'syncGheContentScripts' && sender.url?.split('#')[0] === chrome.runtime.getURL('options.html')) {
      scheduleSync().then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
      return true;
    }
    if (['getGheAccess', 'getGheLanguages', 'getGheDictionary'].includes(message?.type)) {
      respondToGhePage(message, sender).then(sendResponse, () => sendResponse({ allowed: false }));
      return true;
    }
    return false;
  });
})();
