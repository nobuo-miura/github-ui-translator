[English](/.github/CONTRIBUTING.md) | [日本語](/.github/CONTRIBUTING.ja.md) | [简体中文](/.github/CONTRIBUTING.zh-CN.md) | [繁體中文](/.github/CONTRIBUTING.zh-TW.md) | [Español](/.github/CONTRIBUTING.es.md) | [Deutsch](/.github/CONTRIBUTING.de.md) | [Português (Brasil)](/.github/CONTRIBUTING.pt-BR.md) | [한국어](/.github/CONTRIBUTING.ko.md) | [Français](/.github/CONTRIBUTING.fr.md) | [Русский](/.github/CONTRIBUTING.ru.md)

# Contributing to GitHub UI Translator

Thank you for your interest in improving GitHub UI Translator. This document covers how to report problems, how to edit the translation dictionaries, and what your changes need to satisfy before they can be merged.

For how to install and use the extension, see the [README](/README.md).

## Ways to contribute

| What you want to do | Where to go |
| --- | --- |
| Report behavior that does not work | [Bug report](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=bug_report.yml) |
| Suggest a translation for existing languages | [Translation request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml) |
| Suggest a new feature or a new language | [Feature request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=feature_request.yml) |
| Ask a question or discuss an idea | [Discussions](https://github.com/nobuo-miura/github-ui-translator/discussions) |

Blank issues are disabled, so please pick the template that fits. Search the existing issues first — every template asks you to confirm this.

## Before you start

Read [Translation Scope](/docs/translation-scope.md) first. It defines the single most important rule in this project: **the extension translates fixed GitHub UI text only, and deliberately leaves user-created content untranslated.**

READMEs, issue bodies, comments, code blocks, file names, repository names, user names, and Wiki page titles are excluded on purpose, even when they exactly match a dictionary key. A change that translates any of these will not be merged, so it is worth understanding the boundary before you write code.

## Development setup

Clone the repository and load it as an unpacked extension.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome**: open `chrome://extensions`, turn on Developer mode, click "Load unpacked", and select the cloned folder (the one containing `manifest.json`).
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on…", and select `manifest.json`. A temporary add-on is removed when Firefox restarts, so reload it each session.

No build step or dependency installation is needed to load and run the extension. After editing a file, reload the extension and refresh the GitHub page you are testing against.

Dictionary validation and tests use Node.js. Install the test dependencies with pnpm, using the version specified by `packageManager` in `package.json`. CI uses Node 26.

## Editing the dictionaries

Translations live in `dictionaries/<code>.json` — currently [`ja.json`](/dictionaries/ja.json), [`zh-CN.json`](/dictionaries/zh-CN.json), [`zh-TW.json`](/dictionaries/zh-TW.json), [`es.json`](/dictionaries/es.json), [`de.json`](/dictionaries/de.json), [`pt-BR.json`](/dictionaries/pt-BR.json), [`ko.json`](/dictionaries/ko.json), [`fr.json`](/dictionaries/fr.json), [`ru.json`](/dictionaries/ru.json), and [`uk.json`](/dictionaries/uk.json).

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== Repository navigation ====
    "Code": "コード",
    "Issues": "イシュー"
  }
}
```

There are eight important rules. The validator checks what it can determine from the files; the rest needs review.

**1. Every dictionary must contain exactly the same set of keys.** This is the rule contributors trip over most often. If you add an entry to `ja.json` and not to the other dictionaries, CI fails with `missing keys`. Add the entry to *every* dictionary in the same pull request. If you cannot translate it into a language you do not speak, say so in the pull request rather than leaving the key out.

**2. Match the entire English text.** The extension first looks for an exact match after normalizing whitespace. For both visible text and attribute values such as `aria-label`, `placeholder`, button `value`, `data-disable-with`, and `data-confirm`, the extension trims leading and trailing whitespace and collapses runs of whitespace, including line breaks, to a single space before matching. Dictionary keys themselves must not contain leading or trailing whitespace. If there is no exact match, the extension matches the entire original text against keys with variables. A space in the fixed text also matches line breaks and runs of whitespace. Repeated spaces and ideographic spaces in a `{category}` name are preserved. During review, check that each key matches the full English text shown on GitHub.

**3. Comments are whole-line only.** The files are JSON with `//` line comments (JSONC-style). The extension strips comment lines before parsing, because `JSON.parse` does not support comments. A trailing comment after a value on the same line will break parsing.

**4. Keep entries grouped by GitHub screen.** Each group is introduced by a `// ==== Section name ====` comment. Add new entries to the group they belong to rather than to the end of the file; this is what makes it possible to spot which section is affected when GitHub changes its UI. Nothing checks placement — an entry in the wrong group passes CI.

**5. Indent keys with four spaces.** The duplicate-key check reads the raw file line by line and recognizes keys only at that exact indentation. Different indentation does not raise an error; it silently removes those keys from the duplicate check, so a genuine duplicate can slip through unnoticed.

**6. Translation chains must converge.** A translation may intentionally be identical to its source—for example, `"Wiki": "Wiki"` records that the product name should remain untranslated. The validator reports these self-mappings as warnings, not errors. A cycle of two or more different values, such as `A → B → A`, never converges and is rejected. A non-cyclic chain whose output changes again on the next pass is also reported as a warning so that it can be reviewed.

**7. Preserve inline tag types and order.** If a key contains tags such as `<a>`, `<strong>`, or `<code>`, keep the same tag types in the same order in the translation. Do not remove or reorder tags. The extension replaces text without reordering existing DOM elements. For the same reason, do not add text where the source has none: before the first tag, after the last tag, or between two adjacent tags. The page has no text there to replace, so the whole sentence stays untranslated. Put such text inside a tag or rephrase the sentence instead (for example, write `<a>….</a>`, not `<a>…</a>.`). Keep the text inside `<code>` exactly as in the source: the page does not translate inside `<code>`, so changing it leaves the whole sentence untranslated. The validator also checks that the tag types and order match the source, that no text is added in these places, and that the text inside `<code>` is unchanged. Some `<span>` elements are shown or hidden depending on the screen width (for example, `Save <span>changes</span>`). For these, make sure the translation still makes sense without the text inside. Other `<span>` elements, such as password requirements, usernames, and keyboard keys, are always part of the sentence.

**8. Use variables for user and repository names.** If a sentence contains a name that differs by person or repository, write `{user}`, `{owner}`, or `{repo}` in its place (for example, `Export data for <strong>@{user}</strong>.`). For email addresses, use `{email}`; for phone numbers, use `{phone}`; for keyboard keys, use `{key}`; for discussion categories, use `{category}`; for GitHub App names on the app settings pages, use `{app}`; for team names on organization team pages, use `{team}`; for personal access token names on organization token pages, use `{token}`; for branch names on the Pulse and Contributors pages, use `{branch}`; for dates, use `{date}`. The page's name is inserted into the translation as is. If a sentence contains two different names, add a number, as in `{user}` and `{user2}`. Use the same variables in the translation as in the source; the validator checks this. For counts, use `{count}`, and add a separate key for the English singular (such as `1 key` and `{count} keys`). If the word form depends on the number in your language, choose wording that works with any number. Do not add other variables.

Repeating a variable requires the same value each time. Use suffixes 2–9 for distinct values. If the translation changes with the count even when the English wording stays the same, add separate keys such as `1 new` and `{count} new`. Keep the contents and order of name-only links such as `<a>{user}</a>` intact. Do not add `@` or swap names between links. Each link still points to its original destination.

Values must be non-empty strings. Duplicate keys within one file are an error.

## Translation guidelines

- Prefer the terms that native developers of each language actually use. A translation that reads naturally on screen matters more than a literal rendering of GitHub's official localization.
- Use the wording and capitalization of the official GitHub Docs as a reference. See the [Japanese documentation](https://docs.github.com/ja), [Simplified Chinese documentation](https://docs.github.com/zh), [Spanish documentation](https://docs.github.com/es), [German documentation](https://docs.github.com/de), [Portuguese documentation](https://docs.github.com/pt), [Korean documentation](https://docs.github.com/ko), [French documentation](https://docs.github.com/fr), and [Russian documentation](https://docs.github.com/ru). There is no official Traditional Chinese documentation.
- Check the term on the current GitHub screen and consider every known place where the same English key appears. Because one dictionary key has one translation, prefer wording that remains clear across those contexts.
- Keep terminology consistent with related entries in the existing dictionary and preserve official product and feature names where GitHub does.
- If you choose wording that differs from the official docs, or change an existing translation, explain why in the pull request. When the maintainers and native contributors disagree, the native speakers' judgment takes precedence.

## Adding a new language

1. Add `dictionaries/<code>.json` in the format above. Its `language` field must equal `<code>` and its `name` field must equal the display name you register in step 2.
2. Add `{ "code": "<code>", "name": "<display name>" }` to [`languages.json`](/languages.json). The popup and the options page both read this list. Also add the code to `BUNDLED_LANGUAGES` in [`shared.js`](/shared.js), in the same order (`scripts/validate.mjs` reports an error if the two differ).
3. Add `_locales/<locale-code>/messages.json` with the same message keys as [`_locales/en/messages.json`](/_locales/en/messages.json). This localizes the extension's own UI — the popup, the options page, and the extension name and description — and is separate from the GitHub translation dictionaries.

**The locale directory name is not always the same as the dictionary code.** WebExtensions requires `language_REGION` with an underscore, while dictionary codes use the BCP 47 form with a hyphen. Simplified Chinese and Brazilian Portuguese are existing examples:

| | Dictionary code | Locale directory |
| --- | --- | --- |
| Japanese | `ja` | `_locales/ja` |
| Simplified Chinese | `zh-CN` | `_locales/zh_CN` |
| Traditional Chinese | `zh-TW` | `_locales/zh_TW` |
| Spanish | `es` | `_locales/es` |
| German | `de` | `_locales/de` |
| Brazilian Portuguese | `pt-BR` | `_locales/pt_BR` |
| Korean | `ko` | `_locales/ko` |
| French | `fr` | `_locales/fr` |
| Russian | `ru` | `_locales/ru` |
| Ukrainian | `uk` | `_locales/uk` |

A directory named `_locales/zh-CN` or `_locales/pt-BR` is ignored by the browser. Nothing catches this: `scripts/validate.mjs` compares message keys between whatever locale directories exist, but never checks them against the codes in `languages.json`. The extension UI and metadata silently fall back to English.

The new dictionary needs every key that the existing dictionaries have, so this is a large change. Please open a Feature request before starting so we can agree on scope.

## Validating your changes

Before opening a pull request, install the dependencies and run dictionary validation and tests:

```bash
pnpm install --frozen-lockfile
pnpm run validate
pnpm test
```

The dictionary validator (`pnpm run validate`) checks dictionary format and metadata, duplicate keys, empty or whitespace-padded keys, key parity across all dictionaries, key parity across all `_locales`, that every `__MSG_*__` placeholder in `manifest.json` resolves, and that `shared.js` loads before `content.js` in the first `content_scripts` entry. It also checks the `manifest.json` settings for GitHub Enterprise Cloud (`*.ghe.com`) support: static content scripts and public resources (`web_accessible_resources`) are limited to `github.com`, no host permission is required at install time, `https://*.ghe.com/*` is the only optional host permission, the `scripting` permission is present, the last entry of `background.scripts` is the same file as `background.service_worker` and loads the earlier entries with `importScripts`, and those files are included in the zip built by `build.sh`. It also warns about self-mappings and translation chains that change again on the next pass, and rejects translation cycles of length two or greater. On success it prints the entry count per language and any informational warnings. It also checks that inline tag types and order match the source, that translations add no text outside the tags where the source has none, and that the text inside `<code>` is unchanged.

`pnpm run validate` uses `scripts/variables.mjs` to check that all variables are supported and that the source and translation use the same set of variables. A key with variables must contain at least one ASCII letter outside tags and variables. `pnpm test` checks that the bundled translations pass the user dictionary’s validation rules, including those for linked names.

It does **not** check section placement, key indentation, or whether locale directory names correspond to the codes in `languages.json`. Those three need a human eye.

CI runs the dictionary validation and tests above, plus JavaScript syntax checks (`node --check`), on every pull request. Running them locally saves you a round trip.

## Pull requests

- Create your branch from `main` and open the pull request against `main`.
- `main` collects the changes for the next release. Pull requests are squash-merged.
- Releases are handled by the maintainers. After a pull request that bumps the version in `manifest.json` is merged, a `vX.Y.Z` tag is pushed on `main`, and the release zip is built automatically.
- Write commit messages in English.
- Keep one logical change per pull request. Dictionary additions for a GitHub screen, a bug fix, and a documentation update are three pull requests, not one.
- Link the related issue if there is one.
- CI must pass.
- Screenshots of the before and after state are very helpful for translation changes.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](/LICENSE) that covers this project.
