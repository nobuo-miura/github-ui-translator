// 拡張機能内で共有する辞書・言語・UIローカライズ処理
(() => {
  function stripJsonComments(text) {
    return text
      .split('\n')
      .filter((line) => !/^\s*\/\//.test(line))
      .join('\n');
  }

  // Enterpriseのページには辞書を公開しない。許可済みのcontent scriptだけがbackground経由で取得する
  function isGhePage() {
    return globalThis.location?.protocol === 'https:' && isGheHost(location.hostname);
  }

  async function loadLanguages() {
    if (isGhePage()) {
      const result = await chrome.runtime.sendMessage({ type: 'getGheLanguages' });
      if (!Array.isArray(result?.languages)) throw new Error('Failed to load languages');
      return result.languages;
    }
    const url = chrome.runtime.getURL('languages.json');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load languages: ${res.status}`);

    const data = await res.json();
    if (!Array.isArray(data.languages)) throw new Error('Invalid languages.json');
    return data.languages;
  }

  // 同梱辞書の言語コード。languages.jsonと同じ順で揃える（scripts/validate.mjsで検査）。
  // ページの先頭で動くcloak.jsは、languages.jsonの読み込みを待つと辞書の先読みが間に合わないので、これで初期言語を決める
  const BUNDLED_LANGUAGES = ['ja', 'zh-CN', 'zh-TW', 'es', 'de', 'pt-BR', 'ko', 'fr', 'ru', 'uk'];

  // ブラウザーの表示言語（"de"、"pt-BR"、"zh_CN"等）から、同梱辞書の言語コードを選ぶ。
  // 完全一致を優先し、中国語は文字体系・地域、それ以外は言語部分（"pt-PT" → "pt-BR"等）で選ぶ。
  // どれにも当てはまらなければnullを返し、翻訳しない（未対応の言語で別の言語に変わるのを防ぐ）
  function resolveDefaultLanguage(uiLanguage, codes) {
    const normalized = String(uiLanguage || '').replace(/_/g, '-').toLowerCase();
    if (!normalized) return null;

    const exact = codes.find((code) => code.toLowerCase() === normalized);
    if (exact) return exact;

    const base = normalized.split('-')[0];
    // 中国語は文字体系を優先する。明示されたHans/Hantがなければ地域で選ぶ。
    // 香港・マカオには、同梱する台湾向けの繁体字辞書を使う。
    if (base === 'zh') {
      const parts = normalized.split('-');
      const script = parts.find((part) => part === 'hans' || part === 'hant');
      const traditional = script ? script === 'hant' : parts.some((part) => ['tw', 'hk', 'mo'].includes(part));
      const preferred = codes.find((code) => code.toLowerCase() === (traditional ? 'zh-tw' : 'zh-cn'));
      if (preferred) return preferred;
    }

    const sameBase = codes.find((code) => code.toLowerCase().split('-')[0] === base);
    return sameBase || null;
  }

  // 言語が未設定（インストール直後など）のときの初期言語を返す。
  // 対応する辞書がない場合や、言語一覧を読み込めなかった場合はnullを返す
  async function getDefaultLanguage() {
    try {
      const languages = await loadLanguages();
      return resolveDefaultLanguage(chrome.i18n.getUILanguage(), languages.map(({ code }) => code));
    } catch {
      return null;
    }
  }

  function getMessage(key, substitutions) {
    return chrome.i18n.getMessage(key, substitutions) || key;
  }

  function localizeDocument() {
    const uiLanguage = chrome.i18n.getUILanguage();
    document.documentElement.lang = uiLanguage ? uiLanguage.split('-')[0] : 'en';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = getMessage(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      el.setAttribute('aria-label', getMessage(el.dataset.i18nAriaLabel));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', getMessage(el.dataset.i18nPlaceholder));
    });
  }

  // 同梱辞書（dictionaries/<code>.json）を読み込み、translationsをプロトタイプなし
  // オブジェクトで返す。通常オブジェクトだと画面上のテキストが "toString" や
  // "hasOwnProperty" のときObject.prototypeの継承プロパティが辞書ヒット扱いになるため
  async function loadBundledDictionary(language) {
    if (isGhePage()) {
      const result = await chrome.runtime.sendMessage({ type: 'getGheDictionary', language });
      if (!result?.translations) throw new Error('Failed to load dictionary');
      return Object.assign(Object.create(null), result.translations);
    }
    const url = chrome.runtime.getURL(`dictionaries/${language}.json`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const data = JSON.parse(stripJsonComments(text));
    // 数千件あるので、別のオブジェクトへ写さずに、読み込んだオブジェクトのプロトタイプを外す
    return Object.setPrototypeOf(data.translations || {}, null);
  }

  // ==== ユーザー辞書 ====
  //
  // 同梱辞書の既存キーの訳だけを、利用者がローカルで上書きできる（新しいキーは追加しない。
  // 許可リスト方式・完全一致の方針を保ち、リポジトリ名などとの偶然一致を増やさないため）。
  // chrome.storage.localに、1項目ごとに別のキー "userDict:<code>:<原文>" で次の形で保存する:
  //   { t: "<訳文>" | null, base: "<編集時点の同梱訳>", at: "<ISO日時>" }
  // t が null の項目は「英語のまま表示する（訳さない）」。
  // base は、あとで同梱辞書の訳が変わった（提案が採用された等）ことに気づくために持つ。
  // 言語ごとに1つのキーへまとめて保存すると、オプションページとGitHubのタブのように
  // 別の画面で同時に別の項目を保存したとき、後の保存が先の編集を上書きする。画面をまたいだ
  // 排他制御はできないため、項目ごとのキーにして、保存は編集した項目だけを書き換える。
  // storage.syncは合計約100KB・1項目8KBの上限があり全件の上書きに足りないため使わない
  const USER_DICT_PREFIX = 'userDict:';
  // content.jsのINLINE_TAGS / INLINE_TAG_PATTERN、scripts/validate.mjsと揃える
  const INLINE_TAG_PATTERN = /<([a-z]+)>([^<]*)<\/\1>/g;
  const MAX_TRANSLATION_LENGTH = 1000;
  // 訳文でも中身を変えられないインラインタグ。content.jsの除外セレクター（EXCLUDE_SELECTOR_BASE）に
  // タグ名で入っているもので、ページ側は中身が原文と同じ場合だけ文全体を訳す（scripts/validate.mjsと揃える）
  const PROTECTED_INLINE_TAGS = new Set(['code']);

  // ==== 変数入りのキー ====
  //
  // "Export … for <strong>@{user}</strong>." のように、人やリポジトリごとに変わる名前、
  // メールアドレス、電話番号、キーの名前、カテゴリ名、アプリ名、チーム名、トークン名、ブランチ名、日付、件数を含む文のキーに使う。使える文字だけに一致させ、訳文にはページの値をそのまま入れる。
  // 何にでも一致する変数は、ユーザーが書いた文章まで訳してしまうので用意しない。
  // 1つの文に同じ種類の別の名前が出るときは {user2} のように番号を付ける（同じ変数は同じ名前にだけ一致する）
  // scripts/variables.mjsと揃える
  const VARIABLE_PATTERN = /\{(user|owner|repo|email|phone|key|category|app|team|token|branch|date|count)([2-9]?)\}/g;
  // Enterprise Managed Usersのユーザー名は「名前_短縮コード」の形で、アンダースコアを含む
  const ACCOUNT_NAME = '[A-Za-z0-9][A-Za-z0-9_-]{0,38}';
  // キーの名前（"⌘"・"Ctrl"・"k"）。OSによって変わる。長い名前から順に並べ、先頭が大文字の表記も含める
  const KEY_NAMES = [
    'question mark', 'page down', 'page up', 'backspace', 'command', 'control', 'windows', 'option', 'escape', 'return',
    'delete', 'enter', 'shift', 'right', 'space', 'super', 'home', 'down', 'left', 'meta', 'ctrl', 'cmd', 'alt', 'end',
    'esc', 'tab', 'win', 'up'
  ].flatMap((name) => [name, name[0].toUpperCase() + name.slice(1)]).join('|');
  const KEY = `(?:${KEY_NAMES}|[⌘⌥⇧⌃↑↓←→↵⏎⌫⇥]|[A-Za-z0-9?/.,>])`;
  // 文の区切りの空白（正規表現の[]の中に書く）。\sから、名前の一部として残す全角スペース（U+3000）だけを除いたもの
  const SPACE = ' \\t\\n\\v\\f\\r\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\ufeff';
  const SPACE_PATTERN = new RegExp(`[${SPACE}]`);
  // 自由に付けられる名前。空白や記号、絵文字も入る。前後の空白は文の区切りなので含めない
  const FREE_NAME = `[^<>{}${SPACE}](?:[^<>{}]{0,58}[^<>{}${SPACE}])?`;
  const VARIABLE_VALUES = {
    // GitHub Appが操作したときの名前には「[bot]」が付く（"github-actions[bot]"）
    user: `${ACCOUNT_NAME}(?:\\[bot\\])?`,
    owner: ACCOUNT_NAME,
    repo: '[A-Za-z0-9._-]{1,100}',
    // 「@」を必ず含む文字列だけに一致させる。文の区切りになる記号と、訳文のタグや変数と紛れる記号は除く
    email: '[^\\s@<>"(),:;{}]{1,64}@[A-Za-z0-9.-]{1,255}',
    // 国番号付きの電話番号（"+81 9012345678"）。GitHubは途中の桁を「X」で伏せて表示することがある
    phone: '\\+[0-9]{1,4}[\\s-][0-9X][0-9X\\s-]{2,18}[0-9X]',
    // 1つのキーか、その組み合わせ（"command + shift + k"・"command shift and V"）
    key: `${KEY}(?:(?:\\s*\\+\\s*|\\s+and\\s+|\\s+)${KEY}){0,4}`,
    // ディスカッションのカテゴリ名
    category: FREE_NAME,
    // GitHub Appの名前。「Install {app}」はほかの文にも一致するので、content.jsがアプリの設定画面だけで使う
    app: FREE_NAME,
    // Organizationのチーム名。「Add member to {team}」はほかの文にも一致するので、content.jsがチームの画面だけで使う
    team: FREE_NAME,
    // 個人アクセストークンに付けた名前（トークンの値ではない）。content.jsがOrganizationのトークンの画面だけで使う
    token: FREE_NAME,
    // ブランチ名。Gitで使えない空白と記号を除く。「feature/<id>」「feature/{id}」は使えるが、文の中のタグ（<a>など）と
    // 同じ文字列だけは区別できないので除く。「to {branch} and」はほかの文にも一致するので、
    // content.jsがパルスとコントリビューターの画面と、リポジトリトップのブランチの案内だけで使う。
    // フォークの案内では、前に元のリポジトリの名前が付く（"octocat/hello:main"）
    branch: '(?:[A-Za-z0-9_.-]{1,100}(?:/[A-Za-z0-9_.-]{1,100})?:)?(?:(?!</?(?:a|b|button|code|em|i|kbd|span|strong)>)[^\\s~^:?*\\[\\\\]){1,255}',
    // 年月日。英語の表記（"Jan 23, 2027"・"Tue, Sep 28 2027"）のほか、GitHubがブラウザーの言語で表示する
    // もの（"2026年9月19日"・"2026년 9월 19일"・"19 de setembro de 2026"・"19. September 2026"と、数字だけの
    // "2026/12/1"・"12/1/2026"・"1.12.2026"・"2026. 12. 1."）。訳文にも元の表記のまま入れる
    date: `(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),[${SPACE}]+)?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[${SPACE}]+[0-9]{1,2},?[${SPACE}]+[0-9]{4}` +
      `|[0-9]{4}(?:[/-]|\\.[${SPACE}]*)[0-9]{1,2}(?:[/-]|\\.[${SPACE}]*)[0-9]{1,2}\\.?|[0-9]{1,2}[/.-][0-9]{1,2}[/.-][0-9]{4}` +
      `|[0-9]{4}[年년][${SPACE}]*[0-9]{1,2}[月월][${SPACE}]*[0-9]{1,2}[日일]` +
      `|[0-9]{1,2}(?:\\.|er)?[${SPACE}]+(?:de[${SPACE}]+)?\\p{L}{3,12}\\.?[${SPACE}]+(?:de[${SPACE}]+)?[0-9]{4}(?:[${SPACE}]+[гр]\\.)?`,
    // 件数（"2"・"1,234"）。英語の単数形（"1 key"）は別のキーにする
    count: '(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)'
  };
  // 辞書 -> 変数入りのキーを正規表現にした配列。辞書は読み込んだあと変更しないので1回だけ作る
  const variableKeyCache = new WeakMap();

  // 対応していない変数（"{name}"）も含めて取り出す。訳文だけに書かれていると、そのまま画面に出るため
  function variablesOf(text) {
    return [...new Set(text.match(/\{[^{}]*\}/g))].sort().join();
  }

  function compileVariableKey(source) {
    const seen = new Set();
    let pattern = '';
    let last = 0;
    // 固定の文言の空白は、ページ側の改行やインデントにも一致させる
    const escape = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replace(/ /g, `[${SPACE}]+`);
    for (const match of source.matchAll(VARIABLE_PATTERN)) {
      const name = match[1] + match[2];
      pattern += escape(source.slice(last, match.index));
      pattern += seen.has(name) ? `\\k<${name}>` : `(?<${name}>${VARIABLE_VALUES[match[1]]})`;
      seen.add(name);
      last = match.index + match[0].length;
    }
    // uフラグで、絵文字も1文字として数える
    return new RegExp(`^${pattern}${escape(source.slice(last))}$`, 'u');
  }

  // 変数入りのキーの、文の先頭と末尾にある固定の語（最初の変数より前の最初の語と、最後の変数より後ろの最後の語）。
  // 一致する文は必ずこの語で始まり、この語で終わるので、時間のかかる正規表現の前に、一致しないキーを除くために使う。
  // 文の途中の語をincludesで探すと、長い文では全体を調べることになり、かえって遅くなる。固定の語がない側は空文字
  function fixedEdgesOf(source) {
    const variables = [...source.matchAll(VARIABLE_PATTERN)];
    const last = variables.at(-1);
    return {
      start: source.slice(0, variables[0].index).split(' ')[0],
      end: source.slice(last.index + last[0].length).split(' ').at(-1)
    };
  }

  // 辞書にある変数入りのキー（辞書の順）と、照合に使う正規表現・固定の語。辞書ごとに一度だけ作る
  function variableKeysOf(dict) {
    let variableKeys = variableKeyCache.get(dict);
    if (!variableKeys) {
      const keys = Object.keys(dict).filter((source) => source.search(VARIABLE_PATTERN) >= 0)
        .map((source) => ({ source, regex: compileVariableKey(source), ...fixedEdgesOf(source) }));
      variableKeys = {
        keys,
        startChars: new Set(keys.map(({ start }) => start.charAt(0))),
        endChars: new Set(keys.map(({ end }) => end.slice(-1))),
        candidates: new Map()
      };
      variableKeyCache.set(dict, variableKeys);
    }
    return variableKeys;
  }

  // 変数入りのキーのうち、文の最初と最後の文字が、固定の語の最初と最後の文字と合うもの（辞書の順）。
  // 文字の組み合わせごとに一度だけ絞り込む。どのキーの固定の語にもない文字は区別せず1つにまとめるので、
  // 画面にどんな文字が出てきても、覚えておく組み合わせは増え続けない
  function variableKeyCandidates(dict, text) {
    const { keys, startChars, endChars, candidates } = variableKeysOf(dict);
    const first = startChars.has(text.charAt(0)) ? text.charAt(0) : '';
    const last = endChars.has(text.slice(-1)) ? text.slice(-1) : '';
    const edges = `${first} ${last}`;
    if (!candidates.has(edges)) {
      candidates.set(edges, keys.filter(({ start, end }) => (!start || start.charAt(0) === first) && (!end || end.slice(-1) === last)));
    }
    return candidates.get(edges);
  }

  // 文字列を [前の空白, 本体, 後ろの空白] に分ける。固定の文言だけなら（exact）、すべての空白を外側とみなす。
  // 名前が入るときは、全角スペースで始まる・終わる名前を変えないよう、文の区切りの空白だけを外側とみなす
  function splitEdgeSpaces(text, exact) {
    const isSpace = (char) => (exact ? /\s/ : SPACE_PATTERN).test(char);
    let start = 0;
    let end = text.length;
    while (start < end && isSpace(text[start])) start++;
    while (end > start && isSpace(text[end - 1])) end--;
    return [text.slice(0, start), text.slice(start, end), text.slice(end)];
  }

  // textの訳を辞書から引き、キーと、変数に名前を入れた訳文、完全一致かどうか（exact）を返す。なければnull。
  // 完全一致を優先し、一致しないときだけ変数入りのキーと文全体を照合する。
  // textは連続する空白を1つにした文字列、rawはその元の文字列。名前の中の空白を変えないように、
  // 変数入りのキーは元の文字列と照合する。canUseKeyは、一致した変数入りのキーをこの画面で使ってよいかを返す
  function findTranslation(dict, text, raw = text, canUseKey = () => true) {
    if (!text) return null;
    if (dict[text]) return { dictKey: text, translation: dict[text], exact: true };
    const [, original] = splitEdgeSpaces(raw, false);
    for (const { source, regex, start, end } of variableKeyCandidates(dict, original)) {
      if (!original.startsWith(start) || !original.endsWith(end)) continue;
      const names = regex.exec(original)?.groups;
      if (!names || !canUseKey(source)) continue;
      const translation = dict[source].replace(VARIABLE_PATTERN, (variable) => names[variable.slice(1, -1)] ?? variable);
      return { dictKey: source, translation, exact: false };
    }
    return null;
  }

  // その言語のユーザー辞書の項目キーに共通する接頭辞（"userDict:ja:"）
  function userDictKeyPrefix(language) {
    return `${USER_DICT_PREFIX}${language}:`;
  }

  function userDictEntryKey(language, source) {
    return `${userDictKeyPrefix(language)}${source}`;
  }

  // chrome.storage.localの呼び出しをPromiseにする。容量超過などで失敗したときは
  // chrome.runtime.lastErrorが設定されるので、rejectして呼び出し元へ伝える
  function storageCall(method, arg) {
    return new Promise((resolve, reject) => {
      chrome.storage.local[method](arg, (result) => {
        const error = chrome.runtime?.lastError;
        if (error) reject(new Error(error.message || String(error)));
        else resolve(result);
      });
    });
  }

  function isUserDictKey(key) {
    return key.startsWith(USER_DICT_PREFIX);
  }

  // chrome.storage.localの全項目から、その言語のユーザー辞書を取り出す
  function userEntriesFromItems(items, language) {
    const prefix = userDictKeyPrefix(language);
    const result = Object.create(null);
    for (const [key, entry] of Object.entries(items)) {
      if (key.startsWith(prefix) && isValidEntry(entry)) result[key.slice(prefix.length)] = entry;
    }
    return result;
  }

  async function loadUserDictionary(language) {
    return userEntriesFromItems((await storageCall('get', null)) || {}, language);
  }

  /**
   * 指定した項目だけを保存・削除する。ほかの項目には触れない。
   * @param {string} language 言語コード
   * @param {Record<string, object | undefined>} changes 原文 -> 保存する項目（undefinedなら削除）
   * @returns {Promise<void>} 保存に失敗したらreject
   */
  async function saveUserEntries(language, changes) {
    const toSet = {};
    const toRemove = [];
    for (const [source, entry] of Object.entries(changes)) {
      if (entry === undefined) toRemove.push(userDictEntryKey(language, source));
      else toSet[userDictEntryKey(language, source)] = entry;
    }
    if (Object.keys(toSet).length > 0) await storageCall('set', toSet);
    if (toRemove.length > 0) await storageCall('remove', toRemove);
  }

  // その言語のユーザー辞書をすべて削除する
  async function clearUserDictionary(language) {
    const prefix = userDictKeyPrefix(language);
    const items = (await storageCall('get', null)) || {};
    const keys = Object.keys(items).filter((key) => key.startsWith(prefix));
    if (keys.length > 0) await storageCall('remove', keys);
  }

  function isValidEntry(entry) {
    return Boolean(entry) && typeof entry === 'object' &&
      (entry.t === null || typeof entry.t === 'string');
  }

  // 訳文の入力値を、同梱辞書と同じ1行の形に整える（画面上でも改行は空白として表示される）
  function normalizeTranslation(value) {
    return String(value ?? '').trim().replace(/\s+/g, ' ');
  }

  // 訳文として保存できるか検証する。問題がなければnull、あればメッセージキーを返す。
  // タグ付きキー（"… <a>Learn more</a>."）は既存の要素を並べ替えずにテキストだけを
  // 書き換えるため、訳文のタグの種類・順序が原文と一致しないと画面に反映できない
  function validateTranslation(source, translation) {
    if (!translation) return 'userDictErrorEmpty';
    if (translation.length > MAX_TRANSLATION_LENGTH) return 'userDictErrorTooLong';
    // 変数が抜けると名前が消え、原文にない変数は "{user}" のまま表示される
    if (variablesOf(translation) !== variablesOf(source)) return 'userDictErrorVariables';
    const sourceTags = [...source.matchAll(INLINE_TAG_PATTERN)];
    if (sourceTags.length || /<\/?[a-z]+>/.test(translation)) {
      const translatedTags = [...translation.matchAll(INLINE_TAG_PATTERN)];
      if (translatedTags.length !== sourceTags.length ||
          sourceTags.some((match, i) => match[1] !== translatedTags[i][1])) return 'userDictErrorTags';
      // 対応の取れていないタグ（"<a>…" だけ等）が残っていないか
      if (/<\/?[a-z]+>/.test(translation.replace(INLINE_TAG_PATTERN, ''))) return 'userDictErrorTags';
      // コードや名前のリンクはページ側で保護される。リンク先は動かせないため、同じ位置で比較する
      for (const [i, [, tag, text]] of sourceTags.entries()) {
        if (translatedTags[i][2] === text) continue;
        if (PROTECTED_INLINE_TAGS.has(tag)) return 'userDictErrorCodeText';
        if (tag === 'a' && /^@?\{(?:user|owner|repo)[2-9]?\}$/.test(text)) return 'userDictErrorNameLink';
      }
      // scripts/inline-text.mjsと同様に、空白だけの区間には書き込み先があるので許可する。
      // 隣接するタグの間や文の両端など、原文の区間が完全に空のときだけ文字を足せない
      let sourceStart = 0;
      let translatedStart = 0;
      for (let i = 0; i <= sourceTags.length; i++) {
        const sourceEnd = sourceTags[i]?.index ?? source.length;
        const translatedEnd = translatedTags[i]?.index ?? translation.length;
        if (sourceStart === sourceEnd && translation.slice(translatedStart, translatedEnd).trim()) return 'userDictErrorTagPosition';
        if (i === sourceTags.length) break;
        sourceStart = sourceEnd + sourceTags[i][0].length;
        translatedStart = translatedEnd + translatedTags[i][0].length;
      }
    }
    return null;
  }

  // 1件の編集をユーザー辞書（entries）に反映した新しいオブジェクトを返す。
  // value が null なら「英語のまま表示する」、undefined なら上書きを削除する。
  // 訳文が同梱の訳と同じになった場合も、上書きは不要なので削除する
  function updateUserEntry(entries, source, bundledTranslation, value) {
    const next = { ...entries };
    if (value === undefined) {
      delete next[source];
      return { entries: next, error: null };
    }
    if (value === null) {
      next[source] = { t: null, base: bundledTranslation, at: new Date().toISOString() };
      return { entries: next, error: null };
    }
    const translation = normalizeTranslation(value);
    const error = validateTranslation(source, translation);
    if (error) return { entries, error };
    if (translation === bundledTranslation) delete next[source];
    else next[source] = { t: translation, base: bundledTranslation, at: new Date().toISOString() };
    return { entries: next, error: null };
  }

  // 同梱辞書にユーザー辞書を重ねた辞書を返す（同梱辞書は変更しない）。
  // 「英語のまま表示する」項目は辞書から消さず、原文をそのまま訳文にする（自己マッピング）。
  // 同梱辞書の "Wiki": "Wiki" と同じ扱いになり、ページ上でもAlt+クリックで編集し直せる。
  // 同梱辞書にないキー（辞書の更新で削除されたもの）と不正な訳文は無視する。
  // 訳文が別のキーでもあると次の巡回でさらに引かれるため、ユーザーの上書きで
  // 循環（A -> B -> A）ができる場合は、その上書きを捨てて無限ループを防ぐ。
  // ユーザー辞書が空なら、写さずに同梱辞書をそのまま返す（呼び出し側も、返した辞書を変更しない）
  function mergeDictionaries(bundled, userEntries) {
    if (Object.keys(userEntries || {}).length === 0) return { dictionary: bundled, rejected: [] };
    const merged = Object.assign(Object.create(null), bundled);
    const applied = [];
    for (const [source, entry] of Object.entries(userEntries)) {
      if (!(source in bundled) || !isValidEntry(entry)) continue;
      if (entry.t === null) {
        merged[source] = source;
        continue;
      }
      const translation = normalizeTranslation(entry.t);
      if (validateTranslation(source, translation)) continue;
      merged[source] = translation;
      applied.push(source);
    }
    // 同梱辞書には循環がない（scripts/validate.mjsで検証）ため、循環には必ずユーザーの
    // 上書きが含まれる。循環に含まれる上書きを同梱の訳に戻し、循環がなくなるまで繰り返す
    const overridden = new Set(applied);
    const rejected = [];
    let cycle;
    while ((cycle = findCycle(merged, overridden))) {
      for (const source of cycle) {
        if (!overridden.has(source)) continue;
        merged[source] = bundled[source];
        overridden.delete(source);
        rejected.push(source);
      }
    }
    return { dictionary: merged, rejected };
  }

  // sourceの項目をentryで保存する（entryがundefinedなら上書きを削除する）と、訳文が循環して
  // （A -> B -> A）無視される上書きが出る場合にエラーのメッセージキーを返す。循環すると保存しても
  // 反映されないうえ、先に使えていた訳まで同梱の訳に戻るため、保存前に止める。
  // 削除（リセット）でも、戻った同梱の訳がほかの上書きと循環しうるので確かめる
  // （"Wiki" -> "Wikis" を上書きした状態で "Wikis" をリセットすると、同梱の "Wikis" -> "Wiki" と循環する）
  function validateNoCycle(bundled, entries, source, entry) {
    const next = { ...entries };
    if (entry === undefined) delete next[source];
    else next[source] = entry;
    const before = new Set(mergeDictionaries(bundled, entries).rejected);
    const after = mergeDictionaries(bundled, next).rejected;
    // 保存する項目自体が無視される（もともと循環していて、直しても循環が解けない場合を含む）
    if (entry !== undefined && after.includes(source)) return 'userDictErrorCycle';
    // ほかの上書きが新たに無視されるようになる
    if (after.some((other) => other !== source && !before.has(other))) {
      return entry === undefined ? 'userDictErrorCycleOnReset' : 'userDictErrorCycle';
    }
    return null;
  }

  // startsの各キーから訳文を辿り、長さ2以上の循環があればその節点の配列を返す。
  // 1つのキーには1つの訳文しかないので、辿る道は一本道になる
  function findCycle(dict, starts) {
    for (const start of starts) {
      const path = [];
      const position = new Map();
      let node = start;
      while (node in dict) {
        if (position.has(node)) {
          const cycle = path.slice(position.get(node));
          if (cycle.length >= 2) return cycle;
          break;
        }
        position.set(node, path.length);
        path.push(node);
        node = dict[node];
      }
    }
    return null;
  }

  // ==== 改善Issueの送信 ====
  //
  // トークンやAPIは使わず、.github/ISSUE_TEMPLATE/translation_request.ymlの各項目の
  // idをクエリパラメーターにした「入力済みのIssue作成画面」のURLを作る。
  // 実際の送信は、GitHubにログインした利用者本人が内容を確認してから行う。
  // クエリパラメーターで入力できるのはテキスト欄だけで、ドロップダウン（Request type・
  // Language）は選択されない（実際のGitHubで確認）。そのため選ぶべき値をContextに書き、
  // ドロップダウンは送信する人に選んでもらう
  const ISSUE_NEW_URL = 'https://github.com/nobuo-miura/github-ui-translator/issues/new';
  const ISSUE_TEMPLATE = 'translation_request.yml';
  // テンプレートの「Language」ドロップダウンの選択肢（英語名）。Contextに書く
  const ISSUE_LANGUAGE_LABELS = {
    ja: 'Japanese',
    'zh-CN': 'Simplified Chinese',
    'zh-TW': 'Traditional Chinese',
    es: 'Spanish',
    de: 'German',
    'pt-BR': 'Portuguese (Brazil)',
    ko: 'Korean',
    fr: 'French',
    ru: 'Russian',
    uk: 'Ukrainian'
  };
  // まとめて送る件数の上限。URLが長すぎるとGitHubが受け付けないため
  const MAX_ISSUE_ENTRIES = 20;
  const MAX_ISSUE_URL_LENGTH = 8000;

  /**
   * @param {string} language 言語コード
   * @param {{ source: string, current: string, suggested: string | null }[]} entries
   *   suggested が null の項目は「英語のまま表示する」提案
   * @param {string} [version] 拡張機能のバージョン（Contextに記載する）
   * @returns {string | null} 件数・長さの上限を超える場合はnull
   */
  function buildIssueUrl(language, entries, version) {
    if (!Array.isArray(entries) || entries.length === 0 || entries.length > MAX_ISSUE_ENTRIES) return null;
    const single = entries.length === 1;
    const lines = (pick) => entries.map(pick).join('\n');
    const keepEnglish = entries.filter((entry) => entry.suggested === null).map((entry) => entry.source);
    const requestType = single ? 'A single string' : 'Multiple strings';
    const context = [
      `Submitted from the user dictionary of GitHub UI Translator${version ? ` v${version}` : ''}.`,
      `Language: ${ISSUE_LANGUAGE_LABELS[language] || language}`,
      `Request type: ${requestType}`,
      ...(keepEnglish.length > 0
        ? ['', 'Suggest leaving the following text in English (not translated):', ...keepEnglish.map((source) => `- ${source}`)]
        : [])
    ].join('\n');
    const params = new URLSearchParams({
      template: ISSUE_TEMPLATE,
      title: single
        ? `[Translation]: (${language}) ${entries[0].source}`
        : `[Translation]: (${language}) ${entries.length} strings`,
      'source-text': lines((entry) => entry.source),
      'current-translation': lines((entry) => entry.current),
      'suggested-translation': lines((entry) => (entry.suggested === null ? entry.source : entry.suggested)),
      context
    });
    const url = `${ISSUE_NEW_URL}?${params}`;
    return url.length > MAX_ISSUE_URL_LENGTH ? null : url;
  }

  // ==== 翻訳しないページ・リポジトリ ====
  //
  // ポップアップで選んだページ（パス）とリポジトリ（owner/repo）を、chrome.storage.localに
  // 1件ごとに別のキー "exclude:page:<パス>"・"exclude:repo:<owner/repo>" で、値 { at: 追加日時, id: 保存ごとの識別子 }
  // として保存する。github.com以外のホスト（GitHub Enterprise Cloudの *.ghe.com）では、同じ名前のパスや
  // リポジトリでもgithub.comとは別のものなので、キーにホストを入れて "exclude@<ホスト>:page:<パス>" とする。
  // github.comのキーにホストを入れないのは、すでに保存されている除外をそのまま使えるようにするため。idは、削除して同じ除外を再追加したときに、前の追加と見分けるために使う。
  // 1つの配列にまとめると、ポップアップとオプション画面がそれぞれ読み込んでから書き戻す間に、
  // もう一方の変更を打ち消してしまう。1件ごとのキーなら追加はset、削除はremoveの1回で済み、
  // 読み込みと書き戻しの間の競合が起きない（ユーザー辞書と同じ考え方）。
  // 判定ではクエリ（?tab=…）とハッシュは見ず、パスだけを見る
  const EXCLUSION_KEY_PATTERN = /^exclude(?:@([a-z0-9.-]+))?:(page|repo):(.+)$/;
  // キーにホストを入れないホスト
  const DEFAULT_EXCLUSION_HOST = 'github.com';

  function normalizeExclusionHost(host) {
    return String(host || DEFAULT_EXCLUSION_HOST).toLowerCase();
  }

  // 1区間目がこれらのパスは、ユーザー・Organizationではなく、GitHub自体のページ。
  // GitHubはこれらの名前をユーザー名として登録させないため、/settings/profile などを
  // リポジトリと取り違えない
  const NON_REPOSITORY_OWNERS = new Set([
    'about', 'account', 'achievements', 'advisories', 'apps', 'blog', 'codespaces', 'collections',
    'contact', 'copilot', 'customer-stories', 'dashboard', 'discussions', 'education', 'enterprise',
    'enterprises', 'events', 'explore', 'features', 'github-copilot', 'home', 'issues', 'login',
    'marketplace', 'models', 'new', 'notifications', 'orgs', 'organizations', 'password_reset',
    'pricing', 'pulls', 'readme', 'repos', 'resources', 'search', 'security', 'sessions', 'settings',
    'site', 'solutions', 'sponsors', 'stars', 'team', 'topics', 'trending', 'users', 'watching'
  ]);

  // 判定・保存に使う形にパスをそろえる。末尾のスラッシュを除き、オーナー名・リポジトリ名
  // （先頭の2区間）はGitHubが大文字小文字を区別しないので小文字にする。
  // 3区間目以降（ブランチ名・ファイルパスなど）は区別されるのでそのままにする
  function normalizePagePath(pathname) {
    const path = String(pathname || '/').replace(/\/+$/, '') || '/';
    return path
      .split('/')
      .map((segment, i) => (i === 1 || i === 2 ? segment.toLowerCase() : segment))
      .join('/');
  }

  // パスが属するリポジトリを "owner/repo"（小文字）で返す。リポジトリのページでなければnull
  function repositoryFromPath(pathname) {
    const [owner, repo] = normalizePagePath(pathname).split('/').filter(Boolean);
    if (!owner || !repo || NON_REPOSITORY_OWNERS.has(owner)) return null;
    return `${owner}/${repo}`;
  }

  function isPathExcluded(pathname, { excludedPages = [], excludedRepos = [] } = {}) {
    if (Array.isArray(excludedPages) && excludedPages.includes(normalizePagePath(pathname))) return true;
    const repository = repositoryFromPath(pathname);
    return Boolean(repository) && Array.isArray(excludedRepos) && excludedRepos.includes(repository);
  }

  // type: 'page'（パス）または 'repo'（owner/repo）。host: ページのホスト名（省略するとgithub.com）
  function exclusionKey(type, value, host = DEFAULT_EXCLUSION_HOST) {
    const normalizedHost = normalizeExclusionHost(host);
    const scope = normalizedHost === DEFAULT_EXCLUSION_HOST ? 'exclude' : `exclude@${normalizedHost}`;
    return `${scope}:${type}:${value}`;
  }

  // 除外のキーを { host, type, value } に分ける。除外のキーでなければnullを返す。
  // github.comにホストを入れた "exclude@github.com:…" は、exclusionKeyが作らない形なので除外のキーとして扱わない
  function parseExclusionKey(key) {
    const match = typeof key === 'string' ? key.match(EXCLUSION_KEY_PATTERN) : null;
    if (!match || match[1] === DEFAULT_EXCLUSION_HOST) return null;
    return { host: match[1] ?? DEFAULT_EXCLUSION_HOST, type: match[2], value: match[3] };
  }

  function isExclusionKey(key) {
    return parseExclusionKey(key) !== null;
  }

  // chrome.storage.localの全項目から、すべてのホストの除外を { host, type, value, at } の配列にする（追加した順）
  function exclusionEntriesFromItems(items) {
    const entries = [];
    for (const [key, entry] of Object.entries(items || {})) {
      const parsed = parseExclusionKey(key);
      if (parsed) entries.push({ ...parsed, at: String(entry?.at ?? '') });
    }
    return entries.sort((a, b) => a.at.localeCompare(b.at));
  }

  // chrome.storage.localの全項目から、指定したホストで除外したページとリポジトリの一覧を作る（追加した順）
  function exclusionsFromItems(items, host = DEFAULT_EXCLUSION_HOST) {
    const normalizedHost = normalizeExclusionHost(host);
    const entries = exclusionEntriesFromItems(items).filter((entry) => entry.host === normalizedHost);
    const valuesOf = (type) => entries.filter((entry) => entry.type === type).map((entry) => entry.value);
    return { excludedPages: valuesOf('page'), excludedRepos: valuesOf('repo') };
  }

  async function loadExclusions(host = DEFAULT_EXCLUSION_HOST) {
    return exclusionsFromItems(await storageCall('get', null), host);
  }

  // すべてのホストの除外を読み込む（オプション画面の一覧用）
  async function loadExclusionEntries() {
    return exclusionEntriesFromItems(await storageCall('get', null));
  }

  // storage.onChangedで届いた変更のうち、指定したホストのものを手元の一覧に反映した新しい一覧を返す
  function applyExclusionChanges(exclusions, changes, host = DEFAULT_EXCLUSION_HOST) {
    const normalizedHost = normalizeExclusionHost(host);
    const next = { excludedPages: [...exclusions.excludedPages], excludedRepos: [...exclusions.excludedRepos] };
    for (const [key, change] of Object.entries(changes || {})) {
      const parsed = parseExclusionKey(key);
      if (!parsed || parsed.host !== normalizedHost) continue;
      const listName = parsed.type === 'page' ? 'excludedPages' : 'excludedRepos';
      next[listName] = next[listName].filter((value) => value !== parsed.value);
      if (change?.newValue !== undefined) next[listName].push(parsed.value);
    }
    return next;
  }

  // 除外のキーと保存値をまとめて読み込む。読み込み中のstorage.onChangedはrecordChangesで受け取り、
  // キーごとの最後の変更を読み込んだ値に重ねる。一覧と保存したidを同じ時点の値から判定できる
  function createExclusionLoader() {
    const pendingReads = new Set();
    // itemsは除外だけ、storedは読み込んだ時点の全項目（ユーザー辞書など、ほかの設定を続けて使うとき用）
    async function load() {
      const changes = new Map();
      pendingReads.add(changes);
      try {
        const stored = (await storageCall('get', null)) || {};
        const items = Object.fromEntries(Object.entries(stored).filter(([key]) => isExclusionKey(key)));
        for (const [key, value] of changes) {
          if (value === undefined) delete items[key];
          else items[key] = value;
        }
        return { items, stored };
      } finally {
        pendingReads.delete(changes);
      }
    }
    return {
      load,
      recordChanges(changes) {
        for (const [key, change] of Object.entries(changes)) {
          if (!isExclusionKey(key)) continue;
          for (const read of pendingReads) read.set(key, change.newValue);
        }
      },
      async loadItems() {
        return (await load()).items;
      }
    };
  }

  function createExclusionId() {
    if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  // 1件の除外を追加（excluded=true）または削除する。保存に失敗したらrejectする。
  // 追加したときは、保存した除外の識別子（id）を返す
  async function saveExclusion(type, value, excluded, host = DEFAULT_EXCLUSION_HOST) {
    const key = exclusionKey(type, value, host);
    if (!excluded) {
      await storageCall('remove', key);
      return null;
    }
    const id = createExclusionId();
    await storageCall('set', { [key]: { at: new Date().toISOString(), id } });
    return id;
  }

  // ==== GitHub Enterprise Cloud（*.ghe.com）の権限 ====
  //
  // 企業のホストは1ラベルだけ。認証用のauth.ghe.comや、企業の配下にあるPages・APIなどには登録しない。
  // Firefoxのアドオンマネージャーなどでの一括許可は、個別の権限とは分けて扱う
  const GHE_RECHECK_KEY = 'gheAccessRecheck';
  const GHE_ALL_ORIGIN = 'https://*.ghe.com/*';
  const GHE_HOST_PATTERN = /^(?!auth\.)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ghe\.com$/;

  function isGheHost(host) {
    return typeof host === 'string' && GHE_HOST_PATTERN.test(host);
  }

  // HTTPSのページURLを貼り付けた場合も、権限の要求にはホスト名だけを使う
  function gheOriginFromInput(value) {
    const input = value.trim();
    let host;
    if (/^https:\/\//i.test(input)) {
      // URLの正規化で消える空のユーザー名や既定ポート（:443）も、入力時点で除外する
      const authority = input.slice('https://'.length).split(/[/?#]/, 1)[0];
      if (!/^[a-z0-9.-]+$/i.test(authority)) return null;
      try {
        host = new URL(input).hostname;
      } catch {
        return null;
      }
    } else {
      host = (input.includes('.') ? input.replace(/\/$/, '') : `${input}.ghe.com`).toLowerCase();
    }
    return isGheHost(host) ? `https://${host}/*` : null;
  }

  function isGheOrigin(origin) {
    const match = typeof origin === 'string' && origin.match(/^https:\/\/([^/]+)\/\*$/);
    return Boolean(match && isGheHost(match[1]));
  }

  function gheOriginsOf(origins) {
    return [...new Set((origins || []).filter(isGheOrigin))].sort();
  }

  globalThis.GitHubUITranslator = {
    BUNDLED_LANGUAGES,
    DEFAULT_EXCLUSION_HOST,
    GHE_ALL_ORIGIN,
    GHE_RECHECK_KEY,
    ISSUE_LANGUAGE_LABELS,
    MAX_ISSUE_ENTRIES,
    buildIssueUrl,
    clearUserDictionary,
    getDefaultLanguage,
    applyExclusionChanges,
    createExclusionLoader,
    exclusionEntriesFromItems,
    exclusionKey,
    exclusionsFromItems,
    findTranslation,
    splitEdgeSpaces,
    getMessage,
    gheOriginFromInput,
    gheOriginsOf,
    isExclusionKey,
    isGheHost,
    isGheOrigin,
    isPathExcluded,
    isUserDictKey,
    loadBundledDictionary,
    loadExclusionEntries,
    loadExclusions,
    loadLanguages,
    loadUserDictionary,
    localizeDocument,
    mergeDictionaries,
    normalizePagePath,
    normalizeTranslation,
    parseExclusionKey,
    repositoryFromPath,
    resolveDefaultLanguage,
    saveExclusion,
    saveUserEntries,
    stripJsonComments,
    updateUserEntry,
    userDictKeyPrefix,
    userEntriesFromItems,
    validateNoCycle,
    validateTranslation
  };
})();
