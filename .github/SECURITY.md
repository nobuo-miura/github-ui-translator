# Security Policy

[English](SECURITY.md) | [日本語](SECURITY.ja.md)

## Supported versions

Security fixes are made only for the latest release. If you installed the extension from the Chrome Web Store, Microsoft Edge Add-ons, or Firefox Add-ons, it updates automatically.

## Reporting a vulnerability

Please do not report vulnerabilities in public issues. Report them privately through GitHub's [Private vulnerability reporting](https://github.com/nobuo-miura/github-ui-translator/security/advisories/new).

Including the following helps the investigation go faster:

- The affected version and browser
- Steps to reproduce (for example, which GitHub page it happens on)
- The expected impact

After reviewing your report, I will reply and let you know the plan for a fix and release. Once the fix is released, the advisory will be published after discussing it with you.

## Scope

Examples of issues in scope:

- Injecting scripts or unintended HTML into GitHub pages through the dictionaries or the user dictionary
- The extension running on sites it has not been granted, or using permissions it does not need
- Other sites being able to read the settings or user dictionary the extension stores

Please report translation mistakes and layout breakage caused by changes to GitHub's UI as regular issues.
