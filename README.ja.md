# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHubの英語UIを、ローカル辞書を使って日本語・簡体字中国語・繁体字中国語・スペイン語・ドイツ語・ブラジルポルトガル語・韓国語・フランス語・ロシア語・ウクライナ語に翻訳するブラウザ拡張機能です（Chrome / Edge / Firefox対応）。
外部の翻訳APIやクラウドサービスには一切依存せず、すべてブラウザ内で完結します。

![日本語翻訳結果](docs/images/screenshot-ja.png)

<details>
<summary>スクリーンショット（10言語）</summary>

先頭は翻訳前のGitHubの英語UI、その下が各言語の翻訳結果です。

![10言語の翻訳結果](docs/images/languages.png)

</details>

## 特徴

- 翻訳は完全ローカルで動作し、ページ内容や設定を外部サービスへ送信しない
- README・Issue・コメント・コードブロックなど、ユーザーが作成したコンテンツ領域を避けつつ、ナビゲーションやボタンなどの固定UI文言のみを翻訳するよう設計
- 翻訳のON/OFFをワンクリックで切り替え可能
- グローバルヘッダーはGitHubのReact hydration完了を待ってから翻訳し、グローバル検索と競合する可能性を低減する（ポップアップでOFFにも切り替え可能）

## ドキュメント

- [翻訳対象の範囲](docs/translation-scope.ja.md)（[English](docs/translation-scope.md)）

## 制限事項

- 現在対応している言語は日本語・簡体字中国語・繁体字中国語・スペイン語・ドイツ語・ブラジルポルトガル語・韓国語・フランス語・ロシア語・ウクライナ語です。今後も対応範囲が整い次第、ほかの言語を追加する予定です
- GitHub が `<relative-time>` で表示する日付や相対時刻は、選択した言語で表示されます。時刻の前後にある `opened` などの語や、`3 commits` のように件数を含む文言は英語のまま残ることがあります。ユーザー名などのユーザー作成コンテンツも対象外です。詳しくは[翻訳対象の範囲](docs/translation-scope.ja.md)を参照してください
- `github.com` 上の GitHub Enterprise Cloud に対応しています。データレジデンシーを利用している場合は、オプション画面の「GitHub Enterprise」タブで企業のホスト名（例: `octo.ghe.com`）を1件ずつ追加し、アクセスを許可してください。GitHub Enterprise Server には対応していません
  - アドレスバーから HTTPS URL（例: `https://octo.ghe.com/orgs/x`）を貼り付けることもできます。許可はサイト全体に適用されます
  - Firefox のアドオンマネージャーで `*.ghe.com` へのアクセスを許可する必要はありません。一括許可が有効な場合は、「GitHub Enterprise」タブで取り消してからサイトを追加してください
- Chrome・Edge・Firefoxで動作確認済みです。その他のChromium系ブラウザも動くと思われますが、明示的な検証はしていません

## インストール方法

### Chrome

Chrome 121以降が必要です。

[Chrome ウェブストア](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)からインストールしてください。

社内端末など、Chrome ウェブストアを利用できない環境では、以下の手順で手動インストールできます。

1. [最新リリース](https://github.com/nobuo-miura/github-ui-translator/releases/latest)から、名前が `-chromium.zip` で終わるファイルをダウンロードして展開する
2. Chromeで `chrome://extensions` を開き、右上の「デベロッパーモード」をONにする
3. 「パッケージ化されていない拡張機能を読み込む」をクリックし、展開したフォルダを選択する

手動でインストールした拡張機能は自動更新されません。新しいバージョンが公開されたら、同じ手順で入れ替えてください。組織のポリシーによってデベロッパーモードや手動インストールも禁止されている場合は、管理者に確認してください。

### Edge

[Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)からインストールしてください。

### Firefox

Firefox 142以降が必要です。

[Firefox Add-ons](https://addons.mozilla.org/firefox/addon/github-ui-translator/)からインストールしてください。

インストール後、GitHubのページ（`https://github.com/...`）を開くと、対応するUI文言が選択中の言語へ自動的に翻訳されます。

### 開発用（リポジトリから直接読み込む）

辞書のカスタマイズや開発に参加する場合は、リポジトリをクローンして読み込みます。

```
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge**: Chromeでは`chrome://extensions`、Edgeでは`edge://extensions`を開く →「デベロッパーモード」ON →「パッケージ化されていない拡張機能を読み込む」でクローンしたフォルダ（`manifest.json`があるフォルダ）を選択
- **Firefox**: `about:debugging#/runtime/this-firefox` →「一時的なアドオンを読み込む…」でリポジトリ内の `manifest.json` を選択（一時的なアドオンはFirefoxを再起動すると消えるため、セッションごとに読み込み直す必要があります）

## 使い方

- ツールバーの拡張機能アイコンをクリックすると、翻訳のON/OFFトグル、言語選択、グローバルヘッダー翻訳の設定が表示される（現時点では日本語・簡体字中国語・繁体字中国語・スペイン語・ドイツ語・ブラジルポルトガル語・韓国語・フランス語・ロシア語・ウクライナ語に対応）
- 言語を選ぶまでは、ブラウザの表示言語に合わせた言語で翻訳する（対応する辞書がない場合は、言語を選ぶまで翻訳しない）。言語選択で「自動」を選ぶと、この動作に戻せる
- グローバルヘッダー翻訳は既定でON。GitHubのReact hydration完了後にのみ翻訳するため通常はグローバル検索と競合しないが、万一検索画面が開かない場合はOFFにできる
- トグル、言語、グローバルヘッダー翻訳の設定を変更すると、開いているGitHubのタブが自動的に再読み込みされ、設定が反映される
- ページを開いた直後に英語が一瞬見えるのを防ぐため、最初の翻訳が終わるまで（最長0.8秒）ページを隠す。表示が遅く感じる場合は「英語のちらつきを軽減」をOFFにできる。変更は次にページを開いたときから反映される
- 拡張機能の更新前から開いていたGitHubのタブは、自動で再読み込みされないことがある。設定が反映されない場合は、タブを手動で再読み込みする
- Popup下部にはこのリポジトリへのリンクがある
- 拡張機能のオプション画面（Chromeは`chrome://extensions`、Edgeは`edge://extensions`の詳細から、Firefoxは`about:addons`から開く）で、同梱している辞書の情報とバージョンを確認できる

### 翻訳しないページ

- Popupの「このページを翻訳しない」をONにすると、表示中のページを翻訳しない。「このリポジトリを翻訳しない」をONにすると、そのリポジトリのすべてのページ（イシュー、プルリクエスト、コードなど）を翻訳しない
- 除外はホストごとに保存し、ページはURLのパスで判定する。`?tab=...` などのクエリや `#` 以降の違いは区別しない
- 切り替えたタブにはすぐに反映される（翻訳しない設定にすると再読み込みされる）。ほかに開いているGitHubのタブは、書きかけの内容が消えないよう再読み込みせず、次にページを移動したときに反映される。設定を解除した場合は、開いているタブでもすぐに翻訳が始まる
- 翻訳しないページとリポジトリは、オプション画面の「翻訳しないページ」で一覧でき、削除すると再び翻訳される

### 自分の訳（ユーザー辞書）

![オプション画面の自分の訳](docs/images/user-dictionary-ja.png)

- GitHub上の翻訳された文字をAlt+クリック（MacではOption+クリック）すると編集ダイアログが開き、訳の変更、「英語のまま表示する（訳さない）」、同梱の訳に戻す、を選べる。保存するとそのタブが再読み込みされ、ほかに開いているGitHubのタブには再読み込みしたときに反映される。Popupでこの機能をOFFにできる
- オプション画面（Popupの「自分の訳を管理」からも開ける）では、選択した言語の同梱辞書の全項目を一覧でき、検索・編集・「編集済みのみ」の表示・リセットができる
- 上書きできるのは同梱辞書の既存の項目だけで、新しい項目は追加できない。自分の訳はこの端末（`storage.local`）にのみ保存される。バックアップや別のブラウザへの移行には、オプション画面のエクスポート／インポートを使う
- 「3 comments」の訳を編集すると、原文には `{count} comments` と表示される。訳文に `{count}` を残して保存すると、同じキーに一致するほかの件数にも反映される。`<a>{user}</a>` のような名前のリンクはそのまま残す
- 「GitHubで改善を提案」を選ぶと、提案内容を入力済みにした翻訳リクエストのフォームを開く（1件ずつ、または選んだ最大20件をまとめて）。提案内容はページのURLに含まれるため、フォームを開いた時点でGitHubへ送られる。Issueが作成・公開されるのは、内容を確認して自分で送信したときだけ。トークンは不要で、閲覧中のページのURLは含めない

## 辞書のカスタマイズ

変更したい言語の辞書ファイル（例: `dictionaries/ja.json`、`dictionaries/zh-CN.json`、`dictionaries/zh-TW.json`、`dictionaries/es.json`、`dictionaries/de.json`、`dictionaries/pt-BR.json`、`dictionaries/ko.json`、`dictionaries/fr.json`、`dictionaries/ru.json`、`dictionaries/uk.json`）を直接編集することで、翻訳される文言を追加・変更できます。
エントリはGitHubの画面（リポジトリナビゲーション、リポジトリSettings、Organization Settingsなど）ごとにセクション分けされており、各セクションの先頭に `// ====` というコメント行を入れています。どの文言がどの画面のものか一目で分かり、GitHub側のUI変更にも気付きやすくなっています。

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== リポジトリナビゲーション ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== Discussion詳細画面 ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- このファイルは`//`行コメント付きのJSON（JSONC形式）です。行全体がコメントである場合のみ対応しており、値の後ろに続けて書くコメントには対応していません。標準の`JSON.parse`/`fetch().json()`はコメントを解釈できないため、拡張機能側でコメント行を除去してから読み込んでいます
- まず、空白を整理した原文と完全一致するキーを探します。表示テキストと、`aria-label`・`placeholder`・ボタンの `value`・`data-disable-with`・`data-confirm` などの属性値は、照合前に前後の空白を取り除き、改行を含む連続した空白を半角スペース1つにまとめます。辞書のキー自体に前後の空白を含めることはできません
- 一致しない場合は、空白をまとめる前の原文全体を変数入りのキーと照合します。固定部分のスペースは改行や連続した空白にも一致します。`{category}` に入るカテゴリ名の連続した空白や全角スペースはそのまま残ります
- 編集後は拡張機能を再読み込みしてください（Chromeは`chrome://extensions`、Edgeは`edge://extensions`、Firefoxは`about:debugging`から）

### 新しい言語を追加する場合

1. 同じ形式で`dictionaries/<言語コード>.json`（例: `dictionaries/en.json`）を追加する
2. `languages.json`に`{ "code": "<言語コード>", "name": "<表示名>" }`を追加する。Popupとオプション画面はこの共通一覧を読み込む。`shared.js`の`BUNDLED_LANGUAGES`にも、同じ順で言語コードを追加する
3. `node scripts/validate.mjs`を実行し、辞書形式、重複キー、変数とインラインタグ、メタデータ、同梱辞書間のキー一致、自己マッピング、翻訳連鎖、収束しないサイクルを確認する

Popup、オプション画面、拡張機能の名前・説明は、GitHub翻訳用辞書とは別にブラウザ拡張標準の`_locales`で多言語化しています。拡張機能自身のUIにも新しい言語を追加する場合は、`_locales/en/messages.json`と同じメッセージキーを持つ`_locales/<言語コード>/messages.json`も追加してください。

## ディレクトリ構成

```
github-ui-translator/
├─ manifest.json
├─ shared.js        … 辞書検索・言語一覧・拡張機能のUIのローカライズ
├─ languages.json   … 同梱するGitHub翻訳言語の一覧
├─ background.js    … Enterprise の権限管理・翻訳スクリプトの登録・辞書の読み込み
├─ cloak.js/css     … 翻訳が終わるまでページを隠し、英語のちらつきを防ぐ処理
├─ content.js       … 翻訳エンジン本体（許可リスト方式でDOMを走査）
├─ popup.html/js    … ツールバーのON/OFFトグル
├─ options.html/js  … ユーザー辞書・除外設定・Enterpriseの設定
├─ _locales/        … Popup・設定・拡張機能メタデータの翻訳
├─ dictionaries/
│  ├─ ja.json       … 日本語辞書
│  ├─ zh-CN.json    … 簡体字中国語辞書
│  ├─ zh-TW.json    … 繁体字中国語辞書
│  ├─ es.json       … スペイン語辞書
│  ├─ de.json       … ドイツ語辞書
│  ├─ pt-BR.json    … ブラジルポルトガル語辞書
│  ├─ ko.json       … 韓国語辞書
│  ├─ fr.json       … フランス語辞書
│  ├─ ru.json       … ロシア語辞書
│  └─ uk.json       … ウクライナ語辞書
├─ docs/
│  ├─ translation-scope.md     … 英語版
│  └─ translation-scope.ja.md  … 日本語版
├─ scripts/
│  ├─ contributors.mjs   … 翻訳協力者の確認
│  ├─ inline-text.mjs    … インラインタグ前後のテキストの検証
│  ├─ manifest-for.mjs   … ブラウザ別のマニフェスト生成
│  ├─ validate.mjs       … 辞書・ローカライズの検証
│  └─ variables.mjs      … 辞書の変数の検証
├─ test/            … 自動テスト
└─ icons/
```

## コントリビュート

翻訳の改善や不具合の報告を歓迎します。特に、各言語のネイティブの方による、より自然な訳への修正はとても助かります。

- 訳の改善や、まだ訳されていない文言の提案は [翻訳リクエスト](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml) からお願いします。英語でも母国語でも書けます
- 翻訳された文字をAlt+クリック（MacではOption+クリック）すると、英語の原文を確認できます。そのまま「GitHubで改善を提案」を選ぶと、原文を入力済みの翻訳リクエストを開けます
- 不具合の報告や機能の要望は [Issue](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose) からお願いします
- プルリクエストを送る前に [コントリビューションガイド](.github/CONTRIBUTING.ja.md)をお読みください

### 翻訳の協力者

各言語の翻訳に協力してくださった方々です。ありがとうございます。

| 言語 | 協力者 |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## ライセンス

[MIT License](./LICENSE)
