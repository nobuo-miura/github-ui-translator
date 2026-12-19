[English](translation-scope.md) | [日本語](translation-scope.ja.md)

# Translation Scope

This document explains what GitHub UI Translator translates and what it intentionally leaves unchanged.
For implementation details, see `content.js` and `dictionaries/ja.json` (other language dictionaries follow the same format).

The extension uses its dictionary only for fixed GitHub UI text. User-created content and dynamic text are generally left in the original language.

## Core principles

- **Allowlist-based scanning**: The extension scans only semantic HTML elements and ARIA roles such as `nav`, `header`, `button`, and `role="tab"`. The allowlist generally does not rely on CSS class names or `data-testid` attributes.
- **Exact matches only**: Visible text and supported attribute values are replaced only when they exactly match a dictionary key after trimming leading and trailing whitespace. For visible text only, consecutive whitespace—including line breaks—is also collapsed to a single space before lookup. Attribute values such as `aria-label`, `placeholder`, button `value`, and `data-disable-with` retain their internal whitespace. If there is no match, the original value remains unchanged.
- **User-created content is excluded**: The extension actively excludes content such as READMEs, issue bodies, comments, code blocks, file names, repository names, user names, and Wiki page titles, even when the text exactly matches a dictionary key.
- **Submitted values stay in English**: `<input type="submit">` uses `value` both as the label and as the submitted value. A submit button with a `name` sends its `value` when pressed, and form data can be built on any path (for example, in a click handler outside the `submit` event), so the extension does not translate its `value` or `data-disable-with`. Submit buttons without a `name`, and `type="button"` / `"reset"`, are not submitted, so they are translated.

## What is translated

Fixed GitHub UI text—such as navigation items, buttons, headings, labels, and form descriptions—is added to the dictionary after being verified on each supported page. Run `node scripts/validate.mjs` to see the current entry count for each language. Every bundled language dictionary is validated to contain exactly the same set of keys.

The main supported areas, corresponding to section headings in `dictionaries/ja.json`, include:

- **Repositories**: Repository navigation tabs such as Code, Issues, Pull requests, Discussions, Actions, Projects, and Wiki; issue and pull request lists, detail pages, and creation forms; the Markdown editor toolbar; diffs; Discussions; the Wiki editor and empty-state landing page; Milestones; and Labels
- **Repository administration**: Settings pages including General, Access, Danger Zone, Rules, Actions, Pages, secrets and variables, deploy keys, webhooks, Copilot, advanced security, collaborators and teams, and moderation options; Insights pages including Pulse, Community, Graphs, and Network; and Security pages
- **Personal and organization areas**: User settings including Public profile, Account, Appearance, Accessibility, Notifications, Billing, Emails, Password and authentication, SSH and GPG keys, Credentials, Repositories, Organizations, Code security, Applications, Codespaces, and Packages; as well as organization landing pages, Settings, People, Repositories, Sponsoring, Packages, and Actions Insights
- **Other areas**: Models, search, feedback, cookie consent, the footer, and common UI text

## What is not translated, and why

### 1. Dynamic text containing numbers, dates, or counts

Dynamic strings such as `"3 commits"` and `"opened 2 days ago"` are not translated.

- Because translation requires an exact dictionary match, strings containing variable numbers do not match dictionary entries.
- Relative times such as `opened 2 days ago` are rendered inside the Shadow DOM of GitHub's `<relative-time>` custom element. Standard DOM traversal cannot reach that text, and the element periodically renders it again, overwriting any attempted change.

The extension briefly included a `patterns` mechanism that used regular expressions to translate text containing numbers, such as `"3 commits"`. It was removed for the following reasons:

1. The only strings that could be translated safely were effectively limited to cases such as "commits" and "1 participant," which did not justify the implementation and maintenance cost.
2. Star, fork, and watch counts, along with pull request count badges, generally split their text across multiple text nodes and could not be handled by the mechanism.
3. Numeric information remains understandable in English, so leaving it untranslated has little effect on usability.

### 2. User-created content

The following content is intentionally excluded even when its text exactly matches a dictionary key.

| Content | How it is excluded |
|---|---|
| README, issue, comment, and code block content | Exclude elements inside `.markdown-body`. On pages where GitHub shows its own fixed descriptions in `.markdown-body`, only elements matching an allowed selector that names `.markdown-body` explicitly are excepted (the field descriptions on the new advisory form) |
| Repository name links | Exclude `[data-hovercard-type="repository"]` |
| Rows in the global repositories list (`/repos`): owner/repo names and descriptions | Exclude `[class*="ReposListItem-module"][class*="NwoTitle"]` and `[class*="ReposListItem-module"][class*="FormattedDescription"]` (matches both the old and new CSS Modules class name formats). The organization repository list (`/orgs/<org>/repositories`) is excluded with `[class*="ReposListContainer"] li h4` and `[class*="ReposListContainer"] [class*="FormattedDescription"]` |
| User name links | Exclude `[data-hovercard-type="user"]` |
| Issue, pull request, and discussion titles | Exclude `<bdi>` (which GitHub uses for bidirectional text isolation) and the `.markdown-title` class (detail-view headings and sticky headers, the "Link an issue" menu under a pull request's Development section, and anywhere else the title is reused). The new pull request page renders its title with the CSS Modules class `markdownTitle__<hash>`, so `[class*="markdownTitle__"]` is excluded too |
| Issue template names and descriptions (`name:` / `description:`) | On `/issues/new/choose`, exclude template links by URL pattern; in the picker dialog opened from list views, exclude item titles and descriptions inside `[data-testid="template-list"]` |
| Issue form content (labels, descriptions, and Markdown defined in YAML) | Exclude `[class*="formElementsContainer__"]` (shared by the `/issues/new` page and the create dialog) |
| Branch and tag names in the ref selector popup | Exclude `[data-testid="overlay-content"][aria-labelledby^="ref-picker-"] [role="menuitemradio"]` (the dialog's `aria-label` is not used because the extension translates it) |
| Options and the selected branch name in the legacy branch menu (`<ref-selector>`, such as the menu for switching the default branch in repository settings) | Exclude `ref-selector [role="menuitemradio"]` and `details:has(> details-menu > ref-selector) > summary [data-menu-button]` |
| Pull request base/head branch names (PR detail header, PR hovercards, etc.) | Exclude `.commit-ref` and the `tool-tip[for^="base-ref-"]` / `tool-tip[for^="head-ref-"]` elements that duplicate the branch name for screen readers |
| Source branch picker on repository Settings > Pages (options and the selected branch name) | Exclude `#pages_select_branch-list [role="option"]` and `#pages_select_branch-button` |
| Filter panel options on the Actions list (`/actions`, `/actions/workflows/<file>`): workflow, branch, and actor names | Exclude `[data-testid="filtered-action-list"] [role="option"]` on these paths only (fixed Status and Event values stay in English as well) |
| Custom Discussion category names (lists, the heading of a per-category page, the "Category" change menu on a discussion, etc.) | `isCustomDiscussionCategory` excludes every category except GitHub's six standard ones (Announcements, General, Ideas, Polls, Q&A, Show and tell), judging links by their URL slug and the change menu by the category name inside each button |
| Milestone and project names in the sidebar picker menus | Exclude `#milestone-select-menu .select-menu-item:not(.select-menu-new-item-form)` and `#projects-select-menu [role="menuitemcheckbox"]` |
| Parent team picker on the organization team create and edit pages (team names in the options, and in the button after one is selected) | Exclude `#team-search-results [role="menuitemradio"]`, and `#team-search-button-text` while an option is selected (`aria-checked="true"`) |
| Organization team names (rows in the team list, breadcrumbs on team pages) | Exclude links to `/orgs/<org>/teams/<slug>` without a query by URL pattern. Team tabs (`/teams/<slug>/members` etc.) and role filters (`?query=role:…`) are still translated |
| Compare ranges (branch and tag names) listed on the compare page, such as "Example comparisons" | Exclude links to `/<owner>/<repo>/compare/<range>` by URL pattern. Links with `?expand=1` (such as "Compare & pull request") are still translated |
| Workflow names in Actions run lists (all workflows and per workflow) | On `/actions` and `/actions/workflows/<file>` only, exclude `li strong` in each row, and the page title (`h1[data-component="PH_Title"]`) on per-workflow pages |
| Team name and description in the sidebar of organization team pages | On team pages (`/orgs/<org>/teams/<slug>` and below) only, exclude `.Layout-sidebar .border-bottom > h2` and `.Layout-sidebar p.description` |
| Repository rows on the "Set values" tab of organization custom properties (names, descriptions, and property values) | Exclude `[data-testid="targets-properties-list"] li` (fixed text such as "No properties" stays untranslated too) |
| Custom property names, descriptions, and options (the "Properties" tab list, the form for setting values, and the property detail page) | Exclude `[data-testid="repos-definitions-list"] li` and `[data-testid="property-row"]`. Exclude links to the detail page (`/settings/custom-property/<name>`) by URL pattern, and on the detail page only, the page title (`h1[data-component="PH_Title"]`) and the last breadcrumb |
| Options and default values in the custom property create and edit form | On the create and edit pages only, exclude `[data-testid="property-definition-form"] li` (option list), `button[aria-labelledby="property-default-value-label"]` (default value button), and `[data-testid="filtered-action-list"] [role="option"]` (default value candidates). On the page for setting values (`/settings/custom-properties`), the option candidates rendered in a Portal (`[data-testid="filtered-action-list"] [role="option"]`) are excluded too |
| Member options (user names) for excluding members from auto assignment on the team code review settings page | Exclude `[role="menuitemcheckbox"] .select-menu-item-text` on that page only |
| Issue type, field, and field value options in the issue sidebar | Exclude `[data-testid="item-picker-root"] [role="option"]` |
| Field names and values under "Fields" in the issue sidebar | Exclude `[class*="issueFieldLabel__"]` and `[class*="issueFieldValueText__"]` |
| Issue type names set on issues (below the title and in the sidebar of the issue page, and in issue lists) | Exclude `[class*="issueTypeTokenContainer__"]` |
| File names in the tooltips of pending comment headings in the review popup | Exclude `h3 > a[href*="/changes#r"] + [data-component="Tooltip"]` (the link itself is excluded as a pull request link) |
| Type names, field names, descriptions, and options on the Issue types / Issue fields settings pages (personal and organization) | Exclude name links (`/settings/issue-types/<id>`, `/settings/issue-fields/<id>`) by URL pattern, and on these pages only, list descriptions (`li[data-testid] > span`), options (`[class*="prc-Token-"]`), and pinned field names (`[class*="PinnedIssueFieldItemContent"]`) |
| Saved issue view names in the views list (`/issues/views`) | Exclude links matching `/issues/views/<id>` (numeric or base64, excluding `new`) by URL pattern |
| SelectPanel option rows ("Add target", "Add environments", etc.) on the ruleset editor (`/settings/rules/…`) | Exclude `[data-testid="filtered-action-list"] [role="option"]` (environment / team / user / ref names) |
| Links to individual issues, pull requests, discussions, and commits | Exclude matching URL patterns such as `/issues/N` |
| Wiki page names in headings, sidebars, and tables of contents | Exclude `.gh-header-title`, `.js-wiki-sidebar-toc-container`, and matching internal Wiki links |
| Security advisory titles (the advisory list and the Security overview) | Exclude links to `/<owner>/<repo>/security/advisories/GHSA-…` by URL pattern |
| Repository options in the dialog for choosing target repositories on rulesets and Actions policies (repository names) | Exclude `[data-testid="repos-picker-dialog-body"] [role="option"]` |
| Ruleset and Actions policy names (links in each list row) | Exclude links to `/settings/rules/<id>` and `/settings/actions/rules/<id>` (repositories and organizations) by URL pattern |
| Organization repository policy names and runner group names (links in each list row) | Exclude links to `/organizations/<org>/settings/policies/repositories/<id>` and `/organizations/<org>/settings/actions/runner-groups/<id>` by URL pattern |
| Descriptions of saved issue views in the views list | Exclude `[class*="viewDescription__"]` on `/issues/views` |
| Sign-in locations (city names) in the Sessions list | Exclude `.Box-row .flex-auto > strong.d-block` on `/settings/sessions` |
| Key names in the SSH and GPG key lists (email addresses and similar for GPG) | Exclude `li[id^="ssh-key-"] strong.d-block` and `li[id^="gpg-key-"] strong.d-block` on `/settings/keys` |
| Release names (title links and the table of contents on the release list, and the heading on the release page) | Exclude links to `/releases/tag/<tag>` by URL pattern; on the release list (`/releases`), exclude the hidden heading of each section (`section[id^="release-"] > h2.sr-only`) and the table of contents links to each section (`a[href^="#release-"]`); and on the release page (`/releases/tag/<tag>`) exclude `main .border-top > h1.sr-only` and `main .Box-body h1`. Tags may contain slashes, such as `storage/v1.2.3`, so the tag part is not limited to one path segment |
| File and directory names in repository listings | Exclude links matching `/tree/` and `/blob/` URL patterns |
| Automation names (links in the automations list and elsewhere) | Exclude links matching `/agents/automations/<ID>` (not `/new` or the Edit and version links on the detail page) |
| React partials during hydration | Exclude `react-partial:not(.loaded)`. Rewriting server-rendered HTML before React hydration completes causes a hydration mismatch that can break the partial (e.g. the global search button disappearing on a cold browser start). Once GitHub marks a partial with the `loaded` class, it is translated |
| Global navigation header | Translated by default, but only after its `react-partial` finishes hydration (see above). Translation can be turned off from the popup, which excludes `header[role="banner"]` entirely |
| Global search UI | Exclude the search trigger button, `qbsearch-input`, and `modal-dialog#search-suggestions-dialog` to prevent interference with initialization and protect user, organization, and repository names |
| Inline code and code blocks | Exclude `pre` and `code` elements |
| Editable fields such as bios and comment bodies | Exclude `[contenteditable="true"]`. Text inside `<textarea>` elements (their initial value) is never rewritten, whether the scan starts at the textarea or at an ancestor |
| `<option>` elements without a `value` attribute (their text is the selected value and the submitted form value) | Exclude `option:not([value])` on every page |
| Metric explanation dialogs of the CVSS calculator on security advisories (definitions from the CVSS specification) | Exclude `severity-selection-next .Overlay-body li` under `/security/advisories`, so a value name such as `<strong>Network</strong>` is not translated alone inside an English definition |
| The linked billing name, user name, and address on the organization payment information page | Exclude `.js-billing-information-linking-summary ul` on `/organizations/<org>/settings/billing/payment_information` |
| Source repository candidates (repository names and descriptions) and the selected value in organization discussion settings | Exclude `#org-level-repository-menu-list` on `/organizations/<org>/settings/discussions`. The display in the select button (`#js-selected-repository-name`) is translated only while it shows the fixed label "Choose a repository" |
| Automation names (detail page heading, options in the Automation menu on the runs page) | On the detail page (`/agents/automations/<ID>`), exclude `header[class*="TitleRow__"] > h2`. On the runs page (`/agents/automation-runs`), `isAutomationRunsAutomationFilterOption` excludes options in the menu opened by the first button in the filters group (`[class*="filters__"]`) |
| PR artifact names (heading, switcher button, sidebar tooltip) | Exclude `#selected-artifact-heading`, `[class*="Switcher__"] [data-component="text"]` (only on the artifacts page, `/pull/<number>/artifacts`), and `[class*="actionRow__"]:has([class*="ArtifactName__"]) > [class*="TooltipV2-Tooltip-"]`. Names in the sidebar and the switcher menu are protected as links to the pull request |
| Repository topics | Exclude `[class*="prc-TopicTag-TopicTag-"]` |
| Owners (user and organization names) on the new repository pages | Exclude `#owner-dropdown-header-button [data-component="text"]` and `[role="menu"][aria-labelledby="owner-dropdown-header-button"]` on `/new`, `/new/import`, and `/organizations/<org>/repositories/new` |
| The scope name in each row of the Billing budgets table (account, organization, or repository name) | Exclude `strong[class*="NamePart__"]` on `/settings/billing/budgets` (and the same for organizations). Product names (`NamePart__` on `span`) are translated |
| Repository names in the usage table on the Billing overview | Exclude `[class*="nameText__"]` on `/settings/billing` (and the same for organizations), so the names stay unchanged even if an ancestor of the table becomes translatable |

## Implementation details

The following sections are primarily intended for maintainers. They describe cases the extension cannot translate and the limited exceptions to its general design rules.

### Text split across multiple nodes

Even when text represents a single phrase, exact matching cannot handle it if GitHub splits the phrase across multiple text nodes.

- Example: `"Save"` and `" changes"` are separate nodes. Because "Save" is also used independently on other pages, translating it alone would produce a mixed-language label such as "保存 changes."
- Example: `"3"` and `" stars"` are separate nodes in a count label.
- Example: `"Ruleset"` and `" Name"` are separate nodes.
- Example: Links in a Wiki sidebar table of contents use user-created headings as their link text.

`content.js` scans each text node independently. It trims surrounding whitespace, collapses consecutive whitespace—including line breaks—to a single space, and then checks whether the resulting string exactly matches a dictionary key.

As a result:

- It does not combine adjacent text nodes into a single phrase for translation.
- Translating only one node could produce a confusing mixed-language label such as `"保存 changes"`.

Supporting combined or reordered nodes would require a broader design change: the extension would need to determine which adjacent nodes form a single sentence and replace their content without breaking event handlers or React's DOM reconciliation. The added complexity is not justified by the limited benefit, so this behavior is intentionally unsupported.

### Elements without ARIA attributes or semantic tags

The extension does not translate plain `<div>` or `<span>` elements that can be identified only through CSS classes such as `class="f6 tmp-mb-3 color-fg-muted"`. CSS classes can change during GitHub refactoring, making them fragile selectors and conflicting with the project's policy of avoiding CSS-class dependencies.

### Limited implementation-specific exceptions

The extension generally avoids CSS class names and `data-testid` attributes, but it relies on a small number of GitHub-specific markers for the following purposes.

#### Excluding user-created content and temporary elements

- `.gh-header-title` for Wiki page titles
- `.js-wiki-sidebar-toc-container` for automatically generated Wiki tables of contents
- `include-fragment`, GitHub's custom element for deferred content, to prevent mistranslation and flickering of loading placeholders
- `react-partial` and its `loaded` class, GitHub's marker for React hydration completion, to postpone translation until touching the DOM is safe. If GitHub renames this marker, the affected partials simply stay untranslated
- `header[role="banner"]` to exclude the global header entirely when its translation is turned off from the popup
- The global search trigger button, `qbsearch-input`, and `modal-dialog#search-suggestions-dialog` to prevent interference with initialization and display control and to avoid mistranslating search suggestions

These safeguards reduce the risk of mistranslation; they do not guarantee that user-created content can never be translated. If a GitHub DOM change causes an exclusion to stop matching, a string inside an allowlisted ancestor or element could be translated when it matches a dictionary key.

#### Extending translation on a verified page

Each of these is limited to settings pages that have been individually verified to contain no user input, and is needed because the description text for each setting lives in a bare `<span>` / `<div>` container.

- `[data-component="FormControl.Caption"]` / `[data-component="RadioGroup.Caption"]` on ruleset creation/editing pages and Agent suggestions for issues (`/settings/suggestions`). These attributes are part of Primer's published component interface and are expected to be more stable than an internal `data-testid`.
- `[class*="Description-module__Box__"]` / `.descriptionBox` on repository Settings > Copilot pages (`/settings/copilot/…`). Each feature setting's description sits in this container. GitHub changed its CSS Modules class name format, so the current pages are matched by the unhashed `descriptionBox` class.
- `[data-component="Banner.Content"]` / `[class*="ToggleSwitch-StatusText"]` on repository Settings > Copilot pages (`/settings/copilot/…`). On the code review settings, the banner for accounts without Copilot puts its text directly in Banner.Content instead of Banner.Description, and each setting's toggle state (On, Off) sits inside the ToggleSwitch.
- `[class*="topBox__"]` / `[data-component="Banner.Description"]` on Settings > Copilot pages (`/settings/copilot/…`): the introduction at the top of the organization cloud agent settings (`/copilot/coding_agent`) and the body of the banner about moved settings.
- `p` on `/settings/suggestions` and `/settings/copilot/…`; `span` on `/settings/copilot/features` only (feature names, badges, and descriptions are all bare `<span>`, so this is limited to that single page).
- `.FormControl-caption` on repository Settings > Actions (`/settings/actions`): the descriptions under radio buttons and checkboxes such as Actions permissions.
- `#settings-frame .f5` / `#settings-frame .f6` / `.FormControl-caption` on user Settings > Accessibility (`/settings/accessibility`): the description of each setting and of its options.
- `.note` / `#labels .Label` / `#toggle_visibility_label` on user Settings > Emails (`/settings/emails`): the item descriptions, the badges next to email addresses, and the "Keep my email addresses private" heading. `p` as a whole is not allowed because some `<p>` contain email addresses. A `<p>` that matches a selector allowed for the page is left out of the default `p` exclusion.
- `.error` / `.note` / `.FormControl-caption` on the personal scheduled reminder form (`/settings/reminders/<org>`): validation errors, item descriptions, and the team field caption. The organization link and the team slug field are not covered.
- `p` / `#settings-frame` on user Settings > Appearance (`/settings/appearance`). The page shows only fixed choices and descriptions for theme, contrast, emoji, and tab size, with no user input, so the whole settings body is allowed. Fixed `<option>` labels with an explicit `value` are translated while preserving their submitted values.
- `p` / `.note` / `.Label` / `.Overlay-titleWrap` / `.webauthn-sorry` / `.webauthn-request-interaction` / `.js-webauthn-message` on user Settings > Password and authentication (`/settings/security`): the description of each sign-in and two-factor method, status badges, the two-factor descriptions, the disable confirmation heading, and the security key registration messages. The list of registered security keys (`.js-u2f-registrations`) is excluded because it shows user-given nicknames.
- `p` / `small` on user Settings > Sessions (`/settings/sessions`): the descriptions and each session's status (active, stale, Your current session, and so on). The sign-in location at the start of each row (the city, `.Box-row .flex-auto > strong.d-block`) is excluded because a place name can match a dictionary key.
- `[class*="heading__"]` / `[class*="description__"]` / `[class*="usageHeading__"]` / `[class*="subtitle__"]` / `[class*="headerText__"]` / `[class*="headerAmount__"]` / `[class*="TooltipV2-Tooltip"]` / `[class*="totalTextDescription__"]` / `[class*="barTitle__"]` / `p` on the Billing overview (`/settings/billing`, and the same under `/organizations/<org>/`). The page is built with React, so card and usage headings and descriptions, table column headers, tooltips, and (on the free plan) the labels next to amounts and the usage bar titles are matched by the stable part of their CSS Modules class names. `p` is also allowed because all text in the "Included usage and credits" dialog opened by the details button is in `<p>`. Repository names in the usage table (`nameText__`) are excluded.
- `[class*="description__"]` / `[class*="TooltipV2-Tooltip"]` on the Billing budgets page (`/settings/billing/budgets`, and the same for organizations): the page description and tooltips. The budget table already has an `aria-label`, so it is covered. The scope name in each row (`strong[class*="NamePart__"]`: account, organization, or repository name) is excluded.
- `[class*="BudgetSubTitleBox__"]` / `[class*="BundleBudgetText__"]` / `[class*="FormControl-Caption"]` / `[class*="SubTitle__"]` / `.BannerDescription` / `[class*="alertText__"]` on the Billing new budget form (`/settings/billing/budgets/new`, and the same for organizations): the budget type and scope descriptions, the AI credits budget note, and the descriptions, notice, and alert text on the configure step. Input values such as the budget amount are not covered.
- `p` / `.fgColor-muted` / `[class*="FormControl-Caption"]` / `[class*="TooltipV2-Tooltip"]` / `[class*="PageHeader-PageHeader"] span` on the new Actions policy page (`/<owner>/<repo>/settings/actions/rules/new`, and the same under `/organizations/<org>/…`): the page heading, descriptions, section prompts and notes, and rule descriptions. The workflow `Label` and the filter summary are not covered because they can show workflow and repository names. The page heading is not covered on existing policies because it is the policy name.
- `p` / `.fgColor-muted` / `[class*="FormControl-Caption"]` / `[class*="TooltipV2-Tooltip"]` / `div.Box-title` / `[class*="RulesetLabel__"]` on existing Actions policy pages (`/<owner>/<repo>/settings/actions/rules/<id>`, and the same under `/organizations/<org>/…`): the target repository summary, section prompts, rule descriptions, tooltips, the "Allowed events" box heading, and the enforcement status badge next to the heading. The policy name in the heading and the workflow `Label` are not covered.
- `.fgColor-muted` / `[class*="FormControl-Caption"]` / `[class*="prc-Flash-Flash"]` on organization repository policy pages (`/organizations/<org>/settings/policies/repositories/new` and `<id>`): section descriptions, policy descriptions, and the warning shown before an upgrade.
- `.Overlay-body` / `.FormControl-caption` on organization member privileges (`/organizations/<org>/settings/member_privileges`): the body of the dialogs that confirm a base permission change, and the descriptions of the app access request options.
- `p` / `.js-org-level-discussion-form li` on organization discussion settings (`/organizations/<org>/settings/discussions`): the descriptions and the notes shown after checking the box to enable discussions. The source repository candidates and the selected repository name are excluded.
- `p` / `.descriptionBox` / `[class*="ToggleSwitch-StatusText"]` / `main form > div > span.fgColor-muted` / `main form > div.text-italic` / `[class*="timelineItemBody__"] .tmp-mt-1.tmp-mb-3` on the new repository and import pages (`/new`, `/new/import`, `/organizations/<org>/repositories/new`): the introduction, the required fields note, the repository name suggestion, setting descriptions, and toggle states.
- `[data-component="Flash"]` / `[data-component="FormControl.Caption"]` / `[class*="sectionWrapper__"] > span` / `[class*="InfoMessage__"]` on the import page (`/new/import`) only: the end-of-support notice, visibility descriptions, the hint below the source URL, and the message about where the repository is created.
- `p` / `.FormControl-caption` / `#codespaces-organization-settings > div > .flex-column > span` / `#organization-codespaces-allowed-description` on organization Codespaces settings (`/organizations/<org>/settings/codespaces`): the access description and option descriptions, the terms agreement, and the Codespace ownership descriptions. The spans are limited by position and id so that names of selected members and teams are not picked up.
- `.listgroup-item-title` / `.flash` on the organization profile (`/organizations/<org>/settings/profile`): the names of the terms of service types (Standard and Corporate) and the warning in the rename dialog.
- `p` / `.form-checkbox .note` / `.SelectMenu-title` / `.SelectMenu-blankslate` / `.comment-form-error` / `.js-releases-marketplace-publish-preview .flash` / `.js-releases-marketplace-publish-preview .Box-row > .color-fg-muted` / `.float-left > span.text-bold.d-inline` on the release create and edit pages (`/releases/new`, `/releases/edit/<tag>`): tag status messages, attachment errors, the sidebar guidance, checkbox descriptions, the branch picker heading and its empty message, body errors, the check results and field names in the Marketplace publishing section, and the sidebar guidance headings. The action.yml values (such as the action name and description), the release notes body, the title field, and the uploaded asset rows (file names) are not covered.
- `ul.Box--responsive > li.Box-row` on the repository Security overview (`/<owner>/<repo>/security` only): the list of security features with their names, status, and descriptions. It shows only fixed GitHub text with no user input. The advisory rows on the same page (such as severity labels) and pages under it, such as the alert lists, are not covered.
- `.Subhead-description` on the Security Advisories list (`/security/advisories`): only the page description, because each row is an advisory title. `p` / `.Subhead-description` / `severity-score` / `severity-selection-next summary` / `.comment-form-error` / `.discussion-sidebar-item > .text-bold` / `.form-group-header > .markdown-body.note[id^="description-"]` on the new advisory form (`/security/advisories/new`): descriptions, the CVSS score display, the calculator heading, body errors, the sidebar heading, and the fixed descriptions under the Summary, Details, and other fields.
- `p` / `.flash` / `.FormControl-caption` / `.Box-header .Box-title` / `span.Box-row` on organization Settings > Billing > Payment information (`/organizations/<org>/settings/billing/payment_information`). Descriptions and empty-state messages sit in `<p>` elements without stable classes, so `p` is allowed. The list showing the linked billing name, user name, and address (`.js-billing-information-linking-summary ul`) is excluded.
- `p` on package settings (`/users/<user>/packages/<type>/<name>/settings`, and the same under `/orgs/<org>/…`): the descriptions for the repository source, access management, visibility, and deletion.
- `p` / `[class*="ProjectSettingsCard__"]` / `[class*="FormControl-Caption"]` / `.Overlay-body li:not([role]):not(:has(> :not(svg, label)))` on project settings (`/users/<user>/projects/<n>/settings`, and the same under `/orgs/<org>/…`): the settings cards (copy, visibility, close, and delete, which show only fixed text), the form descriptions, and the body of the "Make a copy" dialog. Only known explanatory text is translated, and only in `li` elements whose direct children are limited to an icon `svg` and a checkbox `label`. Listboxes, menus, options, and `li` elements with roles or other child elements inside the dialog body are excluded to protect owner names.
- A description that includes links can be translated as a single sentence when its tagged dictionary key matches and the translation fits the existing text nodes. Whole-sentence replacement is skipped when the translation cannot be split safely across a line break.
- `[data-testid="mini-status"] p` (the cards in the merge box of the new pull request page). These cards show only fixed text such as "No approvals required" in `<p>`, so they are left out of the `p` exclusion on every page.
- `[data-component="Label"]` on issue and pull request pages only (status badges such as "Resolved" on conversations and "Owner" on comments). Labels that users add are a separate component, `prc-Token-IssueLabel`, which stays excluded.
- On the repository automations page (`/<owner>/<repo>/agents/automations`): the page heading and description (`[class*="prc-PageHeader-Title-"]`, `[class*="prc-PageHeader-Description-"]`), section headings (`h3[class*="SectionHeading__"]`), the groups description (`header[class*="AutomationsHeader__"] > p`), and empty-state messages (`[class*="prc-Blankslate-Heading-"]`). Automation and group names are not covered.
- On the automation detail page (`/<owner>/<repo>/agents/automations/<ID>`): detail labels (`dl[class*="Rows__"] dt`), the approval value (`[class*="ApprovalValue__"]`), card and section headings (`section[class*="Card__"] h3`), trigger card names (`[class*="SummaryCopy__"] > [class*="Title__"]`), the API run card description and docs link, and empty-state messages. Trigger card descriptions can contain the user's settings, so only the API run card (identified by the `<summary>` icon, `summary:has(> svg.octicon-code)`) is covered. The instructions (prompt) are excluded by `.markdown-body`.
- On the automation runs page (`/<owner>/<repo>/agents/automation-runs`): the page heading and description, `label`, placeholders, and empty-state messages (`[class*="prc-Blankslate-Heading-"]`, `[class*="prc-Blankslate-Description-"]`).
- On the new automation page (`/<owner>/<repo>/agents/automations/new`): the page heading and description, `label`, `legend`, placeholders, `[data-component="FormControl.Caption"]`, the trigger and tool section headings and descriptions (`[class*="sectionHeaderContent__"]`), empty-state messages (`[class*="emptyState__"]`, `[class*="emptyStateFooter__"]`), and the AI credit limits heading and description (`[role="group"] > span[class*="label__"]`, `[role="group"] > p[class*="subtitle__"]`). The entered name and prompt and the list of selected triggers and tools are not covered.
- On the overview tab of the new pull request page (`/pull/<number>`, not other tabs such as `/files`): the headings and descriptions of the merge requirement cards (`[data-testid="for-you-item-title"]`, `[data-testid="for-you-item-subtext"]`), empty-state messages in the right sidebar (`[data-testid="sticky-sidebar"] [class*="emptyState__"]`), and the screen reader label of the Copilot review settings button (`[class*="effortMenu__"] > .sr-only`), and the notice under Copilot review comments (`[class*="automatedComment__body"] > .flex-justify-between > .text-small`; review comments also appear on the Files changed tab, so this element is allowed on every tab of the pull request page). "Review comments" and "Comments" under Activity in the right sidebar link to the pull request itself, so `isUserContentLink` allows them as an exception.
- The warning banner shown on every page after signing in, signing out, or switching accounts in another tab (`.js-stale-session-flash`).
- Fixed text on the repository home page (`/<owner>/<repo>`, `/tree/…`). The page as a whole is not covered, only these elements: the branch and tag count links (`[class*="OverviewContent-module"] > a[href$="/branches"]` and `…[href$="/tags"]`), screen reader headings (`h2[class*="ScreenReaderHeading-module"]`), file list column headings (`table[aria-labelledby="folders-and-files"] thead`), the upload hint (`.repo-file-upload-slate h2`), sidebar headings and the fixed links under About (`SidebarSection-module`, `SidebarAbout-module`), fixed text in the releases, packages, and sponsors sections (`SidebarReleases-module`, `SidebarPackages-module`, `SidebarSponsors-module`), and the descriptions in the Code menu (`[class*="CodeDropdownButton"][role="tabpanel"] p`). File names, commit messages, the repository description, release names, and user names are not covered.
- `[class*="UseActionBanner-module"]` on the repository home page (`/<owner>/<repo>`, `/tree/…`): the banner about using an Action published to the Marketplace. It contains only fixed text.
- `[class*="miniHeaderInner__"] [class*="TooltipV2-Tooltip"]` on pull request pages only: tooltips in the mini header at the top, such as the merge status description and the buttons that open panels. Tooltips outside the header, such as branch names, are not covered.
- `[class*="mergePartialContainer__"] p` / `[data-testid="mergebox-border-container"] > div > .d-flex > span.f6` / `[class*="mergePartialContainer__"] > [data-component="Stack"] > span` in the merge status panel on pull request pages: section descriptions such as "Merging can be performed automatically.", the command line hint, and "Still in progress?" / "Not planning to merge?" at the bottom. The merge confirmation `<span>`, which contains the base branch name, is not included.

### Page-specific scope extensions

Some pages contain fixed headings, labels, and descriptions that are not covered by `nav`, `header`, `button`, ARIA roles, or `[aria-label]`. On individually verified pages, the extension expands the allowlist to elements such as `h1`–`h6`, `label`, `a`, `p`, and `span`. See `EXTRA_SELECTOR`, `EXACT_PATH_EXTRA_SELECTOR`, and `PATTERN_EXTRA_SELECTOR` in `content.js`.

The `p` and `span` elements are enabled only on pages that have been checked to ensure that user-created content does not appear in those elements (see "Extending translation on a verified page" above for the concrete list).

`/branches` and `/tags` are also extended-scope pages (allowing `h1`–`h6`, `label`, `a`, `strong`). Branch and tag names remain protected by the `/tree/` and `/releases/tag/` URL patterns.

The GitHub Sponsors dashboard (`/sponsors/<user>/dashboard/…`) is also extended-scope (allowing `h1`–`h6`, `label`, `a`, `p`, `[data-component="FormControl.Caption"]`). Only the parts users actually author are excluded — not the whole `featured-work` element, which also contains fixed UI (headings, descriptions, the "Edit featured work" button): `featured-work .js-sponsors-sortable-list` (the visible featured repository cards), `#edit-sponsors-featured-work [class*="pinned-item-name"]` (repository names in the picker), and `#edit-featured-sponsorships-dialog` (the sponsor picker dialog).
