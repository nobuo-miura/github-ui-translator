# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHub UI Translator 是一款适用于 Chrome、Edge 和 Firefox 的浏览器扩展。它使用本地词典，将 GitHub 的英文界面翻译成日语、简体中文、繁体中文、西班牙语、德语、巴西葡萄牙语、韩语、法语、俄语或乌克兰语。
本扩展不依赖外部翻译 API 或云服务；所有翻译均在浏览器本地完成。

![简体中文翻译效果](docs/images/screenshot-zh-CN.png)

<details>
<summary>10 种语言的截图</summary>

第一行是 GitHub 原始的英文界面，下面每一行分别展示一种语言的翻译效果。

![10 种语言的翻译效果](docs/images/languages.png)

</details>

## 功能特点

- 所有翻译均在本地完成，不会将页面内容或设置发送到外部服务
- 仅翻译导航项、按钮等 GitHub 固定界面文本，并避开 README、议题、评论和代码块等用户创建的内容区域
- 可在扩展弹出窗口中一键开启或关闭翻译
- 等待 GitHub 的 React 水合完成后再翻译全局页眉，以降低影响全局搜索的风险；也可以在弹出窗口中关闭此功能

## 文档

- [翻译范围（English）](docs/translation-scope.md)（[日本語](docs/translation-scope.ja.md)）

## 限制

- 目前支持日语、简体中文、繁体中文、西班牙语、德语、巴西葡萄牙语、韩语、法语、俄语和乌克兰语。随着翻译覆盖范围逐步完善，今后还会增加其他语言。
- GitHub 通过 `<relative-time>` 显示的日期和相对时间会使用所选语言。时间前后的词语（如 `opened`）和包含数量的文本（如 `3 commits`）可能仍显示为英文。用户名等用户创建的内容也不在翻译范围内。详情请参阅[翻译范围](docs/translation-scope.md)。
- 支持 `github.com` 上的 GitHub Enterprise Cloud。如果使用数据驻留，请在选项页面的“GitHub Enterprise”标签页中逐个添加企业主机名（例如 `octo.ghe.com`）并允许访问。不支持 GitHub Enterprise Server。
  - 也可以直接粘贴地址栏中的 HTTPS 网址（例如 `https://octo.ghe.com/orgs/x`）。授权适用于整个站点。
  - 无需在 Firefox 附加组件管理器中允许访问 `*.ghe.com`。如果已授予此权限，请先在“GitHub Enterprise”标签页中撤销该权限，再添加站点。
- 已在 Chrome、Edge 和 Firefox 上完成测试。其他基于 Chromium 的浏览器可能也能正常使用，但尚未进行明确测试。

## 安装

### Chrome

需要 Chrome 121 或更高版本。

请从 [Chrome 应用商店](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)安装 GitHub UI Translator。

如果所在环境无法使用 Chrome 应用商店（例如由公司管理的设备），可以手动安装：

1. 从[最新版本](https://github.com/nobuo-miura/github-ui-translator/releases/latest)下载名称以 `-chromium.zip` 结尾的文件并解压。
2. 在 Chrome 中打开 `chrome://extensions`，然后启用“开发者模式”。
3. 点击“加载已解压的扩展程序”，并选择解压后的文件夹。

手动安装的扩展不会自动更新。发布新版本后，请重复上述步骤进行更新。组织策略也可能禁止开发者模式或手动安装扩展；遇到这种情况时，请联系管理员。

### Edge

请从 [Microsoft Edge 加载项](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)安装 GitHub UI Translator。

### Firefox

需要 Firefox 142 或更高版本。

请从 [Firefox 附加组件](https://addons.mozilla.org/firefox/addon/github-ui-translator/)安装 GitHub UI Translator。

安装后，打开 `https://github.com/...` 等 GitHub 页面，支持的界面文本便会自动翻译成当前选择的语言。

### 开发安装（直接从仓库加载）

如果要自定义词典或参与开发，请克隆仓库并直接加载扩展。

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge**：在 Chrome 中打开 `chrome://extensions`，或在 Edge 中打开 `edge://extensions`，启用开发者模式，点击“加载已解压的扩展程序”，然后选择包含 `manifest.json` 的克隆目录。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox`，点击“临时载入附加组件…”，然后选择仓库中的 `manifest.json`。临时附加组件会在 Firefox 重启后被移除，因此每次会话都需要重新加载。

## 使用方法

- 点击工具栏中的扩展图标，可以打开翻译开关和语言选择器。目前内置日语、简体中文、繁体中文、西班牙语、德语、巴西葡萄牙语、韩语、法语、俄语和乌克兰语；添加新词典后，下拉列表也可继续扩展。
- 在选择语言之前，扩展会按浏览器的显示语言进行翻译；如果没有对应的词典，则在你选择语言之前不进行翻译。在语言选择器中选择“自动”即可恢复此行为。
- 更改翻译开关或语言后，已打开的 GitHub 标签页会重新加载，以应用新设置。
- 弹出窗口还可设置是否翻译全局页眉，并提供本仓库的链接。修改此选项也会重新加载已打开的 GitHub 标签页。全局页眉翻译默认开启，并会等待 GitHub 的 React 水合完成；如果全局搜索无法打开，可关闭此选项。
- 为避免英文一闪而过，页面会在首次翻译完成前保持隐藏（最长 0.8 秒）。如果觉得页面显示变慢，可在弹出窗口中关闭“减少英文闪现”。更改会在下次打开页面时生效。
- 扩展更新前已打开的 GitHub 标签页可能不会自动重新加载。如果设置没有生效，请手动重新加载标签页。
- 在扩展选项页面中，可以查看内置词典信息和扩展版本。Chrome 使用 `chrome://extensions`，Edge 使用 `edge://extensions`，Firefox 使用 `about:addons`。

### 不翻译的页面

- 在弹出窗口中开启“不翻译此页面”，即可不再翻译当前页面。开启“不翻译此仓库”，则该仓库的所有页面（Issue、Pull Request、代码等）都不再翻译。
- 排除设置按主机分别保存。页面按 URL 路径区分，`?tab=...` 等查询参数和 `#` 之后的内容不作区分。
- 更改设置的标签页会立即生效（设为不翻译时会重新加载）。其他已打开的 GitHub 标签页不会重新加载，以免丢失正在输入的内容；在下次切换页面时生效。取消设置后，已打开的标签页会立即开始翻译。
- 在选项页面的“不翻译的页面”中可以查看不翻译的页面和仓库，删除后将重新翻译。

### 我的译文（用户词典）

![选项页面中的我的译文](docs/images/user-dictionary-zh-CN.png)

- 在 GitHub 上按住 Alt（Mac 上为 Option）并单击已翻译的文字，即可打开编辑器。可以修改译文、选择“以英文显示（不翻译）”或恢复为内置译文。保存后，当前标签页会重新加载；其他已打开的 GitHub 标签页在重新加载后应用更改。可以在弹出窗口中关闭此功能。
- 选项页面（也可通过弹出窗口中的“管理我的译文”打开）会列出所选语言的全部内置条目，可以搜索、编辑、仅显示已编辑条目以及重置。
- 我的译文只能覆盖内置词典中已有的条目，不能添加新条目。译文仅保存在此设备上（`storage.local`）。如需备份或迁移到其他浏览器，请使用选项页面的导出/导入功能。
- 编辑“3 comments”的译文时，编辑器会将原文显示为 `{count} comments`。请在译文中保留 `{count}`。只要匹配这个键，不同的评论数都会使用修改后的译文。请原样保留 `<a>{user}</a>` 这类只包含名称的链接。
- 选择“在 GitHub 上提出建议”会打开本仓库的翻译请求表单，并预先填好你的建议（可逐条提交，或一次提交最多 20 条所选条目）。建议内容包含在页面 URL 中，因此打开表单时会发送到 GitHub。只有在你检查并亲自提交表单后，才会创建并公开 Issue。无需令牌，也不会包含你正在浏览的页面 URL。

## 自定义词典

直接编辑目标语言的词典文件即可添加或修改翻译，例如 `dictionaries/ja.json`、`dictionaries/zh-CN.json`、`dictionaries/zh-TW.json`、`dictionaries/es.json`、`dictionaries/de.json`、`dictionaries/pt-BR.json`、`dictionaries/ko.json`、`dictionaries/fr.json`、`dictionaries/ru.json` 或 `dictionaries/uk.json`。
词条按 GitHub 页面分组（如仓库导航、仓库设置和组织设置），每个分组前都有一行 `// ====` 注释，方便快速确认词条所属页面，并及时发现 GitHub 界面文本的变化。

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== 仓库导航 ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== 讨论详情 ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- 词典文件采用带有 `//` 行注释的 JSON（类似 JSONC）。仅支持整行注释，不支持在值后添加行尾注释。标准的 `JSON.parse` 和 `fetch().json()` 无法解析注释，因此扩展会先移除注释行再解析文件。
- 扩展会先整理空白，再查找与原文完全匹配的键。匹配前，扩展会去除首尾空白，并将包括换行符在内的连续空白合并为一个空格。此规则适用于可见文本和 `aria-label`、`placeholder`、按钮的 `value`、`data-disable-with`、`data-confirm` 等属性值。词典键本身不得包含首尾空白。
- 如果没有完全匹配的键，扩展会用整理空白前的整段原文匹配含变量的键。固定部分的一个空格也能匹配换行符和连续空白。类别名称（`{category}`）中的连续空格和全角空格会原样保留。
- 编辑词典后，请重新加载扩展：Chrome 使用 `chrome://extensions`，Edge 使用 `edge://extensions`，Firefox 使用 `about:debugging`。

### 添加新语言

1. 按照相同格式添加 `dictionaries/<code>.json`（例如 `dictionaries/en.json`）。
2. 将 `{ "code": "<code>", "name": "<display name>" }` 添加到 `languages.json`。弹出窗口和选项页面都会读取此共享列表。还需按相同顺序将语言代码添加到 `shared.js` 的 `BUNDLED_LANGUAGES`。
3. 运行 `node scripts/validate.mjs`，检查词典格式、重复键、变量和内联标签、元数据、内置词典之间的键一致性、自映射、翻译链以及不收敛的循环。

弹出窗口、选项页面以及扩展元数据使用浏览器扩展的 `_locales` 机制，与 GitHub 翻译词典相互独立。如果还要为扩展自身的界面添加新语言，请创建 `_locales/<code>/messages.json`，并确保其消息键与 `_locales/en/messages.json` 一致。

## 项目结构

```text
github-ui-translator/
├─ manifest.json
├─ shared.js        # 词典查询、语言列表和扩展界面本地化
├─ languages.json   # 内置的 GitHub 翻译语言
├─ background.js    # 管理 Enterprise 权限、注册内容脚本和加载词典
├─ cloak.js/css     # 在翻译完成前隐藏页面，避免英文一闪而过
├─ content.js       # 使用允许列表扫描 DOM 的翻译引擎
├─ popup.html/js    # 带有翻译开关的工具栏弹出窗口
├─ options.html/js  # 用户词典、排除项和 Enterprise 设置
├─ _locales/        # 本地化的弹出窗口、选项页面和扩展元数据消息
├─ dictionaries/
│  ├─ ja.json       # 日语词典
│  ├─ zh-CN.json    # 简体中文词典
│  ├─ zh-TW.json    # 繁体中文词典
│  ├─ es.json       # 西班牙语词典
│  ├─ de.json       # 德语词典
│  ├─ pt-BR.json    # 巴西葡萄牙语词典
│  ├─ ko.json       # 韩语词典
│  ├─ fr.json       # 法语词典
│  ├─ ru.json       # 俄语词典
│  └─ uk.json       # 乌克兰语词典
├─ docs/
│  ├─ translation-scope.md     # 英文版
│  └─ translation-scope.ja.md  # 日文版
├─ scripts/
│  ├─ contributors.mjs   # 检查翻译贡献者信息
│  ├─ inline-text.mjs    # 检查内联标签前后的文本位置
│  ├─ manifest-for.mjs   # 按浏览器生成清单文件
│  ├─ validate.mjs       # 词典和本地化验证
│  └─ variables.mjs      # 检查词典变量
├─ test/            # 自动化测试
└─ icons/
```

## 参与贡献

欢迎改进翻译和报告问题。特别欢迎各语言的母语者帮助修改译文，使其更加自然。

- 如需改进译文或补充缺失的翻译，请提交[翻译请求](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml)，可以使用英文或中文填写
- 按住 Alt（Mac 上为 Option）并单击已翻译的文字，即可查看英文原文；再选择“在 GitHub 上提出建议”，会打开已填好原文的翻译请求
- 如需报告问题或提出功能建议，请提交 [Issue](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose)
- 提交 Pull Request 之前，请先阅读[贡献指南](.github/CONTRIBUTING.zh-CN.md)

### 翻译贡献者

感谢所有帮助翻译的贡献者。

| 语言 | 贡献者 |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## 许可证

[MIT 许可证](./LICENSE)
