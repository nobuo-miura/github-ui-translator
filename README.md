# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHub UI Translator is a browser extension for Chrome, Edge, and Firefox that translates GitHub's English UI into Japanese, Simplified Chinese, Traditional Chinese, Spanish, German, Brazilian Portuguese, Korean, French, Russian, or Ukrainian using a local dictionary.
It does not rely on external translation APIs or cloud services; all translation runs locally in the browser.

![Translation result for Japanese](docs/images/screenshot-ja.png)

<details>
<summary>Screenshots (10 languages)</summary>

The first row is GitHub's original English UI; each row below shows the translation for one language.

![Translation results for 10 languages](docs/images/languages.png)

</details>

## Features

- Performs all translation locally without sending page content or settings to external services
- Translates fixed GitHub UI text such as navigation items and buttons while avoiding user-created content areas such as READMEs, issues, comments, and code blocks
- Lets you turn translation on or off from the extension popup
- Translates the global header after GitHub's React hydration completes to reduce the risk of interfering with the global search; this can be turned off from the popup

## Documentation

- [Translation scope](docs/translation-scope.md) ([Japanese](docs/translation-scope.ja.md))

## Limitations

- Japanese, Simplified Chinese, Traditional Chinese, Spanish, German, Brazilian Portuguese, Korean, French, Russian, and Ukrainian are currently supported. Additional languages are planned as coverage expands.
- Dates and relative times displayed by GitHub’s `<relative-time>` element use the selected language. Surrounding words such as `opened` and counts such as `3 commits` may remain in English. User-created content such as user names is also excluded. See [Translation scope](docs/translation-scope.md) for details.
- GitHub Enterprise Cloud on `github.com` is supported. For data residency, add each enterprise host (e.g. `octo.ghe.com`) on the "GitHub Enterprise" tab of the options page and allow access. GitHub Enterprise Server is not supported.
  - You can also paste an HTTPS URL from the address bar (e.g. `https://octo.ghe.com/orgs/x`). Access applies to the entire site.
  - You don’t need to grant access to `*.ghe.com` in the Firefox Add-ons Manager. If you’ve already granted it, remove that permission on the "GitHub Enterprise" tab before adding sites.
- Tested on Chrome, Edge, and Firefox. Other Chromium-based browsers should also work but have not been explicitly tested.

## Installation

### Chrome

Chrome 121 or later is required.

Install [GitHub UI Translator from the Chrome Web Store](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk).

If the Chrome Web Store is unavailable in your environment, such as on a company-managed device:

1. Download the file ending in `-chromium.zip` from the [latest release](https://github.com/nobuo-miura/github-ui-translator/releases/latest) and extract it.
2. Open `chrome://extensions` in Chrome and turn on Developer mode.
3. Click "Load unpacked" and select the extracted folder.

Extensions installed manually do not update automatically. Repeat these steps when a new version is released. Your organization may also block Developer mode or manually installed extensions; in that case, contact your administrator.

### Edge

Install [GitHub UI Translator from Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj).

### Firefox

Firefox 142 or later is required.

Install [GitHub UI Translator from Firefox Add-ons](https://addons.mozilla.org/firefox/addon/github-ui-translator/).

After installation, open a GitHub page such as `https://github.com/...` and supported UI text will be translated automatically.

### Development install (load from the repository)

To customize the dictionary or contribute, clone the repository and load it directly.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge**: open `chrome://extensions` in Chrome or `edge://extensions` in Edge, turn on Developer mode, click "Load unpacked", and select the cloned folder (the one that contains `manifest.json`).
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on…", and select `manifest.json` inside the repository. A temporary add-on is removed when Firefox restarts, so it needs to be reloaded each session.

## Usage

- Click the extension icon in the toolbar to open the on/off toggle and the language selector. Japanese, Simplified Chinese, Traditional Chinese, Spanish, German, Brazilian Portuguese, Korean, French, Russian, and Ukrainian are bundled today; the dropdown is ready for additional languages once more dictionaries are added.
- Until you pick a language, the extension follows your browser's display language. If there is no dictionary for it, nothing is translated until you pick a language. Choose "Auto" in the selector to return to this behavior.
- Changing the toggle or the language reloads open GitHub tabs so the new setting takes effect.
- The popup also lets you select whether to translate the global header and has a link to this repository. Changing this option reloads open GitHub tabs. Global header translation is on by default and waits for GitHub's React hydration to finish before translating; turn it off if the global search ever fails to open.
- To prevent a flash of English, the page stays hidden until the first translation finishes (0.8 seconds at most). If pages feel slow to appear, turn off "Reduce the flash of English" in the popup. The change applies the next time you open a page.
- Tabs that were already open before the extension was updated may not reload automatically. If a setting does not take effect, reload the tab manually.
- Open the extension options page (`chrome://extensions` on Chrome, `edge://extensions` on Edge, or `about:addons` on Firefox) to view the bundled dictionary information and extension version.

### Pages not translated

- Turn on "Don't translate this page" in the popup to stop translating the current page. Turn on "Don't translate this repository" to stop translating every page of that repository (issues, pull requests, code, and so on).
- Exclusions are saved separately for each host. Pages are matched by their URL path. Query strings such as `?tab=...` and anything after `#` are ignored.
- The tab where you change the setting applies it right away (it reloads when you stop translating). Other open GitHub tabs do not reload, so you don't lose anything you are typing; they apply the change the next time you move to another page. When you turn the setting off, open tabs start translating right away.
- The options page lists the pages and repositories you excluded under "Pages not translated". Remove one to translate it again.

### Your own translations (user dictionary)

![Your translations on the options page](docs/images/user-dictionary-en.png)

- Alt+click (Option+click on Mac) translated text on GitHub to open an editor. You can change the translation, choose "Show in English (do not translate)", or reset it to the bundled translation. Saving reloads the current tab; other open GitHub tabs show the change after you reload them. This can be turned off in the popup.
- The options page (also opened from "Manage your translations" in the popup) lists every bundled string for the selected language. You can search, edit, show only edited strings, and reset them.
- Your translations override only existing bundled strings; they cannot add new strings. They are saved only on this device (`storage.local`). Use Export / Import on the options page to back them up or move them to another browser.
- When you edit the translation of `3 comments`, the editor shows `{count} comments` as the source. Keep `{count}` in the translation. Your edit applies to every count that matches this key. Leave links containing just a name, such as `<a>{user}</a>`, unchanged.
- "Suggest on GitHub" opens this repository's translation request form with your suggestion filled in, one string at a time or up to 20 selected strings at once. Your suggestion is included in the page's URL, so it is sent to GitHub when the form opens. No issue is created or made public until you review the form and submit it yourself. No token is needed, and the URL of the page you were viewing is not included.

## Customizing the Dictionary

You can add or change translations by editing the dictionary file for the language you want to change directly (e.g. `dictionaries/ja.json`, `dictionaries/zh-CN.json`, `dictionaries/zh-TW.json`, `dictionaries/es.json`, `dictionaries/de.json`, `dictionaries/pt-BR.json`, `dictionaries/ko.json`, `dictionaries/fr.json`, `dictionaries/ru.json`, `dictionaries/uk.json`).
Entries are grouped into sections by GitHub screen (repository navigation, repository Settings, organization Settings, etc.), each preceded by a `// ====` comment line, so you can tell at a glance which screen an entry belongs to and quickly spot when GitHub's UI text changes.

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== Repository navigation ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== Discussion details ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- The file is JSON with `//` line comments (JSONC-style). Only whole-line comments are supported — trailing comments after a value on the same line are not. The extension strips comment lines before parsing, since standard `JSON.parse`/`fetch().json()` do not support comments.
- The extension first looks for an exact match after normalizing whitespace. For both visible text and attribute values such as `aria-label`, `placeholder`, button `value`, `data-disable-with`, and `data-confirm`, the extension trims leading and trailing whitespace and collapses runs of whitespace, including line breaks, to a single space before matching. Dictionary keys themselves must not contain leading or trailing whitespace.
- If there is no exact match, the extension matches the entire original text against keys with variables. A space in the fixed text also matches line breaks and runs of whitespace. Repeated spaces and ideographic spaces in a `{category}` name are preserved.
- After editing the dictionary, reload the extension (`chrome://extensions` on Chrome, `edge://extensions` on Edge, or `about:debugging` on Firefox).

### Adding a new language

1. Add `dictionaries/<code>.json` (e.g. `dictionaries/en.json`) in the same format.
2. Add `{ "code": "<code>", "name": "<display name>" }` to `languages.json`. The popup and options page both load this shared list. Also add the code to `BUNDLED_LANGUAGES` in `shared.js`, in the same order.
3. Run `node scripts/validate.mjs` to check the dictionary format, duplicate keys, variables and inline tags, metadata, key parity with the other bundled dictionaries, self-mappings, translation chains, and non-converging cycles.

The popup, options page, and extension metadata use the browser extension `_locales` mechanism independently of the GitHub translation dictionaries. To add a new language for the extension's own UI, also add `_locales/<code>/messages.json` with the same message keys as `_locales/en/messages.json`.

## Project Structure

```text
github-ui-translator/
├─ manifest.json
├─ shared.js        # Dictionary lookup, language list, and extension UI localization
├─ languages.json   # Bundled GitHub translation languages
├─ background.js    # Enterprise permissions, content script registration, and dictionary loading
├─ cloak.js/css     # Hides the page until translation finishes to prevent a flash of English
├─ content.js       # Translation engine that scans the DOM using an allowlist
├─ popup.html/js    # Toolbar popup with the translation toggle
├─ options.html/js  # User dictionary, exclusions, and Enterprise settings
├─ _locales/        # Localized popup, options, and extension metadata messages
├─ dictionaries/
│  ├─ ja.json       # Japanese dictionary
│  ├─ zh-CN.json    # Simplified Chinese dictionary
│  ├─ zh-TW.json    # Traditional Chinese dictionary
│  ├─ es.json       # Spanish dictionary
│  ├─ de.json       # German dictionary
│  ├─ pt-BR.json    # Brazilian Portuguese dictionary
│  ├─ ko.json       # Korean dictionary
│  ├─ fr.json       # French dictionary
│  ├─ ru.json       # Russian dictionary
│  └─ uk.json       # Ukrainian dictionary
├─ docs/
│  ├─ translation-scope.md     # English version
│  └─ translation-scope.ja.md  # Japanese version
├─ scripts/
│  ├─ contributors.mjs   # Translator credit checks
│  ├─ inline-text.mjs    # Text placement around inline tags
│  ├─ manifest-for.mjs   # Browser-specific manifest generation
│  ├─ validate.mjs       # Dictionary and localization validation
│  └─ variables.mjs      # Dictionary variable checks
├─ test/            # Automated tests
└─ icons/
```

## Contributing

Translation improvements and bug reports are welcome. Fixes from native speakers that make the translations sound more natural are especially helpful.

- Suggest better translations or missing ones with a [translation request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml). You can write in English or your own language
- Alt+click (Option+click on Mac) translated text to see the original English. From there, "Suggest on GitHub" opens a translation request with the original text filled in
- Report bugs or request features in [Issues](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose)
- Before opening a pull request, please read the [contribution guide](.github/CONTRIBUTING.md)

### Translation contributors

Thanks to everyone who has helped translate GitHub UI Translator.

| Language | Contributors |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## License

[MIT License](./LICENSE)
