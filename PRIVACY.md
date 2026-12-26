# Privacy Policy — GitHub UI Translator

[English](PRIVACY.md) | [日本語](PRIVACY.ja.md)

Last updated: December 22, 2026

## Summary

**GitHub UI Translator does not collect or transmit personal or sensitive user data. It stores your settings, the translations you edit yourself (your user dictionary), and the pages and repositories you choose not to translate locally on your device.**

## Details

### No data collection

This extension does not collect any personal information, browsing history, page content, or usage analytics. There is no telemetry of any kind.

### No external communication for translation

All translation is performed entirely within your browser using dictionary files bundled with the extension. The extension makes no network requests to translation APIs, analytics services, or cloud services, and the content of the pages you view never leaves your browser.

### Page content is processed locally only

To perform translation, the extension accesses visible GitHub UI text (such as labels, buttons, and menu items) only to translate it locally in your browser. Page content is not recorded, retained, or transmitted.

To decide whether a page should be left untranslated, the extension also reads the URL path of the page you are viewing locally in your browser. It stores only the pages and repositories you choose not to translate in the popup (see the next section).

### Local settings only

The extension stores the following using the browser's extension storage (`chrome.storage.local` / `browser.storage.local`):

- Settings: the translation on/off state, the selected language, the global header translation on/off state, whether to hide the page until it is translated, and whether to edit translations with Alt+click
- Your user dictionary: translations you changed on the options page or with Alt+click, including the English UI text they apply to, the bundled translation at the time of the edit, and the time of the edit
- Pages not translated: the URL paths (for example, `/owner/repo/pull/1`) and repository names (for example, `owner/repo`) you chose with "Don't translate this page" or "Don't translate this repository" in the popup, along with when each was added and a random identifier created for each addition (used to tell an entry apart from an earlier one that was removed and added again). If you choose a page in a private repository, its repository name is included. If you choose a page on GitHub Enterprise Cloud (`*.ghe.com`), its host name (for example, `octo.ghe.com`) is also stored. Query strings (after `?`) and anything after `#` are not stored. You can remove each entry under "Pages not translated" on the options page

This data remains on your device, and the extension never transmits it automatically. Parts of your user dictionary are sent only when you choose "Suggest on GitHub" (see the next section). The extension does not use `storage.sync`, so it is not synchronized across devices. When you export your user dictionary, the file is saved only where you choose.

### Suggesting improvements on GitHub

When you choose "Suggest on GitHub", the extension opens GitHub's new issue page for this project in a new tab, with the English UI text, the bundled translation, and your suggested translation filled in. This content is included in the URL of the new issue page, so it is sent to GitHub when the page opens and is handled under GitHub's privacy policy. The extension uses no tokens or APIs. No issue is created or made public unless you review the page and submit the issue yourself, signed in to GitHub. The URL of the page you were viewing is not included.

### Permissions

- **storage**: Used to save the settings, user dictionary, and translation exclusions described above. If direct notification of a permission revocation fails, the extension writes a random number to trigger a permission check and immediately removes it. This signal contains no host names or URLs.
- **Host access to `https://github.com/*`**: Required to run the translation script on GitHub pages. It is used only to replace UI text with translations from the bundled dictionaries, to reload GitHub tabs when you change settings, and to pass the current page's path and repository name to the popup so you can choose pages not to translate (this stays within the extension).
- **Host access to `https://*.ghe.com/*` (optional)**: Used for GitHub Enterprise Cloud with data residency. The extension requests access only when you add an individual host (for example, `octo.ghe.com`) on the "GitHub Enterprise" tab of the options page. Your browser manages these permissions. The extension translates only individually authorized enterprise hosts and checks the requesting host and its permission before providing the bundled dictionary. You can revoke access on the same tab. This stops further translation on open pages of that host. Existing translations remain until you reload the page.
- **scripting**: Used to register the translation script for individually authorized enterprise hosts and to update or remove registrations when permissions change. The extension uses only tab IDs to notify open tabs of revocations. It does not read or store tab URLs for this purpose.

### Sending data to third parties

Only when you choose "Suggest on GitHub" does the extension send the English UI text, the bundled translation, and your suggested translation to GitHub. Apart from this, the extension does not transmit stored settings, your user dictionary, or your pages not translated to third parties. No data is sold.

## Changes to this policy

If this policy ever changes (for example, if a future version adds an optional online feature), the changes will be described here and in the release notes before they take effect.

## Contact

If you have any questions about this policy, please open an issue at:
https://github.com/nobuo-miura/github-ui-translator/issues
