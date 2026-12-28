[English](/.github/CONTRIBUTING.md) | [日本語](/.github/CONTRIBUTING.ja.md) | [简体中文](/.github/CONTRIBUTING.zh-CN.md) | [繁體中文](/.github/CONTRIBUTING.zh-TW.md) | [Español](/.github/CONTRIBUTING.es.md) | [Deutsch](/.github/CONTRIBUTING.de.md) | [Português (Brasil)](/.github/CONTRIBUTING.pt-BR.md) | [한국어](/.github/CONTRIBUTING.ko.md) | [Français](/.github/CONTRIBUTING.fr.md) | [Русский](/.github/CONTRIBUTING.ru.md)

# 为 GitHub UI Translator 做贡献

感谢你有兴趣改进 GitHub UI Translator。本文档介绍如何报告问题、如何编辑翻译词典，以及变更合并前需要满足的条件。

扩展的安装和使用方法请参阅 [README](/README.zh-CN.md)。

## 贡献方式

| 你想做的事 | 前往 |
| --- | --- |
| 报告无法正常工作的行为 | [Bug report](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=bug_report.yml) |
| 为已支持的语言提出翻译建议 | [Translation request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml) |
| 提议新功能或新语言 | [Feature request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=feature_request.yml) |
| 提问或讨论想法 | [Discussions](https://github.com/nobuo-miura/github-ui-translator/discussions) |

空白 Issue 已被禁用，请选择合适的模板。每个模板都会要求你确认已经搜索过现有的 Issue。

## 开始之前

请先阅读[翻译范围（English）](/docs/translation-scope.md)。其中定义了本项目最重要的规则：**本扩展只翻译 GitHub 的固定界面文字，并有意不翻译用户创建的内容。**

README、Issue 正文、评论、代码块、文件名、仓库名、用户名和 Wiki 页面标题即使与词典的键完全一致，也会被有意排除。翻译这些内容的变更不会被合并，因此在编写代码之前，值得先理解这条边界。

## 准备开发环境

克隆仓库，并以开发版的形式加载。

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome**：打开 `chrome://extensions`，启用开发者模式，点击“加载已解压的扩展程序”，然后选择克隆下来的文件夹（包含 `manifest.json` 的文件夹）。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox`，点击“临时载入附加组件…”，然后选择 `manifest.json`。临时附加组件会在 Firefox 重启后被移除，因此每次会话都需要重新载入。

加载和运行扩展不需要构建步骤，也不需要安装依赖。编辑文件后，请重新加载扩展，并刷新正在测试的 GitHub 页面。

词典验证和测试需要 Node.js。请使用 pnpm 安装测试依赖，pnpm 版本应与 `package.json` 中的 `packageManager` 一致。CI 使用 Node 26。

## 编辑词典

翻译位于 `dictionaries/<语言代码>.json`。目前共有 10 个：[`ja.json`](/dictionaries/ja.json)、[`zh-CN.json`](/dictionaries/zh-CN.json)、[`zh-TW.json`](/dictionaries/zh-TW.json)、[`es.json`](/dictionaries/es.json)、[`de.json`](/dictionaries/de.json)、[`pt-BR.json`](/dictionaries/pt-BR.json)、[`ko.json`](/dictionaries/ko.json)、[`fr.json`](/dictionaries/fr.json)、[`ru.json`](/dictionaries/ru.json)、[`uk.json`](/dictionaries/uk.json)。

```jsonc
{
  "language": "zh-CN",
  "name": "简体中文",
  "translations": {
    // ==== Repository navigation ====
    "Code": "代码",
    "Issues": "Issue"
  }
}
```

有 8 条重要规则。验证脚本会检查能从文件判断的部分，其余部分需要在审查时确认。

**1. 所有词典的键必须完全一致。** 这是最容易出错的地方。如果只在 `ja.json` 中添加条目而忘记添加到其他词典，CI 会以 `missing keys` 失败。请在同一个 Pull Request 中把条目添加到*所有*词典。如果你无法提供不熟悉的语言的译文，请在 Pull Request 中说明，而不是缺少这个键。

**2. 键必须匹配完整的英文原文。** 扩展会先整理空白，再查找与原文完全匹配的键。匹配前，扩展会去除首尾空白，并将包括换行符在内的连续空白合并为一个空格。此规则适用于可见文本和 `aria-label`、`placeholder`、按钮的 `value`、`data-disable-with`、`data-confirm` 等属性值。词典键本身不得包含首尾空白。如果没有完全匹配的键，扩展会用整理空白前的整段原文匹配含变量的键。固定部分的一个空格也能匹配换行符和连续空白。类别名称（`{category}`）中的连续空格和全角空格会原样保留。审核时，请检查每个键能否匹配 GitHub 页面上的完整英文原文。

**3. 只能使用整行注释。** 文件是带有 `//` 行注释的 JSON（JSONC 形式）。`JSON.parse` 不支持注释，因此扩展会在解析前移除注释行。写在值同一行末尾的注释会导致解析错误。

**4. 按 GitHub 页面对条目分组。** 每个分组以 `// ==== 分区名 ====` 注释开头。请将新条目添加到对应的分组中，而不是文件末尾。这样在 GitHub 界面变化时，就能知道哪个分区受到影响。放置位置不会被检查，因此放错分组 CI 也会通过。

**5. 键使用 4 个半角空格缩进。** 重复键检查会逐行读取原始文件，只识别恰好是这个缩进的键。缩进不同不会报错，但这些键会被悄悄排除在重复检查之外，可能导致真正的重复被漏掉。

**6. 翻译链必须收敛。** 为了记录保留产品名不翻译的意图，例如 `"Wiki": "Wiki"`，译文有时会与原文相同。验证脚本会将这种自我映射作为警告而不是错误报告。另一方面，像 `A → B → A` 这样在两个以上不同值之间循环的翻译不会收敛，因此会报错。虽然不循环、但在下一次处理时译文仍会变化的翻译链，也会作为警告报告，以便确认。

**7. 保留行内标签的类型和顺序。** 如果键包含 `<a>`、`<strong>` 或 `<code>` 等标签，译文中也必须保留与原文相同类型、相同顺序的标签。请勿删除或重新排列标签。扩展只替换文字，不会重新排列现有的 DOM 元素。出于同样的原因，请勿在原文没有文字的位置（第一个标签之前、最后一个标签之后、相邻的两个标签之间）添加文字。页面在这些位置没有可替换的文字，整句都会因此无法翻译。请把要添加的文字放进标签内，或改写句子（例如应写成 `<a>…。</a>`，而不是 `<a>…</a>。`）。但 `<code>` 内的文字须与原文保持一致。页面不会翻译 `<code>` 内的内容，修改后整句都将无法翻译。验证脚本也会检查标签的类型和顺序是否与原文一致、是否在这些位置添加了文字，以及 `<code>` 内的文字是否与原文相同。有些 `<span>` 会根据屏幕宽度显示或隐藏（例如 `Save <span>changes</span>`）。对于这类标签，请确保译文去掉其中的文字后仍然通顺。其他 `<span>`（例如密码要求、用户名和键盘按键）始终是句子的一部分。

**8. 用户名和仓库名使用变量。** 如果句子包含因人或仓库而异的名称，请在该位置写 `{user}`、`{owner}` 或 `{repo}`（例如 `Export data for <strong>@{user}</strong>.`）。邮箱地址使用 `{email}`，电话号码使用 `{phone}`，键盘按键使用 `{key}`，讨论分类使用 `{category}`，应用设置页面中的 GitHub App 名称使用 `{app}`，组织的团队页面中的团队名称使用 `{team}`，组织的令牌页面中的个人访问令牌名称使用 `{token}`，Pulse 和贡献者页面中的分支名称使用 `{branch}`，日期使用 `{date}`。页面上的名称会原样填入译文。如果一个句子包含两个不同的名称，请加上编号，例如 `{user}` 和 `{user2}`。译文中必须使用与原文相同的变量，验证脚本会检查这一点。数量使用 `{count}`，英文单数形式请另建一个键（例如 `1 key` 和 `{count} keys`）。如果你的语言中词形会随数字变化，请选择适用于任何数字的写法。不支持其他变量。

重复使用同一变量时，各处的值必须相同。要表示不同的值，请在变量名后加上数字 2 到 9。即使英文用词相同，如果译文随数量变化，也请分别添加 `1 new` 和 `{count} new` 这样的键。请保留 `<a>{user}</a>` 这类只包含名称的链接的内容和顺序。链接目标不会改变，因此请勿添加 `@` 或交换不同链接中的名称。

值必须是非空字符串。同一文件内的键重复会报错。

## 翻译方针

- 译文优先使用各语言的母语开发者实际使用的说法。比起直译 GitHub 官方本地化，更重视在界面上读起来是否自然。
- GitHub 官方文档的译文和写法可作为参考。请参阅[日语文档](https://docs.github.com/ja)、[简体中文文档](https://docs.github.com/zh)、[西班牙语文档](https://docs.github.com/es)、[德语文档](https://docs.github.com/de)、[葡萄牙语文档](https://docs.github.com/pt)、[韩语文档](https://docs.github.com/ko)、[法语文档](https://docs.github.com/fr)和[俄语文档](https://docs.github.com/ru)。繁体中文没有官方文档。
- 请在当前的 GitHub 页面上确认上下文，并考虑使用同一英文键的已知位置。一个词典键只能设置一个译文，因此请优先选择在多个上下文中都说得通的表达。
- 与现有词典中相关的译文和写法保持一致；GitHub 保留英文原文的产品名和功能名时，也请保持原样。
- 如果你选择了与官方文档不同的译文，或修改了现有译文，请在 Pull Request 中说明理由。维护者与母语贡献者意见不一致时，以母语者的判断为准。

## 添加新语言

1. 按上述格式添加 `dictionaries/<语言代码>.json`。`language` 字段必须与 `<语言代码>` 一致，`name` 字段必须与第 2 步中登记的显示名称一致。
2. 在 [`languages.json`](/languages.json) 中添加 `{ "code": "<语言代码>", "name": "<显示名称>" }`。弹出窗口和选项页面都会读取这个列表。
3. 添加 `_locales/<区域设置代码>/messages.json`，其消息键与 [`_locales/en/messages.json`](/_locales/en/messages.json) 相同。这是扩展自身界面（弹出窗口、选项页面、扩展名称和描述）的本地化，与 GitHub 翻译词典是不同的机制。

**区域设置目录名不一定与词典代码相同。** WebExtensions 要求使用下划线分隔的 `语言_地区`，而词典代码使用连字符分隔的 BCP 47 形式。简体中文和巴西葡萄牙语就是现有的例子。

| | 词典代码 | 区域设置目录 |
| --- | --- | --- |
| 日语 | `ja` | `_locales/ja` |
| 简体中文 | `zh-CN` | `_locales/zh_CN` |
| 繁体中文 | `zh-TW` | `_locales/zh_TW` |
| 西班牙语 | `es` | `_locales/es` |
| 德语 | `de` | `_locales/de` |
| 巴西葡萄牙语 | `pt-BR` | `_locales/pt_BR` |
| 韩语 | `ko` | `_locales/ko` |
| 法语 | `fr` | `_locales/fr` |
| 俄语 | `ru` | `_locales/ru` |
| 乌克兰语 | `uk` | `_locales/uk` |

浏览器会忽略名为 `_locales/zh-CN` 或 `_locales/pt-BR` 的目录，而且没有机制能发现这一点。[`scripts/validate.mjs`](/scripts/validate.mjs) 只比较现有区域设置目录之间的消息键，并不检查它们与 `languages.json` 中代码的对应关系。扩展的界面和元数据会悄悄回退到英文。

新词典需要包含现有词典的所有键，因此这是一个很大的变更。开始之前，请先创建 Feature request，商定范围。

## 验证变更

创建 Pull Request 之前，请安装依赖并运行词典验证和测试。

```bash
pnpm install --frozen-lockfile
pnpm run validate
pnpm test
```

词典验证（`pnpm run validate`）会检查词典格式和元数据、重复键、空键或首尾有空白的键、所有词典之间的键一致性、所有 `_locales` 之间的键一致性、`manifest.json` 中的 `__MSG_*__` 占位符是否全部能够解析，以及第一个 `content_scripts` 条目中 `shared.js` 是否先于 `content.js` 加载。它还会检查为支持 GitHub Enterprise Cloud（`*.ghe.com`）而在 `manifest.json` 中做的设置：静态 content script 和公开资源（`web_accessible_resources`）是否只针对 `github.com`，安装时是否不要求主机权限，可选主机权限是否只有 `https://*.ghe.com/*`，是否有 `scripting` 权限，`background.scripts` 的最后一项是否与 `background.service_worker` 为同一文件并通过 `importScripts` 加载前面的文件，以及这些文件是否包含在 `build.sh` 生成的 zip 中。它还会对自我映射和下一次处理时译文仍会变化的翻译链发出警告，并将长度为 2 以上的翻译循环视为错误。成功时会显示每种语言的条目数，以及相应的提示性警告。它也会检查行内标签的类型和顺序是否与原文一致、译文是否在原文没有文字的标签外侧位置添加了文字，以及 `<code>` 内的文字是否与原文相同。

`pnpm run validate` 会通过 `scripts/variables.mjs` 检查是否只使用了支持的变量，以及原文和译文的变量集合是否一致。含变量的键在标签和变量之外必须至少包含一个 ASCII 字母。`pnpm test` 会检查内置译文能否通过用户词典的验证，包括对链接中名称的检查。

另一方面，它**不会检查**分区的放置位置、键的缩进，以及区域设置目录名与 `languages.json` 中代码的对应关系。这 3 点需要人工确认。

CI 会对每个 Pull Request 运行上述词典验证和测试，以及 JavaScript 语法检查（`node --check`）。在本地先运行可以减少来回修改。

## Pull Request

- 请从 `main` 创建工作分支，并向 `main` 创建 Pull Request。
- `main` 会积累下一次发布要包含的变更。Pull Request 使用 squash 合并。
- 发布由维护者负责。合并提升 `manifest.json` 版本的 Pull Request 后，在 `main` 上打 `vX.Y.Z` 格式的标签，发布用的 zip 就会自动生成。
- 提交信息请使用英文书写。
- 一个 Pull Request 只包含一个逻辑上的变更。某个页面的词典添加、错误修复和文档更新应该是 3 个 Pull Request，而不是 1 个。
- 如果有相关的 Issue，请附上链接。
- CI 必须通过。
- 对于翻译变更，附上变更前后的截图会非常有帮助。

## 许可证

你提交的贡献将被视为同意按照本项目的 [MIT 许可证](/LICENSE)进行授权。
