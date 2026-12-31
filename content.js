// GitHub UI Translator - content script
//
// 実装方針:
// - 走査対象は許可リスト方式（nav, header, button, role=tab, role=menuitem, aria-label）のみ
// - 走査対象（許可リスト）はCSSクラス名やdata-testidには依存しない
//   （ユーザー作成コンテンツの除外のみ、CSSクラス名への限定的な例外あり）
// - 辞書に完全一致した文字列のみ置換し、動的文字列（日付混じりなど）は対象外。
//   ユーザー名・リポジトリ名・メールアドレス・電話番号・キーの名前・件数を含む文だけは、{user}などの変数入りのキーで文全体を照合する
// - リンク等のインライン要素で分割された文は、タグ付きキー（例: "… <a>Learn more</a>."）
//   として文全体で完全一致させる
// - 一致しない場合は原文表示のまま（翻訳失敗時のフォールバック）

(() => {
  const { DEFAULT_EXCLUSION_HOST, GHE_RECHECK_KEY, isGheHost } = globalThis.GitHubUITranslator;

  // GitHubはURLの末尾に「/」が付いていても同じ画面を表示する。画面ごとの対象・除外の判定が、付いているときだけ
  // 外れないように、末尾の「/」を除いたパスで判定する。リンク先のパスも同じようにそろえる
  function trimTrailingSlash(path) {
    return path.replace(/\/+$/, '') || '/';
  }
  // 1回の走査（translateAndFlush）や、DOMの変更をまとめて受け取る1回の処理（handleMutations）の間だけ使い回す値。
  // どちらも同期的に終わるので、その間にGitHubの処理が動くのは、カスタム要素の属性などを書き換えたときだけ
  // （writePageAttributeで確かめる）。処理していないときはnull
  // { pathname: 作ったときのlocation.pathname, path: currentPath()の値, excluded: Map(要素 -> 除外した領域の中か),
  //   untranslated: Map(テキストノード -> 訳がなかった値), checkedParents: Set(残っているクローズの理由をもう探した親。queueListRowを参照) }
  let translationPass = null;
  // 使い回している間にDOMが変わったかを、属性を書き換えるたびにtakeRecords()で確かめる。通知は受け取らない
  const passObserver = new MutationObserver(() => {});
  function resetTranslationPass() {
    // currentPathが、使い回している値ではなく、いまのパスを返すようにする
    translationPass = null;
    translationPass = {
      pathname: location.pathname, path: currentPath(), excluded: new Map(), untranslated: new Map(), checkedParents: new Set()
    };
  }
  function withTranslationPass(run) {
    resetTranslationPass();
    passObserver.observe(document, { subtree: true, childList: true, attributes: true });
    try {
      run();
    } finally {
      // 次の処理までに、クラスや親要素、パスが変わることがある
      translationPass = null;
      passObserver.disconnect();
    }
  }
  function currentPath() {
    if (translationPass) return translationPass.path;
    const path = trimTrailingSlash(location.pathname);
    // 個人設定のトップは、転送されずに公開プロフィールの設定（/settings/profile）と同じ画面を表示する
    return path === '/settings' ? '/settings/profile' : path;
  }
  // ページの要素の属性を書き換える。ボタンの文字（name: 'value'）は、valueプロパティに書き込む。
  // カスタム要素では、GitHubの処理（attributeChangedCallbackなど）がその場で動き、クラスや親要素などを変える
  // ことがある。それまでに調べた除外の判定が古くなるので、自分の書き込みのほかに変更があれば、使い回している
  // 値を作り直す。カスタム要素かどうかは、要素名やis属性では見分けきれない（createElementで拡張した要素には
  // is属性が付かない）ため、実際に変わったかで判定する
  function writePageAttribute(el, name, value) {
    if (name === 'value') el.value = value;
    else el.setAttribute(name, value);
    if (!translationPass) return;
    const records = passObserver.takeRecords();
    const isOnlyOwnWrite = records.length === 0 ||
      (records.length === 1 && records[0].target === el && records[0].attributeName === name);
    if (!isOnlyOwnWrite || location.pathname !== translationPass.pathname) resetTranslationPass();
  }
  // CSS Modulesのクラス名に一致するセレクター。GitHubのクラス名は「SidebarSection-module__sectionHeading__<hash>」
  // 「SidebarSection-module_<hash>_sectionHeading」「sectionHeading__<hash>」と変わってきていて、同じ画面でも
  // ログイン中かどうかで形式が違うことがあるため、どの形式にも一致させる。最後の形式には部品の名前が
  // 入らないので、Box・Buttonのような一般的な名前には使わない
  const moduleClass = (module, name) => `:is([class*="${module}-module"][class*="${name}"], [class*="${name}__"])`;
  // 部品の名前を指定しない形。同じ画面でも、直接開くと「milestoneData__<hash>」、リポジトリのトップから画面を移ると
  // 「RepositoryMilestone-module_<hash>_milestoneData」になる（2026年12月に実際のGitHubで確認）ので、「<名前>__」だけを
  // 指定せずにこれを使う。大文字で始まる名前は、「MainContent」に対する「Content」のような末尾だけの指定にも使う
  const localClass = (name) => {
    const end = /^[A-Z]/.test(name) ? name : `_${name}`;
    return `:is([class*="${name}__"], [class*="-module_"]:is([class$="${end}"], [class*="${end} "]))`;
  };

  const isEnterprise = location.hostname !== DEFAULT_EXCLUSION_HOST;
  // 古い一括登録が残っていても、Enterprise本体以外のページには触れない
  if (isEnterprise && (!isGheHost(location.hostname) || location.protocol !== 'https:' || location.port)) return;

  // 同じページで二重に動かさない。GitHub Enterprise Cloud（*.ghe.com）用のcontent scriptは、権限を許可したときに
  // background.jsが動的に登録する。登録し直しが重なるなどして同じページに2回読み込まれても、2つ目は何もしない
  if (globalThis.__gitHubUITranslatorContentLoaded) return;
  globalThis.__gitHubUITranslatorContentLoaded = true;

  // ==== 停止 ====
  //
  // *.ghe.com へのアクセスの権限が取り消されると、background.jsが登録を外し、開いているタブに知らせる。
  // 登録を外しても読み込み済みのcontent scriptは動き続けるので、このページで監視をやめ、以降は何も翻訳しない。
  // 書きかけの内容を失わないよう、リロードはせず、翻訳済みの表示はそのまま残す。
  // 訳の編集ダイアログは閉じ、開く途中・保存の途中のものも取りやめる
  let stopped = false;
  const stopController = new AbortController();
  // addEventListenerに渡す。停止するとまとめて外れる
  const stopSignal = stopController.signal;
  // ページ全体を監視し続けるObserverとタイマー。hydration待ちのパーシャルごとのObserverはここに入れない
  // （ページの移動で消えた要素まで持ち続けてしまうため）。それらは停止後に呼ばれたときに自分で外れる
  const stoppableObservers = new Set();
  const stoppableIntervals = new Set();

  function trackObserver(observer) {
    stoppableObservers.add(observer);
    return observer;
  }

  // 初回・ページ移動時・タブの再表示時は、権限を確認するまで翻訳やリロードを保留する
  let accessCheckPending = isEnterprise;
  let accessCheckSeq = 0;
  let inBFCache = false;
  const isPaused = () => stopped || accessCheckPending;

  function stopContentScript() {
    if (stopped) return;
    stopped = true;
    reloadDecisionSeq++;
    accessCheckSeq++;
    stopController.abort();
    stoppableObservers.forEach((observer) => observer.disconnect());
    stoppableObservers.clear();
    stoppableIntervals.forEach((id) => clearInterval(id));
    stoppableIntervals.clear();
    // 開く途中の編集ダイアログを取りやめ、開いているものは閉じる
    editorSeq++;
    closeEditor();
    revealPage();
  }

  const GLOBAL_HEADER_SELECTOR = 'header[role="banner"]';
  let translateGlobalHeader = false;

  const BASE_SELECTOR = [
    // アーカイブ済みのリポジトリの、どの画面にも出る案内。新しい画面と以前の形の画面で作りが違う
    `main > ${moduleClass('ArchivedRepoBanner', 'Banner')} > div > strong`,
    'main > .flash.flash-full',
    'nav',
    'header',
    'button',
    'input[type="submit"]',
    'input[type="button"]',
    'input[type="reset"]',
    '[role="tab"]',
    '[role="menuitem"]',
    '[role="menuitemradio"]',
    '[role="menuitemcheckbox"]',
    '[role="menu"]',
    '[role="dialog"]',
    '[role="listbox"]',
    '[role="button"]',
    '[aria-label]'
  ];

  // Settings、Organization管理、リポジトリ作成、Issue/PR画面では
  // 見出しやラベルにも固定UI文言が多いため、翻訳対象を広げる。
  // "a"は、GitHubが<button>ではなくPrimerのButtonクラスを当てた<a>タグで
  // ボタンを実装しているケース（例: 「New pull request」）に対応するために追加。
  // roleもaria-labelも付いていないためaria-labelでは拾えないが、<a>自体は
  // CSSクラスに依存しない正規のセマンティックHTMLタグなので方針上問題ない。
  // README/Issue本文などのコンテンツ領域は .markdown-body で除外する。
  const EXTRA_SELECTOR = [
    'label',
    'legend',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'dt',
    'strong',
    'a',
    'input[placeholder]',
    'textarea[placeholder]'
  ];
  // イシュー・PRの一覧の行。aria-labelはタイトルで始まるので訳さない（translateElementを参照）
  const LIST_VIEW_ITEM_SELECTOR = 'li[id*="-list-view-node-"]';
  // 右上のユーザーメニューの見出し。aria-labelはアカウント名なので訳さない（translateElementを参照）
  const USER_MENU_HEADING_SELECTOR = '[aria-labelledby="global-nav-user-menu-header"] [role="heading"]';
  // ディスカッションでコメントした人の立場を示すラベル。title属性に
  // 「This user is a maintainer on this repository.」のような説明が入る
  const ROLE_LABEL_SELECTOR = 'span.Label[title]';
  // 通知の受信トレイの行に出る、通知が届いた理由。小文字の短い語で、ほかの画面では
  // 「octocat commented on …」のような文の一部にも出るため、この場所だけで訳す（lookupEntryを参照）
  const NOTIFICATION_REASON_SELECTOR = '.notifications-list-item .flex-md-row-reverse > span.f6';
  const NOTIFICATION_REASONS = new Set(['subscribed', 'commented', 'assigned', 'author']);
  // 通知の受信トレイのサイドバーに出る、GitHubの既定の項目（絞り込み条件→表示名）。同じ場所にユーザーが
  // 名前を付けたフィルターも並び、既定と同じ条件でも作れるため、条件と表示名の両方で見分ける
  const NOTIFICATION_FILTER_SELECTOR = 'nav a.ActionListContent[href]';
  const DEFAULT_NOTIFICATION_FILTERS = new Map([
    ['', 'Inbox'],
    ['is:saved', 'Saved'],
    ['is:done', 'Done'],
    ['reason:assign', 'Assigned'],
    ['reason:participating', 'Participating'],
    ['reason:mention', 'Mentioned'],
    ['reason:team-mention', 'Team mentioned'],
    ['reason:review-requested', 'Review requested']
  ]);
  // 新規イシューの選択画面で、GitHubが出す空のイシューへのリンク。外部リンク（contact_links）のURLと
  // テンプレートのファイル名はリポジトリ側で自由に決められるため、部分一致では見分けられない。
  // GitHubのリンクは「/」から始まる相対URLで、外部リンクは必ず絶対URLになる
  const BLANK_ISSUE_LINK_SELECTOR =
    'a[href^="/"]:not([href^="//"]):is([href$="/issues/new?template=BLANK_ISSUE"], [href$="/issues/new/?template=BLANK_ISSUE"])';
  // ユーザーが作成した本文・タイトル・識別子を翻訳しないための安全策。
  // 親要素（navやdialog）を走査するときも、各テキストノードに対してこの判定を行う。
  // "p"は原則除外だが、個別に安全性を確認したページ（EXACT_PATH_EXTRA_SELECTOR）
  // でのみ、そのページ限定で許可リスト側に回す。
  // GitHub Appの権限の画面で、件数の後ろに付く語（"4 selected"・"1 mandatory"）
  const PERMISSION_COUNT_WORDS = new Set(['selected', 'mandatory']);
  const PERMISSION_COUNT_SELECTOR = '.js-permission-list-selected-label, .js-permission-list-mandatory-label';
  // 登録済みのGitHub Appの設定画面。アプリ名の変数（{app}）を含むキーは、ここでだけ使う
  const APP_SETTINGS_PATH = /^(\/organizations\/[^/]+)?\/settings\/apps\/(?!new(\/|$))[^/]+(\/|$)/;

  // 削除済みリポジトリの一覧（個人・Organization）
  const DELETED_REPOSITORIES_PATH = /^(\/organizations\/[^/]+)?\/settings\/deleted_repositories$/;
  const DELETED_REPOSITORY_STATUS_SELECTOR = '.js-restore-status';

  // Settings > Copilot（リポジトリ・Organization）の、文の途中にある<span>。ランナーの種類の説明の2文目と、
  // 「Allow Claude <span>coding agent</span>」の後半
  const COPILOT_RUNNER_TYPE_PATH = /^\/[^/]+\/[^/]+\/settings\/copilot\/runner_type$/;
  const COPILOT_AGENT_PATH = /^\/[^/]+\/[^/]+\/settings\/copilot\/coding_agent$/;
  const COPILOT_AGENT_TITLE_SELECTOR = 'h3[id^="toggle-"] > span';
  // 「<span>Enabled</span> <span>by your organization</span>」。Organizationが決めている設定の、トグルの代わりの表示
  const COPILOT_AGENT_STATUS_SELECTOR = '.blockControl > span.d-flex > span';
  // Reactがリンクの中を「Learn more about 」と「Copilot in the cloud」の別々のテキストノードに分ける
  const COPILOT_AGENT_LEARN_SELECTOR = 'p.mb-0 > a';

  // Organizationのランナーグループの一覧と、一覧の見出し（「Group」「Runners」）
  const RUNNER_GROUPS_PATH = /^\/organizations\/[^/]+\/settings\/actions\/runner-groups$/;
  // ランナーグループの作成と詳細。「0 selected workflows」は、件数・「selected」・単数形と複数形の<span>に分かれる
  const RUNNER_GROUP_PATH = /^\/organizations\/[^/]+\/settings\/actions\/runner-groups\/(new|\d+)$/;
  const RUNNER_GROUP_COUNT_SELECTOR = ':is(selected-item-count, .Box-footer) div:has(> span + span)';
  const RUNNER_GROUPS_HEADER_SELECTOR = '.Box-header > :is(.flex-1, .col-2)';

  // インストール済みのGitHub Appの設定画面（個人・Organization）
  // リポジトリのデプロイキーを、Organizationが無効にしているときの表示
  const DEPLOY_KEYS_PATH = /^\/[^/]+\/[^/]+\/settings\/keys$/;
  const DEPLOY_KEYS_DISABLED_SELECTOR = '.Subhead-actions > .color-fg-muted';
  // リポジトリSettings > Generalの、公開範囲の変更の確認で、消えるスターとウォッチの数（「0<span>stars</span>」）
  const REPOSITORY_SETTINGS_PATH = /^\/[^/]+\/[^/]+\/settings$/;
  const VISIBILITY_COUNT_SELECTOR = '[id^="repo-visibility-warning-"] .text-center > span.btn';
  // リポジトリのGitHub Appの一覧の、アプリ名と「Developed by <開発者>」。隣の要素が後から描画されても変わらないように、
  // 行の中の位置だけで指定する
  const REPOSITORY_APP_NAME_SELECTOR = '.Box-row > .flex-auto > strong';
  const REPOSITORY_APP_DEVELOPER_SELECTOR = '.Box-row > .flex-auto > .text-small.color-fg-subtle';
  const INSTALLATION_PATH = /^(\/organizations\/[^/]+)?\/settings\/installations\/\d+$/;
  // アプリとトークンの権限の行（"<strong>Read</strong> and <strong>write</strong> access to actions, checks, and code"）
  const PERMISSION_ROW_PATH = /^(\/organizations\/[^/]+)?\/settings\/(installations|personal-access-tokens)\/\d+$/;
  const PERMISSION_ROW_SELECTOR = 'li.Box-row';

  // Organizationの個人アクセストークンの設定・一覧・詳細・リクエスト。トークン名の変数（{token}）を含むキーは、ここでだけ使う
  const ORG_TOKENS_PATH = /^\/organizations\/[^/]+\/settings\/personal-access-token(s|-requests)(\/|$)/;

  // Organizationのチームの画面。チーム名の変数（{team}）を含むキーは、ここでだけ使う
  const TEAM_PATH = /^\/orgs\/[^/]+\/teams\/[^/]+(\/|$)/;
  // そのうちメンバーの一覧。チームのURLを直接開くと、末尾に「/members」が付かない
  const TEAM_MEMBERS_PATH = /^\/orgs\/[^/]+\/teams\/[^/]+(\/members)?$/;
  // 子チーム・リポジトリ・プロジェクト・Copilotのカスタマイズのタブ
  const ORG_PEOPLE_PATH = /^\/orgs\/[^/]+\/people$/;
  const TEAM_TABS_PATH = /^\/orgs\/[^/]+\/teams\/[^/]+\/(teams|repositories|projects|copilot)$/;

  // ブランチ名の変数（{branch}）を含むキーを使う、インサイトのパルスとコントリビューターの画面
  const BRANCH_SUMMARY_PATH = /^\/[^/]+\/[^/]+\/(pulse|graphs\/contributors)$/;
  // パルスの要約の文の一部と、一覧の各行の「#1 merged yesterday」。短い語なので、この場所に限って訳す（lookupEntry）
  const PULSE_WORDS = new Set(['have pushed', 'has pushed', 'merged', 'opened', 'closed', 'commented on', 'new comments']);
  const PULSE_WORD_SELECTOR = `p${localClass('text')} > span, li p.color-fg-muted.text-small`;

  // IssueとPRの一覧の各行の「<ユーザー名> opened last week」。「opened」はここでも訳す
  const LIST_ROW_TIMESTAMP_SELECTOR = '[data-testid="timestamp-container"]';
  // 同じ一覧の、作成者のリンクやボタンと同じ段にある語。イシューの一覧には上の属性がない。クローズ・マージ済みの行は
  // 「by <ユーザー名> was closed last week」になる。短い語なので、この場所に限って訳す（findEntry）
  const ISSUE_LIST_PATH = /^(\/[^/]+\/[^/]+)?\/(issues|pulls)(\/[a-z-]+)?\/?$/;
  const LIST_ROW_SELECTOR = 'span:has(> [data-testid="author-filter-link"])';
  const LIST_ROW_WORD_SELECTOR = `${LIST_ROW_SELECTOR} > span`;
  // イシューの一覧の、同じ段の後ろに付くクローズの理由（「· Duplicate」）
  const LIST_ROW_REASON_SELECTOR = `${LIST_ROW_SELECTOR} ~ [data-testid="state-reason"]`;
  const LIST_ROW_WORDS = new Set(['by', 'was merged', 'was closed']);

  // ディスカッションの一覧（リポジトリ・Organization・カテゴリ別）の各行の「<ユーザー名> asked last week in <カテゴリ>」
  const DISCUSSION_LIST_PATH = /^\/[^/]+\/[^/]+\/discussions(\/categories\/[^/]+)?\/?$/;
  const DISCUSSION_ROW_SELECTOR = 'div.text-small.color-fg-muted:has(> relative-time)';
  const DISCUSSION_ROW_WORDS = new Set(['started', 'asked', 'announced']);
  // プルリクエストの受信トレイの各行の「octocat/hello#1 • octocat • Updated last week」。リポジトリ名とユーザー名が
  // 同じ要素の別々のテキストノードにあるので、「•」で始まる固定の文言（「• Updated」）だけを訳す（lookupEntry）
  const PULL_INBOX_ROW_META_SELECTOR = `${localClass('description')} > ${localClass('default')}`;

  // 新しいPR画面の上部にある、チェック・コメント・承認の状態のカードと、開いたときの一覧
  const PULL_REQUEST_PATH = /^\/[^/]+\/[^/]+\/pull\/\d+(\/|$)/;
  // PRのアーティファクト。概要の一覧は、名前・状態のラベル・「Added by <ユーザー名>, updated <日付>」が、
  // 1つのリンク（/pull/<番号>/artifacts/<番号>）に入る。名前は保護したまま、固定の語だけを訳す
  const PULL_ARTIFACTS_PATH = /^\/[^/]+\/[^/]+\/pull\/\d+\/artifacts(\/|$)/;
  const ARTIFACT_ATTRIBUTION_SELECTOR = localClass('Attribution');
  const ARTIFACT_LINK_TEXT_SELECTOR = `a[href*="/artifacts/"] :is(${ARTIFACT_ATTRIBUTION_SELECTOR}, [class*="prc-Label-Label"])`;
  const ARTIFACT_LIST_LINK_SELECTOR = `a${localClass('footerLink')}[href*="/artifacts"]`;
  const ARTIFACT_DELETE_SELECTOR = '[role="alertdialog"] [class*="Dialog-Subtitle"]';
  // 以前の形のPR画面（会話タブ）の、履歴の各行とコメントの見出し（「<ユーザー名> added 2 commits <日時>」）。ユーザー名と
  // 同じ段の直下の文字だけを、PULL_EVENT_WORDSの語と「added 2 commits」に限って訳す（lookupPullEvent）
  const PULL_EVENT_SELECTOR = ':is(.TimelineItem-body, .TimelineItem-body div, .timeline-comment-header h3 > div):has(> .author, > strong > .author)';
  // 見出しの「<ユーザー名> wants to merge 1 commit into <ブランチ名> from <ブランチ名>」
  const PULL_SUMMARY_SELECTOR = localClass('summaryContainer');
  const PULL_SUMMARY_FROM_SELECTOR = `${PULL_SUMMARY_SELECTOR} ${localClass('branches')} > span:not([class])`;
  // 画面の語と、訳に使うキー。「closed this」のようにイシューの履歴と同じ語は、イシュー用の訳にならないよう別のキーを使う
  const PULL_EVENT_WORDS = {
    ...Object.fromEntries(['left a comment', 'reviewed', 'requested changes', 'suggested changes', 'marked this pull request as draft',
      'marked this pull request as ready for review', 'self-requested a review', 'requested a review from', 'mentioned this pull request',
      'merged commit', 'into', 'deleted the', 'branch', 'added the', 'removed the', 'added', 'removed', 'label', 'labels', 'milestone',
      'changed the title'].map((word) => [word, word])),
    commented: 'left a comment', 'approved these changes': 'approved', 'requested review from': 'requested a review from',
    'added this to the': 'added this pull request to the', 'removed this from the': 'removed this pull request from the',
    'self-assigned this': 'self-assigned this pull request', 'closed this': 'closed this pull request',
    'closed this in': 'closed this pull request in', 'reopened this': 'reopened this pull request', assigned: 'Assigned:'
  };
  // レビューの行の「View reviewed changes」。リンク先は変更の画面だが、表示は固定
  const PULL_REVIEW_BUTTON_SELECTOR = '.TimelineItem-body a.Button .Button-label';
  const PULL_SUMMARY_KEYS = ['wants to merge {count} commits into', 'wants to merge 1 commit into', 'merged {count} commits into', 'merged 1 commit into'];
  const PULL_STATUS_SELECTOR = '[class*="CondensedForYouContainer"], [class*="MiniStatusGrid"]';
  // その中だけで訳す短い語。ほかの画面では、ブランチ等の名前や、訳していない文の一部と区別できない
  const PULL_STATUS_WORDS = new Set([
    'approved', 'requested changes', 'left a comment', 'other unresolved', 'merge conflicts', 'Resolve the', 'Started', 'Queued', 'Expected'
  ]);
  // チェックの一覧の1行。aria-labelはチェック名で始まる（「<チェック名> failing after 1m」）ので訳さない
  const PULL_CHECK_ROW_SELECTOR = '[class*="checksContainer"] li';
  // チェックの説明の「— …」のうち、GitHubが出す固定の文。ほかはアプリが自由に書くので、辞書の語と同じでも訳さない
  const PULL_CHECK_DESCRIPTIONS = new Set([
    '— This check has started...', '— Waiting for status to be reported', '— Waiting to run this check...',
    '— No new alerts in code changed by this pull request'
  ]);
  const PULL_CHECK_DESCRIPTION_SELECTOR = `${PULL_CHECK_ROW_SELECTOR} ${localClass('titleDescription')}`;
  // リリースの作成・編集画面。タグ名はスラッシュを含むことがある
  const RELEASE_FORM_PATH = /^\/[^/]+\/[^/]+\/releases\/(new|edit\/.+)$/;
  const RELEASE_ASSET_TOOLTIP_SELECTOR = '.js-release-file tool-tip';
  const RELEASE_ASSET_DELETED_SELECTOR = '.js-release-file .delete-pending .color-fg-muted';
  // 固定の語の後ろに、リリースやファイルの名前が続く文言。語だけを「<語>: <名前>」の形のキーで訳し、名前は原文のまま残す
  const RELEASE_LABELS = [
    { selector: '.Subhead-heading', pattern: /^Edit\s/, dictKey: 'Edit release:' },
    { selector: RELEASE_ASSET_TOOLTIP_SELECTOR, pattern: /^Remove\s+attached\s+binary\s/, dictKey: 'Remove attached binary:' }
  ];
  // コミットの横の状態（○・✓・×）のボタンと、押すと開くチェックの一覧。コミットの一覧など、いろいろな画面に出る。
  // 行の中は「<チェック名> <状態> - <説明>」で、チェック名は除外リスト側で保護する。クラス名は画面によって
  // 「CheckStatusDialog-module_…_Dialog」と「Dialog__…」の2通りあるので、共通の部分だけで見分ける
  const CHECK_BADGE_SELECTOR = '[data-testid^="checks-status-badge"]';
  const CHECK_BADGE_TOOLTIP_SELECTOR = `${CHECK_BADGE_SELECTOR} + [class*="TooltipV2-Tooltip"]`;
  const CHECK_DIALOG_SUMMARY_SELECTOR = '[role="dialog"] h2[class*="Dialog-Subtitle"]';
  const CHECK_DIALOG_ERROR_SELECTOR = '[role="dialog"] [class*="ErrorBox"] > p[class*="ErrorMessage"]';
  const CHECK_RUN_SELECTOR = '[data-testid="check-run-item"]';
  const CHECK_RUN_TEXT_SELECTOR = `${CHECK_RUN_SELECTOR} > span`;
  const CHECK_RUN_NAME_SELECTOR = `${CHECK_RUN_TEXT_SELECTOR} > span:first-child`;
  // 説明のうち、GitHubが出す固定の文。ほかはアプリが自由に書くので、辞書の語と同じでも訳さない
  const CHECK_RUN_DESCRIPTIONS = new Set([
    'This check has started...', 'Waiting to run this check...', 'Waiting for status to be reported',
    'No new alerts in code changed by this pull request'
  ]);
  // PRのタイトルの下の「<ユーザー名> opened … and merged …」と、説明欄の「Created by <ユーザー名>」
  const PULL_HEADER_SELECTOR = `${localClass('actorGroup')} ${localClass('attribution')}`;
  const PULL_DESCRIPTION_AUTHOR_SELECTOR = `${localClass('identity')} > ${localClass('attribution')}`;
  // ブランチの比較・PR作成画面の、件数の後ろに付く語（「1 commit」）と、コミットの行の「<ユーザー名> committed …」
  // リポジトリSettings > Collaborators and teams。基本ロールの値と、メンバーの名前の下の行（「octocat • Collaborator」。
  // Organizationではユーザー名だけ）
  const ACCESS_PATH = /^\/[^/]+\/[^/]+\/settings\/access$/;
  const ACCESS_BASE_ROLE_SELECTOR = '.border.color-border-muted > .d-flex > .Label';
  const ACCESS_REMOVED_NAME_SELECTOR = '.remove-button-container details-dialog p > span.text-bold';
  const ACCESS_MEMBER_SELECTOR = '#repository-access-table .col-6 > span.f6.color-fg-muted';
  const COMPARE_PATH = /^\/[^/]+\/[^/]+\/compare(\/|$)/;
  const COMPARE_COUNT_SELECTOR = 'ul.list-style-none > li.flex-1 > .color-fg-muted';
  const COMPARE_COUNT_WORDS = new Set(['commit', 'commits', 'file changed', 'files changed', 'contributor', 'contributors']);
  const COMPARE_COMMIT_SELECTOR = '.TimelineItem-body .f6.color-fg-muted';

  // コードスキャンのアラートの一覧と詳細
  const CODE_SCANNING_PATH = /^\/[^/]+\/[^/]+\/security\/code-scanning(\/\d+)?$/;
  // 一覧の各行の「#1 closed as fixed last week • Detected by CodeQL in src/index.js :10」。短い単語で、ほかの画面では
  // 訳していない文の一部だけに一致しうるため、この場所に限って訳す（lookupEntry）
  const CODE_SCANNING_ROW_SELECTOR = '.js-alert-list div.text-small.color-fg-muted';
  const CODE_SCANNING_ROW_WORDS = new Set(['in', 'closed as', 'fixed', 'false positive', 'used in tests', "won't fix", 'mitigated']);
  // 一覧でアラートを選んだときの「2 selected」
  const CODE_SCANNING_SELECTED_SELECTOR = '.js-scanning-alert-bulk-actions [role="status"]';
  // テストのコードで見つかったアラートに付く「Test」と、既定のブランチに付く「default」のラベル。
  // ほかの画面では、ユーザーが付けた名前と区別できない
  const CODE_SCANNING_LABEL_WORDS = new Set(['Test', 'default']);
  // GitHub Sponsorsのダッシュボードだけで訳す短い語。ほかの画面では、ブランチやラベル等の名前と区別できない
  const SPONSORS_DASHBOARD_PATH = /^\/sponsors\/[^/]+\/dashboard(\/|$)/;
  const SPONSORS_DASHBOARD_WORDS = new Set([
    'identity', 'items', 'Confirm your', 'editing the', 'Select', 'Amount', 'Start', 'One time', 'one-time', '(custom)', 'Full year', 'One month',
    'sponsored you for', 'Recognition', 'Access to code', 'Community and education', 'Facetime and consulting', 'Project work'
  ]);
  // スポンサーシップログと、ダッシュボードのアクティビティにある期間のメニュー。「All-time」はユーザー名やブランチ名にも
  // 使えるため、この場所に限って訳す
  const SPONSORS_PERIOD_PATH = /^((\/organizations\/[^/]+)?\/settings\/sponsors-log|\/sponsors\/[^/]+\/dashboard\/activity)$/;
  const SPONSORS_PERIOD_SELECTOR = 'summary, [role="listbox"]';
  const CODE_SCANNING_LABEL_SELECTOR = `.Label, ${localClass('MetadataSidebarContent')} span[class*="prc-Label-Label"]`;

  // 空のリポジトリのセットアップの案内で、ボタンの間に入る「or」。短い単語で、ほかの画面では
  // 訳していない文の一部だけに一致しうるため、この場所に限って訳す（lookupEntry）
  const OR_SEPARATOR_SELECTOR = moduleClass('QuickSetupBox', 'OrSeparator');

  const EXCLUDE_SELECTOR_BASE = [
    // トークンの作成やアプリのインストールでリポジトリを選ぶ欄の、候補（名前と説明）と、選んだリポジトリの一覧。
    // 選んだ後はオーナー名とリポジトリ名が別の要素になり、「Star」のような名前だけが辞書のキーと一致する
    '.integrations-repository-picker-select-panel [role="option"]',
    '.integrations-repository-picker .mini-repo-list-item',
    // アプリの設定画面の同じ欄は別の部品で、候補は<button role="menuitem">になる。名前の下に説明（.repo-desc）が付く
    '.integrations-repository-picker .select-menu-list .select-menu-item',
    // 絞り込みの入力欄に重ねて、入力した条件を色分けして表示する部分と、その位置を測るための文字。訳すと、入力欄の
    // 文字とずれる。入力欄そのものと、それを囲む要素は除外せず、placeholder（「Search repositories」）は訳す
    '.styled-input-container :not(input, :has(input))',
    // IssueとPRの一覧の各行の、作成者の名前のボタン（クリックで絞り込む）
    `[data-testid="timestamp-container"] button${localClass('filterLink')}`,
    '.markdown-body',
    'pre',
    'code',
    'bdi',
    '[contenteditable="true"]',
    // valueのないoptionは表示テキスト自体が選択値・フォーム送信値になる
    'option:not([value])',
    '[data-hovercard-type="repository"]',
    // イシュー・PRの一覧の担当者のアイコンは、ログイン中だけ同じ属性が付く。ボタンの説明（「Filter by assignee
    // octocat」）は変数入りのキーで名前を残して訳せるため、ボタン自体は除外せず、中身だけを除外する
    // イシューの一覧の作成者のボタンも、中の読み上げ用の文（「Filter by author」）を訳し、名前はisUserNameTextで守る
    '[data-hovercard-type="user"]:not([class*="assigneeFilterButton"], [data-testid="author-filter-link"])',
    '[class*="assigneeFilterButton"] *',
    // 依存関係グラフ（/network/dependencies）のパッケージ名のリンク。属性値はGitHub側の綴りが
    // 「dependendency_graph_package」と誤っているため、綴りが直っても一致するよう末尾だけを見る
    '[data-hovercard-type$="_graph_package"]',
    // 同じ行の「Detected by <名前>」。依存関係を送信したツールが付けた名前
    '#dependencies .Box-row .text-small strong',
    // 依存元（/network/dependents）の行に並ぶオーナー名（Organizationを含む）・リポジトリ名と、
    // パッケージを選ぶメニューの候補・選択中の表示（「Package: <名前>」のsummary）。
    // 隣の「Owner」のメニューはselect-menuクラスを持たないため、一致せず翻訳対象に残る
    '[data-test-id="dg-repo-pkg-dependent"] a',
    '[role="menuitemradio"]:is([href*="/network/dependents?package_id="], [href*="/network/dependents/?package_id="])',
    '#dependents details.select-menu > summary',
    // 右上のユーザーメニューの見出しに出るアカウント名と表示名。同じ見出しの中にあるボタンの
    // ツールチップ（「Account switcher」等）はtitleを持たないため、一致せず翻訳対象に残る
    `${USER_MENU_HEADING_SELECTOR} [title]`,
    // アカウント切り替えメニューの候補（アカウント名と表示名）
    '[data-telemetry-action="global.user_menu.switch_account"]',
    // プロフィール等に表示されるユーザーのステータス。本人が付けた文言で、設定ダイアログの候補
    // （「On vacation」等）と同じ文字列になりうる
    '.user-status-message-wrapper',
    // ステータス設定ダイアログの公開範囲に並ぶOrganization名。先頭の「Everyone」だけが固定の文言
    '.js-user-status-container select[name="organization_id"] option:not(:first-child)',
    // グローバルパンくず内のリポジトリ名。repoPickerCrumbはGitHubのReactヘッダーで
    // リポジトリ切替対象を示す要素で、表示テキストはユーザーが付けたリポジトリ名
    '[class*="repoPickerCrumb"]',
    // リポジトリのトピック。管理者が自由に付ける名前で、狭い画面ではヘッダー（翻訳対象）の中に並ぶ
    '[class*="prc-TopicTag-TopicTag-"]',
    // リポジトリのコード画面上部に表示されるリポジトリ名。Starボタン等の固定UIを
    // 除外しないよう、リポジトリ名の表示部分だけに限定する。CSS Modulesのクラス名は
    // 「CodeViewHeader-module__TitleWrapper__<hash>」から「CodeViewHeader-module_<hash>_TitleWrapper」
    // の形式に変わったため、言語にもクラス名の形式にも依存しないdata-testidを主に使う
    '[data-testid="repo-name-wrapper"]',
    '[class*="CodeViewHeader-module__TitleWrapper__"] strong',
    // グローバルなリポジトリ一覧（/repos）の各行。React製のReposListItemが付与する
    // NwoTitleは「オーナー名 / リポジトリ名」の複合表示、FormattedDescriptionは
    // リポジトリの説明文で、いずれもユーザーが入力した内容。辞書キーと完全一致すると
    // 誤訳されるため、行内の更新日時や可視性バッジ等の固定UIは残してこの2つを除外する。
    // クラス名は「ReposListItem-module__NwoTitle__<hash>」から
    // 「ReposListItem-module_<hash>_NwoTitle」に変わったため、どちらの形式にも一致させる
    moduleClass('ReposListItem', 'NwoTitle'),
    moduleClass('ReposListItem', 'FormattedDescription'),
    // Organizationのリポジトリ一覧（/orgs/<org>/repositories）も同じReposListを使うが、
    // クラス名が「DefaultItemTitle__<hash>」「FormattedDescription__<hash>」の形式で上の
    // 指定に一致しない。リスト全体（ReposListContainer）の中の名前（h4）と説明文を除外し、
    // 可視性ラベル（Private等）や言語などの固定UIは翻訳の対象に残す
    '[class*="ReposListContainer"] li h4',
    '[class*="ReposListContainer"] [class*="FormattedDescription"]',
    // 「新しいイシュー」ボタンから開くテンプレート選択ダイアログ（CreateIssueDialog）。
    // /issues/new/choose ページと違い各テンプレートは<a href>ではなくReactの
    // ActionList項目としてレンダリングされURLパターンでは保護できない。テンプレート名
    // （name:）と説明（description:）はリポジトリ内のYAMLでユーザーが自由に付ける値
    // なので、項目のタイトルと説明を除外する。/issues/new/choose も同じ部品を使い、外部サイトなどへの
    // リンク（contact_links）の名前と説明はテンプレートのURLパターンでは保護できないため、一緒に除外する。
    // GitHubが出す固定の行は翻訳の対象に残す。「Report a security vulnerability」（盾のアイコン）、
    // 「Maintainers only」のラベルが付く空のイシュー、/issues/new/choose の空のイシュー。
    // アイコンとラベルはGitHubが付け、リポジトリの設定では変えられない。
    // タイトルのクラス名は「IssueTemplateItem-module__actionListTitle__<hash>」、「actionListTitle__<hash>」、
    // 「IssueTemplateItem-module_<hash>_actionListTitle」と変わってきたため、共通部分で一致させる
    ...['[class*="actionListTitle"]', '[class*="prc-ActionList-Description-"]'].map((name) =>
      `:is([data-testid="template-list"] li, ${moduleClass('IssueTemplateItem', 'templateItemContainer')})` +
      `:not(:has(.octicon-shield, [class*="inlineLabel"], ${BLANK_ISSUE_LINK_SELECTOR})) ${name}`),
    // Issue Form本体のラベル・説明・Markdownはリポジトリ内のYAMLで定義される内容。
    // /issues/new ページに加え、一覧などから開くCreateIssueDialog内のフォームでも
    // 同じコンテナが使われる。パスに依存せずコンテナ単位で保護する（右側の担当者等の
    // 固定UIはコンテナ外なので影響しない）。クラス名は
    // 「IssueFormElements-module__formElementsContainer__<hash>」から
    // 「formElementsContainer__<hash>」に変わったため、共通部分で一致させる
    localClass('formElementsContainer'),
    // リポジトリコード画面のReactファイルツリー。treeitemはリンクではないため
    // isUserContentLinkでは保護できず、遅延描画後にファイル名・ディレクトリ名が
    // 辞書キーと完全一致すると誤訳される。固定UIを残してtree本体だけを除外する
    'nav[aria-label="File Tree Navigation"] [role="tree"]',
    // Issue/PRに付くラベルとラベル作成フォームのプレビュー。ラベル名はユーザーが
    // 自由に設定できるため、PrimerのIssueLabelトークン全体を翻訳対象から除外する。
    // 末尾はビルドごとに変わるハッシュなので、公開コンポーネント名の接頭辞だけを使う
    '[class*="prc-Token-IssueLabel-"]',
    // コミットの行の作成者名。リンク先がプロフィールではなくコミットの一覧（/commits?author=…）のことがあり、
    // リンク先では名前と判定できない
    '.commit-author',
    // Issue/PR右サイドバーの編集ポップアップに表示される候補名。ラベル名・
    // マイルストーン名・プロジェクト名・担当者名はいずれもユーザーが設定する内容。
    // dialog全体を除外すると見出しや検索欄などの固定UIまで翻訳できなくなるため、
    // 用途が明示されたlistbox内の候補行だけを保護する。ラベルの説明文も候補行の
    // 内側にあるので、行単位の除外により名前と合わせて保護される
    '[role="listbox"][aria-label="Label results"] [role="option"]',
    '[role="listbox"][aria-label="Milestone results"] [role="option"]',
    '[role="listbox"][aria-label="Project results"] [role="option"]',
    '[role="listbox"][aria-label="User results"] [role="option"]',
    // Issueサイドバーのタイプ・フィールド・フィールド値の選択肢（Task・Priority・High等）。
    // いずれもユーザーが設定画面で定義する値。上の4つと同じItemPickerだが、拡張自身が
    // aria-labelを翻訳するため英語のaria-labelに依存せず、言語非依存のdata-testidで
    // ItemPicker全体の候補行を保護する
    '[data-testid="item-picker-root"] [role="option"]',
    // 新しいPR画面のレビュアーの候補のユーザー名と表示名。担当者などと違ってItemPickerではなく、listboxに
    // data-testidも用途の分かるaria-labelもないため、名前の部分のクラスで指定する
    localClass('reviewerOptionLogin'),
    localClass('reviewerOptionName'),
    // アバターの付いた候補の名前（リポジトリの設定の「Add teams」のチーム名など）。アバターが付くのは
    // ユーザー・チーム・Organization等の候補だけなので、画面を限らずに名前の部分を除外する
    '[role="option"]:has(img.avatar) .ActionListItem-label',
    // Issueサイドバーの「Fields」に並ぶフィールド名と設定値。ボタン内にあるため
    // 走査対象になるが、どちらもユーザーが定義した内容。設定値の場所には未選択時の「Choose an option」も入るので、
    // 値はここで除外せず、findEntryで未選択時の文言だけを訳す（ISSUE_FIELD_VALUE_SELECTOR）
    moduleClass('IssueFieldItem', 'issueFieldLabel'),
    // Issueに設定したタイプ名（詳細画面のタイトル下・サイドバー、Issue一覧の各行）。
    // type:"Task"で絞り込むリンクのToken表示で、タイプ名はユーザーが設定画面で定義する
    moduleClass('IssueTypeToken', 'issueTypeTokenContainer'),
    // レビュー送信ポップアップの保留中コメント一覧。見出しのファイル名リンク自体は
    // PRへのリンクとしてisUserContentLinkで保護されるが、直後のツールチップ（span）に
    // 同じファイル名が素のテキストで入るため、リンクに続くツールチップだけを除外する
    'h3 > a[href*="/changes#r"] + [data-component="Tooltip"]',
    // Issueの「Create a branch」ダイアログ。ベースリポジトリとベースブランチは
    // ユーザーが付けた識別子なので、候補行と選択後にボタン内へ表示される値を保護する。
    // ボタン自体のaria-labelは固定UIとして翻訳できるよう、表示値のspanだけを除外する
    '[role="listbox"][aria-label="Repository results"] [role="option"]',
    '[role="listbox"][aria-label="Branch results"] [role="option"]',
    // ルールセット・Actionsポリシーの対象リポジトリを選ぶダイアログの候補行。リポジトリ名そのもの
    // （「Star」等が辞書と一致する）。listboxのaria-labelは英語で訳されうるため、data-testidで指定する
    '[data-testid="repos-picker-dialog-body"] [role="option"]',
    // Issue右サイドバーの「開発」メニューに表示されるPull request候補。
    // 候補行のタイトルはユーザー作成コンテンツで、リポジトリ名や番号も含む
    '[role="listbox"][aria-label="Pull request results"] [role="option"]',
    'button[aria-label^="Selected repository:"] [data-component="text"]',
    'button[aria-label="Select a branch"] [data-component="text"]',
    // PRとDiscussionの右サイドバーでは、上のReact製listboxではなく旧式の
    // details-menuが使われている。候補行にGitHubが付けている用途別の
    // クラスに限定し、「No milestone」等の固定UIや新規作成フォームは
    // 除外せず、ユーザーが設定した候補名と付随する説明だけを保護する
    '.js-discussion-sidebar-menu .js-filterable-label',
    // Issue/PR一覧の絞り込みメニュー。ラベル名・説明、マイルストーン名、
    // プロジェクト名、ユーザー名はユーザー作成コンテンツなので候補行を保護し、
    // 「担当者なし」等の固定選択肢やフィルター見出しは翻訳対象に残す。
    // 新しいIssues一覧の同種候補は上の* results listboxで保護される
    '.js-issues-label-select-menu-item',
    '#milestones-select-menu [role="menuitemradio"][href*="milestone%3A"]',
    '#project-select-menu virtual-list [role="menuitemcheckbox"]',
    // Organizationのチーム作成・編集画面の「親チーム」選択メニュー。候補行はユーザーが
    // 付けたチーム名。選択するとボタン（role="button"のsummary）の表示もチーム名に
    // 置き換わるため、候補が選択済み（aria-checked="true"）のときだけボタンの表示を除外し、
    // 未選択時の固定文言「Select parent team」は翻訳する
    '#team-search-results [role="menuitemradio"]',
    // Organization Settings > カスタムプロパティの「Set values」タブに並ぶリポジトリの行。
    // リポジトリ名・説明文・プロパティ値はいずれもユーザーが付けた内容で、リポジトリへの
    // リンク（/<owner>/<repo>）はリポジトリナビの「Code」タブと同じ形のためURLで判別できない。
    // 「No properties」等の固定文言も訳されなくなるが、誤訳を防ぐ側を優先して行ごと除外する
    '[data-testid="targets-properties-list"] li',
    // 同画面の「Properties」タブのプロパティ定義一覧。プロパティ名・説明はユーザーが付けた内容。
    // 名前のリンクはisUserContentLinkでも保護されるが、説明は素の<div>のため行ごと除外する
    '[data-testid="repos-definitions-list"] li',
    // リポジトリにプロパティの値を設定するフォーム（「Set properties on <repo>」）の各行。
    // プロパティ名（label）・説明・選択肢はいずれもユーザーが定義した内容
    '[data-testid="property-row"]',
    'details:has(#team-search-results [role="menuitemradio"][aria-checked="true"]) #team-search-button-text',
    '#author-select-menu [role="menuitemradio"][href*="author%3A"]',
    '#assignees-select-menu [role="menuitemradio"][href*="assignee%3A"]',
    // PR作成（/compare）・PR詳細のサイドバーで開く、レビュアー・担当者・マイルストーン・プロジェクトの
    // 選択メニュー。PR詳細のフォームには「Select assignees」のような aria-label が付くが、拡張自身が
    // 翻訳すると一致しなくなり、PR作成のフォームには付いていない。どちらの画面にもある details の id で
    // 候補行を特定する。候補はユーザー名・チーム名と、ユーザーが付けるマイルストーン名・プロジェクト名。
    // 見出し、タブ（オープン/クローズ等）、「新しいマイルストーンを作成」フォーム行は固定UIとして翻訳対象に残す
    // 担当者のidは、Issue・PR一覧の絞り込みメニューと同じ。一覧の候補はリンクで、「Assigned to nobody」のような
    // 固定の選択肢も並ぶので、サイドバーの候補の<label>だけを指定する（一覧のユーザー名は上の指定で除外する）
    '#reviewers-select-menu .select-menu-item',
    '#assignees-select-menu label.select-menu-item',
    '#milestone-select-menu .select-menu-item:not(.select-menu-new-item-form)',
    '#projects-select-menu [role="menuitemcheckbox"]',
    // リポジトリ画面で現在選択されているブランチ。aria-labelは「<ブランチ名> branch」
    // で、内部の表示テキストはユーザーが付けたブランチ名そのものになる
    // コードスキャンのアラートの「Create a new branch」ボタンは固定文言（ブランチ名に空白は使えない）
    'button[aria-label$=" branch"]:not([aria-label="Create a new branch"])',
    // Pull requestのベース／ヘッドブランチ名。PR詳細のヘッダーだけでなく、
    // プロフィールのアクティビティ等で開くPRホバーカード（role="region"で
    // 全体が走査対象になる）にも出る。.commit-refはGitHubがブランチ参照の表示に
    // 使う専用クラスで、中身は常にユーザーが付けたブランチ名。スクリーンリーダー
    // 向けに同じブランチ名を複製するtool-tipは、for属性の参照先IDで特定する
    '.commit-ref',
    'tool-tip[for^="base-ref-"]',
    'tool-tip[for^="head-ref-"]',
    // リポジトリSettings > Pagesの公開元ブランチ選択。候補行はブランチ名で、
    // 選択後はボタンにも選んだブランチ名が表示される。どちらもGitHubが付けた
    // 用途別のidで特定する（未選択時のボタン表示「None」も訳さなくなる）
    '#pages_select_branch-list [role="option"]',
    '#pages_select_branch-button',
    // ブランチ／タグ選択ポップアップの候補行（リポジトリのコード画面上部の
    // ブランチ切替、リリース作成・編集画面のタグ選択などで共通のReact SelectPanel）。
    // ブランチ名・タグ名はいずれもユーザーが付けた識別子なので、固定UIのタブ
    // （Branches/Tags）や検索欄、「Create branch」等の操作は残して候補行だけを除外する。
    // ダイアログのaria-label（"Select a branch"等）は辞書キーと一致し拡張自身が
    // 翻訳してしまうため除外条件には使えない。言語非依存なaria-labelledbyの接頭辞
    // （ref-picker-…）とrole="menuitemradio"で候補行を特定する
    '[data-testid="overlay-content"][aria-labelledby^="ref-picker-"] [role="menuitemradio"]',
    // 旧来のRails製ブランチ選択（<ref-selector>カスタム要素。リポジトリSettingsの
    // 「Switch to another branch」でデフォルトブランチを選ぶメニュー等）の候補行と、
    // 選択後にsummaryの[data-menu-button]へ表示されるブランチ名。どちらもユーザーが付けた名前
    'ref-selector [role="menuitemradio"]',
    'details:has(> details-menu > ref-selector) > summary [data-menu-button]',
    // リリース作成・編集画面で選択中のタグ名。Tag:の固定ラベルとタグ名は別spanに
    // 分かれているため、ラベルは翻訳対象に残し、その直後の値だけを保護する。まだ選んでいないときの「Select tag」は
    // 固定の表示なので訳す（タグ名に空白は使えないため、同じ名前のタグはない）
    'button[aria-label^="Tag:"]:not([aria-label="Tag: Select tag"]) .fgColor-muted + span',
    // リリース作成画面のターゲット候補。ブランチ一覧と最近のコミット一覧が同じ
    // コンテナ内で切り替わるため、ブランチ名だけでなくコミットメッセージを含む
    // 候補行も保護する。js-release-target-wrapperはこの用途を示すGitHub側のクラス
    '.js-release-target-wrapper [role="menuitemradio"]',
    // Discussionの投票タイトル・選択肢・結果はすべてユーザーが作成する内容。
    // 作成後の表示だけでなく投票作成・編集時のプレビューもコンポーネント単位で保護する
    '.js-discussion-poll-component',
    // GitHubの遅延読み込み用カスタム要素。読み込み中はaria-label="Loading ..."が
    // 付いており、[aria-label]に無条件でマッチしてしまう。中身は読み込み完了後に
    // Ajaxで丸ごと置き換わる仮のプレースホルダーなので、翻訳しても意味がなく、
    // 一瞬翻訳されてすぐ元の英語コンテンツに置き換わる点滅の原因になっていた
    'include-fragment',
    // GitHubのReactパーシャル（グローバルヘッダー全体を含むreact-partial要素）は、
    // サーバーレンダリング済みHTMLをクライアント側でhydrateする。hydration完了前に
    // 内部のテキストやaria-labelを書き換えるとサーバーHTMLとの不一致でhydrationが
    // 失敗し、検索ボタンが消えて検索画面が開かなくなる（ブラウザ冷間起動時など
    // GitHubのJS初期化より翻訳が先に走った場合のみ発生）。hydration完了時に
    // GitHubが付与するloadedクラスを目印に、完了前のパーシャルには一切触れない。
    // 完了後の書き換えは安全（Reactは自分の仮想DOMと差分が出ない限りテキストを
    // 戻さない）で、loadedクラスの付与は下のhydration監視で検知して翻訳する
    'react-partial:not(.loaded)',
    // グローバルヘッダーの翻訳を設定でOFFにした場合のみ除外する
    // （既定はON。hydration完了後にのみ翻訳するため検索UIとは競合しない）
    GLOBAL_HEADER_SELECTOR,
    // グローバル検索はReact製の起動ボタンとquery-builder製の候補モーダルが
    // 別々に初期化される。GitHub側で配置が変わりヘッダー外へ移動した場合も
    // 書き換えないよう、検索UI自体も個別に除外する。候補に含まれるユーザー名・
    // Organization名・リポジトリ名の誤訳防止も兼ねる
    'button[aria-label="Search or jump to…"]',
    'button[aria-label="Search or jump to..."]',
    'qbsearch-input',
    'modal-dialog#search-suggestions-dialog',
    // 新しいグローバルヘッダー（GlobalNav）のクイック検索。起動ボタンは自身が除外対象
    // なのでaria-labelが翻訳されて一致しなくなることはない。開くダイアログは
    // 見出し・候補グループ名（Code、Suggestions等）が固定UIなので翻訳対象に残し、
    // ユーザーが入力した検索語を重ねて表示するオーバーレイと、リポジトリ名・ファイル名・
    // オーナー名が並ぶ候補行だけを、言語非依存なdata-testidで除外する
    'button[aria-label="Open quick search dialog, type / to search"]',
    '[data-testid="quick-search-input-overlay"]',
    '[data-testid="quick-search-suggestion"]',
    // Wikiページの見出し（ページ名そのもの）。issue/PRのタイトルとは異なりbdiで
    // 保護されておらず、Wiki固有のクラスのためこのタグ自体はaria/role等を
    // 持たない。.markdown-body同様、除外専用の目印としてCSSクラスに頼る例外とする
    '.gh-header-title',
    // GitHubがIssue/PR/Discussionのタイトルをレンダリングする際に付与する専用クラス。
    // 詳細画面のh1/追従ヘッダーだけでなく、PR右サイドバーの「開発（Development）」で
    // イシューをリンクする選択メニューなど、タイトルが再利用されるあらゆる箇所に付く。
    // 常にユーザーが入力したタイトルなので、クラス単体を除外専用の目印として使う
    '.markdown-title',
    // 新しいPR画面のタイトルはCSS Modulesのクラス名「markdownTitle__<hash>」で描画され、
    // 上の.markdown-titleに一致しない。同じ用途のクラスなので、接頭辞で一致させる
    localClass('markdownTitle'),
    // PRの「アーティファクト」タブ（/pull/<番号>/artifacts/<番号>）。アーティファクト名はPRの作成者が付ける。
    // サイドバーと切り替えメニューの名前は/pull/<番号>/artifacts/<番号>へのリンク内にあり
    // isUserContentLinkで保護されるため、リンクの外にある選択中の見出し、切り替えボタンの表示名、
    // サイドバー（nav内）の行に付くツールチップ（名前を素のテキストで複製する）を除外する。
    // 切り替えボタンの表示は「Switch artifact: 」と名前が同じspan内の別テキストノードのため、span全体を除外する
    '#selected-artifact-heading',
    `${localClass('actionRow')}:has(${localClass('ArtifactName')}) > [class*="TooltipV2-Tooltip-"]`,
    // カスタムサイドバーがないWikiページで自動生成される目次。現在のページ自身の
    // 見出しをそのままアンカーリンクとして列挙するため、ページ内フラグメントへの
    // リンク（#見出し名）となりisUserContentLinkのURLパターンでは捕捉できない
    '.js-wiki-sidebar-toc-container',
    // README欄のメニューとファイル表示の横に出るアウトライン。文書の見出しが並び、READMEでは上と同じく「#見出し名」への
    // リンクになる。クラス名に部品名が入らない形式でも一致するように、見出しの階層のクラス名でも判定する
    '[class*="TableOfContentsPanel"] nav',
    '[class*="TocLevel"]'
  ];

  // URLパスプレフィックス単位ではなく、中身を個別に確認した画面（完全一致）
  // でのみ翻訳範囲を広げるための対応表。例えば/settings配下は画面によって
  // ユーザー入力（bio、トークン名等）が<p>に出るか異なるため、確認済みの
  // 画面だけをここに追記していく方針とする。
  const EXACT_PATH_EXTRA_SELECTOR = {
    // チェックボックス下の説明（span.note）も固定文言。自己紹介等のユーザー入力は
    // input/textareaの値なので対象にならない
    // 「Your name may appear …」等のフォーム項目の説明文は<div class="note">で表示される
    // 選択肢は固定のものだけを許可する。公開メールアドレスの選択肢に並ぶ自分のアドレスは対象にしない
    '/settings/profile': [
      'p', '.form-checkbox .note', '.form-group-body > .note', '#user_profile_email option[value=""]',
      '#user_profile_pronouns_select option:is([value=""], [value="Custom"])',
      '#user_profile_spoken_language_preference_code option[value=""]'
    ],
    // 冒頭の説明、テンプレートがないときの案内、入力欄の案内と添付・作成のエラー、空のプレビュー。登録済みのテンプレートの
    // タイトルと本文は、EXACT_PATH_EXTRA_EXCLUDE_SELECTORで除外する
    '/settings/replies': [
      '#settings-frame > p', '.js-saved-reply-empty-container', '.CommentBox-placeholder',
      '.file-attachment-errors p', '.comment-form-error',
      // 本文が空のときのプレビュー。ユーザーが書いた本文の<p>には必ずdirが付く
      '.markdown-body.js-preview-body:has(> p:only-child:not([dir]))', '.js-preview-body > p:only-child:not([dir])'
    ],
    // テーマ・コントラスト・絵文字・タブ幅などの固定の選択肢と説明文だけで、ユーザーが入力した内容は出ない。
    // 説明文がp・span・div・バッジにばらばらに入っているため、設定本体（#settings-frame）全体を許可する
    '/settings/appearance': ['p', '#settings-frame'],
    // ユーザー名変更ダイアログ（<dialog>にroleが付かず許可リスト外）の警告と注意事項リスト
    '/settings/admin': ['p', '.Overlay-body li', '.Overlay-body .flash'],
    // 各設定の説明文が#settings-frame内の<div class="f5/f6">（Hovercardsだけ1段深い）、
    // 選択肢の説明が.FormControl-captionで表示される。ユーザーが入力した内容は表示されない
    // コマンドパレットのショートカットの選択肢は、キーの組み合わせと「(default)」「Disabled」だけ
    '/settings/accessibility': [
      '#settings-frame .f5', '#settings-frame .f6', '.FormControl-caption',
      '#user_search_mode_shortcut option', '#user_command_mode_shortcut option'
    ],
    // React製のシステム通知設定の各行の説明。クラス名は「Row-module__rowSubtitle__<hash>」
    // から「rowSubtitle__<hash>」に変わったため、共通部分で新旧どちらにも一致させる
    '/settings/notifications': ['p', localClass('rowSubtitle')],
    // 以下は検証用アカウント（ブロック・アプリ一覧が空の状態）で<p>が固定文言だけで
    // あることを確認済みの画面。ブロックしたユーザー名はhovercard付きリンクで除外される
    '/settings/blocked_users': ['p'],
    // 説明文（p）と、各セッションの状態表示（small：active・stale・Your current session等）。
    // ログイン場所の都市名は各行のstrongで、EXACT_PATH_EXTRA_EXCLUDE_SELECTORで除外する
    '/settings/sessions': ['p', 'small'],
    // 各認証方式の説明文（.note）、状態のバッジ（.Label）、二要素認証の説明（p）、無効化確認ダイアログの
    // 見出し（roleのない<dialog>内）、セキュリティキー登録時のメッセージ。登録済みキーの一覧は除外する
    '/settings/security': [
      'p', '.note', '.Label', '.Overlay-titleWrap', '#two-factor-summary tool-tip', '#login_preference option',
      '.webauthn-sorry', '.webauthn-request-interaction', '.js-webauthn-message'
    ],
    // ページ冒頭の説明文、各項目の説明文（.note）、メールアドレス横のバッジ、「Keep my email addresses private」の
    // 見出し、メールアドレスごとの操作メニューのツールチップ、バックアップの固定の選択肢、トグルのOn/Off
    '/settings/emails': [
      '#settings-emails > p', '.note', '#labels .Label', '#toggle_visibility_label',
      '#settings-emails tool-tip', '#backup_email_select option', '.ToggleSwitch-status'
    ],
    // 説明文（p）、一覧の各行の自分のロール（.Label）、脱退の確認ダイアログの本文（roleのない<dialog>内）
    '/settings/organizations': ['p', '.Label', '.Overlay-body'],
    // 個人アカウント全体のインタラクション制限・コードレビューの制限。説明文（p）と、
    // 各制限で対象になるユーザーの種類（New users等）。ユーザーが入力した内容は表示されない
    '/settings/interaction_limits': ['p', '.Box-row .pr-2 > .d-flex > span'],
    '/settings/code_review_limits': ['p'],
    // 説明文（p）のほか、クラウドセッションへの同期の説明（FormControl.Caption）とトグルの状態表示（On・Off）
    '/settings/copilot/coding_agent': ['p', '[data-component="FormControl.Caption"]', '[class*="ToggleSwitch-StatusText"]'],
    // 個人のMCPサーバー用シークレット。説明文（p）と、追加ダイアログの入力欄の説明（FormControl.Caption）
    '/settings/copilot/agent-secrets': ['p', '[data-component="FormControl.Caption"]'],
    '/settings/apps': ['p'],
    // GitHub App / OAuth App登録フォーム。名前やURL等の入力内容はinputの値なので対象外
    '/settings/apps/new': ['p'],
    // OAuth App登録フォームはformにaria-labelがなく、見出し下の説明（.Subhead-description）も許可する
    '/settings/applications/new': ['p', '.Subhead-description'],
    // 説明文（p）と、「User」「Repositories」の見出しの下の説明
    '/settings/security_analysis': ['p', '.Subhead-description'],
    '/settings/keys': ['p'],
    // ページの説明文だけがpで表示される（各カードの件数は<span>で、ユーザーが入力した内容は出ない）
    '/settings/credentials': ['p'],
    '/settings/repositories': ['p'],
    // 認可済みのOAuthアプリの一覧。最後に使われた時期と「Owned by」だけを許可する。オーナー名は同じpの中のリンクで、
    // EXACT_PATH_EXTRA_EXCLUDE_SELECTORで除外する。取り消しの確認文はアプリ名を含むため対象にしない
    '/settings/applications': ['.js-revoke-item p.text-small.color-fg-muted'],
    // Fine-grained tokenの一覧。説明文と、各行の最後に使われた時期・有効期限、削除の確認。
    // トークン名はEXACT_PATH_EXTRA_EXCLUDE_SELECTORで除外する
    '/settings/personal-access-tokens': [
      'p', '.js-revoke-item span.text-small.color-fg-muted', '.js-revoke-item tool-tip', 'details-dialog > .flash'
    ],
    // クラシックのトークンの一覧。説明文、トークンの種類を選ぶボタンとメニュー、トークンがないときの案内
    '/settings/tokens': ['p', 'summary.btn', 'details-menu div', '.container-md > .text-small.Box-body'],
    // Codespacesのシークレット欄の説明はReact製の素の<span>（末尾はハッシュ）
    '/settings/codespaces': ['p', localClass('descriptionText')],
    // 説明文（p）と、復元できるパッケージがないときの案内
    '/settings/packages': ['p', '#deleted-packages-empty'],
    // .FormControl-captionはdata-component="FormControl.Caption"と同様、
    // 古い世代のPrimer CSSクラスだがハッシュ化されていない安定した公式クラス名。
    // このページの権限選択欄の説明文（例:「Read-only access to public
    // repositories.」）がこの構造で実装されているため、この画面限定で許可する。
    // 有効期限とリポジトリの選択のエラー・注意も許可する
    '/settings/personal-access-tokens/new': [
      'p', '.FormControl-caption', '.js-custom-expiration-date-error', '#no-expiration-warning',
      '.js-min-repository-error', '.js-max-repository-warning'
    ],
    '/settings/tokens/new': ['p'],
    // アカウントのCopilot設定（機能トグル一覧）。機能名・バッジ・説明文が素の
    // <span>/<p>でレンダリングされているため、spanまで許可する。課金の説明と反映時間の案内だけは
    // <div>に入る。所属するOrganizationの名前もspanで出るので、除外セレクターで保護する
    '/settings/copilot/features': ['p', 'span', '#settings-frame .Box-row div.color-fg-muted', '#settings-frame div.mt-1']
  };

  // owner/repoのように可変のパスセグメントを含むため完全一致では表現できない
  // 画面向け。末尾を$で固定し、確認済みのサブページ以外へ意図せず広がらないようにする。
  const PROJECT_SETTINGS_PATH = /^\/(users|orgs)\/[^/]+\/projects\/\d+\/settings$/;
  // 「Make a copy」ダイアログの箇条書き。実際の<li>はアイコンの<svg>や、チェックボックスの<label>を直下に持つ。
  // それ以外の要素を直下に持つliや、roleを持つliはオーナー候補の可能性があるため対象にしない
  const PROJECT_COPY_LIST_ITEM = '.Overlay-body li:not([role]):not(:has(> :not(svg, label)))';
  const PROJECT_COPY_LIST_TEXT = new Set([
    'Views, custom fields, insights, and workflows will be copied.',
    'Issues and pull requests will not be copied.',
    'Draft issues will be copied if selected'
  ]);

  // マイルストーンの一覧の進み具合（「100% complete」「0 open」「2 closed」）。数字は中のspanに分かれている。
  // 「100%」は数字と「%」が別のテキストノードなので文全体では照合できず、「complete」だけを訳す
  // 詳細の画面では、同じ「100% complete」がprogressSectionの中にある
  const MILESTONE_PROGRESS_SELECTOR = `:is(${localClass('listMetadata')}, ${localClass('progressSection')}) > :is(span, a):has(> ${localClass('progressPercentage')})`;
  // イシュー詳細。本文の上の「<ユーザー名> opened …」と、右の欄のフィールドの値
  const ISSUE_PATH = /^\/[^/]+\/[^/]+\/issues\/\d+$/;
  const ISSUE_BODY_OPENED_SELECTOR = `${moduleClass('IssueBodyHeader', 'footerSection')} > span`;
  // 右の欄のマイルストーンの期日と進み具合、リンクしたPRのリリースの「Latest」。どちらも、名前と同じリンクの中に入る
  // セキュリティアドバイザリの詳細の、CVSSの項目と値の行
  const ADVISORY_METRIC_SELECTOR = '.d-flex.flex-column.mt-2 > .d-flex.p-1';
  // コミットの詳細の「Browse files」と、ファイル表示の行数とサイズ
  const COMMIT_BROWSE_SELECTOR = 'a[class*="browseFilesButton"]';
  const BLOB_SIZE_SELECTOR = '[data-testid="blob-size"] > span';
  const ISSUE_MILESTONE_DESCRIPTION_SELECTOR = '[class*="MilestoneDescription-module"]:is([class*="subtle"], [class*="danger"])';
  const ISSUE_LINKED_RELEASE_LABEL_SELECTOR = 'a[class*="LinkedPullRequests-module"] > [class*="prc-Label"]';
  // 右の欄の、イシューのフィールドの値と、プロジェクトのフィールド（ステータスなど）の値
  const ISSUE_FIELD_VALUE_SELECTOR = `${moduleClass('IssueFieldItem', 'issueFieldValueText')}, ${moduleClass('FieldWrapper', 'fieldValueText')}`;
  // その欄に、値が選ばれていないときに出る文言。文字のフィールドには、同じ文字を値として入力することもできる
  const ISSUE_FIELD_PLACEHOLDERS = new Set(['Choose an option', 'Choose options', 'Choose a date', 'Choose an iteration', 'Enter text…', 'Enter number…', 'None yet']);
  // プロジェクトのステータスが選ばれていないときの「No status」。値とは別の部品に入る
  const ISSUE_STATUS_PLACEHOLDER_SELECTOR = `${moduleClass('FieldWrapper', 'fieldPlaceholderText')}, ${moduleClass('SingleSelectField', 'statusPlaceholder')}`;
  // イシューの履歴（コメントの間の「<ユーザー名> added <ラベル>」など）の1行。右上の時計のボタンで開く一覧も同じ部品を使う。
  // 「added」「to」「in」のような短い語に分かれているので、下のキーはこの行の中でだけ使う（findEntry、lookupIssueTimeline）
  const ISSUE_TIMELINE_ROW_SELECTOR = '[class*="timelineBodyContent"]';
  // 行の中で、ユーザーが付けた名前が入る場所。ラベル・マイルストーン・プロジェクトの名前、変更前後のタイトル、
  // イシュータイプとフィールドの名前と値。クローズの理由（「completed」）と、訳のある日時のリンクは固定の文言
  const ISSUE_TIMELINE_NAME_SELECTOR = ['a:not([class*="stateReasonLink"], [class*="timelineAgoLink"])', 'del', 'ins', '[class*="labelContainer"]',
    '[class*="issueTypeTokenWrapper"]', '[class*="issueFieldTokenWrapper"]'].map((name) => `${ISSUE_TIMELINE_ROW_SELECTOR} ${name}`).join(', ');
  const ISSUE_TIMELINE_KEYS = new Set([
    'added', 'removed', 'added then removed', 'removed then added', 'and {count} more',
    'and {count} more ({count2} added, {count3} removed)', 'and', 'mentioned this', 'mentioned this in', 'referenced this issue',
    '{count} pull requests', '1 pull request', '{count} issues', '1 issue', 'added a commit that references this issue',
    'added {count} commits that reference this issue', 'closed this', 'reopened this', 'as', 'as a', 'completed', 'not planned',
    'duplicate', 'of', 'Closed by:', 'by moving to', 'linked a pull request that will close this issue',
    'removed a link to a pull request', 'self-assigned this', 'removed their assignment', 'Assigned:', 'unassigned',
    'marked this as blocked', 'unmarked this as blocked', 'marked this as blocking', 'unmarked this as blocking',
    'marked this as blocked by {count} issues', 'unmarked this as blocked by {count} issues',
    'marked this as blocking {count} issues', 'unmarked this as blocking {count} issues', 'added a sub-issue', 'added sub-issues',
    'removed a sub-issue', 'removed sub-issues', 'added a parent issue', 'added parent issues', 'removed a parent issue',
    'removed parent issues', 'added a related issue', 'added {count} related issues', 'removed a related issue',
    'removed {count} related issues', 'marked', 'unmarked', 'as a duplicate of this issue', 'marked this as a duplicate of',
    'unmarked this as a duplicate of', 'changed the title', 'locked', 'as spam', 'as resolved', 'as off topic', 'as too heated',
    'and limited conversation to collaborators', 'unlocked this conversation', 'pinned this issue', 'unpinned this issue',
    'deleted a comment from', 'added this to the', 'removed this from the', 'milestone', 'modified the milestone:',
    'modified the milestones:', 'added the', 'removed the', 'issue type', 'changed the issue type from', 'to', 'set', 'changed',
    'cleared', 'updated', ', and also', 'added this to', 'removed this from', 'moved this to', 'moved this from', 'Project:',
    'transferred this issue from', 'created this issue from a note in', 'converted this issue into a discussion',
    'converted this from a draft issue', 'blocked', 'temporarily blocked'
  ]);
  const MILESTONE_PATH = /^\/[^/]+\/[^/]+\/milestone\/\d+$/;
  // リポジトリトップのサイドバーの各欄、Aboutの下の固定のページ内リンク（Readme等）、最新のリリースの「Latest」
  const SIDEBAR_SECTION_SELECTOR = moduleClass('SidebarSection', 'sidebarSection');
  const SIDEBAR_ANCHOR_SELECTOR = `${SIDEBAR_SECTION_SELECTOR} > .mt-2 > a[href^="#"]`;
  const LATEST_RELEASE_LABEL_SELECTOR = moduleClass('SidebarReleases', 'latestLabel');
  // プロフィールの「3 followers」「4 following」のリンク。数字は中のspanに分かれている
  const PROFILE_FOLLOW_SELECTOR = 'a:is([href$="?tab=followers"], [href$="?tab=following"])';

  // リポジトリ作成画面。個人（/new）とOrganization（/organizations/<org>/repositories/new）、
  // インポート画面（/new/import）で同じ部品を使うため、いずれにも一致させる
  const NEW_REPOSITORY_PATH = /^\/(new(\/import)?|organizations\/[^/]+\/repositories\/new)$/;

  // Billing（React製）の各画面は、個人（/settings/billing…）とOrganization
  // （/organizations/<org>/settings/billing…）で同じ部品を使うため、両方に一致させる
  const BILLING_OVERVIEW_PATH = /^(\/organizations\/[^/]+)?\/settings\/billing$/;
  const BILLING_BUDGETS_PATH = /^(\/organizations\/[^/]+)?\/settings\/billing\/budgets$/;
  const BILLING_NEW_BUDGET_PATH = /^(\/organizations\/[^/]+)?\/settings\/billing\/budgets\/new$/;

  // リポジトリトップとプルリクエスト一覧に出る、最近pushしたブランチの案内（「<ブランチ名> had recent pushes 1 minute ago」）。
  // クラス名は「Box」のような一般的な名前しか残らないことがあるので、ブランチへのリンクで見分け、訳すのもこの文だけにする
  // （findEntry）。ブランチ名のリンクは、リンク先（/tree/…）で除外される
  const PUSH_NOTICE_PATH = /^\/[^/]+\/[^/]+(\/tree\/.+|\/pulls)?$/;
  const PUSH_NOTICE_SELECTOR = '[class*="prc-Flash-Flash"] > div:has(> a[href*="/tree/"])';
  // インサイト > コミュニティ標準の、そろっているファイルの一覧。表示はすべて固定文言
  const COMMUNITY_STANDARDS_PATH = /^\/[^/]+\/[^/]+\/community\/?$/;
  const COMMUNITY_CHECKLIST_SELECTOR = '.community-checklist';
  // リポジトリトップのファイル一覧の上に出る「This branch is 23 commits ahead of and 4 commits behind main.」と、同じ枠の
  // 「Contribute」を開いたときの見出し。件数の部分はリンクか<span>、ブランチ名は<span>に分かれている。文は{count}と
  // {branch}を含むキーで訳し、一致しない文は原文のまま残す（findEntry）。同じ形のメニューの見出しはほかにもあるので、
  // ブランチ名の部品が入っているものだけを対象にする
  const BRANCH_SENTENCE_SELECTOR = ':is([data-testid="branch-info-bar"], [data-component="ActionMenu.Overlay"] h2) > span:has(> :is([data-component="BranchName"], [class*="BranchName"]))';
  const BRANCH_SENTENCE_PART_SELECTOR = `${BRANCH_SENTENCE_SELECTOR} > :is(a, span)`;
  const PATTERN_EXTRA_SELECTOR = [
    { pattern: PUSH_NOTICE_PATH, selectors: [PUSH_NOTICE_SELECTOR] },
    // コミットの詳細。見出し、作成者の横の語、変更したファイルの数、大きなコミットの案内、コメント欄。コミットメッセージは対象外
    {
      pattern: /^\/[^/]+\/[^/]+\/commit\/[0-9a-f]+$/,
      selectors: [
        'h1[class*="PageHeader-Title"]', COMMIT_BROWSE_SELECTOR, '[class*="commit-header-actions"] > * > [class*="TooltipV2-Tooltip"]',
        '[class*="commitFilesChangedContainer"] p', '[class*="Banner-BannerTitle"]', '.BannerDescription', '[class*="react-comments-con"] :is(div.h4, p.f6)'
      ]
    },
    // コミットの一覧の日付の見出しと、一覧・詳細の「authored」「committed」
    { pattern: /^\/[^/]+\/[^/]+\/commits(\/|$)/, selectors: ['h3[data-testid="commit-group-title"]'] },
    { pattern: /^\/[^/]+\/[^/]+\/(commits?|pull\/\d+\/commits)(\/|$)/, selectors: ['[class*="CommitAttributionContainer"] > span'] },
    // ファイル表示の行数とサイズ（「122 lines (77 loc) · 6.15 KB」）
    { pattern: /^\/[^/]+\/[^/]+\/blob\/.+/, selectors: [BLOB_SIZE_SELECTOR] },
    // タグ・リリースの「Immutable」と、リリースのコントリビューターの要約
    { pattern: /^\/[^/]+\/[^/]+\/tags$/, selectors: ['li > .color-fg-muted > span:has(> .sr-only)'] },
    {
      pattern: /^\/[^/]+\/[^/]+\/releases(\/tag\/.+)?$/,
      selectors: ['.flex-wrap.color-fg-muted > div:has(> relative-time)', '.flex-wrap.color-fg-muted > div > span:has(> .sr-only)', '.Box-footer .mt-2.color-fg-muted']
    },
    // PRのレビューの「approved」と、右の欄のイシューの案内
    { pattern: /^\/[^/]+\/[^/]+\/pull\/\d+$/, selectors: ['[data-testid="comment-header-left-side-items"] [class*="HeaderMutedText"]', localClass('helpText')] },
    // イシューの一覧の、固定したイシューの「opened」と、初めて貢献する人への案内
    { pattern: /^\/[^/]+\/[^/]+\/issues$/, selectors: [`${localClass('issueMetadata')} > span`, '.text-center.rounded-2 > .col-8 > span'] },
    // ディスカッション詳細の右の欄の見出し、非表示にしたコメントの理由と切り替え、参加者の「and others」
    {
      pattern: /^\/[^/]+\/[^/]+\/discussions\/\d+$/,
      selectors: ['.discussion-sidebar-heading', '.timeline-comment-header-text > div', 'summary .Details-content--closed', 'summary .Details-content--open', '.participation-more']
    },
    // Actionsの実行の一覧のきっかけと、実行の詳細の「Triggered via …」。ワークフロー名は対象外
    { pattern: /^\/[^/]+\/[^/]+\/actions(\/workflows\/[^/]+)?$/, selectors: [`${localClass('MainContent')} [class*="flex-wrap"] > span`] },
    { pattern: /^\/[^/]+\/[^/]+\/actions\/runs\/\d+(\/|$)/, selectors: ['span.d-block.text-small:has(> relative-time)', '.flash-warn'] },
    // セキュリティアドバイザリの一覧と詳細。公開日の横の語、深刻度、CVSSの項目と値、その説明。
    // Securityの概要（/security）にも同じ形の一覧があるが、そちらは機能一覧の行だけを対象にしている
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/advisories(\/[^/]+)?$/,
      selectors: ['.opened-by', '.Box-row .Label', '.TableObject-item', '.d-flex > .Label', ADVISORY_METRIC_SELECTOR, '.Overlay-body span.text-small', '.discussion-sidebar-item > .color-fg-muted']
    },
    // プロフィールと組織のトップ。見出し、固定したリポジトリ、草グラフ、活動の履歴、リポジトリの一覧。
    // 名前・自己紹介・リポジトリの名前と説明・README・トピックは対象外
    {
      pattern: /^\/[^/]+$/,
      selectors: [
        'a[href$="/followers"]', 'h2.h4', 'h2.f4', 'h3.f4', 'h3.f5', 'h4.f4', '.contribution-activity h3.h6', '.contribution-activity h4',
        '.pinned-item-list-item .Label', '.pinned-item-list-item-content > p.text-small:not(.pinned-item-desc)', '#org-repositories .Label', '#org-repositories .color-fg-muted.d-block',
        '#org-repositories span.no-wrap', '#org-repositories a.no-wrap', '#org-repositories .Box-footer > a', '.mt-2 > a.Link',
        '.js-yearly-contributions .float-left > a', '.js-yearly-contributions .float-right > span', '.ContributionCalendar-label > span:not(.sr-only)',
        '.d-flex > .wb-break-word', '.contribution-activity summary span.color-fg-default', '.contribution-activity a.color-fg-muted',
        // 自分のプロフィールだけに出る、編集フォーム・ダッシュボードへのリンク・ピン留めの選択と、「Highlights」の項目
        '.js-profile-editable-form label', '.js-profile-editable-form p.note', '.js-profile-editable-pronouns-select option:is([value=""], [value="Custom"])', '#sponsorships-profile-button',
        '.js-profile-editable-replace .position-relative > tool-tip', '.js-profile-editable-replace h2.h4 + ul > li.mt-2 > a.Link--primary',
        'dialog h1.Overlay-title', 'profile-pins :is(p.color-fg-muted, span.text-bold, label.text-normal, .flex-self-center.text-small, form > div.color-fg-muted)'
      ]
    },
    // ユーザー設定の各画面に共通の、アカウント名の下の「Your personal account」
    { pattern: /^\/settings\//, selectors: ['#settings-header ~ div > p'] },
    // GitHub Appの設定（一般・認証情報・オプション機能・詳細・インストール）。認証情報（/credentials）は、
    // クライアントシークレット（/client_secrets）とキーペア（/key_pairs）のタブに分かれている。Organizationが所有するアプリも同じ画面。
    // 説明文、確認ダイアログの警告、ロゴのアップロードの表示、IP許可リストの案内。入力した値はinputのvalueなので対象外
    {
      pattern: /^(\/organizations\/[^/]+)?\/settings\/apps\/[^/]+(\/(credentials|client_secrets|key_pairs|beta|advanced|installations))?$/,
      selectors: [
        'p', 'summary.btn', '.Subhead-description', '.FormControl-caption', 'details-dialog > .flash',
        '#upload-app-logo-message > span', '.js-app-bgcolor-save-notice', '.js-error-message', '.Box-body.text-center', '.listgroup-item-title'
      ]
    },
    // 「危険な操作」の各行の説明。IP許可リストの説明が並ぶ一般画面では許可しない
    { pattern: /^(\/organizations\/[^/]+)?\/settings\/apps\/[^/]+\/advanced$/, selectors: ['.Box-row > div:not([class])'] },
    // 「権限とイベント」と、新規登録画面にある同じフォーム。権限の説明、件数と状態のラベル、
    // 必須の権限のツールチップ、単一ファイルのパスの説明とエラー、権限が足りないときの案内
    {
      pattern: /^(\/organizations\/[^/]+)?\/settings\/apps\/(new|[^/]+\/permissions)$/,
      selectors: [
        'p', '.Subhead-description', '.text-small.mr-2 > span.color-fg-subtle', '.js-permissions-selector tool-tip',
        '.js-selected-label', '.js-mandatory-label', '.js-disabled-label', '.form-group-body > .f6',
        '.sub-permissions-error', '.js-integration-hook-event-permission-error'
      ]
    },
    // インストール先のアカウントの状態（「Installed」）。アカウント名は別の要素
    { pattern: /^(\/organizations\/[^/]+)?\/settings\/apps\/[^/]+\/installations$/, selectors: ['.BtnGroup > .tooltipped'] },
    // Billingの概要。カードと使用量の見出し・説明、表の列見出し、ツールチップを
    // CSS Modulesのクラス名（末尾はハッシュ）の共通部分で許可する。「詳細」で開く
    // 「Included usage and credits」ダイアログの文言はすべて<p>なのでpも許可する。
    // 表に並ぶリポジトリ名（nameText__）はPATTERN_EXTRA_EXCLUDE_SELECTORで除外する。金額や期間入りの説明は
    // 辞書の固定文言と一致しない
    {
      pattern: BILLING_OVERVIEW_PATH,
      selectors: [
        'p', localClass('heading'), localClass('description'), localClass('usageHeading'), localClass('subtitle'),
        localClass('headerText'), localClass('headerAmount'), '[class*="TooltipV2-Tooltip"]',
        // 無料プランで出る、金額の横の説明（consumed usage・discounts）と使用量グラフの項目名（Compute等）
        localClass('totalTextDescription'), localClass('barTitle')
      ]
    },
    // Actionsポリシーの作成画面（リポジトリ・Organizationとも同じ構成。`/organizations/<org>/…` も2セグメントとして一致する）。ページ見出し、説明文（p）、各セクションの問いかけと注意
    // （.fgColor-muted）、各ルールの説明、ツールチップ。対象ワークフローのLabelやフィルターの要約には
    // ユーザーのワークフロー名やリポジトリ名が出るため含めない。作成済みポリシーの画面は見出しが名前なので対象外
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/actions\/rules\/new$/,
      selectors: [
        'p', '.fgColor-muted', '[class*="FormControl-Caption"]', '[class*="TooltipV2-Tooltip"]',
        '[class*="PageHeader-PageHeader"] span'
      ]
    },
    // 作成済みのActionsポリシーの画面（リポジトリ・Organization）。見出しはポリシー名なので、作成画面と違いページ見出しのspanは含めない。
    // 対象リポジトリの要約（p）、各セクションの問いかけ（.fgColor-muted）、各ルールの説明、ツールチップ、
    // 「Allowed events」の枠の見出し（div.Box-title）、見出し横の適用ステータスのバッジ（Evaluate等）。
    // バッジはポリシー名とは別のspanなので、ポリシー名は対象外のまま
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/actions\/rules\/\d+$/,
      selectors: [
        'p', '.fgColor-muted', '[class*="FormControl-Caption"]', '[class*="TooltipV2-Tooltip"]', 'div.Box-title',
        localClass('RulesetLabel')
      ]
    },
    // Organizationのリポジトリポリシーの作成・編集画面。各セクションの説明（.fgColor-muted）、各ポリシーの説明、
    // 未アップグレード時の警告（PrimerのFlash）。ポリシー名と対象リポジトリのパターンはinputとピルで表示され対象外
    {
      pattern: /^\/organizations\/[^/]+\/settings\/policies\/repositories\/(new|\d+)$/,
      selectors: ['.fgColor-muted', '[class*="FormControl-Caption"]', '[class*="prc-Flash-Flash"]']
    },
    // Billingの予算一覧。ページの説明文とツールチップ。表は aria-label 付きで既に対象
    { pattern: BILLING_BUDGETS_PATH, selectors: [localClass('description'), '[class*="TooltipV2-Tooltip"]'] },
    // 予算の作成フォーム。予算の種類・範囲の説明（span）、AIクレジット予算の補足（ラベル内のp）、
    // 予算の設定ステップの説明・注意・アラートの説明。どれも固定の文言で、予算額などの入力値は対象にならない
    {
      pattern: BILLING_NEW_BUDGET_PATH,
      selectors: [
        localClass('BudgetSubTitleBox'), localClass('BundleBudgetText'), '[class*="FormControl-Caption"]',
        localClass('SubTitle'), '.BannerDescription', localClass('alertText')
      ]
    },
    // Organizationのチーム作成画面（/orgs/<org>/new-team）。各項目の説明文が<p>に入る。
    // チーム名・説明は入力欄の値で、<p>には固定文言だけが出ることを確認済み
    { pattern: /^\/orgs\/[^/]+\/new-team$/, selectors: ['p'] },
    // 個人のScheduled reminders作成画面（/settings/reminders/<org>）。入力エラー、各項目の説明文（p.note）、
    // チーム指定欄の説明文。ユーザーコンテンツは組織名（リンク）とチームslugの入力欄だけで、どれも対象に入らない
    { pattern: /^\/settings\/reminders\/[^/]+$/, selectors: ['.error', '.note', '.FormControl-caption'] },
    // Organization Settings > カスタムプロパティ。<p>は画面の説明文と、GitHubが用意した
    // 候補プロパティの説明だけ。ユーザーが定義したプロパティの説明は<div>で、除外リスト側で保護する
    { pattern: /^\/organizations\/[^/]+\/settings\/custom-properties$/, selectors: ['p'] },
    // カスタムプロパティの作成・編集フォーム。各項目の説明はPrimerのFormControl.Captionという
    // 素の<span>。名前・説明・パターン・選択肢はinputの値か除外リスト側で保護される
    { pattern: /^\/organizations\/[^/]+\/settings\/custom-property(\/[^/]+)?$/, selectors: ['[data-component="FormControl.Caption"]'] },
    // Organizationのチームのメンバーの一覧。ロールの絞り込み、メンバーの追加・ロールの変更・削除のダイアログの説明。
    // ダイアログに並ぶユーザー名は除外リスト側で保護する
    {
      pattern: TEAM_MEMBERS_PATH,
      selectors: [
        '.table-list-header-toggle summary', '.select-menu-title', '#team-members > .sr-only', '#add-team-member strong', '#search-instructions',
        '.auto-search-group > span > .sr-only', '.js-add-members-loading-state .sr-only',
        ':is(#change-role-dialog, #remove-member-dialog) :is(p, .note)', ':is(#change-role-dialog, #remove-member-dialog) > .flash'
      ]
    },
    // Organizationのチームのほかのタブ。子チーム・リポジトリ・プロジェクトがないときの案内と、追加のダイアログの説明。
    // チーム名・リポジトリ名・プロジェクト名は除外リスト側で保護する
    {
      pattern: TEAM_TABS_PATH,
      selectors: [
        '.orgs-help-shelf p', 'summary.btn-primary', 'details-dialog .blankslate > p', 'details-dialog > .text-center', 'details-dialog > .text-center > p',
        '.auto-search-group > span > .sr-only', '.FormControl-input-leadingVisualWrap .sr-only', 'scrollable-region > .Overlay-body', '#projects-search-results-text', 'p.blankslate-description', '.Subhead-description'
      ]
    },
    // Organizationのチーム設定（一般・コードレビュー・予定されたリマインダー）。
    // チーム名・説明は入力欄の値で、<p>とチェックボックス下の説明（.form-checkbox .note）は
    // 固定文言だけであることを確認済み。コードレビュー画面のメンバー名は除外リスト側で保護する
    { pattern: /^\/orgs\/[^/]+\/teams\/[^/]+\/(edit|edit\/review_assignment|settings\/reminders)$/, selectors: ['p', '.form-checkbox .note'] },
    // リポジトリ作成画面。公開範囲・ハッシュアルゴリズムの説明（p）、README等の説明（.descriptionBox）、
    // トグルのOn/Off、冒頭の説明、必須項目の注記、リポジトリ名の提案文。安定したクラスがない箇所は
    // フォーム内の位置で限定する。入力内容はinputの値なので対象にならない
    {
      pattern: NEW_REPOSITORY_PATH,
      selectors: [
        'p', '.descriptionBox', '[class*="ToggleSwitch-StatusText"]',
        'main form > div > span.fgColor-muted', 'main form > div.text-italic',
        `${localClass('timelineItemBody')} .tmp-mt-1.tmp-mb-3`
      ]
    },
    // リポジトリのインポート画面だけにある、サポート終了の案内（Flash）、公開範囲の説明、
    // インポート元URLの下の案内、作成先の確認文（Organization名を含む文は辞書キーと一致しない）
    {
      pattern: /^\/new\/import$/,
      selectors: [
        '[data-component="Flash"]', '[data-component="FormControl.Caption"]',
        `${localClass('sectionWrapper')} > span`, localClass('InfoMessage')
      ]
    },
    // リポジトリトップの、Marketplaceに公開済みのActionを案内するバナー（「Use this GitHub action with
    // your project」）。見出し・説明・ボタンは固定文言だけなので、バナー全体を許可する。
    // クラス名は「UseActionBanner-module_<hash>_Box」の形式で、ハッシュの前の共通部分で一致させる。部品の名前が
    // 入らない「Box__<hash>」の形式では、Marketplaceへのボタンが入った案内の枠（Flash）で見分ける
    {
      pattern: /^\/[^/]+\/[^/]+(\/tree\/.+)?$/,
      selectors: ['[class*="UseActionBanner-module"]', '[class*="prc-Flash-Flash"]:has(a[href^="/marketplace/actions/"])']
    },
    // リポジトリトップ（コード画面）。ファイル名・コミットメッセージ・説明文・トピック・リリース名・
    // ユーザー名が並ぶ画面なので、ページ全体やサイドバー全体は許可せず、固定文言の要素だけを許可する。
    // クラス名の形式がログイン中かどうかで変わるため、moduleClassか、リンク先などの構造で指定する
    {
      pattern: /^\/[^/]+\/[^/]+(\/tree\/.+)?$/,
      selectors: [
        // リポジトリ名の横の、公開範囲とアーカイブのラベル（「Public」「Private archive」）
        '#repo-title-component > span[class*="prc-Label-Label"]',
        // ブランチ数・タグ数のリンク（数字は<strong>に分かれている）
        '[class*="OverviewContent-module"] > a[href$="/branches"]',
        '[class*="OverviewContent-module"] > a[href$="/tags"]',
        'a[class*="prc-Button-ButtonBase"]:is([href$="/branches"], [href$="/tags"])',
        // 最近pushしたブランチの案内にある「Compare & pull request」ボタン。同じ枠のブランチ名は対象にしない
        '[class*="RecentlyTouchedBranches-module"] > [data-component="LinkButton"]',
        '[class*="prc-Flash-Flash"] [data-component="LinkButton"][href*="/compare/"]',
        // デフォルトブランチとの差の案内と、「Contribute」を開いた中の説明とボタン
        BRANCH_SENTENCE_SELECTOR, '[data-component="ActionMenu.Overlay"] h2 + span > p',
        '[data-component="ActionMenu.Overlay"] :is([data-testid="compare-button"], [data-testid="open-pr-button"])',
        // スクリーンリーダー用の見出し、ファイル一覧の列見出し、ドラッグ中のアップロード案内
        'h2[class*="ScreenReaderHeading-module"]',
        `h2.sr-only${localClass('userSelectNone')}`,
        'table[aria-labelledby="folders-and-files"] thead',
        '.repo-file-upload-slate h2',
        // サイドバーの見出しと、Aboutの下に並ぶ固定のリンク（Readme・Activity・スター数等）
        moduleClass('SidebarSection', 'sectionHeading'),
        `${SIDEBAR_SECTION_SELECTOR} > h3`,
        SIDEBAR_ANCHOR_SELECTOR,
        `${SIDEBAR_SECTION_SELECTOR} > .mt-2 > a[href^="/organizations/"][href*="/settings/audit-log"]`,
        `${SIDEBAR_SECTION_SELECTOR} a[href^="/contact/report-content"]`,
        moduleClass('SidebarAbout', 'insightLinks'),
        moduleClass('SidebarAbout', 'insightStats'),
        // コミット一覧へのリンク（「94 Commits」）と、狭い画面で代わりに出るアイコンのツールチップ。
        // 同じ枠に並ぶ最新のコミットのメッセージ（/commit/…）と作成者は対象にしない
        'a.d-lg-flex[href*="/commits/"]',
        '.d-lg-none > a[href*="/commits/"] + [class*="TooltipV2-Tooltip"]',
        // リリース欄の「+ 29 releases」。リリース名は別のリンク
        '[class*="moreLink"] > a[href$="/releases"]',
        // リリース・パッケージ欄のバッジ、タグ数、空のときの案内、スポンサー欄の案内
        LATEST_RELEASE_LABEL_SELECTOR,
        moduleClass('SidebarReleases', 'tagLabel'),
        moduleClass('SidebarReleases', 'emptyState'),
        moduleClass('SidebarPackages', 'emptyState'),
        moduleClass('SidebarSponsors', 'learnMore'),
        // 説明・ウェブサイト・トピックがどれもないときの案内と、右上のボタン（ピン留め・フォーク・スターのリスト）のツールチップ
        moduleClass('SidebarAbout', 'noDescription'),
        `${moduleClass('SidebarAbout', 'noDescription')} > span`,
        'ul.list-style-none.flex-shrink-0 > li [class*="TooltipV2-Tooltip"]',
        // 空のリポジトリに出るセットアップの案内。コマンド（code）とクローン用のURL（input）は対象にしない
        '[class*="OnboardingPrompts"] :is(h3, p, [class*="prc-Button-ButtonBase"])',
        '[class*="QuickSetupBox"] a[class*="prc-Button-ButtonBase"]',
        moduleClass('QuickSetupBox', 'Title'),
        moduleClass('QuickSetupBox', 'Intro'),
        OR_SEPARATOR_SELECTOR,
        '[class*="QuickSetupBox"] [class*="TooltipV2-Tooltip"]',
        moduleClass('GitCommandsBlock', 'CommandRowHeading'),
        moduleClass('GitCommandsBlock', 'ProTip'),
        `${moduleClass('GitCommandsBlock', 'ProTip')} > span`,
        '[class*="CommandRowBodyWrapper"] > [class*="TooltipV2-Tooltip"]',
        // 「Code」ボタンのメニューにあるクローン方法の説明
        '[class*="CodeDropdownButton"][role="tabpanel"] p',
        `[class*="prc-Overlay-Overlay"] > ${localClass('ActionList')} p`
      ]
    },
    // 自動化関係の画面（/agents/automations、/agents/automation-runs以下）のパターンは、GitHubが
    // 末尾のスラッシュを付けたURLもそのまま表示するため、どれも末尾の「/」の有無を区別しない。
    // リポジトリのエージェント > 自動化（/agents/automations）。ページ見出しと説明、<header>の外にある
    // 「Suggestions」等のセクション見出し、グループ欄の説明、空のときの案内だけを許可する。自動化名・グループ名はユーザーが付けるため、
    // 一覧の行やカードの全体は許可しない（提案カードと作成メニューはbutton・menuのため元から対象）
    {
      pattern: /^\/[^/]+\/[^/]+\/agents\/automations\/?$/,
      selectors: [
        '[class*="prc-PageHeader-Title-"]',
        '[class*="prc-PageHeader-Description-"]',
        `h3${localClass('SectionHeading')}`,
        `header${localClass('AutomationsHeader')} > p`,
        '[class*="prc-Blankslate-Heading-"]'
      ]
    },
    // 自動化の作成画面（/agents/automations/new）。入力欄の値（名前・プロンプト）は翻訳されないため、
    // ラベル・説明・プレースホルダー、トリガー／ツール欄の見出しと説明、空のときの案内、AIクレジット上限欄の
    // 見出しと説明を許可する。選んだトリガーやツールが並ぶ一覧（emptyStateContainer__）の全体は許可しない
    {
      pattern: /^\/[^/]+\/[^/]+\/agents\/automations\/new\/?$/,
      selectors: [
        '[class*="prc-PageHeader-Title-"]',
        '[class*="prc-PageHeader-Description-"]',
        'label',
        'legend',
        '[data-component="FormControl.Caption"]',
        localClass('sectionHeaderContent'),
        localClass('emptyState'),
        localClass('emptyStateFooter'),
        `[role="group"] > span${localClass('label')}`,
        `[role="group"] > p${localClass('subtitle')}`,
        'input[placeholder]',
        'textarea[placeholder]'
      ]
    },
    // 自動化の詳細画面（/agents/automations/<ID>）。指示（プロンプト）は.markdown-bodyで除外済み。
    // 詳細欄の項目名、承認方法の値、カード・セクションの見出し、API実行カードの説明とドキュメントへの
    // リンク、空のときの案内を許可する。トリガーカードの説明には
    // 絞り込み条件などユーザーの設定値が入りうるため、説明はAPI実行のカードに限る。API実行のカードは
    // <summary>のアイコン（octicon-code）で見分ける。カード本体のコマンド表示で判定すると、本体が
    // <summary>より後に描画された場合に、すでに走査済みの<summary>が対象にならないため
    {
      pattern: /^\/[^/]+\/[^/]+\/agents\/automations\/(?!new\/?$)[^/]+\/?$/,
      selectors: [
        `dl${localClass('Rows')} dt`,
        localClass('ApprovalValue'),
        `section${localClass('Card')} h3`,
        `p${localClass('EmptyCaption')}`,
        `${localClass('SummaryCopy')} > ${localClass('Title')}`,
        `summary:has(> svg.octicon-code) ${localClass('SummaryCopy')}`,
        `p${localClass('Intro')}`,
        `details${localClass('Card')} a[href^="https://docs.github.com/"]`,
        `p${localClass('Message')}`,
        '[class*="prc-Blankslate-Heading-"]',
        '[class*="prc-Blankslate-Description-"]'
      ]
    },
    // 自動化の実行履歴（/agents/automation-runs）。見出しと説明、検索欄、空のときの案内を許可する。
    // 「Automation」絞り込みの候補（自動化名）はisAutomationRunsAutomationFilterOptionで保護する
    {
      pattern: /^\/[^/]+\/[^/]+\/agents\/automation-runs\/?$/,
      selectors: [
        '[class*="prc-PageHeader-Title-"]',
        '[class*="prc-PageHeader-Description-"]',
        'label',
        'input[placeholder]',
        '[class*="prc-Blankslate-Heading-"]',
        '[class*="prc-Blankslate-Description-"]'
      ]
    },
    // Issue/PR詳細画面のPrimer Label（会話の「Resolved」、コメントの「Owner」等の状態バッジ）。
    // 素の<span>で実装されているため許可リストに入らない。ユーザーが付けるラベルは
    // prc-Token-IssueLabelという別の部品で、こちらは除外リスト側で保護される
    { pattern: /^\/[^/]+\/[^/]+\/(issues|pull)\/\d+(\/|$)/, selectors: ['[data-component="Label"]'] },
    // 新しいPR画面の上部ヘッダー（スクロール時のミニヘッダー）のツールチップ。状態の説明
    // （「Ready to merge. Workflow approval is still pending. …」）とパネルを開くボタンの説明で、
    // タイトルはmarkdownTitle__で除外済み。ヘッダー外のツールチップ（ブランチ名等）は含めない
    { pattern: /^\/[^/]+\/[^/]+\/pull\/\d+(\/|$)/, selectors: [`${localClass('miniHeaderInner')} [class*="TooltipV2-Tooltip"]`] },
    // PRの差分のツールバー、ファイルツリーの絞り込み、ファイルの見出しのボタンのツールチップ。ツールバーには、PRのタイトルと
    // ブランチ名のツールチップもリンクの後に並ぶので、ボタンの直後のものだけを対象にする。ファイル名の横のツールチップには
    // パスが入ることがあるので、見出しは両端のボタンだけを対象にする。スクロールしたときに上部に出る状態のラベル
    // （「Merged」）と、大きな差分を省略したときの説明も許可する
    {
      pattern: PULL_REQUEST_PATH,
      selectors: [
        `${localClass('toolbar')} button + [class*="TooltipV2-Tooltip"]`, '#diff-file-tree-filter button + [class*="TooltipV2-Tooltip"]',
        `${localClass('diff-file-header')} > .flex-shrink-0 > button + [class*="TooltipV2-Tooltip"]`,
        `${localClass('diff-file-header')} > .flex-justify-end button + [class*="TooltipV2-Tooltip"]`,
        '[data-component="StateLabel"]', `${localClass('gridColumnTemplate')} > .flex-justify-center > span.fgColor-muted`
      ]
    },
    // Organizationのメンバー一覧の、公開範囲（「Private」）とロール（「Owner」）、「Membership via:」。続く枠の中は除外リスト側で保護する
    { pattern: ORG_PEOPLE_PATH, selectors: ['.member-list-item .text-left.color-fg-muted', '.member-list-item .Stack.color-fg-muted'] },
    // 切り替えスイッチの横の「On」「Off」。どの画面でも同じ部品で、中身は固定の語だけ
    { pattern: /^\//, selectors: ['[class*="prc-ToggleSwitch-StatusTextItem"]'] },
    // 新しいPR画面の概要タブ。マージの条件を知らせるカード（「Approval required」等。role="list"の中で
    // 走査対象にならない）の見出しと説明、右サイドバーの空のときの案内（「No deployments yet」）、
    // Copilotのレビュー設定ボタンの読み上げ用ラベル。ほかのタブ（/files等）には適用しない
    {
      pattern: /^\/[^/]+\/[^/]+\/pull\/\d+\/?$/,
      selectors: [
        '[data-testid="for-you-item-title"]',
        '[data-testid="for-you-item-subtext"]',
        `[data-testid="sticky-sidebar"] ${localClass('emptyState')}`,
        `${localClass('effortMenu')} > .sr-only`
      ]
    },
    // 新しいPR画面の状態のカード（CIのチェック・コメント・承認）と、開いたときの一覧。チェック名は除外リスト側で、
    // コメントの本文とユーザー名はリンク先で保護される。タイトルの下と説明欄の「opened」「Created by」、
    // アーティファクト欄が空のときの説明も許可する
    {
      pattern: PULL_REQUEST_PATH,
      selectors: [PULL_STATUS_SELECTOR, PULL_HEADER_SELECTOR, PULL_DESCRIPTION_AUTHOR_SELECTOR, `p${localClass('emptyDescription')}`, `${localClass('body')} > div > .fgColor-muted.text-italic`, `a${localClass('skipLink')}`,
        // 上部のマージの状態、ブランチの更新、説明の編集、コメントの並べ替えのツールチップ。ブランチ名が入るツールチップもあるので、場所を絞る
        ...['actions', 'branchWithButton', 'editMetadata', 'sortNoticeAnchor'].map((name) => `${localClass(name)} > [class*="TooltipV2-Tooltip"]`)]
    },
    // Copilotのレビューコメント下部の注意書き（「Copilot uses AI. Check for mistakes.」）。本文と並ぶ
    // 素の<div>のため個別に許可する。レビューコメントは概要タブとFiles changedタブの両方に出る
    {
      pattern: /^\/[^/]+\/[^/]+\/pull\/\d+(\/|$)/,
      selectors: ['[class*="automatedComment__body"] > .flex-justify-between > .text-small']
    },
    // コミットの横のチェックの状態のツールチップ（「3 successful checks」「pending」）と、一覧を読み込めなかったときの案内
    { pattern: /^\//, selectors: [CHECK_BADGE_TOOLTIP_SELECTOR, CHECK_DIALOG_ERROR_SELECTOR] },
    // 別のタブでのサインイン・サインアウト・アカウント切り替えを知らせる、全ページ共通の警告バナー。
    // 文言は3種類の固定文で、ヘッダーの外（header-wrapper直下）に出るため個別に許可する
    { pattern: /^\//, selectors: ['.js-stale-session-flash'] },
    // 新しいPR画面のマージの状態パネル（?panel=mergeStatus）。各セクションの説明（「Merging can be
    // performed automatically.」等）は固定文言の<p>で、ボタン下の「You can also merge this with the
    // command line.」と、パネル下部の「Still in progress?」「Not planning to merge?」は素の<span>で
    // 実装されている。マージ確認文など、ベースブランチ名を含む<span>は対象にしない
    {
      pattern: /^\/[^/]+\/[^/]+\/pull\/\d+(\/|$)/,
      selectors: [
        `${localClass('mergePartialContainer')} p`,
        '[data-testid="mergebox-border-container"] > div > .d-flex > span.f6',
        `${localClass('mergePartialContainer')} > [data-component="Stack"] > span`,
        // マージボタンの横の「▼」のツールチップ（「Select merge method」）
        '[class*="ButtonGroup-Item"] > [class*="TooltipV2-Tooltip"]'
      ]
    },
    // PRのアーティファクト。概要の一覧と読み込み中・失敗の表示
    {
      pattern: PULL_REQUEST_PATH,
      selectors: [ARTIFACT_ATTRIBUTION_SELECTOR, ARTIFACT_LINK_TEXT_SELECTOR, ARTIFACT_LIST_LINK_SELECTOR, `${localClass('body')} > ${localClass('status')} > span`]
    },
    // 「アーティファクト」タブ。生成元のコミットの説明、プレビューの注意書き、空のときの説明、削除の確認
    {
      pattern: PULL_ARTIFACTS_PATH,
      selectors: [
        `${localClass('FileHeaderActions')} > span`, `span${localClass('Warning')}`, `${localClass('Unavailable')} > span`, `p${localClass('SettingsDescription')}`,
        localClass('emptySearchResultsItem'), '[class*="Blankslate-Description"]', '[class*="Blankslate"] .Link--inTextBlock',
        ARTIFACT_DELETE_SELECTOR, '[role="alertdialog"] [class*="prc-Banner-"]'
      ]
    },
    // 以前の形のPR画面（会話タブ）。履歴の行、見出し、コメント欄の案内とヒント、右の欄の案内。ラベルの名前と
    // ユーザー名は、除外リスト側で保護する
    {
      pattern: PULL_REQUEST_PATH,
      selectors: [
        PULL_EVENT_SELECTOR, PULL_SUMMARY_SELECTOR, PULL_REVIEW_BUTTON_SELECTOR, 'review-thread-collapsible .Label',
        '.CommentBox-placeholder', '#issue-comment-box .text-small.color-fg-muted > span', '.protip',
        '.js-discussion-sidebar-item > .js-issue-labels', '.sidebar-assignee > .d-flex > span', '.sidebar-assignee details-dialog .flash',
        'development-menu form > p', 'development-menu .js-updatable-content > p',
        '.thread-subscription-status .discussion-sidebar-heading', '.thread-subscription-status .reason',
        'action-bar tool-tip', 'reactions-menu > tool-tip', '.sidebar-assignee tool-tip',
        // マージの行の「4 checks passed」
        '.TimelineItem-body .flex-auto > .f6.Details-content--shown'
      ]
    },
    // Issue typesとIssue fieldsの設定画面（個人・Organization、一覧・編集）。<p>は画面の
    // 説明文と「Choose who should be able to see…」等の固定文言だけで、タイプ・フィールドの
    // 説明はinput/textareaの値として表示されることを確認済み
    { pattern: /^(\/organizations\/[^/]+)?\/settings\/issue-(types|fields)(\/|$)/, selectors: ['p'] },
    // リポジトリSettings > General。リポジトリのフルネームが素のテキストとして
    // 出現するが、常に"owner/repo"の複合形か長文中への埋め込みでしか現れず、
    // 単語単位の辞書キーと衝突する実質的なリスクはないため許可する。
    { pattern: /^\/(?!orgs\/)[^/]+\/[^/]+\/settings$/, selectors: ['p'] },
    // リポジトリSettings > Rules（ルールセット作成・編集画面）。各ルールの説明文は
    // <p>ではなくPrimerの[data-component="FormControl.Caption"]という素の<span>で
    // 実装されており、拾うにはこの属性が必須。data-testidと同種の依存だが、
    // Primerの公開コンポーネント仕様の一部でありCSSクラスや内部実装用の
    // testidより変更されにくいと判断し、この画面限定で許可する。
    // 各セクションの見出し（h2）の直後の説明（「Which rules should be applied?」等）と、ルールセット名の
    // 横の状態バッジ（「Disabled」等）も素の<span>なので許可する。ルールセット名は対象にしない
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/rules\/(new|\d+)$/,
      selectors: [
        '[data-component="FormControl.Caption"]',
        '.d-flex:has(> h2) + span.fgColor-muted',
        localClass('RulesetLabel')
      ]
    },
    // リポジトリSettingsの、空のときの案内とページ冒頭の説明。いずれも固定文言で、ユーザーが付けた名前は入らない。
    // プルリクエスト・Actionsのポリシー（ポリシー名は別の要素のリンク）
    { pattern: /^\/[^/]+\/[^/]+\/settings\/(pull-requests|actions\/rules)$/, selectors: ['p.color-fg-muted'] },
    { pattern: /^\/[^/]+\/[^/]+\/settings\/(actions\/)?rules\/insights$/, selectors: ['h1 + span.color-fg-muted'] },
    // ルールセットのダッシュボード。絞り込みの問題の見出し、グラフの説明とボタンのツールチップ、評価の件数の見出しと単位。
    // 実行者の名前が入るグラフの中と、絞り込みの条件は対象にしない
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/rules\/dashboard$/,
      selectors: [
        '[class*="BannerTitle"] > span', '[class*="ChartCardDescriptionText"]', '[class*="ChartCardActionsContainer"] > [class*="TooltipV2-Tooltip"]',
        `${localClass('MetricCard')} > ${localClass('Title')}`, `${localClass('MetricCard')} ${localClass('TimeSpan')}`
      ]
    },
    // リポジトリのカスタムプロパティの値の設定。冒頭の説明。プロパティの行は除外リスト側で保護する
    { pattern: /^\/[^/]+\/[^/]+\/settings\/custom-properties$/, selectors: [`p${localClass('subtitleText')}`] },
    // ルールセットをすすめる案内、保護されたタグの案内の見出し
    { pattern: /^\/[^/]+\/[^/]+\/settings\/branches$/, selectors: ['.BannerDescription'] },
    { pattern: /^\/[^/]+\/[^/]+\/settings\/tag_protection$/, selectors: [localClass('titleText')] },
    // OIDCのページの説明、サブジェクトクレームの見出し・説明・コピーボタンのツールチップ。プレフィックスの値はcode
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/actions\/oidc-configuration$/,
      selectors: [localClass('subtitleText'), localClass('snippetLabel'), localClass('snippetCaption'), `${localClass('snippetRow')} [class*="TooltipV2-Tooltip"]`, '#custom-property-inclusions']
    },
    // デプロイキーをOrganizationが無効にしているときの、追加ボタンの代わりの表示
    { pattern: DEPLOY_KEYS_PATH, selectors: [DEPLOY_KEYS_DISABLED_SELECTOR] },
    // Webhookの一覧の、対象のイベント（「all events」）。Payload URLは別の要素
    { pattern: /^\/[^/]+\/[^/]+\/settings\/hooks$/, selectors: ['em.description > span'] },
    { pattern: /^\/[^/]+\/[^/]+\/settings\/codespaces$/, selectors: ['.Box-body.text-center p'] },
    // シークレットと変数が1つもないときの案内
    { pattern: /^\/[^/]+\/[^/]+\/settings\/(secrets|variables)\/[a-z]+$/, selectors: ['p', localClass('emptyMessage')] },
    { pattern: /^\/[^/]+\/[^/]+\/settings\/installations$/, selectors: ['.Subhead-description', REPOSITORY_APP_DEVELOPER_SELECTOR] },
    // 依存関係グラフなどを一緒に有効にすることの確認と、ランナーの種類の変更ボタンのツールチップ
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/security_analysis$/,
      selectors: ['dialog[id^="vulnerability-"] .Overlay-body', 'dependabot-runner-settings tool-tip']
    },
    // ルールセットの一覧。1つもないときの説明、各行のルールと対象の件数（「5 branch rules • targeting 1 branch」）、
    // メニューボタンのツールチップ。ルールセット名は別の要素（リンク）にあり、対象にしない
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/rules$/,
      selectors: ['p.color-fg-muted', '.d-flex.my-2 > div.color-fg-muted', 'li.Box-row .text-small.color-fg-muted > span', 'li.Box-row button + [class*="TooltipV2-Tooltip"]']
    },
    // ルールセット作成画面の見出し（「New branch ruleset」等）。編集画面では同じ位置に
    // ルールセット名が入るため、作成画面だけで許可する
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/rules\/new$/,
      selectors: [`${localClass('RulesetPageHeader')} .h1-override-shared-component > span`]
    },
    // Wikiのトップページ（/wiki自体、個別ページの/wiki/Xは対象外）。ページが
    // 1つもない場合の案内文のみを想定しており、実際のWiki本文は.markdown-body
    // 側で常に保護されるため安全。
    { pattern: /^\/[^/]+\/[^/]+\/wiki$/, selectors: ['p'] },
    // リポジトリSettings > Actions（一般設定）。フォーク許可等の一部説明文には
    // オーナー名が埋め込まれるが、それらは辞書キーと衝突しない完全な単語単位では
    // ないため許可する
    // Actions permissions等のラジオボタン・チェックボックスの説明文は<span class="FormControl-caption">
    // 保持期間・容量の入力欄の横の単位（「days」「GB」）は<retention-form>等の中の素の<span>
    // Organizationでは、Enterpriseが決めた上限の説明がReact製のFormControl.Captionで表示される
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/actions$/,
      selectors: ['p', 'p > span', '.FormControl-caption', '.form-group > .d-flex > span', '[class*="FormControl-Caption"]']
    },
    // OrganizationのActionsの設定。選択メニューの項目の説明と、カスタムイメージの入力欄の単位（「versions」「days」）
    {
      pattern: /^\/organizations\/[^/]+\/settings\/actions$/,
      selectors: ['.SelectMenu-item .color-fg-muted', '.SelectMenu-item .text-bold', '.SelectMenu-item > span', 'summary .Button-label > span', `${localClass('inputRow')} > span`, 'p > span']
    },
    // Actions > Runners（リポジトリ・Organization）。冒頭の説明、追加メニューの説明、一覧の見出し、GitHubホステッドランナーの行。
    // セルフホストランナーの行には、ユーザーが付けた名前とラベルが入るので、行全体は対象にしない
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/actions\/runners$/,
      selectors: [
        '.Subhead-description', '[id^="runner-creation-menu"] .ActionListItem-label', '[id^="runner-creation-menu"] .ActionListItem-description', '#runner-list > .Box-header > span',
        '#github-hosted-runners > a', '#github-hosted-runners + .color-fg-muted', '#runner-list li:has(#github-hosted-runners) > .col-1 > span'
      ]
    },
    // OrganizationのActions > Runner groups。説明、一覧の見出し、行のラベルと対象のリポジトリの説明、削除の確認。
    // グループ名はリンク先のURLで除外する
    {
      pattern: RUNNER_GROUPS_PATH,
      selectors: ['p', RUNNER_GROUPS_HEADER_SELECTOR, '.Box-row .Label', '.Box-row .text-small.color-fg-muted', '.Box-row summary.dropdown-item']
    },
    // ランナーグループの作成と詳細。見出しのグループ名は除外リスト側で、ランナー名はリンク先のURLで保護する
    {
      pattern: RUNNER_GROUP_PATH,
      selectors: [
        'p', 'form.flex-column > .f3', 'form.flex-column > span.color-fg-muted', 'form.flex-column .Box-row .color-fg-muted', 'form.flex-column .select-menu-item-text > span',
        '.js-runner-group-targets-count .color-fg-muted > span', '.js-runner-group-targets-count [class*="TooltipV2-Tooltip"]', 'form.flex-column details-dialog label', '.Box-footer .text-small.color-fg-muted',
        RUNNER_GROUP_COUNT_SELECTOR, `${RUNNER_GROUP_COUNT_SELECTOR} > span`,
        '[id^="runner-creation-menu"] .ActionListItem-label', '[id^="runner-creation-menu"] .ActionListItem-description'
      ]
    },
    // OrganizationのActions > Caches（件数）と、Actionsポリシーの一覧（件数）
    { pattern: /^\/organizations\/[^/]+\/settings\/actions\/caches$/, selectors: ['.table-list-header-toggle > strong'] },
    { pattern: /^\/[^/]+\/[^/]+\/settings\/actions\/rules$/, selectors: ['span.text-small.color-fg-muted > span'] },
    // ルールとActionsポリシーのインサイトで、一致する評価がないときの案内
    { pattern: /^\/[^/]+\/[^/]+\/settings\/(actions\/)?rules\/insights$/, selectors: ['.blankslate p', '.FormControl-label'] },
    // リポジトリSettings > General。ラベル（「Preview」）と、公開範囲の現在の状態
    // 公開範囲の変更と削除の確認ダイアログに出る、スターとウォッチしている人の数
    {
      pattern: /^\/[^/]+\/[^/]+\/settings$/,
      selectors: [
        '#options_bucket .Label', '#options_bucket .Box-row > .flex-auto > .mb-0',
        ':is([id^="visibility-menu-dialog"], #repo-delete-menu-dialog) .text-center > div.mt-2',
        // アーカイブとブランチ保護の無効化の確認ダイアログの箇条書き、マージ方法の警告、ボタンのツールチップ。
        // ブランチの選択などに使う一覧（ActionList）は対象にしない
        'dialog ul[class*="ml-"]:not([role]) > li', 'dialog ul[class*="ml-"]:not([role]) > li > span', '.js-select-one-warning', '.js-no-merge-commit-warning', '#options_bucket tool-tip',
        // 公開範囲の変更と削除の確認ダイアログで、次の段階に出る影響の一覧と警告
        ':is(.repository-visibility-change-warning, .repository-delete-warning) > .TimelineItem-body', '#repo-delete-warning-container > .flash',
        '[id^="repo-visibility-warning-"] > .flash', VISIBILITY_COUNT_SELECTOR,
        // アーカイブ済みのリポジトリの、設定の大半が隠れているという案内
        '#options_bucket > p',
        // ソーシャルプレビューの画像をアップロードしているときの表示とエラー
        '.avatar-upload > .upload-state'
      ]
    },
    // リポジトリの移譲（/transfer）。移譲先のOrganization名はPATTERN_EXTRA_EXCLUDE_SELECTORで除外する
    {
      pattern: /^\/[^/]+\/[^/]+\/transfer$/,
      selectors: [
        'form h1', 'form > div > .fgColor-muted', 'form > .text-italic', 'section > [class*="Flash"]', localClass('inlineBlockText'),
        '[class*="GroupLabelChildren"]', '[class*="CheckboxOrRadioGroup"] > [class*="InternalVisuallyHidden"]', 'label > p', 'label [class*="RequiredText"] > span',
        // 移譲先での名前が使えるかの確認結果（「<名前> is available.」）
        '[class*="ValidationText"]'
      ]
    },
    // リポジトリSettings > Collaborators。公開範囲と直接のアクセス権の説明。名前が並ぶ一覧は別の要素
    {
      pattern: ACCESS_PATH,
      selectors: [
        '.gap-3 span.flex-1.color-fg-muted', '.border.color-border-muted span.flex-auto.f5', '.border.color-border-muted p.f6.color-fg-muted', ACCESS_BASE_ROLE_SELECTOR,
        '#panel-organization-access-tab > .d-flex > span', '#repository-access-table > .Box > .sr-only', '#repository-access-table .border-top p',
        '#repository-access-table a[id^="mixed-role"] > span', ACCESS_MEMBER_SELECTOR, '.col-lg-8 > p.color-fg-muted',
        // ダイアログの中の説明（削除の確認、ロールの選択欄、追加する候補の「すでにアクセスできます」）と、種類の絞り込みの見出し
        '.remove-button-container details-dialog p', 'dialog[id^="permission-select"] :is(p, .h5, span.f6)',
        '[id^="add-access-dialog"] .ActionListItem-description', '.SelectMenu-title'
      ]
    },
    // Actionsの実行一覧。アンケートの案内と、見出しの下の説明（ワークフロー別の画面ではファイル名なので対象外）
    {
      pattern: /^\/[^/]+\/[^/]+\/actions$/,
      selectors: ['#actions-survey .BannerDescription', '[class*="prc-PageHeader-Description"] > span']
    },
    // イシュー・PRの一覧が0件のときの案内と、一覧の下のヒント
    { pattern: /^\/[^/]+\/[^/]+\/(issues|pulls)$/, selectors: ['p.Blankslate-Description', '#issues-index-tip'] },
    // イシュー一覧の検索欄の横のボタンのツールチップ（「View options」）
    { pattern: /^\/[^/]+\/[^/]+\/issues$/, selectors: [`${moduleClass('IssuesIndexSearch', 'FilterRow')} > [class*="TooltipV2-Tooltip"]`] },
    // イシュー・PRの一覧（リポジトリ・グローバル）の、選択中の件数を読み上げる文（「0 issues of 25 selected」）
    {
      pattern: ISSUE_LIST_PATH,
      selectors: ['[id$="-list-view-select-all-container"] > p.sr-only', LIST_ROW_WORD_SELECTOR, LIST_ROW_REASON_SELECTOR]
    },
    // ディスカッションの一覧の各行、検索欄とピン留めの読み上げ用の見出し、カテゴリのボタンのツールチップ、
    // ラベルの絞り込みの案内、0件のときの案内。タイトルとユーザー名はリンクの判定で保護される
    {
      pattern: DISCUSSION_LIST_PATH,
      selectors: [
        DISCUSSION_ROW_SELECTOR, 'label.sr-only', 'h2.sr-only', '[class*="PageHeader-LeadingAction"] > [class*="TooltipV2-Tooltip"]',
        `${localClass('Content')} > [class*="TooltipV2-Tooltip"]`, '.SelectPanel-emptyPanel > h2', '.Overlay-footer > p', '.blankslate > :is(h3, p)'
      ]
    },
    // マイルストーンの一覧。進み具合（「100% complete」「0 open」「2 closed」）、クローズ済みのイシューの数、
    // 期限を過ぎた日数。マイルストーンの名前と説明は別の要素にあり、対象にしない
    {
      pattern: /^\/[^/]+\/[^/]+\/milestones$/,
      selectors: [MILESTONE_PROGRESS_SELECTOR, `${localClass('milestoneIssueCount')} > span`, `${localClass('overDue')} > span`, `${localClass('milestoneData')} > span`]
    },
    // マイルストーンの詳細。状態、期日、クローズ・更新の日時、進み具合、オープン・クローズの切り替え、一覧が空のときの説明。
    // マイルストーンの名前（h1）は除外リスト側で保護され、説明は対象にしない
    {
      pattern: MILESTONE_PATH,
      selectors: [
        '[data-testid="milestone-status"] > [class*="StateLabel"]', `${localClass('milestoneData')} > span`, `${localClass('milestoneDataContainer')} > span`,
        `${localClass('overDue')} > span`, MILESTONE_PROGRESS_SELECTOR, `${localClass('stateFilters')} ${localClass('title')}`, 'p.Blankslate-Description'
      ]
    },
    // 保存済みのビューの一覧の、「プライベート」「共有」の開閉ボタンのツールチップ
    { pattern: /^\/[^/]+\/[^/]+\/issues\/views$/, selectors: [`${moduleClass('RepositoryViews', 'sectionTitleGroup')} > [class*="TooltipV2-Tooltip"]`] },
    // 狭い画面で出る、サイドバーを開くボタンと、マイルストーンの詳細の「…」のツールチップ
    { pattern: /^\/[^/]+\/[^/]+\/(issues|milestones?|labels)(\/|$)/, selectors: ['[class*="PageHeader-LeadingAction"] > [class*="TooltipV2-Tooltip"]'] },
    { pattern: MILESTONE_PATH, selectors: ['[class*="HiddenAboveNarrow"] > [class*="TooltipV2-Tooltip"]'] },
    // マイルストーンの作成画面の説明
    { pattern: /^\/[^/]+\/[^/]+\/milestones\/new$/, selectors: ['[class*="milestonePageDescription"]'] },
    // マイルストーンが1つもないときの説明
    { pattern: /^\/[^/]+\/[^/]+\/milestones$/, selectors: ['p.Blankslate-Description'] },
    // リリース・タグの一覧が空のときの説明。検索語が入る文（「There are no releases containing …」）は辞書にない
    { pattern: /^\/[^/]+\/[^/]+\/(releases|tags)\/?$/, selectors: ['.blankslate > p'] },
    // PRの変更ファイル。確認済みのファイルの数（画面の表示と読み上げ用の文）と、ファイルごとの変更行数の
    // 読み上げ用の文。ファイル名とコードは対象にしない
    {
      pattern: /^\/[^/]+\/[^/]+\/pull\/\d+\/(files|changes)(\/|$)/,
      selectors: [
        localClass('ProgressContainer'), `${localClass('file-controls')} .sr-only`,
        `${localClass('diff-file-header')} ${localClass('hide-on-mobile')} .sr-only`
      ]
    },
    // リリースの一覧と詳細の、リアクションした人数（「45 people reacted」）
    {
      pattern: /^\/[^/]+\/[^/]+\/releases(\/tag\/.+)?\/?$/,
      selectors: ['.js-reactions-container > .color-fg-muted']
    },
    // Organizationのリポジトリ一覧。フォーク・スター・イシュー・PRの件数のツールチップ
    {
      pattern: /^\/orgs\/[^/]+\/repositories$/,
      selectors: [`${localClass('LabelsContainer')} > [class*="TooltipV2-Tooltip"]`]
    },
    // Organizationのチーム一覧。子チームの数（リンクではない素のテキスト）。チーム名は別のセルにある
    {
      pattern: /^\/orgs\/[^/]+\/teams$/,
      selectors: ['.js-team-row .team-buttons span.mr-2', '.js-team-row .d-sm-none']
    },
    // プロフィールのフォロワー数・フォロー数のリンク。名前・自己紹介・ステータスは対象にしない
    { pattern: /^\/[^/]+\/?$/, selectors: [PROFILE_FOLLOW_SELECTOR] },
    // ブランチ一覧の表の見出し。ブランチ名は表の本体（td）にある
    { pattern: /^\/[^/]+\/[^/]+\/branches(\/(yours|active|stale|all))?$/, selectors: ['thead th'] },
    // 依存関係グラフ。確認日時・合計・推移的依存のラベルと案内。パッケージ名・パス・ライセンスの行は対象外
    {
      pattern: /^\/[^/]+\/[^/]+\/network\/(dependencies|dependents)$/,
      selectors: [
        '#dependencies > .tmp-mb-3', '#dependencies .Box-header > .flex-items-center', '#dependencies .Box-row .Label',
        '#dependencies .Popover-message p', '#dependencies .ml-2.color-fg-muted', 'p.blankslate-description',
        // 依存元の一覧の見出し（「Repositories that depend on <パッケージ名>」）。パッケージ名は除外セレクターで保護する
        '#dependents > p[role="status"]'
      ]
    },
    // Dependabotアラートの一覧。確認日時、0件のときの案内、一覧の下のヒント
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/dependabot$/,
      selectors: ['[class*="prc-PageHeader-Description"] p', 'p.Blankslate-Description', 'p.text-center.color-fg-muted']
    },
    // プルリクエストのダッシュボード（/pulls/inboxなど）。サイドバーのビューの欄、各セクションの見出しのツールチップと
    // 説明のポップオーバー、該当するものがないときの案内。クエリはcode要素にあり、対象にならない
    {
      pattern: /^\/pulls(\/|$)/,
      selectors: [
        `p${localClass('emptyState')}`, `${localClass('headerRow')} > [class*="TooltipV2-Tooltip"]`, `${localClass('sectionHeader')} > [class*="TooltipV2-Tooltip"]`,
        `${localClass('content')} > p${localClass('description')}`, localClass('queryLabel'), `${localClass('queryRow')} > [class*="TooltipV2-Tooltip"]`,
        '[class*="prc-Blankslate-Blankslate"] > *', '[class*="FormControl-ControlVerticalLayout"] > [class*="TooltipV2-Tooltip"]'
      ]
    },
    // Actionsのメトリクス（使用状況・パフォーマンス）。対象期間と、合計のカードの説明、ボタンのツールチップ
    {
      pattern: /^\/[^/]+\/[^/]+\/actions\/metrics\/(usage|performance)$/,
      selectors: ['[class*="PageHeader-Description"] > span', `${localClass('DataCard')} > p`, '[class*="TooltipV2-Tooltip"]', 'thead th']
    },
    // コードスキャンの一覧。各行の状態と検出元、選択中の件数、一覧の下のヒント
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/code-scanning$/,
      selectors: [
        CODE_SCANNING_ROW_SELECTOR, CODE_SCANNING_SELECTED_SELECTOR, '.js-scanning-alert-bulk-actions tool-tip', '.js-alert-list tool-tip', '.js-alert-list .Label', '.protip',
        // 深刻度の絞り込みは項目が多く、メニュー全体としては走査されない（translateElementの件数上限）ので、見出しを直接指定する
        '.ActionList-sectionDivider-title'
      ]
    },
    // コードスキャンのアラートの詳細。状態、自動修正の案内、検出・修正の履歴、サイドバー。検出内容とルールの説明は対象外
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/code-scanning\/\d+$/,
      selectors: [
        '[class*="StateLabel"]', '.fgColor-muted:has(> .branch-name)', '.js-suggested-fix-partial p.m-0', '.lh-default > .Label',
        '.code-scanning-timeline span.text-bold', '.code-scanning-timeline .TimelineItem-body > div', localClass('MetadataSidebarContent')
      ]
    },
    // コミュニティのグラフ。各グラフの説明と、読み込み中・データがないとき・エラーの案内
    { pattern: /^\/[^/]+\/[^/]+\/graphs\/community$/, selectors: ['.Subhead-description', '.graph-canvas p'] },
    // コミュニティ標準。上下の案内と、一覧の各行の項目名・説明・リンク
    {
      pattern: COMMUNITY_STANDARDS_PATH,
      selectors: ['p', 'li.Box-row span', 'li.Box-row > .flex-auto:not(.d-flex)', 'li.Box-row a'].map((selector) => `${COMMUNITY_CHECKLIST_SELECTOR} ${selector}`)
    },
    // インサイトのグラフ。グラフの右上のボタンと、サイドバーを開くボタンのツールチップ
    {
      pattern: /^\/[^/]+\/[^/]+\/(pulse|community|network|forks|actions\/metrics\/(usage|performance)|graphs\/(code-frequency|commit-activity|community|contributors|traffic))$/,
      selectors: [
        '[class*="ChartCardActionsContainer"] > [class*="TooltipV2-Tooltip"]',
        '[class*="PageHeader-LeadingAction"] > [class*="TooltipV2-Tooltip"]', `${localClass('ContentBody')} > [class*="TooltipV2-Tooltip"]`
      ]
    },
    // パルス。アクティブなプルリクエスト・イシューの件数、要約の文、一覧の各行の「#1 merged yesterday」。
    // プルリクエスト・イシュー・リリースのタイトルは段落の外にあり、リンク先で保護する
    { pattern: /^\/[^/]+\/[^/]+\/pulse$/, selectors: ['li.Box-row > .col-12 > .mt-2', `p${localClass('text')}`, 'li p.color-fg-muted.text-small', `section > p${localClass('description')}`] },
    // ネットワーク。グラフの上の説明と、グラフのメニューのツールチップ、スクリーンリーダー用の案内
    { pattern: /^\/[^/]+\/[^/]+\/network$/, selectors: ['p.info', 'react-partial [class*="TooltipV2-Tooltip"]', 'react-partial [class*="VisuallyHidden"]'] },
    // フォークの一覧。見出し、絞り込みのメニュー、作成・更新の日時、フォークがないときの案内。
    // オーナー名とリポジトリ名は見出し（h3）のリンクにあり、対象に含めない
    {
      pattern: /^\/[^/]+\/[^/]+\/forks$/,
      selectors: [
        '#repos-insights-page-heading', '[class*="PageHeader-Title"]', 'a.Link.color-fg-muted[href$="/network/members"]',
        '.SelectMenu-footer', '.tmp-mr-4.f6 > span', '.blankslate-heading', 'p.blankslate-description'
      ]
    },
    // コード頻度・コミット・コントリビューター。グラフの上の説明と、見出しの下の文（リポジトリ名・ブランチ名を含む）
    {
      pattern: /^\/[^/]+\/[^/]+\/graphs\/(code-frequency|commit-activity|contributors)$/,
      selectors: ['[class*="ChartCardDescriptionText"]', '[class*="PageHeader-Description"]']
    },
    // トラフィック。グラフの上の合計と表の見出し。中央の列の「Views」は、辞書の「Views」が
    // Projectsのビューの訳なので（表示回数とは別の語になる言語がある）、両端の列だけを対象にする
    {
      pattern: /^\/[^/]+\/[^/]+\/graphs\/traffic$/,
      selectors: ['[class*="ChartCardDescriptionText"]', 'thead th:first-child', 'thead th:last-child']
    },
    // パッケージ設定（/users/<user>/packages/<type>/<name>/settings）。ソースリポジトリや
    // アクセス管理・削除の説明文がpで表示される
    { pattern: /^\/(users|orgs)\/[^/]+\/packages\/[^/]+\/[^/]+\/settings$/, selectors: ['p'] },
    // Projectsの設定画面。設定カード（コピー・公開範囲・クローズ・削除。固定の文言だけが並ぶ）・
    // フォームの説明文・「Make a copy」ダイアログの本文。
    // ダイアログ内のオーナー選択にはユーザー名が並ぶため、固定の説明に使う素のliに限る
    // （pは既定の除外リストに入っているため、pを許可するにはセレクター'p'そのものを指定する）
    {
      pattern: PROJECT_SETTINGS_PATH,
      selectors: ['p', localClass('ProjectSettingsCard'), '[class*="FormControl-Caption"]', PROJECT_COPY_LIST_ITEM]
    },
    // リポジトリSettings > Pages
    { pattern: /^\/[^/]+\/[^/]+\/settings\/pages$/, selectors: ['p'] },
    // リポジトリSettings > モデレーション > インタラクション制限。説明文（p）のほか、アカウント設定への案内、
    // 各制限で対象になるユーザーの種類（New users等）、除外ルール・除外リストの説明と空のときの案内、
    // 上限の入力欄のスクリーンリーダー用の案内（.sr-only）が
    // 素の要素で表示される。除外リストに追加したユーザーの行はPATTERN_EXTRA_EXCLUDE_SELECTORで保護する
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/interaction_limits$/,
      selectors: [
        'p',
        '.Layout-main .Box-header.text-bold',
        '.Box-row .pr-2 > .d-flex > span',
        '.Subhead-description',
        '.pr-cap-toggler .sr-only',
        '.org-pr-cap-toggler .sr-only',
        '.pr-cap-select-all-text',
        '.pr-cap-bypass-list > .Box-row.text-center'
      ]
    },
    // リポジトリSettings > モデレーション > コードレビューの制限。説明文だけがpで表示される
    { pattern: /^\/[^/]+\/[^/]+\/settings\/code_review_limits$/, selectors: ['p'] },
    // リポジトリSettings > Webhook（作成・編集画面。同じパスの?tab=deliveriesも含む）。
    // OrganizationのWebhook（/organizations/<org>/settings/hooks/…）も同じ
    // 2セグメント構成で同じフォームが使われるため、このパターンでまとめて扱う。
    // 「個別にイベントを選択する」で表示される各イベントの説明文が
    // label内のspan.note > pに入っており、pを許可しないと訳されない。
    // Payload URLを含む削除確認文もpだが、URL入りで辞書キーと完全一致しえず、
    // Deliveriesタブのペイロード本体はpre（常に除外）で表示されるため許可できる。
    // 配信詳細の「Redeliver」は<button>ではなくPrimerのbtnクラスを当てた<summary>で
    // 実装されているため個別に許可する（配信一覧の行のsummaryにはbtnクラスがなく、
    // GUIDやイベント名のスラッグは対象外のまま）。
    // 「Active」の説明は.FormControl-caption、SSL検証を無効にする確認の本文は、roleのない
    // <dialog>の.Overlay-bodyに素のテキストで入っている
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/hooks\/(new|\d+)$/,
      selectors: ['p', 'summary.btn', '.FormControl-caption', '.Overlay-body']
    },
    // リポジトリSettings > 高度なセキュリティ
    { pattern: /^\/[^/]+\/[^/]+\/settings\/security_analysis$/, selectors: ['p'] },
    // リポジトリのSecurity概要（/<owner>/<repo>/security）。各機能の名前・状態・説明が
    // ul.Box--responsive直下のli.Box-row内の素の<span>で表示される。同じページのアドバイザリー一覧も
    // .Box-rowだが、重大度のラベルなどが一部だけ訳されないよう機能一覧の行に限る
    // 一覧の下の、GitHub Advisory Databaseへの案内も許可する
    {
      pattern: /^\/[^/]+\/[^/]+\/security$/,
      selectors: ['ul.Box--responsive > li.Box-row', '#repo-content-pjax-container .text-small.color-fg-muted:has(> strong + a)']
    },
    // スポンサーシップログ（個人とOrganization）の、見出しの下の説明、記録がないときの案内、ダッシュボードへの案内
    {
      pattern: /^(\/organizations\/[^/]+)?\/settings\/sponsors-log$/,
      selectors: ['.Subhead-description', 'p.blankslate-description', 'p.border-top']
    },
    // Organization Settings > Billing > Payment information。説明文・空のときの表示が安定したクラスのない<p>で
    // 表示されるためpを許可する。請求先の氏名・住所の一覧は除外リスト側で保護する
    {
      pattern: /^\/organizations\/[^/]+\/settings\/billing\/payment_information$/,
      selectors: ['p', '.flash', '.FormControl-caption', '.Box-header .Box-title', 'span.Box-row']
    },
    // Security Advisoriesの一覧。ページの説明文（div.Subhead-description）だけを許可する。
    // 一覧の各行はアドバイザリーのタイトル（ユーザーが入力）なので対象にしない
    { pattern: /^\/[^/]+\/[^/]+\/security\/advisories$/, selectors: ['.Subhead-description'] },
    // セキュリティアドバイザリーの作成フォーム。説明文（p・Subhead-description）、CVSSスコアの表示部、
    // 計算機の見出し、本文のエラー、サイドバーの見出し。入力欄の値は対象にならない
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/advisories\/new$/,
      selectors: [
        'p', '.Subhead-description', 'severity-score', 'severity-selection-next summary',
        '.comment-form-error', '.discussion-sidebar-item > .text-bold',
        // Summary・Details等の各入力欄の固定の説明文（GitHubがdiv#description-<項目>.markdown-body.noteで表示する）
        '.form-group-header > .markdown-body.note[id^="description-"]'
      ]
    },
    // 新しいディスカッションの作成画面（/discussions/new?category=…）。カテゴリのカードで、
    // 回答を受け付けるカテゴリに付く「Answers enabled」（緑の太字のspan）と、右サイドバーの
    // 「Helpful resources」の見出しだけを許可する。同じカードのカテゴリ名（.Truncate-text）と
    // 説明（.wb-break-word）は管理者が付けるため対象にしない。サイドバーのラベル選択の
    // 見出し（summary.text-bold）はフォームの中にあり、直下の子に限ることで当たらない
    {
      pattern: /^\/[^/]+\/[^/]+\/discussions\/new$/,
      selectors: ['.text-bold.color-fg-success', '.discussion-sidebar-item > .text-bold']
    },
    // ディスカッション詳細。本文・コメントは.markdown-body、タイトルとユーザー名はリンク・hovercardの判定で保護される
    {
      pattern: /^\/[^/]+\/[^/]+\/discussions\/\d+$/,
      selectors: [
        // ヘッダー（回答の状態、「… asked this question in …」）と、スクロール時の追従ヘッダーの件数
        '.State', '#partial-discussion-header .color-fg-muted.my-1', '.sticky-header-container .meta',
        // コメント・返信の件数と新着の表示、回答した人・回答を選んだ人の表示
        '#discussion-comment-count', '.f6 > .color-fg-muted.no-wrap', '.f6 > .Label--info',
        '.color-bg-success span.color-fg-success', '.mt-2.color-fg-success > span',
        // 入力欄の案内と添付・投稿のエラー、行動規範などへの案内
        '.CommentBox-placeholder', '.file-attachment-errors p', '.comment-form-error',
        '.discussion-timeline-actions .text-small > span',
        // 本文が空のときのプレビュー（「Nothing to preview」）。同じ場所にユーザーが書いた本文のプレビューも
        // 表示されるが、そちらの<p>には必ずdirが付くため、dirのない<p>だけの場合に限る
        '.markdown-body.js-preview-body:has(> p:only-child:not([dir]))', '.js-preview-body > p:only-child:not([dir])',
        // コメントした人の立場のラベル（「Maintainer」等）。title属性の説明も訳す（translateElementを参照）
        ROLE_LABEL_SELECTOR,
        // 右サイドバーの「None yet」、参加者数、通知の見出しと理由、イベント
        '.js-discussion-sidebar-item > .d-flex.flex-wrap', '.participation .discussion-sidebar-heading',
        '.thread-subscription-status .discussion-sidebar-heading', '.thread-subscription-status .reason',
        '.discussion-event-wrapper .TimelineItem-body',
        // 右サイドバーから開くダイアログの説明文。カテゴリへのピン留めのダイアログの説明は、カテゴリ名を含むため対象にしない
        'discussion-spotlight-preview p.note', '#discussion-create-spotlight p.note', '#discussion-destroy-spotlight p',
        '#discussion-transfer-conversation form > div > p',
        '#discussion-lock-conversation :is(p, li)', '#delete-discussion p',
        // 書式ツールバー・メニュー・投票・リアクションの各ボタンのツールチップ。ラベルの説明などの
        // ユーザーが付けた内容も同じ<tool-tip>に入るため、場所を限る
        'action-bar tool-tip', 'comment-actions-container tool-tip', '.discussion-vote-form tool-tip', 'reactions-menu > tool-tip'
      ]
    },
    // 通知の受信トレイ。通知の行（.notifications-list-item）のタイトルとリポジトリ名は対象にしない。
    // 見出しは空のときの案内、受信トレイの整理の案内、サイドバーの見出しなど
    {
      pattern: /^\/notifications\/?$/,
      selectors: [
        ...['h1', 'h2', 'h3', 'h4', 'p'].map((tag) => `#js-repo-pjax-container ${tag}:not(.notifications-list-item *)`),
        '.js-notifications-list-protip .ml-1', '#notifications-search-input-label', '.js-select-all-text',
        // 検索欄の案内と、行にカーソルを当てると出るボタン（完了・購読解除・保存等）のツールチップ
        '.QueryBuilder-Input[placeholder]', '.notifications-list-item > tool-tip',
        NOTIFICATION_REASON_SELECTOR
      ]
    },
    // ファイルの編集・新規作成画面。編集中の内容・ファイル名・ブランチ名は対象にせず、右上のボタン、
    // 書き込み権限がないときの案内、インデントと折り返しの選択肢、エディターの下の案内だけを許可する
    {
      pattern: /^\/[^/]+\/[^/]+\/(edit|new)\/.+/,
      selectors: [
        '[class*="BlobEditor-module"][class*="_Button"]', '[class*="_Flash"][aria-live="polite"]',
        '[class*="BlobEditHeader-module"] select option', '#focus-trap-help-panel', 'label.drag-and-drop span.default'
      ]
    },
    // ファイルの表示・編集画面の左に出るファイルツリーの見出し（「Files」）と、右に出るアウトラインの題名と、開閉のツールチップ
    {
      pattern: /^\/[^/]+\/[^/]+\/(blob|tree|edit|new)\/.+/,
      selectors: [
        `h2${moduleClass('CodeViewFileTreeLayout', 'heading')}`,
        'h3#outline-id', '#outline-id ~ [class*="TooltipV2-Tooltip"]', 'button[class*="TableOfContents-module"] + [class*="TooltipV2-Tooltip"]'
      ]
    },
    // イシュー詳細の右上にあるアクティビティのボタン（時計のアイコン）のツールチップ。ラベルの説明も
    // 同じ部品のツールチップに入るため、ボタンのアイコンで見分ける
    {
      pattern: /^\/[^/]+\/[^/]+\/issues\/\d+\/?$/,
      selectors: ['button:has(.octicon-history) + [class*="TooltipV2-Tooltip"]']
    },
    // イシュー詳細の本文の上の「opened」と、本文の操作・コメントの並べ替えのツールチップ。右の欄は、空のときの表示
    // （「None yet」「No type」）、マイルストーンの期日と進み具合、選んでいないフィールドの「Choose an option」「Enter text…」など、開発と通知の案内。
    // マイルストーン・フィールドの名前と、選んだ値は対象にしない
    {
      pattern: ISSUE_PATH,
      selectors: [
        ISSUE_BODY_OPENED_SELECTOR, ISSUE_TIMELINE_ROW_SELECTOR, `${moduleClass('IssueBodyHeader', 'actionsSection')} > [class*="TooltipV2-Tooltip"]`,
        '[data-testid="issue-comments-header"] [class*="TooltipV2-Tooltip"]',
        '[data-testid="sticky-sidebar"] [class*="emptyText"]', ISSUE_FIELD_VALUE_SELECTOR, ISSUE_STATUS_PLACEHOLDER_SELECTOR,
        ISSUE_MILESTONE_DESCRIPTION_SELECTOR, ISSUE_LINKED_RELEASE_LABEL_SELECTOR,
        moduleClass('DevelopmentSection', 'developmentHelpText'), `${moduleClass('DevelopmentSection', 'developmentHelpText')} > span`, moduleClass('HeaderParentTitle', 'parentLabel'), '[data-testid="sticky-sidebar"] p.f6.fgColor-muted',
        // プロジェクトのフィールドの開閉ボタンのツールチップ
        `${moduleClass('ProjectItemSectionView', 'statusFieldContainer')} > [class*="TooltipV2-Tooltip"]`
      ]
    },
    // ブランチの比較・PR作成画面（/compare）。見出しの下の説明文、マージできるかどうかの案内、
    // ブランチの選択ボタンのラベル（「base:」「compare:」）だけを許可する。説明文は途中に
    // <button>（compare across forks）を含む。ブランチの選択ボタンはroleのない<summary>で、
    // 隣のspanにブランチ名が入るため、ラベルのspanに限る
    {
      pattern: /^\/[^/]+\/[^/]+\/compare(\/|$)/,
      selectors: [
        '.compare-show-header > .Subhead-description', '.compare-pr-header > .Subhead-description', '.pre-mergability',
        '.range-editor summary.branch .Button-label > .fgColor-muted',
        // PR作成画面の右の欄（レビュアー・担当者・ラベル等）、下の案内、変更の集計。選んだラベルとユーザーの
        // 名前は、除外リスト側とリンク先で保護される
        '.js-issue-sidebar-form', '.discussion-sidebar-item > :is(p, .text-bold)', '.text-small.color-fg-muted.mt-3 > span',
        COMPARE_COUNT_SELECTOR, COMPARE_COMMIT_SELECTOR, '.toc-diff-stats', 'markdown-toolbar tool-tip'
      ]
    },
    // リポジトリSettings > Agent suggestions for issues（/settings/suggestions）。
    // 概要文は<p>、各自動化レベルの説明はRulesと同じ[data-component="FormControl.Caption"]
    // /"RadioGroup.Caption"という素の<span>で実装されている。この画面はユーザー入力を
    // 含まないため、これらの説明文を許可する
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/suggestions$/,
      selectors: ['p', '[data-component="FormControl.Caption"]', '[data-component="RadioGroup.Caption"]']
    },
    // リポジトリSettings > Copilot（/settings/copilot/code_review・/mcp 等）。
    // 各設定項目の説明文はPrimerのDescription-module__Box__という素のコンテナに
    // テキストノードとして入っており、拾うにはこのクラスが必要。現在のクラス名は
    // 「description__<hash> descriptionBox」＞「Box__<hash>」の形式で、短いBox__では
    // 範囲が広すぎるため、ハッシュの付かないdescriptionBoxを使う。リンクを含む
    // 一部の説明はテキストノードが分割されるため翻訳されないが、この画面は
    // ユーザー入力を含まないため許可できる部分だけを許可する。
    // Organizationのクラウドエージェント設定（/copilot/coding_agent）では、ページ冒頭の
    // 紹介文が素の<div class="topBox__<hash>">内の<span>、設定の移動を知らせるバナーの
    // 本文がPrimerのBanner.Descriptionに入る。
    // コードレビュー設定（/settings/copilot/code_review）では、Copilotを使えないアカウント向けの
    // バナーの本文がBanner.Descriptionではなく直接Banner.Contentに入り、各設定のトグルの
    // 状態表示（On・Off）もToggleSwitchの中にある
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/copilot\/[a-z_]+$/,
      selectors: [
        'p', '[class*="Description-module_"][class*="Box"]', '.descriptionBox', '[data-component="FormControl.Caption"]',
        localClass('topBox'), '[data-component="Banner.Description"]', '[data-component="Banner.Content"]',
        '[class*="ToggleSwitch-StatusText"]'
      ]
    },
    { pattern: COPILOT_AGENT_PATH, selectors: [COPILOT_AGENT_TITLE_SELECTOR, COPILOT_AGENT_STATUS_SELECTOR] },
    // Organizationが無効にしている設定の「Disabled by your organization. Manage this in …」
    { pattern: /^\/[^/]+\/[^/]+\/settings\/copilot\/code_review$/, selectors: ['.descriptionBox span.d-flex > span'] },
    // Copilotのインターネットアクセスのカスタム許可リスト。追加したルール（URL）の行は対象にしない
    { pattern: /^\/[^/]+\/[^/]+\/settings\/copilot\/internet_access\/allowlist$/, selectors: ['p', 'p > span'] },
    // リポジトリSettingsの一覧系画面（Branches、Runners・Runner追加、Webhook一覧、
    // Environments、Deploy keys、Secrets・Variables、Autolink references）。
    // いずれもページ冒頭の説明文が<p>で、リンクを含むものはタグ付きキーで訳す。
    // 検証用リポジトリ（一覧が空の状態）で<p>が固定文言だけであることを確認済み。
    // Webhook一覧の削除確認文はPayload URLを含むが、URL入りで辞書キーと一致しえない
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/(branches|actions\/runners(\/new)?|hooks|environments|keys|secrets\/(actions|agents|codespaces|dependabot)|variables\/actions|key_links)$/,
      selectors: ['p']
    },
    // Organization Settings（/organizations/<org>/settings/…）。actions・security_analysis・
    // secrets・copilot・hooks・OIDC等はパスが2セグメント＋settings/…の構成のため、上の
    // リポジトリSettings用パターンにそのまま一致して翻訳される。ここではそれ以外の
    // 画面のうち、検証用Organizationで<p>が固定文言だけであることを確認した画面を許可する。
    // Organization名を含む文（削除確認等）は長文中への埋め込みで辞書キーと一致しえない
    {
      pattern: /^\/organizations\/[^/]+\/settings\/(profile|member_privileges|blocked_users|interaction_limits|moderators|repository-defaults|actions\/caches|security|code-quality|deploy_keys|secrets\/private_registries|oauth_application_policy|personal-access-tokens|apps|discussions|packages)$/,
      selectors: ['p']
    },
    // Organizationの個人アクセストークン。見出し（<div>）、有効期間の単位と範囲、一覧の絞り込みと最後に使われた時期、
    // 詳細の項目名、取り消しの確認。トークン名・ユーザー名・リポジトリ名は除外リスト側で保護する
    {
      pattern: ORG_TOKENS_PATH,
      selectors: [
        'p', '.Subhead-heading', '.form-checkbox-details small', '.form-checkbox-details .flex-self-center', '.auto-search-group > span > .sr-only',
        '.select-all-dropdown span', '.SelectMenu-title', '.SelectMenu-divider', '.last-used', '#revoke-token-form > div', '.tmp-mb-4 span.color-fg-muted', '.tmp-mb-4 span.ml-1'
      ]
    },
    // インストール済みのGitHub Appの一覧と設定。冒頭の案内、インストールの日時と開発者、リポジトリの選択肢の説明、
    // 停止とアンインストールの説明。アプリ名・開発者名は除外リスト側で保護する
    { pattern: /^\/organizations\/[^/]+\/settings\/installations$/, selectors: ['p'] },
    { pattern: INSTALLATION_PATH, selectors: ['.text-small > span.tmp-mr-3', '.FormControl-caption', '.js-min-repository-error', '.js-max-repository-warning', '.Box--danger > .Box-row > div'] },
    { pattern: PERMISSION_ROW_PATH, selectors: [PERMISSION_ROW_SELECTOR] },
    // OrganizationのOAuthアプリのポリシー。制限を解除するボタンと、確認ダイアログの警告（説明のpは上の指定に含まれる）
    { pattern: /^\/organizations\/[^/]+\/settings\/oauth_application_policy$/, selectors: ['summary.btn', 'details-dialog > .flash'] },
    // 削除済みリポジトリの一覧。冒頭の案内、削除の日時、復元のボタンと確認ダイアログの説明。リポジトリ名（span.flex-auto）は対象外
    { pattern: DELETED_REPOSITORIES_PATH, selectors: ['p', '.flash', 'summary.btn', DELETED_REPOSITORY_STATUS_SELECTOR] },
    // Organizationの監査ログの設定。URLに/settings/を含まないので、見出しとラベルもここで対象にする
    { pattern: /^\/orgs\/[^/]+\/audit-log\/event_settings$/, selectors: ['.Subhead-heading', '.form-checkbox > label', '.form-checkbox > .note'] },
    // Organization Settings > モデレーター。追加済みのモデレーターがいないときの案内
    { pattern: /^\/organizations\/[^/]+\/settings\/moderators$/, selectors: ['.Box-body.text-center'] },
    // Organizationのディスカッション設定で、有効にするチェックを入れると表示される注意事項リスト
    { pattern: /^\/organizations\/[^/]+\/settings\/discussions$/, selectors: ['.js-org-level-discussion-form li'] },
    // Organization名の変更・削除ダイアログ（<dialog>にroleが付かず許可リスト外）の注意事項リストと、
    // Danger zoneの各項目の説明（Primer CSSの.listgroup-item-body）
    // 利用規約の種類の名前（.listgroup-item-title）と、名前の変更ダイアログの警告（.flash）も含める
    {
      pattern: /^\/organizations\/[^/]+\/settings\/profile$/,
      // 企業への譲渡に同意するチェックボックスの下の説明（span.note）も含める
      selectors: ['.Overlay-body li', '.listgroup-item-body', '.listgroup-item-title', '.flash', '.form-checkbox-details > .note']
    },
    // Member privileges。基本の権限を変更する確認ダイアログ（roleのない<dialog>）の本文と、
    // アプリのアクセスリクエストの選択肢の説明（Primer CSSの.FormControl-caption）
    { pattern: /^\/organizations\/[^/]+\/settings\/member_privileges$/, selectors: ['.Overlay-body', '.FormControl-caption'] },
    // Organization Settings > Codespaces。プラン未対応時の案内（.flash）、Codespace ownershipの
    // 説明（p）、アクセス設定の選択肢の説明（.FormControl-caption）、アクセス設定の冒頭の説明と
    // 利用規約への同意文（id付きの素の<span>）。特定のメンバー・チームを選んだときに並ぶ
    // メンバー名・チーム名を拾わないよう、spanは位置とidで限定する
    {
      pattern: /^\/organizations\/[^/]+\/settings\/codespaces$/,
      selectors: [
        '.flash', 'p', '.FormControl-caption',
        '#codespaces-organization-settings > div > .flex-column > span', '#organization-codespaces-allowed-description'
      ]
    },
    // Organization Settings > 高度なセキュリティ（security_products）の未契約バナー。
    // PrimerのBanner.Descriptionという素の<div>で実装されている
    { pattern: /^\/organizations\/[^/]+\/settings\/security_products$/, selectors: ['[data-component="Banner.Description"]'] },
    // リポジトリとOrganizationのSettings > Code quality。FAQアコーディオンの質問と回答（React製、末尾はハッシュ）。
    // クラス名は「CodeQualitySettingsFaq-module__<name>__<hash>」から「accordion__<hash>」
    // 「FAQContent__<hash>」の形式に変わったため、新旧の両方を指定する。部品の名前だけの指定は、
    // 「CodeQualitySettingsFaq-module_<hash>_<name>」にも一致する
    // Organizationのリポジトリでは、冒頭の説明の後ろと、回答の後半が別の<span>に入る
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/code-quality$/,
      selectors: [
        '[class*="CodeQualitySettingsFaq-module_"]', localClass('accordion'), localClass('FAQContent'), `${localClass('FAQContent')} > span`,
        `p${localClass('description')}`, `p${localClass('description')} > span`
      ]
    },
    // Tag protection（非推奨化の案内バナー）。BranchesのバナーはReact製GrowthBannerの
    // <p>だが、この画面では同じバナーの本文が素の<span>に入っているため、バナー本文の
    // コンテナだけを許可する（末尾はビルドごとに変わるハッシュ）。クラス名は
    // 「GrowthBanner-module__childrenText__<hash>」から「childrenText__<hash>」に変わったため、
    // 共通部分で新旧どちらにも一致させる
    { pattern: /^\/[^/]+\/[^/]+\/settings\/tag_protection$/, selectors: [localClass('childrenText')] },
    // Actions > OIDC。ページ概要はPrimerのPageHeader.Description、設定項目の説明は
    // FormControl.Captionという素の<div>/<span>で実装されている。カスタマイズ対象の
    // クレームはGitHubが定義する固定の選択肢で、ユーザー入力の説明文は含まない
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/actions\/oidc-configuration$/,
      // Organizationの同画面（/organizations/<org>/settings/…）もこのパターンに一致し、
      // カスタムプロパティ欄の説明はCopilot設定と同じDescription-module__Box__（現在はdescriptionBox）に入る
      selectors: ['[data-component="PageHeader.Description"]', '[data-component="FormControl.Caption"]', '[class*="Description-module_"][class*="Box"]', '.descriptionBox']
    },
    // 高度なセキュリティの各セクション見出し下の説明文（Primer CSSの.Subhead-description）
    // Organizationの同画面では各機能の補足（Copilotライセンスが必要等）がPrimer CSSの
    // .ControlGroup-item-footerに入る。Organizationの同画面の各トグルの状態（On/Off）は
    // Primer CSSの.ToggleSwitch-status、Dependabotの項目名は.text-medium、ランナーの
    // 種類の表示と変更ダイアログの選択肢は<dependabot-runner-settings>内の素の<span>
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/security_analysis$/,
      selectors: [
        '.Subhead-description', '.ControlGroup-item-footer',
        '.ToggleSwitch-status', '.text-medium', 'dependabot-runner-settings span',
        // 項目名、有効なルールの数、CodeQLの前回のスキャン
        '.ControlGroup-item-title', '.ControlGroup-item-trailingVisual .color-fg-muted', 'div.text-small.color-fg-muted'
      ]
    },
    // Deploy key追加画面・メール通知設定画面のチェックボックス/入力欄の説明文。
    // /settings/personal-access-tokens/newと同じ旧世代Primerの.FormControl-caption。
    // タイトル・キー・メールアドレスは入力欄（value）なので翻訳されない
    { pattern: /^\/[^/]+\/[^/]+\/settings\/(keys\/new|notifications\/edit)$/, selectors: ['.FormControl-caption'] },
    // リリース作成・編集画面。説明欄はtextarea、タグ・ブランチ・コミット候補は専用の
    // 除外セレクターで保護済みのため、タグの状態・添付エラー・サイドバーのガイド文（p）、
    // チェックボックスの説明、ブランチ選択メニューの見出しと候補が空のときの表示、本文のエラーだけを許可する。
    // アップロード済みアセットの行（ファイル名が並ぶ）は対象に入らない。
    // Actionのリポジトリに出るMarketplaceへの公開欄では、確認結果（.flash）と、action.ymlの内容を
    // 並べた行の項目名だけを許可する。右側の値（Action名・説明等）はユーザーが付けた内容
    {
      pattern: RELEASE_FORM_PATH,
      selectors: [
        // 下書きの案内と削除の確認、本文の編集欄と「リリースノートを生成」のツールチップ、添付ファイルの削除
        '.flash-messages .flash', 'markdown-toolbar tool-tip', '.js-release-form .gap-1 > tool-tip', RELEASE_ASSET_TOOLTIP_SELECTOR, RELEASE_ASSET_DELETED_SELECTOR,
        'p', '.form-checkbox .note', '.SelectMenu-title', '.SelectMenu-blankslate', '.comment-form-error',
        '.js-releases-marketplace-publish-preview .flash',
        '.js-releases-marketplace-publish-preview .Box-row > .color-fg-muted',
        // サイドバーのガイドの見出し（「Tagging suggestions」「Semantic versioning」）
        '.float-left > span.text-bold.d-inline'
      ]
    },
    // GitHub Sponsorsダッシュボード。見出し・説明文・フォームのキャプションを許可。
    // リポジトリ説明・自己紹介プレビュー・スポンサー名などのユーザーコンテンツは
    // 下のPATTERN_EXTRA_EXCLUDE_SELECTORで個別に除外する
    {
      pattern: /^\/sponsors\/[^/]+\/dashboard(\/[a-z_]+)?$/,
      selectors: [
        'p', '[data-component="FormControl.Caption"]', '.FormControl-caption', '.Label', 'summary', 'tool-tip',
        // 概要。上部のカードの見出しと、「次のステップ」の各項目
        'div.text-uppercase', '.sponsors-foldable-details div:is(.flex-auto, .text-bold)', '.text-mono.color-fg-muted',
        // プロフィールの詳細。エラーと、注目の作品・スポンサーを選ぶダイアログの件数
        '.comment-form-error', '.Overlay-body > .flash', '.Overlay-footer > span', '.auto-search-group .sr-only',
        // 目標とティア。説明、件数、アイデアの例の見出しと金額（例の文は.markdown-bodyで、対象にしない）
        '.container-md > .color-fg-muted', '.container-md ul > li', '.tmp-mb-3 > span.color-fg-muted', 'details .tmp-my-3',
        '.h4 > strong', '.markdown-body + .no-wrap',
        // スポンサー一覧の表の見出しと種類、アクティビティの期間と各行
        '.sponsor-header-cell', 'td.sponsor-cell > span', '.tmp-mx-4 > .d-flex > span.color-fg-muted', '.TimelineItem-body',
        // 設定の項目名
        'span.text-bold.d-block'
      ]
    }
  ];

  // 許可リストを広げたページのうち、その画面固有のユーザー作成コンテンツ
  // （トークン名、リソースの所有者名等）が同じ拡張スコープ内に現れる場合、
  // 個別に確認したうえでその要素だけを除外リストに追加する対応表。
  // "Events"/"Plan"/"Metadata"等、権限名の翻訳に使った短い単語は
  // Organization名やユーザー名としても有効なため、この保護がないと
  // 誤訳されるおそれがある。
  const EXACT_PATH_EXTRA_EXCLUDE_SELECTOR = {
    // 登録済みの返信テンプレートのタイトルと本文。各行の操作ボタンは翻訳する
    '/settings/replies': ['.js-saved-reply-list :is(strong, p, a:not(.btn, .Button), span:not(:is(button, .btn, .Button) span))'],
    // 「リソースの所有者」選択ボタンのラベルは選択中のユーザー/Organization名
    // そのものであり、select-panel（GitHub共通の選択パネル用カスタム要素）の
    // ボタンラベルとして表示される。リポジトリの選択も同じ要素だが、ボタンのラベルは固定文言
    '/settings/personal-access-tokens/new': ['#resource-owner-select-panel .Button-label'],
    // トークンの一覧で、ユーザーが付けたトークン名
    '/settings/personal-access-tokens': ['.js-revoke-item h3:not(.Box-title)'],
    '/settings/tokens': ['a[href^="/settings/tokens/"]:not([href^="/settings/tokens/new"])'],
    // 登録済みのセキュリティキーの一覧と、パスキーの名前。どちらもユーザーが付けたニックネーム
    '/settings/security': ['.js-u2f-registrations', '.js-passkey-nickname'],
    // 所属するOrganizationの一覧の名前。「Projects」のような名前が辞書キーと一致しうる
    '/settings/organizations': ['.Box-row .py-1 > strong'],
    // 認可済みのOAuthアプリのオーナー名
    '/settings/applications': ['.js-revoke-item p.text-small > a'],
    // 「Get Copilot from an organization」の一覧に出るOrganizationの名前
    '/settings/copilot/features': ['span.f5.text-bold'],
    // シークレットを使えるアカウント・Organizationの名前
    '/settings/copilot/agent-secrets': ['[class*="PersonalMcpCaption"]', '[class*="PersonalMcpAccount"]'],
    // セッション一覧の各行の先頭にあるログイン場所（都市名）。「Standard」のような地名が
    // 辞書キーと一致しうるため、行の strong.d-block を除外する（状態表示のsmallは対象のまま）
    '/settings/sessions': ['.Box-row .flex-auto > strong.d-block'],
    // SSH・GPGキーの一覧。各行の strong.d-block はユーザーが付けたキー名（GPGはメールアドレス等）で、
    // 「Standard」のような名前が辞書キーと一致しうる。削除確認ダイアログの固定文言は対象のまま
    '/settings/keys': ['li[id^="ssh-key-"] strong.d-block', 'li[id^="gpg-key-"] strong.d-block']
  };

  const PATTERN_EXTRA_EXCLUDE_SELECTOR = [
    // リポジトリSettings > Collaborators and teamsの一覧の、ユーザー・チームの表示名
    { pattern: ACCESS_PATH, selectors: ['#repository-access-table .col-6 a:not([id^="mixed-role"])'] },
    // コミットの詳細のコミットメッセージ（件名と本文）。全画面で翻訳対象になる<header>の中にある
    { pattern: /^\/[^/]+\/[^/]+\/commit\/[0-9a-f]+/, selectors: ['[class*="commitMessageContainer"]'] },
    // タグ・リリースの削除の確認ダイアログに出る、タグ名とリリース名
    { pattern: /^\/[^/]+\/[^/]+\/(tags|releases)(\/|$)/, selectors: [':is([id^="delete_release"], [id^="delete-release"]) .flash strong'] },
    // Actionsの実行の一覧の各行のワークフロー名
    { pattern: /^\/[^/]+\/[^/]+\/actions(\/workflows\/[^/]+)?$/, selectors: [`${localClass('MainContent')} strong`] },
    // PRのアーティファクト画面の切り替えボタンに表示されるアーティファクト名。「Switcher__」は
    // ViewSwitcher__などほかの画面の固定UIにも一致しうるため、この画面に限る
    {
      pattern: PULL_ARTIFACTS_PATH,
      selectors: [`${localClass('Switcher')} [data-component="text"]`, `${ARTIFACT_DELETE_SELECTOR} strong`]
    },
    // アーティファクトを追加した人のユーザー名
    { pattern: PULL_REQUEST_PATH, selectors: [`${ARTIFACT_ATTRIBUTION_SELECTOR} ${localClass('Login')}`] },
    // 自動化の詳細画面（/agents/automations/<ID>）の見出し。自動化名はユーザーが付ける。
    // 見出しは<header>（BASE_SELECTOR）の中にあるため、パスを限定して除外する
    {
      pattern: /^\/[^/]+\/[^/]+\/agents\/automations\/(?!new\/?$)[^/]+(\/|$)/,
      selectors: [`header${localClass('TitleRow')} > h2`]
    },
    // GitHub Appの一覧に並ぶアプリ名
    { pattern: /^(\/organizations\/[^/]+)?\/settings\/apps$/, selectors: ['.Box-row a.text-bold'] },
    // GitHub Appの設定画面のパンくずの最後に出るアプリ名
    { pattern: APP_SETTINGS_PATH, selectors: ['.breadcrumb-item-selected'] },
    // リポジトリの移譲先。未選択のボタン（「Choose an owner」）は訳し、選んだ後の名前とメニューの候補は訳さない。
    // 選んだ後だけ、ボタンの先頭にアイコンが付く
    {
      pattern: /^\/[^/]+\/[^/]+\/transfer$/,
      selectors: [
        '#owner-dropdown-header-button:has([data-component="leadingVisual"]) [data-component="text"]',
        '[role="menu"][aria-labelledby="owner-dropdown-header-button"]'
      ]
    },
    // リポジトリ作成画面のオーナー選択。ボタンの表示とメニューの候補はユーザー名・Organization名
    {
      pattern: NEW_REPOSITORY_PATH,
      selectors: [
        '#owner-dropdown-header-button [data-component="text"]',
        '[role="menu"][aria-labelledby="owner-dropdown-header-button"]'
      ]
    },
    // コード頻度のグラフの凡例（「Additions」「Deletions」）。グラフの部品が英語の長さで配置を決めるため、
    // 「Eliminaciones」のような長い訳はグラフの右端で切れる
    { pattern: /^\/[^/]+\/[^/]+\/graphs\/code-frequency$/, selectors: ['.highcharts-legend-item'] },
    // 依存元の一覧の見出しに出る、選択中のパッケージ名
    { pattern: /^\/[^/]+\/[^/]+\/network\/dependents$/, selectors: ['#dependents > p[role="status"] > strong'] },
    // リポジトリの保存済みIssueビューの一覧。各ビューの説明はユーザーが付けた文言
    { pattern: /^\/[^/]+\/[^/]+\/issues\/views$/, selectors: [moduleClass('RepositoryViews', 'viewDescription')] },
    // 予算一覧の各行の範囲名（アカウント名・Organization名・リポジトリ名）。製品名はspanのNamePartで対象のまま
    { pattern: BILLING_BUDGETS_PATH, selectors: [`strong${localClass('NamePart')}`] },
    // Billing概要の使用量の表に並ぶリポジトリ名。現在は許可リスト外の<span>だが、表が aria-label 付きの
    // 要素に入るなど祖先が翻訳対象になっても名前を書き換えないよう、明示的に除外する
    { pattern: BILLING_OVERVIEW_PATH, selectors: [localClass('nameText')] },
    // Organizationの支払い情報画面で、紐づけた請求先の氏名・ユーザー名・住所を表示する一覧
    {
      pattern: /^\/organizations\/[^/]+\/settings\/billing\/payment_information$/,
      selectors: ['.js-billing-information-linking-summary ul']
    },
    // Organizationのディスカッション設定で、ソースリポジトリを選ぶメニュー。候補行には
    // リポジトリ名と説明（「Star」等が辞書と一致する）が並ぶ。ユーザーが付けた内容なので、
    // 要素のidで除外する。選んだ行の内容がコピーされるボタン内の表示欄は、未選択時の
    // 固定ラベルを訳すためisSelectedDiscussionSourceRepositoryで判定する
    {
      pattern: /^\/organizations\/[^/]+\/settings\/discussions$/,
      selectors: ['#org-level-repository-menu-list']
    },
    // セキュリティアドバイザリーのCVSS計算機にある各指標の説明ダイアログ。CVSS仕様書の長い定義文の
    // 中で、値の名前（<strong>Network</strong>等）だけが辞書に一致して訳され、英語の文と混ざるため除外する。
    // 詳細画面のCVSS v4の説明（h5で区切ったダイアログ）も、同じ理由で除外する
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/advisories(\/|$)/,
      selectors: ['severity-selection-next .Overlay-body li', '.Overlay-body:has(> h5)']
    },
    // プロジェクトコピーのオーナー候補は、許可リストにあるbutton等で描画されても翻訳しない
    {
      pattern: PROJECT_SETTINGS_PATH,
      selectors: [
        '.Overlay-body [role="listbox"]',
        '.Overlay-body [role="option"]',
        '.Overlay-body [role="menu"]',
        '.Overlay-body li:is([role], :has(> :not(svg, label)))'
      ]
    },
    // Organizationのチーム画面（メンバー・子チーム・リポジトリ等のタブ）。左サイドバーの
    // チーム名（h2）と説明はユーザーが付けた内容。「About」の見出しは別要素なので翻訳する
    {
      pattern: /^\/orgs\/[^/]+\/teams\/[^/]+(\/[^/]+)?$/,
      selectors: ['.Layout-sidebar .border-bottom > h2', '.Layout-sidebar p.description']
    },
    // OIDCに含めるカスタムプロパティを選ぶダイアログの候補（プロパティ名）
    { pattern: /^\/organizations\/[^/]+\/settings\/actions\/oidc-configuration$/, selectors: [`[role="dialog"] li${localClass('item')}`] },
    // ランナーグループの詳細の見出しのグループ名（作成画面の同じ場所は「New Runner Group」なので、詳細に限る）
    { pattern: /^\/organizations\/[^/]+\/settings\/actions\/runner-groups\/\d+$/, selectors: ['h2.Subhead-heading > .css-truncate-target'] },
    // リポジトリのGitHub Appの一覧のアプリ名と、開発者へのリンク。開発者名の表記は、リンク先のユーザー名と違うことがある
    { pattern: /^\/[^/]+\/[^/]+\/settings\/installations$/, selectors: [REPOSITORY_APP_NAME_SELECTOR, `${REPOSITORY_APP_DEVELOPER_SELECTOR} > a`] },
    // インストール済みのGitHub Appの設定画面の、アプリ名の見出しと、開発者・Webサイトへのリンク
    { pattern: INSTALLATION_PATH, selectors: ['h2.f2', '.text-small > span.tmp-mr-3 > a'] },
    // Organizationの個人アクセストークンの一覧と詳細のトークン名・ユーザー名と、絞り込みの候補のユーザー名・リポジトリ名。
    // 候補の先頭の「Clear」は訳す
    {
      pattern: ORG_TOKENS_PATH,
      selectors: [
        'li.js-bulk-actions-item a', '.confirm-removal-list-item', '.Subhead-heading .css-truncate', '.tmp-mb-4 a.text-bold',
        '.SelectMenu-item:has(> input:is([name="owner"], [name="repository"]):not(#org-members-clear, #org-repositories-clear))'
      ]
    },
    // 追加するメンバーの候補と、削除するメンバーの一覧のユーザー名
    { pattern: TEAM_MEMBERS_PATH, selectors: ['#team-invite-complete-results', '.confirm-removal-list-item'] },
    // 追加のダイアログの見出しのチーム名と、追加するチーム・リポジトリ・プロジェクトの候補、一覧のリポジトリ名
    { pattern: TEAM_TABS_PATH, selectors: ['details-dialog strong', '#child-team-results', '#repo-popup', '#projects-select-menu li', '#org-team-repositories li a:not(.btn, [role])'] },
    // Organizationのカスタムプロパティ詳細画面。ページ見出しとパンくずの末尾（リンクなし）は
    // ユーザーが付けたプロパティ名そのもの
    {
      pattern: /^\/organizations\/[^/]+\/settings\/custom-property\/[^/]+$/,
      selectors: ['h1[data-component="PH_Title"]', '[data-component="Breadcrumbs.Item"]:not([href])']
    },
    // リポジトリのActions一覧（/actions、/actions/workflows/<ファイル>）上部の絞り込み。
    // Workflow・Branch・Actorの候補はワークフロー名・ブランチ名・ユーザー名で、
    // ユーザーが付けた名前。各SelectPanelを言語に依存せず見分ける目印がないため、
    // 固定値のStatus・Eventの候補も含めて候補行をまとめて除外する
    {
      pattern: /^\/[^/]+\/[^/]+\/actions(\/workflows\/[^/]+)?$/,
      selectors: ['[data-testid="filtered-action-list"] [role="option"]']
    },
    // カスタムプロパティの作成・編集フォーム。選択式（Single select等）の選択肢一覧（li）、
    // 既定値の選択ボタン（選んだ選択肢の名前が表示される）と、その候補を出すSelectPanelの
    // 候補行は、いずれもユーザーが定義した選択肢。ボタンは未選択時の「Choose an option」も
    // 訳されなくなるが、選択済みかを判別する目印がないため誤訳を防ぐ側を優先する
    {
      pattern: /^\/organizations\/[^/]+\/settings\/custom-property(\/[^/]+)?$/,
      selectors: [
        '[data-testid="property-definition-form"] li',
        'button[aria-labelledby="property-default-value-label"]',
        '[data-testid="filtered-action-list"] [role="option"]'
      ]
    },
    // カスタムプロパティの一覧・値設定画面（/settings/custom-properties、「Set properties on <repo>」。リポジトリ・Organization）。
    // 選択式プロパティの値を選ぶSelectPanelの候補はproperty-rowの外（Portal）に描画され、
    // 行ごとの除外が届かないため、候補行を別途除外する。候補はユーザーが定義した選択肢
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/custom-properties$/,
      selectors: ['[data-testid="filtered-action-list"] [role="option"]']
    },
    // チーム設定のコードレビュー画面。「Never assign certain team members」のメニューに
    // 並ぶ候補はチームメンバーのユーザー名
    {
      pattern: /^\/orgs\/[^/]+\/teams\/[^/]+\/edit\/review_assignment$/,
      selectors: ['[role="menuitemcheckbox"] .select-menu-item-text']
    },
    // Issue typesとIssue fieldsの設定画面（個人・Organization）。一覧の各行の説明文
    // （li直下のspan）、フィールドの選択肢（Token）、タイプに固定表示するフィールド名は
    // いずれもユーザーが定義した内容。名前のリンクはisUserContentLinkで保護する
    {
      pattern: /^(\/organizations\/[^/]+)?\/settings\/issue-(types|fields)(\/|$)/,
      selectors: ['li[data-testid] > span', '[class*="prc-Token-"]', '[class*="PinnedIssueFieldItemContent"]']
    },
    // Fine-grained tokenの詳細画面。トークン名はh2.Subhead-heading見出しとして
    // ユーザーがつけた名前がそのまま表示される。「Access on」見出し（h3、f3修飾
    // クラス付き）配下のリンクはリソースの所有者名（ユーザー/Organization名）で、
    // data-hovercard-type等は付与されていないため専用の除外が必要
    {
      pattern: /^\/settings\/personal-access-tokens\/\d+$/,
      selectors: ['form.js-user-programmatic-access-form h2.Subhead-heading', 'h3.Subhead-heading a']
    },
    // リポジトリ固有の保存済みIssueビュー詳細画面。h1はGitHub固定の見出しではなく、
    // ユーザーが自由に付けたビュー名そのものなので翻訳対象から除外する。
    // チェックの一覧などのダイアログの題名もh1だが、GitHubの固定の文なので除外しない（マイルストーン詳細も同じ）。
    {
      pattern: /^\/[^/]+\/[^/]+\/issues\/views\/(?!new$)[^/]+$/,
      selectors: ['h1:not([role="dialog"] [class*="Dialog-Title"])']
    },
    // マイルストーン詳細画面。h1はGitHub固定の見出しではなく、ユーザーが自由に
    // 付けたマイルストーン名そのものなので翻訳対象から除外する。
    {
      pattern: MILESTONE_PATH,
      selectors: ['h1:not([role="dialog"] [class*="Dialog-Title"])']
    },
    // リリース詳細のh1はGitHub固定の見出しではなくユーザーが入力したリリース名。
    // タグ名と同じ場合も異なる場合もあるため、URLではなく見出し自体を保護する。
    // 非表示の見出し（h1.sr-only）に加え、Box-body内に表示される見出しも保護する。
    // タグ名は storage/v1.2.3 のようにスラッシュを含むことがあるため、末尾を1区間に限らない
    {
      pattern: /^\/[^/]+\/[^/]+\/releases\/tag\/.+$/,
      selectors: ['main .border-top > h1.sr-only', 'main .Box-body h1']
    },
    // リリース一覧の各sectionにある非表示見出しはリリース名そのもの。
    // section全体を除外するとAssets等の固定UIまで翻訳できないため見出しだけを保護する。
    // 左側の目次（On this page）の各リンクもリリース名で、各sectionのアンカー（#release-…）を指す。
    // 目次のnavのaria-labelは英語で、GitHubの変更や拡張機能自身の翻訳で変わるため、リンク先で判定する
    {
      pattern: /^\/[^/]+\/[^/]+\/releases$/,
      selectors: ['section[id^="release-"] > h2.sr-only', 'a[href^="#release-"]']
    },
    // Issue作成画面のカスタムIssue Template / Issue Formカード。名前と説明は
    // リポジトリ内の設定ファイルで自由に指定できる。Blank issueは固定UIなので残す
    {
      pattern: /^\/[^/]+\/[^/]+\/issues\/new\/choose$/,
      selectors: [`a:is([href*="/issues/new?template="], [href*="/issues/new/?template="]):not(${BLANK_ISSUE_LINK_SELECTOR})`]
    },
    // コミットの横の状態を押すと開く一覧の、チェック名
    { pattern: /^\//, selectors: [CHECK_RUN_NAME_SELECTOR] },
    // PRの状態のカードを開いたときの、チェック名（リンクのない「Expected」のチェックを含む）
    { pattern: PULL_REQUEST_PATH, selectors: [`${PULL_CHECK_ROW_SELECTOR} h4`, '[class*="ScrollRegion"] li a', localClass('actorLogin'), localClass('reviewerName')] },
    // Organizationのメンバー一覧の「Membership via:」に続く枠。固定の「direct assignment」のほかにチーム名も入りうるが、
    // 見分けられる属性がなく、同じ名前のチームも作れるので、枠の中はすべて訳さない
    { pattern: ORG_PEOPLE_PATH, selectors: ['.member-list-item .Stack.color-fg-muted *'] },
    // 以前の形のPR画面の、ユーザー名・チーム名・マイルストーン名、ラベル、見出しのブランチ名
    {
      pattern: PULL_REQUEST_PATH,
      selectors: ['.author', '.assignee', '.IssueLabel', '.TimelineItem-body .Link--primary', `${PULL_SUMMARY_SELECTOR} a`, `${PULL_SUMMARY_SELECTOR} [class*="BranchName"]`]
    },
    // PR作成画面で選んだラベル・レビュアー・担当者
    { pattern: COMPARE_PATH, selectors: ['.js-issue-labels .IssueLabel', '.js-issue-sidebar-form .assignee'] },
    // ラベル管理一覧。各行のラベル名と説明はどちらもユーザーが編集できるため、
    // React ListViewが付与する明示的なlistitemロールを行単位で除外する。
    {
      pattern: /^\/[^/]+\/[^/]+\/labels$/,
      selectors: ['main [role="listitem"]']
    },
    // ユーザーまたはOrganization所有のProjects画面。h1はGitHub固定の見出しではなく、
    // ユーザーが自由に付けたプロジェクト名そのものなので翻訳対象から除外する。
    {
      pattern: /^\/(users|orgs)\/[^/]+\/projects\/\d+(\/|$)/,
      selectors: ['h1']
    },
    // Issue/PR/Discussion詳細のタイトル。従来はbdiや.gh-header-titleで保護されていたが、
    // 新しいReact画面ではh1内の.markdown-titleとなり、スクロール時にはh2の
    // 追従ヘッダーにも複製される。どちらもユーザーが付けたタイトルなので除外する。
    {
      pattern: /^\/[^/]+\/[^/]+\/(issues|pull|discussions)\/\d+$/,
      selectors: ['h1 .markdown-title', 'h2 .markdown-title', '.sticky-header-container .markdown-title']
    },
    // ディスカッション詳細の右サイドバーに付いているラベル。名前はユーザーが付ける
    {
      pattern: /^\/[^/]+\/[^/]+\/discussions\/\d+$/,
      selectors: ['.js-discussion-sidebar-item .IssueLabel']
    },
    // Actions実行詳細のタイトルとJob詳細見出し。Workflow名とJob名はWorkflow YAMLで
    // ユーザーが設定するため、実行番号や固定のステータスUIとは分けて保護する
    {
      pattern: /^\/[^/]+\/[^/]+\/actions\/runs\/\d+(\/job\/\d+)?$/,
      selectors: ['h1 .markdown-title', '.CheckRun-log-title']
    },
    // Actionsのワークフロー別の実行一覧（/actions/workflows/<file>）。ページ見出しは
    // Workflow YAMLのname:そのもの
    {
      pattern: /^\/[^/]+\/[^/]+\/actions\/workflows\/[^/]+$/,
      selectors: ['h1[data-component="PH_Title"]']
    },
    // Actionsの実行一覧（全ワークフロー・ワークフロー別）。各行の「<Workflow名> #1: Manually run by」の
    // Workflow名はstrongで表示される。title属性にも同じ名前が入るが、描画後に付与されるため
    // 翻訳時点では一致しない。一覧の行内のstrongはこのWorkflow名だけなので、属性で絞らずに除外する。
    // 実行タイトルのリンクはURLで保護済み
    {
      pattern: /^\/[^/]+\/[^/]+\/actions(\/workflows\/[^/]+)?$/,
      selectors: ['li strong']
    },
    // GitHub Sponsorsダッシュボードのユーザーコンテンツ領域だけを除外する。
    // featured-work要素には見出し・説明文・「Edit featured work」ボタンといった
    // 固定UIも含まれるため要素ごと除外はせず、実際にユーザーが用意した内容
    // （表示中の注目リポジトリカード、各編集ダイアログの選択候補）に絞る。
    {
      pattern: /^\/sponsors\/[^/]+\/dashboard(\/[a-z_]+)?$/,
      selectors: [
        // 表示中の「Featured work」カード（リポジトリ名・説明）
        'featured-work .js-sponsors-sortable-list',
        // 「Featured work」編集ダイアログのリポジトリ選択候補（名前）。
        // ダイアログの見出し・キャプション等の固定UIは翻訳対象に残す
        '#edit-sponsors-featured-work [class*="pinned-item-name"]',
        // 「Featured sponsors」編集ダイアログの候補（スポンサー名）
        '#edit-featured-sponsorships-dialog [class*="ActionListItem"]',
        // アカウント名（パンくずリストとサイドバー）と、スポンサー一覧・アクティビティのスポンサー名
        '.breadcrumb-item-selected', 'h2.Truncate-text', '.sponsor-cell a', '.TimelineItem-body a:not(.Link--inTextBlock)'
      ]
    },
    // ルールセット作成・編集画面のテキスト入力欄。ルールセット名やrefパターンなど
    // ユーザー設定値を保持し、現在値がplaceholderへ複製された場合も誤訳を防ぐ。
    // また「対象を追加」「バイパスを追加」「Add environments」等で開くSelectPanelの
    // 候補行は、Environment名・チーム名・ユーザー名・refパターンなどユーザーが
    // 付けた識別子なので、role="option"の候補行を除外する（見出し・検索欄は残す）。
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/rules\/(new|\d+)$/,
      selectors: ['input[type="text"]', '[data-testid="filtered-action-list"] [role="option"]']
    },
    // Webhookの配信詳細（Request/Responseタブ内）のHeaders/Payload/Bodyラベル。
    // HTTPのヘッダー等を指すが、"Headers"はWiki編集画面の「見出し」として
    // 辞書登録済みで誤訳になるため、この画面ではラベルごと原文のまま残す。
    // OrganizationのWebhook編集画面にも同じパターンで適用される
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/hooks\/\d+$/,
      selectors: ['tab-container [role="tabpanel"] > label']
    },
    // リポジトリSettings > General。公開範囲の変更と削除の確認ダイアログの、対象のリポジトリ名
    {
      pattern: /^\/[^/]+\/[^/]+\/settings$/,
      selectors: [':is([id^="visibility-menu-dialog"], #repo-delete-menu-dialog) .text-center > p']
    },
    // Actionsのメトリクスの表の本体。ワークフロー・ジョブ・ランナーの名前が入る
    {
      pattern: /^\/[^/]+\/[^/]+\/actions\/metrics\/(usage|performance)$/,
      selectors: ['td [class*="Truncate-Truncate"]']
    },
    // コードスキャンの一覧の各行の、ルール名・ツール名・ファイルのパスと、ルールの絞り込みの候補
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/code-scanning$/,
      selectors: ['.js-alert-list a.Link--primary', `${CODE_SCANNING_ROW_SELECTOR} :is(b, span > a)`, '[role="dialog"] [role="option"]']
    },
    // コードスキャンのアラートの詳細の、ルール名・ファイル名・ブランチ名・ワークフロー名と、サイドバーの担当者・
    // ブランチ・プルリクエスト・タグ、その選択候補
    {
      pattern: /^\/[^/]+\/[^/]+\/security\/code-scanning\/\d+$/,
      selectors: [
        'h1.text-wrap-balance', '.lh-default > a.Link--primary', '.branch-name', '.code-scanning-timeline a:not(.Link--inTextBlock)',
        `${localClass('MetadataSidebarContent')} li a`, `${localClass('MetadataSidebarContent')} a:is([data-hovercard-type], [data-hovercard-url])`,
        '[role="dialog"] [role="option"]'
      ]
    },
    // インタラクション制限の除外リストに追加したユーザーの行。この画面で許可したpやspanに名前が
    // 入っても書き換えないよう除外する（空のときの案内は.text-centerの行）
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/interaction_limits$/,
      selectors: ['.pr-cap-bypass-list .Box-row:not(.text-center) :is(p, span:not(.Button-label))']
    },
    // Environment編集画面の見出し。h2内の省略表示対象はGitHub固定文言ではなく、
    // ユーザーが自由に付けたEnvironment名なので翻訳対象から除外する。
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/environments\/\d+\/edit$/,
      selectors: ['h2 .css-truncate-target']
    }
  ];

  function getPathExtraSelector() {
    const exact = EXACT_PATH_EXTRA_SELECTOR[currentPath()] || [];
    const pattern = PATTERN_EXTRA_SELECTOR
      .filter((rule) => rule.pattern.test(currentPath()))
      .flatMap((rule) => rule.selectors);
    return [...new Set([...exact, ...pattern])];
  }

  function getPathExtraExcludeSelector() {
    const exact = EXACT_PATH_EXTRA_EXCLUDE_SELECTOR[currentPath()] || [];
    const pattern = PATTERN_EXTRA_EXCLUDE_SELECTOR
      .filter((rule) => rule.pattern.test(currentPath()))
      .flatMap((rule) => rule.selectors);
    return [...new Set([...exact, ...pattern])];
  }

  // セレクター文字列はパスと設定だけで決まるが、テキストノードごとの除外判定から
  // 呼ばれるため毎回組み立て直すと重い。SPA遷移でパスが変わったときだけ作り直す
  function memoizeByPath(build) {
    let cachedKey = null;
    let cachedValue;
    return () => {
      const key = `${translateGlobalHeader}:${location.pathname}`;
      if (key !== cachedKey) {
        cachedValue = build();
        cachedKey = key;
      }
      return cachedValue;
    };
  }

  const getAllowlistSelector = memoizeByPath(() => {
    const isExtendedScopePage =
      /\/settings(\/|$)/.test(currentPath()) ||
      /^\/orgs\/[^/]+\/(people|teams|security-managers|packages|sponsoring|repositories|actions|new-team)(\/|$)/.test(currentPath()) ||
      // GitHub Sponsorsのダッシュボード（/sponsors/<user>/dashboard 配下）。見出し・
      // ラベル・説明文が nav/button/[aria-label] の外に多数出るため拡張スコープが必要
      /^\/sponsors\/[^/]+\/dashboard(\/|$)/.test(currentPath()) ||
      /^\/new(\/|$)/.test(currentPath()) ||
      /^\/organizations\/[^/]+\/repositories\/new$/.test(currentPath()) ||
      // 個別PRページはURLが/pull/123（単数形）、一覧ページは/pulls（複数形）と
      // GitHub側でURL規則が不統一なため、両方にマッチさせる（pulls?）
      // マイルストーン詳細ページはURLが/milestone/2（単数形）、一覧ページは
      // /milestones（複数形）とGitHub側でURL規則が不統一なため、両方にマッチさせる
      /^\/[^/]+\/[^/]+\/(issues|pulls?|compare|wiki|security|pulse|graphs|community|network|discussions|actions|models|milestones?|labels|releases?|branches|tags)(\/|$)/.test(currentPath()) ||
      // グローバルなPull requestsダッシュボード（/pulls、/pulls/inbox、
      // /pulls/assigned等）。セクション見出し（h2）やページタイトル（h1）が
      // nav/header/button外の素のテキストとして出るため拡張スコープが必要
      /^\/pulls(\/|$)/.test(currentPath()) ||
      // グローバルなIssuesダッシュボード（/issues、/issues/assigned等）。
      // 上と同様にページタイトル（h1）がnav/header/button外に出るため必要
      /^\/issues(\/|$)/.test(currentPath()) ||
      // グローバルなリポジトリ一覧（/repos）。ページタイトル（h1）や
      // 「New repository」等のPrimer Buttonクラス付き<a>タグが対象になる
      /^\/repos(\/|$)/.test(currentPath());

    const selector = isExtendedScopePage
      ? BASE_SELECTOR.concat(EXTRA_SELECTOR)
      : BASE_SELECTOR.slice();

    return selector.concat(getPathExtraSelector()).join(',');
  });

  const getExcludeSelector = memoizeByPath(() => {
    const pathExtra = getPathExtraSelector();
    // .markdown-bodyはユーザーが書いたMarkdownを守るため全画面で除外する。ただしGitHub自身が固定の説明文を
    // .markdown-bodyで表示する画面では、許可リスト側で.markdown-bodyを明示したセレクターに一致する要素だけ外す
    const markdownExceptions = pathExtra.filter((selector) => selector.includes('.markdown-body'));
    const exclude = EXCLUDE_SELECTOR_BASE
      .filter((selector) => !translateGlobalHeader || selector !== GLOBAL_HEADER_SELECTOR)
      .map((selector) => (selector === '.markdown-body' && markdownExceptions.length > 0
        ? [selector, ...markdownExceptions.map((exception) => `:not(${exception})`)].join('')
        : selector))
      .concat(getPathExtraExcludeSelector());
    // このページでpを許可リスト側に回した場合のみ、除外リストからは外す。
    // 新しいPR画面のマージボックスの各カード（data-testid="mini-status"）は
    // 「No approvals required」等の固定文言だけを<p>で表示するため、どの画面でも除外しない
    // このページで個別に許可したセレクター（p.note等）に一致するpも除外しない
    if (!pathExtra.includes('p')) {
      exclude.push(['p:not([data-testid="mini-status"] p)', ...pathExtra.map((selector) => `:not(${selector})`)].join(''));
    }
    return exclude.join(',');
  });

  // リンク先のパス。SVGの<a>にはpathnameがないので、属性から求める。URLとして正しくなければnull
  function linkPathOf(link) {
    try {
      return trimTrailingSlash(new URL(link.getAttribute('href'), location.href).pathname);
    } catch {
      return null;
    }
  }

  function isUserContentLink(el) {
    const link = el.closest('a[href]');
    if (!link) return false;
    // リポジトリトップのサイドバーで、リリース名と同じリンクの中に入る「Latest」のバッジ。固定文言
    if (el.closest(LATEST_RELEASE_LABEL_SELECTOR)) return false;
    // イシュー詳細の右の欄で、マイルストーン・リリースの名前と同じリンクの中に入る固定の文言
    if (el.closest(`${ISSUE_MILESTONE_DESCRIPTION_SELECTOR}, ${ISSUE_LINKED_RELEASE_LABEL_SELECTOR}`)) return false;
    // 以前の形のPR画面の、レビューの行の「View reviewed changes」
    if (el.matches(PULL_REVIEW_BUTTON_SELECTOR)) return false;
    // PRのアーティファクトの一覧の「Current commit」「Added by」と、「View all artifacts」。名前は同じリンクの別の要素にある
    if (PULL_REQUEST_PATH.test(currentPath())) {
      const target = linkPathOf(link)?.match(/\/pull\/\d+\/artifacts(\/\d+)?$/);
      if (target && (target[1] ? el.closest(ARTIFACT_LINK_TEXT_SELECTOR) : link.matches(ARTIFACT_LIST_LINK_SELECTOR))) return false;
    }
    // パルスの要約の「1,864 additions and 2,243 deletions」。リンク先は比較画面だが、表示は件数と固定の語だけ
    if (link.matches('.lines-changed')) return false;
    // リポジトリトップのサイドバーにある固定のページ内リンク（「Contributing」→#contributing-ov-file等）。
    // /tree/<ブランチ>の表示中は、絶対URLに直すと現在のパスが入り、下のファイル・ディレクトリへの
    // リンクの判定に一致してしまう。ファイル一覧のリンクは保護したままにするため、ここだけを許可する
    if (link.matches(SIDEBAR_ANCHOR_SELECTOR)) return false;
    // README欄のタブ（「Code of conduct」など）。リンク先は「#」だけで、同じ理由で、ブランチやタグを選んだ画面では
    // ファイルへのリンクと判定されてしまう
    if (link.matches('nav a[href="#"]:has(> span[data-component="text"][data-content])')) return false;
    // コミュニティ標準の一覧の「Code of conduct」など。リンク先はファイルだが、表示は固定の項目名
    if (COMMUNITY_STANDARDS_PATH.test(currentPath()) && link.closest(COMMUNITY_CHECKLIST_SELECTOR)) return false;
    // ブランチの案内の「Contribute」を開いた中の「Compare」。リンク先が比較画面のため、比較範囲の名前と同じ扱いになってしまう
    if (link.matches('[data-component="ActionMenu.Overlay"] [data-testid="compare-button"]')) return false;
    // ディスカッションのコメント欄の上にある「Return to top」。ページ内リンクのため、絶対URLに直すと
    // 表示中のディスカッションへのリンクとして除外されてしまう。スクロール時の追従ヘッダーに出る
    // タイトル（.js-issue-title）も同じ #top へのリンクなので、そちらは保護したままにする
    if (link.matches('.color-fg-muted[href="#top"]:not(.js-issue-title)')) return false;
    // チェックの一覧の「Details」とアイコン。リンク先がActionsの実行のため、実行名と同じ扱いになってしまう。
    // チェック名はリンクの外にある
    if (link.matches(`${CHECK_RUN_SELECTOR} > a, ${CHECK_RUN_SELECTOR} > div > a`)) return false;
    // 新しいPR画面のコメント欄の「Skip comments」。表示中のPR自身のページ内リンクだが、表示は固定文言
    if (link.matches(localClass('skipLink'))) return false;
    // PR作成画面の右の欄の「Helpful resources」。行動規範などのファイルへのリンクだが、表示は固定文言
    if (COMPARE_PATH.test(currentPath()) && link.matches('.discussion-sidebar-item > ul.list-style-none > li > a')) return false;
    // マイルストーンの一覧の「0 open」「2 closed」。リンク先がマイルストーンのため除外されてしまうが、表示は
    // 件数と固定の語だけ。マイルストーンの名前のリンクは別の場所にあり、保護したままにする
    if (/^\/[^/]+\/[^/]+\/milestones$/.test(currentPath()) && link.matches(MILESTONE_PROGRESS_SELECTOR)) return false;
    // マイルストーンの詳細の「Open」「Closed」の切り替え。これもリンク先がマイルストーンになる
    if (MILESTONE_PATH.test(currentPath()) && link.matches(`${localClass('stateFilters')} a`)) return false;
    // コミットの詳細の「Browse files」、イシューの一覧の「contributing guidelines」、タグの一覧の「Notes」「Downloads」。
    // リンク先はツリー・ファイル・リリースだが、表示は固定文言
    if (link.matches(`${COMMIT_BROWSE_SELECTOR}, [data-testid="contributing-guidelines"]`)) return false;
    if (/^\/[^/]+\/[^/]+\/tags$/.test(currentPath()) && link.matches(TAG_LINK_SELECTOR)) return false;
    // Actionsの実行の詳細の左の欄の「Summary」。リンク先が実行自身のため、実行名と同じ扱いになってしまう
    if (/^\/[^/]+\/[^/]+\/actions\/runs\/\d+(\/|$)/.test(currentPath()) && link.matches('a[class*="ActionList-ActionListContent"][href$="/actions/runs/' + currentPath().split('/')[5] + '"]')) return false;
    // コードスキャンのアラートの詳細の「View source」。リンク先がクエリのファイル（/blob/…）のため除外されてしまう。
    // 検出したファイル名のリンクは別の場所（.lh-default）にあり、保護したままにする
    if (CODE_SCANNING_PATH.test(currentPath()) && link.matches('.Box-header a.d-block.f6')) return false;
    // ファイルの編集画面の「Cancel changes」。リンク先が元のファイル（/blob/…）のため除外されてしまう
    if (link.matches('[class*="BlobEditor-module"][class*="_Button"]')) return false;
    // 新しいPR画面のタブ（Overview/Commits/Checks/Files changed）。リンク先が
    // /pull/123や/pull/123/commitsのためPRへのリンクとして除外されてしまうが、
    // 表示テキストは固定UIなので、言語に依存しない計測用の属性で判別して許可する。
    // 属性名は data-dd-action-name から data-telemetry-action に変わったため、両方を見る
    if (link.matches('[data-dd-action-name^="pull_requests.navigation."], [data-telemetry-action^="pull_requests.navigation."]')) {
      return false;
    }

    let url;
    try {
      url = new URL(link.getAttribute('href'), location.href);
    } catch {
      return false;
    }
    const path = trimTrailingSlash(url.pathname);

    // マージボックスの「View your comments」。表示中のPR自身へのリンクにコメントの
    // 絞り込み条件（?comments=mode:mine）を付けたボタンで、表示テキストは固定文言。
    // LinkButton全般を許可するとボタン形式のIssue/PRリンクに出るユーザー作成タイトルまで
    // 翻訳されるため、表示中のPRと同じパスでcommentsパラメーターを持つものに限る
    if (link.matches('[data-component="LinkButton"]') &&
      /^\/[^/]+\/[^/]+\/pull\/\d+$/.test(path) &&
      path === currentPath() &&
      url.searchParams.has('comments')) {
      return false;
    }

    // ディスカッション詳細で、表示中のディスカッション自身へのリンク。コメントの並び順（?sort=）と、
    // 回答へのリンク（「Answered」「View full answer」）の表示は固定文言
    if (path === currentPath() && /^\/[^/]+\/[^/]+\/discussions\/\d+$/.test(path) &&
      (link.matches('.js-discussions-goto-answer-button') ||
        (link.closest('#discussion-comment-header') && url.searchParams.has('sort')))) {
      return false;
    }

    // 新しいPR画面の右サイドバー「アクティビティ」の「Review comments」「Comments」。表示中のPR自身の
    // コメントへのリンク（#pullrequestreview-…、#issuecomment-…）で、表示テキストは件数を除き固定文言
    if (link.closest(`[data-testid="sticky-sidebar"] li${localClass('labelRow')}`) &&
      url.origin === location.origin &&
      /^\/[^/]+\/[^/]+\/pull\/\d+\/?$/.test(path) &&
      path === currentPath() &&
      /^#(issuecomment|pullrequestreview)-\d+$/.test(url.hash)) {
      return false;
    }

    // 比較画面（/compare）で、同じブランチのPRがすでにあるときに出る「View pull request」。
    // PRへのリンクだが、ボタン（btn）の表示は固定文言。同じ枠に並ぶPRのタイトルと本文の
    // リンクはボタンではない（Link--primary）ため、引き続き保護される
    if (link.matches('.btn') &&
      /^\/[^/]+\/[^/]+\/compare(\/|$)/.test(currentPath()) &&
      /^\/[^/]+\/[^/]+\/pull\/\d+$/.test(path)) {
      return false;
    }

    // マージボックスの「Resolve conflicts」。表示中のPRの/conflictsへのリンクボタンで、
    // 表示テキストは固定文言
    if (link.matches('[data-component="LinkButton"]') &&
      /^\/[^/]+\/[^/]+\/pull\/\d+\/conflicts$/.test(path) &&
      path === `${currentPath()}/conflicts`) {
      return false;
    }

    // 通知の受信トレイのサイドバー。既定のフィルターと同じ場所に、ユーザーが名前を付けたフィルターが並ぶ。
    // GitHubの既定の絞り込み条件へのリンクだけを翻訳の対象に残す。条件が既定と同じで名前だけが違う
    // フィルターは、翻訳後の表示では見分けられないため、原文で引くlookupEntryで除外する
    if (path === '/notifications' && link.matches(NOTIFICATION_FILTER_SELECTOR) &&
      !DEFAULT_NOTIFICATION_FILTERS.has(url.searchParams.get('query') || '')) {
      return true;
    }

    return /^\/[^/]+\/[^/]+\/(issues|pull|discussions)\/\d+(\/|$)/.test(path) ||
      // Issue typesとIssue fieldsの設定画面の一覧に並ぶタイプ名・フィールド名
      /^(\/organizations\/[^/]+)?\/settings\/issue-(types|fields)\/\d+$/.test(path) ||
      // Organizationのチーム名（チーム一覧の各行、チーム画面のパンくず等）。チームの
      // 「メンバー」「チーム」等のタブは/teams/<slug>/membersのように後ろに続き、
      // チーム画面のロール絞り込み（Everyone・Member等）は?query=を伴うため対象外
      (/^\/orgs\/[^/]+\/teams\/[^/]+$/.test(path) && !url.search) ||
      // 比較画面（/compare）の「Example comparisons」等に並ぶ比較範囲。表示はブランチ名・
      // タグ名などユーザーが付けた識別子。リポジトリトップの「Compare & pull request」や
      // ブランチ一覧の「New pull request」は?expand=1付きで、文言が固定のため対象外
      (/^\/[^/]+\/[^/]+\/compare\/.+$/.test(path) && !url.searchParams.has('expand')) ||
      // Organizationのカスタムプロパティ名（プロパティ定義一覧から詳細画面へのリンク）。
      // 新規作成ボタンや候補カードのリンクは/custom-propertyで終わるため対象外
      /^\/organizations\/[^/]+\/settings\/custom-property\/[^/]+$/.test(path) ||
      // リポジトリ固有の保存済みIssueビュー一覧（/issues/views）に表示されるビュー名。
      // リンク先のIDはGitHubが付与し（数値のこともbase64風のこともある）、
      // リンクの表示名はユーザーが自由に設定する。「新規作成」への固定リンクは除く
      /^\/[^/]+\/[^/]+\/issues\/views\/(?!new$)[^/]+$/.test(path) ||
      // セキュリティアドバイザリーのタイトル（アドバイザリー一覧やSecurity概要の各行）。
      // リンク先のGHSA IDはGitHubが付与し、表示名はリポジトリのメンテナーが付けたタイトル
      /^\/[^/]+\/[^/]+\/security\/advisories\/GHSA-[^/]+$/.test(path) ||
      // リリース一覧・詳細に表示されるリリース名。リンク先にはユーザーが付けた
      // タグ名が入るため、辞書キーと完全一致しても表示名を翻訳しない
      // タグ名は storage/v1.2.3 のようにスラッシュを含むことがあるため、末尾を1区間に限らない
      /^\/[^/]+\/[^/]+\/releases\/tag\/.+$/.test(path) ||
      // リリースに手動アップロードされたAssetのファイル名。末尾のパス部分は
      // ユーザーが付けた名前で、一覧・詳細のダウンロードリンクにそのまま表示される
      /^\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/.+$/.test(path) ||
      // ActionsのWorkflow名・実行名・Job名。リンク表示はWorkflow YAMLで自由に
      // 設定でき、StarやActions等の辞書キーと完全一致しうる
      /^\/[^/]+\/[^/]+\/actions\/workflows\/[^/]+$/.test(path) ||
      /^\/[^/]+\/[^/]+\/actions\/runs\/\d+(\/job\/\d+)?$/.test(path) ||
      // ユーザーまたはOrganization所有のProjects。プロジェクト名はパンくずリンク、
      // ビュー名は各ビューへのタブリンクとして表示され、どちらもユーザーが変更できる
      /^\/(users|orgs)\/[^/]+\/projects\/\d+(\/views\/\d+)?$/.test(path) ||
      // リポジトリ・OrganizationのRulesets一覧に表示されるルールセット名と、OrganizationのActionsポリシー
      // 一覧（/settings/actions/rules）に表示されるポリシー名。リンク先の数値IDはGitHubが付与し、
      // リンクの表示名はユーザーが自由に設定する
      /^\/[^/]+\/[^/]+\/settings\/(actions\/)?rules\/\d+$/.test(path) ||
      // Organizationのリポジトリポリシー名とランナーグループ名（各一覧の行）。リンク先の数値IDは
      // GitHubが付与し、表示名はユーザーが自由に設定する
      /^\/organizations\/[^/]+\/settings\/policies\/repositories\/\d+$/.test(path) ||
      /^\/organizations\/[^/]+\/settings\/actions\/runner-groups\/\d+$/.test(path) ||
      // セルフホストランナー名（一覧の各行のリンク、リポジトリ・Organization）
      /^\/[^/]+\/[^/]+\/settings\/actions\/runners\/\d+$/.test(path) ||
      // Environment一覧に表示されるEnvironment名。リンク先の数値IDはGitHubが
      // 付与し、リンクの表示名はユーザーが自由に設定する
      /^\/[^/]+\/[^/]+\/settings\/environments\/\d+\/edit$/.test(path) ||
      /^\/[^/]+\/[^/]+\/commit\/[0-9a-f]+(\/|$)/i.test(path) ||
      // Wikiページ名へのリンク（サイドバーのページ一覧等）。ページ名はユーザーが
      // 付けたタイトルであり、辞書のキーと偶然完全一致すると誤訳されうる。
      // Homeページ自体へのリンクは末尾にページ名が付かず/wikiのみになるため、
      // ページ名部分を省略可能にする。"_new"は新規ページ作成への固定リンクで
      // ページ名ではないため除外する
      /^\/[^/]+\/[^/]+\/wiki(\/(?!_new$)[^/]+)?$/.test(path) ||
      // ファイル・ディレクトリ一覧の各行へのリンク（/tree/ブランチ/パス、/blob/ブランチ/パス）。
      // ファイル名・フォルダ名はユーザーが付けたものであり、"Code"や"Packages"の
      // ように辞書キーと偶然完全一致することがある。これらの行はGitHub側で
      // aria-label="Packages, (Directory)"のような形式が付与されており、
      // [aria-label]自体はBASE_SELECTORで無条件に許可されているため、
      // ファイル名・フォルダ名のテキストノードまでTreeWalkerで走査され誤訳が
      // 発生していた。isExcludedElementはtranslateElement呼び出し自体を止める
      // ため、この行はaria-label属性・可視テキストとも一切書き換えなくなる
      /^\/[^/]+\/[^/]+\/(tree|blob)\/.+/.test(path) ||
      // 自動化の一覧などに並ぶ自動化名（/agents/automations/<ID>）。IDはGitHubが付与し、表示名は
      // ユーザーが付ける。リポジトリ名がsettingsなどで拡張スコープになると、リンク全体が翻訳対象になる。
      // 新規作成（/new）と、詳細画面の「編集」（/<ID>/edit）・バージョン（/<ID>/history/…）へのリンクは対象外
      /^\/[^/]+\/[^/]+\/agents\/automations\/(?!new\/?$)[^/]+\/?$/.test(path) ||
      // Issue/PR一覧の各行に付くマイルストーンリンク（/owner/repo/milestones/<name>）。
      // GitHubはID（/milestone/2、単数形）ではなくユーザーが付けたマイルストーン名を
      // スラッグとしてそのままリンク先に使うため、"Actions"や"Draft"等の辞書キーと
      // 偶然完全一致すると誤訳されうる。新規作成への固定リンク（.../milestones/new）
      // はマイルストーン名ではないため除外対象から外す
      /^\/[^/]+\/[^/]+\/milestones?\/(?!new$)[^/]+$/.test(path);
  }

  // Pull requests/Issues/リポジトリのダッシュボード（サイドバーaside）には、
  // GitHub固定のフィルターリンク（Inbox、Assigned to me等）を並べたnavと、
  // ユーザーが名前を付けて保存した「Views」の一覧を並べたnavの2つが並ぶ。
  // 後者はユーザーが自由に名付けられるため、"My repositories"のように辞書の
  // キーと偶然完全一致すると誤訳されうる。両navにはハッシュ化されたPrimerの
  // 汎用クラスしか付いておらずCSSセレクタでは区別できないが、GitHub側の実装で
  // 固定リンクのnavが常にaside内で最初のnavとしてレンダリングされ、保存された
  // Viewsのnavはそれ以降に続くため、aside内で2番目以降のnavをユーザー作成
  // コンテンツとして除外する
  function isSavedViewsLink(el) {
    if (!/^\/(pulls|issues|repos)(\/|$)/.test(currentPath())) return false;

    const nav = el.closest('nav');
    if (!nav) return false;
    const aside = nav.closest('aside');
    if (!aside) return false;
    return aside.querySelector('nav') !== nav;
  }

  // ActionsのJobログではユーザー定義StepとGitHub固定Stepが同じ要素構造を使う。
  // 固定の開始・終了Stepは翻訳対象に残し、それ以外のWorkflow YAML由来の名前を保護する
  function isWorkflowUserStep(el) {
    const stepName = el.closest('.CheckStep-titleName');
    if (!stepName) return false;
    const text = stepName.textContent.trim();
    return text !== 'Set up job' && text !== 'Complete job';
  }

  // Organizationのディスカッション設定で、ソースリポジトリの選択ボタン内の表示欄。
  // 未選択時は固定ラベル「Choose a repository」、選択後は同じ要素にリポジトリ名が入るため、
  // 固定ラベルのとき以外は保護する。訳したあとの表示も固定ラベルと一致しなくなるが、
  // 訳文は辞書キーと一致しないため、保護しても結果は変わらない
  function isSelectedDiscussionSourceRepository(el) {
    if (!/^\/organizations\/[^/]+\/settings\/discussions$/.test(currentPath())) return false;
    const display = el.closest('#js-selected-repository-name');
    return Boolean(display) && normalizeText(display.textContent) !== 'Choose a repository';
  }

  // グローバルパンくずのリポジトリ切り替えは、候補listboxに用途を示す属性がなく、
  // ダイアログ名も動的ID経由のaria-labelledbyで付く。専用のトリガーボタンが開いて
  // いる間だけ、同時に表示されているSelectPanel内のoptionをリポジトリ名として保護する
  function isRepositorySwitcherOption(el) {
    const option = el.closest('[role="option"]');
    if (!option || !option.closest('[class*="prc-SelectPanel-Overlay-"]')) return false;
    return Boolean(document.querySelector('[class*="repoPickerDropdownButton"][aria-expanded="true"]'));
  }

  // 自動化の実行履歴（/agents/automation-runs）の絞り込みで、「Automation」ボタンから開くメニュー。
  // 候補は自動化名（ユーザーが付ける名前）だが、メニューはポータルに描画され、Status・Severityの
  // メニューと属性が同じで区別できない。メニューのaria-labelledbyが指すボタンが、絞り込みボタンの
  // 並び（filters__）の先頭にあるとき（Automation、Status、Severityの順）だけ候補を保護する
  function isAutomationRunsAutomationFilterOption(el) {
    if (!/^\/[^/]+\/[^/]+\/agents\/automation-runs\/?$/.test(currentPath())) return false;
    const menu = el.closest('[role="menu"][aria-labelledby]');
    if (!menu) return false;
    const button = document.getElementById(menu.getAttribute('aria-labelledby'));
    const filters = button?.closest(localClass('filters'));
    return Boolean(filters) && filters.querySelector('button') === button;
  }

  const STANDARD_DISCUSSION_CATEGORIES = new Set([
    'announcements', 'general', 'ideas', 'polls', 'q-a', 'q&a', 'show-and-tell'
  ]);

  // Discussionカテゴリはリポジトリ管理者が作成・命名できる。一方、GitHub標準の
  // 6カテゴリは辞書で意図的に翻訳しているため、標準スラッグ以外だけを保護する。
  // 一覧のカテゴリリンク、新規Discussionのカテゴリカード、検索リンクに対応する
  function isCustomDiscussionCategory(el) {
    // Discussion詳細の右サイドバーで「カテゴリ」の歯車から開く変更メニュー。
    // 候補ボタンはフォームのhidden inputに数値IDしか持たないため、絵文字（g-emoji）を
    // 除いたボタン内のカテゴリ名テキストで標準カテゴリかを判定する
    const categoryOption = el.closest('#change-discussion-category [role="menuitemcheckbox"]');
    if (categoryOption) {
      const walker = document.createTreeWalker(categoryOption, NodeFilter.SHOW_TEXT);
      let node;
      let name = '';
      while ((node = walker.nextNode())) {
        if (node.parentElement.closest('g-emoji')) continue;
        name += node.textContent;
      }
      name = name.trim().toLowerCase().replaceAll(' ', '-');
      return Boolean(name) && !STANDARD_DISCUSSION_CATEGORIES.has(name);
    }

    // カテゴリ別のDiscussion一覧（/discussions/categories/<スラッグ>）の見出し。
    // 見出しはカテゴリ名そのものなので、URLのスラッグで標準カテゴリかを判定する
    const categoryPage = currentPath().match(/^\/[^/]+\/[^/]+\/discussions\/categories\/([^/]+)$/);
    if (categoryPage && el.closest('h2#discussions-list')) {
      return !STANDARD_DISCUSSION_CATEGORIES.has(decodeURIComponent(categoryPage[1]).toLowerCase());
    }

    // セクション作成・編集画面のカテゴリチェック項目。数値IDしか持たないため、
    // labelの先頭テキストノードにあるカテゴリ名で標準カテゴリかを判定する
    if (/^\/[^/]+\/[^/]+\/discussions\/sections\/(new|\d+\/edit)$/.test(currentPath())) {
      const label = el.closest('label');
      const checkbox = label?.querySelector('input[name="section[category_ids][]"]');
      if (checkbox) {
        const nameNode = [...label.childNodes]
          .find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        const name = (nameNode?.textContent || '').trim().toLowerCase().replaceAll(' ', '-');
        return Boolean(name) && !STANDARD_DISCUSSION_CATEGORIES.has(name);
      }
    }

    // カテゴリ管理一覧はリンク先が数値IDのためURLからスラッグを取得できない。
    // 各行のEditリンクに含まれるカテゴリ名で標準カテゴリかを判定し、カスタム行では
    // 名前だけでなく管理者が入力した説明もまとめて保護する
    if (/^\/[^/]+\/[^/]+\/discussions\/categories$/.test(currentPath())) {
      const row = el.closest('li.Box-row');
      const editLink = row?.querySelector('a[aria-label^="Edit "][aria-label$=" category"]');
      if (editLink) {
        const name = editLink.getAttribute('aria-label').slice(5, -9).toLowerCase().replaceAll(' ', '-');
        return !STANDARD_DISCUSSION_CATEGORIES.has(name);
      }
    }

    let link = el.closest('a[href]');
    let protectCard = false;
    if (!link) {
      const card = el.closest('li');
      link = card?.querySelector('a:is([href*="/discussions/new?category="], [href*="/discussions/new/?category="])') || null;
      protectCard = Boolean(link);
    }
    if (!link) return false;

    let url;
    try {
      url = new URL(link.getAttribute('href'), location.href);
    } catch {
      return false;
    }

    const path = trimTrailingSlash(url.pathname);
    const categoryPath = path.match(/^\/[^/]+\/[^/]+\/discussions\/categories\/([^/]+)$/);
    if (categoryPath) return !STANDARD_DISCUSSION_CATEGORIES.has(categoryPath[1]);

    if (/^\/[^/]+\/[^/]+\/discussions\/new$/.test(path)) {
      const category = url.searchParams.get('category');
      return protectCard && Boolean(category) && !STANDARD_DISCUSSION_CATEGORIES.has(category);
    }

    if (/^\/[^/]+\/[^/]+\/discussions$/.test(path)) {
      const query = url.searchParams.get('discussions_q') || '';
      const match = query.match(/category:(?:"([^"]+)"|([^\s]+))/);
      const name = (match?.[1] || match?.[2] || '').toLowerCase().replaceAll(' ', '-');
      return Boolean(name) && !STANDARD_DISCUSSION_CATEGORIES.has(name);
    }
    return false;
  }

  // 「Make a copy」ダイアログの箇条書きの形をしたliでも、オーナー候補と区別できる固定の説明文だけを許可する。
  // li内の<label>等から判定されることもあるため、li自身ではなく最も近い箇条書きのliで文言を確かめる
  function isUnlistedProjectCopyItem(el) {
    if (!PROJECT_SETTINGS_PATH.test(currentPath())) return false;
    const item = el.closest(PROJECT_COPY_LIST_ITEM);
    return Boolean(item) && !PROJECT_COPY_LIST_TEXT.has(normalizeText(item.textContent));
  }

  // 除外セレクターに一致する要素の中か（自分自身を含む）。除外セレクターは長く、要素ごとにclosestで祖先を
  // たどり直すと時間がかかるので、1回の処理の間（withTranslationPass）は、最初に調べたときの結果を使い回す。
  // 英語のaria-labelで指定したセレクターは、拡張機能自身がそのaria-labelを訳すと一致しなくなる。外側の要素の処理で
  // 子孫のテキストを先に調べていれば、訳したあとも同じ走査の中では除外したままになるが、次の走査（あとから追加された
  // 要素など）では除外できない。そのため、除外セレクターは言語に依存しない属性で指定する
  function isInExcludedArea(el) {
    const selector = getExcludeSelector();
    if (!translationPass) return Boolean(el.closest(selector));
    const { excluded } = translationPass;
    const checked = [];
    let result = false;
    for (let node = el; node; node = node.parentElement) {
      if (excluded.has(node)) {
        result = excluded.get(node);
        break;
      }
      checked.push(node);
      if (node.matches(selector)) {
        result = true;
        break;
      }
    }
    for (const node of checked) excluded.set(node, result);
    return result;
  }

  function isExcludedElement(el) {
    return !el || isInExcludedArea(el) ||
      isUnlistedProjectCopyItem(el) ||
      isUserContentLink(el) || isSavedViewsLink(el) || isWorkflowUserStep(el) || isRepositorySwitcherOption(el) ||
      isSelectedDiscussionSourceRepository(el) || isCustomDiscussionCategory(el) ||
      isAutomationRunsAutomationFilterOption(el);
  }

  // 拡張自身が書き換えたテキストノード。書き込みはcharacterDataミューテーションとして
  // 観測されるが、再走査しても結果は変わらないため、翻訳処理の直後にこれらの
  // レコードだけを捨てて無駄な再走査（許可リスト祖先全体の再走査）を防ぐ
  const selfWrittenNodes = new Set();

  // 拡張自身が書き込んだ訳文。次の走査で、表示中の訳文をあらためて辞書キーとして
  // 引かないために使う。ユーザー辞書で「Code」の訳を「Settings」のように別のキーと
  // 同じ文字列にすると、引き直したときに「設定」へ変わり、Alt+クリックの編集対象も
  // 「Settings」へずれるため。GitHubが同じ箇所を原文で描き直したときは値が
  // 変わるので、通常どおり翻訳される。
  // タグを含む文の子テキストノードは、表示が変わらなかった（書き込まなかった）場合も
  // 処理済みとしてここに入れる（理由はtranslateMixedContentを参照）
  const writtenTexts = new WeakMap(); // テキストノード -> 書き込んだ（処理済みの）値
  const writtenAttributes = new WeakMap(); // 要素 -> Map(属性名・'value' -> { written, original })
  // 上の記録を持ちうる要素（translateElementが書き換える属性）
  const WRITTEN_ATTRIBUTE_SELECTOR = '[aria-label], [placeholder], [data-confirm], [title], input, [data-content], [data-text]';
  // 全文で処理したノードをDOM順に記録する。自己マッピングや訳文と原文が同じ部分も、
  // 全文の一致が外れたときに個別翻訳の対象に戻すため、書き換えの有無にかかわらず保持する。
  const mixedWrites = new WeakMap(); // 要素 -> { entries, children, inlineParents }
  // 個別翻訳に戻ったあとも、リンク等の内側の変更で外側の文を再照合する
  const inlineSentences = new WeakSet();
  // 元の要素と移動先のどちらを先に走査しても、移動したノード自身から原文を取り出せるようにする
  const mixedOrigins = new WeakMap(); // テキストノード -> { owner, parent, original, written }
  // 個別に訳したあとで隣のノードが追加・変更されても、空白を含む原文で全文を引く
  const singleOriginals = new WeakMap();
  function sourceText(node) {
    return isOwnText(node) ? singleOriginals.get(node) ?? node.nodeValue : node.nodeValue;
  }
  // 全文で訳した文の一部も含めて、訳す前の文字を返す
  function originalText(node) {
    const origin = mixedOrigins.get(node);
    return origin && origin.written === node.nodeValue ? origin.original : sourceText(node);
  }
  function isOwnText(node) {
    return writtenTexts.has(node) && writtenTexts.get(node) === node.nodeValue;
  }

  function rememberAttribute(el, name, written, original) {
    let attributes = writtenAttributes.get(el);
    if (!attributes) {
      attributes = new Map();
      writtenAttributes.set(el, attributes);
    }
    attributes.set(name, { written, original });
  }

  function isOwnAttribute(el, name, value) {
    return writtenAttributes.get(el)?.get(name)?.written === value;
  }

  // 要素の属性を原文に戻す。ページ側が書き換えた値は残す
  function restoreAttributes(el) {
    for (const [name, { written, original }] of writtenAttributes.get(el) ?? []) {
      if (name === 'value') {
        if (el.value === written) writePageAttribute(el, name, original);
      } else if (el.getAttribute(name) === written) {
        writePageAttribute(el, name, original);
      }
    }
    writtenAttributes.delete(el);
  }

  // 値が変わるときだけ書き込む。nodeValueへの代入は同じ文字列でも
  // characterDataミューテーションを発火させる仕様のため、辞書に
  // "Wiki": "Wiki" のような自己マッピング（意図的に未翻訳の固有名詞）が
  // あると収束せず、requestAnimationFrameが実行されるたびに同じ処理が続く。
  // 表示は一切変わらないので気づきにくいが、不要な再走査が継続する。
  // "Wikis" -> "Wiki" のように訳文が別のキーでもある場合も、2巡目でここに
  // 到達して同じループになるため、書き込み直前の比較で止めるのが確実
  function setNodeValue(node, value) {
    if (node.nodeValue === value) return;
    node.nodeValue = value;
    selfWrittenNodes.add(node);
    writtenTexts.set(node, value);
  }

  // ==== Alt+クリックによる訳の編集 ====
  //
  // 翻訳した要素ごとに、表示中の訳文の辞書キーを記録する。
  // slotは翻訳した箇所（テキストノード、または'value'・'placeholder'・'mixed'）
  const translatedSources = new WeakMap();

  function trackSource(el, slot, dictKey, isCurrent) {
    if (!el || !dictKey) return;
    // 全文照合に進めない構造でも、個別訳を記録したspanの除外・解除には追従する
    if (slot.nodeType === Node.TEXT_NODE || slot === 'mixed') {
      const span = el.closest(INLINE_SPAN_SELECTOR);
      if (span) responsiveSpans.add(span);
    }
    let slots = translatedSources.get(el);
    if (!slots) {
      slots = new Map();
      translatedSources.set(el, slots);
    }
    slots.set(slot, { dictKey, isCurrent });
  }

  // テキストノードに今表示している文言の辞書キーを、そのノードの親要素に記録する
  function trackTextNode(node, dictKey) {
    const el = node.parentElement;
    const written = node.nodeValue;
    trackSource(el, node, dictKey, () => node.parentElement === el && node.nodeValue === written);
  }

  // クリックされた位置から祖先をたどり、訳文が今も表示されている最も近い要素の辞書キーを返す
  function findTranslatedKeys(target) {
    const start = target instanceof Element ? target : target?.parentElement;
    // 除外したspanをクリックしても、外側のボタン等の別の訳を編集しない
    if (responsiveSpanOf(start) && isExcludedElement(start)) return [];
    for (let el = start; el; el = el.parentElement) {
      const slots = translatedSources.get(el);
      if (!slots) continue;
      const keys = [];
      for (const [slot, { dictKey, isCurrent }] of slots) {
        if (isCurrent()) keys.push(...[dictKey].flat());
        else slots.delete(slot);
      }
      if (keys.length > 0) return [...new Set(keys)];
    }
    return [];
  }

  // 編集ダイアログ。GitHubのCSSの影響を受けないようShadow DOMに描画し、
  // ページのCSP（style-src）に左右されないよう、スタイルは<style>ではなくCSSOMで設定する
  const EDITOR_PALETTE = {
    light: { bg: '#ffffff', fg: '#1f2328', muted: '#59636e', border: '#d1d9e0', field: '#f6f8fa', primary: '#1f883d', primaryFg: '#ffffff', danger: '#d1242f', link: '#0969da' },
    dark: { bg: '#151b23', fg: '#f0f6fc', muted: '#9198a1', border: '#3d444d', field: '#0d1117', primary: '#238636', primaryFg: '#ffffff', danger: '#f85149', link: '#4493f8' }
  };

  function editorTheme() {
    const mode = document.documentElement.getAttribute('data-color-mode');
    if (mode === 'dark') return EDITOR_PALETTE.dark;
    if (mode === 'light') return EDITOR_PALETTE.light;
    const prefersDark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? EDITOR_PALETTE.dark : EDITOR_PALETTE.light;
  }

  function createEl(tag, style = {}, props = {}) {
    const el = document.createElement(tag);
    Object.assign(el.style, style);
    Object.assign(el, props);
    return el;
  }

  let editorHost = null;
  // 保存は同時に1件だけ。権限確認・辞書の読み込み中はキャンセルできるが、書き込み開始後は完了を待つ
  let editorSave = null;
  // 設定変更と訳の保存によるリロードをまとめる。保存に失敗した場合も、入力とエラーを消さない。
  // 除外によるリロードだけは、編集中に解除されたり別のページへ移ったりしたら取り消す
  let deferReloadUntilClose = false;
  let reloadRequested = false;
  let deferredExclusionPath = null;
  function reloadIfReady() {
    if (isPaused() || deferReloadUntilClose) return false;
    const reloadExcluded = deferredExclusionPath === location.pathname && isCurrentPageExcluded();
    deferredExclusionPath = null;
    if (!reloadRequested && !reloadExcluded) return false;
    reloadRequested = false;
    location.reload();
    return true;
  }

  // openEditorを呼ぶたびに増やす。ユーザー辞書の読み込みを待つ間に次のAlt+クリックが
  // あれば、古い呼び出しはダイアログを作らずに終える（2つ重なって片方が残らないように）
  let editorSeq = 0;
  // ダイアログを開く前にフォーカスがあった要素。閉じたらそこへ戻す
  let focusBeforeEditor = null;

  function closeEditor() {
    if (!editorHost || (editorSave?.writing && !stopped)) return;
    editorSave?.resume?.();
    editorSave = null;
    // 先にnullにする。取り除くとdialogのcloseイベントが発生し、ここへ再び入るため
    const host = editorHost;
    editorHost = null;
    deferReloadUntilClose = false;
    host.remove();
    const previous = focusBeforeEditor;
    focusBeforeEditor = null;
    if (previous?.isConnected && typeof previous.focus === 'function') previous.focus();
    reloadIfReady();
  }

  // Tab・Shift+Tabでフォーカスがダイアログの外（GitHubのページ）へ出ないよう、端で反対側へ戻す
  function trapFocus(event, shadow, panel) {
    const focusables = [...panel.querySelectorAll('select, textarea, input, button')]
      .filter((el) => !el.disabled);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = shadow.activeElement;
    if (event.shiftKey ? active === first || !focusables.includes(active) : active === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  /**
   * @param {string[]} keys クリックした要素に表示中の訳文の辞書キー
   * @param {string} language 言語コード
   * @param {Record<string, string>} bundled 同梱辞書
   */
  async function openEditor(keys, language, bundled) {
    const {
      buildIssueUrl, getMessage, loadUserDictionary, saveUserEntries, updateUserEntry, validateNoCycle
    } = globalThis.GitHubUITranslator;
    const editable = keys.filter((key) => key in bundled);
    if (editable.length === 0) return;
    const seq = ++editorSeq;
    const previousFocus = document.activeElement;

    // ほかのタブやオプションページで保存された訳を表示するよう、開くたびに読み直す
    const entries = { ...(await loadUserDictionary(language)) };
    if (seq !== editorSeq || isPaused() || editorSave) return;
    closeEditor();
    focusBeforeEditor = previousFocus;
    const theme = editorTheme();
    const font = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif';

    editorHost = createEl('div', { all: 'initial' });
    editorHost.setAttribute('data-github-ui-translator-editor', '');
    const shadow = editorHost.attachShadow({ mode: 'open' });

    // 背景は<dialog>にしてshowModal()で開く。GitHubがshowModal()で開いたダイアログの中の訳を
    // Alt+クリックしたとき、通常の要素はトップレイヤーの外でinert（操作不可）になり、z-indexでも
    // 前面に出せないため。ダイアログ自体を画面全体に広げ、半透明の背景として使う
    const backdrop = createEl('dialog', {
      position: 'fixed', inset: '0', zIndex: '2147483647', background: 'rgba(1, 4, 9, 0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: font,
      width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none',
      margin: '0', padding: '0', border: 'none', boxSizing: 'border-box', color: 'inherit'
    });
    const panel = createEl('div', {
      width: 'min(520px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 32px)', overflow: 'auto',
      boxSizing: 'border-box', padding: '16px', borderRadius: '12px', border: `1px solid ${theme.border}`,
      background: theme.bg, color: theme.fg, fontSize: '14px', lineHeight: '1.5',
      boxShadow: '0 8px 24px rgba(1, 4, 9, 0.3)'
    });
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', getMessage('editorTitle'));

    const heading = createEl('div', { fontWeight: '600', fontSize: '16px', margin: '0 0 12px' }, { textContent: getMessage('editorTitle') });
    const label = (text) => createEl('div', { fontSize: '12px', color: theme.muted, margin: '8px 0 2px' }, { textContent: text });
    const valueBox = () => createEl('div', {
      padding: '6px 8px', borderRadius: '6px', background: theme.field, border: `1px solid ${theme.border}`,
      wordBreak: 'break-word', whiteSpace: 'pre-wrap'
    });

    // 1つの要素に複数の訳文（ボタンのラベルとplaceholder等）があれば、編集する原文を選ばせる
    const keySelect = createEl('select', {
      width: '100%', padding: '4px 6px', borderRadius: '6px', border: `1px solid ${theme.border}`,
      background: theme.field, color: theme.fg, font: 'inherit'
    });
    editable.forEach((key) => keySelect.appendChild(createEl('option', {}, { value: key, textContent: key })));
    const sourceBox = valueBox();
    const bundledBox = valueBox();
    const textarea = createEl('textarea', {
      width: '100%', boxSizing: 'border-box', minHeight: '64px', padding: '6px 8px', borderRadius: '6px',
      border: `1px solid ${theme.border}`, background: theme.field, color: theme.fg, font: 'inherit', resize: 'vertical'
    });
    textarea.setAttribute('aria-label', getMessage('yourTranslationLabel'));
    const keepRow = createEl('label', { display: 'flex', alignItems: 'center', gap: '6px', margin: '8px 0 0', cursor: 'pointer' });
    const keepCheckbox = createEl('input', {}, { type: 'checkbox' });
    keepRow.append(keepCheckbox, createEl('span', {}, { textContent: getMessage('keepEnglishLabel') }));
    const errorBox = createEl('div', { color: theme.danger, fontSize: '12px', minHeight: '18px', margin: '4px 0 0' });
    errorBox.setAttribute('role', 'alert');
    const hint = createEl('div', { fontSize: '12px', color: theme.muted, margin: '4px 0 12px' }, { textContent: getMessage('editorHint') });

    const button = (text, primary = false) => createEl('button', {
      padding: '5px 12px', borderRadius: '6px', font: 'inherit', fontSize: '13px', cursor: 'pointer',
      border: `1px solid ${primary ? 'transparent' : theme.border}`,
      background: primary ? theme.primary : theme.field, color: primary ? theme.primaryFg : theme.fg
    }, { type: 'button', textContent: text });
    const issueButton = button(getMessage('suggestImprovementButton'));
    const resetButton = button(getMessage('resetToBundledButton'));
    const cancelButton = button(getMessage('cancelButton'));
    const saveButton = button(getMessage('saveButton'), true);
    const actions = createEl('div', { display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' });
    actions.append(issueButton, resetButton, cancelButton, saveButton);

    panel.append(heading);
    if (editable.length > 1) panel.append(label(getMessage('originalTextLabel')), keySelect);
    else panel.append(label(getMessage('originalTextLabel')), sourceBox);
    panel.append(
      label(getMessage('bundledTranslationLabel')), bundledBox,
      label(getMessage('yourTranslationLabel')), textarea,
      keepRow, errorBox, hint, actions
    );
    backdrop.appendChild(panel);
    shadow.appendChild(backdrop);

    const currentKey = () => (editable.length > 1 ? keySelect.value : editable[0]);
    function refresh() {
      const key = currentKey();
      const entry = entries[key];
      sourceBox.textContent = key;
      bundledBox.textContent = bundled[key];
      keepCheckbox.checked = entry?.t === null;
      textarea.value = entry && entry.t !== null ? entry.t : bundled[key];
      textarea.disabled = keepCheckbox.checked;
      resetButton.disabled = !entry;
      resetButton.style.opacity = entry ? '1' : '0.5';
      resetButton.style.cursor = entry ? 'pointer' : 'default';
      errorBox.textContent = '';
    }
    keySelect.addEventListener('change', refresh);
    keepCheckbox.addEventListener('change', () => {
      textarea.disabled = keepCheckbox.checked;
    });

    function pendingValue() {
      return keepCheckbox.checked ? null : textarea.value;
    }

    function setSaving(saving) {
      for (const control of [keySelect, keepCheckbox, issueButton, saveButton]) control.disabled = saving;
      textarea.disabled = saving || keepCheckbox.checked;
      resetButton.disabled = saving || !entries[currentKey()];
      cancelButton.disabled = false;
      // 操作中のボタンを無効にしても、Escなどのキー操作をダイアログ内で受け取れるようにする
      if (saving) cancelButton.focus();
      else (textarea.disabled ? keepCheckbox : textarea).focus();
    }

    // 保存したらこのタブだけをリロードして反映する（ほかのタブはリロードしない。
    // 理由はファイル末尾のstorage.onChangedを参照）。保存するのは編集した項目だけなので、
    // ほかのタブやオプションページで同時に保存された別の項目は消えない。
    // 保存に失敗したら（容量超過など）、ダイアログと入力を残してエラーを表示する
    async function commit(value) {
      if (stopped || editorHost !== host || editorSave) return;
      // 原文と訳はボタンを押した時点の組み合わせを使う
      const key = currentKey();
      const result = updateUserEntry({}, key, bundled[key], value);
      if (result.error) {
        errorBox.textContent = getMessage(result.error);
        return;
      }
      const save = { writing: false, resume: null };
      editorSave = save;
      deferReloadUntilClose = true;
      setSaving(true);
      errorBox.textContent = '';
      try {
        while (editorSave === save) {
          if (accessCheckPending) {
            // 許可、またはダイアログを閉じたときに再開する。閉じていればループを抜ける
            await new Promise((resolve) => { save.resume = resolve; });
            save.resume = null;
            continue;
          }
          // 読み込み中に権限確認が始まったら、ほかのタブの変更も含めて最新の辞書で循環を判定し直す
          const seq = accessCheckSeq;
          const latest = await loadUserDictionary(language);
          if (editorSave !== save) return;
          if (!host.isConnected) {
            closeEditor();
            return;
          }
          if (seq !== accessCheckSeq) continue;
          const cycle = validateNoCycle(bundled, latest, key, result.entries[key]);
          if (cycle) {
            errorBox.textContent = getMessage(cycle);
            return;
          }
          save.writing = true;
          cancelButton.disabled = true;
          await saveUserEntries(language, { [key]: result.entries[key] });
          if (editorSave !== save) return;
          editorSave = null;
          reloadRequested = true;
          closeEditor();
          return;
        }
      } catch (e) {
        if (editorSave !== save) return;
        console.error('[GitHub UI Translator] 訳を保存できませんでした', e);
        errorBox.textContent = getMessage('userDictSaveError');
      } finally {
        if (editorSave === save) {
          editorSave = null;
          setSaving(false);
        }
      }
    }
    saveButton.addEventListener('click', () => commit(pendingValue()));
    resetButton.addEventListener('click', () => commit(undefined));
    cancelButton.addEventListener('click', closeEditor);
    issueButton.addEventListener('click', () => {
      const key = currentKey();
      const value = pendingValue();
      const { normalizeTranslation, validateTranslation } = globalThis.GitHubUITranslator;
      const suggested = value === null ? null : normalizeTranslation(value);
      if (suggested !== null) {
        const error = validateTranslation(key, suggested);
        if (error) {
          errorBox.textContent = getMessage(error);
          return;
        }
      }
      const url = buildIssueUrl(language, [{ source: key, current: bundled[key], suggested }], chrome.runtime.getManifest?.().version);
      if (!url) {
        errorBox.textContent = getMessage('issueTooLongError');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    // 背景のクリックで閉じるのは、押したときも背景だった場合だけにする。入力欄で文字を
    // ドラッグ選択してパネルの外で離すと、clickは共通の祖先である背景で発生するため、
    // targetだけで判定すると入力中の訳ごと閉じてしまう
    let pressedOnBackdrop = false;
    backdrop.addEventListener('mousedown', (event) => {
      pressedOnBackdrop = event.target === backdrop;
    });
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop && pressedOnBackdrop) closeEditor();
      pressedOnBackdrop = false;
    });
    // GitHubのキーボードショートカット（"s"で検索等）が入力中に反応しないよう、ダイアログ外へ伝えない
    backdrop.addEventListener('keydown', (event) => {
      event.stopPropagation();
      // 日本語・中国語・韓国語の変換をEscで取り消したときは閉じない
      // （SafariはisComposingがfalseのことがあるため、keyCode 229も確認する）
      if (event.key === 'Escape' && !event.isComposing && event.keyCode !== 229) {
        // keydownを取り消し、ブラウザーの閉じる要求（cancel）を起こさない。起こすと、編集画面を
        // 閉じたあとで前面になったGitHubのモーダルまで同じEscapeで閉じてしまう
        event.preventDefault();
        closeEditor();
      } else if (event.key === 'Tab') trapFocus(event, shadow, panel);
    });
    // Escapeでブラウザーがダイアログを閉じようとするとcancelが発生する。閉じるかどうかは上の
    // keydownで決める（IMEの変換の取り消しでは閉じない）ので、ここでは止める。それでも
    // ブラウザーが閉じた場合（連続したEscape等）は、closeを受けて後片付けする
    backdrop.addEventListener('cancel', (event) => event.preventDefault());
    backdrop.addEventListener('close', () => {
      if (editorHost === host) closeEditor();
    });

    refresh();
    const host = editorHost;
    document.body.appendChild(host);
    if (typeof backdrop.showModal === 'function') backdrop.showModal();
    else backdrop.setAttribute('open', '');
    // 「英語のまま表示」の項目では入力欄が無効でfocus()が効かず、フォーカスがGitHub側に残って
    // Escapeも届かないため、そのときは「英語のまま表示」のチェックボックスへ入れる
    (textarea.disabled ? keepCheckbox : textarea).focus();
  }

  function enableAltClickEditor(language, bundled) {
    // キャプチャーで先に受け取り、リンクの遷移やAlt+クリックでのダウンロードを止める。
    // 訳文を表示していない場所のAlt+クリックには何もしない
    window.addEventListener('click', (event) => {
      if (isPaused() || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
      checkNavigation();
      if (isPaused() || reloadPendingPath !== null) return;
      if (editorHost && event.composedPath().includes(editorHost)) return;
      const keys = findTranslatedKeys(event.target).filter((key) => key in bundled);
      if (keys.length === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      openEditor(keys, language, bundled).catch((e) => {
        console.error('[GitHub UI Translator] 編集ダイアログを開けませんでした', e);
      });
    }, { capture: true, signal: stopSignal });
  }

  // cloak.jsが先に読み込み始めた同梱辞書があれば使い、なければ（読み込めなかったとき、言語が違うときも）ここで読み込む
  async function takeBundledDictionary(language) {
    const preloaded = await globalThis.GitHubUITranslatorCloak?.takeDictionary(language);
    return preloaded ?? globalThis.GitHubUITranslator.loadBundledDictionary(language);
  }

  // このページを開いたあとに、ほかのタブなどでユーザー辞書が変わったか。変わったら、先に読み込んだ全項目は使わない
  let userDictionaryChanged = false;

  // 同梱辞書を読み込み、ユーザー辞書（オプションページやAlt+クリックで編集した訳）を
  // 重ねる。同梱辞書はプロトタイプなしオブジェクトで返る（理由はshared.jsを参照）。
  // ユーザー辞書が読めなくても、同梱辞書だけで翻訳を続ける。
  // storedは、ページを開いたときに除外と一緒に読み込んだ全項目。渡されたら、ユーザー辞書を読み込み直さずに取り出す
  async function loadDictionary(language, stored) {
    const { loadUserDictionary, mergeDictionaries, userEntriesFromItems } = globalThis.GitHubUITranslator;
    let bundled;
    try {
      bundled = await takeBundledDictionary(language);
    } catch (e) {
      console.error('[GitHub UI Translator] 辞書の読み込みに失敗しました', e);
      return { dict: {}, bundled: {} };
    }
    try {
      const userEntries = stored && !userDictionaryChanged ? userEntriesFromItems(stored, language) : await loadUserDictionary(language);
      const { dictionary, rejected } = mergeDictionaries(bundled, userEntries);
      if (rejected.length > 0) {
        console.warn('[GitHub UI Translator] 訳文が循環するため、ユーザー辞書の次の訳を無視しました', rejected);
      }
      return { dict: dictionary, bundled };
    } catch (e) {
      console.error('[GitHub UI Translator] ユーザー辞書の読み込みに失敗しました', e);
      return { dict: bundled, bundled };
    }
  }

  // 言語が未設定（ポップアップで一度も選んでいない）場合は、ブラウザーの表示言語から
  // 初期言語を決める。storageには書き込まず、ユーザーが選ぶまで毎回判定する。
  // 対応する辞書がなければlanguageはnullのままで、翻訳しない。
  // storedは、除外と一緒に読み込んだ全項目（loadInitialExclusionsを参照）
  async function getSettings() {
    const [settings, stored] = await Promise.all([
      new Promise((resolve) => {
        chrome.storage.local.get(
          { enabled: true, language: null, translateGlobalHeader: true, editOnAltClick: true },
          (result) => resolve(result)
        );
      }),
      loadInitialExclusions()
    ]);
    // 除外はloadInitialExclusionsが読み込んだ時点で反映している（言語の判定や設定の読み込みを待ってから
    // 入れると、その間に受け取った変更を古い値で上書きするため）
    if (settings.enabled && !settings.language) {
      // cloak.jsが決めていれば使い、languages.jsonを読み込まない
      const decided = globalThis.GitHubUITranslatorCloak?.defaultLanguage;
      settings.language = decided === undefined ? await globalThis.GitHubUITranslator.getDefaultLanguage() : decided;
    }
    return { settings, stored };
  }

  // 文中にリンク等が入るとテキストノードが「前半 / リンク文言 / 句点」に分割され、
  // 1行キーの完全一致では訳せない。そこで子ノードを連結した
  // "前半 <a>リンク文言</a>." 形式のタグ付きキーで文全体を照合する。
  // 要素ノードは移動・生成せず既存テキストノードの値だけを書き換えるため、
  // 訳文はタグの種類と順序を原文と揃える必要がある（scripts/validate.mjsで検証）
  const INLINE_TAGS = new Set(['A', 'B', 'BUTTON', 'CODE', 'EM', 'I', 'KBD', 'STRONG']);
  const INLINE_TAG_PATTERN = /<([a-z]+)>([^<]*)<\/\1>/g;
  // <span>は用途が広くユーザーの内容も入るため、画面幅で表示を切り替えるもの
  // （"Switch <span class="d-none d-md-inline">settings </span>context"）と、後継者の同意文
  // （/settings/admin）で選んだユーザー名に差し替わるもの、パスワードの条件（<password-strength>が
  // 入力に合わせて色のクラスだけを切り替える）、<kbd>の直前にある読み上げ用のキーの名前
  // （"<span class="sr-only">option up</span><kbd>⌥</kbd>"）、ディスカッションの状態の「by」
  // （"Answered <span class="color-fg-muted">by</span> <a>名前</a>"）、件数と語が分かれている箇所
  // （マイルストーンの進み具合、プロフィールのフォロワー数、PRの確認済みのファイル数）、
  // GitHub Appの削除の確認に出るアプリ名、プロフィール設定の「This will display the <span>Pro</span> badge …」のバッジだけを文の一部として扱う
  const VISIBLE_INLINE_SPAN_SELECTOR = [
    '.State span.color-fg-muted',
    `${MILESTONE_PROGRESS_SELECTOR} > span`,
    `${PROFILE_FOLLOW_SELECTOR} > span`,
    '.form-checkbox > .note > span.Label--purple',
    `${localClass('ProgressContainer')} > span`,
    'a.lines-changed > span',
    // リポジトリSettings > Collaborators and teams。削除の確認文のユーザー名と、ロールの選択欄のGitHub Enterpriseの案内
    '.js-profile-editable-form label > span.Label--purple',
    ACCESS_REMOVED_NAME_SELECTOR,
    'dialog[id^="permission-select"] .h5 > span.color-text-premium',
    ...['data-more-than-n-chars', 'data-min-chars', 'data-number-requirement', 'data-letter-requirement']
      .map((name) => `password-strength span[${name}]`)
  ].join(', ');
  // 文の中に置かれた、中身のない<span>。イシュー詳細の開発欄の案内の末尾にあり、文としては無視する
  const EMPTY_SENTENCE_SPAN_SELECTOR = `${moduleClass('DevelopmentSection', 'developmentHelpText')} > span:empty`;
  const INLINE_SPAN_SELECTOR = [
    ...['sm', 'md', 'lg', 'xl'].map((size) => `span.hide-${size}, span.d-none.d-${size}-inline`),
    'span.js-designated-user',
    'span.sr-only:has(+ kbd)',
    'p > span.branch-name.ws-pre-wrap',
    BRANCH_SENTENCE_PART_SELECTOR,
    VISIBLE_INLINE_SPAN_SELECTOR
  ].join(', ');

  function isInlineElement(el) {
    return INLINE_TAGS.has(el.tagName) || (el.tagName === 'SPAN' && (el.matches(INLINE_SPAN_SELECTOR) ||
      // トークンの詳細の権限の行（「<span>Read</span> access to code」）
      (PERMISSION_ROW_PATH.test(currentPath()) && el.matches(`${PERMISSION_ROW_SELECTOR} > span.text-bold`)) ||
      (COPILOT_RUNNER_TYPE_PATH.test(currentPath()) && el.matches('p > span')) ||
      (REPOSITORY_SETTINGS_PATH.test(currentPath()) && el.matches(`${VISIBILITY_COUNT_SELECTOR} > span`)) ||
      (COPILOT_AGENT_PATH.test(currentPath()) && el.matches(`${COPILOT_AGENT_TITLE_SELECTOR} > span, ${COPILOT_AGENT_STATUS_SELECTOR} > span`))));
  }

  // 表示切り替え用のクラスが外れた後も、個別訳の除外・解除に追従する
  const responsiveSpans = new WeakSet();

  function responsiveSpanOf(el) {
    for (let current = el; current; current = current.parentElement) {
      if (responsiveSpans.has(current)) return current;
    }
    return null;
  }

  // 「オーナー名/リポジトリ名」が、同じ要素の中で「オーナー名」「/」「リポジトリ名」の別々のテキストノードに
  // なっているときの、名前の部分か。1つずつ辞書を引くと「Star」のような名前だけが訳されるため、個別の翻訳では
  // 対象にしない（文全体が変数入りのキーに一致したときは、先にtranslateMixedContentが訳す）。
  // サーバー側で描画したReactの画面では、テキストノードの間にコメントが入る
  function isSlashSeparatedName(node) {
    const adjacentText = (direction) => {
      let sibling = node[direction];
      while (sibling && (sibling.nodeType === Node.COMMENT_NODE || sibling.nodeValue === '')) sibling = sibling[direction];
      return sibling?.nodeType === Node.TEXT_NODE ? sibling.nodeValue : null;
    };
    return adjacentText('previousSibling') === '/' || adjacentText('nextSibling') === '/';
  }

  // IssueとPRの一覧の、作成者と担当者のリンクやボタン
  const USER_FILTER_LINK_SELECTOR = '[data-testid="author-filter-link"], [class*="assigneeFilterButton"]';

  // ユーザー名だけの文字列か。リンクの説明（aria-labelの「Filter by author octocat」）は訳すので、要素ごとの
  // 除外セレクターではなく、画面に表示される文字ごとに判定する。複数のテキストノードに分かれた文にも使う。
  // - IssueとPRの一覧の作成者と担当者。ユーザー名に空白は使えないので、空白を含むもの（スクリーンリーダー用の
  //   「Filter by author」）は名前ではない
  // - 表示とリンク先が同じ、プロフィールへのリンク（<a href="/octocat">octocat</a>）
  function isUserNameText(text, parent) {
    const name = normalizeText(text);
    if (!name || /\s/.test(name)) return false;
    if (parent.closest(USER_FILTER_LINK_SELECTOR)) return true;
    const link = parent.closest('a[href]');
    const linkedName = link && profileNameOf(link);
    if (!linkedName) return false;
    // 名前が複数のテキストノードに分かれているときは、リンク全体の文字と比べる。先に描画された一部だけが
    // 訳されていることもあるので、訳す前の文字を使う
    return linkedName === name || linkedName === [...mixedTextNodes(link)].map(originalText).join('').trim();
  }

  // 同じサイトへのリンクの、末尾のスラッシュ・クエリ・ハッシュを除いたパス。ほかのサイトや、URLとして正しくないときはnull
  function sameOriginPathOf(link) {
    try {
      const url = new URL(link.getAttribute('href'), location.href);
      return url.origin === location.origin ? trimTrailingSlash(url.pathname) : null;
    } catch {
      return null;
    }
  }

  // リンク先が /<名前> のとき、その名前を返す（/marketplaceのような固定のページも含む）。それ以外はnull
  function profileNameOf(link) {
    return sameOriginPathOf(link)?.match(/^\/([^/]+)$/)?.[1] ?? null;
  }

  // 設定のルールセットのダッシュボード（/<owner>/<repo>/settings/rules/dashboard）へのリンクの中か
  function isRulesDashboardLink(el) {
    return /^\/[^/]+\/[^/]+\/settings\/rules\/dashboard$/.test(sameOriginPathOf(el.closest('a[href]')) ?? '');
  }

  // 個別に訳したテキストを原文に戻す。戻したあとは訳さない場所なので再翻訳されない。
  // 原文表示の更新にも使うため、変更を監視側に渡す
  function restoreSingleText(node) {
    translatedSources.get(node.parentElement)?.delete(node);
    if (singleOriginals.has(node) && isOwnText(node)) node.nodeValue = singleOriginals.get(node);
    singleOriginals.delete(node);
    writtenTexts.delete(node);
  }

  function restoreExcludedSpanText(node) {
    const parent = node.parentElement;
    if (!singleOriginals.has(node) && !translatedSources.get(parent)?.has(node)) return false;
    if (!responsiveSpanOf(parent) || !isExcludedElement(parent)) return false;
    restoreSingleText(node);
    return true;
  }

  // 書き換えるインライン要素のテキストが除外対象か、初回と再走査で同じ条件で判定する
  function hasExcludedInlineText(inlineParents) {
    return inlineParents.some(isInExcludedArea);
  }

  // 文の外端にある空白は元の位置に残す。文中では独立した空白ノードも含めて
  // 原文の空白を取り除き、訳文の区切りに合わせる
  function writeResponsiveSpan({ node, leading, trailing, atStart, atEnd }, text, exact) {
    if (!atStart) leading.forEach((space) => setNodeValue(space, ''));
    if (!atEnd) trailing.forEach((space) => setNodeValue(space, ''));
    const [prefix, , suffix] = globalThis.GitHubUITranslator.splitEdgeSpaces(node.nodeValue, exact);
    setNodeValue(node, (atStart ? prefix : '') + text + (atEnd ? suffix : ''));
  }

  function* mixedTextNodes(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      yield root;
      return;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) yield node;
  }

  // 記録済みの全文訳を維持できる場合だけtrueを返す。許可リストから外れた要素にも
  // 同じ復元処理を使えるように、辞書を引いて訳文を書く処理とは分ける
  function revalidateMixedContent(el, previous, textNodes) {
    // 改行やインライン要素が変わると、文字列が同じでも全文の照合条件が変わる。
    const { entries, children, inlineParents } = previous;
    const excluded = isExcludedElement(el);
    const current = [...mixedTextNodes(el)];
    const sameStructure = children.length === el.childNodes.length &&
      children.every((child, i) => child === el.childNodes[i] ||
        (child.nodeType === Node.TEXT_NODE && el.childNodes[i].nodeType === Node.TEXT_NODE));
    if (sameStructure && current.length === entries.length) {
      for (const [i, entry] of entries.entries()) {
        const node = current[i];
        // 同じ訳文の再生成には原文を引き継ぐが、新しい空ノードは空の原文として扱う
        if (entry.written && !el.contains(entry.node) && node.parentElement === entry.parent &&
            node.nodeValue === entry.written && !mixedOrigins.has(node)) {
          const replacement = { ...entry, node };
          entries[i] = replacement;
          mixedOrigins.set(node, replacement);
          writtenTexts.set(node, entry.written);
        }
      }
      // 同じ要素でも表示切り替え用のクラスや除外状態が変われば原文から引き直す
      if (!excluded && entries.every(({ node, parent, written }, i) =>
        node === current[i] && node.parentElement === parent && node.nodeValue === written
      ) && children.every((child) => child.tagName !== 'SPAN' || isInlineElement(child)) &&
        !hasExcludedInlineText(inlineParents) &&
        // <a href="/Releases"><span>Release</span></a> の外側に残りの「s」が追加されると、この要素は変わらなくても、
        // リンク全体がユーザー名になる
        !isUserNameText(entries.map(({ original }) => original).join(''), el)) return true;
    }
    restoreMixedContent(el, entries, textNodes);
    return false;
  }

  function translateMixedContent(el, dict, textNodes) {
    const previous = mixedWrites.get(el);
    if (previous && revalidateMixedContent(el, previous, textNodes)) return;
    // gaps[i]は各インライン要素の直前（末尾は最後の要素の後）にあるテキストノード群。
    // <br>の前後でグループを分け、訳文を書き込むときに改行をまたがないようにする
    const gaps = [[[]]];
    const inlines = [];
    // keyは固定の文、nameKeyは変数入りのキーとの照合に使う。違うのは、タグの内側の端にある全角スペースの扱いだけ。
    // 固定の文では区切りとしてタグの外に出し、変数入りのキーでは名前の一部として中に残す
    let key = '';
    let nameKey = '';
    let textCount = 0;
    let afterLeadingControl = false;
    for (const child of el.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        gaps.at(-1).at(-1).push(child);
        key += sourceText(child);
        nameKey += sourceText(child);
        if (child.nodeValue.trim()) textCount++;
      } else if (child.nodeType === Node.ELEMENT_NODE && isInlineElement(child)) {
        // アイコン用svg等は無視し、文言を持つテキストノードが1つだけの要素に限る
        // 親からの走査でも入力欄の初期値を文の一部として書き換えない
        if (child.firstElementChild && child.querySelector('textarea')) return;
        const tag = child.tagName.toLowerCase();
        if (tag === 'span') responsiveSpans.add(child);
        const leading = [];
        const trailing = [];
        // Reactは、ブランチの案内のリンクの中を「23 commits」と「 ahead of」に分ける。間に空白だけのノードが入っても
        // 語がつながらないように、順番どおりにすべてつなぎ、訳文は最初のノードにまとめる
        const rest = [];
        const isSplitPart = child.matches(BRANCH_SENTENCE_PART_SELECTOR) || (COPILOT_AGENT_PATH.test(currentPath()) && child.matches(COPILOT_AGENT_LEARN_SELECTOR));
        let label;
        for (const node of mixedTextNodes(child)) {
          if (label && isSplitPart) {
            rest.push(node);
          } else if (node.nodeValue.trim()) {
            if (label) return;
            label = node;
          } else if (tag === 'span' && node.nodeValue) {
            (label ? trailing : leading).push(node);
          }
        }
        if (!label) return;
        const raw = tag === 'span'
          ? leading.map(sourceText).join('') + [label, ...rest].map(sourceText).join('') + trailing.map(sourceText).join('')
          : [label, ...rest].map(sourceText).join('');
        const [before, text, after] = globalThis.GitHubUITranslator.splitEdgeSpaces(raw, true);
        const [nameBefore, nameText, nameAfter] = globalThis.GitHubUITranslator.splitEdgeSpaces(raw, false);
        inlines.push({ tag, element: child, node: label, text, nameText, leading, trailing, rest });
        gaps.push([[]]);
        // 要素内側の前後空白は表示上タグの外側の空白と同じなので、キーではタグの外に出す
        key += `${before}<${tag}>${text}</${tag}>${after}`;
        nameKey += `${nameBefore}<${tag}>${nameText}</${tag}>${nameAfter}`;
      } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName === 'BR') {
        // キーでは改行を空白として扱い、書き込み先は改行の前後で分ける
        gaps.at(-1).push([]);
        key += ' ';
        nameKey += ' ';
      } else if (!key.trim() && child.nodeType === Node.ELEMENT_NODE &&
          child.matches('svg, input:is([type="checkbox"], [type="radio"], [type="hidden"])')) {
        // 先頭に入ったアイコンや、<label>のチェックボックス等は文の一部ではないので飛ばす。
        // 手前の空白には訳文を書き込まず、その後ろのテキストノードから文を始める
        gaps[0] = [[]];
        afterLeadingControl = true;
      } else if (child.nodeType !== Node.COMMENT_NODE && !(child.nodeType === Node.ELEMENT_NODE && child.matches(EMPTY_SENTENCE_SPAN_SELECTOR))) {
        return;
      }
    }
    // インライン要素がなくても、文言を持つテキストノードが隣り合っていれば文全体で引く。
    // Reactは "Update " と "comment" のように、1つの要素の中にテキストノードを分けて
    // 作ることがあり、個別に引くと一致した片方だけが訳されて「更新 comment」になるため。
    // テキストノードが1つだけなら、あとの個別の翻訳で足りる
    // 文言がすべてインライン要素の中にある場合は、ふつうはリンク等が並んでいるだけで文ではない。
    // 文の一部と分かっている<span>を含むとき（"<a>Answered</a> <span>by</span> <a>名前</a>"）だけ照合する
    if (textCount === 0 && !(inlines.length > 1 && inlines.some(({ tag }) => tag === 'span'))) return;
    if (inlines.length === 0 && textCount < 2) return;
    if (inlines.length) inlineSentences.add(el);

    // 大半の要素は辞書に載らないため、重い除外判定より先に辞書を引く
    // 変数入りのキーで一致したときは、dictKeyは "{user}" を含むキー、translatedは名前を入れた訳文になる
    const source = normalizeText(key);
    const found = findEntry(source, nameKey, el, dict) ?? (inlines.length === 0 ? lookupStatusCounts(source, el, dict) : null);
    if (!found || isExcludedElement(el) || isCheckDescription([...mixedTextNodes(el)], source)) return;
    if (inlines.length === 0 && isUserNameText(source, el)) return;
    // 「オーナー名」「/」「リポジトリ名」に分かれた名前が、「Import/Export」のような固定の文言と偶然一致した場合。
    // 固定の文言なら、1つのテキストノードになる
    if (found.exact && inlines.length === 0 && /^[^\s/]+\/[^\s/]+$/.test(source) &&
      Array.from(el.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && isSlashSeparatedName(node))) return;
    const { dictKey, translation: translated, exact } = found;
    // 訳文に入る名前は元の空白のままなので、空白をそろえて比べる。「英語のまま表示」なら書き換えない
    const changed = normalizeText(translated) !== (exact ? source : normalizeText(nameKey));
    if (!exact) inlines.forEach((inline) => { inline.text = inline.nameText; });

    const parts = [];
    const pieces = [];
    let last = 0;
    for (const match of translated.matchAll(INLINE_TAG_PATTERN)) {
      parts.push(translated.slice(last, match.index));
      pieces.push({ tag: match[1], text: match[2] });
      last = match.index + match[0].length;
    }
    parts.push(translated.slice(last));

    if (pieces.length !== inlines.length) return;
    const inlineParents = [];
    for (let i = 0; i < inlines.length; i++) {
      if (pieces[i].tag !== inlines[i].tag) return;
      // code・bdi・hovercard等の除外セレクターに該当する要素は、訳文でも原文のままの場合のみ
      // 許可する。isUserContentLink等のURL判定は短いリンク文言と辞書キーの偶然一致を防ぐ
      // ためのもので、固定文を含む文全体の完全一致では不要（FUNDING.ymlへのblobリンク等）
      const { tag, element, node, text } = inlines[i];
      if (tag === 'span') {
        // spanは語が同じでも空白を書き換えるので、空白だけのノードも含めて記録する
        for (const part of mixedTextNodes(element)) inlineParents.push(part.parentElement);
      } else if (pieces[i].text !== text) {
        inlineParents.push(node.parentElement);
      }
    }
    if (hasExcludedInlineText(inlineParents)) return;
    const targets = [];
    if (changed) {
      for (const [i, groups] of gaps.entries()) {
        const textGroups = groups.filter((nodes) => nodes.some((node) => node.nodeValue.trim()));
        // 同じ区間の改行の両側に原文がある場合、単一の訳文を安全に分割できない
        if (textGroups.length > 1) return;
        const target = textGroups[0] || (groups.length === 1 ? groups[0] : []);
        // タグ間の空白がタグの内側にあるときは、区切りを書き込めるノードが外側にない。
        // 文字を足せるのは常に表示される固定文のspanだけ。リンクや名前の中には入れない
        if (!target.length && parts[i].trim()) {
          if (groups.length !== 1 || i === 0 || i === inlines.length) return;
          if (inlines[i - 1].element.matches(VISIBLE_INLINE_SPAN_SELECTOR)) {
            pieces[i - 1].text += parts[i];
          } else if (inlines[i].element.matches(VISIBLE_INLINE_SPAN_SELECTOR)) {
            pieces[i].text = parts[i] + pieces[i].text;
          } else return;
        } else if (!target.length && groups.length === 1 && parts[i] && i > 0 && i < inlines.length) {
          // 空白だけなら表示切り替え用のspanにも持たせられる。<br>は改行自体が区切りになる
          const left = inlines[i - 1];
          const right = inlines[i];
          // span以外のタグは内側の空白が原文のまま残るため、二重に足さない
          if (left.tag === 'span' && (right.tag === 'span' || !/^\s/.test(sourceText(right.node)))) {
            pieces[i - 1].text += parts[i];
          } else if (right.tag === 'span' && !/\s$/.test(sourceText(left.node))) {
            pieces[i].text = parts[i] + pieces[i].text;
          }
        }
        targets.push(target);
      }
    }
    // 全文の一致が確定した時点でだけ個別訳を戻す。「英語のまま表示」も対象。
    // 不一致のたびに個別訳を戻すと、再走査のたびに同じノードを書き換えてしまう。
    const nodes = [...mixedTextNodes(el)];
    // リンク内の複数ノードを先頭にまとめた訳文は、再走査時に1つの文言に見える。
    // 別の文の原文として使うと、二重に翻訳したうえに元のノードごとの原文も失う。
    if (nodes.some((node) => mixedOrigins.has(node))) return;
    for (const node of nodes) {
      // 全文訳の一部が個別訳と同じでも、Alt+クリックで古いキーを開かない。
      // 自己マッピングはsingleOriginalsに原文がないため、判定より先に消す
      translatedSources.get(node.parentElement)?.delete(node);
      if (!singleOriginals.has(node)) continue;
      setNodeValue(node, sourceText(node));
      singleOriginals.delete(node);
    }
    const entries = nodes.map((node) => ({ node, owner: el, parent: node.parentElement, original: node.nodeValue }));
    if (changed) {
      const edgeSpaces = (text) => globalThis.GitHubUITranslator.splitEdgeSpaces(text, exact);
      // 隣の要素と文字が詰まらないように、書き換える区間の外端の空白を残す。
      // spanが隠れても区切りが残るよう、タグの外側の空白は外側に書き戻す
      if (inlines.length === 0) {
        const [before, , after] = edgeSpaces(key);
        parts[0] = before + parts[0] + after;
      } else if (inlines.some(({ tag }) => tag === 'span')) {
        const first = targets[0].map((node) => node.nodeValue).join('');
        const last = targets.at(-1).map((node) => node.nodeValue).join('');
        inlines[0].atStart = !first.trim() && !parts[0].trim();
        inlines.at(-1).atEnd = !last.trim() && !parts.at(-1).trim();
        parts[0] = edgeSpaces(first)[0] + parts[0];
        // 空白だけの区間は、全体が前の空白になる
        const [before, , after] = edgeSpaces(last);
        parts[parts.length - 1] += last.trim() ? after : before + after;
      } else if (afterLeadingControl) {
        // アイコンやチェックボックスと文言の間の空白を残す
        parts[0] = edgeSpaces(targets[0].map((node) => node.nodeValue).join(''))[0] + parts[0];
      }
      targets.forEach((nodes, i) => nodes.forEach((node, j) => setNodeValue(node, j === 0 ? parts[i] : '')));
      inlines.forEach((inline, i) => {
        const { tag, node, text, rest } = inline;
        if (rest.length) {
          setNodeValue(node, [node, ...rest].map((part) => part.nodeValue).join(''));
          rest.forEach((part) => setNodeValue(part, ''));
        }
        if (tag === 'span') {
          writeResponsiveSpan(inline, pieces[i].text, exact);
        } else {
          setNodeValue(node, node.nodeValue.replace(text, () => pieces[i].text));
        }
      });
    }
    for (const entry of entries) {
      entry.written = entry.node.nodeValue;
      mixedOrigins.set(entry.node, entry);
      writtenTexts.set(entry.node, entry.written);
    }
    mixedWrites.set(el, { entries, children: Array.from(el.childNodes), inlineParents });
    const written = el.textContent;
    const isCurrent = () => mixedWrites.get(el)?.entries === entries && el.textContent === written;
    // 表示が変わらない（「英語のまま表示」にした文など）ときも、Alt+クリックで編集できるようキーを記録する
    trackSource(el, 'mixed', dictKey, isCurrent);
  }

  function restoreMixedNode({ node, original, written }) {
    mixedOrigins.delete(node);
    if (node.nodeValue === written && written !== original) {
      node.nodeValue = original;
      selfWrittenNodes.add(node);
    }
    writtenTexts.delete(node);
  }

  // 移動したノードは走査前に別途戻す。ここでは元の要素に残ったノードだけを戻す
  function restoreMixedContent(el, entries, textNodes) {
    mixedWrites.delete(el);
    for (const entry of entries) {
      const { node, parent } = entry;
      if (mixedOrigins.get(node) !== entry || node.parentElement !== parent || !el.contains(node)) continue;
      restoreMixedNode(entry);
      // リンクだけを起点に再走査した場合、外側の文のノードは走査範囲に入っていない。
      // 全文で再び一致すれば処理済みになり、一致しなければここで追加した部分も個別に訳す。
      textNodes.add(node);
    }
  }

  // テキストノード・属性値に共通の辞書引き。改行やインデントを含む複数行の値も
  // 辞書の1行キーと一致させるため、前後の空白を除いて連続空白を単一スペースに
  // 正規化してから完全一致させる
  function normalizeText(text) {
    return text.trim().replace(/\s+/g, ' ');
  }

  // 通知の受信トレイのサイドバーで、既定のフィルターと同じ条件にユーザーが別の名前を付けたもの
  function isRenamedNotificationFilter(key, el) {
    if (!/^\/notifications(\/|$)/.test(currentPath())) return false;
    const link = el.closest(NOTIFICATION_FILTER_SELECTOR);
    if (!link) return false;
    const url = new URL(link.href, location.href);
    if (trimTrailingSlash(url.pathname) !== '/notifications') return false;
    return DEFAULT_NOTIFICATION_FILTERS.get(url.searchParams.get('query') || '') !== key;
  }

  // 変数入りのキーを今の画面で使ってよいか
  function canUseVariableKey(source) {
    // 「{count} issues」のような履歴用のキーは、イシューの履歴の行の中でだけ使う（findIssueTimelineKey）
    if (ISSUE_TIMELINE_KEYS.has(source) || RELEASE_PEOPLE_KEYS.includes(source) || TEAM_PROJECTS_TITLE_KEYS.includes(source) || DEPLOY_KEYS_DISABLED_KEYS.includes(source) || DELETED_REPOSITORY_USER_KEYS.includes(source) || DATE_PICKER_TITLE_KEYS.includes(source)) return false;
    // 番号付きの変数（{app2}）も同じ制限にする。両方を含むキーは、両方の条件を満たす画面でだけ使う
    if (/\{app[2-9]?\}/.test(source) && !APP_SETTINGS_PATH.test(currentPath()) && !INSTALLATION_PATH.test(currentPath())) return false;
    if (/\{team[2-9]?\}/.test(source) && !TEAM_PATH.test(currentPath())) return false;
    if (/\{token[2-9]?\}/.test(source) && !ORG_TOKENS_PATH.test(currentPath())) return false;
    if (/\{branch[2-9]?\}/.test(source) && !BRANCH_SUMMARY_PATH.test(currentPath())) return false;
    return true;
  }

  // 訳そうとしているテキストノードが、チェックの一覧の「Failing after 1m — <説明>」の「—」から後ろにあるか。
  // 状態と説明が同じ文字のこと（「Skipped — Skipped」）もあるので、文字ではなく、説明の欄の中での位置で判定する
  function isCheckDescription(nodes, key) {
    if (!PULL_REQUEST_PATH.test(currentPath()) || PULL_CHECK_DESCRIPTIONS.has(key)) return false;
    const box = nodes[0]?.parentElement?.closest(PULL_CHECK_DESCRIPTION_SELECTOR);
    if (!box) return false;
    let isDescription = false;
    for (const node of mixedTextNodes(box)) {
      // 先に訳した部分があっても、ダッシュの位置は原文で判定する
      const text = normalizeText(originalText(node));
      if (text && nodes.includes(node) && (isDescription || text.startsWith('—'))) return true;
      // 「Failing after 1m — 」のように、ダッシュは文言の途中や末尾にあることもある
      if (text.includes('—')) isDescription = true;
    }
    return false;
  }

  // 場所による制限と訳し分けを含めて辞書を引き、キーと訳文を返す。なければnull。1つのテキストノードにも、
  // 隣り合うテキストノードやインライン要素に分かれた文（translateMixedContent）にも使う。Reactは同じ文言を
  // 分けて描画することがあり、片方だけに制限をかけると、画面によって訳が変わってしまうため
  // 短くてほかの画面では意味が決まらない語を、画面と場所を限って訳す。wordsは「画面の語→使う辞書のキー」で、
  // 同じ語でもほかの画面と意味が違うときは、別のキーの訳を使う。PLACED_ONLY_KEYSの語は、ここに挙げた場所の外では訳さない
  const PROFILE_PATH = /^\/[^/]+$/;
  const COMMIT_AUTHOR_WORD_SELECTOR = '[class*="CommitAttributionContainer"] > span';
  const ACTIONS_LIST_PATH = /^\/[^/]+\/[^/]+\/actions(\/workflows\/[^/]+)?$/;
  const ACTIONS_EVENT_SELECTOR = `${localClass('MainContent')} [class*="flex-wrap"] > span`;
  const TAG_LINK_SELECTOR = 'ul.list-style-none > li > a.Link--muted';
  const RELEASE_IMMUTABLE_SELECTOR = 'span:has(> .sr-only)';
  const ADVISORY_PATH = /^\/[^/]+\/[^/]+\/security\/advisories(\/[^/]+)?$/;
  // リリースのコントリビューターの要約（「A, B, and C」）。名前だけのキーはほかの文にも一致するので、この場所でだけ使う
  const RELEASE_PEOPLE_SELECTOR = '.Box-footer .mt-2.color-fg-muted';
  const RELEASE_PEOPLE_KEYS = ['{user}, {user2}, and {user3}', '{user} and {user2}'];
  // チームのプロジェクトのタブの、読み上げ用の見出し（「Star projects」）。プロジェクト名にも一致するので、この場所でだけ使う
  const TEAM_PROJECTS_TITLE_SELECTOR = 'h1.sr-only';
  const TEAM_PROJECTS_TITLE_KEYS = ['{team} projects'];
  // リポジトリを追加するダイアログの見出しとaria-label。チーム名が「team」だと、送信ボタンの「Add repository to team」と
  // 同じ文字になるので、名前のキーだけで引く
  const TEAM_ADD_REPOSITORY_SELECTOR = 'details-dialog, details-dialog .Box-title';
  const TEAM_ADD_REPOSITORY_KEYS = ['Add repository to {team}'];
  // リポジトリSettings > Deploy keysの「Disabled by <Organization名>」。名前が「default」だと「Disabled by default」と
  // 同じ文字になるので、名前のキーだけで引く
  const DEPLOY_KEYS_DISABLED_KEYS = ['Disabled by {owner}'];
  // 削除済みリポジトリの「Deleted <日時> by <ユーザー名>」の後半。ほかの画面では「by」の訳が違うので、この場所でだけ使う
  const DELETED_REPOSITORY_USER_KEYS = ['by {user}'];
  const sameWords = (...words) => Object.fromEntries(words.map((word) => [word, word]));
  const CALENDAR_WORDS = [
    'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Mon', 'Wed', 'Fri'
  ];
  // 日付を選ぶカレンダー（マイルストーンの期限日など）の、曜日の見出しと「December 2026」。年月のキーは
  // イシューのタイトルなどにも一致しうるので、カレンダーの見出しでだけ使う
  const DATE_PICKER_WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const DATE_PICKER_WEEKDAY_SELECTOR = '[role="dialog"] > [role="grid"] > [role="row"] > [role="columnheader"]';
  const DATE_PICKER_TITLE_SELECTOR = '[role="dialog"] > [class*="title"]';
  const DATE_PICKER_TITLE_KEYS = CALENDAR_WORDS.slice(0, 12).map((month) => `${month} {count}`);
  const PLACED_WORDS = [
    // ルールセットのダッシュボードの、評価の件数の見出し。「評価」に性と数を合わせるので、ほかの画面の「Allowed」「Failed」と訳を分ける
    {
      pattern: /^\/[^/]+\/[^/]+\/settings\/rules\/dashboard$/, selector: `${localClass('MetricCard')} > ${localClass('Title')}`,
      words: { Allowed: 'Allowed rule suites', Failed: 'Failed rule suites', Bypassed: 'Bypassed rule suites' }
    },
    // 設定のサイドバーの、ルールセットの下の「Dashboard」
    { pattern: /\/settings(\/|$)/, selector: 'a[href]', when: isRulesDashboardLink, words: sameWords('Dashboard') },
    // チェックの状態。一覧を開くまでは、件数ではなく状態だけがボタンの説明になる。行の「Pending」はレビューの「Pending」と
    // 訳が違う言語がある
    { pattern: /^/, selector: `${CHECK_BADGE_SELECTOR}, ${CHECK_BADGE_TOOLTIP_SELECTOR}`, words: sameWords('success', 'pending', 'failure') },
    { pattern: /^/, selector: CHECK_RUN_SELECTOR, words: { ...sameWords('Queued', 'Expected', 'Avatar'), Pending: 'pending' } },
    // リポジトリSettings > Collaborators and teams。ロールの「Write」は、編集欄のタブの「Write」と訳が違う
    { pattern: ACCESS_PATH, selector: '#role-filter-menu-button', words: sameWords('Role') },
    // Organizationの個人アクセストークンの一覧の見出しと、権限の絞り込みの候補の「read」「write」
    { pattern: ORG_TOKENS_PATH, selector: '.select-all-dropdown', words: sameWords('Tokens', 'Requests') },
    { pattern: ORG_TOKENS_PATH, selector: '.SelectMenu-item:has(> input[name="permission"])', words: { read: 'Read', write: 'Write role' } },
    // ランナーグループの一覧の見出し。「Group」は、ほかの画面では「グループ化する」の意味で使われる
    { pattern: RUNNER_GROUPS_PATH, selector: RUNNER_GROUPS_HEADER_SELECTOR, words: sameWords('Group') },
    // Copilotのコードレビューの設定の「Enable all」に続く、読み上げ用の語
    { pattern: /^\/[^/]+\/[^/]+\/settings\/copilot\/code_review$/, selector: 'button', words: sameWords('security scans') },
    // OIDCに含めるカスタムプロパティを選ぶダイアログのボタン
    { pattern: /^\/organizations\/[^/]+\/settings\/actions\/oidc-configuration$/, selector: '[role="dialog"] button', words: sameWords('Select') },
    // 削除済みリポジトリの日時の前の語
    { pattern: DELETED_REPOSITORIES_PATH, selector: DELETED_REPOSITORY_STATUS_SELECTOR, words: sameWords('Deleted') },
    // チームのメンバーの一覧のロールの絞り込み。「Everyone」は、通知の設定の「Everyone」（誰に許可するか）と訳が違う言語がある
    { pattern: TEAM_MEMBERS_PATH, selector: '.table-list-header-toggle', words: { ...sameWords('Role'), Everyone: 'Everyone in the team' } },
    { pattern: ACCESS_PATH, selector: `#role-filter-menu-list, dialog[id^="permission-select"], ${ACCESS_BASE_ROLE_SELECTOR}`, words: { Write: 'Write role' } },
    { pattern: /^/, selector: DATE_PICKER_WEEKDAY_SELECTOR, when: isDatePickerMonth, words: sameWords(...DATE_PICKER_WEEKDAYS) },
    { pattern: /^\/[^/]+\/[^/]+\/commit\/[0-9a-f]+$/, selector: 'h1[class*="PageHeader-Title"]', words: sameWords('Commit') },
    {
      pattern: /^\/[^/]+\/[^/]+\/(commits?|pull\/\d+\/commits)(\/|$)/, selector: COMMIT_AUTHOR_WORD_SELECTOR,
      words: sameWords('authored', 'committed', 'authored and', 'and')
    },
    // PRのアーティファクトの「Added by <ユーザー名>, updated <日付>」と、削除の確認の「Delete <名前> and all its versions?」
    { pattern: PULL_REQUEST_PATH, selector: ARTIFACT_ATTRIBUTION_SELECTOR, words: { updated: 'artifact updated', bot: 'Bot' } },
    { pattern: PULL_ARTIFACTS_PATH, selector: ARTIFACT_DELETE_SELECTOR, words: { Delete: 'Delete the artifact' } },
    // マイルストーンの一覧の「…」の「Close」。画面を閉じるボタンの「Close」とは訳が違う言語がある
    { pattern: /^\/[^/]+\/[^/]+\/milestones$/, selector: '[role="menuitem"]', words: { Close: 'Close milestone' } },
    // 一覧の各行のアイコンの説明
    { pattern: COMMUNITY_STANDARDS_PATH, selector: COMMUNITY_CHECKLIST_SELECTOR, words: sameWords('Added') },
    { pattern: RELEASE_FORM_PATH, selector: RELEASE_ASSET_DELETED_SELECTOR, words: sameWords('will be deleted') },
    { pattern: COMPARE_PATH, selector: COMPARE_COMMIT_SELECTOR, words: sameWords('authored', 'authored and') },
    { pattern: /^\/[^/]+\/[^/]+\/tags$/, selector: TAG_LINK_SELECTOR, words: sameWords('Notes', 'Downloads') },
    { pattern: /^\/[^/]+\/[^/]+\/(tags|releases)(\/|$)/, selector: RELEASE_IMMUTABLE_SELECTOR, words: sameWords('Immutable') },
    { pattern: PULL_REQUEST_PATH, selector: '[data-testid="for-you-item-subtext"]', words: sameWords('merged', 'closed') },
    {
      pattern: PULL_REQUEST_PATH, selector: '[data-testid="comment-header-left-side-items"] [class*="HeaderMutedText"]',
      words: { ...sameWords('approved', 'requested changes', 'left a comment'), commented: 'left a comment' }
    },
    { pattern: ISSUE_LIST_PATH, selector: `${localClass('issueMetadata')} > span`, words: sameWords('opened') },
    {
      pattern: /^\/[^/]+\/[^/]+\/issues$/, selector: '.col-8 > span',
      words: sameWords('If you have a bug or an idea, read the', 'contributing guidelines', 'before opening an issue.')
    },
    { pattern: /^\/[^/]+\/[^/]+\/discussions\/\d+$/, selector: '#partial-discussion-header .color-fg-muted.my-1', words: sameWords('announced in') },
    { pattern: /^\/[^/]+\/[^/]+\/discussions\/\d+$/, selector: '.participation-more', words: sameWords('and others') },
    { pattern: /^\/[^/]+\/[^/]+\/discussions\/\d+$/, selector: '.State', words: sameWords('Pinned') },
    {
      pattern: ACTIONS_LIST_PATH, selector: ACTIONS_EVENT_SELECTOR,
      words: {
        ...sameWords('Scheduled', 'Manually run', 'labeled', 'synchronize', 'completed'), opened: 'Opened', reopened: 'Reopened', closed: 'Closed', by: 'Run by'
      }
    },
    { pattern: ADVISORY_PATH, selector: '.opened-by, .TableObject-item', words: sameWords('published', 'by') },
    // CVSS v4の値。「Active」は設定の「有効」ではなく、ユーザーの関与が能動的という意味
    { pattern: ADVISORY_PATH, selector: ADVISORY_METRIC_SELECTOR, words: { ...sameWords('Present', 'Passive'), Active: 'Active user interaction' } },
    { pattern: /^\/[^/]+\/[^/]+\/network\/dependencies$/, selector: 'div:has(> relative-time)', words: sameWords('for commit') },
    // 「2k followers」のように件数を略したときは、数を含むキーに一致しない
    { pattern: PROFILE_PATH, selector: `${PROFILE_FOLLOW_SELECTOR}, a[href$="/followers"]`, words: sameWords('followers') },
    { pattern: PROFILE_PATH, selector: 'h2', words: sameWords('Pinned') },
    { pattern: PROFILE_PATH, selector: '.js-yearly-contributions .float-right', words: sameWords('Less', 'More') },
    { pattern: PROFILE_PATH, selector: '.wb-break-word', words: sameWords('Contributed to') },
    { pattern: PROFILE_PATH, selector: '.ContributionCalendar-label, .contribution-activity h3', words: sameWords(...CALENDAR_WORDS) }
  ];
  const PLACED_ONLY_KEYS = new Set([
    'Allowed rule suites', 'Failed rule suites', 'Bypassed rule suites', 'Dashboard', 'Deleted', 'Group', 'selected workflow', 'selected workflows', 'security scans', 'Tokens', 'Requests',
    'from', 'into', 'merged commit', 'reviewed', 'suggested changes', 'deleted the', 'branch', 'label', 'labels',
    'Role', 'Write role', 'success', 'pending', 'failure', 'Avatar', 'will be deleted', 'Added',
    'Commit', 'authored', 'authored and', 'Notes', 'Downloads', 'Immutable', 'If you have a bug or an idea, read the', 'contributing guidelines',
    'before opening an issue.', 'announced in', 'and others', 'Scheduled', 'Manually run', 'labeled', 'synchronize', 'Opened', 'Run by', 'published', 'for commit', 'Present', 'Passive', 'Active user interaction',
    'followers', 'Pinned', 'Less', 'More', 'Contributed to', ...CALENDAR_WORDS,
    ...DATE_PICKER_WEEKDAYS
  ]);

  // 画面の語（key）に、別のキー（dictKey）の訳を使うときの訳文。ユーザーがその項目を「英語のまま表示する」にすると、
  // 訳文はdictKeyと同じ文字になる。dictKeyは画面にない文字のことがある（「Write」→「Write role」）ので、元の語を返す
  function translateAs(key, dictKey, dict) {
    if (!dict[dictKey]) return null;
    return { dictKey, translation: dict[dictKey] === dictKey ? key : dict[dictKey], exact: true };
  }

  // elが、日付を選ぶカレンダーの1か月分の中にあるか。年月の見出しと並ぶ表の列が、7つの曜日だけのものをカレンダーとみなし、
  // ユーザーが列名を付ける表と区別する。先に訳した曜日があっても判定できるように、訳す前の文字を使う
  function isDatePickerMonth(el) {
    const headers = el.closest('[role="dialog"]')?.querySelectorAll(':scope > [role="grid"] > [role="row"] > [role="columnheader"]') ?? [];
    const names = new Set([...headers].map((header) => normalizeText([...mixedTextNodes(header)].map(originalText).join(''))));
    return headers.length === 7 && DATE_PICKER_WEEKDAYS.every((day) => names.has(day));
  }

  function lookupPlacedWord(key, el, dict) {
    const rule = PLACED_WORDS.find(({ pattern, selector, words, when }) =>
      Object.hasOwn(words, key) && pattern.test(currentPath()) && el.closest(selector) && (!when || when(el)));
    return rule ? translateAs(key, rule.words[key], dict) : null;
  }

  // チェックの一覧の「<状態> - <説明>」の説明の全体（「- Queued」）。説明でなければ空文字。状態と説明は同じ<span>の
  // 並びなので、「-」で始まる方を説明とみなす。先に訳した部分があっても判定できるように、訳す前の文字を使う
  function checkRunDescription(el) {
    const box = el.closest(`${CHECK_RUN_TEXT_SELECTOR} > span:not(:first-child)`);
    const text = box ? normalizeText([...mixedTextNodes(box)].map(originalText).join('')) : '';
    return text.startsWith('-') ? text : '';
  }

  // 以前の形のPR画面の、履歴の行と見出しの固定の語。一覧にない語は、辞書にあっても訳さない
  function lookupPullEvent(key, raw, el, dict) {
    if (el.matches(PULL_SUMMARY_FROM_SELECTOR)) return key === 'from' ? translateAs(key, key, dict) : null;
    const isSummary = el.matches(PULL_SUMMARY_SELECTOR);
    if (!isSummary) {
      return lookupAddedCommits(key, el, dict) || (Object.hasOwn(PULL_EVENT_WORDS, key) ? translateAs(key, PULL_EVENT_WORDS[key], dict) : null);
    }
    const entries = Object.fromEntries(PULL_SUMMARY_KEYS.filter((name) => dict[name]).map((name) => [name, dict[name]]));
    return globalThis.GitHubUITranslator.findTranslation(entries, key, raw);
  }

  // 履歴の「added <span>2</span> commits」の、件数の<span>。数字だけのユーザー名などを取り違えないよう、
  // 「added」と「commit」「commits」にはさまれているものに限る
  function addedCommitsCountOf(row) {
    const parts = [...row.childNodes].filter((node) => node.nodeType === Node.ELEMENT_NODE ||
      (node.nodeType === Node.TEXT_NODE && normalizeText(originalText(node))));
    const isWord = (node, pattern) => node?.nodeType === Node.TEXT_NODE && pattern.test(normalizeText(originalText(node)));
    return parts.find((node, i) => node.localName === 'span' && isWord(parts[i - 1], /^added$/) && isWord(parts[i + 1], /^commits?$/) &&
      /^[0-9][0-9,]*$/.test(countTextOf(node))) ?? null;
  }

  // 「added」と件数、件数と「commits」の間にある、空白だけのテキストノードか。間の空白は訳文のとおりにするので、
  // コメントノードで分かれているときも取り除く
  function isAddedCommitsGap(node, dict) {
    if (!PULL_REQUEST_PATH.test(currentPath()) || normalizeText(node.nodeValue)) return false;
    const neighbor = (direction) => {
      let el = node[direction];
      while (el && (el.nodeType === Node.COMMENT_NODE || (el.nodeType === Node.TEXT_NODE && !normalizeText(originalText(el))))) el = el[direction];
      return el;
    };
    const row = node.parentElement;
    const sides = [neighbor('previousSibling'), neighbor('nextSibling')];
    if (!sides.some((el) => el?.localName === 'span') || !row.matches(PULL_EVENT_SELECTOR)) return false;
    const count = addedCommitsCountOf(row);
    if (!count || !sides.includes(count)) return false;
    return Boolean(lookupAddedCommits('added', row, dict));
  }

  function countTextOf(el) {
    return normalizeText([...mixedTextNodes(el)].map(originalText).join(''));
  }

  // 件数だけが別の要素なので、文全体の訳を件数の前・件数・件数の後ろに分けて入れる。1件の訳は、件数の位置がわかるように
  // <span>で囲む（ユーザー辞書の検証も、タグを省いた訳文を受け付けない）。タグの中の訳文は、件数の代わりに表示する。
  // 件数との間の空白は訳文のとおりにし、原文の空白は文の外側（edges）だけを残す
  function lookupAddedCommits(key, el, dict) {
    const isCount = el.localName === 'span';
    const row = isCount ? el.parentElement : el;
    const count = addedCommitsCountOf(row);
    if (!count || (isCount ? el !== count : !/^(added|commits?)$/.test(key))) return null;
    const number = countTextOf(count);
    const isOne = number === '1';
    const [dictKey, open, close] = isOne ? ['added <span>1</span> commit', '<span>', '</span>'] : ['added {count} commits', '{count}', ''];
    const sentence = dict[dictKey];
    const start = sentence?.indexOf(open) ?? -1;
    if (start < 0) return null;
    const inner = start + open.length;
    const end = sentence.indexOf(close, inner);
    if (end < 0) return null;
    // 訳文に{count}が2回以上あるときは、2つ目から後ろに件数を書き入れる
    const text = isCount ? (isOne ? sentence.slice(inner, end) : number) :
      key === 'added' ? sentence.slice(0, start) : sentence.slice(end + close.length).replaceAll('{count}', number);
    return { dictKey, translation: text, exact: true, edges: { before: key === 'added', after: !isCount && key !== 'added' } };
  }

  // 権限の行の訳文を組み立てる。権限の組み合わせごとに文が変わるので、「読み取り、書き込み: アクション、チェック」のように、
  // 権限の種類と対象を並べた形にする。辞書にない対象は、英語のまま並べる
  function lookupPermissionRow(key, dict) {
    const match = /^<(strong|span)>(Read|Write|Admin)<\/\1>(?: and <\1>(write|admin)<\/\1>)? access to (.+)$/.exec(key);
    if (!match) return null;
    const [, tag, first, second, targets] = match;
    const levels = { read: 'Read', write: 'Write role', admin: 'Admin' };
    const language = activeSettings?.language;
    // 一覧の途中に置く語なので、大文字と小文字を区別する言語では小文字で始める。名詞を大文字で書くドイツ語、
    // 「API」のような略語、英語と同じ固有名詞で始まる訳（「Codespaces」）は除く
    const lower = (word) => (language === 'de' || /^\p{Lu}{2}/u.test(word) ? word : word[0].toLocaleLowerCase(language) + word.slice(1));
    const targetKey = (target) => target[0].toUpperCase() + target.slice(1);
    const translateTarget = (target) => {
      const translated = dict[targetKey(target)];
      if (!translated) return target;
      return /^[A-Z]/.test(target) && translated.startsWith(target.split(' ')[0]) ? translated : lower(translated);
    };
    const levelKeys = [first, second].filter(Boolean).map((level) => levels[level.toLowerCase()]);
    const items = targets.split(/, and |, | and /);
    // 訳文に使うキーは、どれもAlt+クリックで編集できるようにする
    const dictKey = [...new Set([...levelKeys, ...items.map(targetKey)])].filter((name) => dict[name]);
    // 権限の種類を「英語のまま表示」にしているときは、行全体を原文のまま残す。nullを返すと、太字の「Read」や「Write」だけが
    // 後から単語として訳されるので、原文を訳文として返す
    if (levelKeys.some((name) => !dict[name] || dict[name] === name)) return { dictKey, translation: key, exact: true };
    const names = levelKeys.map((name) => dict[name]);
    const list = new Intl.ListFormat(language);
    const kinds = list.format(names.map((name, i) => `<${tag}>${i ? lower(name) : name}</${tag}>`));
    const colon = language?.startsWith('zh') ? '：' : language === 'fr' ? ' : ' : ': ';
    return { dictKey, translation: `${kinds}${colon}${list.format(items.map(translateTarget))}`, exact: true };
  }

  // ランナーグループの「1 selected workflow」。件数と、「workflow」「workflows」の表示の切り替えだけがあとから変わるので、
  // 数と性が合うように、後ろの語を「selected」まで含めた訳にして、「selected」は空白にする
  function lookupSelectedWorkflows(key, dict) {
    const dictKeys = ['selected workflow', 'selected workflows'];
    if (dictKeys.some((name) => !dict[name])) return null;
    // 片方だけを「英語のまま表示」にしても、「selected」が消えたり二重になったりしないように、全体を原文で残す
    const isKept = dictKeys.some((name) => dict[name] === name);
    if (key === 'selected') return { dictKey: dictKeys, translation: isKept ? key : ' ', exact: true };
    const dictKey = `selected ${key}`;
    return dictKeys.includes(dictKey) ? { dictKey, translation: isKept ? key : dict[dictKey], exact: true } : null;
  }

  // PRの説明欄で、「Created」と「by」が別々の要素になっているときの語
  const PULL_DESCRIPTION_AUTHOR_WORDS = new Set(['Created', 'Last edited', 'by']);
  // 場所によって、別のキーの訳を使う語（findEntryのsameLabel）
  const SHARED_LABEL_WORDS = new Set(['Dismiss alert', 'Dismiss', 'in']);

  function findEntry(key, raw, el, dict) {
    // 空白だけのテキスト。要素の間のインデントなどで数が多いので、場所を調べる前に終える
    if (!key) return null;
    if (PERMISSION_ROW_PATH.test(currentPath())) {
      if (el.matches(PERMISSION_ROW_SELECTOR)) return lookupPermissionRow(key, dict);
      // 想定と違う形の行でも、太字の権限の種類だけを単語として訳さない（「読み取り access to …」になる）
      if (/^(read|write|admin)$/i.test(key) && el.parentElement?.matches(PERMISSION_ROW_SELECTOR)) return null;
    }
    const description = checkRunDescription(el);
    if (description) {
      // 全体がGitHubの固定の文のときだけ訳す。一部だけが同じ文は、アプリが書いたもの
      const fixed = description.replace(/^- /, '');
      if (!CHECK_RUN_DESCRIPTIONS.has(fixed) || !dict[fixed]) return null;
      if (key === description) return { dictKey: fixed, translation: `- ${dict[fixed]}`, exact: true };
      if (key !== fixed) return null;
    }
    if (ACCESS_PATH.test(currentPath())) {
      // ユーザー名だけの行は、辞書の語と同じ名前でも訳さない（「{user} • Collaborator」の行だけを訳す）
      if (el.matches(ACCESS_MEMBER_SELECTOR) && !key.includes(' • ')) return null;
      // 削除の確認文の中の名前。要素ごと除外すると文全体も訳されなくなるため、名前だけを引かないようにする
      if (el.matches(ACCESS_REMOVED_NAME_SELECTOR)) return null;
    }
    // ブランチの案内は文全体だけを訳す。一致しない文の一部や、辞書の語と同じブランチ名は訳さない
    if (el.closest(BRANCH_SENTENCE_SELECTOR)) {
      const isSentence = (text) => text.startsWith('This branch is ');
      return isSentence(key) ? globalThis.GitHubUITranslator.findTranslation(dict, key, raw, isSentence) : null;
    }
    const isCodeScanning = CODE_SCANNING_PATH.test(currentPath());
    const isDiscussionRow = DISCUSSION_LIST_PATH.test(currentPath()) && Boolean(el.closest(DISCUSSION_ROW_SELECTOR));
    const isPullRequest = PULL_REQUEST_PATH.test(currentPath());
    const timelineRow = ISSUE_PATH.test(currentPath()) ? el.closest(ISSUE_TIMELINE_ROW_SELECTOR) : null;
    if (timelineRow) {
      if (el.closest(ISSUE_TIMELINE_NAME_SELECTOR)) return null;
      const found = lookupIssueTimeline(key, raw, timelineRow, dict);
      if (found) return found;
    }
    if (isPullRequest && el.matches(`${PULL_EVENT_SELECTOR}, ${PULL_SUMMARY_SELECTOR}, ${PULL_SUMMARY_FROM_SELECTOR}`)) {
      return lookupPullEvent(key, raw, el, dict);
    }
    if (isPullRequest && el.localName === 'span' && /^[0-9][0-9,]*$/.test(key) && el.parentElement?.matches(PULL_EVENT_SELECTOR)) {
      return lookupAddedCommits(key, el, dict);
    }
    if (RUNNER_GROUP_PATH.test(currentPath()) && el.closest(RUNNER_GROUP_COUNT_SELECTOR)) return lookupSelectedWorkflows(key, dict);
    const placed = lookupPlacedWord(key, el, dict);
    if (placed) return placed;
    // PRの上部の「<ユーザー名> merged in <コミット>」。「マージ:」の後にコミットが続くので、「in」は空白にする
    if (isPullRequest && key === 'in' && dict.merged && el.closest('[data-testid="for-you-item-subtext"]')) {
      return { dictKey: 'merged', translation: dict.merged === 'merged' ? key : ' ', exact: true };
    }
    if (PLACED_ONLY_KEYS.has(key)) return null;
    const placedKeys = /^\/[^/]+\/[^/]+\/releases(\/|$)/.test(currentPath()) && el.closest(RELEASE_PEOPLE_SELECTOR) ? RELEASE_PEOPLE_KEYS :
      TEAM_TABS_PATH.test(currentPath()) && el.closest(TEAM_PROJECTS_TITLE_SELECTOR) ? TEAM_PROJECTS_TITLE_KEYS :
      TEAM_TABS_PATH.test(currentPath()) && el.matches(TEAM_ADD_REPOSITORY_SELECTOR) ? TEAM_ADD_REPOSITORY_KEYS :
      DELETED_REPOSITORIES_PATH.test(currentPath()) && el.closest(DELETED_REPOSITORY_STATUS_SELECTOR) ? DELETED_REPOSITORY_USER_KEYS :
      DEPLOY_KEYS_PATH.test(currentPath()) && el.matches(DEPLOY_KEYS_DISABLED_SELECTOR) ? DEPLOY_KEYS_DISABLED_KEYS :
      el.matches(DATE_PICKER_TITLE_SELECTOR) && isDatePickerMonth(el) ? DATE_PICKER_TITLE_KEYS : [];
    if (placedKeys.length) {
      const entries = Object.fromEntries(placedKeys.filter((name) => dict[name]).map((name) => [name, dict[name]]));
      const found = globalThis.GitHubUITranslator.findTranslation(entries, key, raw);
      if (found) return found;
    }
    if (isPullRequest && PULL_DESCRIPTION_AUTHOR_WORDS.has(key) && el.closest(PULL_DESCRIPTION_AUTHOR_SELECTOR)) {
      // 「Created」「by」が別々の要素になっている。「作成日時」「作成者:」と訳すと「Last edited by」と合わないので、
      // 前の語を「Created by」全体の訳にして、「by」は空白にする
      const label = { Created: 'Created by', 'Last edited': 'Last edited by' }[key];
      if (label && dict[label]) return translateAs(key, label, dict);
      if (key === 'by' && dict['Created by'] && dict['Last edited by']) {
        const isEdited = [...mixedTextNodes(el.closest(PULL_DESCRIPTION_AUTHOR_SELECTOR))].some((node) => normalizeText(originalText(node)) === 'Last edited');
        const dictKey = isEdited ? 'Last edited by' : 'Created by';
        return { dictKey, translation: dict[dictKey] === dictKey ? key : ' ', exact: true };
      }
    }
    // ここから先は、訳さない場所かどうかの判定がほとんど。大半の文字は辞書に載らないので、場所を調べる前に辞書を引き、
    // 候補がなければ終える。別のキーの訳を使う語は、その語自身が辞書になくても訳せるので続ける。
    // この下に、辞書にない文字を訳す分岐を足すときは、SHARED_LABEL_WORDSにも加える
    const found = globalThis.GitHubUITranslator.findTranslation(dict, key, raw, canUseVariableKey);
    if (!found && !SHARED_LABEL_WORDS.has(key)) return null;
    // ブランチ名の横のツールチップには、ブランチ名も入る。Gitのブランチ名には半角スペースを使えないので、半角スペースを
    // 含む文言（「Update branch」）だけを訳す。全角スペースなどは使えるので、空白をそろえる前の文字で判定する
    if (isPullRequest && !raw.trim().includes(' ') && el.closest(localClass('branchWithButton'))) return null;
    // 承認の一覧の「<ユーザー名> requested changes」。数字だけの名前は、カードの件数（「2 requested changes」）のキーにも
    // 一致するので、名前のキーだけで引く
    const changesByUser = '{user} requested changes';
    if (isPullRequest && dict[changesByUser] && key.endsWith(' requested changes') && el.closest(localClass('reviewerRow'))) {
      return globalThis.GitHubUITranslator.findTranslation({ [changesByUser]: dict[changesByUser] }, key, raw);
    }
    if (PULL_STATUS_WORDS.has(key) && !(isPullRequest && el.closest(PULL_STATUS_SELECTOR))) return null;
    if (COMPARE_COUNT_WORDS.has(key) && !(COMPARE_PATH.test(currentPath()) && el.closest(COMPARE_COUNT_SELECTOR))) return null;
    if (key === 'committed' && !(COMPARE_PATH.test(currentPath()) && el.closest(COMPARE_COMMIT_SELECTOR))) return null;
    // イシューのフィールドの欄には、選んだ値（ユーザーが決めた選択肢）も同じ場所に入る。選んでいないときの表示だけを訳す。
    // 選択肢の名前が「Choose an option」のことも、「Enter text…」と入力された値のこともあるので、文字だけでなく構造でも見分ける。選んでいないときの表示は欄の
    // 直下に入り、選んだ値はトークンの中に入るか、欄に「hasValue」のクラスが付く
    if (el.closest(ISSUE_FIELD_VALUE_SELECTOR) &&
      !(ISSUE_FIELD_PLACEHOLDERS.has(key) && el.matches(ISSUE_FIELD_VALUE_SELECTOR) && !el.matches('[class*="hasValue"]'))) return null;
    if (LIST_ROW_WORDS.has(key) && !el.closest(LIST_ROW_WORD_SELECTOR)) return null;
    // 最近pushしたブランチの案内と同じ形の、ほかの通知の文字は訳さない。中のボタンは、ほかの場所と同じように扱う
    if (PUSH_NOTICE_PATH.test(currentPath()) && !key.startsWith('had recent pushes ') && el.closest(PUSH_NOTICE_SELECTOR) && !el.closest('button, a')) return null;
    if (DISCUSSION_ROW_WORDS.has(key) && !isDiscussionRow) return null;
    if (NOTIFICATION_REASONS.has(key) && !el.closest(NOTIFICATION_REASON_SELECTOR)) return null;
    if (key === 'or' && !el.closest(OR_SEPARATOR_SELECTOR)) return null;
    if (PULSE_WORDS.has(key) && !(BRANCH_SUMMARY_PATH.test(currentPath()) && el.closest(PULSE_WORD_SELECTOR)) &&
      !(key === 'opened' && ((isPullRequest && el.closest(PULL_HEADER_SELECTOR)) || (ISSUE_PATH.test(currentPath()) && el.closest(ISSUE_BODY_OPENED_SELECTOR)) || el.closest(LIST_ROW_TIMESTAMP_SELECTOR) || el.closest(LIST_ROW_WORD_SELECTOR) || (isCodeScanning && el.closest(CODE_SCANNING_ROW_SELECTOR))))) return null;
    if (CODE_SCANNING_ROW_WORDS.has(key) && !(isCodeScanning && el.closest(CODE_SCANNING_ROW_SELECTOR)) &&
      !(key === 'in' && isDiscussionRow)) return null;
    if (CODE_SCANNING_LABEL_WORDS.has(key) && !(isCodeScanning && el.closest(CODE_SCANNING_LABEL_SELECTOR))) return null;
    if (key === 'All-time' && !(SPONSORS_PERIOD_PATH.test(currentPath()) && el.closest(SPONSORS_PERIOD_SELECTOR))) return null;
    if (SPONSORS_DASHBOARD_WORDS.has(key) && !SPONSORS_DASHBOARD_PATH.test(currentPath())) return null;
    // 「Fixed last week via commit 1a2b3c4」はコミットのIDが入り、文全体を訳せない。一部だけを訳さず、原文のまま残す
    if (key === 'Fixed' && el.closest('[class*="ActionList-Description"]')) return null;
    // 「Dismiss alert」は、全画面にあるお知らせのバーを閉じるボタンと、アラートの却下の両方に使われる。却下のダイアログの
    // 「Dismiss」も、ほかの画面の「閉じる」とは意味が違うので、場所に合う方のキーの訳を使う。ディスカッションの一覧の
    // 「in」はカテゴリの前に付く。コードスキャンの「in」（ファイルの場所）の訳とは分ける
    const sameLabel = key === 'Dismiss alert' && el.closest('.flash') ? 'Dismiss' :
      key === 'Dismiss' && isCodeScanning && el.closest('[class*="Dialog-Footer"]') ? 'Dismiss alert' :
        key === 'in' && isDiscussionRow ? 'Category:' : null;
    if (sameLabel) return translateAs(key, sameLabel, dict);
    if (/^\/pulls(\/|$)/.test(currentPath()) && el.matches(PULL_INBOX_ROW_META_SELECTOR) && !key.startsWith('•')) return null;
    if (PERMISSION_COUNT_WORDS.has(key) && !el.closest(PERMISSION_COUNT_SELECTOR) &&
      !(key === 'selected' && isCodeScanning && el.closest(CODE_SCANNING_SELECTED_SELECTOR))) return null;
    // パルスの「On <ブランチ名>,」。変数で表せない名前（<a>のようなタグと紛れるもの）のときに、「On」だけを
    // 設定のオン・オフの「オン」と訳さない
    if (key === 'On' && BRANCH_SUMMARY_PATH.test(currentPath())) return null;
    if (isRenamedNotificationFilter(key, el)) return null;
    // イシューの履歴の行の外では、「added」「to」のような履歴用のキーを使わない
    if (ISSUE_TIMELINE_KEYS.has(key)) return null;
    return found;
  }

  // イシューの履歴の1行の中の語。同じ語でも、ほかの画面や行の種類によって意味が違うものは、別のキーの訳を使う
  // 履歴の行が、プロジェクトのステータスの変更か。行の文は「moved this from …」か「moved this to」で始まる。
  // 先に訳した部分があっても判定できるように、訳す前の文字を使う
  function isStatusChangeRow(row) {
    return [...row.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && /^moved this (from|to)( |$)/.test(normalizeText(originalText(node))));
  }

  function lookupIssueTimeline(key, raw, row, dict) {
    if (key === 'assigned') return translateAs(key, 'Assigned:', dict);
    if (key === 'in') return translateAs(key, row.querySelector('[class*="closerLink"]') ? 'Closed by:' : 'Project:', dict);
    // プロジェクトのステータスの変更。「moved this from Backlog to 」「In progress in 」のように、ユーザーが決めた
    // ステータスの名前が固定の語と同じテキストに入る。名前は空白も含めて原文のまま残すので、keyではなくrawから取り出す
    const [, text] = globalThis.GitHubUITranslator.splitEdgeSpaces(raw, false);
    const nameIn = (pattern) => (text.match(pattern) ?? key.match(pattern))?.[1];
    // 名前が「by moving to Done」のように固定の語と同じ形でも取り違えないよう、先に行の種類を見分ける
    if (isStatusChangeRow(row)) {
      const from = nameIn(/^moved this from (.+) to$/);
      if (from) {
        if (!dict['moved this from'] || !dict.to) return null;
        return { dictKey: ['moved this from', 'to'], translation: `${dict['moved this from']} ${from} ${dict.to}`, exact: true };
      }
      const status = nameIn(/^(.+) in$/);
      const project = status && translateAs('in', 'Project:', dict);
      if (status) return project && { ...project, translation: `${status} ${project.translation}` };
    } else {
      const closing = nameIn(/^by moving to (.+)$/);
      if (closing) return dict['by moving to'] ? { dictKey: 'by moving to', translation: `${dict['by moving to']} ${closing}`, exact: true } : null;
    }
    return lookupIssueMentions(key, dict) || findIssueTimelineKey(key, raw, dict);
  }

  function findIssueTimelineKey(key, raw, dict) {
    const found = globalThis.GitHubUITranslator.findTranslation(dict, key, raw, (source) => ISSUE_TIMELINE_KEYS.has(source));
    return found && ISSUE_TIMELINE_KEYS.has(found.dictKey) ? found : null;
  }

  // 区切りごとに引いた訳が、すべて原文と同じか（「英語のまま表示する」の項目だけか）。foundのうち区切りの位置はnull
  function isKeptAsIs(parts, found) {
    return found.every((entry, i) => !entry || entry.translation === parts[i]);
  }

  // 「mentioned this in 1 pull request, 2 issues and 3 commits」と、同じ形の件数だけのボタン。種類の組み合わせが
  // 多いので、区切りごとに引いてつなぐ。1つでも訳がなければ、全体を原文のまま残す
  function lookupIssueMentions(key, dict) {
    const match = key.match(/^(mentioned this in )?([0-9][0-9,]* (?:pull request|issue|commit)s?(?:(?:, | and )[0-9][0-9,]* (?:pull request|issue|commit)s?)*)$/);
    if (!match) return null;
    const parts = match[2].split(/(, | and )/);
    const found = parts.map((part, i) => (i % 2 ? null : globalThis.GitHubUITranslator.findTranslation(dict, part, part)));
    const prefix = match[1] ? ['mentioned this in'] : [];
    const words = [...prefix, ...(parts.includes(' and ') ? ['and'] : [])];
    if (words.some((word) => !dict[word]) || found.some((entry, i) => i % 2 === 0 && !entry?.translation)) return null;
    // つなぎの「and」も、Alt+クリックで編集できるようにする
    const dictKey = [...new Set([...prefix, ...parts.flatMap((part, i) => (i % 2 ? (part === ' and ' ? ['and'] : []) : [found[i].dictKey]))])];
    // すべて「英語のまま表示する」の項目なら、区切りの記号も含めて原文のまま残す
    if (words.every((word) => dict[word] === word) && isKeptAsIs(parts, found)) return { dictKey, translation: key, exact: true };
    const isCompact = ['ja', 'zh-CN', 'zh-TW'].includes(activeSettings?.language);
    const [comma, and] = [isCompact ? '、' : ', ', isCompact && dict.and !== 'and' ? dict.and : ` ${dict.and} `];
    const list = parts.map((part, i) => (i % 2 ? (part === ', ' ? comma : and) : found[i].translation)).join('');
    return { dictKey, translation: match[1] ? `${dict['mentioned this in']} ${list}` : list, exact: true };
  }

  // PRの状態のカードの「2 failing, 1 pending」「15 of 16 checks successful. 1 failing check」「1 failing. Expand checks」。
  // 状態の数だけ組み合わせがあるので、区切りごとに引いてつなぐ。1つでも訳がなければ、全体を原文のまま残す。
  // 開いたときの一覧には、アプリが自由に書くチェックの説明が入るので、カードの中だけで使う
  function lookupPullStatus(key, el, dict) {
    const parts = key.split(/(, |\. )/);
    const found = parts.map((part, i) => (i % 2 ? null : findEntry(part, part, el, dict)));
    if (found.some((entry, i) => i % 2 === 0 && !entry?.translation)) return null;
    const dictKey = found.filter(Boolean).map((entry) => entry.dictKey);
    if (isKeptAsIs(parts, found)) return { dictKey, translation: key, exact: true };
    const separators = { ja: ['、', '。'], 'zh-CN': ['，', '。'], 'zh-TW': ['，', '。'] }[activeSettings?.language] || [', ', '. '];
    const translation = parts.map((part, i) => (i % 2 ? separators[part === ', ' ? 0 : 1] : found[i].translation)).join('');
    return { dictKey, translation, exact: true };
  }

  // マージ欄の "3 in progress, 1 queued, 1 successful checks." と、チェックの一覧の "1 failing, 2 pending, and 3 successful
  // checks" の訳を引く。「checks」は最後だけに付くので、種類ごとに「{count} … checks」（1件なら「1 … check」）で引いてつなぐ
  function lookupCheckCounts(key, el, dict) {
    const match = key.match(/^([0-9][0-9,]* [a-z ]+(?:(?:, and |, | and )[0-9][0-9,]* [a-z ]+)*) checks?(\.?)$/);
    if (!match) return null;
    const parts = match[1].split(/, and |, | and /).map((part) => `${part} ${part.startsWith('1 ') ? 'check' : 'checks'}`);
    const found = parts.map((part) => findEntry(part, part, el, dict));
    if (found.some((entry) => !entry?.translation)) return null;
    const dictKey = found.map((entry) => entry.dictKey);
    if (isKeptAsIs(parts, found)) return { dictKey, translation: key, exact: true };
    const [comma, period] = { ja: ['、', '。'], 'zh-CN': ['，', '。'], 'zh-TW': ['，', '。'] }[activeSettings?.language] || [', ', '.'];
    return { dictKey, translation: found.map((entry) => entry.translation).join(comma) + (match[2] && period), exact: true };
  }

  // 複数の状態や件数をつないだ文の訳を引く。1つのテキストノードにも、分かれたテキストノードにも使う
  function lookupStatusCounts(key, el, dict) {
    if (/ checks?$/.test(key) && el.closest(`${CHECK_DIALOG_SUMMARY_SELECTOR}, ${CHECK_BADGE_SELECTOR}, ${CHECK_BADGE_TOOLTIP_SELECTOR}`)) {
      return lookupCheckCounts(key, el, dict);
    }
    if (!PULL_REQUEST_PATH.test(currentPath())) return null;
    if (/ checks?\.?$/.test(key) && el.closest('[data-testid="for-you-item-subtext"]')) return lookupCheckCounts(key, el, dict);
    if (/, |\. /.test(key) && el.closest('[data-testid="mini-status"]')) return lookupPullStatus(key, el, dict);
    return null;
  }

  // リリースの「Edit <名前>」など（RELEASE_LABELS）の訳を引く。名前を含む全体が辞書の語と同じこともある（「Edit」＋
  // 「profile」）ので、辞書より先に引く。名前の空白を変えないように、連続する空白を1つにする前の文字列から名前を取り出す
  function lookupReleaseLabel(text, el, dict) {
    const [, body] = globalThis.GitHubUITranslator.splitEdgeSpaces(text, false);
    const label = RELEASE_LABELS.find(({ selector, pattern }) => pattern.test(body) && el.closest(selector));
    if (!label) return null;
    const { pattern, dictKey } = label;
    const isKept = !dict[dictKey] || dict[dictKey] === dictKey;
    return { dictKey, translation: isKept ? body : `${dict[dictKey]} ${body.replace(pattern, '')}`, exact: false };
  }

  // 1つのテキストノードや属性値の訳を引く
  function lookupEntry(text, el, dict) {
    const key = normalizeText(text);
    const label = RELEASE_FORM_PATH.test(currentPath()) && lookupReleaseLabel(text, el, dict);
    if (label) return label;
    const found = findEntry(key, text, el, dict);
    if (found) return found;
    const counts = lookupStatusCounts(key, el, dict);
    if (counts) return counts;
    // ファイル表示の「122 lines (77 loc) · 6.15 KB」。サイズは小数と単位を含むので、行数の部分だけを訳す
    const size = key.match(/^(.+ loc\)) · (.+)$/);
    const lines = size && el.closest(BLOB_SIZE_SELECTOR) && findEntry(size[1], size[1], el, dict);
    if (lines) return { ...lines, translation: `${lines.translation} · ${size[2]}`, exact: true };
    // リリース作成画面のTargetボタンは固定ラベルとユーザーが選択したブランチ名を
    // 1つの文字列（例: "Target: main"）に結合する。完全一致の原則を保ちつつ、
    // 用途を限定して固定の接頭辞だけを訳し、選択値は原文のまま保持する
    const target = dict['Target:'] && key.match(/^Target:\s+(.+)$/);
    if (target && el.closest('.js-release-target-wrapper')) {
      return { dictKey: 'Target:', translation: `${dict['Target:']} ${target[1]}`, exact: true };
    }
    return null;
  }

  // Alt+クリックで編集する項目は、画面上の文字全体ではなく辞書のキーにする
  // （"Target: main" は "Target:"、名前を含む文は "{user}" などの変数入りのキーの項目で訳すため）。
  // 複数の項目をつないだ文（"2 failing, 1 pending"）では、キーの配列を返す
  function lookupKey(text, el, dict) {
    return lookupEntry(text, el, dict)?.dictKey ?? null;
  }

  // 前後の空白は残したまま訳文に置き換えた値を返す。辞書に一致しなければnull。
  // 前後の空白を除いた全体を置き換えるので、値の中の余分な改行も訳文で解消される
  function translateValue(value, el, dict) {
    const found = lookupEntry(value, el, dict);
    if (!found || (!found.translation && !found.edges)) return null;
    const [before, , after] = globalThis.GitHubUITranslator.splitEdgeSpaces(value, found.exact);
    const { edges } = found;
    return (!edges || edges.before ? before : '') + found.translation + (!edges || edges.after ? after : '');
  }

  // 属性値の翻訳。書き込みは値が変わるときだけ（理由はsetNodeValueを参照）
  function translateAttribute(el, name, dict) {
    const value = el.getAttribute(name);
    if (!value || isOwnAttribute(el, name, value)) return;
    const replacement = translateValue(value, el, dict);
    if (replacement === null) return;
    if (replacement === value) {
      // 自己マッピングや「英語のまま表示」の項目も、Alt+クリックで編集できるようキーを記録する
      if (name === 'placeholder') {
        trackSource(el, 'placeholder', lookupKey(value, el, dict), () => el.getAttribute('placeholder') === value);
      }
      return;
    }
    writePageAttribute(el, name, replacement);
    rememberAttribute(el, name, replacement, value);
    // placeholderは画面に表示されるため、テキストと同じくAlt+クリックで編集できるようにする
    if (name === 'placeholder') {
      trackSource(el, 'placeholder', lookupKey(value, el, dict), () => el.getAttribute('placeholder') === replacement);
    }
  }

  // GitHubの日付・相対時刻（<relative-time>）は表示文字列がShadow DOM内にあり、
  // テキストノードの走査では届かない。この要素はlang属性に応じてIntlで書式を
  // 切り替えるため、辞書を使わず属性だけで翻訳先の言語にする（"last week"→"先週"）。
  // prefix未指定時の既定値は英語の"on"で「on 9月9日」となるため空にする。
  // GitHubがprefixを明示している要素はその指定を尊重して触らない
  let relativeTimeLang = null;

  function localizeRelativeTimes(root) {
    if (!relativeTimeLang || !(root instanceof Element)) return;
    const elements = root.matches('relative-time') ? [root] : root.querySelectorAll('relative-time');
    for (const el of elements) {
      // hydration前のReactパーシャル内は触らない（理由はEXCLUDE_SELECTOR_BASEの
      // react-partial:not(.loaded)を参照）。hydration完了時のtranslateAllで処理される
      if (el.closest('react-partial:not(.loaded)')) continue;
      if (el.getAttribute('lang') !== relativeTimeLang) writePageAttribute(el, 'lang', relativeTimeLang);
      if (!el.hasAttribute('prefix')) writePageAttribute(el, 'prefix', '');
      fixNarrowRelativeTime(el);
    }
  }

  // format="micro"かつtense指定ありの<relative-time>（Issue一覧の"8h ago"等）は、
  // format-style属性に関係なくIntl.RelativeTimeFormatのnarrowで書式化される。
  // フランス語・ロシア語等ではnarrowが"-3 sem."のように符号だけで過去・未来を表すため、
  // 描画後の表示文字列を同じ数値・単位のshort（"il y a 3 sem."）に置き換える。
  // narrowで符号が付かない言語（ja、de、es等）や、書式が一致しない文字列は変更しない
  const RELATIVE_TIME_UNITS = ['second', 'minute', 'hour', 'day', 'week', 'month', 'year'];
  const narrowRelativeFormats = new Map();

  function getNarrowRelativeFormats(lang) {
    if (narrowRelativeFormats.has(lang)) return narrowRelativeFormats.get(lang);
    let formats = null;
    try {
      const narrow = new Intl.RelativeTimeFormat(lang, { numeric: 'always', style: 'narrow' });
      const short = new Intl.RelativeTimeFormat(lang, { numeric: 'always', style: 'short' });
      // 過去・未来のどちらかが符号で始まる言語だけを対象にする
      const signed = /^[-+\u2212]/;
      if (signed.test(narrow.format(-3, 'week')) || signed.test(narrow.format(3, 'week'))) {
        formats = { narrow, short };
      }
    } catch {
      // Intl.RelativeTimeFormatが使えない、または未対応の言語タグ
    }
    narrowRelativeFormats.set(lang, formats);
    return formats;
  }

  function convertNarrowRelativeTime(text, lang) {
    const formats = getNarrowRelativeFormats(lang);
    const digits = text.replace(/\D/g, '');
    if (!formats || !digits) return text;
    const n = Number(digits);
    for (const unit of RELATIVE_TIME_UNITS) {
      for (const value of [-n, n]) {
        if (formats.narrow.format(value, unit) === text) return formats.short.format(value, unit);
      }
    }
    return text;
  }

  function fixNarrowRelativeTime(el) {
    if (!relativeTimeLang || el.getAttribute('lang') !== relativeTimeLang) return;
    const span = el.shadowRoot?.querySelector('[part="root"]');
    if (!span) return;
    const text = span.textContent;
    const converted = convertNarrowRelativeTime(text, relativeTimeLang);
    if (converted !== text) span.textContent = converted;
  }

  // 表示は時間の経過やlang属性の変更で要素自身が書き換えるため、書き換えのたびに
  // 発火するrelative-time-updatedイベント（bubbles・composed）で毎回置き換える。
  // 翻訳の可否はhandleMutationsと同じ順に確かめる。権限の確認中（一時停止）は何もせず、
  // 確認を終えたらページ全体の翻訳し直し（localizeRelativeTimes）で置き換える。
  // 除外したページへ移ってリロードを待っている間も置き換えない
  function handleRelativeTimeUpdated(event) {
    if (isPaused()) return;
    checkNavigation();
    if (isPaused() || reloadPendingPath !== null) return;
    const el = event.target;
    if (el instanceof Element && el.localName === 'relative-time') fixNarrowRelativeTime(el);
  }

  // タブと切り替えボタン（「プレビュー / コード」）は、選択中に太字になっても幅が変わらないように、属性に入れた同じ文字を
  // 見えない太字で重ねて幅を決める。属性が英語のままだと、訳が短いときに余白が残るので、訳とそろえる
  const SIZING_LABELS = [
    ['data-content', ':is(nav a, [role="tablist"] :is(a, button)) > span[data-component="text"]'],
    ['data-text', 'button [class*="SegmentedControl-Text"]']
  ];
  function syncSizingLabel(node) {
    const label = node.parentElement;
    const name = SIZING_LABELS.find(([attribute, selector]) => label?.hasAttribute(attribute) && label.matches(selector))?.[0];
    if (!name || label.childNodes.length !== 1) return;
    const original = singleOriginals.get(node);
    if (label.getAttribute(name) !== original || !isOwnText(node)) return;
    writePageAttribute(label, name, node.nodeValue);
    rememberAttribute(label, name, node.nodeValue, original);
  }

  function translateElement(el, dict) {
    // 見出しごと除外すると中のツールチップも訳されなくなるため、aria-labelだけを対象から外す
    if (!el.matches(`${USER_MENU_HEADING_SELECTOR}, ${LIST_VIEW_ITEM_SELECTOR}, ${PULL_CHECK_ROW_SELECTOR}`)) translateAttribute(el, 'aria-label', dict);
    // placeholder属性もテキストノードではないため個別に処理する
    translateAttribute(el, 'placeholder', dict);
    // クリックしたときにGitHubがconfirm()で表示する確認文。表示にしか使われず、送信もされないので、
    // nameを持つ送信ボタンでも訳す
    translateAttribute(el, 'data-confirm', dict);
    // titleにはユーザー名やファイル名が入ることが多いため、固定の説明だけが入る立場のラベルに限る
    if (el.matches(ROLE_LABEL_SELECTOR)) translateAttribute(el, 'title', dict);

    // <select>の<option>群（国名一覧など巨大な参照データ）は翻訳対象外
    if (el.tagName === 'SELECT') return;

    // <textarea>の子テキストノードは表示用のテキストではなくユーザーの入力内容
    // （例: 自己紹介欄）そのものであり、placeholder属性を持つ場合は許可リストの
    // textarea[placeholder]にマッチしてここまで到達しうる。INPUTのvalueと同様、
    // 完全一致すると入力内容を書き換えてしまうため、placeholder処理後は必ず抜ける
    if (el.tagName === 'TEXTAREA') return;

    // <input type="submit"/"button"/"reset">はテキストノードではなくvalue属性が
    // ボタンラベルとして表示されるため、個別に処理する。
    // data-disable-withは送信中に一時的に表示されるラベルなのであわせて処理する。
    // valueの翻訳はボタン系typeに限定する。テキスト入力欄のvalueはユーザーの
    // 入力内容そのものであり、翻訳すると入力中の値を書き換えてしまうため
    if (el.tagName === 'INPUT') {
      if (el.type !== 'submit' && el.type !== 'button' && el.type !== 'reset') return;
      // nameを持つ送信ボタンは、押されるとvalueが送信値として送られる（Railsのcommit=Save等）。
      // 送信データは submit イベントの外（クリック処理や後続のタスク）でも new FormData() で
      // 作られうるため、どの経路でも原文を送れるよう value と data-disable-with を訳さない
      if (el.type === 'submit' && el.name) return;
      const original = el.value;
      const replacement = isOwnAttribute(el, 'value', original) ? null : translateValue(original, el, dict);
      if (replacement !== null && replacement !== original) {
        writePageAttribute(el, 'value', replacement);
        rememberAttribute(el, 'value', replacement, original);
        trackSource(el, 'value', lookupKey(original, el, dict), () => el.value === replacement);
      } else if (replacement === original) {
        // 自己マッピングや「英語のまま表示」の項目も、Alt+クリックで編集できるようキーを記録する
        trackSource(el, 'value', lookupKey(original, el, dict), () => el.value === original);
      }
      translateAttribute(el, 'data-disable-with', dict);
      return;
    }

    // role="menu"/"listbox"は国名・タイムゾーン一覧のような巨大な参照データが
    // 丸ごと隠し要素として含まれることがあるため、件数上限を設ける。
    // nav/header/dialog/label/heading等の一般的なUI領域には上限を適用しない
    // （Settingsサイドバーのような正規のナビゲーションを誤って除外しないため）
    const role = el.getAttribute('role');
    const isBoundedContainer = role === 'menu' || role === 'listbox';

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    const textNodes = new Set();
    let node;
    while ((node = walker.nextNode())) {
      // <textarea>の子テキストノードは入力欄の初期値（defaultValue）そのもの。親要素を起点に
      // 走査したときもここで拾われ、書き換えるとフォームのリセット時などに訳文が入力内容として
      // 戻ってしまう（コメント欄の下書き「Star」が「スター」になる等）。textarea自身を起点に
      // した場合の早期returnと同じく、内容には一切触れない
      if (node.parentElement && node.parentElement.closest('textarea')) continue;
      textNodes.add(node);
      if (isBoundedContainer && textNodes.size > 100) return;
    }

    // インライン要素で分割された文を、個々のテキストノードより先に文単位で訳す。
    // 先にリンク文言だけが単独キー（"Learn more"等）で訳されると文全体が一致しなくなるため。
    // 走査起点がリンク自身の場合（動的更新時）も、許可リスト内なら親の文を対象にする
    const mixedCandidates = new Set();
    for (const textNode of textNodes) {
      const parent = textNode.parentElement;
      const origin = mixedOrigins.get(textNode);
      if (origin) {
        if (origin.parent !== parent || !origin.owner.contains(textNode)) {
          if (!isExcludedElement(parent)) restoreMixedNode(origin);
        } else if (el.contains(origin.owner)) {
          // 外側の直下のテキストがすべて削除され、リンク内のspanだけが残る場合もある
          mixedCandidates.add(origin.owner);
        }
      }
      // 親がインライン要素なら、それを含む文を先に照合する。インライン要素の中で
      // テキストノードが隣り合っている場合（<a>Update comment</a>が2つのノードの場合）は
      // 外側の文では扱えないため、インライン要素自身も候補にする
      const candidates = isInlineElement(parent) ? [parent.parentElement, parent] : [parent];
      for (const candidate of candidates) {
        if (candidate && (el.contains(candidate) || candidate.closest(getAllowlistSelector()))) {
          mixedCandidates.add(candidate);
        }
      }
    }
    mixedCandidates.forEach((candidate) => translateMixedContent(candidate, dict, textNodes));

    for (const textNode of textNodes) {
      // 全文が一致しなくなったあとに個別訳が除外対象へ変わることもある。
      // ページ側で更新された値は残し、自己マッピングも含めて編集キーを破棄する
      if (restoreExcludedSpanText(textNode)) continue;
      // 「オーナー名」やユーザー名の前半だけが先に描画されて訳されたあとに、残りが追加されることがある
      if (singleOriginals.has(textNode) &&
        (isSlashSeparatedName(textNode) || isUserNameText(sourceText(textNode), textNode.parentElement))) {
        restoreSingleText(textNode);
        continue;
      }
      // 書き込んだ訳文のままなら引き直さない（理由はwrittenTextsを参照）
      if (isOwnText(textNode)) continue;
      // 許可リストの要素が入れ子になっていると、同じテキストに何度も来る。この走査で訳がなかった文字は引き直さない
      if (translationPass.untranslated.get(textNode) === textNode.nodeValue) continue;
      const replacement = isAddedCommitsGap(textNode, dict) ? '' : translateValue(textNode.nodeValue, textNode.parentElement, dict);
      if (replacement === null) translationPass.untranslated.set(textNode, textNode.nodeValue);
      // 大半のテキストノードは辞書に載らないため、重い除外判定は辞書ヒット時だけ行う
      if (replacement === null || isSlashSeparatedName(textNode) || isUserNameText(textNode.nodeValue, textNode.parentElement) ||
        isCheckDescription([textNode], normalizeText(textNode.nodeValue)) || isExcludedElement(textNode.parentElement)) continue;
      // 書き込むと原文が失われるため、辞書キーは先に引く
      const dictKey = lookupKey(textNode.nodeValue, textNode.parentElement, dict);
      // 自己マッピング（"Wiki": "Wiki"）など表示が変わらないものは書き込まないが、
      // Alt+クリックでの訳の編集（「Wiki」を訳したい等）には使えるよう、キーは記録する
      if (replacement !== textNode.nodeValue) {
        singleOriginals.set(textNode, textNode.nodeValue);
        setNodeValue(textNode, replacement);
        syncSizingLabel(textNode);
      }
      trackTextNode(textNode, dictKey);
    }
  }

  // 許可リストの走査から外れた場合も、除外された訳文を原文に戻す。
  // ここでは翻訳を新たに行わず、記録のある文と個別訳だけを確認する
  function restoreExcludedTranslations(el) {
    const nodes = new Set(mixedTextNodes(el));
    const owners = new Set();
    if (mixedWrites.has(el)) owners.add(el);
    for (const node of nodes) {
      const origin = mixedOrigins.get(node);
      if (origin) owners.add(origin.owner);
      else restoreExcludedSpanText(node);
    }
    for (const owner of owners) {
      const previous = mixedWrites.get(owner);
      if (previous) revalidateMixedContent(owner, previous, nodes);
    }
  }

  // withTranslationPassの中で呼ぶ。走査の起点が何百個もあることがあるので、使い回す値は起点ごとに作り直さない
  function translateAll(root, dict) {
    localizeRelativeTimes(root);
    const allowlistSelector = getAllowlistSelector();
    function visit(el) {
      if (!isExcludedElement(el)) {
        translateElement(el, dict);
        return;
      }
      if (el.tagName === 'SPAN' && isInlineElement(el)) responsiveSpans.add(el);
      if (responsiveSpanOf(el)) restoreExcludedTranslations(el);
    }
    if (root.matches?.(allowlistSelector)) visit(root);
    root.querySelectorAll(allowlistSelector).forEach(visit);
  }

  // ==== 翻訳しないページ・リポジトリ ====
  //
  // 除外したページで読み込んだときは翻訳を始めず、除外していないページへSPAで移った時点で始める。
  // 翻訳したあとで除外したページへ移ったときはリロードする。翻訳前の原文はすべてのテキストに
  // ついて持っているわけではない（writtenTextsが持つのは書き込んだ値）ため、元に戻すより確実
  let exclusions = { excludedPages: [], excludedRepos: [] };
  // 除外はホストごとに保存する（github.comと *.ghe.com で同じパスでも別のページ）
  const exclusionHost = location.hostname;
  // 翻訳が有効で言語も決まったときの設定。nullなら翻訳しない（除外の切り替えも何もしない）
  let activeSettings = null;
  // 辞書を読み込み中か。読み込み中はstartTranslationを重ねて呼ばない
  let dictionaryLoading = false;
  // 辞書を読み込めなかったか。読み込めなかったら、このページでは翻訳を始め直さない
  let dictionaryUnavailable = false;
  // リロードを待っているパス。待っている間は、新しく現れた部分を翻訳しない。
  // リロードは取り消されることがある（ページのbeforeunloadの確認で「このページに留まる」を選んだ等）。
  // そのときは、除外していないページへ移った時点で待つのをやめて翻訳し直し、
  // 別の除外したページへ移ったらもう一度リロードする
  let reloadPendingPath = null;
  // 翻訳を始めたあと、ページ全体を翻訳し直す関数（startTranslationが設定する）
  let retranslatePage = null;
  // ページを移ったあとの訳し直し。訳す範囲はパスで決まるので、中身が変わったときの翻訳だけでは、
  // 画面の中身がURLより先に入れ替わった場合に、前のパスの範囲で訳したまま残る
  let retranslateAfterMove = null;
  let lastPath = location.pathname;
  // 権限は、除外と同じくパスが変わったときだけ確認し直す。クエリやハッシュだけの変化（?tab=… や行番号の
  // #L10 など）でも確認すると、そのたびにbackgroundへの往復とページ全体の翻訳し直しが起きる。
  // 取り消しは、タブへの直接の知らせ・storageの合図・タブの再表示・BFCacheからの復帰でも確認する
  let lastCheckedPath = location.pathname;

  // 除外の読み込みに失敗しても、翻訳そのもの（同梱辞書による翻訳）は止めない。除外なしとして翻訳を始め、
  // 少し間をおいて読み直す。読み込めたら反映する（翻訳済みのページは、ほかのタブで除外したときと同じく
  // リロードせず、次にページを移ったときに反映する）
  const EXCLUSION_RETRY_DELAYS = [1000, 5000, 30000];

  // 保存済みの除外を読み込む。読み込みの途中で受け取った変更は、読み込んだ一覧に重ねて返す
  // （shared.jsのcreateExclusionLoaderを参照）。読み込んだ結果は、受け取ってすぐ（同期的に）exclusionsへ入れる
  const { createExclusionLoader, exclusionsFromItems } = globalThis.GitHubUITranslator;
  const exclusionLoader = createExclusionLoader();
  // ポップアップの通知で一覧を取得できたら、初回読み込みの再試行は不要。進行中の読み込みも結果を使わない
  let popupExclusionsApplied = false;

  // 一緒に読み込んだ全項目を返す。読み込まなかったか、失敗したらnullを返す
  async function loadInitialExclusions(attempt = 0) {
    if (stopped || popupExclusionsApplied) return null;
    let loaded;
    try {
      loaded = await exclusionLoader.load();
    } catch (e) {
      if (stopped || popupExclusionsApplied) return null;
      console.error('[GitHub UI Translator] 除外の設定を読み込めませんでした', e);
      if (attempt < EXCLUSION_RETRY_DELAYS.length) {
        setTimeout(() => loadInitialExclusions(attempt + 1), EXCLUSION_RETRY_DELAYS[attempt]);
      }
      return null;
    }
    if (!stopped && !popupExclusionsApplied) {
      exclusions = exclusionsFromItems(loaded.items, exclusionHost);
      applyExclusions({ reloadIfExcluded: false });
    }
    return loaded.stored;
  }

  function isCurrentPageExcluded() {
    return globalThis.GitHubUITranslator.isPathExcluded(location.pathname, exclusions);
  }

  // 現在のページと除外設定に合わせて、翻訳を始めるかリロードする。
  // reloadIfExcluded: 翻訳済みのページが除外されていたらリロードするか。ほかのタブで設定を
  // 変えたときは、書きかけのコメントなどを失わないようリロードせず、次にページを移ったときに反映する。
  // stored: ページを開いたときに読み込んだ全項目。あとから始めるときは古くなっているので渡さない
  function applyExclusions({ reloadIfExcluded, stored = null }) {
    if (!activeSettings || isPaused()) return;
    const excluded = isCurrentPageExcluded();
    if (!excluded) {
      deferredExclusionPath = null;
      if (reloadPendingPath !== null) {
        reloadPendingPath = null;
        retranslatePage?.();
      }
      if (!retranslatePage && !dictionaryLoading && !dictionaryUnavailable) {
        startTranslation(activeSettings, stored).finally(revealPage);
      }
    } else if (retranslatePage && reloadIfExcluded && reloadPendingPath !== location.pathname) {
      // 訳の保存でリロードを保留する場合も、除外が決まった時点で新しい要素の翻訳を止める
      reloadPendingPath = location.pathname;
      deferredExclusionPath = location.pathname;
      reloadIfReady();
    }
  }

  // SPA（Turbo・React）でのページ移動を検知する。DOMの変更・popstate・turbo:loadのたびに
  // パスを比べる（1フレームに1回）。content scriptはページ側のhistory.pushStateを横取りできず、
  // DOMを変えずにURLだけを変える移動はこれらでは分からないため、一定間隔でも比べる
  const NAVIGATION_POLL_INTERVAL = 500;
  function checkNavigation() {
    if (isPaused()) return;
    if (isEnterprise && location.pathname !== lastCheckedPath) {
      checkGheAccess();
      return;
    }
    // Turboなどがbodyごと差し替えたときは、待機中の編集を残さない
    if (editorHost && !editorHost.isConnected) closeEditor();
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    applyExclusions({ reloadIfExcluded: true });
    retranslateAfterMove?.();
  }

  function watchNavigation() {
    let scheduled = false;
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        checkNavigation();
      });
    };
    trackObserver(new MutationObserver(schedule)).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('popstate', schedule, { signal: stopSignal });
    document.addEventListener('turbo:load', schedule, { signal: stopSignal });
    stoppableIntervals.add(setInterval(checkNavigation, NAVIGATION_POLL_INTERVAL));
  }

  // 表示中のページが属するリポジトリ（owner/repo）。パスの形だけでは /customer-terms/general-terms
  // のようなGitHub自体のページと区別できないため、リポジトリのページにだけあるものを確かめる。
  // リポジトリ名とタブが並ぶヘッダー（#repository-container-header）は設定画面も含むリポジトリの
  // ページにあり、ほかのページにはない。headのmetaはリポジトリのページの多くにあるが、
  // 設定画面の一部（secrets・rules）にはない（いずれも2026年12月に実際のGitHubで確認）
  function currentRepository() {
    const repository = globalThis.GitHubUITranslator.repositoryFromPath(location.pathname);
    if (!repository) return null;
    const nwo = document.querySelector('meta[name="octolytics-dimension-repository_nwo"]')?.content;
    if (nwo?.toLowerCase() === repository || document.getElementById('repository-container-header')) return repository;
    return null;
  }

  // ポップアップで切り替えたタブは、storage.onChangedを待たずにすぐ反映する。除外の一覧は、ポップアップの手元の
  // 値ではなく、保存済みの最新の値を読み直して使う。
  // リロードするのは、ポップアップが今回追加した除外（added: { key, id } の配列）が、読み直した時点でも同じidで
  // 保存されていて、現在のページに当てはまるときだけにする。次の場合はリロードせず、書きかけの内容を守る
  // （ほかのタブでの変更と同じく、次にページを移ったときに反映する）
  // - 通知のあとで取り消された（削除して再追加された場合も、idが変わるので取り消されたものとして扱う）
  // - 別のタブで追加されたリポジトリ単位の除外などだけが当てはまる
  // - 判定の途中でポップアップのスイッチがまた押された（holdExclusionReload）。押された操作が終わったあと、
  //   ポップアップが改めて通知する
  let reloadDecisionSeq = 0;
  // 復帰時の権限確認とポップアップの操作が重なったら、確認後に保存済みのidを改めて照合する
  let pendingPopupChange = null;

  function decideReloadAfterPopupChange(added, attempt) {
    const seq = ++reloadDecisionSeq;
    pendingPopupChange = accessCheckPending ? added : null;
    if (accessCheckPending) return;
    const { isExclusionKey, isPathExcluded } = globalThis.GitHubUITranslator;
    const candidates = added.filter((entry) => isExclusionKey(entry?.key) && typeof entry.id === 'string');
    exclusionLoader.loadItems()
      .then((items) => {
        if (seq !== reloadDecisionSeq) return;
        if (accessCheckPending) {
          pendingPopupChange = added;
          return;
        }
        popupExclusionsApplied = true;
        exclusions = exclusionsFromItems(items, exclusionHost);
        const stillAdded = candidates.filter(({ key, id }) => items[key]?.id === id);
        const addedExclusions = exclusionsFromItems(Object.fromEntries(stillAdded.map(({ key }) => [key, items[key]])), exclusionHost);
        applyExclusions({ reloadIfExcluded: isPathExcluded(location.pathname, addedExclusions) });
      })
      .catch((e) => {
        // 読み込めなければ、少し間をおいて最新の設定で判定し直す（その間に新しい判定が始まっていたら、そちらに任せる）
        if (seq !== reloadDecisionSeq) return;
        console.error('[GitHub UI Translator] 除外の設定を読み込めませんでした', e);
        if (attempt >= EXCLUSION_RETRY_DELAYS.length) return;
        setTimeout(() => {
          if (seq === reloadDecisionSeq) decideReloadAfterPopupChange(added, attempt + 1);
        }, EXCLUSION_RETRY_DELAYS[attempt]);
      });
  }

  // ポップアップからの問い合わせに答える。ポップアップは"tabs"権限がなくタブのURLを
  // 読めないため、表示中のページのホスト・パス・リポジトリはcontent.jsが返す
  chrome.runtime.onMessage?.addListener((message, sender, sendResponse) => {
    if (sender?.id && sender.id !== chrome.runtime.id) return;
    if (stopped) return;
    if (message?.type === 'gheAccessRemoved') {
      if (isEnterprise && message.removed?.includes(`${location.origin}/*`)) stopContentScript();
      return;
    }
    if (message?.type === 'getPageInfo') {
      if (isEnterprise) checkNavigation();
      if (accessCheckPending) return;
      sendResponse({
        host: exclusionHost,
        path: globalThis.GitHubUITranslator.normalizePagePath(location.pathname),
        repository: currentRepository()
      });
    } else if (message?.type === 'holdExclusionReload') {
      // ポップアップでスイッチが押された。判定中の読み込み結果の反映とリロードを取り消す。
      // 取り消した判定の追加は、ポップアップが次の通知に含め直す
      reloadDecisionSeq++;
      pendingPopupChange = null;
    } else if (message?.type === 'applyExclusions') {
      decideReloadAfterPopupChange(Array.isArray(message.added) ? message.added : [], 0);
    }
  });

  // 最初の翻訳が終わるまで見えなくしていたページを表示し、使わなかった先読みの辞書を捨てる（cloak.jsを参照）
  function revealPage() {
    globalThis.GitHubUITranslatorCloak?.reveal();
  }

  async function initialize() {
    const { settings, stored } = await getSettings();
    // 設定の読み込み（言語の自動判定など）を待つ間に停止したら、監視を始めない
    if (stopped || !settings.enabled || !settings.language) {
      revealPage();
      return;
    }
    activeSettings = settings;
    // 翻訳用のMutationObserverより先に作り、ページ移動の判定を翻訳より先に行う
    watchNavigation();
    applyExclusions({ reloadIfExcluded: false, stored });
    // 除外したページなど、翻訳を始めなかったとき
    if (!dictionaryLoading) revealPage();
  }

  async function startTranslation(settings, stored) {
    dictionaryLoading = true;
    const {
      language,
      translateGlobalHeader: globalHeaderEnabled,
      editOnAltClick
    } = settings;
    translateGlobalHeader = globalHeaderEnabled;

    const { dict, bundled } = await loadDictionary(language, stored);
    dictionaryLoading = false;
    if (stopped) return;
    // 辞書を読み込む間に、ほかのタブでこのページが除外されたり、除外したページへ移ったりしていたら
    // 始めない。あとで除外していないページへ移るか除外が解除されたら、applyExclusionsが始め直す
    if (isCurrentPageExcluded()) return;
    // 辞書を読み込めなかったときは開始済みとして扱い、始め直さない。辞書ファイルが壊れているなど
    // 読み直しても直らないことが多く、ページを移るたびに読み込みとエラー出力を繰り返さないようにする
    // retranslatePageは設定しないので、翻訳していないページを除外したページへ移ってもリロードしない
    if (Object.keys(bundled).length === 0) {
      dictionaryUnavailable = true;
      return;
    }
    if (editOnAltClick) enableAltClickEditor(language, bundled);
    // 言語コード（ja、zh-CN、pt-BR等）はそのままBCP 47の言語タグとして使える
    relativeTimeLang = language;
    document.addEventListener('relative-time-updated', handleRelativeTimeUpdated, { capture: true, signal: stopSignal });

    // SPA対応: GitHubの動的DOM更新に追従する
    // 自分の書き込みもcharacterDataミューテーションとして観測されるため、翻訳処理の
    // 直後にtranslateAndFlushでそのレコードを捨てる。捨て損ねても再走査がループしない
    // ことはsetNodeValueの「値が変わるときだけ書き込む」ガードが保証する。
    // 複数ミューテーションはrequestAnimationFrameで1回にまとめる
    //
    // 監視対象はdocument.bodyではなくdocumentElement（<html>）にする。
    // GitHubのTurboナビゲーション（特に「戻る/進む」の履歴復元）は<body>要素ごと
    // 置き換えるため、bodyを監視していると置換後に一切検知できなくなる。
    let scheduled = false;
    const pendingRoots = new Set();
    const pendingMoves = new Set();
    // 要素ごと移動した、全文で訳した文の要素と、個別に訳したテキストノード
    const pendingMovedSentences = new Set();
    const pendingMovedTexts = new Set();
    // 移動した、属性を訳した要素
    const pendingMovedAttributes = new Set();
    // 走査起点を親にまとめても、roleを失ったspanの復元は省略しない
    const pendingSpans = new Set();

    function addPendingRoot(node) {
      const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      if (!(element instanceof Element) || !element.isConnected) return;
      // 名前を訳さないリンクでも、中のバッジなど固定の文言は訳す（isUserContentLink）。リンク自体が除外対象でも、
      // その中だけを走査する。訳すかどうかは、translateAllが要素ごとに判定する
      const isExcluded = isExcludedElement(element);
      if (isExcluded && !isUserContentLink(element)) return;

      // 許可リスト要素の内側に追加された通常のspan等も拾うため、最も近い
      // 許可リスト祖先を走査起点にする。該当祖先がなければ追加された部分木だけを
      // 起点にし、内部にあるbutton等の許可リスト要素をtranslateAllで探索する。
      pendingRoots.add((!isExcluded && element.closest(getAllowlistSelector())) || element);
    }

    // 記録した起点を取り出す。同じフレーム内で親子両方が変更された場合は、より外側の起点だけを残す。
    // 記録するたびにほかの起点と比べると、要素が一度に何百個も追加されたときに時間がかかるので、取り出すときに祖先を調べる
    function takePendingRoots() {
      const roots = [...pendingRoots].filter((root) => {
        for (let el = root.parentElement; el; el = el.parentElement) {
          if (pendingRoots.has(el)) return false;
        }
        return true;
      });
      pendingRoots.clear();
      return roots;
    }

    // hydration未完了のReactパーシャルは除外リストで翻訳を保留しているため、
    // loadedクラスが付いた時点（＝hydration完了）を検知してそこから翻訳する。
    // パーシャルごとに専用のobserverを張り、loadedになったら監視を終える。
    // loadedが付かないままの場合は翻訳されないだけで、動作は壊れない
    const watchedPartials = new WeakSet();

    function watchPartialHydration(partial) {
      if (watchedPartials.has(partial)) return;
      watchedPartials.add(partial);
      const hydrationObserver = new MutationObserver(() => {
        if (stopped) {
          hydrationObserver.disconnect();
          return;
        }
        if (!partial.classList.contains('loaded')) return;
        hydrationObserver.disconnect();
        // パーシャル自体が許可リスト要素の内側にある場合（Appearanceの#settings-frame等）、
        // パーシャル内の素のspan等は祖先を起点にしないと拾えない。addPendingRootと同じく
        // 最も近い許可リスト祖先を起点にする
        translateAndFlush([partial.closest(getAllowlistSelector()) || partial]);
      });
      hydrationObserver.observe(partial, { attributes: true, attributeFilter: ['class'] });
    }

    function watchPendingPartials(node) {
      if (!(node instanceof Element)) return;
      const selector = 'react-partial:not(.loaded)';
      if (node.matches(selector)) watchPartialHydration(node);
      node.querySelectorAll(selector).forEach(watchPartialHydration);
    }

    // 訳せる場所か、どの訳を使うかが変わった部分木を、原文に戻して引き直せるように記録する
    function queueRestore(node) {
      for (const text of mixedTextNodes(node)) {
        const origin = mixedOrigins.get(text);
        if (origin && node.contains(origin.owner)) pendingMovedSentences.add(origin.owner);
        else if (!origin && (singleOriginals.has(text) || translatedSources.get(text.parentElement)?.has(text))) pendingMovedTexts.add(text);
      }
      if (!(node instanceof Element)) return;
      for (const el of [node, ...node.querySelectorAll(WRITTEN_ATTRIBUTE_SELECTOR)]) {
        if (writtenAttributes.has(el)) pendingMovedAttributes.add(el);
      }
    }

    // 一覧や、以前の形のPR画面の履歴の行の語は、作成者のリンクや日付が同じ段にあるときだけ訳す
    // （LIST_ROW_WORD_SELECTOR・DISCUSSION_ROW_SELECTOR・PULL_EVENT_SELECTOR）。
    // それらが後から追加されたり消えたりすると、変わっていない隣の要素も訳せるかどうかが変わる
    function queueListRow({ target, addedNodes, removedNodes }) {
      if (!target.isConnected || !target.parentElement) return;
      const changed = [...addedNodes, ...removedNodes].filter((node) => node instanceof Element);
      if (changed.length === 0) return;
      const affected = new Set();
      if (DISCUSSION_LIST_PATH.test(currentPath()) && changed.some((node) => node.localName === 'relative-time')) affected.add(target);
      if (ISSUE_LIST_PATH.test(currentPath())) {
        const isAuthorChanged = changed.some((node) => node.matches('[data-testid="author-filter-link"]'));
        if (isAuthorChanged) affected.add(target);
        // クローズの理由は作成者の段の外にあるので、段ごと変わったときも引き直す。消えた段は、処理する時点で作成者を
        // 失っていることもあるため、段の中身では判定せず、並びが変わったら残っている理由を引き直す。
        // 行が1つずつ追加されると、変更の数だけ同じ親が来るので、親ごとに一度だけ探す
        const parent = isAuthorChanged ? target.parentElement : target;
        if (!translationPass.checkedParents.has(parent)) {
          translationPass.checkedParents.add(parent);
          for (const el of parent.children) {
            if (el.matches('[data-testid="state-reason"]')) affected.add(el);
          }
        }
      }
      // 作成者は、行の直下か、行の直下の<strong>の中にある
      if (PULL_REQUEST_PATH.test(currentPath()) && target.closest('.TimelineItem-body, .timeline-comment-header h3') &&
          changed.some((node) => node.matches('.author, strong:has(> .author)'))) {
        affected.add(target.localName === 'strong' ? target.parentElement : target);
      }
      for (const el of affected) {
        queueRestore(el);
        addPendingRoot(el);
      }
    }

    function handleMutations(mutations) {
      // 一時停止中の変更は捨てる。権限を確かめ終えたら、ページ全体を翻訳し直す
      if (isPaused()) return;
      // 日付はミューテーションの処理中にも書き換えるため、再走査を待たずに除外を確認する
      checkNavigation();
      if (isPaused() || reloadPendingPath !== null) return;
      // 日付はユーザー作成コンテンツではないため、除外領域（Issueへのリンク内等）で
      // 再走査の起点にならない場合も含め、追加された時点で必ず処理する。
      // 日付用の属性はこのobserverの監視対象外なのでミューテーションのループは起きない。
      // 属性の書き換えでGitHubの処理が動いても古い判定が残らないよう、除外を調べ始める前に済ませる
      for (const { addedNodes } of mutations) {
        for (const node of addedNodes) localizeRelativeTimes(node);
      }
      withTranslationPass(() => queueMutations(mutations));
      schedulePending();
    }

    // 変更された箇所から、訳し直す起点と、原文に戻すものを記録する。withTranslationPassの中で呼ぶ
    function queueMutations(mutations) {
      for (const mutation of mutations) {
        const element = mutation.type === 'characterData' ? mutation.target.parentElement : mutation.target;
        if (mutation.attributeName === 'data-content' || mutation.attributeName === 'data-text') {
          const label = element.firstChild;
          if (singleOriginals.has(label) && !isExcludedElement(element)) syncSizingLabel(label);
          continue;
        }
        // 同じボタンで確認文だけが差し替わる場合もある。ページ側の変更なので、前回の訳の記録を外す
        if (mutation.attributeName === 'data-confirm') {
          writtenAttributes.get(element)?.delete('data-confirm');
          if (element.hasAttribute('data-confirm') && element.matches(getAllowlistSelector())) {
            addPendingRoot(element);
          }
          continue;
        }
        // リンクの文字は、リンク先によって訳すかどうかが決まる（イシューのタイトルなど）。リンク先だけが変わったときも引き直す。
        // 文の中のリンクは文全体で訳しているので、queueRestoreでは戻らない
        if (mutation.attributeName === 'href') {
          if (element.localName === 'a') {
            queueRestore(element);
            addPendingRoot(element);
          }
          continue;
        }
        // イシューのフィールドの値は、欄に「hasValue」のクラスがあるかで訳すかどうかが決まる。文字のフィールドに、
        // 未入力のときの文言（「Enter text…」）と同じ文字を入力すると、文字は変わらずクラスだけが変わる
        if (mutation.attributeName === 'class' && element.matches(ISSUE_FIELD_VALUE_SELECTOR)) {
          queueRestore(element);
          addPendingRoot(element);
        }
        // 以前の形のPR画面の履歴の行は、作成者のクラスで見分ける。クラスだけが変わったときも、行全体を引き直す
        if (mutation.attributeName === 'class' && PULL_REQUEST_PATH.test(currentPath()) &&
            element.matches(':is(.TimelineItem-body, .timeline-comment-header h3) :is(a, strong, span)')) {
          const row = element.parentElement.localName === 'strong' ? element.parentElement.parentElement : element.parentElement;
          const isEvent = row.matches(PULL_EVENT_SELECTOR);
          const isStale = !isEvent && [...row.childNodes].some(isOwnText);
          if (isStale) queueRestore(row);
          if (isEvent || isStale) addPendingRoot(row);
        }
        // 候補の名前は、アバターが付いているかで訳すかどうかが決まる。アバターが後から付いたり消えたりしたら、候補ごと引き直す
        const option = element?.closest('[role="option"]');
        if (option && (mutation.type === 'attributes' ? element.localName === 'img' :
          [...mutation.addedNodes, ...mutation.removedNodes].some((node) => node instanceof Element && (node.matches('img') || node.querySelector('img'))))) {
          queueRestore(option);
          addPendingRoot(option);
        }
        // <a><span>…</span></a> の内側や除外対象のcodeだけが変わった場合も、
        // 最寄りの許可リスト要素からの走査では届かない外側の文を引き直す。
        for (let el = element; el; el = el.parentElement) {
          // クラス変更でもリンクの外側までたどる。除外時に全文訳が消えていても、
          // inlineSentencesに照合の記録があれば解除時に同じ文を引き直せる
          if (mutation.type === 'attributes' && el.tagName === 'SPAN' && el.parentElement) {
            if (isInlineElement(el)) responsiveSpans.add(el);
            if (responsiveSpans.has(el)) {
              pendingSpans.add(el);
              // 初めて表示切り替え用になったspanや個別訳には、まだ文の記録がない
              const parent = el.parentElement;
              if (!mixedWrites.has(parent) && !inlineSentences.has(parent)) {
                addPendingRoot(parent.closest(getAllowlistSelector()) ? parent : el);
              }
            }
          }
          const mixed = mixedWrites.get(el);
          if (!mixed && !inlineSentences.has(el)) continue;
          addPendingRoot(el);
          if (mixed && mutation.removedNodes.length) {
            for (const entry of mixed.entries) pendingMoves.add(entry);
          }
        }
        if (mutation.type === 'attributes') continue;
        // チェックの説明は「—」より後ろかどうかで訳すかどうかが決まる。「—」が後から追加されたり消えたりすると、
        // 変わっていない隣の文言も変わるので、説明の欄を原文に戻して引き直す
        // コミットの横の状態から開く一覧も、「-」の有無とチェック名の位置（先頭）で決まるので、行の文字全体を引き直す
        const description = element?.closest(CHECK_RUN_TEXT_SELECTOR) ??
          (PULL_REQUEST_PATH.test(currentPath()) && element?.closest(PULL_CHECK_DESCRIPTION_SELECTOR));
        if (description) {
          queueRestore(description);
          addPendingRoot(description);
        }
        // PRの説明欄の「Created」「by」と、PRとイシューの履歴の行の語は、隣の文字によって使う訳が決まる。一部だけが
        // 書き換わっても（「Created」→「Last edited」）、変わっていない隣の語を含めて全体を原文に戻し、引き直す
        const phrase = PULL_REQUEST_PATH.test(currentPath()) ? element?.closest(`${PULL_DESCRIPTION_AUTHOR_SELECTOR}, ${PULL_EVENT_SELECTOR}`) :
          ISSUE_PATH.test(currentPath()) ? element?.closest(ISSUE_TIMELINE_ROW_SELECTOR) : null;
        if (phrase) {
          queueRestore(phrase);
          addPendingRoot(phrase);
        }
        // プロフィールへのリンクは、全体の文字がユーザー名と一致するかで訳すかどうかが決まる。追加された要素自身が
        // 走査の起点になる場合（<strong>など）も、リンク全体を引き直す
        const link = element?.closest('a[href]');
        if (link && profileNameOf(link)) addPendingRoot(link);
        if (mutation.type === 'characterData') {
          // Reactが後半を空文字に変更すると、全文翻訳で空にした値と同じでも原文は変わる。
          // 自分の書き込みはtranslateAndFlushで除外済み。ページが更新したノードは戻さない。
          const entry = mixedOrigins.get(mutation.target);
          if (entry && mutation.target.nodeValue === '') entry.written = null;
          addPendingRoot(mutation.target);
          continue;
        }
        // 余分な文字や要素が消えて初めて全文が一致する場合もある。
        // 削除だけで許可リスト外の大きな部分木を走査し直さないようにする。
        if (mutation.removedNodes.length && mutation.target.hasChildNodes() &&
            mutation.target.closest(getAllowlistSelector())) {
          addPendingRoot(mutation.target);
        }
        queueListRow(mutation);
        mutation.addedNodes.forEach((node) => {
          // 別のフレームで要素に包まれて再挿入されることもある。翻訳対象外に
          // 移った場合も原文を戻すため、追加された部分木から移動したノードを拾う。
          if (node.isConnected) {
            // 文や要素ごと移動したときも、訳せる場所か、どの訳を使うかは移動先で変わる
            queueRestore(node);
            for (const text of mixedTextNodes(node)) {
              const origin = mixedOrigins.get(text);
              if (origin) pendingMoves.add(origin);
              // DOMから外れている間のクラス変更は監視できないので、再挿入時にも確認する
              if (origin || singleOriginals.has(text) || translatedSources.get(text.parentElement)?.has(text)) {
                const span = responsiveSpanOf(text.parentElement);
                if (span) pendingSpans.add(span);
              }
            }
          }
          watchPendingPartials(node);
          addPendingRoot(node);
        });
      }
    }

    // 記録した起点を、次のフレームでまとめて訳す
    function schedulePending() {
      const pendings = [pendingRoots, pendingMoves, pendingMovedSentences, pendingMovedTexts, pendingMovedAttributes, pendingSpans];
      if (scheduled || pendings.every(({ size }) => size === 0)) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        translateAndFlush(takePendingRoots());
      });
    }

    const observer = trackObserver(new MutationObserver(handleMutations));

    // 翻訳した直後、拡張自身の書き込みによるレコードだけを捨てる。翻訳処理は同期的で
    // その間にGitHub側のスクリプトは走らないが、属性の書き換えでカスタム要素の
    // コールバックが同期的にDOMを変えうるため、それ以外のレコードは通常どおり処理する
    function translateAndFlush(roots) {
      const moves = [...pendingMoves];
      const spans = [...pendingSpans];
      const movedSentences = [...pendingMovedSentences];
      const movedTexts = [...pendingMovedTexts];
      pendingMoves.clear();
      pendingMovedSentences.clear();
      pendingMovedTexts.clear();
      const movedAttributes = [...pendingMovedAttributes];
      pendingMovedAttributes.clear();
      pendingSpans.clear();
      if (isPaused()) return;
      // 除外したページへ移った直後なら、翻訳せずにリロードを待つ
      checkNavigation();
      if (isPaused() || reloadPendingPath !== null) {
        observer.takeRecords();
        selfWrittenNodes.clear();
        return;
      }
      // 走査順や移動先の翻訳可否によらず、拡張自身が書いたままの値だけを復元する。
      for (const entry of moves) {
        const { node, parent, owner } = entry;
        if (node.isConnected && mixedOrigins.get(node) === entry &&
            (node.parentElement !== parent || !owner.contains(node))) {
          restoreMixedNode(entry);
        }
      }
      for (const owner of movedSentences) {
        const mixed = mixedWrites.get(owner);
        if (mixed && owner.isConnected) restoreMixedContent(owner, mixed.entries, new Set());
      }
      for (const text of movedTexts) {
        if (text.isConnected) restoreSingleText(text);
      }
      for (const el of movedAttributes) {
        if (el.isConnected) restoreAttributes(el);
      }
      for (const span of spans) {
        // roleが消えると、span自身だけでなく内側のリンク等の除外も通常の走査では拾えない
        if (span.isConnected && (!span.closest(getAllowlistSelector()) || isExcludedElement(span))) {
          restoreExcludedTranslations(span);
        }
      }
      withTranslationPass(() => {
        for (const root of roots) {
          if (root.isConnected) translateAll(root, dict);
        }
      });
      const records = observer.takeRecords().filter((record) => {
        if (record.type === 'characterData') return !selfWrittenNodes.has(record.target);
        if (record.attributeName === 'data-confirm') {
          return !isOwnAttribute(record.target, 'data-confirm', record.target.getAttribute('data-confirm'));
        }
        return true;
      });
      selfWrittenNodes.clear();
      if (records.length > 0) handleMutations(records);
    }

    // 初回翻訳より先に監視を開始し、その間のDOM変更を取りこぼさないようにする
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ['class', 'data-confirm', 'data-content', 'data-text', 'href']
    });

    // 初回やリロードの取り消し後に、監視を始めていないhydration待ちパーシャルも拾う
    retranslatePage = () => {
      watchPendingPartials(document.body);
      translateAndFlush([document.body]);
    };
    // 前のパスで訳した文字が、移動先では訳さない名前のこともあるので、原文に戻してから訳す
    retranslateAfterMove = () => {
      queueRestore(document.body);
      addPendingRoot(document.body);
      schedulePending();
    };
    retranslatePage();
  }

  let initialized = false;

  // 古い問い合わせが復帰後に届いても、新しい権限確認の結果だけを使う
  async function checkGheAccess() {
    const seq = ++accessCheckSeq;
    const path = location.pathname;
    accessCheckPending = true;
    let allowed = false;
    try {
      const response = await chrome.runtime.sendMessage({ type: 'getGheAccess' });
      allowed = response?.allowed === true;
    } catch (e) {
      console.error('[GitHub UI Translator] Enterpriseの権限を確認できませんでした', e);
    }
    if (seq !== accessCheckSeq || stopped) return;
    if (!allowed) {
      stopContentScript();
      return;
    }
    // 問い合わせ中にさらに移動していたら、移動先での確認が終わるまで保留する
    if (path !== location.pathname) return checkGheAccess();
    lastCheckedPath = path;
    accessCheckPending = false;
    editorSave?.resume?.();
    if (reloadIfReady()) return;
    if (pendingPopupChange) decideReloadAfterPopupChange(pendingPopupChange, 0);
    if (!initialized) {
      initialized = true;
      await initialize();
      return;
    }
    // 確認中に除外が解除されることもある。同じパスでも判定し直し、
    // 追加されたhydration待ちのパーシャルも含めて監視を再開する
    const moved = lastPath !== location.pathname;
    lastPath = location.pathname;
    applyExclusions({ reloadIfExcluded: moved });
    retranslatePage?.();
    if (moved) retranslateAfterMove?.();
  }

  // BFCacheにある間は権限の取り消し通知を受け取れない。退避時点から処理を保留する
  if (isEnterprise) {
    // 開いたままのタブが取り消し通知を受け取れなかった場合にも、再表示時に確認する。
    // BFCacheからの復帰時はpageshowで確認する
    document.addEventListener('visibilitychange', () => {
      if (!inBFCache && document.visibilityState === 'visible') checkGheAccess();
    }, { signal: stopSignal });
    window.addEventListener('pagehide', (event) => {
      if (!event.persisted) return;
      inBFCache = true;
      accessCheckSeq++;
      accessCheckPending = true;
    }, { signal: stopSignal });
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted) return;
      inBFCache = false;
      checkGheAccess();
    }, { signal: stopSignal });
  } else {
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) retranslatePage?.();
    }, { signal: stopSignal });
  }

  // ポップアップで設定（ON/OFF・言語）を変更したら、このタブ自身をリロードして
  // 反映する。ポップアップ側からはリロードしない（GitHubのタブを探すには"tabs"権限か
  // ホスト権限が必要なため）。拡張機能の更新直後など、古いcontent.jsが残ったタブは
  // この通知を受け取れないので、ユーザーが手動で再読み込みするまで反映されない
  // ユーザー辞書（userDict:<code>）の変更ではリロードしない。オプションページでは1行
  // 編集するたびに保存するため、開いているGitHubのタブがすべて何度もリロードされ、
  // 書きかけのコメントなどが失われるおそれがある。Alt+クリックで保存したタブだけは
  // 保存後に自分でリロードし、ほかのタブには次に読み込んだときに反映する
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || stopped) return;
    // タブへの直接通知が失敗した場合の合図。合図の削除時には再確認しない
    if (isEnterprise && !inBFCache && changes[GHE_RECHECK_KEY]?.newValue !== undefined) checkGheAccess();
    if (Object.keys(changes).some(globalThis.GitHubUITranslator.isUserDictKey)) userDictionaryChanged = true;
    const reloadKeys = ['enabled', 'language', 'translateGlobalHeader', 'editOnAltClick'];
    if (reloadKeys.some((key) => key in changes)) {
      reloadRequested = true;
      reloadIfReady();
      return;
    }
    // 除外の設定はほかのタブ（ポップアップ・オプションページ）での変更。除外を解除したページは
    // その場で翻訳を始め、除外したページはリロードせず、次にページを移ったときに反映する
    const { applyExclusionChanges, isExclusionKey } = globalThis.GitHubUITranslator;
    if (Object.keys(changes).some(isExclusionKey)) {
      exclusionLoader.recordChanges(changes);
      exclusions = applyExclusionChanges(exclusions, changes, exclusionHost);
      applyExclusions({ reloadIfExcluded: false });
    }
  });
  if (isEnterprise) checkGheAccess();
  else initialize();
})();
