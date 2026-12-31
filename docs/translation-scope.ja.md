[English](translation-scope.md) | [日本語](translation-scope.ja.md)

# 翻訳対象の範囲

このドキュメントは、GitHub UI Translatorが「何を翻訳し、何を意図的に翻訳しないか」を整理したものです。
実装の詳細は `content.js` と `dictionaries/ja.json`（他言語の辞書も同様の形式）を参照してください。

GitHubの固定UIのみを辞書で翻訳し、ユーザーが作成したコンテンツや動的な文字列は原則として原文のまま表示します。

## 対応の重要度

GitHubのすべての文言を訳すことは目指していません。1件増やすごとに、対応しているすべての言語の訳と、GitHub側の文言が変わったときの修正が必要になります。よく使う画面で、操作に必要な文言を優先します。

| 区分 | 例 |
|---|---|
| 訳す | GitHubの固定UI（ボタン、メニュー、見出し、説明文、入力欄のヒント） |
| 今は訳さない | 言語によって語順が変わる断片（ファイル名とブランチ名の間の `in`）、`1-25 of 41` のような一部の件数表示 |
| 訳さない | ユーザーが書いたもの（README、イシュー、コメント、コード、リポジトリ名、イシューテンプレートの名前と説明）、製品名 |

報告には、次の重要度を目安に対応します。

| 重要度 | 内容 | 対応 |
|---|---|---|
| 高 | ユーザーが書いたものまで訳される、表示や操作が壊れる、誤訳のせいで操作を間違える | 優先して直します |
| 中 | よく使う画面（リポジトリ、イシュー、プルリクエスト、通知）の文言が英語のまま | 次以降のリリースでまとめて対応します |
| 低 | 設定の奥や管理者向けの画面の文言、ProTipなどのヒントが英語のまま。意味は通じる訳の言い回し | 余裕があるときに対応します。プルリクエストを歓迎します |
| 対応しない | 上の表の「訳さない」に当たるもの、初回だけの案内、期間限定のお知らせや宣伝、理由の説明がない訳語の好み | 理由を伝えてクローズします |

- 空のリポジトリの案内のように、条件がそろえば何度でも表示されるものは「初回だけの案内」に含めません。画面に応じて「中」か「低」にします。
- 「低」や「対応しない」に当たる文言でも、すでに辞書にある訳は残します。
- 訳語の好みは、[ユーザー辞書](../README.ja.md#自分の訳ユーザー辞書)で自分の環境だけ変えられます。
- [変数入りのキー](#変数入りのキー)は、完全一致しない文字列が出るたびに順に照合するため、必要なものだけを登録します。

## 基本方針

- **許可リスト方式**: `nav` / `header` / `button` / `role="tab"` などの意味を持つHTMLタグ・ARIA属性だけを走査対象にする。CSSクラス名や`data-testid`には基本的に依存しない。
- **固定のキーを優先する**。表示テキストと翻訳対象の属性値（`aria-label`、`placeholder`、ボタンの `value`、`data-disable-with`、確認ダイアログの `data-confirm`、ディスカッションの立場のラベルの `title`）は、前後の空白を除き、改行を含む連続した空白を半角スペース1つにまとめて、辞書と完全一致するか調べる。一致しなければ、空白をまとめる前の原文全体を[変数入りのキー](#変数入りのキー)と照合する。リリース作成画面の `Target: main` のように、固定の接頭辞だけを訳して選択値を残す例外もある。
- **ユーザー作成コンテンツは対象外**: README・Issue本文・コメント・コードブロック・ファイル名・リポジトリ名・ユーザー名・Wikiページ名などは、辞書に完全一致しても書き換えないよう積極的に除外する。
- **送信値は原文のまま**: `<input type="submit">` は `value` が表示と送信値を兼ねる。`name` を持つ送信ボタンは押すと `value` が送られ、送信データはどの経路（`submit` イベントの外のクリック処理など）でも作られうるため、`value` と `data-disable-with` を訳さない。`name` のない送信ボタンと `type="button"` / `"reset"` は送信されないので訳す。

## 翻訳される範囲

GitHubの固定UI文言（ナビゲーション、ボタン、見出し、ラベル、フォームの説明文など）を、確認済みの画面ごとに辞書へ登録している。各言語の最新の登録件数は、`node scripts/validate.mjs`の実行結果で確認できる。同梱するすべての言語辞書は、同じキー数で完全に一致するよう検証される。

対応済みの主な画面（`dictionaries/ja.json` 内のセクション見出しに対応）:

- **リポジトリ**: ナビゲーション（Code/Issues/Pull requests/Discussions/Actions/Projects/Wiki等のタブ）、Issue/PRの一覧・詳細・作成画面、Markdownエディタツールバー、差分表示、Discussions、Wiki編集画面・トップページの空状態、Milestones、Labels
- **リポジトリ管理**: Settings全般（General、Access、Danger Zone、Rules、Actions、Pages、シークレットと変数、デプロイキー、Webhook、Copilot、高度なセキュリティ、Collaborators and teams、モデレーションオプション）、Insights（Pulse、Community、Graphs、Network）、Security画面
- **個人・Organization**: ユーザー設定全般（Public profile、Account、Appearance、Accessibility、Notifications、Billing、Emails、Password and authentication、SSH/GPGキー、Credentials、Repositories、Organization、Code security、Applications、Codespaces、Packages）、Organizationのトップページ・Settings・People・Repositories・Sponsoring・Packages・Actions Insights
- **その他**: Models画面、検索、フィードバック、Cookie同意、フッター、汎用UI文言

### 日付と相対時刻

GitHub が `<relative-time>` で表示する日付や相対時刻は、選択した言語の書式になる。たとえば日本語では `yesterday` が「昨日」、`2 days ago` が「一昨日」になる。要素の外にある語は別に処理されるため、`opened 4 hours ago` のような表示では `opened` が英語のまま残り、時刻だけが「4 時間前」になることがある。

`content.js` の `localizeRelativeTimes` は、要素の `lang` 属性に翻訳先の言語コードを設定する。GitHub の要素が `Intl` を使って表示を更新するため、拡張機能が Shadow DOM 内の文字列を書き換える必要はない。`prefix` が未指定なら空文字を設定して既定の英語の `on` を省き、GitHub が明示した値はそのまま残す。通常のテキストとして書かれた日付にはこの処理は適用されない。

### 翻訳前の表示

ページを開いた直後に英語が一瞬見えるのを防ぐため、最初の翻訳が終わるまでページ全体を見えなくする（`cloak.js`・`cloak.css`）。翻訳が終わらなくても、0.8秒たてばCSSアニメーションの終了によって必ず表示に戻る。隠している間は、見えないリンクやボタンを押してしまわないようにクリックを無効にする。隠している間に押し始めて、表示後に離したときも同じ（入力欄への自動フォーカスと文字の入力は有効）。

次の場合は隠さない。

- ポップアップの「英語のちらつきを軽減」をオフにしたとき（既定はオン。次にページを開いたときから反映する）
- 翻訳がオフのとき、翻訳から除外したページ・リポジトリ、対応する辞書がない言語
- 設定を読み終える前に、すでに画面が描画されていたとき（いったん見えたものが消えるほうが目立つため）
- GitHub内のリンクで、ページ全体を読み込み直さずに画面が切り替わったとき

グローバルヘッダーなど、GitHubがあとから組み立てる部分は、表示されたあとに翻訳されるため、英語が一瞬見えることがある。

## 翻訳されない範囲と理由

### 1. 件数などを含む動的な文字列

`3 commits` のように数値と単語が1つの文字列になっている場合、文字列全体が辞書に一致しなければ原文のままになる。確認済みの文言は、`{count}` を使った[変数入りのキー](#変数入りのキー)で登録して翻訳する。数値に合わせて語形を変える処理は行わない。数値とラベルが別々の要素なら、辞書に一致するラベルだけが翻訳されることがある。

以前、`"3 commits"` のような数値混じりの文言を正規表現で翻訳する専用の `patterns` 機構を実装したが、以下の理由から撤回した。

1. 安全に翻訳できる対象が実質的に「commits」「1 participant」程度しかなく、実装・保守コストに見合わなかった。
2. スター・フォーク・ウォッチ数、PRタブの件数バッジなどは軒並みテキストノードが分割されており対応不可だった。
3. 数値は元々英語のままでも意味が通じるため、翻訳できないことによるユーザー体験への影響は小さいと判断した。

ユーザー名やリポジトリ名を含む文は、名前を訳さないと決めておけば語形の問題がなく、訳さないと説明文が丸ごと英語で残るため、[変数入りのキー](#変数入りのキー)で翻訳する。その仕組みに `{count}` を足すだけで件数も扱えるため、専用の機構は設けずに件数にも対応した。テキストノードが分割されていて、つなげて照合できない件数は、今も英語のままになる。

### 2. ユーザー作成コンテンツ

以下は、たとえ辞書のキーと文字列として完全一致しても、意図的に翻訳対象から除外している。

| 対象 | 除外の仕組み |
|---|---|
| README・Issue・コメント・コードブロック等の本文 | `.markdown-body` を除外セレクタに指定。GitHub自身の固定の説明文を `.markdown-body` で表示する画面に限り、許可リスト側で `.markdown-body` を明示したセレクターに一致する要素だけを例外にする（アドバイザリーの作成フォームの各入力欄の説明文） |
| リポジトリ名リンク | `[data-hovercard-type="repository"]` を除外 |
| グローバルなリポジトリ一覧（`/repos`）の各行（オーナー名／リポジトリ名・説明文） | `ReposListItem-module` の `NwoTitle`・`FormattedDescription` と、`[class*="NwoTitle__"]`・`[class*="FormattedDescription__"]` を除外（CSS Modulesのクラス名の新旧どちらの形式にも一致）。Organizationのリポジトリ一覧（`/orgs/<org>/repositories`）は `[class*="ReposListContainer"] li h4`、`[class*="ReposListContainer"] [class*="FormattedDescription"]` で除外 |
| ユーザー名リンク | `[data-hovercard-type="user"]` を除外。イシュー・PRの一覧の担当者のアイコン（`[class*="assigneeFilterButton"]`）は、ボタンの説明（「Filter by assignee octocat」）を訳すため、中身だけを除外する |
| 右上のユーザーメニューのアカウント名・表示名 | 見出しの中の `[aria-labelledby="global-nav-user-menu-header"] [role="heading"] [title]` と、アカウント切り替えメニューの候補（`[data-telemetry-action="global.user_menu.switch_account"]`）を除外。見出しの `aria-label` もアカウント名なので訳さない。見出しの中のボタンのツールチップは翻訳の対象に残す |
| 依存関係グラフのパッケージ名と、依存関係を検出したツールの名前 | `[data-hovercard-type$="_graph_package"]`、`#dependencies .Box-row .text-small strong` と、依存元の画面でパッケージを選ぶメニューの候補（`[role="menuitemradio"][href*="/network/dependents?package_id="]`）・選択中の表示（`#dependents details.select-menu > summary`）を除外 |
| 「オーナー名/リポジトリ名」のように、`/` をはさんで別々のテキストになっている名前 | 同じ要素の中で「/」だけのテキストと隣り合うテキストは、個別に翻訳しない（content.jsの `isSlashSeparatedName`）。`Import/Export` のように固定の文言と一致しても翻訳しない。文全体が変数入りのキーに一致したときは、名前を残して文を翻訳する |
| コードスキャンの一覧・詳細のルール名、ツール名、ファイルのパス、ブランチ名、ワークフロー名、担当者 | `/security/code-scanning` で、名前のリンクと選択候補を除外する。「in」「fixed」「Test」「default」などの短い単語は、一覧の行とラベルの中だけで翻訳する |
| Actionsのメトリクスの表のワークフロー名・ジョブ名・ランナー名 | `/actions/metrics/` で `td [class*="Truncate-Truncate"]` を除外する |
| IssueとPRの一覧の作成者名・担当者名と、表示とリンク先が同じプロフィールへのリンク（`<a href="/octocat">octocat</a>`） | リンクやボタンの説明（「Filter by author octocat」）は翻訳し、名前のテキストだけを対象から外す（content.jsの `isUserNameText`）。受信トレイでは `[data-testid="timestamp-container"] button[class*="filterLink__"]` を除外する。同じ行の「opened」は翻訳する |
| イシュー・PRの一覧の各行の `aria-label` | タイトルで始まる（「`<タイトル>`. More information available below.」）ため、`li[id*="-list-view-node-"]` の `aria-label` だけを対象から外す。行の中の語は翻訳する |
| 公開範囲の変更と削除の確認ダイアログに出る、対象のリポジトリ名 | リポジトリSettings > Generalで `:is([id^="visibility-menu-dialog"], #repo-delete-menu-dialog) .text-center > p` を除外する |
| コミットの横の状態（○・✓・×）を押すと開く一覧の、チェック名とアプリが書いた説明 | チェック名は `[data-testid="check-run-item"] > span > span:first-child` を除外する。説明（「-」の後ろ）は、GitHubが出す固定の文（`CHECK_RUN_DESCRIPTIONS`）だけを訳す。「Details」のリンク先はActionsの実行だが、固定の文言なので訳す |
| プルリクエストの受信トレイの各行のリポジトリ名・ユーザー名 | `/pulls` で `[class*="description__"] > [class*="default__"]` のテキストのうち、「•」で始まる固定の文言（「• Updated」）だけを翻訳する |
| コード頻度のグラフの凡例 | `/<owner>/<repo>/graphs/code-frequency` で `.highcharts-legend-item` を除外する。英語の長さで配置されるため、長い訳は右端で切れる |
| 依存元の一覧のオーナー名・リポジトリ名 | `[data-test-id="dg-repo-pkg-dependent"] a` を除外 |
| ユーザーのステータス | プロフィール等の表示（`.user-status-message-wrapper`）と、ステータス設定ダイアログの公開範囲に並ぶOrganization名を除外 |
| Issue/PR/Discussionのタイトル | `<bdi>` タグ（GitHubが双方向テキスト対応のため使用）と `.markdown-title` クラス（詳細画面の見出し・追従ヘッダー、PRの「開発」でイシューをリンクする選択メニュー等、タイトルが再利用される箇所）を除外。新しいPR画面の見出しはCSS Modulesのクラス名 `markdownTitle__<hash>` で描画されるため `[class*="markdownTitle__"]` も除外 |
| イシューテンプレートの名前・説明（`name:` / `description:`） | `/issues/new/choose` ページはテンプレートリンクのURLパターン、一覧等から開く選択ダイアログは `[data-testid="template-list"]` 配下の項目タイトル・説明を除外。`/issues/new/choose` に並ぶ外部リンク（`contact_links`）の名前・説明も同じ部品（`IssueTemplateItem-module`）なので除外する。GitHubが出す固定の行（盾のアイコンが付く「Report a security vulnerability」、「Maintainers only」のラベルか `/issues/new?template=BLANK_ISSUE` への相対リンクが付く空のイシュー）は翻訳する |
| イシューフォーム（YAMLで定義したラベル・説明・Markdown） | `[class*="formElementsContainer__"]` を除外（`/issues/new` ページ・作成ダイアログ共通） |
| ブランチ／タグ選択ポップアップの候補行 | `[data-testid="overlay-content"][aria-labelledby^="ref-picker-"] [role="menuitemradio"]` を除外（ダイアログの `aria-label` は拡張自身が翻訳するため使わない） |
| 旧来のブランチ選択メニュー（`<ref-selector>`。リポジトリSettingsでデフォルトブランチを切り替えるメニュー等）の候補行と選択中のブランチ名 | `ref-selector [role="menuitemradio"]` と `details:has(> details-menu > ref-selector) > summary [data-menu-button]` を除外 |
| Pull requestのベース／ヘッドブランチ名（PR詳細ヘッダー、PRホバーカード等） | `.commit-ref` と、同じブランチ名を複製する `tool-tip[for^="base-ref-"]` / `tool-tip[for^="head-ref-"]` を除外 |
| リポジトリSettings > Pagesの公開元ブランチ選択（候補行・選択中のブランチ名） | `#pages_select_branch-list [role="option"]` と `#pages_select_branch-button` を除外 |
| Actions一覧（`/actions`、`/actions/workflows/<ファイル>`）の絞り込みパネルの候補行（ワークフロー名・ブランチ名・実行者名） | `[data-testid="filtered-action-list"] [role="option"]` をこのパスに限って除外（Status・Eventの固定値も英語のまま） |
| Discussionのカスタムカテゴリ名（一覧・カテゴリ別ページの見出し・詳細画面の「カテゴリ」変更メニュー等） | GitHub標準の6カテゴリ（Announcements / General / Ideas / Polls / Q&A / Show and tell）以外を `isCustomDiscussionCategory` で除外。リンクはURLのスラッグ、変更メニューはボタン内のカテゴリ名で判定する |
| PRのサイドバーのレビュアー／担当者／マイルストーン／プロジェクト選択メニューの候補行 | `#reviewers-select-menu .select-menu-item`、`#assignees-select-menu label.select-menu-item`、`#milestone-select-menu .select-menu-item:not(.select-menu-new-item-form)`、`#projects-select-menu [role="menuitemcheckbox"]` を除外（フォームの `aria-label` は拡張自身が翻訳し、PR作成画面には付いていないため使わない）。新しいPR画面のレビュアーの候補は `reviewerOptionLogin`・`reviewerOptionName` のクラスを除外 |
| リポジトリの設定のアクセス権の一覧（`/settings/access`）に並ぶユーザー・チームの表示名と、削除の確認文の中の名前 | `#repository-access-table .col-6 a:not([id^="mixed-role"])` を除外。確認文の中の名前（`.remove-button-container details-dialog p > span.text-bold`）は、文全体を訳すときも原文のまま残し、単独では訳さない |
| アバターの付いた候補の名前（リポジトリの設定の「Add teams」のチーム名、「Add people」のユーザー名など） | `[role="option"]:has(img.avatar) .ActionListItem-label` を除外。アバターが後から付いたときも、原文に戻す |
| Organizationのチーム作成・編集画面の親チーム選択メニュー（候補のチーム名、選択後のボタン表示） | `#team-search-results [role="menuitemradio"]` と、候補が選択済み（`aria-checked="true"`）のときの `#team-search-button-text` を除外 |
| Organizationのチーム名（チーム一覧の各行、チーム画面のパンくず等） | `/orgs/<org>/teams/<slug>` へのリンク（クエリなし）をURLパターンで除外。チームのタブ（`/teams/<slug>/members` 等）とロール絞り込み（`?query=role:…`）は翻訳する |
| 比較画面（`/compare`）の「Example comparisons」等に並ぶ比較範囲（ブランチ名・タグ名） | `/<owner>/<repo>/compare/<範囲>` へのリンクをURLパターンで除外。`?expand=1` 付きのリンク（「Compare & pull request」等）は翻訳する |
| Actionsの実行一覧のワークフロー名（全ワークフロー・ワークフロー別） | `/actions` と `/actions/workflows/<file>` に限り各行の `li strong` を、ワークフロー別の画面では見出し（`h1[data-component="PH_Title"]`）も除外 |
| Organizationのチーム画面のサイドバーのチーム名・説明 | チーム画面（`/orgs/<org>/teams/<slug>` 以下）に限り `.Layout-sidebar .border-bottom > h2`、`.Layout-sidebar p.description` を除外 |
| Organizationのチームのメンバー画面のダイアログに並ぶユーザー名（追加の候補、削除の一覧） | `/orgs/<org>/teams/<slug>` と `/members` に限り、`#team-invite-complete-results`・`.confirm-removal-list-item` を除外 |
| Organizationのチームのほかのタブ（子チーム・リポジトリ・プロジェクト）のダイアログの、チーム名と追加の候補。一覧のリポジトリ名 | `/orgs/<org>/teams/<slug>/` の `teams`・`repositories`・`projects`・`copilot` に限り、`details-dialog strong`・`#child-team-results`・`#repo-popup`・`#projects-select-menu li`・`#org-team-repositories li a:not(.btn, [role])` を除外。「Add a team to <チーム名>」は `{team}` を含むキーで訳し、名前は残す |
| Organizationの個人アクセストークンの画面のトークン名・ユーザー名と、絞り込みの候補のユーザー名・リポジトリ名 | `li.js-bulk-actions-item a`・`.confirm-removal-list-item`・`.Subhead-heading .css-truncate`・`.tmp-mb-4 a.text-bold` と、`name` が `owner`・`repository` の候補（先頭の「Clear」を除く）を除外 |
| インストール済みのGitHub Appの設定画面のアプリ名・開発者名 | `/settings/installations/<id>`（個人・Organization）に限り、`h2.f2` と `.text-small > span.tmp-mr-3 > a` を除外 |
| リポジトリのGitHub Appの一覧のアプリ名・開発者名 | `/<owner>/<repo>/settings/installations` に限り、`.Box-row > .flex-auto > strong` と `.Box-row > .flex-auto > .text-small.color-fg-subtle > a` を除外 |
| 絞り込みの入力欄に色分けして表示される条件（`evaluate-status:active` など） | `.styled-input-container :not(input, :has(input))` を除外（入力欄に重ねて表示しているため、訳すと下の文字とずれる。入力欄の `placeholder` は訳す） |
| Organization Settings > カスタムプロパティの「Set values」タブのリポジトリの行（名前・説明文・プロパティ値） | `[data-testid="targets-properties-list"] li` を除外（「No properties」等の固定文言も訳されない） |
| Organization Settings > カスタムプロパティのプロパティ名・説明・選択肢（「Properties」タブの一覧、値を設定するフォーム、プロパティ詳細画面） | `[data-testid="repos-definitions-list"] li`、`[data-testid="property-row"]` を除外。詳細画面へのリンク（`/settings/custom-property/<名前>`）はURLパターンで、詳細画面の見出し（`h1[data-component="PH_Title"]`）とパンくず末尾はこの画面に限って除外 |
| Organization Settings > カスタムプロパティの作成・編集フォームの選択肢と既定値 | 作成・編集画面に限り `[data-testid="property-definition-form"] li`（選択肢一覧）、`button[aria-labelledby="property-default-value-label"]`（既定値の選択ボタン）、`[data-testid="filtered-action-list"] [role="option"]`（既定値の候補）を除外。値設定画面（`/settings/custom-properties`。リポジトリ・Organization）でもPortalに描画される選択肢の候補（`[data-testid="filtered-action-list"] [role="option"]`）を除外 |
| Organizationのチーム設定（コードレビュー）で割り当てから外すメンバーの候補（ユーザー名） | この画面に限り `[role="menuitemcheckbox"] .select-menu-item-text` を除外 |
| Issueサイドバーのタイプ・フィールド・フィールド値の選択肢 | `[data-testid="item-picker-root"] [role="option"]` を除外 |
| Issueサイドバーの「Fields」のフィールド名と設定値 | フィールド名（`issueFieldLabel`）を除外。設定値（`issueFieldValueText`、プロジェクトのフィールドは `fieldValueText`）は、値がないときの文言（「Choose an option」「Choose a date」「Enter text…」など）だけを訳す（欄の直下にあり、`hasValue` のクラスがないとき）。クラス名は「部品名-module_…_名前」と「名前__…」の両方の形に対応 |
| Issueに設定したタイプ名（詳細画面のタイトル下・サイドバー、Issue一覧） | `issueTypeTokenContainer`（上と同じく、クラス名の両方の形）を除外 |
| レビュー送信ポップアップの保留中コメント見出しのファイル名（ツールチップ） | `h3 > a[href*="/changes#r"] + [data-component="Tooltip"]` を除外（リンク自体はPRへのリンクとして除外） |
| Issue types / Issue fields の設定画面（個人・Organization）のタイプ名・フィールド名・説明・選択肢 | 名前のリンク（`/settings/issue-types/<id>`、`/settings/issue-fields/<id>`）をURLパターンで、一覧の説明文（`li[data-testid] > span`）・選択肢（`[class*="prc-Token-"]`）・固定表示するフィールド名（`[class*="PinnedIssueFieldItemContent"]`）をこの画面に限って除外 |
| 保存済みIssueビュー一覧（`/issues/views`）のビュー名 | `/issues/views/<id>`（数値・base64いずれも、`new` を除く）へのリンクをURLパターンで除外 |
| ルールセット編集画面（`/settings/rules/…`）の「対象を追加」「Add environments」等のSelectPanel候補行 | `[data-testid="filtered-action-list"] [role="option"]` を除外（Environment名・チーム名・ユーザー名等） |
| Issue/PR/Discussion/commitへの個別ページリンク | URLパターン（`/issues/N` 等）で除外 |
| Wikiページ名（見出し・サイドバーのページ一覧・目次） | `.gh-header-title`、`.js-wiki-sidebar-toc-container`、Wikiページ内部リンクのURLパターンで除外 |
| 文書の見出し（README欄のメニューと、ファイル表示の横に出るアウトライン） | `[class*="TableOfContentsPanel"] nav`、`[class*="TocLevel"]` を除外。題名・絞り込みの欄・ツールチップは訳す |
| セキュリティアドバイザリーのタイトル（アドバイザリー一覧・Securityの概要） | `/<owner>/<repo>/security/advisories/GHSA-…` へのリンクをURLパターンで除外 |
| ルールセット・Actionsポリシーで対象リポジトリを選ぶダイアログの候補行（リポジトリ名） | `[data-testid="repos-picker-dialog-body"] [role="option"]` を除外 |
| ルールセット名・Actionsポリシー名（一覧の各行のリンク） | `/settings/rules/<id>` と `/settings/actions/rules/<id>`（リポジトリ・Organization）へのリンクをURLパターンで除外 |
| Organizationのリポジトリポリシー名・ランナーグループ名（一覧の各行のリンク） | `/organizations/<org>/settings/policies/repositories/<id>` と `/organizations/<org>/settings/actions/runner-groups/<id>` へのリンクをURLパターンで除外 |
| セルフホストランナー名（一覧の各行のリンク） | `/settings/actions/runners/<id>`（リポジトリ・Organization）へのリンクをURLパターンで除外 |
| ランナーグループの詳細の見出しのグループ名 | `/organizations/<org>/settings/actions/runner-groups/<id>` に限り、`h2.Subhead-heading > .css-truncate-target` を除外（作成画面の同じ場所は見出しなので訳す） |
| OIDCに含めるカスタムプロパティを選ぶダイアログのプロパティ名 | `/organizations/<org>/settings/actions/oidc-configuration` に限り、`[role="dialog"] li[class*="item__"]` を除外 |
| 保存済みIssueビューの一覧の各ビューの説明 | `/issues/views` で `viewDescription`（クラス名の両方の形）を除外 |
| 登録済みの返信テンプレートのタイトルと本文 | `/settings/replies` で `.js-saved-reply-list` 内の `strong`・`p`・リンク・`span` を除外（操作ボタンは翻訳する） |
| ユーザー設定のOrganization一覧の名前 | `/settings/organizations` で `.Box-row .py-1 > strong` を除外 |
| ユーザー設定のCopilotの画面に出るアカウント・Organizationの名前 | `/settings/copilot/features` で `span.f5.text-bold`、`/settings/copilot/agent-secrets` で `[class*="PersonalMcpCaption"]`・`[class*="PersonalMcpAccount"]` を除外 |
| Sessionsの一覧のログイン場所（都市名） | `/settings/sessions` で `.Box-row .flex-auto > strong.d-block` を除外 |
| SSH・GPGキーの一覧のキー名（GPGはメールアドレス等） | `/settings/keys` で `li[id^="ssh-key-"] strong.d-block` と `li[id^="gpg-key-"] strong.d-block` を除外 |
| リリース名（リリース一覧のタイトルリンク・左側の目次・リリース詳細の見出し） | `/releases/tag/<タグ>` へのリンクをURLパターンで除外し、リリース一覧（`/releases`）では各sectionの非表示見出し（`section[id^="release-"] > h2.sr-only`）と、目次の各sectionへのリンク（`a[href^="#release-"]`）を除外し、詳細画面（`/releases/tag/<タグ>`）では `main .border-top > h1.sr-only` と `main .Box-body h1` を除外。タグ名は `storage/v1.2.3` のようにスラッシュを含むことがあるため、タグ部分は1区間に限らない |
| ファイル・ディレクトリ一覧の各行（ファイル名・フォルダ名） | `/tree/`・`/blob/` へのリンクをURLパターンで除外 |
| 自動化名（自動化の一覧などのリンク） | `/agents/automations/<ID>` へのリンクをURLパターンで除外（`/new`、詳細画面の「編集」・バージョンへのリンクは対象外） |
| hydration中のReactパーシャル | `react-partial:not(.loaded)` を除外。React hydration完了前にサーバーレンダリング済みHTMLを書き換えるとhydration不一致でパーシャルが壊れる（ブラウザ冷間起動時に検索ボタンが消える等）。GitHubが `loaded` クラスを付与した時点で翻訳する |
| グローバルナビゲーションヘッダー | 既定で翻訳対象だが、`react-partial` のhydration完了後にのみ翻訳する（上記参照）。ポップアップでOFFにすると `header[role="banner"]` を丸ごと除外する |
| グローバル検索UI | 検索起動ボタン、`qbsearch-input`、`modal-dialog#search-suggestions-dialog` を除外（初期化処理との競合防止、およびユーザー名・Organization名・リポジトリ名の保護） |
| インラインコード・コードブロック | `pre`、`code` タグを除外 |
| コミットメッセージ（コミットの詳細） | `/commit/<sha>` で `[class*="commitMessageContainer"]` を除外。全画面で翻訳対象になる `<header>` の中にあるため |
| タグ・リリースの削除の確認に出るタグ名・リリース名 | `/tags` と `/releases` で `:is([id^="delete_release"], [id^="delete-release"]) .flash strong` を除外 |
| 編集中の入力欄（bio、コメント本文等） | `[contenteditable="true"]` を除外。`<textarea>` の子テキスト（初期値）は、textarea自身を起点にした場合も親要素から走査した場合も書き換えない |
| `value` 属性のない `<option>`（表示テキストがそのまま選択値・フォームの送信値になる） | `option:not([value])` を全画面で除外 |
| セキュリティアドバイザリーのCVSS計算機にある指標の説明ダイアログ（CVSS仕様書の定義文） | `/security/advisories` 配下で `severity-selection-next .Overlay-body li` を除外。定義文中の値の名前（`<strong>Network</strong>` 等）だけが訳されて英語の文と混ざるのを防ぐ |
| Organizationの支払い情報画面で、紐づけた請求先の氏名・ユーザー名・住所 | `/organizations/<org>/settings/billing/payment_information` で `.js-billing-information-linking-summary ul` を除外 |
| Organizationのディスカッション設定で、ソースリポジトリの候補（リポジトリ名と説明）と選択後の表示 | `/organizations/<org>/settings/discussions` で `#org-level-repository-menu-list` を除外。選択ボタン内の表示欄（`#js-selected-repository-name`）は、未選択時の固定ラベル「Choose a repository」のときだけ翻訳する |
| リポジトリを選ぶ欄（トークンの作成、アプリのインストールなど）の候補の名前・説明と、選んだリポジトリの一覧 | `.integrations-repository-picker-select-panel [role="option"]` と `.integrations-repository-picker .mini-repo-list-item`・`.integrations-repository-picker .select-menu-list .select-menu-item` を除外する。ボタンや見出し、選んだ件数は翻訳する |
| 個人アクセストークンの名前、GitHub Appの一覧のアプリ名 | `/settings/personal-access-tokens` で `.js-revoke-item h3:not(.Box-title)`、`/settings/tokens` でトークンへのリンク、`/settings/apps` で `.Box-row a.text-bold` を除外する |
| 自動化名（詳細画面の見出し、実行履歴の「Automation」メニューの候補） | 詳細画面（`/agents/automations/<ID>`）で `header[class*="TitleRow__"] > h2` を除外。実行履歴（`/agents/automation-runs`）では、絞り込みボタンの並び（`[class*="filters__"]`）の先頭のボタンが開くメニューの候補を、`isAutomationRunsAutomationFilterOption` で除外 |
| PRのアーティファクト名（見出し、切り替えボタン、サイドバーのツールチップ） | `#selected-artifact-heading`、`[class*="Switcher__"] [data-component="text"]`（アーティファクト画面 `/pull/<番号>/artifacts` に限る）、`[class*="actionRow__"]:has([class*="ArtifactName__"]) > [class*="TooltipV2-Tooltip-"]` を除外。サイドバーと切り替えメニューの名前は、PRへのリンクとして保護される |
| リポジトリのトピック | `[class*="prc-TopicTag-TopicTag-"]` を除外 |
| リポジトリ作成画面のオーナー（ユーザー名・Organization名） | `/new`、`/new/import`、`/organizations/<org>/repositories/new` で `#owner-dropdown-header-button [data-component="text"]` と `[role="menu"][aria-labelledby="owner-dropdown-header-button"]` を除外 |
| リポジトリの移譲先（ユーザー名・Organization名） | `/<owner>/<repo>/transfer` で、選択後の `#owner-dropdown-header-button:has([data-component="leadingVisual"]) [data-component="text"]` と `[role="menu"][aria-labelledby="owner-dropdown-header-button"]` を除外（未選択のときの「Choose an owner」は訳す） |
| Billingの予算一覧の各行の範囲名（アカウント・Organization・リポジトリ名） | `/settings/billing/budgets`（Organizationも同様）で `strong[class*="NamePart__"]` を除外。製品名（`span` の `NamePart__`）は翻訳する |
| Billingの概要の使用量の表に並ぶリポジトリ名 | `/settings/billing`（Organizationも同様）で `[class*="nameText__"]` を除外。表の祖先が翻訳対象になっても名前を書き換えないようにする |

## 実装上の詳細

以下は、翻訳できないケースや限定的な例外についての、主に保守者向けの説明です。

### 変数入りのキー

人やリポジトリごとに変わる名前を含む文は、キーと訳文に変数を書く。たとえば `Export all repositories and profile metadata for <strong>@{user}</strong>. …` は、`@octocat` のページでも `@hubot` のページでも一致し、訳文の `{user}` にはページの名前がそのまま入る。

| 変数 | 一致する文字列 |
|---|---|
| `{user}`・`{owner}` | ユーザー名・Organization名（半角英数字で始まり、半角英数字・ハイフン・アンダースコアで構成される39文字以内の名前） |
| `{repo}` | リポジトリ名に使える文字（英数字・`.`・`-`・`_`、100文字まで） |
| `{email}` | メールアドレス（`@` を含み、空白・引用符・括弧などを含まない文字列） |
| `{phone}` | 国番号付きの電話番号（`+81 9012345678`。`+81 XXXXXX5678` のように途中を伏せたものも含む） |
| `{key}` | キーボードのキーと、その組み合わせ（`⌘`、`Ctrl`、`command + shift + k` など。OSによって変わる） |
| `{category}` | ディスカッションのカテゴリ名（1〜60文字。`<`・`>`・`{`・`}` は不可。前後の空白は全角スペースだけを名前に含める） |
| `{app}` | GitHub Appの名前（使える文字は `{category}` と同じ）。登録済みのアプリの設定画面（`/settings/apps/<app>`）と、インストール済みのアプリの設定画面（`/settings/installations/<id>`）でだけ使う |
| `{team}` | Organizationのチーム名（使える文字は `{category}` と同じ）。チームの画面（`/orgs/<org>/teams/<team>` 以下）でだけ使う |
| `{token}` | 個人アクセストークンに付けた名前（使える文字は `{category}` と同じ。トークンの値ではない）。Organizationのトークンの画面（`/organizations/<org>/settings/personal-access-tokens`、`…/personal-access-token-requests`）でだけ使う |
| `{branch}` | ブランチ名。空白と、Gitで使えない記号を除く文字に一致する（`feature/{id}` や `feature/<id>` を含む）。`<a>` のように文の中のタグと同じ文字列を含む名前には一致せず、その文は原文のまま残る。パルスとコントリビューターの画面（`/pulse`・`/graphs/contributors`）と、リポジトリトップのブランチの案内でだけ使う。フォークでは `octocat/hello:main` のように前に付くリポジトリ名も含む |
| `{date}` | 年月日。英語の表記（`Jan 23, 2027`、`Tue, Sep 28 2027`）と、GitHubがブラウザーの言語で表示するもの（`2026年9月19日`、`2026/12/1`など）。訳文にも元の表記のまま入る |
| `{count}` | 件数（`2`、`1,234` のような0以上の整数） |

- 完全一致するキーを優先し、なければ変数入りのキーと文全体を照合する（shared.js の `findTranslation`）。文の一部だけが一致しても訳さない。
- 固定部分の半角スペース1つは、原文の改行やインデントを含む連続した空白に一致する。全角スペース（U+3000）は区切りとみなさない。たとえば `Pin to {category}` でカテゴリ名が `A  B` なら、訳文の `A  B にピン留め` でも A と B の間のスペース2つを保つ。
- `1 new` のように英語で単数・複数が同じ表記でも、訳語が変わる場合は `1 new` と `{count} new` を分けて登録する。
- ユーザー名などのリンク（`<a>{user}</a>` など）は、リンクの位置と中身を保つ。ユーザー辞書では、リンク内の名前に記号を足したり、別の名前と入れ替えたりした訳は保存できない。
- 1つの文に別の名前が2つ出るときは、`{user}` と `{user2}` のように番号（2〜9）を付ける。同じ変数を2回書くと、同じ名前が2回出る文にだけ一致する。
- 件数は、英語の単数形（`1 key`）と複数形（`{count} keys`）を別のキーにする。数によって語形が変わる言語（ロシア語・ウクライナ語など）では、`Ключей: {count}` のように、どの数でも成り立つ訳文にする。
- 何にでも一致する変数は、ユーザーが書いた文章まで訳すおそれがあるため用意しない。表示名やチーム名のように、使える文字に制限のない値を含む文は訳さない。
- 許可リストと除外の判定は、ほかのキーと同じ。

### GitHub側でテキストノードが分割されているケース

通常はテキストノードごとに辞書を引く。ただし、同じ要素の中で文言を持つテキストノードが隣り合っている場合（Reactが `Update ` と `comment` を別々のノードとして描画するボタンなど）は、`translateMixedContent` がつなげた文言（`Update comment`）で先に辞書を引き、一致すれば先頭のノードに訳文を書き込んで残りのノードを空にする（原文の前後の空白は残す）。`<a>` や `<strong>` の中で隣り合っている場合も同じ。あとでGitHubが一部のノードだけを書き換えたときは、訳文が残っているノードを原文に戻してから引き直す。

つなげた文言が辞書にない場合や、後述のインライン要素として扱えない `<span>` などで文言が分かれている場合は、ノードごとに引く。このとき片方だけが辞書に一致すると、「保存 changes」のように原文と訳文が混在することがある。

リンクや強調などのインライン要素を含む文では、`translateMixedContent` がタグを含む文全体を先に照合する。対象は `<a>`、`<b>`、`<button>`、`<code>`、`<em>`、`<i>`、`<kbd>`、`<strong>`。要素を移動せず既存のテキストだけを書き換えるため、訳文でもタグの種類と順序を保つ必要がある。文の先頭にあるアイコン（`<svg>`）やチェックボックスは文に含めずに照合する。途中にある場合は、文全体としては訳さない。

`<span>` にはユーザーが書いた内容も入るため、`content.js` の `INLINE_SPAN_SELECTOR` で次の7種類だけを文の一部として扱う。

| 用途 | 対象 |
|---|---|
| 画面幅による表示の切り替え | `.hide-{sm,md,lg,xl}`、`.d-none.d-{sm,md,lg,xl}-inline` |
| アカウント設定の後継者の同意文に入るユーザー名 | `.js-designated-user` |
| パスワードの条件 | `password-strength` 内で `data-min-chars` などの属性を持つもの。条件を満たすとGitHubが色のクラスを切り替える |
| `<kbd>` の直前にある読み上げ用のキー名 | `span.sr-only:has(+ kbd)` |
| ディスカッションの回答者の前にある「by」 | `.State span.color-fg-muted` |
| 件数と語が別々の要素に分かれている表示 | マイルストーンの一覧の進み具合、プロフィールのフォロワー数・フォロー数、PRの確認済みのファイル数（`[class*="ProgressContainer__"] > span`）。「open」や「followers」のような短い語を、ほかの場所で訳さないようにするため |
| プロフィール設定の説明文に入る「Pro」のバッジ | `.form-checkbox > .note > span.Label--purple` |

たとえば `Switch <span class="d-none d-md-inline">settings </span>context` は、キー `Switch <span>settings</span> context` で引く。

- キーには属性を書かず、`<span>` の内側の前後の空白はタグの外側に出す（`Markdown<span class="hide-sm"> is supported</span>` のキーは `Markdown <span>is supported</span>`）。空白が独立したテキストノードに分かれていても同様に扱う。ただし、変数の値に含まれる全角スペースはタグの外に出さない。
- 文の前後の空白は、隣の要素と文字が詰まらないように原文のまま残す。文中の `<span>` の前後や、隣り合う `<span>` の間の空白は訳文に合わせる。空白を入れない言語では `<span>設定</span>コンテキストの切り替え` のように詰めて書ける。
- 同梱辞書とユーザー辞書のどちらでも、タグ間に空白があれば訳文でその空白を文字に置き換えられる。空白がタグの内側にあり、タグ間に書き込み先がない場合は、パスワード条件・回答者の「by」・件数の表示の `<span>` に区切りを含める。名前やリンクの中には追加しない。
- 画面幅で表示を切り替える `<span>` は、狭い画面では中が表示されないため、中がなくても意味が通じる訳文にする。語順の都合で分けられないときは、`Save <span>changes</span>` を `変更を保存<span></span>` とするように、`<span>` を空にして外側に全文を書ける。

#### 文全体で訳したあとのDOMの変更への追従

文全体で訳すと、1つの訳文が複数のテキストノードにまたがる。GitHub（React）はそのあとも、変わったノードだけを書き換えたり、ノードを取り除いたり、別の要素へ移したりする。そのたびに正しい原文で引き直せるよう、content.js は次の記録を持つ。

| 記録 | 内容 | 使う場面 |
|---|---|---|
| `mixedWrites` | 文全体で訳した要素ごとの、各テキストノードの原文・書き込んだ値・親要素、子ノードの並び、インライン要素内で除外判定を行う親要素 | 構造や値が変わったときや、訳したリンクなどが除外対象になったときは、訳文がまだ表示されているノードだけを原文に戻してから引き直す（`restoreMixedContent`） |
| `mixedOrigins` | 各テキストノードから `mixedWrites` 内の対応する記録を引くためのマップ | ノードが別の要素へ移ったときに、移動先からでも原文を取り出して戻す |
| `singleOriginals` | ノードごとに訳したテキストノードの原文 | 先に片方だけが訳され、あとから隣のノードが現れたときに、原文どうしをつなげて引く（`sourceText`） |
| `inlineSentences` | インライン要素を含む文として照合を試みた要素（辞書に一致しなかったものも含む） | リンク内の表示切り替え用 `<span>` やその子要素の除外クラスが変わったときも、リンクの外側の文を引き直す |

原文に戻すのは、拡張機能が書いた値がそのまま残っているノードだけである。ページ側が書き換えた値は戻さない。ページがノードを空文字にしたときは、拡張機能が空にした値と見分けがつかないため、変更を受け取った時点で書き込み済みの記録を外す。

個別訳から全文訳に切り替えるときは、Alt+クリック用に記録した個別の辞書キーを削除する。個別訳と全文訳の一部が同じ表示でも、全文の辞書キーで編集できるようにするためである。

戻したノードが走査の範囲外にあっても、1つずつ訳す処理の対象に加える。リンクだけを起点に走査し直した場合も、外側の文のテキストが原文のまま残らないようにするためである。別の文で訳したノードを含む文は、外側の文として照合しない。リンクの中でまとめた訳文を原文として引くと、二重に訳したうえに、ノードごとの原文がわからなくなるためである。

`MutationObserver` 側では、次の変更でも引き直す。

- 翻訳対象の要素での `data-confirm` の追加・変更。確認文だけが変わった場合も引き直し、拡張自身が書いた訳文は再翻訳しない
- 文全体で訳した要素とその子孫での変更。最寄りの許可リスト要素からの走査では外側の文に届かない場合があるため、記録のある祖先を起点に加える
- 許可リスト内での表示切り替え用クラスの追加・削除や、`<span>` 自身とその内側の要素の除外クラスの変更。`<span>` 自身が走査の起点の場合も、除外時は個別訳と複数ノードにまたがる訳の両方を原文に戻す。ページが更新した値は残す。除外中は Alt+クリックで編集できず、解除時に許可リストに従って訳し直す
- 許可リストの中でノードが取り除かれただけの変更。余分なノードが消えて初めて全文が一致する場合があるため
- 追加された部分木に、文全体で訳したノードが含まれる場合（`pendingMoves`）。移動先が翻訳の対象外（`code` など）でも、次の走査の前に原文に戻す

文の一部として扱う `<span>` は、通常の走査起点と別に `pendingSpans` に記録する。たとえば、除外クラスの追加と同時に `role="button"` が外れ、親要素ごと再挿入されると、親から許可リストを検索してもその `<span>` は見つからない。こうした場合も、通常の走査に先立って既存の訳を確認し、除外された部分を原文に戻す。

ノードの削除だけでも、最寄りの許可リスト要素全体を再走査する場合がある。同じフレーム内の変更はまとめて処理するが、`[role="dialog"]` のような大きな要素の中で削除が繰り返されると、走査の負荷が増える。

### ARIA属性・意味のあるタグを持たない要素

`class="f6 tmp-mb-3 color-fg-muted"` のようにCSSクラス名でしか識別できない `<div>` や `<span>` は、原則として翻訳対象にしない。GitHub側の変更でクラス名が変わると、対象を識別できなくなるため。確認済みの例外は次節にまとめる。

### 設計方針の例外と限定的な実装依存

原則としてCSSクラス名や`data-testid`には依存しないが、以下の用途ではGitHub固有の目印へ限定的に依存している。

このドキュメントで `[class*="milestoneData__"]` のように書いているクラス名は、`content.js` では `localClass('milestoneData')` と書き、`RepositoryMilestone-module_<hash>_milestoneData` の形にも一致させる。GitHubでは同じ画面でも、直接開いたか、リポジトリのトップから画面を移ったかで、どちらの形になるかが変わる。

#### ユーザー作成コンテンツや一時的な要素の除外

- `.gh-header-title`（Wikiページ見出し）
- `.js-wiki-sidebar-toc-container`（Wiki自動目次）
- `[class*="TableOfContentsPanel"] nav`・`[class*="TocLevel"]`（アウトラインに並ぶ文書の見出し）
- `include-fragment`（GitHubの遅延読み込みカスタム要素。読み込み中プレースホルダーの誤訳・点滅を防止）
- `react-partial` と `loaded` クラス（GitHubのReact hydration完了マーカー。完了までDOMに触れないための目印で、GitHub側で名称が変わった場合は該当パーシャルが翻訳されなくなるだけで動作は壊れない）
- `header[role="banner"]`（ポップアップでグローバルヘッダー翻訳をOFFにした場合に丸ごと除外するための目印）
- グローバル検索の起動ボタン、`qbsearch-input`、`modal-dialog#search-suggestions-dialog`（初期化・表示制御との競合、および検索候補の誤訳を防止）

これらは誤翻訳のリスクを低減するための防御策であり、ユーザー作成コンテンツが翻訳されないことを完全に保証するものではない。GitHub側のDOM変更で除外が効かなくなると、許可リストに含まれる祖先要素やタグの内側で辞書に一致した文字列が翻訳される可能性がある。

#### 確認済みページでの翻訳範囲の拡張

設定画面やディスカッションなどで、通常の許可リストでは拾えない固定の案内や操作ラベルを訳すため、ページごとに対象を追加する。ユーザーが付けた名前や投稿本文などは、除外ルールで保護する。

- `[data-component="FormControl.Caption"]` / `[data-component="RadioGroup.Caption"]`（ルールセット作成・編集画面、Agent suggestions for issues（`/settings/suggestions`）。Primerの公開コンポーネント仕様の一部として、内部実装用の`data-testid`より変更されにくいと判断）
- `[class*="Description-module__Box__"]` / `.descriptionBox`（リポジトリSettings > Copilot（`/settings/copilot/…`）。各機能設定の説明文がこのコンテナに入っている。CSS Modulesのクラス名の形式が変わり、現在はハッシュの付かない`descriptionBox`で一致させている）
- `[data-component="Banner.Content"]` / `[class*="ToggleSwitch-StatusText"]`（リポジトリSettings > Copilot（`/settings/copilot/…`）。コードレビュー設定で、Copilotを使えないアカウント向けのバナーの本文がBanner.Descriptionではなく直接Banner.Contentに入り、各設定のトグルの状態表示（On・Off）がToggleSwitchの中に入るため）
- `[class*="topBox__"]` / `[data-component="Banner.Description"]`（Settings > Copilot（`/settings/copilot/…`）。Organizationのクラウドエージェント設定（`/copilot/coding_agent`）の冒頭の紹介文と、設定の移動を知らせるバナーの本文）
- `h3[id^="toggle-"] > span`（Settings > Copilot > Cloud（`/settings/copilot/coding_agent`）。「Allow Claude <span>coding agent</span>」を1つの文として訳す）、`p > span`（ランナーの種類（`/settings/copilot/runner_type`）の説明は、途中の`<span>`も含めて1つの文として訳す）
- `.blockControl > span.d-flex > span`（リポジトリのSettings > Copilot > Cloud（`/settings/copilot/coding_agent`）。「Enabled by your organization」を1つの文として訳す）／`.descriptionBox span.d-flex > span`（同じくコードレビュー（`/settings/copilot/code_review`）。Organizationが無効にしている設定の案内）
- `p` / `p > span`（Copilotのカスタム許可リスト（`/settings/copilot/internet_access/allowlist`）。追加したルールの行は対象にしない）
- `p`（`/settings/suggestions`、`/settings/copilot/…`）／`span` / `#settings-frame .Box-row div.color-fg-muted` / `#settings-frame div.mt-1`（`/settings/copilot/features` のみ。機能名・バッジ・説明文が素の`<span>`、課金の説明と反映時間の案内が素の`<div>`のため、この1画面に限定して許可）
- `[data-component="FormControl.Caption"]`（ユーザー設定 > Copilotの`/settings/copilot/coding_agent`・`/settings/copilot/agent-secrets`。入力欄の説明）／`[class*="ToggleSwitch-StatusText"]`（`/settings/copilot/coding_agent`。トグルの状態表示）
- `.FormControl-caption` / `[class*="FormControl-Caption"]`（リポジトリ・OrganizationのSettings > Actions（`/settings/actions`）。Actions permissions等のラジオボタン・チェックボックスの説明文と、Enterpriseが決めた上限の説明）
- `p > span`（リポジトリSettings > Actions（`/settings/actions`）。Organizationが決めた保持期間の上限）
- `.SelectMenu-item .color-fg-muted` / `.SelectMenu-item .text-bold` / `.SelectMenu-item > span` / `summary .Button-label > span` / `[class*="inputRow__"] > span` / `p > span`（OrganizationのSettings > Actions（`/organizations/<org>/settings/actions`）。選択メニューの項目と、カスタムイメージの入力欄の単位）
- `.Subhead-description` / `[id^="runner-creation-menu"]` の `.ActionListItem-label`・`.ActionListItem-description` / `#runner-list > .Box-header > span` / `#github-hosted-runners > a` / `#github-hosted-runners + .color-fg-muted` / `#runner-list li:has(#github-hosted-runners) > .col-1 > span`（Actions > Runners（`/settings/actions/runners`、リポジトリ・Organization）。セルフホストランナーの行には名前とラベルが入るので、行全体は対象にしない）
- `p` / `.Box-header > .flex-1` / `.Box-header > .col-2` / `.Box-row .Label` / `.Box-row .text-small.color-fg-muted` / `.Box-row summary.dropdown-item`（Organizationのランナーグループの一覧（`/organizations/<org>/settings/actions/runner-groups`）。グループ名はリンク先のURLで除外する）
- `p` / `form.flex-column` の中の見出し・説明・選択メニューの項目・ダイアログのラベル / `.js-runner-group-targets-count .color-fg-muted > span` / `.js-runner-group-targets-count [class*="TooltipV2-Tooltip"]` / `.Box-footer .text-small.color-fg-muted` / `:is(selected-item-count, .Box-footer) div:has(> span + span)`（ランナーグループの作成と詳細（`/organizations/<org>/settings/actions/runner-groups/new`・`/<id>`））
- `.table-list-header-toggle > strong`（OrganizationのActions > Caches）、`span.text-small.color-fg-muted > span`（Actionsポリシーの一覧の件数）、`.blankslate p` / `.FormControl-label`（ルールとActionsポリシーのインサイト）、`#custom-property-inclusions`（Actions > OIDC）
- `p` / `.Layout-main .Box-header.text-bold` / `.Box-row .pr-2 > .d-flex > span` / `.Subhead-description` / `.pr-cap-toggler .sr-only` / `.org-pr-cap-toggler .sr-only` / `.pr-cap-select-all-text` / `.pr-cap-bypass-list > .Box-row.text-center`（リポジトリ・OrganizationのSettings > インタラクション制限（`/settings/interaction_limits`）。説明文、制限の対象になるユーザーの種類、除外ルールと除外リストの案内。除外リストに追加したユーザーの行は除外する）
- `.Box-body.text-center`（Organization Settings > モデレーター（`/organizations/<org>/settings/moderators`）。モデレーターがいないときの案内）
- `#actions-survey .BannerDescription` / `[class*="prc-PageHeader-Description"] > span`（Actionsの実行一覧（`/<owner>/<repo>/actions`）。アンケートの案内と見出しの下の説明。各行の「Commit … pushed by …」は単語ごとに要素が分かれているため訳さない）
- `p.Blankslate-Description` / `#issues-index-tip`（イシュー・PRの一覧。0件のときの案内と一覧の下のヒント）
- `IssuesIndexSearch-module` の `FilterRow`（`FilterRow__`）直下の `[class*="TooltipV2-Tooltip"]`（イシューの一覧。検索欄の横のボタンのツールチップ）
- 自分のプロフィール（`/<ユーザー名>`）の編集フォームのラベルと説明（`.js-profile-editable-form`）、`#sponsorships-profile-button`、「Highlights」の項目、ピン留めの選択ダイアログ（`profile-pins`）の説明。ユーザーのステータス、自己紹介、候補のリポジトリ名は対象外
- `HeaderParentTitle` の `parentLabel`（イシュー詳細の「Parent:」）、`DevelopmentSection` の `developmentHelpText`、`ProjectItemSectionView` の `statusFieldContainer` のツールチップ（プロジェクトのフィールドの開閉）、`RepositoryViews` の `sectionTitleGroup` のツールチップ（`/issues/views`）
- `[class*="milestonePageDescription"]`（マイルストーンの作成画面（`/milestones/new`）の説明）。日付を選ぶカレンダーの年月（「December 2026」）と曜日（「Su」）は、カレンダーの中でだけ訳す（年月の見出しと、7つの列がすべて曜日の表が `[role="dialog"]` の直下に並ぶ構造で見分け、ユーザーが列名を付ける表は対象にしない）
- `p.Blankslate-Description`（マイルストーンの一覧。マイルストーンが1つもないときの説明）
- `.blankslate > p`（リリースとタグの一覧（`/<owner>/<repo>/releases`・`/tags`）。リリースが1つもないときの説明。検索語が入る「There are no releases containing …」は辞書になく、英語のまま表示する）
- `[id$="-list-view-select-all-container"] > p.sr-only`（イシュー・PRの一覧（グローバルの `/issues`・`/pulls` を含む）。選択中の件数の読み上げ用の文）
- `[class*="listMetadata__"] > :is(span, a):has(> [class*="progressPercentage__"])` / `[class*="milestoneIssueCount__"] > span` / `[class*="overDue__"] > span`（マイルストーンの一覧。進み具合、クローズ済みのイシューの数、期限を過ぎた日数。「0 open」「2 closed」はマイルストーンへのリンクなので、`isUserContentLink` でもこの2つだけを許可する。マイルストーンの名前と説明は対象外）
- `[class*="milestoneData__"] > span`（マイルストーンの一覧と詳細の「Due by …」）
- `[data-testid="milestone-status"] > [class*="StateLabel"]` / `[class*="milestoneDataContainer__"] > span` / `[class*="progressSection__"] > span` / `[class*="stateFilters__"] [class*="title__"]` / `p.Blankslate-Description`（マイルストーンの詳細（`/milestone/<番号>`）。状態、日時、進み具合、オープン・クローズの切り替え、一覧が空のときの説明。切り替えのリンク先はマイルストーンだが、表示は固定なので翻訳する。マイルストーンの名前と説明は翻訳しない）
- `[class*="PageHeader-LeadingAction"]` の直下のツールチップ（イシュー・マイルストーン・ラベルの各画面。狭い画面でサイドバーを開くボタン）と、`[class*="HiddenAboveNarrow"]` の直下のツールチップ（マイルストーンの詳細。狭い画面の「…」）。マイルストーンの詳細と保存済みのビューの詳細では、`h1` はユーザーが付けた名前なので除外するが、ダイアログの題名（`[class*="Dialog-Title"]`）は翻訳する
- `[data-testid="sticky-sidebar"]` の中の `[class*="emptyText"]`・`p.f6.fgColor-muted` と、`MilestoneDescription`・`DevelopmentSection` の案内（イシュー詳細の右の欄。「None yet」「No type」などの空のときの表示、マイルストーンの期日と進み具合、リンクしたPRのリリースの「Latest」、通知の案内。マイルストーンとリリースの名前と同じリンクの中にあるが、固定の文言だけを翻訳する）。フィールドの値（`ISSUE_FIELD_VALUE_SELECTOR`）には選んだ値も入るので、値がないときの文言（「Choose an option」「Enter text…」など）だけを翻訳する
- `ISSUE_BODY_OPENED_SELECTOR`（イシュー詳細の本文の上の「opened」）。本文の操作とコメントの並べ替えのツールチップも翻訳する
- `ISSUE_TIMELINE_ROW_SELECTOR`（イシューの履歴の各行。コメントの間の行と、右上の時計のボタンで開くアクティビティの一覧）。「added」「to」のような短い語に分かれているので、`ISSUE_TIMELINE_KEYS` のキーはこの行の中でだけ使う。ラベル・マイルストーン・プロジェクト・フィールドの名前と値、変更前後のタイトル、ステータスの名前は翻訳しない
- `PLACED_WORDS`（「authored」「Scheduled」「Less」「Dec」のように短く、画面によって意味が変わる語の一覧）。画面・場所・使う辞書のキーの組で決め、`PLACED_ONLY_KEYS` の語はこの場所の外では訳さない
- コミットの一覧と詳細（`/commits/…`、`/commit/<sha>`）の、日付の見出し、作成者の横の「authored」「committed」、変更したファイルの数、「Browse files」、大きなコミットの案内、コメント欄の見出し。コミットメッセージは対象外
- `[data-testid="blob-size"] > span`（ファイル表示の「122 lines (77 loc) · 6.15 KB」。行数の部分だけを訳し、サイズは残す）
- タグとリリースの一覧の「Immutable」とその説明、タグの「Notes」「Downloads」、リリースのコントリビューターの要約。タグ名とリリース名は対象外
- PRの上部の「merged in」、レビューの「approved」など、右の欄のイシューの案内。イシューの一覧の、固定したイシューの「opened」と、初めて貢献する人への案内
- ディスカッション詳細（Organizationのものを含む）の右の欄の見出し、非表示にしたコメントの理由と切り替え、参加者の「and others」
- Actionsの実行の一覧のきっかけ（「Scheduled」「synchronize」など）と実行した人の「by」、実行の詳細の「Triggered via …」と左の欄の「Summary」。ワークフロー名・実行名・ジョブ名は対象外
- セキュリティアドバイザリの一覧と詳細の、公開日の横の語、深刻度、CVSSの項目・値、v3の説明、CVEの欄。アドバイザリのタイトルと、CVSS v4の説明のダイアログ（仕様書の長い定義文）は対象外
- プロフィールと組織のトップ（`/<user>`、`/<org>`）の、見出し、フォロワー数、草グラフの件数・月・曜日・凡例、活動の履歴の要約、固定したリポジトリとリポジトリの一覧の固定の文言。名前、自己紹介、README、リポジトリの名前と説明、トピックは対象外
- `[class*="ProgressContainer__"]` / `[class*="file-controls__"] .sr-only` / `[class*="diff-file-header__"] [class*="hide-on-mobile__"] .sr-only`（PRの変更ファイル（`/pull/<番号>/files`・`/changes`）。確認済みのファイルの数と、変更行数の読み上げ用の文）
- `.js-reactions-container > .color-fg-muted`（リリースの一覧と詳細。リアクションした人数）
- `[class*="LabelsContainer__"] > [class*="TooltipV2-Tooltip"]`（Organizationのリポジトリ一覧（`/orgs/<org>/repositories`）。フォーク・スター・イシュー・PRの件数のツールチップ）
- `.js-team-row .team-buttons span.mr-2` / `.js-team-row .d-sm-none`（Organizationのチーム一覧（`/orgs/<org>/teams`）。子チームの数。チーム名は対象外）
- `.table-list-header-toggle summary` / `.select-menu-title` / `#team-members > .sr-only` / `#add-team-member strong` / `#search-instructions` / `.auto-search-group > span > .sr-only` / `.js-add-members-loading-state .sr-only` / `#change-role-dialog`・`#remove-member-dialog` の `p`・`.note`・`.flash`（Organizationのチームのメンバー画面。ロールの絞り込みと、メンバーの追加・ロールの変更・削除のダイアログ）
- `.orgs-help-shelf p` / `summary.btn-primary` / `details-dialog .blankslate > p` / `details-dialog > .text-center` / `details-dialog > .text-center > p` / `.auto-search-group > span > .sr-only` / `.FormControl-input-leadingVisualWrap .sr-only` / `scrollable-region > .Overlay-body` / `#projects-search-results-text` / `p.blankslate-description` / `.Subhead-description`（Organizationのチームの、子チーム・リポジトリ・プロジェクト・Copilotのカスタマイズのタブ）
- `p` / `.flash` / `summary.btn` / `.js-restore-status`（削除済みリポジトリの一覧（`/settings/deleted_repositories`、`/organizations/<org>/settings/deleted_repositories`）。リポジトリ名は対象外。「Deleted」と「by <ユーザー名>」は、`.js-restore-status` の中だけで訳す）
- `.Subhead-heading` / `.form-checkbox > label` / `.form-checkbox > .note`（Organizationの監査ログの設定（`/orgs/<org>/audit-log/event_settings`））
- `p`（Organizationのインストール済みGitHub Appの一覧（`/organizations/<org>/settings/installations`））
- `.text-small > span.tmp-mr-3` / `.FormControl-caption` / `.js-min-repository-error` / `.js-max-repository-warning` / `.Box--danger > .Box-row > div`（インストール済みのGitHub Appの設定（`/settings/installations/<id>`、個人・Organization））
- `li.Box-row`（アプリの設定と個人アクセストークンの詳細の、権限の行。「**Read** access to code and metadata」を「**読み取り**: コード、メタデータ」のように、権限の種類と対象を並べて訳す。辞書にない対象は英語のまま）
- `summary.btn` / `details-dialog > .flash`（OrganizationのOAuthアプリのポリシー（`/organizations/<org>/settings/oauth_application_policy`））
- `p` / `.Subhead-heading` / `.form-checkbox-details small` / `.form-checkbox-details .flex-self-center` / `.auto-search-group > span > .sr-only` / `.select-all-dropdown span` / `.SelectMenu-title` / `.SelectMenu-divider` / `.last-used` / `#revoke-token-form > div` / `.tmp-mb-4 span.color-fg-muted` / `.tmp-mb-4 span.ml-1`（Organizationの個人アクセストークンの設定・一覧・詳細・リクエスト。「Save」は送信値として送られるボタンなので訳さない）
- `a:is([href$="?tab=followers"], [href$="?tab=following"])`（プロフィール（`/<user>`）。フォロワー数・フォロー数のリンクだけで、名前・自己紹介・ステータスは対象外）
- `:is([id^="visibility-menu-dialog"], #repo-delete-menu-dialog) .text-center > div.mt-2`（リポジトリSettings > General。公開範囲の変更と削除の確認ダイアログの、スターとウォッチしている人の数）
- `:is(.repository-visibility-change-warning, .repository-delete-warning) > .TimelineItem-body` / `#repo-delete-warning-container > .flash`（リポジトリSettings > General。公開範囲の変更と削除の確認ダイアログで、次の段階に出る影響の一覧と警告）
- `[id^="repo-visibility-warning-"] > .flash` / `[id^="repo-visibility-warning-"] .text-center > span.btn`（リポジトリSettings > General。公開範囲の変更の確認で、最後の段階に出る警告と、消えるスターとウォッチの数）
- `.avatar-upload > .upload-state` / `dialog ul[class*="ml-"]:not([role]) > li > span`（リポジトリSettings > General。ソーシャルプレビューの画像をアップロードしているときの表示とエラー、アーカイブの確認ダイアログの箇条書き）
- `form h1` / `form > div > .fgColor-muted` / `form > .text-italic` / `section > [class*="Flash"]` / `[class*="inlineBlockText__"]` / `[class*="GroupLabelChildren"]` / `[class*="CheckboxOrRadioGroup"] > [class*="InternalVisuallyHidden"]` / `label > p` / `label [class*="RequiredText"] > span` / `[class*="ValidationText"]`（リポジトリの移譲（`/<owner>/<repo>/transfer`）。見出し、説明、注意書き、入力欄のラベル、名前が使えるかの確認結果。移譲先の名前は対象にしない）
- `.js-revoke-item p.text-small.color-fg-muted`（`/settings/applications`）／`.js-revoke-item span.text-small.color-fg-muted`（`/settings/personal-access-tokens`）（認可済みのアプリとトークンの一覧。最後に使われた時期。アプリのオーナー名のリンクは除外する）
- `.Subhead-description` / `p.blankslate-description` / `p.border-top`（スポンサーシップログ（`/settings/sponsors-log`、`/organizations/<org>/settings/sponsors-log`）。見出しの下の説明と、記録がないときの案内。期間の「All-time」は、このログとSponsorsダッシュボードのアクティビティにある期間のメニュー（`summary`、`[role="listbox"]`）だけで翻訳する）
- `#deleted-packages-empty`（`/settings/packages`。復元できるパッケージがないときの案内）
- `thead th`（ブランチ一覧（`/<owner>/<repo>/branches`）。表の見出しだけで、ブランチ名は対象外）
- `#dependencies > .tmp-mb-3` / `#dependencies .Box-header > .flex-items-center` / `#dependencies .Box-row .Label` / `#dependencies .Popover-message p` / `#dependencies .ml-2.color-fg-muted` / `p.blankslate-description`（依存関係グラフ（`/<owner>/<repo>/network/dependencies`・`dependents`）。パッケージ名・パス・ライセンスの行は対象外。依存元の一覧の見出し（`#dependents > p[role="status"]`）は、パッケージ名の `<strong>` を除外する）
- `[class*="prc-PageHeader-Description"] p` / `p.Blankslate-Description` / `p.text-center.color-fg-muted`（Dependabotアラートの一覧（`/<owner>/<repo>/security/dependabot`））
- `[class*="ChartCardActionsContainer"]`・`[class*="PageHeader-LeadingAction"]`・`[class*="ContentBody__"]` の直下のツールチップ（インサイトのグラフ、パルス、ネットワーク、フォーク）
- `[class*="ChartCardDescriptionText"]` / `[class*="PageHeader-Description"]`（コード頻度・コミット・コントリビューター（`/<owner>/<repo>/graphs/code-frequency`・`/graphs/commit-activity`・`/graphs/contributors`）の説明文）
- `li.Box-row > .col-12 > .mt-2` / `p[class*="text__"]` / `li p.color-fg-muted.text-small` / `section > p[class*="description__"]`（パルス（`/<owner>/<repo>/pulse`）の件数・要約の文・一覧の各行の状態・未解決の会話の説明。`merged`・`opened`などの短い語は、この場所でだけ訳す）
- `p[class*="emptyState__"]` / `[class*="content__"] > p[class*="description__"]` / `[class*="queryLabel__"]` / `[class*="prc-Blankslate-Blankslate"] > *` と、見出し・クエリのボタンのツールチップ（プルリクエストのダッシュボード（`/pulls`、`/pulls/inbox`など））
- `.community-checklist` の中の `p`・`li.Box-row span`・`li.Box-row > .flex-auto`・`li.Box-row a`（コミュニティ標準（`/<owner>/<repo>/community`）。項目名はファイルへのリンクでも固定文言なので訳す。`name` を持つ送信ボタンの「Add」「Propose」は、表示の文字がそのまま送信されるため訳さない）
- `.Subhead-description` / `.graph-canvas p`（コミュニティのグラフ（`/<owner>/<repo>/graphs/community`））
- `[class*="PageHeader-Description"] > span` / `[class*="DataCard__"] > p` / `[class*="TooltipV2-Tooltip"]` / `thead th`（Actionsのメトリクス（`/<owner>/<repo>/actions/metrics/usage`・`/performance`））
- `.js-alert-list div.text-small.color-fg-muted` / `.js-alert-list .Label` / `.js-scanning-alert-bulk-actions [role="status"]` / `.ActionList-sectionDivider-title` / `.protip` とツールチップ（コードスキャンの一覧（`/<owner>/<repo>/security/code-scanning`））
- `[class*="StateLabel"]` / `.fgColor-muted:has(> .branch-name)` / `.js-suggested-fix-partial p.m-0` / `.lh-default > .Label` / `.code-scanning-timeline span.text-bold` / `.code-scanning-timeline .TimelineItem-body > div` / `[class*="MetadataSidebarContent__"]`（コードスキャンのアラートの詳細（`/<owner>/<repo>/security/code-scanning/<番号>`）。検出内容とルールの説明は対象外）
- `div.text-small.color-fg-muted:has(> relative-time)` / `label.sr-only` / `h2.sr-only` / `.blankslate > :is(h3, p)` など（ディスカッションの一覧（`/<owner>/<repo>/discussions`、`/orgs/<org>/discussions`、`/discussions/categories/<カテゴリ>`）。「started」「asked」「announced」「in」は短い語なので、各行の中だけで翻訳する）
- `span:has(> [data-testid="author-filter-link"]) > span` と、同じ段の後ろの `[data-testid="state-reason"]`（イシュー・PRの一覧の各行の「by … was merged」「opened」「· Duplicate」。「by」「was merged」「was closed」「opened」は、作成者のリンクと同じ段だけで翻訳する）
- `p.info` / `react-partial`の中のツールチップとスクリーンリーダー用の案内（ネットワーク（`/<owner>/<repo>/network`））
- `[class*="PageHeader-Title"]` / `.SelectMenu-footer` / `.tmp-mr-4.f6 > span` / `.blankslate-heading` / `p.blankslate-description` / ツリー表示へのリンク（フォークの一覧（`/<owner>/<repo>/forks`）。オーナー名とリポジトリ名は対象外）
- `[class*="ChartCardDescriptionText"]` / `thead th:first-child` / `thead th:last-child`（トラフィック（`/<owner>/<repo>/graphs/traffic`）。中央の列の「Views」は、辞書の「Views」がProjectsのビューの訳のため対象外）
- `#options_bucket .Label` / `#options_bucket .Box-row > .flex-auto > .mb-0`（リポジトリSettings > General。ラベルと現在の公開範囲）
- `dialog ul[class*="ml-"]:not([role]) > li` / `.js-select-one-warning` / `.js-no-merge-commit-warning` / `#options_bucket tool-tip`（リポジトリSettings > General。アーカイブなどの確認ダイアログの箇条書き、マージ方法の警告、ボタンのツールチップ。ブランチの選択に使う一覧は対象にしない）
- `.gap-3 span.flex-1.color-fg-muted` / `.border.color-border-muted span.flex-auto.f5` / `.border.color-border-muted p.f6.color-fg-muted` / `.border.color-border-muted > .d-flex > .Label` / `#panel-organization-access-tab > .d-flex > span` / `#repository-access-table` の件数・「No Results」・「Mixed roles」 / `.col-lg-8 > p.color-fg-muted` / 削除の確認・ロールの選択欄・候補の追加の各ダイアログの説明 / `.SelectMenu-title`（リポジトリSettings > Collaborators and teams（`/settings/access`））。メンバーの名前の下の行は「octocat • Collaborator」の形だけを訳し、ユーザー名だけの行は訳さない。ロールの「Write」は、編集欄のタブの「Write」と別の訳を使う
- `.form-group > .d-flex > span`（リポジトリSettings > Actions。保持期間・容量の単位）
- `.ControlGroup-item-title` / `.ControlGroup-item-trailingVisual .color-fg-muted` / `div.text-small.color-fg-muted`（リポジトリSettings > 高度なセキュリティ。項目名、有効なルールの数、CodeQLの前回のスキャン）
- `p`（リポジトリ・OrganizationのSettings > コードレビューの制限（`/settings/code_review_limits`）。説明文）
- `p` / `.Box-row .pr-2 > .d-flex > span`（ユーザー設定 > インタラクション制限（`/settings/interaction_limits`）。説明文と、対象になるユーザーの種類）／`p`（ユーザー設定 > コードレビューの制限（`/settings/code_review_limits`）。説明文）
- `p` / `summary.btn` / `.FormControl-caption` / `.Overlay-body`（Webhookの作成・編集画面（`/settings/hooks/new`・`/settings/hooks/<id>`、Organizationも同様）。各項目とイベントの説明文、再配信のボタン、確認ダイアログの本文。URLは対象にならない）
- `#settings-frame .f5` / `#settings-frame .f6` / `.FormControl-caption` / `#user_search_mode_shortcut option` / `#user_command_mode_shortcut option`（ユーザー設定 > Accessibility（`/settings/accessibility`）。各設定の説明文と選択肢の説明、コマンドパレットのショートカットの選択肢）
- `#settings-emails > p` / `.note` / `#labels .Label` / `#toggle_visibility_label` / `#settings-emails tool-tip` / `#backup_email_select option` / `.ToggleSwitch-status`（ユーザー設定 > Emails（`/settings/emails`）。ページ冒頭の説明文、各項目の説明文、メールアドレス横のバッジ、「Keep my email addresses private」の見出し、操作メニューのツールチップ、バックアップの固定の選択肢、トグルのOn/Off。メールアドレスを含む文は `{email}` のキーで訳す。ページごとに許可したセレクターに一致する`<p>`は、既定の`p`の除外から外れる）
- `.error` / `.note` / `.FormControl-caption`（個人のScheduled reminders作成画面（`/settings/reminders/<org>`）。入力エラー、各項目の説明文、チーム指定欄の説明文。組織名のリンクとチームslugの入力欄は対象に入らない）
- `p` / `.Overlay-body li` / `.Overlay-body .flash`（ユーザー設定 > Account（`/settings/admin`）。説明文と、ユーザー名の変更ダイアログの警告・注意事項）
- `p` / `#settings-frame`（ユーザー設定 > Appearance（`/settings/appearance`）。テーマ・コントラスト・絵文字・タブ幅などの固定の選択肢と説明文だけで、ユーザーが入力した内容は出ないため、設定本体全体を許可する。固定の選択肢のうち `value` 属性がある `<option>` は、送信値を保ったまま表示文言を訳す）
- `p` / `.note` / `.Label` / `.Overlay-titleWrap` / `#two-factor-summary tool-tip` / `#login_preference option` / `.webauthn-sorry` / `.webauthn-request-interaction` / `.js-webauthn-message`（ユーザー設定 > Password and authentication（`/settings/security`）。各認証方式の説明文、状態のバッジ、二要素認証の説明、無効化確認ダイアログの見出し、セキュリティキー登録時のメッセージ。登録済みのセキュリティキーの一覧（`.js-u2f-registrations`）とパスキーの名前（`.js-passkey-nickname`）はニックネームが並ぶため除外する）
- `p` / `.Subhead-description`（ユーザー設定 > Code security（`/settings/security_analysis`）。説明文と、見出しの下の説明）
- `p` / `summary.btn` / `details-menu div` / `.container-md > .text-small.Box-body`（トークン（クラシック）の一覧（`/settings/tokens`））
- `.js-custom-expiration-date-error` / `#no-expiration-warning` / `.js-min-repository-error` / `.js-max-repository-warning`（トークンの作成画面（`/settings/personal-access-tokens/new`）の有効期限とリポジトリ選択のエラー・注意）
- `p` / `.js-revoke-item tool-tip` / `details-dialog > .flash`（Fine-grained tokenの一覧（`/settings/personal-access-tokens`）の説明文、有効期限のツールチップ、削除の確認）
- `p` / `summary.btn` / `.Subhead-description` / `.FormControl-caption` / `details-dialog > .flash` / `#upload-app-logo-message > span` / `.js-app-bgcolor-save-notice` / `.js-error-message` / `.Box-body.text-center` / `.listgroup-item-title`（GitHub Appの設定（`/settings/apps/<app>` と、`/credentials`・`/client_secrets`・`/key_pairs`・`/beta`・`/advanced`・`/installations`。Organizationのアプリも同様）。「詳細」では `.Box-row > div:not([class])`、「インストール」では `.BtnGroup > .tooltipped` も対象にする。パンくずの最後のアプリ名（`.breadcrumb-item-selected`）は除外し、アプリ名を含む文は `{app}` を使ったキーで文全体を照合する）
- `p` / `.Subhead-description` / `.text-small.mr-2 > span.color-fg-subtle` / `.js-permissions-selector tool-tip` / `.js-selected-label` / `.js-mandatory-label` / `.js-disabled-label` / `.form-group-body > .f6` / `.sub-permissions-error` / `.js-integration-hook-event-permission-error`（GitHub Appの「権限とイベント」（`/settings/apps/<app>/permissions`）と新規登録（`/settings/apps/new`）。Organizationのアプリも同様。件数の後ろの「selected」「mandatory」は、件数のラベルの中でだけ訳す。先頭の説明は、途中の改行の前後に文があるため、改行の後ろの段落だけを訳す）
- `#settings-header ~ div > p`（ユーザー設定の各画面（`/settings/…`）。アカウント名の下の「Your personal account」）
- `#user_profile_email option[value=""]` / `#user_profile_pronouns_select option:is([value=""], [value="Custom"])` / `#user_profile_spoken_language_preference_code option[value=""]`（ユーザー設定 > 公開プロフィール（`/settings/profile`）。固定の選択肢だけを対象にし、メールアドレスや言語名は対象にしない）
- `#settings-frame > p` / `.js-saved-reply-empty-container` / `.CommentBox-placeholder` / `.file-attachment-errors p` / `.comment-form-error` / `.markdown-body.js-preview-body:has(> p:only-child:not([dir]))` / `.js-preview-body > p:only-child:not([dir])`（ユーザー設定 > 返信テンプレート（`/settings/replies`）。冒頭の説明、テンプレートがないときの案内、入力欄の案内とエラー、本文が空のときのプレビュー）
- `p` / `.Label` / `.Overlay-body`（ユーザー設定 > Organization（`/settings/organizations`）。説明文、一覧の各行の自分のロール、脱退の確認ダイアログの本文）
- `p` / `small`（ユーザー設定 > Sessions（`/settings/sessions`）。説明文と、各セッションの状態表示（active・stale・Your current session等）。各行の先頭のログイン場所（都市名、`.Box-row .flex-auto > strong.d-block`）は、地名が辞書キーと一致しうるため除外する）
- `[class*="heading__"]` / `[class*="description__"]` / `[class*="usageHeading__"]` / `[class*="subtitle__"]` / `[class*="headerText__"]` / `[class*="headerAmount__"]` / `[class*="TooltipV2-Tooltip"]` / `[class*="totalTextDescription__"]` / `[class*="barTitle__"]` / `p`（ユーザー設定 > Billingの概要（`/settings/billing`、Organizationの `/organizations/<org>/settings/billing` も同様）。React製で、カードと使用量の見出し・説明、表の列見出し、ツールチップ、無料プランで出る金額の横の説明と使用量グラフの項目名をCSS Modulesのクラス名の共通部分で許可する。「詳細」で開く「Included usage and credits」ダイアログの文言はすべて`<p>`なので`p`も許可する。表に並ぶリポジトリ名（`nameText__`）は対象にしない）
- `[class*="description__"]` / `[class*="TooltipV2-Tooltip"]`（ユーザー設定 > Billingの予算一覧（`/settings/billing/budgets`、Organizationも同様）。ページの説明文とツールチップ。予算の表は`aria-label`付きでもともと対象。各行の範囲名（`strong[class*="NamePart__"]`：アカウント・Organization・リポジトリ名）は除外する）
- `[class*="BudgetSubTitleBox__"]` / `[class*="BundleBudgetText__"]` / `[class*="FormControl-Caption"]` / `[class*="SubTitle__"]` / `.BannerDescription` / `[class*="alertText__"]`（ユーザー設定 > Billingの予算の作成フォーム（`/settings/billing/budgets/new`、Organizationも同様）。予算の種類・範囲の説明、AIクレジット予算の補足、予算の設定ステップの説明・注意・アラートの説明。予算額などの入力値は対象にならない）
- `p` / `.fgColor-muted` / `[class*="FormControl-Caption"]` / `[class*="TooltipV2-Tooltip"]` / `[class*="PageHeader-PageHeader"] span`（Actionsポリシーの作成画面（`/<owner>/<repo>/settings/actions/rules/new`、`/organizations/<org>/…` も同様）。ページ見出し、説明文、各セクションの問いかけと注意、各ルールの説明。対象ワークフローの`Label`やフィルターの要約にはワークフロー名・リポジトリ名が出るため含めない。作成済みポリシーの画面の見出しはポリシー名なので含めない）
- `p` / `.fgColor-muted` / `[class*="FormControl-Caption"]` / `[class*="TooltipV2-Tooltip"]` / `div.Box-title` / `[class*="RulesetLabel__"]`（作成済みのActionsポリシーの画面（`/<owner>/<repo>/settings/actions/rules/<id>`、`/organizations/<org>/…` も同様）。対象リポジトリの要約、各セクションの問いかけ、各ルールの説明、ツールチップ、「Allowed events」の枠の見出し、見出し横の適用ステータスのバッジ。見出しのポリシー名とワークフローの`Label`は含めない）
- `.fgColor-muted` / `[class*="FormControl-Caption"]` / `[class*="prc-Flash-Flash"]`（Organizationのリポジトリポリシーの作成・編集画面（`/organizations/<org>/settings/policies/repositories/new`・`<id>`）。各セクションの説明、各ポリシーの説明、未アップグレード時の警告）
- `.Overlay-body` / `.FormControl-caption`（OrganizationのMember privileges（`/organizations/<org>/settings/member_privileges`）。基本の権限を変更する確認ダイアログの本文と、アプリのアクセスリクエストの選択肢の説明）
- `p` / `.js-org-level-discussion-form li`（Organizationのディスカッション設定（`/organizations/<org>/settings/discussions`）。説明文と、有効にするチェックを入れると表示される注意事項。ソースリポジトリの候補と選択後のリポジトリ名は除外する）
- `p` / `.descriptionBox` / `[class*="ToggleSwitch-StatusText"]` / `main form > div > span.fgColor-muted` / `main form > div.text-italic` / `[class*="timelineItemBody__"] .tmp-mt-1.tmp-mb-3`（リポジトリ作成画面とインポート画面（`/new`、`/new/import`、`/organizations/<org>/repositories/new`）。冒頭の説明、必須項目の注記、リポジトリ名の提案文、各設定の説明、トグルの状態）
- `[data-component="Flash"]` / `[data-component="FormControl.Caption"]` / `[class*="sectionWrapper__"] > span` / `[class*="InfoMessage__"]`（リポジトリのインポート画面（`/new/import`）のみ。サポート終了の案内、公開範囲の説明、インポート元URLの下の案内、作成先の確認文）
- `p` / `.FormControl-caption` / `#codespaces-organization-settings > div > .flex-column > span` / `#organization-codespaces-allowed-description`（OrganizationのCodespaces設定（`/organizations/<org>/settings/codespaces`）。アクセス設定の説明と選択肢の説明、利用規約への同意文、Codespace ownershipの説明。特定のメンバー・チームを選んだときの名前を拾わないよう、spanは位置とidで限定する）
- `.listgroup-item-title` / `.flash` / `.form-checkbox-details > .note`（Organizationのプロフィール（`/organizations/<org>/settings/profile`）。利用規約の種類の名前（Standard・Corporate）、名前の変更ダイアログの警告、企業への譲渡に同意するチェックボックスの説明）
- `.flash-messages .flash` / `markdown-toolbar tool-tip` / `.js-release-form .gap-1 > tool-tip` / `.js-release-file tool-tip` / `.js-release-file .delete-pending .color-fg-muted` / `p` / `.form-checkbox .note` / `.SelectMenu-title` / `.SelectMenu-blankslate` / `.comment-form-error` / `.js-releases-marketplace-publish-preview .flash` / `.js-releases-marketplace-publish-preview .Box-row > .color-fg-muted` / `.float-left > span.text-bold.d-inline`（リリースの作成・編集画面（`/releases/new`、`/releases/edit/<タグ>`）。タグの状態メッセージ、添付エラー、サイドバーのガイド文、チェックボックスの説明、ブランチ選択メニューの見出しと候補が空のときの表示、本文のエラー、Marketplaceへの公開欄の確認結果と項目名、サイドバーのガイドの見出し、下書きの案内と削除の確認、編集欄と添付ファイルの削除のツールチップ。見出しの「Edit v1.0.0」のように名前が続く文言は、`RELEASE_LABELS` で固定の語だけを訳し、名前は原文のまま残す。action.ymlの値（Action名・説明等）、リリースノートの本文、タイトルの入力欄、アップロード済みアセットのファイル名は対象に入らない）
- `ul.Box--responsive > li.Box-row` / `#repo-content-pjax-container .text-small.color-fg-muted:has(> strong + a)`（リポジトリのSecurityの概要（`/<owner>/<repo>/security` のみ）。GitHub Advisory Databaseへの案内と、各機能の名前・状態・説明の一覧。GitHubの固定の文言だけで、ユーザーの入力は出ない。同じページのアドバイザリー一覧の行（重大度のラベル等）や、アラートの一覧など配下の画面には適用しない）
- `.Subhead-description`（Security Advisoriesの一覧（`/security/advisories`）。ページの説明文だけ。一覧の各行はアドバイザリーのタイトルなので対象にしない）／`p` / `.Subhead-description` / `severity-score` / `severity-selection-next summary` / `.comment-form-error` / `.discussion-sidebar-item > .text-bold` / `.form-group-header > .markdown-body.note[id^="description-"]`（アドバイザリーの作成フォーム（`/security/advisories/new`）。説明文、CVSSスコアの表示部、計算機の見出し、本文のエラー、サイドバーの見出し、Summary・Details等の各入力欄の固定の説明文）
- `.text-bold.color-fg-success` / `.discussion-sidebar-item > .text-bold`（新しいディスカッションの作成画面（`/discussions/new`）。カテゴリのカードの「Answers enabled」と、右サイドバーの「Helpful resources」の見出し。同じカードのカテゴリ名と説明は管理者が付けるため対象にしない）
- `p` / `.flash` / `.FormControl-caption` / `.Box-header .Box-title` / `span.Box-row`（Organization Settings > Billing > Payment information（`/organizations/<org>/settings/billing/payment_information`）。説明文や空のときの表示が安定したクラスのない`<p>`で表示されるため`p`を許可する。紐づけた請求先の氏名・ユーザー名・住所の一覧（`.js-billing-information-linking-summary ul`）は除外する）
- `p`（パッケージ設定（`/users/<user>/packages/<type>/<name>/settings`、`/orgs/<org>/…` も同様）。ソースリポジトリ、アクセス管理、公開範囲、削除の説明文）
- `p` / `[class*="ProjectSettingsCard__"]` / `[class*="FormControl-Caption"]` / `.Overlay-body li:not([role]):not(:has(> :not(svg, label)))`（Projectsの設定画面（`/users/<user>/projects/<n>/settings`、`/orgs/<org>/…` も同様）。設定カード（コピー、公開範囲、クローズ、削除。固定の文言だけが並ぶ）、フォームの説明文、「Make a copy」ダイアログの本文。箇条書きは、直下の子要素がアイコンの `svg` とチェックボックスの `label` だけの `li` にある既知の説明文だけを訳す。ダイアログ本体のリストボックス、メニュー、選択肢、および `role` やそれ以外の子要素を持つ `li` は、オーナー候補を保護するため除外する）
- リンクを含む説明文は、タグ付きの辞書キーに一致し、既存のテキストノードに訳を配置できる場合に文全体を訳す。改行を挟む本文を一つの訳文から安全に分割できないときは、文全体の置換を見送る
- `[data-testid^="checks-status-badge"] + [class*="TooltipV2-Tooltip"]` / `[role="dialog"] [class*="ErrorBox"] > p[class*="ErrorMessage"]`（コミットの横のチェックの状態のツールチップと、押すと開く一覧を読み込めなかったときの案内。全ページ共通）
- `[class*="CondensedForYouContainer"]` / `[class*="MiniStatusGrid"]`（新しいPR詳細画面の、チェック・コメント・承認の状態のカードと、開いたときの一覧（`PULL_STATUS_SELECTOR`）。チェック名（`[class*="checksContainer"] li h4`）とコメントの抜粋（`[class*="ScrollRegion"] li a`）は除外する。「approved」「Queued」などの短い語はこの中だけで翻訳する（`PULL_STATUS_WORDS`）。カードの「2 failing, 1 pending」のように文がつながる表示は、区切りごとに辞書を引いてつなぐ（`lookupPullStatus`）。マージ欄の「3 in progress, 1 queued, 1 successful checks.」は「checks」が最後だけに付くので、種類ごとに補って引く（`lookupCheckCounts`）。チェックの説明の「— …」は、GitHubが出す固定の文（`PULL_CHECK_DESCRIPTIONS`）だけを翻訳し、アプリが書いたものは、子要素に分かれていても、「—」が後から追加されても翻訳しない（`isCheckDescription`）。チェック名を含む行の`aria-label`（`PULL_CHECK_ROW_SELECTOR`）と、レビュアーの名前（`[class*="reviewerName__"]`）も翻訳しない）
- `[class*="actorGroup__"] [class*="attribution__"]` / `[class*="identity__"] > [class*="attribution__"]`（新しいPR詳細画面の、タイトルの下の「opened … and merged …」と、説明欄の「Created by …」。ユーザー名（`[class*="actorLogin__"]`）は除外する。ツールチップは、マージの状態（`[class*="actions__"]`）、ブランチの更新（`[class*="branchWithButton__"]`。ブランチ名も入るので、ブランチ名に使えない半角スペースを含む文言だけ）、説明の編集（`[class*="editMetadata__"]`）、コメントの並べ替え（`[class*="sortNoticeAnchor__"]`）の直下だけを翻訳する。説明が空のときの「No description provided.」は `[class*="body__"] > div > .fgColor-muted.text-italic`）
- `.js-issue-sidebar-form` / `.discussion-sidebar-item` の説明と見出し / `.toc-diff-stats` など（PR作成画面（`/compare`）の右の欄、下の案内、変更の集計。選んだラベルとユーザーの名前は除外する。「commit」「files changed」などの短い語は、集計の行だけで翻訳する（`COMPARE_COUNT_WORDS`））
- `[data-testid="mini-status"] p`（新しいPR詳細画面のマージボックスの各カード。「No approvals required」等の固定文言だけを`<p>`で表示するため、画面を限定せず`p`の除外から外している）
- `[data-component="Label"]`（Issue/PR詳細画面のみ。会話の「Resolved」やコメントの「Owner」等の状態バッジ。ユーザーが付けるラベルは別部品の`prc-Token-IssueLabel`で、除外される）
- リポジトリの自動化画面（`/<owner>/<repo>/agents/automations`）の、ページ見出しと説明（`[class*="prc-PageHeader-Title-"]`・`[class*="prc-PageHeader-Description-"]`）、セクション見出し（`h3[class*="SectionHeading__"]`）、グループ欄の説明（`header[class*="AutomationsHeader__"] > p`）、空のときの案内（`[class*="prc-Blankslate-Heading-"]`）。自動化名とグループ名は対象に入らない
- 自動化の詳細画面（`/<owner>/<repo>/agents/automations/<ID>`）の、詳細欄の項目名（`dl[class*="Rows__"] dt`）、承認方法の値（`[class*="ApprovalValue__"]`）、カードとセクションの見出し（`section[class*="Card__"] h3`）、トリガーカードの名前（`[class*="SummaryCopy__"] > [class*="Title__"]`）、API実行カードの説明とドキュメントへのリンク、空のときの案内。トリガーカードの説明はユーザーの設定値が入りうるため、API実行のカード（`<summary>`のアイコンで判定する `summary:has(> svg.octicon-code)`）に限る。指示（プロンプト）は `.markdown-body` で除外される
- 自動化の実行履歴（`/<owner>/<repo>/agents/automation-runs`）の、ページ見出しと説明、`label`・プレースホルダー、空のときの案内（`[class*="prc-Blankslate-Heading-"]`・`[class*="prc-Blankslate-Description-"]`）
- 自動化の作成画面（`/<owner>/<repo>/agents/automations/new`）の、ページ見出しと説明、`label`・`legend`・プレースホルダー、`[data-component="FormControl.Caption"]`、トリガー／ツール欄の見出しと説明（`[class*="sectionHeaderContent__"]`）、空のときの案内（`[class*="emptyState__"]`・`[class*="emptyStateFooter__"]`）、AIクレジット上限欄の見出しと説明（`[role="group"] > span[class*="label__"]`・`[role="group"] > p[class*="subtitle__"]`）。入力した名前・プロンプトと、選んだトリガー・ツールの一覧は対象に入らない
- 新しいPR画面の概要タブ（`/pull/<番号>`。`/files` などほかのタブには適用しない）で、マージの条件を知らせるカードの見出しと説明（`[data-testid="for-you-item-title"]`・`[data-testid="for-you-item-subtext"]`）、右サイドバーの空のときの案内（`[data-testid="sticky-sidebar"] [class*="emptyState__"]`）、Copilotのレビュー設定ボタンの読み上げ用ラベル（`[class*="effortMenu__"] > .sr-only`）、Copilotのレビューコメント下部の注意書き（`[class*="automatedComment__body"] > .flex-justify-between > .text-small`。レビューコメントはFiles changedタブにも出るため、この要素だけはPR画面のすべてのタブで許可する）。右サイドバー「アクティビティ」の「Review comments」「Comments」は表示中のPR自身へのリンクのため、`isUserContentLink` で例外として許可する
- アーカイブ済みのリポジトリの、全画面に出る案内（`main > .flash.flash-full` と、新しい画面の `ArchivedRepoBanner` の `strong`）
- `#options_bucket > p`（リポジトリSettings > General。アーカイブ済みのリポジトリで、設定の大半が隠れているという案内）
- `#repo-title-component > span[class*="prc-Label-Label"]`（リポジトリのトップ。リポジトリ名の横の、公開範囲とアーカイブのラベル）
- 別のタブでのサインイン・サインアウト・アカウント切り替えを知らせる、全ページ共通の警告バナー（`.js-stale-session-flash`）
- 通知の受信トレイ（`/notifications`）の、見出しと説明文（`#js-repo-pjax-container` の `h1`〜`h4`・`p`）、ヒント（`.js-notifications-list-protip .ml-1`）、検索欄のラベルと案内、「Select all」、行のボタンのツールチップ（`.notifications-list-item > tool-tip`）、通知の理由（`subscribed`・`commented`・`assigned`・`author`）。通知の理由は、ほかの画面では「octocat commented on …」のような文の一部にも出るため、この場所だけで訳す（content.js の `NOTIFICATION_REASONS`）。通知の行（`.notifications-list-item`）のそれ以外の部分は対象にしない。サイドバーのユーザーが作ったフィルターは、リンク先の絞り込み条件と表示名の組み合わせがGitHubの既定のものと違うことで見分けて除外する（content.js の `DEFAULT_NOTIFICATION_FILTERS`）
- ファイルの編集・新規作成画面（`/<owner>/<repo>/edit/…`・`/new/…`）の、右上のボタン（`BlobEditor-module` の `_Button`）、書き込み権限がないときの案内（`[class*="_Flash"][aria-live="polite"]`）、インデントと折り返しの選択肢（`BlobEditHeader-module` の `option`）、エディターの下の案内（`#focus-trap-help-panel`・`label.drag-and-drop span.default`）。編集中の内容・ファイル名・ブランチ名は対象にしない
- ファイルの表示・編集画面（`/blob/…`・`/tree/…`・`/edit/…`・`/new/…`）の、ファイルツリーの見出し「Files」（`h2` で、クラス名が `CodeViewFileTreeLayout-module` の `heading` か `heading__` のもの）と、アウトラインの題名（`h3#outline-id`）、開閉ボタンのツールチップ
- イシュー詳細（`/<owner>/<repo>/issues/<番号>`）の、アクティビティのボタン（時計のアイコン）のツールチップ
- ディスカッション詳細（`/<owner>/<repo>/discussions/<番号>`）の、回答の状態（`.State`）、質問した人とカテゴリ、コメント・返信・参加者の件数、回答した人の表示、入力欄の案内とエラー、行動規範などへの案内、右サイドバー（空のときの表示・通知・イベント）、サイドバーから開く各ダイアログの説明文（カテゴリへのピン留めのダイアログは、説明がカテゴリ名を含むため除く）、ツールバー・メニューのツールチップ。本文・コメント・タイトル・ユーザー名・ラベル（`.js-discussion-sidebar-item .IssueLabel`）は対象にしない。表示中のディスカッション自身へのリンクのうち、コメントの並び順（`#discussion-comment-header` の `?sort=`）と回答へのリンク（`.js-discussions-goto-answer-button`）、「Return to top」（`#top`）は、リンクの保護から外す。空のプレビュー（「Nothing to preview」）は、ユーザーの本文のプレビューと違って `<p>` に `dir` が付かないことで見分けて訳す
- ブランチの比較・PR作成画面（`/<owner>/<repo>/compare`、`/compare/<範囲>`）の、見出しの下の説明文（`.compare-show-header > .Subhead-description`・`.compare-pr-header > .Subhead-description`）、マージできるかどうかの案内（`.pre-mergability`）、ブランチの選択ボタンのラベル（`.range-editor summary.branch .Button-label > .fgColor-muted`）。ブランチ名とリポジトリ名は対象に入らない。既存のPRを開く「View pull request」ボタン（`.btn`）はPRへのリンクのため、`isUserContentLink` で例外として許可する
- `p.color-fg-muted`（リポジトリSettings > Pull requests（`/settings/pull-requests`）とActions > Policies（`/settings/actions/rules`）。ポリシーが1つもないときの説明）と `h1 + span.color-fg-muted`（`/settings/actions/rules/insights` の説明）
- `.BannerDescription`（リポジトリSettings > Branches（`/settings/branches`）の、ルールセットをすすめる案内）と `[class*="titleText__"]`（保護されたタグ（`/settings/tag_protection`）の案内の見出し）
- `[class*="subtitleText__"]` / `[class*="snippetLabel__"]` / `[class*="snippetCaption__"]` / `[class*="snippetRow__"] [class*="TooltipV2-Tooltip"]`（リポジトリSettings > Actions > OIDC（`/settings/actions/oidc-configuration`）。ページの説明、サブジェクトクレームのプレフィックスの見出しと説明、コピーボタンのツールチップ。プレフィックスの値は対象にしない）
- `em.description > span`（リポジトリSettings > Webhooks（`/settings/hooks`）の、対象のイベント。Payload URLは対象にしない）
- `.Box-body.text-center p`（リポジトリSettings > Codespaces（`/settings/codespaces`）の、プリビルドがないときの説明）
- `p` / `[class*="emptyMessage__"]`（リポジトリSettings > Secrets and variables（`/settings/secrets/…`・`/settings/variables/…`）。説明文と、シークレットや変数がないときの案内。登録した名前は対象にしない）
- `.Subhead-description` / `.Box-row > .flex-auto > .text-small.color-fg-subtle`（リポジトリSettings > GitHub Apps（`/settings/installations`）の説明と、各アプリの「Developed by」）
- リポジトリとOrganizationのSettings > Code quality（`/settings/code-quality`）の、冒頭の説明（`p[class*="description__"]` とその中の `<span>`）と、よくある質問の回答（`FAQContent` とその中の `<span>`）
- `p[class*="subtitleText__"]`（リポジトリSettings > カスタムプロパティ（`/settings/custom-properties`）の説明。プロパティの行は対象にしない）
- リポジトリSettings > Rules > Dashboard（`/settings/rules/dashboard`）の、絞り込みの問題の見出し（`[class*="BannerTitle"] > span`）、グラフの説明とボタンのツールチップ（`ChartCardDescriptionText`・`ChartCardActionsContainer`）、件数の見出しと単位（`MetricCard` の `Title`・`TimeSpan`）。グラフの中の文字は対象にしない
- `dialog[id^="vulnerability-"] .Overlay-body` / `dependabot-runner-settings tool-tip`（リポジトリSettings > Advanced Security（`/settings/security_analysis`）。Dependabotの機能を有効にするときの確認と、ランナーの種類の変更ボタンのツールチップ）
- `p.color-fg-muted` / `li.Box-row .text-small.color-fg-muted > span` / `li.Box-row button + [class*="TooltipV2-Tooltip"]`（リポジトリSettings > Rules（`/settings/rules`）。ルールセットが1つもないときの説明、各行のルールと対象の件数、メニューボタンのツールチップ。ルールセット名は対象にしない）
- `.d-flex.my-2 > div.color-fg-muted`（リポジトリSettings > Rules（`/settings/rules`）。プランの制限でルールセットが適用されないことの案内）
- `.Subhead-actions > .color-fg-muted`（リポジトリSettings > Deploy keys（`/settings/keys`）。Organizationが無効にしているときの「Disabled by <Organization名>」。このキーはここでだけ使う）
- リポジトリSettings > Rulesのルールセット作成・編集画面（`/settings/rules/new`・`/settings/rules/<id>`）の、各セクションの見出し直後の説明（`.d-flex:has(> h2) + span.fgColor-muted`）と、ルールセット名の横の状態バッジ（`[class*="RulesetLabel__"]`）。作成画面だけは、ページの見出し（`[class*="RulesetPageHeader__"] .h1-override-shared-component > span`）も対象にする。編集画面では同じ位置にルールセット名が入るため対象にしない
- リポジトリトップ（`/<owner>/<repo>`、`/tree/…`）の固定文言。ページ全体は許可せず、次の要素だけを対象にする。クラス名の形式がログイン中かどうかで変わる（`SidebarSection-module_<hash>_sectionHeading`、`sectionHeading__<hash>`）ため、`content.js` の `moduleClass` でどちらにも一致させる。`Box` や `Button` のような一般的な名前しか残らない要素は、リンク先などの構造でも指定する。ブランチ数・タグ数のリンク（`[class*="OverviewContent-module"] > a[href$="/branches"]`・`…[href$="/tags"]`、`a[class*="prc-Button-ButtonBase"]:is([href$="/branches"], [href$="/tags"])`）、コミット数のリンク（`a.d-lg-flex[href*="/commits/"]`）と狭い画面でのツールチップ、リリース欄の「+ N releases」（`[class*="moreLink"] > a[href$="/releases"]`）、最近pushしたブランチの案内にある「Compare & pull request」ボタン（`[class*="RecentlyTouchedBranches-module"] > [data-component="LinkButton"]`、`[class*="prc-Flash-Flash"] [data-component="LinkButton"][href*="/compare/"]`）、スクリーンリーダー用の見出し（`h2[class*="ScreenReaderHeading-module"]`、`h2.sr-only[class*="userSelectNone__"]`）、ファイル一覧の列見出し（`table[aria-labelledby="folders-and-files"] thead`）、最近pushしたブランチの案内の「had recent pushes 1 minute ago」（`[class*="prc-Flash-Flash"] > div:has(> a[href*="/tree/"])`。プルリクエスト一覧（`/pulls`）にも出る。ブランチ名はリンク先のURLで除外される）、アップロードの案内（`.repo-file-upload-slate h2`）、サイドバーの見出しとAboutの固定リンク（`SidebarSection-module`・`SidebarAbout-module`）、リリース・パッケージ・スポンサー欄の固定文言（`SidebarReleases-module`・`SidebarPackages-module`・`SidebarSponsors-module`）、「Code」メニューの説明（`[class*="CodeDropdownButton"][role="tabpanel"] p`、`[class*="prc-Overlay-Overlay"] > [class*="ActionList__"] p`）。ファイル名、コミットメッセージ、リポジトリの説明、リリース名、ユーザー名は対象に入らない
- リポジトリトップの、右上のボタンのツールチップ（`ul.list-style-none.flex-shrink-0 > li [class*="TooltipV2-Tooltip"]`）、説明などがないときの案内（`SidebarAbout` の `noDescription`）、空のリポジトリに出るセットアップの案内（`[class*="OnboardingPrompts"]` の見出し・説明・ボタン、`QuickSetupBox` の `Title`・`Intro`・`OrSeparator`・ボタン・ツールチップ、`GitCommandsBlock` の `CommandRowHeading`・`ProTip`・ツールチップ）。コマンドとクローン用のURLは対象にしない。「or」は短い単語でほかの文の一部にも一致しうるため、`OrSeparator` の中だけで訳す（`lookupEntry`）
- `[data-testid="branch-info-bar"] > span`（リポジトリトップ（`/<owner>/<repo>`、`/tree/…`）。デフォルトブランチとの差の案内「This branch is 23 commits ahead of main.」と、同じ枠の「Contribute」を開いた中の見出し・説明・ボタン。文全体が辞書のキーに一致したときだけ訳し、ブランチ名は原文のまま残す）
- `[class*="UseActionBanner-module"]` / `[class*="prc-Flash-Flash"]:has(a[href^="/marketplace/actions/"])`（リポジトリトップ（`/<owner>/<repo>`、`/tree/…`）。Marketplaceに公開済みのActionの利用を案内するバナー。固定文言だけを表示する）
- `[class*="miniHeaderInner__"] [class*="TooltipV2-Tooltip"]`（PR詳細画面のみ。上部のミニヘッダーのツールチップ。マージの状態の説明と、パネルを開くボタンの説明。ブランチ名などヘッダー外のツールチップは含めない）
- `[class*="mergePartialContainer__"] p` / `[data-testid="mergebox-border-container"] > div > .d-flex > span.f6` / `[class*="mergePartialContainer__"] > [data-component="Stack"] > span`（PR詳細画面のマージの状態パネル。各セクションの説明（「Merging can be performed automatically.」等）、コマンドラインでのマージの案内、下部の「Still in progress?」「Not planning to merge?」。ベースブランチ名を含むマージ確認文の`<span>`は対象にしない）と、`[class*="ButtonGroup-Item"]` の直下のツールチップ（マージボタンの横の「▼」）
- PRの差分のボタンのツールチップ（`[class*="toolbar__"]`、`#diff-file-tree-filter` と、ファイルの見出し（`[class*="diff-file-header__"]`）の両端）、上部の状態のラベル（`[data-component="StateLabel"]`）、大きな差分を省略したときの説明。PRのタイトル・ブランチ名（リンクの後のツールチップ）と、ファイルのパスが入るツールチップは含めない
- `.member-list-item .text-left.color-fg-muted` / `.member-list-item .Stack.color-fg-muted`（Organizationのメンバー一覧（`/orgs/<org>/people`）。公開範囲、ロール、「Membership via:」。続く枠にはチーム名が入りうるうえ、固定の「direct assignment」と見分けられないので、枠の中は除外する）
- `[class*="prc-ToggleSwitch-StatusTextItem"]`（全画面。切り替えスイッチの横の「On」「Off」）
- `.TimelineItem-body .flex-auto > .f6.Details-content--shown`（以前の形のPR画面。マージの行の「4 checks passed」）
- PRのアーティファクト。アーティファクト名（一覧、見出し、削除の確認の `strong`）と、追加した人のユーザー名（`[class*="Login__"]`）は除外する
  - 概要の一覧の状態（「Current commit」「Outdated」など）と、「Added by …, updated …」（`[class*="Attribution__"]`）、「View all artifacts」。名前と同じリンクに入っているため、固定の語の要素だけをリンクの保護から外す。日付は英語のまま残る
  - 「アーティファクト」タブの、生成元のコミットの説明（`[class*="FileHeaderActions__"]`）、HTMLのプレビューの注意書きと設定、絞り込みで見つからないときの表示、空のときの説明、削除の確認
- 以前の形のPR画面（会話タブ）の固定の語。次の要素を対象にし、ユーザー名・チーム名（`.author`・`.assignee`・`.Link--primary`）、ラベル（`.IssueLabel`）、ブランチ名（`.commit-ref`・`[class*="BranchName"]`）は除外する
  - 履歴の行とコメントの見出し（`.TimelineItem-body`・`.timeline-comment-header` の中で、ユーザー名と同じ段の直下の文字）。`content.js` の `PULL_EVENT_WORDS` にある語と「added 2 commits」だけを訳し、それ以外は辞書にあっても原文のまま残す。force-pushの行など、一覧にない行は英語のまま表示される
  - 見出しの「wants to merge 1 commit into … from …」（`[class*="summaryContainer__"]`）と、レビューの行の「View reviewed changes」
  - コメント欄の案内とヒント（`.CommentBox-placeholder`・`.protip`・行動規範などへの案内）、書式ツールバーのツールチップ（`action-bar tool-tip`）、レビューのスレッドの状態（`review-thread-collapsible .Label`）
  - 右の欄の案内（「None yet」「Still in progress?」、開発・通知の説明）

### ページ単位でスコープを広げている箇所

`nav`/`header`/`button`/`role=...`/`[aria-label]` だけでは拾えない見出し・ラベル・説明文がある画面では、確認済みのページに限定して `h1`〜`h6`/`label`/`a`/`p`/`span` 等を追加で許可している（`content.js` の `EXTRA_SELECTOR` / `EXACT_PATH_EXTRA_SELECTOR` / `PATTERN_EXTRA_SELECTOR` を参照）。特に `p`・`span` タグは、固定の文言が入る場所とユーザー作成コンテンツを除外する条件を確認し、画面ごとに許可している（具体例は前節「確認済みページでの翻訳範囲の拡張」を参照）。

なお、`/branches`・`/tags` も拡張スコープ対象（`h1`〜`h6`/`label`/`a`/`strong` を許可）。ブランチ名・タグ名は `/tree/`・`/releases/tag/` へのリンクのURLパターンで引き続き保護される。

`/sponsors/<user>/dashboard` 配下（GitHub Sponsors ダッシュボード）も拡張スコープ対象（`h1`〜`h6`/`label`/`a`/`p`/`[data-component="FormControl.Caption"]` のほか、概要のカードと「次のステップ」、ダイアログの件数とエラー、目標とティアの説明、スポンサー一覧の表の見出し、アクティビティの各行などを許可）。ユーザーコンテンツは、`featured-work` 要素自体（見出し・説明文・「Edit featured work」ボタン等の固定UIも含む）ではなく実際にユーザーが用意した部分だけを除外して保護する: `featured-work .js-sponsors-sortable-list`（表示中の注目リポジトリカード）、`#edit-sponsors-featured-work [class*="pinned-item-name"]`（リポジトリ選択候補の名前）、`#edit-featured-sponsorships-dialog [class*="ActionListItem"]`（スポンサー選択ダイアログの候補）、`.breadcrumb-item-selected`・`h2.Truncate-text`（アカウント名）、`.sponsor-cell a`・`.TimelineItem-body a:not(.Link--inTextBlock)`（一覧とアクティビティのスポンサー名）。ティアの特典の例は `.markdown-body` の中にあり、自分のティアの説明と同じ形なので翻訳しない。「identity」「Start」「one-time」などの短い語は、このダッシュボードの中だけで翻訳する（`SPONSORS_DASHBOARD_WORDS`）。

画面ごとの対象・除外は、URLの末尾の `/` を除いたパス（`currentPath()`）で判定する。GitHubは末尾に `/` が付いていても同じ画面を表示するため、`location.pathname` を直接使わない。個人設定のトップ（`/settings`）は、転送されずに公開プロフィールの設定（`/settings/profile`）と同じ画面を表示するので、`currentPath()` が `/settings/profile` を返す。リンク先で名前かどうかを判定するときも、`trimTrailingSlash()` で末尾の `/` を除く。
