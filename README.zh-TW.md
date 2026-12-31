# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHub UI Translator 是一款適用於 Chrome、Edge 和 Firefox 的瀏覽器擴充功能。它使用本機字典，將 GitHub 的英文介面翻譯成日語、簡體中文、繁體中文、西班牙語、德語、巴西葡萄牙語、韓語、法語、俄語或烏克蘭語。
本擴充功能不依賴外部翻譯 API 或雲端服務；所有翻譯均在瀏覽器內完成。

![繁體中文翻譯效果](docs/images/screenshot-zh-TW.png)

<details>
<summary>10 種語言的截圖</summary>

最上方是 GitHub 原始的英文介面，下方依序展示各語言的翻譯效果。

![10 種語言的翻譯效果](docs/images/languages.png)

</details>

## 功能特點

- 所有翻譯均在本機完成，不會將頁面內容或設定傳送到外部服務
- 僅翻譯導覽項、按鈕等 GitHub 固定介面文字，並避開 README、Issue、留言和程式碼區塊等使用者建立的內容區域
- 可在擴充功能彈出視窗中一鍵開啟或關閉翻譯
- 等待 GitHub 的 React hydration 完成後再翻譯全域頁首，以降低影響全域搜尋的風險；也可以在彈出視窗中關閉此功能

## 文件

- [翻譯範圍（English）](docs/translation-scope.md)（[日本語](docs/translation-scope.ja.md)）

## 限制

- 目前支援日語、簡體中文、繁體中文、西班牙語、德語、巴西葡萄牙語、韓語、法語、俄語和烏克蘭語。隨著翻譯覆蓋範圍逐步完善，今後還會增加其他語言。
- GitHub 透過 `<relative-time>` 顯示的日期和相對時間會使用所選語言。時間前後的詞語（如 `opened`）和包含數量的文字（如 `3 commits`）仍可能顯示為英文。使用者名稱等使用者建立的內容也不在翻譯範圍內。詳情請參閱[翻譯範圍](docs/translation-scope.md)。
- 支援 `github.com` 上的 GitHub Enterprise Cloud。若使用資料落地，請在選項頁面的「GitHub Enterprise」分頁中逐一新增企業主機名稱（例如 `octo.ghe.com`）並允許存取。不支援 GitHub Enterprise Server。
  - 也可以直接貼上網址列中的 HTTPS 網址（例如 `https://octo.ghe.com/orgs/x`）。授權範圍涵蓋整個網站。
  - 不需要在 Firefox 附加元件管理員中允許存取 `*.ghe.com`。如果已授予此權限，請先在「GitHub Enterprise」分頁中撤銷該權限，再新增網站。
- 已在 Chrome、Edge 和 Firefox 上完成測試。其他基於 Chromium 的瀏覽器可能也能正常使用，但尚未進行明確測試。

## 安裝

### Chrome

需要 Chrome 121 或更高版本。

請從 [Chrome 線上應用程式商店](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)安裝 GitHub UI Translator。

如果所在環境無法使用 Chrome 線上應用程式商店（例如由公司管理的裝置），可以手動安裝：

1. 從[最新版本](https://github.com/nobuo-miura/github-ui-translator/releases/latest)下載名稱以 `-chromium.zip` 結尾的檔案並解壓。
2. 在 Chrome 中開啟 `chrome://extensions`，然後啟用「開發者模式」。
3. 點選「載入未封裝項目」，並選擇解壓後的資料夾。

手動安裝的擴充功能不會自動更新。釋出新版本後，請重複上述步驟進行更新。組織策略也可能禁止開發者模式或手動安裝擴充功能；遇到這種情況時，請聯絡管理員。

### Edge

請從 [Microsoft Edge 附加元件](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)安裝 GitHub UI Translator。

### Firefox

需要 Firefox 142 或更高版本。

請從 [Firefox 附加元件](https://addons.mozilla.org/firefox/addon/github-ui-translator/)安裝 GitHub UI Translator。

安裝後，開啟 `https://github.com/...` 等 GitHub 頁面，支援的介面文字便會自動翻譯成目前選擇的語言。

### 開發安裝（直接從儲存庫載入）

如果要自訂字典或參與開發，請複製儲存庫並直接載入擴充功能。

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge**：在 Chrome 中開啟 `chrome://extensions`，或在 Edge 中開啟 `edge://extensions`，啟用開發者模式，點選「載入未封裝項目」，然後選擇包含 `manifest.json` 的複製目錄。
- **Firefox**：開啟 `about:debugging#/runtime/this-firefox`，點選「暫時載入附加元件…」，然後選擇儲存庫中的 `manifest.json`。暫時附加元件會在 Firefox 重啟後被移除，因此每次工作階段都需要重新載入。

## 使用方法

- 點選工具列中的擴充功能圖示，可以開啟翻譯開關和語言選擇器。目前內建日語、簡體中文、繁體中文、西班牙語、德語、巴西葡萄牙語、韓語、法語、俄語和烏克蘭語；新增字典後，下拉式清單也可繼續擴充。
- 在選擇語言之前，擴充功能會按瀏覽器的顯示語言進行翻譯；如果沒有對應的字典，則在你選擇語言之前不進行翻譯。在語言選擇器中選擇「自動」即可恢復此行為。
- 更改翻譯開關或語言後，已開啟的 GitHub 分頁會重新載入，以套用新設定。
- 彈出視窗還可設定是否翻譯全域頁首，並提供本儲存庫的連結。修改此選項也會重新載入已開啟的 GitHub 分頁。全域頁首翻譯預設開啟，並會等待 GitHub 的 React hydration 完成；如果全域搜尋無法開啟，可關閉此選項。
- 為避免英文一閃而過，頁面會在首次翻譯完成前保持隱藏（最長 0.8 秒）。如果覺得頁面顯示變慢，可在彈出視窗中關閉「減少英文閃現」。變更會在下次開啟頁面時生效。
- 擴充功能更新前已開啟的 GitHub 分頁可能不會自動重新載入。如果設定沒有生效，請手動重新載入分頁。
- 在擴充功能選項頁面中，可以檢視內建字典資訊和擴充功能版本。Chrome 使用 `chrome://extensions`，Edge 使用 `edge://extensions`，Firefox 使用 `about:addons`。

### 不翻譯的頁面

- 在彈出視窗中開啟「不翻譯此頁面」，即可不再翻譯目前的頁面。開啟「不翻譯此儲存庫」，則該儲存庫的所有頁面（Issue、Pull Request、程式碼等）都不再翻譯。
- 排除設定依主機分別儲存。頁面依 URL 路徑區分，`?tab=...` 等查詢參數和 `#` 之後的內容不作區分。
- 變更設定的分頁會立即生效（設為不翻譯時會重新載入）。其他已開啟的 GitHub 分頁不會重新載入，以免遺失正在輸入的內容；會在下次切換頁面時生效。取消設定後，已開啟的分頁會立即開始翻譯。
- 在選項頁面的「不翻譯的頁面」中可以檢視不翻譯的頁面和儲存庫，刪除後將重新翻譯。

### 我的譯文（使用者字典）

![選項頁面中的我的譯文](docs/images/user-dictionary-zh-TW.png)

- 在 GitHub 上按住 Alt（Mac 上為 Option）並點擊已翻譯的文字，即可開啟編輯器。可以修改譯文、選擇「以英文顯示（不翻譯）」或還原為內建譯文。儲存後，目前分頁會重新載入；其他已開啟的 GitHub 分頁在重新載入後套用變更。可以在彈出視窗中關閉此功能。
- 選項頁面（也可透過彈出視窗中的「管理我的譯文」開啟）會列出所選語言的全部內建項目，可以搜尋、編輯、僅顯示已編輯項目以及重設。
- 我的譯文只能覆寫內建字典中已有的項目，不能新增項目。譯文僅儲存在此裝置上（`storage.local`）。如需備份或移轉到其他瀏覽器，請使用選項頁面的匯出／匯入功能。
- 編輯「3 comments」的譯文時，編輯器會將原文顯示為 `{count} comments`。請在譯文中保留 `{count}`。只要符合這個鍵，不同的留言數都會使用修改後的譯文。請原樣保留 `<a>{user}</a>` 這類只包含名稱的連結。
- 選擇「在 GitHub 上提出建議」會開啟本儲存庫的翻譯請求表單，並預先填好你的建議（可逐筆提交，或一次提交最多 20 筆所選項目）。建議內容包含在頁面 URL 中，因此開啟表單時就會傳送到 GitHub。只有在你檢查並親自提交表單後，才會建立並公開 Issue。不需要權杖，也不會包含你正在瀏覽的頁面 URL。

## 自訂字典

直接編輯目標語言的字典檔案即可新增或修改翻譯，例如 `dictionaries/ja.json`、`dictionaries/zh-CN.json`、`dictionaries/zh-TW.json`、`dictionaries/es.json`、`dictionaries/de.json`、`dictionaries/pt-BR.json`、`dictionaries/ko.json`、`dictionaries/fr.json`、`dictionaries/ru.json` 或 `dictionaries/uk.json`。
詞條按 GitHub 頁面分組（如儲存庫導覽、儲存庫設定和組織設定），每個分組前都有一行 `// ====` 註解，方便快速確認詞條所屬頁面，並及時發現 GitHub 介面文字的變化。

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== 儲存庫導覽 ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== 討論詳細資料 ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- 字典檔案採用帶有 `//` 行註解的 JSON（類似 JSONC）。僅支援整行註解，不支援在值後新增行尾註解。標準的 `JSON.parse` 和 `fetch().json()` 無法解析註解，因此擴充功能會先移除註解行再解析檔案。
- 擴充功能會先整理空白，再尋找與原文完全相符的鍵。比對前，擴充功能會移除開頭和結尾的空白，並將包含換行符號在內的連續空白合併為一個空格。此規則適用於可見文字和 `aria-label`、`placeholder`、按鈕的 `value`、`data-disable-with`、`data-confirm` 等屬性值。字典的鍵本身不得包含首尾空白。
- 若沒有完全相符的鍵，擴充功能會用整理空白前的整段原文比對含有變數的鍵。固定部分的一個空格也能比對換行符號和連續空白。分類名稱（`{category}`）中的連續空格和全形空格會原樣保留。
- 編輯字典後，請重新載入擴充功能：Chrome 使用 `chrome://extensions`，Edge 使用 `edge://extensions`，Firefox 使用 `about:debugging`。

### 新增語言

1. 按照相同格式新增 `dictionaries/<code>.json`（例如 `dictionaries/en.json`）。
2. 將 `{ "code": "<code>", "name": "<display name>" }` 新增到 `languages.json`。彈出視窗和選項頁面都會讀取此共用清單。另外，請依相同順序將語言代碼新增到 `shared.js` 的 `BUNDLED_LANGUAGES`。
3. 執行 `node scripts/validate.mjs`，檢查字典格式、重複鍵、變數和行內標籤、中繼資料、內建字典之間的鍵一致性、自我對應、翻譯鏈以及不收斂的迴圈。

彈出視窗、選項頁面以及擴充功能中繼資料使用瀏覽器擴充功能的 `_locales` 機制，與 GitHub 翻譯字典相互獨立。如果還要為擴充功能自身的介面新增語言，請建立 `_locales/<code>/messages.json`，並確保其訊息鍵與 `_locales/en/messages.json` 一致。

## 專案結構

```text
github-ui-translator/
├─ manifest.json
├─ shared.js        # 字典查詢、語言清單和擴充功能介面在地化
├─ languages.json   # 內建的 GitHub 翻譯語言
├─ background.js    # 管理 Enterprise 權限、註冊內容指令碼及載入字典
├─ cloak.js/css     # 在翻譯完成前隱藏頁面，避免英文一閃而過
├─ content.js       # 使用允許清單掃描 DOM 的翻譯引擎
├─ popup.html/js    # 帶有翻譯開關的工具列彈出視窗
├─ options.html/js  # 使用者字典、排除項目和 Enterprise 設定
├─ _locales/        # 在地化的彈出視窗、選項頁面和擴充功能中繼資料訊息
├─ dictionaries/
│  ├─ ja.json       # 日語字典
│  ├─ zh-CN.json    # 簡體中文字典
│  ├─ zh-TW.json    # 繁體中文字典
│  ├─ es.json       # 西班牙語字典
│  ├─ de.json       # 德語字典
│  ├─ pt-BR.json    # 巴西葡萄牙語字典
│  ├─ ko.json       # 韓語字典
│  ├─ fr.json       # 法語字典
│  ├─ ru.json       # 俄語字典
│  └─ uk.json       # 烏克蘭語字典
├─ docs/
│  ├─ translation-scope.md     # 英文版
│  └─ translation-scope.ja.md  # 日文版
├─ scripts/
│  ├─ contributors.mjs   # 檢查翻譯貢獻者資訊
│  ├─ inline-text.mjs    # 檢查行內標籤前後的文字位置
│  ├─ manifest-for.mjs   # 依瀏覽器產生資訊清單
│  ├─ validate.mjs       # 字典和在地化驗證
│  └─ variables.mjs      # 檢查字典變數
├─ test/            # 自動化測試
└─ icons/
```

## 參與貢獻

歡迎改進翻譯和報告問題。特別歡迎各語言的母語者幫助修改譯文，使其更加自然。

- 如需改進譯文或補充缺失的翻譯，請提交[翻譯請求](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml)，可以使用英文或中文填寫
- 按住 Alt（Mac 上為 Option）並點擊已翻譯的文字，即可檢視英文原文；再選擇「在 GitHub 上提出建議」，會開啟已填好原文的翻譯請求
- 如需報告問題或提出功能建議，請提交 [Issue](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose)
- 提交 Pull Request 之前，請先閱讀[貢獻指南](.github/CONTRIBUTING.zh-TW.md)

### 翻譯貢獻者

感謝所有協助翻譯的貢獻者。

| 語言 | 貢獻者 |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## 授權條款

[MIT 授權條款](./LICENSE)
