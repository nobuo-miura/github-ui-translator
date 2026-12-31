// 同梱の辞書で訳し方を確かめる画面のHTMLと、その確認。時間がかかるので、pages-<番号>.test.mjsに言語を分けて並列に実行する
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { loadPage, readRepoFile, stripTags } from './helpers.mjs';

export const bundled = (code) => JSON.parse(readRepoFile(`dictionaries/${code}.json`).replace(/^\s*\/\/.*$/gm, '')).translations;
// タグと空白を除いて比べる。原文の改行やインデントは、訳しても残ることがあるため
export const flat = (text) => stripTags(text).replace(/\s+/g, '');

let page;
// 確認の途中で失敗したときも、開いたページを閉じる
export const closePage = () => page?.close();

export const GH = 'https://github.com';
export const REPO = `${GH}/octo-org/demo`;
const NWO = { owner: 'octo-org', repo: 'demo' };
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
const WATCHING = 'users are watching this repository. Click to change subscription settings.';
const LAST_USED = 'Last used within the last';
const MAXIMUM = 'Your enterprise has set a maximum limit of <strong>{count}</strong>';
const tooltip = (id, text) => `<span id="${id}" class="prc-TooltipV2-Tooltip-tLeuB">${text}</span>`;
const buttonTooltip = (id, text) => `<button></button>${tooltip(id, text)}`;
// 各画面のHTMLは実際の画面の構造に合わせる。checksは [セレクター, 辞書のキー, 変数の値]、ariaは同じ形でaria-labelを、
// keepsは [セレクター, 訳さずに残す文字列]。残す名前は、どれも辞書のキーと同じ文字にしている
// GitHub Appの「権限とイベント」に並ぶ権限の名前と説明、イベントの名前
const APP_PERMISSION_NAMES = [
  'GitHub App installation repository access',
  'Repository license policy',
  'Single file',
  'API Insights',
  'Blocking users',
  'Campaigns',
  'Copilot content exclusion',
  'Custom organization roles',
  'Custom properties for organizations',
  'Custom repository roles',
  'External custom properties for repositories',
  'Hosted runner custom images',
  'Issue Fields',
  'Issue Types',
  'Network configurations',
  'Organization Copilot metrics',
  'Organization IP allow list',
  'Organization announcement banners',
  'Organization bypass requests for secret scanning',
  'Organization codespaces',
  'Organization codespaces secrets',
  'Organization codespaces settings',
  'Organization credentials',
  'Organization dependabot secrets',
  'Organization dismissal requests for Dependabot',
  'Organization dismissal requests for code scanning',
  'Organization innersource vulnerabilities',
  'Organization private registries',
  'Organization verifiable domains',
  'Self-hosted runners',
  'Plugin gateway connections',
  'Copilot usage records',
  'Custom enterprise roles',
  'Enterprise AI controls',
  'Enterprise Copilot license management',
  'Enterprise Copilot metrics',
  'Enterprise IP allow list',
  'Enterprise Organization and Repository Policies',
  'Enterprise Ruleset',
  'Enterprise SCIM',
  'Enterprise access restrictions',
  'Enterprise billing',
  'Enterprise bypass requests',
  'Enterprise credentials',
  'Enterprise custom organization roles',
  'Enterprise custom properties for organizations',
  'Enterprise innersource vulnerabilities',
  'Enterprise license policy',
  'Enterprise organization installation repositories',
  'Enterprise organization installations',
  'Enterprise organizations',
  'Enterprise people',
  'Enterprise security products',
  'Enterprise settings',
  'Enterprise single sign-on',
  'Enterprise teams',
  'Enterprise two-factor authentication',
  'Enterprise verifiable domains'
];
const APP_PERMISSION_TEXTS = [
  'Workflows, workflow runs and artifacts.',
  'Repository creation, deletion, settings, teams, and collaborators.',
  'Manage agent repository secrets.',
  'View, create, and manage agent tasks in a repository.',
  'Manage agent repository variables.',
  'Create and retrieve artifact metadata for a repository.',
  'Create and retrieve attestations for a repository.',
  'Checks on code.',
  'Access and manage code quality data for a repository.',
  'View and manage code scanning alerts.',
  'Create, edit, delete and list Codespaces.',
  'Manage the lifecycle of Codespaces, including starting and stopping.',
  'Access Codespaces metadata including the devcontainers and machine type.',
  'Restrict Codespaces user secrets modifications to specific repositories.',
  'Commit statuses.',
  'Repository contents, commits, branches, downloads, releases, and merges.',
  'View and manage Copilot cloud agent settings for a repository.',
  'Read and write repository custom properties values at the repository level, when allowed by the property.',
  'Retrieve Dependabot alerts.',
  'Manage Dependabot repository secrets.',
  'Deployments and deployment statuses.',
  'Discussions and related comments and labels.',
  'Manage repository environments.',
  'Manage which GitHub Apps can access a repository',
  'Issues and related comments, assignees, labels, and milestones.',
  'Retrieve license compliance alerts.',
  'Manage a repository\'s merge queues',
  'Search repositories, list collaborators, and access repository metadata.',
  'Packages published to the GitHub Package Platform.',
  'Retrieve Pages statuses, configuration, and builds, as well as create new builds.',
  'Manage classic projects within a repository.',
  'Pull requests and related comments, assignees, labels, milestones, and merges.',
  'Create repositories.',
  'View the repository license policy and check package compliance.',
  'View and manage repository security advisories.',
  'View and manage secret scanning alert dismissal requests',
  'View and manage secret scanning alerts.',
  'Review and manage repository secret scanning push protection bypass requests.',
  'Manage Actions repository secrets.',
  'Manage just a single file.',
  'Manage Actions repository variables.',
  'Manage the post-receive hooks for a repository.',
  'Update GitHub Action workflow files.',
  'View statistics on how the API is being used for an organization.',
  'Manage access to an organization.',
  'Manage agent organization secrets.',
  'Manage agent organization variables.',
  'View and manage users blocked by the organization.',
  'Manage campaigns.',
  'Allow this GitHub App to make Copilot requests billed to the organization where it is installed.',
  'View and manage Copilot Spaces for an organization.',
  'Manage Copilot cloud agent settings for an organization.',
  'Manage Copilot content exclusion rules for the organization.',
  'Create, edit, delete and list custom organization roles. View system organization roles.',
  'Read and write repository custom properties values and administer definitions at the organization level.',
  'Read and write organization custom properties values at the organization level, when allowed by the property.',
  'Create, edit, delete and list custom repository roles.',
  'View events triggered by an activity in an organization.',
  'View and edit external custom properties for repositories, and manage the app installations that provide them, at the organization level.',
  'Manage Copilot Business seats and settings',
  'View and manage hosted runner custom images available to an organization.',
  'Manage issue fields for an organization.',
  'Manage issue types for an organization.',
  'Organization members and teams.',
  'Manage model access for an organization.',
  'View and manage hosted compute network configurations available to an organization.',
  'View organization Copilot metrics.',
  'View and manage an organization IP allow list',
  'View and modify announcement banners for an organization.',
  'Review and manage secret scanning push protection bypass requests.',
  'Manage Codespaces for an organization.',
  'Manage Codespaces Secrets for an organization.',
  'Manage Codespaces settings for an organization.',
  'View and manage organization credentials',
  'Manage Dependabot organization secrets.',
  'Review and manage Dependabot alert dismissal requests.',
  'Review and manage code scanning alert dismissal requests.',
  'View and manage innersource vulnerabilities across the organization',
  'Manage private registries for an organization.',
  'Manage verifiable domains for an organization',
  'Manage personal access token requests from organization members.',
  'View and revoke personal access tokens that have been granted access to an organization.',
  'View an organization\'s plan.',
  'Manage projects for an organization.',
  'Review and manage secret scanning alert dismissal requests',
  'Manage Actions organization secrets.',
  'View and manage Actions self-hosted runners available to an organization.',
  'Manage Actions organization variables.',
  'Manage the post-receive hooks for an organization.',
  'View and manage users blocked by the user.',
  'Manage Codespaces user secrets.',
  'This application will receive your GitHub ID, your GitHub Copilot Chat session messages (not including messages sent to another application), and timestamps of provided GitHub Copilot Chat session messages. This permission must be enabled for Copilot Extensions.',
  'This application will receive bits of Editor Context (e.g. currently opened file) whenever you send it a message through Copilot Chat.',
  'Manage a user\'s email addresses.',
  'View events triggered by a user\'s activity.',
  'A user\'s followers',
  'View and manage a user\'s GPG keys.',
  'Create and modify a user\'s gists and comments.',
  'Interaction limits on repositories',
  'Manage issue fields for a user.',
  'Manage issue types for a user.',
  'Allows access to GitHub Models.',
  'View a user\'s plan.',
  'Manage plugin gateway connections, their MCP configuration, and MCP invocation through them.',
  'Manage a user\'s profile settings.',
  'View and manage a user\'s SSH signing keys.',
  'List and manage repositories a user is starring.',
  'List and change repositories a user is subscribed to.',
  'View enterprise Copilot API usage records.',
  'Manage enterprise custom roles and assignments.',
  'View repository custom properties and administer definitions at the enterprise level.',
  'Manage enterprise-wide AI controls configuration',
  'View Copilot subscription information and manage enterprise Copilot licenses',
  'View enterprise Copilot metrics.',
  'View and manage an enterprise IP allow list',
  'Allows GitHub Apps to manage enterprise policies governing repository and organization actions like creation, permissions, deploy keys, etc.',
  'View and manage rules for enterprise repositories',
  'View and manage enterprise SCIM configuration in an Enterprise Managed User enterprise.',
  'Manage enterprise access restrictions',
  'Access usage, budgets, cost centers, and payment information, and download GitHub Enterprise Server licenses for the enterprise',
  'View delegated bypass requests for enterprise rulesets',
  'View and manage enterprise credentials',
  'Create, edit, delete and list custom organization roles at the enterprise level. View system organization roles.',
  'View organization custom properties and administer definitions at the enterprise level.',
  'View and manage innersource vulnerabilities across the enterprise',
  'View and manage the enterprise license policy',
  'Manage repository access of GitHub Apps on Enterprise-owned organizations. Requesting this permission will prevent it from being installed on other enterprises.',
  'Manage installation of GitHub Apps on Enterprise-owned organizations. Requesting this permission will prevent it from being installed on other enterprises.',
  'Create and remove enterprise organizations',
  'Manage user access to the enterprise',
  'View and manage security products for the enterprise',
  'View and manage general enterprise settings',
  'View and manage enterprise single sign-on configuration',
  'Create, edit, remove and view enterprise teams',
  'View and manage enterprise two-factor authentication configuration',
  'Manage verifiable domains for an enterprise',
  'A GitHub App installation target is renamed.',
  'When this App is deleted and the associated hook is removed.',
  'Security advisory published, updated, or withdrawn.',
  'Deployment protection rule requested for an environment.',
  'Deployment review requested, approved or rejected',
  'License compliance alert closure request was created, cancelled, or received a response (approved or rejected).',
  'Merge Queue entry added',
  'Custom property values are changed for an organization',
  'When a message is dispatched from a repository.',
  'A manual workflow run is requested.'
];
const APP_EVENTS = [
  'Installation target',
  'Security advisory',
  'Branch protection configuration',
  'Branch protection rule',
  'Code scanning alert',
  'Code scanning analysis',
  'Check run',
  'Check suite',
  'Commit comment',
  'Custom property',
  'Discussion',
  'Discussion comment',
  'Dependabot alert',
  'Deploy key',
  'Deployment',
  'Deployment protection rule',
  'Deployment review',
  'Deployment status',
  'Dismissal request code scanning',
  'Dismissal request dependabot',
  'Dismissal request license compliance',
  'Dismissal request secret scanning',
  'Exemption request push ruleset',
  'Exemption request secret scanning',
  'Issue comment',
  'Merge group',
  'Merge queue entry',
  'Organization custom property values',
  'Page build',
  'Personal access token request',
  'Projects v2 item',
  'Projects v2 status update',
  'Pull request review',
  'Pull request review comment',
  'Pull request review thread',
  'Push',
  'Registry package',
  'Release',
  'Repository dispatch',
  'Repository ruleset',
  'Security and analysis',
  'Secret scanning alert',
  'Secret scanning alert location',
  'Secret scanning custom pattern',
  'Secret scanning scan',
  'Team',
  'Team add',
  'Workflow dispatch',
  'Workflow job',
  'Workflow run',
  'Issue relates to',
  'Org block',
  'Repository advisory',
  'Create',
  'Custom property values',
  'Delete',
  'Fork',
  'Gollum',
  'Issues',
  'Label',
  'Meta',
  'Milestone',
  'Member',
  'Membership',
  'Organization',
  'Projects v2',
  'Public',
  'Pull request',
  'Repository',
  'Star',
  'Status',
  'Watch',
  'Issue dependencies',
  'Sub issues'
];
// コントリビューターの画面の期間は、GitHubがブラウザーの言語で表示する
const CONTRIBUTOR_DATES = [
  ['ja', '2026年9月19日', '2026年12月20日'], ['ko', '2026년 9월 19일', '2026년 12월 20일'], ['pt', '19 de setembro de 2026', '20 de dezembro de 2026'],
  ['de', '19. September 2026', '20. Dezember 2026'], ['en', 'September 19, 2026', 'December 20, 2026'], ['ru', '19 сентября 2026 г.', '20 декабря 2026 г.']
];
const PULSE_ITEMS = [
  ['releases published', 'release published'], ['pull requests merged', 'pull request merged'], ['pull requests opened', 'pull request opened'],
  ['issues closed', 'issue closed'], ['issues opened', 'issue opened']
];
const COMMUNITY_CHARTS = [
  ['Contribution activity', 'Count of total contribution activity to Discussions, Issues, and PRs'],
  ['Discussions page views', 'Total page views to Discussions segmented by logged in vs anonymous users.'],
  ['Discussions daily contributors', 'Count of unique users who have reacted, upvoted, marked an answer, commented, or posted in the selected period.'],
  ['Discussions new contributors', 'Count of unique new users to Discussions who have reacted, upvoted, marked an answer, commented, or posted in the selected period.']
];
// 期間の日付は、GitHubがブラウザーの言語の数字だけの表記で表示する
const METRICS_DATES = [['2026/12/1', '2026/12/31'], ['12/1/2026', '12/31/2026'], ['1.12.2026', '31.12.2026'], ['01/12/2026', '31/12/2026'], ['2026. 12. 1.', '2026. 12. 31.']];
const METRICS_CARDS = [
  ['Avg job run time', 'Average run time of jobs in this repository'],
  ['Avg job queue time', 'Average queue time of jobs in this repository'],
  ['Job failure rate', 'Failure rate across jobs in this repository'],
  ['Failed job usage', 'Total minutes used across failed jobs in this repository']
];
const METRICS_COLUMNS = ['Job', 'Has job failures', 'Avg run time', 'Avg queue time', 'Failure rate', 'Runner labels'];
const CODE_SCANNING_TIPS = Object.keys(bundled('ja')).filter((key) => key.startsWith('<strong>ProTip!</strong>') && /CodeQL|code scanning/.test(key));
// チェックの一覧の1行。Reactは、チェック名の後ろの空白や「-」を別々のテキストノードにする
const checkRun = (id, name, state, description = '') => `<li id="${id}" data-testid="check-run-item"><div><a class="avatar" href="/apps/github-actions" aria-label="Avatar"></a><span class="tip prc-TooltipV2-Tooltip-x">@github-actions generated this status.</span></div>
  <span class="run"><span class="name">${name}<!-- --> </span>${state}${description && `<span> <!-- -->- <!-- -->${description}</span>`}</span><a class="details" href="/octo-org/demo/actions/runs/1/job/2">Details</a></li>`;

// CopilotのSettingsの選択メニューの項目（説明の文）
const copilotMenu = (texts) => `<ul role="menu">${texts.map((text, i) => `<li role="menuitemradio" class="prc-ActionList-ActionListItem-So4vC"><div class="prc-ActionList-ActionListContent-KBb8-"><span class="prc-ActionList-ActionListSubContent-gKsFp"><span class="prc-ActionList-Description-Z-EZJ" id="menu${i}">${text}</span></span></div></li>`).join('')}</ul>`;

export const PAGES = [
  {
    name: 'PRの差分', url: `${REPO}/pull/7/changes`,
    body: `<div class="miniHeaderInner__PNUGO_"><div class="metadata__jEOHXh"><span data-component="StateLabel" class="prc-StateLabel-StateLabel-Iawzp" id="state"><svg></svg>Merged</span></div></div>
      <section class="toolbar__UgdeAp"><div class="prc-Stack-Stack-UQ9k6"><div>${buttonTooltip('show', 'Show file tree')}${buttonTooltip('hide', 'Hide file tree')}</div><div>${buttonTooltip('expandTree', 'Expand file tree')}${buttonTooltip('collapseTree', 'Collapse file tree')}</div>
          <div class="show-when-stuck__KRJelx"><div class="pr-title-details__HThJsz"><a href="/octo-org/demo/pull/7">Star</a>${tooltip('title', 'Star')}</div><div class="branches__3hqMzX"><a class="prc-BranchName-BranchName-CMTaU" href="/octo-org/demo/tree/Code">Code</a>${tooltip('branch', 'Code')}</div></div></div>
        <div class="prc-Stack-Stack-UQ9k6"><div class="d-flex flex-items-center hide-sm hide-md">${buttonTooltip('comments', 'Open comments panel')}</div><div class="d-flex flex-items-center hide-sm hide-md">${buttonTooltip('copilot', 'Open Copilot panel')}</div>
          <div class="container-show-on-sm__KdbhTY">${buttonTooltip('settings', 'Diff settings')}</div><div class="container-show-on-sm__KdbhTY">${buttonTooltip('view', 'Open diff view settings')}</div><div class="d-flex">${buttonTooltip('overview', 'Open overview panel')}</div><div class="show-more-menu-on-small__4l8RVM">${buttonTooltip('more', 'More options')}</div></div></section>
      <div id="diff-file-tree-filter"><div class="position-relative">${buttonTooltip('filter', 'Filter options')}</div></div>
      <div class="diff-file-header__CV6GPS"><div class="d-flex flex-shrink-0">${buttonTooltip('collapse', 'Collapse file')}</div><div class="d-flex flex-shrink-0">${buttonTooltip('expand', 'Expand file')}</div>
        <div class="d-flex px-1 flex-items-center overflow-hidden file-path-section__ZYYNNI">${tooltip('path', 'Settings')}</div>
        <div class="d-flex flex-row flex-justify-end"><span class="hideOnNarrowContainer__pY4d8E">${buttonTooltip('ask', 'Ask about this diff')}</span><div class="d-flex flex-items-center gap-2">${buttonTooltip('comment', 'Comment on this file')}${buttonTooltip('options', 'More options')}</div></div></div>
      <div class="gridColumnTemplate__kXqy-c"><div class="d-flex flex-justify-center flex-column"><button><span id="load">Load Diff</span></button><span class="fgColor-muted mt-1" id="large">Large diffs are not rendered by default.</span></div></div>`,
    checks: [['#state', 'Merged'], ['#show', 'Show file tree'], ['#hide', 'Hide file tree'], ['#expandTree', 'Expand file tree'], ['#collapseTree', 'Collapse file tree'], ['#view', 'Open diff view settings'], ['#overview', 'Open overview panel'], ['#comments', 'Open comments panel'], ['#copilot', 'Open Copilot panel'], ['#settings', 'Diff settings'], ['#more', 'More options'],
      ['#filter', 'Filter options'], ['#collapse', 'Collapse file'], ['#expand', 'Expand file'], ['#ask', 'Ask about this diff'], ['#comment', 'Comment on this file'], ['#options', 'More options'],
      ['#load', 'Load Diff'], ['#large', 'Large diffs are not rendered by default.']],
    keeps: [['#path', 'Settings'], ['#title', 'Star'], ['#branch', 'Code']]
  },
  ...[1, 4].map((count) => ({
    name: `マージ済みのPRの会話（チェックが${count}件）`, url: `${REPO}/pull/7`,
    body: `<div class="TimelineItem"><div class="TimelineItem-body"><div class="d-flex"><div class="flex-auto"><div class="f6 Details-content--shown" id="passed"> ${count} ${count === 1 ? 'check' : 'checks'} passed </div></div></div></div></div>
      <div data-testid="mergebox-partial"><div class="mergePartialContainer__aB1cD"><div data-testid="mergebox-border-container"><div class="wrapper__OsSk1Y"><div class="d-flex width-full"><div class="contentLayout__RWjzcl"><div class="flex-1">
        <h3 class="MergeBoxSectionHeading__tjMMZz" id="merged">Pull request successfully merged and closed</h3><p class="fgColor-muted mb-0" id="done">You're all set — the branch has been merged.</p></div></div></div></div></div></div></div>`,
    checks: [['#passed', ...(count === 1 ? ['1 check passed'] : ['{count} checks passed', { count }])], ['#merged', 'Pull request successfully merged and closed'], ['#done', "You're all set — the branch has been merged."]]
  })),
  {
    name: 'Organizationのメンバー一覧', url: `${GH}/orgs/octo-org/people`,
    body: `<ul><li class="d-flex member-list-item"><div class="flex-auto"><span class="d-flex"><div class="css-truncate flex-auto"><a class="f4 d-block" id="name" data-hovercard-type="user" href="/orgs/octo-org/people/Star">Star</a><span class="color-fg-default" id="login">Code</span></div>
      <div class="text-left color-fg-muted f5" id="visibility"><svg></svg> Private </div>
      <div class="text-left member-meta f5"><details><summary class="btn-link" role="button">Private</summary><details-menu role="menu"><div class="select-menu-header"><span class="select-menu-title" id="title">Organization visibility</span></div>
        <button role="menuitemradio"><div class="select-menu-item-text"><span class="description" id="public">Your membership is visible to everyone and is displayed on your public profile.</span></div></button>
        <button role="menuitemradio"><div class="select-menu-item-text"><span class="description" id="private">Your membership is only visible to other members of this organization.</span></div></button></details-menu></details></div>
      <div class="text-left color-fg-muted f5" id="role"> Owner </div></span>
      <div class="tmp-pb-3"><div class="Stack gap-1 color-fg-muted f6"><!-- -->Membership via:<div class="Stack gap-1 color-fg-default text-bold" id="direct"> direct assignment </div><div class="Stack gap-1 color-fg-default text-bold" id="team"> Settings </div><div class="Stack gap-1"><a id="teamLink" href="/orgs/octo-org/teams/star">Star</a></div></div></div></div></li></ul>`,
    checks: [['#visibility', 'Private'], ['#role', 'Owner'], ['#title', 'Organization visibility'],
      ['#public', 'Your membership is visible to everyone and is displayed on your public profile.'], ['#private', 'Your membership is only visible to other members of this organization.']],
    keeps: [['#name', 'Star'], ['#login', 'Code'], ['#direct', 'direct assignment'], ['#team', 'Settings'], ['#teamLink', 'Star']],
    extra: (dict) => assert.equal(page.document.querySelector('.Stack').firstChild.nextSibling.nodeValue.trim(), dict['Membership via:'])
  },
  {
    name: 'Organizationのリポジトリ一覧の検索欄', url: `${GH}/orgs/octo-org/repositories`,
    body: `<div role="form"><div class="styled-input-container Box_0__HkKqOF"><div class="styled-input-content Box_1__kjXarr"><span class="text-block" id="colored">Star</span></div>
      <div class="Box_2__oyay5f"><div class="Box_3__EZ1k1_"><span id="measured">Star</span></div><input id="search" role="combobox" placeholder="Search repositories" value="Star"></div></div></div>`,
    keeps: [['#colored', 'Star'], ['#measured', 'Star']],
    extra: (dict) => {
      const input = page.document.querySelector('#search');
      assert.equal(input.placeholder, dict['Search repositories']);
      assert.equal(input.value, 'Star');
    }
  },
  {
    name: '設定画面の切り替えスイッチ', url: `${GH}/settings/notifications`,
    body: `<div class="prc-ToggleSwitch-ToggleSwitch-rQz-0"><span class="prc-ToggleSwitch-StatusText-7fNOA" aria-hidden="true"><span class="prc-ToggleSwitch-StatusTextItem-VE86e" id="on">On</span><span class="prc-ToggleSwitch-StatusTextItem-VE86e" id="off">Off</span></span></div>`,
    checks: [['#on', 'On'], ['#off', 'Off']]
  },
  {
    name: 'Actionsの使用状況メトリクス', url: 'https://github.com/octocat/Star/actions/metrics/usage',
    body: `<div class="ContentBody__x"><span class="prc-TooltipV2-Tooltip-tLeuB" id="sidebar">Open sidebar</span></div><button><span class="prc-Button-Label-FWkx3"><span class="f5" id="period">Period: Current week (Mon-Sun)</span></span></button>
      ${METRICS_DATES.map((_, i) => `<div class="prc-PageHeader-Description-w-ejP"><span id="from${i}"></span></div><div class="prc-PageHeader-Description-w-ejP"><span id="range${i}"></span></div>`).join('')}
      <div class="DataCard__C mx-2"><p class="Text__b" id="minutes">Total minutes across all workflows in this repository for current week (mon-sun)</p></div><nav aria-label="Metrics" id="nav"><h2 id="heading">Metrics navigation</h2></nav>
      <button aria-label="Advanced filter dialog" id="filter"></button><div><button aria-label="Download report" id="download"></button><span role="tooltip" class="prc-TooltipV2-Tooltip-tLeuB" id="tip">Download report</span></div>
      <table><thead><tr><th class="TableHeader"><button id="runs">Job runs</button></th><th class="TableHeader" id="labels">Runner labels</th></tr></thead><tbody><tr><td><div class="truncateFull__V prc-Truncate-Truncate-2G1eo"><a href="/octocat/Star/actions/workflows/x.yml" id="workflow">Release</a></div></td>
        <td><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="row">Row Actions</span></td></tr></tbody></table>
      <ul role="menu"><li role="menuitemradio" id="month">Current month</li><li role="menuitem" id="performance">View performance</li></ul>
      <div role="dialog"><h1 id="advanced">Advanced filters</h1><h3 id="build">Build complex filter queries</h3><span id="start">To start building your query add your first filter using the button below.</span><button id="add">Add a filter</button></div>`,
    prepare: (document) => METRICS_DATES.forEach(([date, date2], i) => {
      document.querySelector(`#from${i}`).append(`Showing data from ${date} to `, document.createElement('relative-time'));
      document.querySelector(`#range${i}`).append(`Showing data from ${date} to ${date2}`);
    }),
    checks: [['#sidebar', 'Open sidebar'], ['#period', 'Period: Current week (Mon-Sun)'], ...METRICS_DATES.flatMap(([date, date2], i) => [[`#from${i}`, 'Showing data from {date} to', { date }], [`#range${i}`, 'Showing data from {date} to {date2}', { date, date2 }]]),
      ['#minutes', 'Total minutes across all workflows in this repository for current week (mon-sun)'], ['#heading', 'Metrics navigation'], ['#tip', 'Download report'], ['#runs', 'Job runs'], ['#labels', 'Runner labels'], ['#row', 'Row Actions'], ['#month', 'Current month'],
      ['#performance', 'View performance'], ['#advanced', 'Advanced filters'], ['#build', 'Build complex filter queries'], ['#start', 'To start building your query add your first filter using the button below.'], ['#add', 'Add a filter']],
    aria: [['#nav', 'Metrics'], ['#filter', 'Advanced filter dialog'], ['#download', 'Download report']],
    keeps: [['#workflow', 'Release']]
  },
  {
    name: 'Actionsのパフォーマンスメトリクス', url: 'https://github.com/octocat/Star/actions/metrics/performance',
    body: `${METRICS_CARDS.map(([title, text], i) => `<div class="DataCard__C"><div><h2 id="title${i}">${title}</h2></div><p class="Text__b" id="text${i}">${text} for last 90 days</p></div>`).join('')}
      <table><thead><tr>${METRICS_COLUMNS.map((name, i) => `<th class="TableHeader"><button id="column${i}">${name}</button></th>`).join('')}</tr></thead></table>`,
    checks: [...METRICS_CARDS.flatMap(([title, text], i) => [[`#title${i}`, title], [`#text${i}`, `${text} for last 90 days`]]), ...METRICS_COLUMNS.map((name, i) => [`#column${i}`, name])]
  },
  {
    name: 'コードスキャンの一覧', url: 'https://github.com/octocat/Star/security/code-scanning',
    body: `<header><div class="js-stale-session-flash flash"><button></button><tool-tip role="tooltip" class="sr-only" id="flash">Dismiss alert</tool-tip></div></header>
      <a class="Button" href="#"><span class="Button-label"><span id="open">9 Open</span></span></a><button><span class="Button-label"><span id="closed">1 Closed</span></span></button><button id="language">Language</button><button id="tool">Tool</button><button id="rule">Rule</button>
      <label class="sr-only" id="all">Select all alerts</label><div class="js-scanning-alert-bulk-actions"><span role="status" id="selected"> <span>2</span> selected </span><form><button id="dismiss">Dismiss alerts</button><tool-tip role="tooltip" id="some">Some selected alerts have been fixed and cannot be reopened.</tool-tip></form></div>
      <ul role="menu"><li role="presentation"><div id="reason">Filter by closure reason</div></li><li role="menuitemradio" id="positive">False positive</li><li role="menuitemradio" id="important">Most important</li></ul>
      <ul role="menu"><li role="none"><div class="ActionList-sectionDivider-title" id="severity"> Filter by severity </div></li>${'<li role="none"><a role="menuitemcheckbox" href="#"> <span>x</span> </a></li>'.repeat(60)}</ul>
      <ul class="js-alert-list"><li class="Box-row"><label class="sr-only" id="select"> Select alert #11 </label><a class="Link--primary" href="/octocat/Star/security/code-scanning/11" id="title">Releases</a>
          <tool-tip role="tooltip" class="sr-only" id="high">Filter alerts by 'high' severity.</tool-tip><a class="Label Label--secondary" id="test"> Test </a>
          <div class="text-small color-fg-muted mt-1" id="row"> <span>#11</span> opened <relative-time></relative-time> • <a class="Link--secondary" href="#">Detected by
        <b id="name">Projects</b></a> in <span><a class="Link--secondary" href="#" id="path">Star</a> :891</span> </div></li>
        <li class="Box-row"><div class="text-small color-fg-muted mt-1" id="fixed"> <span>#1</span> closed as <a class="Link--secondary" href="#">fixed</a> <relative-time></relative-time> </div></li></ul>
      ${CODE_SCANNING_TIPS.map((tip, i) => `<div class="protip" id="protip${i}"> <svg></svg> ${tip.replace('<a>', '<a href="#">')} </div>`).join('')}
      <h2 class="blankslate-heading" id="none">No results matched your search.</h2><div role="dialog"><span id="tools">All tools working correctly</span><a href="#" id="manage">Manage tools</a><div role="option" id="candidate">Releases</div></div>
      <h3 id="word">fixed</h3><h3 id="in">in</h3><h3 id="label">Test</h3>`,
    checks: [['#flash', 'Dismiss'], ['#open', '{count} Open', { count: 9 }], ['#closed', '{count} Closed', { count: 1 }], ['#language', 'Language'], ['#tool', 'Tool'], ['#rule', 'Rule'], ['#all', 'Select all alerts'], ['#dismiss', 'Dismiss alerts'],
      ['#some', 'Some selected alerts have been fixed and cannot be reopened.'], ['#reason', 'Filter by closure reason'], ['#positive', 'False positive'], ['#important', 'Most important'], ['#severity', 'Filter by severity'], ['#select', 'Select alert #{count}', { count: 11 }],
      ['#high', "Filter alerts by 'high' severity."], ['#test', 'Test'], ...CODE_SCANNING_TIPS.map((tip, i) => [`#protip${i}`, tip]), ['#none', 'No results matched your search.'], ['#tools', 'All tools working correctly'], ['#manage', 'Manage tools']],
    keeps: [['#title', 'Releases'], ['#name', 'Projects'], ['#path', 'Star'], ['#candidate', 'Releases'], ['#word', 'fixed'], ['#in', 'in'], ['#label', 'Test']],
    extra: (dict) => {
      assert.equal(flat(page.text('#selected')), flat(`2${dict.selected}`));
      assert.equal(flat(page.text('#row')), flat(`#11${dict.opened}•${dict['Detected by']}Projects${dict.in}Star:891`));
      assert.equal(flat(page.text('#fixed')), flat(`#1${dict['closed as']}${dict.fixed}`));
    }
  },
  {
    name: 'コードスキャンのアラート', url: 'https://github.com/octocat/Star/security/code-scanning/11',
    body: `<h1 class="h2 text-wrap-balance"><span id="title">Releases</span> <span>#11</span></h1><button id="dismiss">Dismiss alert</button><span class="prc-StateLabel-StateLabel-Iawzp" id="state"><svg></svg>Fixed</span>
      <span class="fgColor-muted lh-condensed" id="branch">On branch <span class="branch-name">Star</span><span>•</span><relative-time></relative-time></span>
      <div class="js-suggested-fix-partial"><p class="m-0 tmp-m-0" id="autofix"> Speed up the remediation of this alert with <a href="https://docs.github.com/x">Copilot Autofix for CodeQL</a> </p><button id="generate">Generate fix</button></div><h2 class="sr-only" id="snippet">Code snippet</h2>
      <div class="flex-self-center lh-default py-1"><a class="Link--primary" href="/octocat/Star/blob/abc/Star#L1" id="path">Star</a><span class="Label" id="test">Test</span></div>
      <h3 id="ruleId">Rule ID</h3><div class="Box-header"><div><h3 id="query">Query</h3><a class="Link--primary d-block f6" href="https://github.com/github/codeql/blob/abc/x.ql" id="source">View source</a></div></div><button id="less">Show less</button><div class="Box-body markdown-body"><h2 id="help">Security</h2></div>
      <div class="code-scanning-timeline"><div class="TimelineItem-body"><div><span class="text-bold" id="first"> First detected in commit </span><relative-time></relative-time></div></div>
        <div class="TimelineItem-body"><div><span class="text-bold" id="appeared"> Appeared in branch <span class="branch-name text-bold">Star</span> </span></div></div><div class="TimelineItem-body"><div><a class="Link--primary Link text-bold" href="#" id="run">Release</a></div><dialog><div class="signed-commit-footer"><a class="Link--inTextBlock" href="https://docs.github.com/x" id="vigilant">Learn about vigilant mode</a></div></dialog></div></div>
      <h3 id="affected">Affected branches</h3><div class="MetadataSidebarContent__D"><ul><li><span class="branch-name f6" id="name">Star</span><span class="ml-1 prc-Label-Label-qG-Zu" id="default">default</span><span class="prc-ActionList-Description-Z-EZJ" id="detected">First detected <relative-time></relative-time></span>
          <span class="prc-ActionList-Description-Z-EZJ" id="via">Fixed <relative-time></relative-time> via commit 40f1ace</span></li></ul></div>
      <div class="MetadataSidebarContent__D"><span id="nobody">No one - <button id="assign">assign yourself</button></span><ul><li><a href="/Projects" id="person">Projects</a></li></ul></div><div class="MetadataSidebarContent__D"><span id="issue">Link an issue to this alert.</span></div>
      <div class="MetadataSidebarContent__D"><div class="MetadataSidebarContent__D" id="link"></div></div><div class="MetadataSidebarContent__D"><div class="color-fg-muted" id="nothing">No linked branches or pull requests.</div><ul><li><a href="/octocat/Star/pull/1" id="pull">Releases</a></li></ul></div>
      <button><span class="prc-Button-Label-FWkx3"><span class="pl-1"><span class="sr-only" id="weakness">Weakness</span> CWE-20</span></span></button>
      <div role="dialog"><h1 id="heading">Dismiss alert</h1><div id="select">Select a reason to dismiss this alert.</div><label id="tests">Used in tests</label><span id="valid">This alert is not valid</span><span id="max"></span><textarea placeholder="Add a comment about this dismissal" id="comment"></textarea>
        <div class="prc-Dialog-Footer-PMeQk"><button id="cancel">Cancel</button><div><button id="confirm">Dismiss</button></div></div></div><div role="dialog"><h1 id="people">Assign up to 10 people to this alert</h1><div role="option" id="candidate">Star</div></div>
      <button id="banner">Dismiss</button><h3 id="word">default</h3><button aria-label="Star branch" id="current">Star</button>`,
    prepare: (document) => {
      document.querySelector('#max').append('Max ', '280', ' characters');
      document.querySelector('#link').innerHTML = 'Link a branch, pull request, or<!-- --> <button aria-label="Create a new branch"><span class="prc-Button-ButtonContent-Iohp5"><span class="prc-Button-Label-FWkx3">create a new branch</span></span></button> <!-- -->to start working on this alert.';
    },
    checks: [['#dismiss', 'Dismiss alert'], ['#state', 'Fixed'], ['#autofix', 'Speed up the remediation of this alert with <a>Copilot Autofix for CodeQL</a>'], ['#generate', 'Generate fix'], ['#snippet', 'Code snippet'], ['#test', 'Test'], ['#ruleId', 'Rule ID'],
      ['#query', 'Query'], ['#source', 'View source'], ['#less', 'Show less'], ['#vigilant', 'Learn about vigilant mode'], ['#first', 'First detected in commit'], ['#affected', 'Affected branches'], ['#default', 'default'], ['#detected', 'First detected'], ['#issue', 'Link an issue to this alert.'], ['#nothing', 'No linked branches or pull requests.'],
      ['#weakness', 'Weakness'], ['#heading', 'Dismiss alert'], ['#select', 'Select a reason to dismiss this alert.'], ['#tests', 'Used in tests'], ['#valid', 'This alert is not valid'], ['#max', 'Max {count} characters', { count: 280 }], ['#cancel', 'Cancel'],
      ['#confirm', 'Dismiss alert'], ['#people', 'Assign up to {count} people to this alert', { count: 10 }], ['#banner', 'Dismiss']],
    keeps: [['#title', 'Releases'], ['#path', 'Star'], ['#help', 'Security'], ['#run', 'Release'], ['#name', 'Star'], ['#person', 'Projects'], ['#pull', 'Releases'], ['#candidate', 'Star'], ['#via', 'Fixed  via commit 40f1ace'], ['#current', 'Star'], ['#word', 'default']],
    extra: (dict) => {
      assert.equal(flat(page.text('#branch')), flat(`${dict['On branch']}Star•`));
      assert.equal(flat(page.text('#appeared')), flat(`${dict['Appeared in branch']}Star`));
      assert.equal(flat(page.text('#nobody')), flat(dict['No one -'] + dict['assign yourself']));
      assert.equal(flat(page.text('#link')), flat(dict['Link a branch, pull request, or'] + dict['create a new branch'] + dict['to start working on this alert.']));
      assert.equal(page.document.querySelector('#comment').placeholder, dict['Add a comment about this dismissal']);
    }
  },
  {
    name: 'プルリクエストの受信トレイ', url: 'https://github.com/pulls/inbox',
    body: `<aside><nav><a href="/pulls/inbox">Inbox</a></nav><div class="container__X"><div class="headerRow__9"><button>+</button><span class="prc-TooltipV2-Tooltip-tLeuB" id="create">Create view</span></div><p class="emptyState__m" id="saved">No saved views</p></div></aside>
      <button aria-label="Filter by age: Last month" id="age"><span class="prc-Button-Label-FWkx3" id="updated">Updated: Last month</span></button>
      <ul role="menu"><li role="menuitemcheckbox"><span id="default">Set as default view</span><span id="visiting"></span></li><li role="menuitem" id="customize">Customize sections</li><li role="menuitemradio" id="year">Last year</li><li role="menuitemradio" id="any">Any time</li></ul>
      <section><div class="sectionHeader__V"><button aria-label="Expand Needs your teams' review" id="expand"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="expandTip">Expand</span><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="about">About the “Ready to merge” section</span></div>
        <div role="status"><div class="prc-Blankslate-Container-Vr9Ce"><div class="prc-Blankslate-Blankslate-Eihy3"><h3 id="caught">All caught up</h3><p id="appear">Pull requests that are ready to merge will appear here.</p></div></div></div></section>
      <ul><li aria-label="Releases. octo-org/Star#9"><a href="/octo-org/Star/pull/9" id="title">Releases</a><div class="container__W description__X"><div class="default__o" id="meta"></div></div></li>
        <li aria-label="Releases. octo-org/Star#8"><span data-testid="timestamp-container"><span>·</span><button class="filterLink__O" id="author">Projects</button><span id="opened"> opened </span><relative-time>Dec 18, 2026</relative-time></span></li></ul>
      <div><div class="content__k"><p class="description__u" id="popover">Your pull requests that are ready to merge</p><ul><li><div class="queryLabel__T" id="label">Failing checks</div><div class="queryRow__8"><code id="query">Star</code>
        <button aria-label="Copy query for Failing checks to clipboard" id="copy"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="search">Open search for Failing checks</span></div></li></ul></div></div>
      <div role="dialog"><h1 id="sections">Customize sections</h1><section><h3 id="customize-sections-visible-heading">Visible</h3><div><button aria-label="Move Merging" id="move"></button><span id="merging">Merging</span><span id="queue">Your pull requests that are currently merging or are in the merge queue</span><span id="more">More options for Merging</span></div>
        <div id="drag">
  To pick up a draggable item, press the space bar.
  While dragging, use the arrow keys to move the item.
  Press space again to drop the item in its new position, or press escape to cancel.
</div></section><h3 id="hidden">Hidden</h3><button id="reset">Reset to default</button></div><h3 id="word">opened</h3>`,
    prepare: (document) => {
      document.querySelector('#visiting').append('Default to this view when visiting ', '/pulls');
      document.querySelector('#meta').append('octo-org/Star', '#', '9', ' •', ' ', 'Projects', ' ', '• Updated ', document.createElement('relative-time'));
    },
    checks: [['#create', 'Create view'], ['#saved', 'No saved views'], ['#updated', 'Updated: Last month'], ['#default', 'Set as default view'], ['#visiting', 'Default to this view when visiting /pulls'], ['#customize', 'Customize sections'],
      ['#year', 'Last year'], ['#any', 'Any time'], ['#expandTip', 'Expand'], ['#about', 'About the “Ready to merge” section'], ['#caught', 'All caught up'], ['#appear', 'Pull requests that are ready to merge will appear here.'],
      ['#opened', 'opened'], ['#popover', 'Your pull requests that are ready to merge'], ['#label', 'Failing checks'], ['#search', 'Open search for Failing checks'], ['#sections', 'Customize sections'], ['#customize-sections-visible-heading', 'Visible'],
      ['#merging', 'Merging'], ['#queue', 'Your pull requests that are currently merging or are in the merge queue'], ['#more', 'More options for Merging'], ['#hidden', 'Hidden'], ['#reset', 'Reset to default'],
      ['#drag', 'To pick up a draggable item, press the space bar. While dragging, use the arrow keys to move the item. Press space again to drop the item in its new position, or press escape to cancel.']],
    aria: [['#age', 'Filter by age: Last month'], ['#expand', "Expand Needs your teams' review"], ['#copy', 'Copy query for Failing checks to clipboard'], ['#move', 'Move Merging']],
    keeps: [['#title', 'Releases'], ['#author', 'Projects'], ['#query', 'Star'], ['#word', 'opened']],
    extra: (dict) => assert.equal(flat(page.text('#meta')), flat(`octo-org/Star#9 • Projects ${dict['• Updated']}`))
  },
  {
    name: 'プルリクエストの検索', url: 'https://github.com/pulls/search',
    body: '<div class="prc-Blankslate-Blankslate-Eihy3"><div id="enter">Enter a query to start searching.</div><p id="learn"><a href="https://docs.github.com/x">Learn more about searching and filtering pull requests.</a></p></div>',
    checks: [['#enter', 'Enter a query to start searching.'], ['#learn', 'Learn more about searching and filtering pull requests.']]
  },
  {
    name: 'コミュニティのグラフ', url: 'https://github.com/octocat/Star/graphs/community',
    body: `<button><span id="period"><b>Last 30 days</b></span></button><div class="ContentBody__x"><span class="prc-TooltipV2-Tooltip-tLeuB" id="sidebar">Open sidebar</span></div>
      ${COMMUNITY_CHARTS.map(([title, description], i) => `<div class="Subhead"><h3 class="Subhead-heading" id="title${i}">        ${title}\n</h3><div class="Subhead-description" id="description${i}">        ${description}\n</div></div>`).join('')}
      <div class="graph-canvas js-graph"><div class="graph-loading msg"><p id="crunching">Crunching the latest data, just for you. Hang tight…</p></div><div class="graph-empty msg"><h4 id="empty">Not enough data yet.</h4><p id="week">It usually takes about a week to populate this chart.</p>
        <p><a class="Link" href="https://docs.github.com/x" id="read">Read more about insights</a></p></div><div class="graph-error flash"><p id="error">We tried our best, but the graph wouldn’t load. Try reloading the page.</p></div><svg class="viz"><text id="legend">issues</text></svg></div>`,
    checks: [['#period', 'Last 30 days'], ['#sidebar', 'Open sidebar'], ...COMMUNITY_CHARTS.flatMap(([title, description], i) => [[`#title${i}`, title], [`#description${i}`, description]]),
      ['#crunching', 'Crunching the latest data, just for you. Hang tight…'], ['#empty', 'Not enough data yet.'], ['#week', 'It usually takes about a week to populate this chart.'], ['#read', 'Read more about insights'],
      ['#error', 'We tried our best, but the graph wouldn’t load. Try reloading the page.']],
    keeps: [['#legend', 'issues']]
  },
  {
    name: 'コミュニティ標準', url: 'https://github.com/octocat/Star/community',
    body: `<div class="ContentBody__x"><span class="prc-TooltipV2-Tooltip-tLeuB" id="sidebar">Open sidebar</span></div><div class="community-checklist">
      <div><p class="f3-light" id="compare">Here’s how this project compares to <a class="Link--inTextBlock" href="https://opensource.guide/">recommended community standards</a>.</p></div>
      <div><h3 id="checklist">Checklist</h3><ul class="Box">
        <li class="Box-row"><div class="d-flex flex-auto"><div class="d-flex flex-column"><svg class="octicon" aria-label="Not added yet" id="missing"></svg><span class="text-bold" id="description"> Description</span>
          <span class="color-fg-muted text-small" id="goals"> Add a description to your repository so people understand the goals of your project. </span></div></div></li>
        ${[['readme', 'README', 'https://github.com/octocat/Star/blob/main/README.md'], ['conduct', 'Code of conduct', '/octocat/.github/blob/master/CODE_OF_CONDUCT.md'], ['license', 'License', '/octocat/Star/blob/main/LICENSE'], ['security', 'Security policy', '/octocat/Star/blob/main/SECURITY.md']]
    .map(([id, text, href]) => `<li class="Box-row"><div class="d-flex flex-auto"><span><svg class="octicon" aria-label="Added" id="${id}Icon"></svg><a href="${href}" id="${id}"> ${text} </a></span></div></li>`).join('')}
        <li class="Box-row"><div class="d-flex flex-auto"><span id="contributing"><svg class="octicon" aria-label="Not added yet"></svg> Contributing </span><div><a class="text-small" href="https://docs.github.com/x" id="guidelines">Writing contributing guidelines</a>
          <form><input type="submit" name="commit" value="Add" class="btn btn-sm" id="addFile"></form></div></div></li>
        <li class="Box-row"><div class="d-flex flex-auto"><span id="noLicense"> License </span><div><a class="text-small" href="https://docs.github.com/x" id="choosing">Choosing a license</a><a class="btn btn-sm" href="/octocat/Star/community/license/new" id="add">Add</a></div></div></li>
        <li class="Box-row"><div class="flex-auto" id="issue"><svg class="octicon" aria-label="Added"></svg> Issue templates </div><a class="btn btn-sm" href="/octocat/Star/community/x" id="propose"> Propose </a></li>
        <li class="Box-row"><div class="flex-auto"><a href="/octocat/Star/blob/main/.github/pull_request_template.md" id="pull">Pull request template</a></div></li>
        <li class="Box-row"><div class="d-flex flex-auto"><span id="reports"> Repository admins accept content reports </span></div></li></ul></div>
      <div><h3 id="additional">Additional community file</h3><ul class="Box"><li class="Box-row"><div class="d-flex flex-auto"><div class="d-flex flex-column"><span class="text-bold" id="accessibility"> Accessibility </span>
        <span class="color-fg-muted text-small" id="commitment"> Describe your project's accessibility commitment, supported environments, known limitations, and how people can report barriers. </span>
        <span class="text-small"><a class="Link--inTextBlock" href="https://opensource.guide/x" id="statement"> Writing an accessibility statement </a><span> · </span><a class="Link--inTextBlock" href="https://github.com/open-source-accessibility/x/blob/main/ACCESSIBILITY.md" id="example"> View an ACCESSIBILITY.md example </a></span></div>
        <form><input type="submit" name="commit" value="Add" aria-label="Add accessibility file" id="addAccessibility"><input type="submit" name="commit" value="Propose" aria-label="Propose accessibility file" id="proposeAccessibility"></form></div></li></ul></div>
      <p class="text-small float-right" id="profile">What is <a class="Link--inTextBlock" href="https://docs.github.com/x">the community profile</a>?</p></div>
      <div id="files"><a href="/octocat/Star/blob/main/License" id="file">License</a></div>`,
    checks: [['#sidebar', 'Open sidebar'], ['#compare', 'Here’s how this project compares to <a>recommended community standards</a>.'], ['#checklist', 'Checklist'], ['#description', 'Description'],
      ['#goals', 'Add a description to your repository so people understand the goals of your project.'], ['#readme', 'README'], ['#conduct', 'Code of conduct'], ['#license', 'License'], ['#security', 'Security policy'],
      ['#contributing', 'Contributing'], ['#guidelines', 'Writing contributing guidelines'], ['#noLicense', 'License'], ['#choosing', 'Choosing a license'], ['#add', 'Add'], ['#issue', 'Issue templates'], ['#propose', 'Propose'],
      ['#pull', 'Pull request template'], ['#reports', 'Repository admins accept content reports'], ['#additional', 'Additional community file'], ['#accessibility', 'Accessibility'],
      ['#commitment', "Describe your project's accessibility commitment, supported environments, known limitations, and how people can report barriers."],
      ['#statement', 'Writing an accessibility statement'], ['#example', 'View an ACCESSIBILITY.md example'], ['#profile', 'What is <a>the community profile</a>?']],
    aria: [['#missing', 'Not added yet'], ['#conductIcon', 'Added'], ['#addAccessibility', 'Add accessibility file'], ['#proposeAccessibility', 'Propose accessibility file']],
    keeps: [['#file', 'License']],
    // nameを持つ送信ボタンの表示は、そのままGitHubへ送られるので訳さない
    extra: () => assert.deepEqual([...page.document.querySelectorAll('input')].map((el) => el.value), ['Add', 'Add', 'Propose'])
  },
  {
    name: 'コントリビューター', url: 'https://github.com/octocat/Star/graphs/contributors',
    body: `<nav><a href="/octocat/Star/graphs/x" id="nav">Repository insights</a></nav><h1 id="insights"></h1><div class="prc-PageHeader-Description-w-ejP" id="weekly"></div><div class="prc-PageHeader-Description-w-ejP" id="named"></div>
      <button><span class="prc-Button-Label-FWkx3"><span id="period">Period</span>: <!-- --><b id="range">Last 3 months</b></span></button><button><span class="color-fg-muted" id="kind">Contributions:</span></button>
      <ul role="menu"><li role="menuitem" id="m1">Last month</li><li role="menuitem" id="m6">Last 6 months</li><li role="menuitem" id="m12">Last 12 months</li><li role="menuitem" id="m24">Last 24 months</li><li role="menuitem" id="additions">Additions</li><li role="menuitem" id="deletions">Deletions</li></ul>
      ${['Commits', 'Additions', 'Deletions'].map((kind) => `<h3 id="over${kind}"></h3><h3><a href="/Release" id="user${kind}">Release</a><span class="sr-only" id="of${kind}">'s ${kind}</span></h3>`).join('')}
      ${['ja', 'ko', 'pt', 'de', 'en', 'ru'].map((code) => `<div class="ChartCardDescriptionText__7Lo3AT"><span id="date-${code}"></span></div>`).join('')}
      <div class="ChartCardDescriptionText__7Lo3AT"><a href="/octocat/Star/commits?author=octocat" id="many"></a><a href="/octocat/Star/commits?author=octocat" id="single"></a></div>`,
    prepare: (document) => {
      const add = (selector, ...texts) => document.querySelector(selector).append(...texts);
      add('#insights', 'Insights: ', 'octocat/Star');
      add('#weekly', 'Contributions per week to ', 'feature/star-1.0', ', excluding merge commits');
      add('#named', 'Contributions per week to ', 'Star', ', excluding merge commits');
      for (const kind of ['Commits', 'Additions', 'Deletions']) add(`#over${kind}`, kind, ' over time');
      for (const [code, from, to] of CONTRIBUTOR_DATES) add(`#date-${code}`, 'Weekly from ', from, ' to ', to);
      add('#many', '1,058', ' commit', 's');
      add('#single', '1', ' commit');
    },
    checks: [['#nav', 'Repository insights'], ['#insights', 'Insights: {owner}/{repo}', { owner: 'octocat', repo: 'Star' }],
      ...[['#weekly', 'feature/star-1.0'], ['#named', 'Star']].map(([selector, branch]) => [selector, 'Contributions per week to {branch}, excluding merge commits', { branch }]),
      ['#period', 'Period'], ['#range', 'Last 3 months'], ['#kind', 'Contributions:'], ['#m1', 'Last month'], ['#m6', 'Last 6 months'], ['#m12', 'Last 12 months'], ['#m24', 'Last 24 months'],
      ['#additions', 'Additions'], ['#deletions', 'Deletions'],
      ...['Commits', 'Additions', 'Deletions'].flatMap((kind) => [[`#over${kind}`, `${kind} over time`], [`#of${kind}`, `'s ${kind}`]]),
      ...CONTRIBUTOR_DATES.map(([code, date, date2]) => [`#date-${code}`, 'Weekly from {date} to {date2}', { date, date2 }]),
      ['#many', '{count} commits', { count: '1,058' }], ['#single', '1 commit']],
    keeps: ['Commits', 'Additions', 'Deletions'].map((kind) => [`#user${kind}`, 'Release'])
  },
  {
    name: 'パルスの集計', url: 'https://github.com/octocat/Star/pulse',
    body: `<ul><li class="Box-row p-0 d-flex"><div class="col-12 col-md-6"><div class="mt-2" id="active"><span>22</span> Active pull requests</div></div></li></ul>
      <p class="text__7QDnh9"><span id="excluding">Excluding merges, </span><strong id="authors"></strong><span id="pushed"></span><strong><span id="commits"></span></strong><span id="to"></span><strong id="one">1 commit</strong><span id="all"> to all branches.</span></p>
      <p class="text__7QDnh9"><span id="on"></span><strong id="files"></strong><span id="changed"></span><a class="lines-changed Link--muted" id="lines" href="/octocat/Star/compare/main@%7B1%7D...main"><strong>1,864</strong> <strong>additions</strong><span> and </span><strong>2,243</strong> <strong>deletions</strong></a></p>
      <p class="text__7QDnh9"><strong id="author">1 author</strong><span id="has"> has pushed </span></p><p class="text__7QDnh9"><strong id="file">1 file</strong><span id="hasChanged"> has changed and there have been </span></p>
      ${PULSE_ITEMS.flatMap(([many, single], i) => [[many, 3, 'people'], [many, 1, 'person'], [single, 1, 'person']].map(([item, people, word], j) =>
        `<h3><span class="inner__x" id="h${i}${j}"><svg></svg> <strong>${j === 2 ? 1 : 16}</strong> ${item} by <strong>${people}</strong> ${word}</span></h3>`)).join('')}
      <h3><span id="unresolved"><svg></svg> <strong>45</strong> Unresolved conversations</span></h3><h3><span id="unresolved1"><svg></svg> <strong>1</strong> Unresolved conversation</span></h3>
      <ul>${['merged', 'opened', 'closed'].map((word) => `<li><a class="h4" href="/octocat/Star/pull/1" id="title-${word}">Releases</a><p class="color-fg-muted text-small"><span class="num">#1</span> <span></span><relative-time>Dec 23, 2026</relative-time></p></li>`).join('')}</ul>
      <section><p class="description__8NIH2l" id="sometimes">Sometimes conversations happen on old items that aren't yet closed. Here is a list of all the Issues and Pull Requests with unresolved conversations.</p><ul><li><p class="color-fg-muted text-small" id="commented"><span class="num">#2</span></p></li></ul></section><h3 id="word">merged</h3><h3 id="comments">new comments</h3>`,
    prepare: (document) => {
      const add = (selector, ...texts) => document.querySelector(selector).append(...texts);
      add('#authors', '6', ' ', 'authors');
      add('#pushed', ' ', 'have', ' pushed ');
      add('#commits', '17', ' ', 'commits');
      add('#to', ' to ', 'Star', ' and ');
      add('#on', 'On ', 'Star', ', ');
      add('#files', '84', ' ', 'files');
      add('#changed', ' ', 'have', ' changed and there have been ');
      add('#commented', ' commented on', ' ', document.createElement('relative-time'), ' • ', ' ', 'new comments');
      for (const word of ['merged', 'opened', 'closed']) document.querySelector('li p > span:empty').replaceWith(word, ' ');
    },
    checks: [['#excluding', 'Excluding merges,'], ['#authors', '{count} authors', { count: 6 }], ['#pushed', 'have pushed'], ['#commits', '{count} commits', { count: 17 }], ['#to', 'to {branch} and', { branch: 'Star' }],
      ['#one', '1 commit'], ['#all', 'to all branches.'], ['#on', 'On {branch},', { branch: 'Star' }], ['#files', '{count} files', { count: 84 }], ['#changed', 'have changed and there have been'],
      ['#lines', '<strong>{count}</strong> <strong>additions</strong> <span>and</span> <strong>{count2}</strong> <strong>deletions</strong>', { count: '1,864', count2: '2,243' }],
      ['#author', '1 author'], ['#has', 'has pushed'], ['#file', '1 file'], ['#hasChanged', 'has changed and there have been'],
      ...PULSE_ITEMS.flatMap(([many, single], i) => [
        [`#h${i}0`, `<strong>{count}</strong> ${many} by <strong>{count2}</strong> people`, { count: 16, count2: 3 }],
        [`#h${i}1`, `<strong>{count}</strong> ${many} by <strong>1</strong> person`, { count: 16 }], [`#h${i}2`, `<strong>1</strong> ${single} by <strong>1</strong> person`]]),
      ['#unresolved', '<strong>{count}</strong> Unresolved conversations', { count: 45 }], ['#unresolved1', '<strong>1</strong> Unresolved conversation'],
      ['#sometimes', "Sometimes conversations happen on old items that aren't yet closed. Here is a list of all the Issues and Pull Requests with unresolved conversations."]],
    keeps: [['#title-merged', 'Releases'], ['#title-opened', 'Releases'], ['#title-closed', 'Releases'], ['#word', 'merged'], ['#comments', 'new comments']],
    extra: (dict) => {
      assert.equal(flat(page.text('#commented')), flat(`#2 ${dict['commented on']} • ${dict['new comments']}`));
      assert.equal(flat(page.text('#active')), flat(`22 ${dict['Active pull requests']}`));
      for (const [i, word] of ['merged', 'opened', 'closed'].entries()) {
        assert.equal(flat(page.document.querySelectorAll('li p')[i].textContent), flat(`#1 ${dict[word]} Dec 23, 2026`), word);
      }
    }
  },
  {
    name: 'ネットワーク', url: 'https://github.com/octocat/Star/network',
    body: `<h2 id="title">Network graph</h2><react-partial class="loaded"><div><button>x</button><span id="options" class="prc-TooltipV2-Tooltip-tLeuB">Chart options</span><span class="prc-VisuallyHidden-VisuallyHidden-Q0qSB" id="hidden">The network graph is also available as a data table.</span></div></react-partial>
      <ul role="menu"><li role="menuitem" id="table">View graph data as a table</li></ul><div class="clearfix"><p class="info" id="info">Timeline of the most recent commits to this repository and its network ordered by most recently pushed to and updated daily.</p></div>`,
    checks: [['#title', 'Network graph'], ['#options', 'Chart options'], ['#hidden', 'The network graph is also available as a data table.'], ['#table', 'View graph data as a table'],
      ['#info', 'Timeline of the most recent commits to this repository and its network ordered by most recently pushed to and updated daily.']]
  },
  {
    name: 'フォークの一覧', url: 'https://github.com/octocat/Star/forks',
    body: `<h1 id="repos-insights-page-heading">Insights: octocat/Star</h1><h2 class="prc-PageHeader-Title-p0Mgh" id="title">Forks</h2><div><a class="Link text-small color-fg-muted" id="tree" href="/octocat/Star/network/members">Switch to tree view</a></div>
      <details><summary role="button" class="btn-sm btn"><span class="color-fg-muted" id="type">Repository type:</span> <span class="text-semibold" id="inactive">Inactive</span></summary><div class="SelectMenu"><div class="SelectMenu-modal"><header class="SelectMenu-header"><h2 class="SelectMenu-title" id="by">Filter by period</h2></header>
        ${['1 year', '2 years', '5 years', 'All time', 'Most starred'].map((text, i) => `<a role="menuitemcheckbox" class="SelectMenu-item Link" id="item${i}" href="/octocat/Star/forks?x=${i}"><svg></svg> ${text}</a>`).join('')}
        ${['Repositories with push activity', 'Repositories with no push activity', 'Forks of other forks', 'Archived repositories', 'Repositories with at least 1 star'].map((text, i) => `<a role="menuitemcheckbox" class="SelectMenu-item Link" href="/octocat/Star/forks?y=${i}"><div><span class="color-fg-muted f6" id="note${i}">${text}</span></div></a>`).join('')}
        <footer class="SelectMenu-footer" id="excluded"> Any repository that has not been created or
          updated during this period will be excluded. </footer></div></div></details>
      <summary role="button" class="btn-sm btn"><span class="color-fg-muted" id="sort"> Sort: </span></summary><button><span class="Button-label" id="saved">Defaults Saved</span></button><button><span class="Button-label" id="save">Save Defaults</span></button>
      <h3 class="f4"><a class="no-underline" href="/Projects"><span id="owner">Projects</span></a> / <a class="Link f4" id="repo" href="/Projects/Star">Star</a></h3>
      <div class="tmp-mr-4 f6"><span id="created"> Created <relative-time>December 14, 2026 11:46</relative-time> </span></div>
      <h3 class="blankslate-heading" id="none">No one has forked this repository yet</h3><h3 class="blankslate-heading" id="missing">No forked repositories found</h3>
      <p class="blankslate-description"><span class="f4" id="great"> Forks are a great way to contribute to a repository.
        After <a href="https://docs.github.com/x">forking a repository</a>, you can send the original author a <a href="https://docs.github.com/y">pull request</a>. </span></p>
      <p class="blankslate-description"><span class="f4" id="try">Try changing your filters, or search for <a href="/search?q=x">active forked repositories</a>.</span></p>`,
    checks: [['#repos-insights-page-heading', 'Insights: {owner}/{repo}', { owner: 'octocat', repo: 'Star' }], ['#title', 'Forks'], ['#tree', 'Switch to tree view'], ['#type', 'Repository type:'], ['#inactive', 'Inactive'], ['#by', 'Filter by period'],
      ...['1 year', '2 years', '5 years', 'All time', 'Most starred'].map((text, i) => [`#item${i}`, text]),
      ...['Repositories with push activity', 'Repositories with no push activity', 'Forks of other forks', 'Archived repositories', 'Repositories with at least 1 star'].map((text, i) => [`#note${i}`, text]),
      ['#excluded', 'Any repository that has not been created or updated during this period will be excluded.'], ['#sort', 'Sort:'], ['#saved', 'Defaults Saved'], ['#save', 'Save Defaults'],
      ['#none', 'No one has forked this repository yet'], ['#missing', 'No forked repositories found'],
      ['#great', 'Forks are a great way to contribute to a repository. After <a>forking a repository</a>, you can send the original author a <a>pull request</a>.'],
      ['#try', 'Try changing your filters, or search for <a>active forked repositories</a>.']],
    keeps: [['#owner', 'Projects'], ['#repo', 'Star']],
    extra: (dict) => assert.equal(flat(page.text('#created')), flat(`${dict.Created} December 14, 2026 11:46`))
  },
  {
    name: 'コード頻度', url: 'https://github.com/octocat/Star/graphs/code-frequency',
    body: `<div class="ContentBody__x4nGqi"><button>x</button><span id="sidebar" class="prc-TooltipV2-Tooltip-tLeuB">Open sidebar</span><h2 id="heading">Code frequency</h2>
      <h3 class="text-normal"><div><span id="history">Code frequency over the history of </span><strong id="name"></strong></div></h3></div>
      <h3 id="card">Code frequency</h3><div class="ChartCardDescriptionText__7Lo3AT" id="description">Additions and deletions per week</div>
      <div class="ChartCardActionsContainer__F-oH47"><button>x</button><span id="options" class="prc-TooltipV2-Tooltip-tLeuB">Chart options</span><button>y</button><span id="customize" class="prc-TooltipV2-Tooltip-tLeuB">Customization settings</span></div>
      <ul role="menu"><li role="menuitem" id="table">View as table</li><li role="menuitem" id="csv">Download CSV</li><li role="menuitem" id="png">Download PNG</li></ul>
      <div aria-label="Code frequency. Interactive chart."><svg><g class="highcharts-legend-item"><text id="legend">Deletions</text></g></svg></div>
      <h3 id="rendered">Projects<!-- -->/<!-- -->Star</h3><h3 id="single">Star</h3>`,
    prepare: (document) => document.querySelector('#name').append('Projects', '/', 'Star'),
    checks: [['#sidebar', 'Open sidebar'], ['#heading', 'Code frequency'], ['#history', 'Code frequency over the history of'], ['#card', 'Code frequency'], ['#description', 'Additions and deletions per week'],
      ['#options', 'Chart options'], ['#customize', 'Customization settings'], ['#table', 'View as table'], ['#csv', 'Download CSV'], ['#png', 'Download PNG'], ['#single', 'Star']],
    keeps: [['#name', 'Projects/Star'], ['#rendered', 'Projects/Star'], ['#legend', 'Deletions']]
  },
  {
    name: 'コミットのグラフ', url: 'https://github.com/octocat/Star/graphs/commit-activity',
    body: '<div class="prc-PageHeader-Description-w-ejP" id="year">Commits over the last year of <strong id="name">octocat/Star</strong></div><div class="ChartCardDescriptionText__7Lo3AT" id="description">Number of commits per week</div>',
    checks: [['#year', 'Commits over the last year of <strong>{owner}/{repo}</strong>', { owner: 'octocat', repo: 'Star' }], ['#description', 'Number of commits per week']],
    keeps: [['#name', 'octocat/Star']]
  },
  {
    name: 'パルス', url: 'https://github.com/octocat/Star/pulse',
    body: '<h2 id="p0"></h2><h2 id="p1"></h2><h2 id="p2"></h2><h2 id="p3"></h2><h2 id="unknown"></h2>',
    prepare: (document) => {
      for (const [i, period] of ['24 hours', '3 days', '1 week', '1 month'].entries()) {
        document.querySelector(`#p${i}`).append("There hasn't been any commit activity on ", 'octocat', '/', 'Star', ' over the last ', period);
      }
      document.querySelector('#unknown').append('Unknown sentence on ', 'octocat', '/', 'Star');
    },
    checks: ['24 hours', '3 days', '1 week', '1 month'].map((period, i) =>
      [`#p${i}`, `There hasn't been any commit activity on {owner}/{repo} over the last ${period}`, { owner: 'octocat', repo: 'Star' }]),
    keeps: [['#unknown', 'Unknown sentence on octocat/Star']]
  },
  {
    name: 'トークンの作成画面', url: `${GH}/settings/personal-access-tokens/new`,
    body: `<select-panel id="resource-owner-select-panel"><button><span class="Button-content"><span class="Button-label" id="owner">Releases</span></span></button>
        <dialog><h1 id="who">Select resource owner</h1><h2 class="Overlay-description" id="only">You may only select resource owners with fine-grained PATs enabled.</h2></dialog></select-panel>
      <action-menu><button><span class="Button-label"><span id="current">30 days (Jan 23, 2027)</span></span></button><button role="menuitemradio"><span class="ActionListItem-label" id="week">7 days (Dec 31, 2026)</span></button>
        <button role="menuitemradio"><span class="ActionListItem-label" id="none">No expiration</span></button></action-menu>
      <dl><dt><label id="pick">Select date *</label></dt></dl><div class="js-custom-expiration-date-error"><span id="blank">Expiration date can't be blank</span></div>
      <span id="no-expiration-warning"><span class="color-fg-attention" id="warn">GitHub strongly recommends that you set an expiration date for your token to help keep your information secure.</span></span>
      <div class="integrations-repository-picker"><select-panel id="repository-menu-list" class="integrations-repository-picker-select-panel"><button><span class="Button-label" id="open">Select repositories</span></button>
          <dialog><h1 id="title">Select repositories</h1><p class="Banner-title" id="limit">You have reached your maximum of 50 selected repositories.</p>
            <ul><li class="ActionListItem" role="none"><button class="ActionListContent" role="option"><span class="ActionListItem-label" id="candidate">Star</span><span class="ActionListItem-description" id="description">Your repositories</span></button></li></ul></dialog></select-panel>
        <div class="integrations-select-repos js-integrations-install-repo-picked" aria-label="repositories"><div class="js-repository-picker-result"><div class="mini-repo-list-item css-truncate"><button class="js-repository-picker-remove" aria-label="Close"></button>
          <span class="repo-and-owner"><span class="owner" id="repo-owner">Projects</span> / <span class="repo" id="repo">Star</span></span></div></div></div>
        <div class="js-max-repository-warning flash" id="more">Finish installing to select more than <strong>50</strong> repositories.</div>
        <div class="js-min-repository-error"><span id="least">Select at least one repository.</span></div></div>
      <h1 id="new">New personal access token</h1><h3 id="check">Authorization check</h3><button id="retry">Retry check</button><h3 id="failed">Authorization failed</h3><h2 id="wait">Authorizing...</h2>`,
    checks: [['#who', 'Select resource owner'], ['#only', 'You may only select resource owners with fine-grained PATs enabled.'], ['#current', '{count} days ({date})', { count: 30, date: 'Jan 23, 2027' }],
      ['#week', '{count} days ({date})', { count: 7, date: 'Dec 31, 2026' }], ['#none', 'No expiration'], ['#pick', 'Select date *'], ['#blank', "Expiration date can't be blank"],
      ['#warn', 'GitHub strongly recommends that you set an expiration date for your token to help keep your information secure.'], ['#open', 'Select repositories'], ['#title', 'Select repositories'],
      ['#limit', 'You have reached your maximum of {count} selected repositories.', { count: 50 }], ['#more', 'Finish installing to select more than <strong>{count}</strong> repositories.', { count: 50 }],
      ['#least', 'Select at least one repository.'], ['#new', 'New personal access token'], ['#check', 'Authorization check'], ['#retry', 'Retry check'], ['#failed', 'Authorization failed'], ['#wait', 'Authorizing...']],
    keeps: [['#owner', 'Releases'], ['#candidate', 'Star'], ['#description', 'Your repositories'], ['#repo-owner', 'Projects'], ['#repo', 'Star']]
  },
  {
    name: 'アプリのインストール画面で選んだリポジトリ', url: `${GH}/settings/installations/1`,
    body: '<div class="integrations-repository-picker"><div class="mini-repo-list-item"><strong><span class="owner">octocat</span>/<span class="repo" id="repo">Star</span></strong></div></div><strong id="other">Star</strong>',
    checks: [['#other', 'Star']], keeps: [['#repo', 'Star']]
  },
  {
    name: 'Fine-grained tokenの一覧の有効期限と削除', url: `${GH}/settings/personal-access-tokens`,
    body: `<div class="Subhead-actions"><a class="btn btn-sm" id="generate" href="/settings/personal-access-tokens/new">Generate new token</a></div>
      <p id="about">These are fine-grained, repository-scoped tokens suitable for personal <a href="https://docs.github.com/x">API</a> use and for using Git over HTTPS.</p>
      <div class="js-revoke-item"><h3 class="h5"><a id="token" href="/settings/personal-access-tokens/1">Releases</a></h3><div class="d-flex flex-wrap">
        <span class="text-small color-fg-muted"> <span class="position-relative"><a class="Link color-fg-attention" id="never" href="/settings/personal-access-tokens/1">This token has no expiration date</a> <tool-tip id="tip">To set a new expiration date, you must regenerate the token.</tool-tip></span></span>
        <span class="text-small color-fg-muted" id="on"> Expires on Tue, Sep 28 2027 </span><span class="text-small color-fg-muted" id="past"> Expired on Thu, Jul 2 2026 </span>
        <span class="text-small color-fg-muted"><span class="color-fg-muted" id="loading">Loading expiration ...</span></span></div>
        <details-dialog class="Box" id="dialog" aria-label="Confirm token deletion"><div class="Box-header"><h3 class="Box-title" id="sure">Are you sure you want to delete this token?</h3></div>
          <div class="flash flash-warn" id="lose">Any applications or scripts using this token will no longer be able to access the GitHub API. You cannot undo this action.</div>
          <button><span class="Button-label" id="yes">I understand, delete this token</span></button></details-dialog></div>`,
    checks: [['#generate', 'Generate new token'], ['#about', 'These are fine-grained, repository-scoped tokens suitable for personal <a>API</a> use and for using Git over HTTPS.'],
      ['#never', 'This token has no expiration date'], ['#tip', 'To set a new expiration date, you must regenerate the token.'], ['#on', 'Expires on {date}', { date: 'Tue, Sep 28 2027' }],
      ['#past', 'Expired on {date}', { date: 'Thu, Jul 2 2026' }], ['#loading', 'Loading expiration ...'], ['#sure', 'Are you sure you want to delete this token?'],
      ['#lose', 'Any applications or scripts using this token will no longer be able to access the GitHub API. You cannot undo this action.'], ['#yes', 'I understand, delete this token']],
    aria: [['#dialog', 'Confirm token deletion']], keeps: [['#token', 'Releases']]
  },
  {
    name: 'トークン（クラシック）の一覧', url: `${GH}/settings/tokens`,
    body: `<div class="container-md"><details><summary class="btn btn-sm select-menu-button"><span id="generate">Generate new token</span></summary><details-menu class="SelectMenu"><div><a href="/settings/personal-access-tokens/new"><div>
          <div class="f5 text-bold" id="fine">Generate new token</div><div class="color-fg-muted" id="scoped">Fine-grained, repo-scoped</div></div></a>
        <a href="/settings/tokens/new"><div><div class="f5 text-bold" id="classic">Generate new token (classic)</div><div class="color-fg-muted" id="general">For general use</div></div></a></div></details-menu></details>
      <div class="blankslate"><h3 id="empty">No personal access token created</h3><p id="need">Need an API token for scripts or testing? Generate a personal access token for quick access to the GitHub API.</p></div>
      <div class="listgroup-item"><strong><a id="token" href="/settings/tokens/123">Releases</a></strong></div>
      <div class="text-small color-fg-muted Box Box-body" id="about">Personal access tokens (classic) function like ordinary OAuth access tokens. They can be used instead of a password for Git over HTTPS, or can be used to <a href="https://docs.github.com/x">authenticate to the API over Basic Authentication</a>.</div></div>`,
    checks: [['#generate', 'Generate new token'], ['#fine', 'Generate new token'], ['#scoped', 'Fine-grained, repo-scoped'], ['#classic', 'Generate new token (classic)'], ['#general', 'For general use'],
      ['#empty', 'No personal access token created'], ['#need', 'Need an API token for scripts or testing? Generate a personal access token for quick access to the GitHub API.'],
      ['#about', 'Personal access tokens (classic) function like ordinary OAuth access tokens. They can be used instead of a password for Git over HTTPS, or can be used to <a>authenticate to the API over Basic Authentication</a>.']],
    keeps: [['#token', 'Releases']]
  },
  ...['/settings/apps', '/organizations/octo-org/settings/apps'].map((path) => ({
    name: `GitHub Appの一覧 ${path}`, url: `${GH}${path}`,
    body: '<div class="Subhead-actions"><a class="btn btn-sm" id="new" href="/settings/apps/new">New GitHub App</a></div><div class="Box-row"><div><a class="text-bold" id="app" href="/settings/apps/x">Releases</a></div></div>',
    checks: [['#new', 'New GitHub App']], keeps: [['#app', 'Releases']]
  })),
  {
    name: 'GitHub Appのクライアントシークレット', url: 'https://github.com/settings/apps/x/client_secrets',
    body: `<p class="blankslate-description" id="t0">Client secrets authenticate this GitHub App using the OAuth client flow.</p>`,
    checks: [['#t0', 'Client secrets authenticate this GitHub App using the OAuth client flow.']],
    aria: [], keeps: []
  },
  {
    name: 'GitHub Appのキーペア', url: 'https://github.com/settings/apps/x/key_pairs',
    body: `<p id="t0">You need a private key to sign access token requests. <a href="https://docs.github.com/x">Learn more about private keys</a>.</p><button><span class="Button-label" id="t1">New key</span></button><div class="flash"><span class="js-error-message" id="t2">There was a problem...</span></div><h5 id="t3">Private key</h5><h5 id="t4">Private key (generating)</h5><p id="t5">Added just now by <strong>octocat</strong></p><details-dialog class="Box"><h3 class="Box-title" id="t6">Delete private key?</h3></details-dialog><details-dialog class="Box"><div class="flash flash-warn flash-full" id="t7">This action cannot be undone. This key will stop working immediately. Are you sure you want to delete this private key?</div></details-dialog><nav class="UnderlineNav"><ul><li><a class="UnderlineNav-item" href="/settings/apps/x/client_secrets"><span id="cs">Client secrets</span></a></li><li><a class="UnderlineNav-item" href="/settings/apps/x/key_pairs"><span id="kp">Key pairs</span></a></li></ul></nav><code id="fp">Releases</code><button id="reload" aria-label="Reload keys"></button><button id="only" aria-label="You cannot delete the only private key. Generate a new key first."></button>`,
    checks: [['#t0', 'You need a private key to sign access token requests. <a>Learn more about private keys</a>.'], ['#t1', 'New key'], ['#t2', 'There was a problem...'], ['#t3', 'Private key'], ['#t4', 'Private key (generating)'], ['#t5', 'Added just now by <strong>{user}</strong>', { user: 'octocat' }], ['#t6', 'Delete private key?'], ['#t7', 'This action cannot be undone. This key will stop working immediately. Are you sure you want to delete this private key?']],
    aria: [['#reload', 'Reload keys'], ['#only', 'You cannot delete the only private key. Generate a new key first.']], keeps: [['#fp', 'Releases']],
    extra: (dict) => ['Client secrets', 'Key pairs'].forEach((text, i) => assert.equal(page.text(['#cs', '#kp'][i]), dict[text]))
  },
  {
    name: 'GitHub Appの詳細（配信がないときの案内と公開ボタン）', url: 'https://github.com/settings/apps/x/advanced',
    body: `<p id="t0">Detailed delivery information will be shown here once the hook has been triggered.</p><form><input type="submit" class="btn btn-danger" id="go" value="Make public"></form>`,
    checks: [['#t0', 'Detailed delivery information will be shown here once the hook has been triggered.']],
    aria: [], keeps: [],
    extra: (dict) => assert.equal(page.document.querySelector('#go').value, dict['Make public'])
  },
  {
    name: 'GitHub Appの新規登録', url: 'https://github.com/settings/apps/new',
    body: `<h2 class="Subhead-heading" id="t0">Create GitHub App</h2><label class="FormControl-label" id="t1">Expire user authorization tokens</label><fieldset><legend class="FormControl-label" id="t2">Where can this GitHub App be installed?</legend></fieldset><label class="FormControl-label" id="t3">Only on this account</label><span class="FormControl-radio-labelWrap"><span class="FormControl-caption" id="t4">Only allow this GitHub App to be installed on the @octocat account.</span></span><label class="FormControl-label" id="t5">Any account</label><span class="FormControl-radio-labelWrap"><span class="FormControl-caption" id="t6">Allow this GitHub App to be installed by any user or organization.</span></span><input type="submit" name="commit" id="commit" value="Create GitHub App">`,
    checks: [['#t0', 'Create GitHub App'], ['#t1', 'Expire user authorization tokens'], ['#t2', 'Where can this GitHub App be installed?'], ['#t3', 'Only on this account'], ['#t4', 'Only allow this GitHub App to be installed on the @{user} account.', { user: 'octocat' }], ['#t5', 'Any account'], ['#t6', 'Allow this GitHub App to be installed by any user or organization.']],
    aria: [], keeps: [],
    extra: () => assert.equal(page.document.querySelector('#commit').value, 'Create GitHub App')
  },
  ...['/settings/apps/x/permissions', '/organizations/octo-org/settings/apps/x/permissions', '/settings/apps/new'].map((path) => ({
    name: `GitHub Appの権限とイベント ${path}`, url: `https://github.com${path}`,
    body: `<div class="js-integration-permissions-selector">
      <p class="mb-4" id="intro">These <a href="https://docs.github.com/a">user permissions</a> are granted on an individual user basis as part of the
        <a href="https://docs.github.com/b">user authorization flow</a>.</p>
      <section class="js-permissions-selector"><div class="Box-header"><h3 class="Subhead-heading" id="head">Repository permissions</h3>
        <div class="Subhead-description"><span class="Label js-permission-list-selected-label"><span id="count">4</span> <span id="selected">selected</span></span>
          <span class="Label js-permission-list-mandatory-label"><span>1</span> <span id="mandatory">mandatory</span></span></div>
        <p class="text-small" id="about">Repository permissions permit access to repositories and related resources.</p></div>
      <ul>${APP_PERMISSION_NAMES.map((text, i) => `<li class="Box-row"><div class="flex-1"><div class="d-flex"><strong id="pn${i}">${text}</strong></div></div></li>`).join('')}
        ${APP_PERMISSION_TEXTS.map((text, i) => `<li class="Box-row"><div class="flex-1"><div class="text-small mr-2"><span class="color-fg-subtle" id="pt${i}">${text}</span></div></div></li>`).join('')}
        <li class="Box-row"><span class="Label js-selected-label" id="on">Selected</span><span class="Label js-mandatory-label" id="must">Mandatory</span>
          <button><span class="Button-label"><span class="color-fg-muted" id="access">Access:</span> <span id="value">Read-only</span></span></button>
          <button role="menuitemradio"><span class="ActionListItem-label" id="write">Read and write</span><span class="js-agentic-inactive-reason" id="agentic">Can't be used for Agentic Apps</span></button>
          <tool-tip id="tip">This is a mandatory permission and cannot be changed</tool-tip></li></ul>
      <div class="form-group"><div class="form-group-header"><label id="path">Path</label></div><div class="form-group-body"><div class="f6 py-1" id="paths">The content paths to single files your app can access.</div></div>
        <div class="sub-permissions-error error" id="long">One or more paths were too long (maximum is 255 characters)</div><div class="sub-permissions-error error" id="invalid">One or more paths contain invalid characters</div></div></section></div>
      <h2 id="subscribe">Subscribe to events</h2><p id="based">Based on the permissions you’ve selected, what events would you like to subscribe to?</p>
      <span class="flash flash-error js-integration-hook-event-permission-error" id="privilege">Change privileges to be able to select events</span>
      ${APP_EVENTS.map((text, i) => `<div class="col-6"><label><input type="checkbox"><span></span></label><label id="ev${i}">${text}</label><a id="ea${i}" href="https://docs.github.com/x" aria-label="Learn more about the ${text} event"></a></div>`).join('')}
      <h2><label id="note">Add a note to users</label></h2><div class="Subhead-description" id="shown">This note will be displayed on the permissions update approval page.</div>
      <textarea id="developer_note" aria-label="Add a note to your users explaining why you are requesting these changes."></textarea>
      <div class="flash flash-error"><h5 id="sure">Are you sure you want to update permissions?</h5><p id="prompt">Current users will be prompted to accept these changes and enable the new permissions on their installation.</p></div>
      <p id="broken">Releases <a href="https://docs.github.com/b">flow</a>. <br><br> Changes to permissions will be applied to all future installations. Current users will be prompted to accept any changes and enable the new permissions on their installation.</p>`,
    checks: [
      ['#intro', 'These <a>user permissions</a> are granted on an individual user basis as part of the <a>user authorization flow</a>.'],
      ['#head', 'Repository permissions'], ['#selected', 'selected'], ['#mandatory', 'mandatory'], ['#about', 'Repository permissions permit access to repositories and related resources.'],
      ...APP_PERMISSION_NAMES.map((text, i) => [`#pn${i}`, text]), ...APP_PERMISSION_TEXTS.map((text, i) => [`#pt${i}`, text]),
      ['#on', 'Selected'], ['#must', 'Mandatory'], ['#access', 'Access:'], ['#value', 'Read-only'], ['#write', 'Read and write'], ['#agentic', "Can't be used for Agentic Apps"],
      ['#tip', 'This is a mandatory permission and cannot be changed'], ['#path', 'Path'], ['#paths', 'The content paths to single files your app can access.'],
      ['#long', 'One or more paths were too long (maximum is 255 characters)'], ['#invalid', 'One or more paths contain invalid characters'],
      ['#subscribe', 'Subscribe to events'], ['#based', 'Based on the permissions you’ve selected, what events would you like to subscribe to?'], ['#privilege', 'Change privileges to be able to select events'],
      ...APP_EVENTS.filter((text) => !['Gollum', 'Meta'].includes(text)).map((text) => [`#ev${APP_EVENTS.indexOf(text)}`, text]),
      ['#note', 'Add a note to users'], ['#shown', 'This note will be displayed on the permissions update approval page.'],
      ['#sure', 'Are you sure you want to update permissions?'], ['#prompt', 'Current users will be prompted to accept these changes and enable the new permissions on their installation.']
    ],
    aria: [['#developer_note', 'Add a note to your users explaining why you are requesting these changes.'],
      ...APP_EVENTS.map((text, i) => [`#ea${i}`, `Learn more about the ${text} event`])],
    keeps: [['#count', '4']],
    // 途中に改行がある説明は、改行の後ろの段落だけを訳す
    extra: (dict) => assert.ok(flat(page.text('#broken')).endsWith(flat(dict['Changes to permissions will be applied to all future installations. Current users will be prompted to accept any changes and enable the new permissions on their installation.'])))
  })),
  {
    name: 'GitHub Appの名前が入る文', url: 'https://github.com/settings/apps/x/advanced',
    body: `<h2 id="activate">Activate optional features for Star & Fork</h2><p id="choose">Choose a feature to activate for Star & Fork:</p>
      <details-dialog class="Box" id="dialog" aria-label="Where should we transfer Star & Fork?"><div class="Box-header"><h3 id="where">Where should we transfer Star & Fork?</h3></div></details-dialog>
      <h2 id="install">Install Star & Fork</h2><p id="account">Choose an account to install Star & Fork on:</p><span class="tooltipped" id="state" aria-label="Star & Fork is installed on this account."></span>
      <button id="public" data-confirm="Any user or organization will be able to install this GitHub App. Are you sure you want to make Star & Fork public?"></button>
      <p id="delete">This action <strong>CANNOT</strong> be undone. This will permanently delete the
        <span class="branch-name text-bold ws-pre-wrap" id="app">Releases</span> GitHub App.</p>
      <span class="color-fg-muted" id="plain">selected</span>`,
    checks: [
      ['#activate', 'Activate optional features for {app}'], ['#choose', 'Choose a feature to activate for {app}:'], ['#where', 'Where should we transfer {app}?'],
      ['#install', 'Install {app}'], ['#account', 'Choose an account to install {app} on:']
    ].map(([selector, key]) => [selector, key, { app: 'Star & Fork' }]).concat([
      ['#delete', 'This action <strong>CANNOT</strong> be undone. This will permanently delete the <span>{app}</span> GitHub App.', { app: 'Releases' }]
    ]),
    aria: [['#dialog', 'Where should we transfer {app}?', { app: 'Star & Fork' }], ['#state', '{app} is installed on this account.', { app: 'Star & Fork' }]],
    keeps: [['#app', 'Releases'], ['#plain', 'selected']],
    extra: (dict) => assert.equal(page.document.querySelector('#public').getAttribute('data-confirm'),
      dict['Any user or organization will be able to install this GitHub App. Are you sure you want to make {app} public?'].replace('{app}', 'Star & Fork'))
  },
  ...['/settings/apps/new', '/settings/installations', '/octo-org/demo'].map((path) => ({
    name: `アプリの設定画面でなければ、アプリ名の変数を使わない ${path}`, url: `https://github.com${path}`,
    body: '<h2 id="heading">Install the toolchain</h2><button id="button">Install the toolchain</button><button id="word">selected</button>',
    keeps: [['#heading', 'Install the toolchain'], ['#button', 'Install the toolchain'], ['#word', 'selected']]
  })),
  {
    name: 'GitHub Appの設定（一般）', url: 'https://github.com/settings/apps/x',
    body: `<p><strong id="t0">Owned by:</strong> <a href="/octocat">@octocat</a></p>
      <p><strong id="t1">App ID:</strong> 123</p>
      <p class="text-small" id="t2">Using your App ID to get installation tokens? You can now <a href="https://docs.github.com/x">use your Client ID instead</a>.</p>
      <p><strong id="t3">Client ID:</strong> x</p>
      <details><summary class="btn btn-danger" id="t4">Revoke all user tokens</summary></details>
      <details-dialog class="Box"><div class="Box-header"><h3 class="Box-title" id="t5">Revoke all user tokens?</h3></div></details-dialog>
      <details-dialog class="Box"><div class="flash flash-warn" id="t6">Are you sure you want to revoke <strong>all</strong> user tokens for this application?</div></details-dialog>
      <p id="t7">All users of this application will be forced back through the <a href="https://docs.github.com/x">authorization flow</a> before they can use your application again.</p>
      <p id="t8">All SSH keys created by this application will also be deleted.</p>
      <p id="t9">This action is not reversible.</p>
      <button><span class="Button-content"><span class="Button-label" id="t10">I understand, revoke all user tokens</span></span></button>
      <p class="note" id="t11">GitHub Apps can use OAuth credentials to identify users. Learn more about identifying users by reading our <a href="https://docs.github.com/x">integration developer documentation</a>.</p>
      <h2 class="Subhead-heading" id="t12">Basic information</h2>
      <label id="t13">GitHub App name</label>
      <p class="note" id="t14">The name of your GitHub App.</p>
      <a class="tabnav-extra" id="t15" href="https://docs.github.com/md">Markdown supported</a>
      <label id="t16">Homepage URL</label>
      <p class="note" id="t17">The full URL to your GitHub App’s website.</p>
      <h2 class="Subhead-heading" id="t18">Identifying and authorizing users</h2>
      <div class="Subhead"><div class="Subhead-description" id="t19">The URIs to redirect to after a user authorizes your application. You may add up to 10 redirect URIs. Wildcard matching allows tokens to be sent to all subdomains and additional paths of the redirect URI. Only enable this if you are sure you have control over all possible matches. <a href="https://docs.github.com/x">Learn more about secure use of redirect URIs</a>.</div></div>
      <button class="btn-sm btn" id="t20">Add redirect URI</button>
      <label id="t21">Redirect URI</label>
      <label id="t22">Allow wildcard matching</label>
      <label id="t23">Request user authorization (OAuth) during installation</label>
      <label id="t24">Enable Device Flow</label>
      <h2 class="Subhead-heading" id="t25">Post installation</h2>
      <label id="t26">Setup URL (optional)</label>
      <p class="note" id="t27">Users will be redirected to this URL after installing your GitHub App to complete additional setup.</p>
      <label id="t28">Redirect on update</label>
      <p class="note" id="t29">Redirect users to the 'Setup URL' after installations are updated (E.g. repositories added/removed).</p>
      <label id="t30">Webhook URL</label>
      <label><span class="FormControl-caption" id="t31">We will deliver event details when this hook is triggered.</span></label>
      <p id="t32">There is currently a secret configured for this webhook. If you've lost or forgotten this secret, you can change it, but be aware that any integrations using this secret will need to be updated.</p>
      <button><span class="Button-content"><span class="Button-label" id="t33">Change secret</span></span></button>
      <h2 class="Subhead-heading" id="t34">Display information</h2>
      <p id="t35">Drag & drop</p>
      <label class="btn" id="t36">Upload a logo...</label>
      <p id="t37">You can also drag and drop a picture from your computer.</p>
      <button class="btn-danger btn" id="t38">Delete this image</button>
      <p id="upload-app-logo-message" class="drag-and-drop"><span class="loading" id="t39">Uploading…</span></p>
      <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t40">Only images, please. Try again.</span></p>
      <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t41">1MB or less, please. Try again.</span></p>
      <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t42">Whoops! Try again.</span></p>
      <p id="upload-app-logo-message" class="drag-and-drop"><span class="error" id="t43">File contents don’t match the file extension. Try again.</span></p>
      <label id="t44">Badge background color</label>
      <p class="note" id="t45">The hex value of the badge background color. Hex colors should only contain numbers and letters from a-f.</p>
      <span class="d-inline-block js-app-bgcolor-save-notice" id="t46">Saved</span>
      <h2 class="Subhead-heading" id="t47">IP allow list</h2>
      <p id="t48">Enter the IP addresses of your GitHub App to allow organizations with <a href="https://docs.github.com/x">IP allow lists</a> to selectively inherit the App's IP allow list when installed. <a href="https://docs.github.com/x">Learn more about App IP allow lists</a>.</p>
      <div class="Box"><div class="Box-body text-center color-fg-muted" id="t49">There are no IP addresses on the allow list yet.</div></div>
      <div class="Box-body"><div class="listgroup-item-title" id="t50">Check IP address</div></div>
      <p id="t51">Enter an IP address to check whether it is permitted by enabled entries on the IP allow list.</p>
      <nav aria-label="GitHub App settings" id="nav"><ul><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/0"><span class="ActionListItem-label" id="n0">Permissions & events</span></a></li><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/1"><span class="ActionListItem-label" id="n1">Optional features</span></a></li><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/2"><span class="ActionListItem-label" id="n2">Install App</span></a></li><li class="ActionListItem"><a class="ActionListContent" href="/settings/apps/x/3"><span class="ActionListItem-label" id="n3">Public page</span></a></li></ul></nav><nav aria-label="Breadcrumb" id="crumbs"><ol><li class="breadcrumb-item breadcrumb-item-selected"><a class="Link" id="app" href="/settings/apps/x">Releases</a></li></ol></nav><textarea id="desc" aria-label="This is displayed to users of your GitHub App"></textarea><input id="hex" placeholder="Hex color code" aria-label="IP address or range in CIDR notation"><input id="ip" aria-label="Short description of IP address or range"><div class="Box-row"><div id="entry">Releases</div></div>`,
    checks: [['#t0', 'Owned by:'],
      ['#t1', 'App ID:'],
      ['#t2', 'Using your App ID to get installation tokens? You can now <a>use your Client ID instead</a>.'],
      ['#t3', 'Client ID:'],
      ['#t4', 'Revoke all user tokens'],
      ['#t5', 'Revoke all user tokens?'],
      ['#t6', 'Are you sure you want to revoke <strong>all</strong> user tokens for this application?'],
      ['#t7', 'All users of this application will be forced back through the <a>authorization flow</a> before they can use your application again.'],
      ['#t8', 'All SSH keys created by this application will also be deleted.'],
      ['#t9', 'This action is not reversible.'],
      ['#t10', 'I understand, revoke all user tokens'],
      ['#t11', 'GitHub Apps can use OAuth credentials to identify users. Learn more about identifying users by reading our <a>integration developer documentation</a>.'],
      ['#t12', 'Basic information'],
      ['#t13', 'GitHub App name'],
      ['#t14', 'The name of your GitHub App.'],
      ['#t15', 'Markdown supported'],
      ['#t16', 'Homepage URL'],
      ['#t17', 'The full URL to your GitHub App’s website.'],
      ['#t18', 'Identifying and authorizing users'],
      ['#t19', 'The URIs to redirect to after a user authorizes your application. You may add up to 10 redirect URIs. Wildcard matching allows tokens to be sent to all subdomains and additional paths of the redirect URI. Only enable this if you are sure you have control over all possible matches. <a>Learn more about secure use of redirect URIs</a>.'],
      ['#t20', 'Add redirect URI'],
      ['#t21', 'Redirect URI'],
      ['#t22', 'Allow wildcard matching'],
      ['#t23', 'Request user authorization (OAuth) during installation'],
      ['#t24', 'Enable Device Flow'],
      ['#t25', 'Post installation'],
      ['#t26', 'Setup URL (optional)'],
      ['#t27', 'Users will be redirected to this URL after installing your GitHub App to complete additional setup.'],
      ['#t28', 'Redirect on update'],
      ['#t29', 'Redirect users to the \'Setup URL\' after installations are updated (E.g. repositories added/removed).'],
      ['#t30', 'Webhook URL'],
      ['#t31', 'We will deliver event details when this hook is triggered.'],
      ['#t32', 'There is currently a secret configured for this webhook. If you\'ve lost or forgotten this secret, you can change it, but be aware that any integrations using this secret will need to be updated.'],
      ['#t33', 'Change secret'],
      ['#t34', 'Display information'],
      ['#t35', 'Drag & drop'],
      ['#t36', 'Upload a logo...'],
      ['#t37', 'You can also drag and drop a picture from your computer.'],
      ['#t38', 'Delete this image'],
      ['#t39', 'Uploading…'],
      ['#t40', 'Only images, please. Try again.'],
      ['#t41', '1MB or less, please. Try again.'],
      ['#t42', 'Whoops! Try again.'],
      ['#t43', 'File contents don’t match the file extension. Try again.'],
      ['#t44', 'Badge background color'],
      ['#t45', 'The hex value of the badge background color. Hex colors should only contain numbers and letters from a-f.'],
      ['#t46', 'Saved'],
      ['#t47', 'IP allow list'],
      ['#t48', 'Enter the IP addresses of your GitHub App to allow organizations with <a>IP allow lists</a> to selectively inherit the App\'s IP allow list when installed. <a>Learn more about App IP allow lists</a>.'],
      ['#t49', 'There are no IP addresses on the allow list yet.'],
      ['#t50', 'Check IP address'],
      ['#t51', 'Enter an IP address to check whether it is permitted by enabled entries on the IP allow list.'],
      ['#n0', 'Permissions & events'],
      ['#n1', 'Optional features'],
      ['#n2', 'Install App'],
      ['#n3', 'Public page']],
    aria: [['#nav', 'GitHub App settings'], ['#crumbs', 'Breadcrumb'], ['#desc', 'This is displayed to users of your GitHub App'], ['#hex', 'IP address or range in CIDR notation'], ['#ip', 'Short description of IP address or range']], keeps: [['#app', 'Releases'], ['#entry', 'Releases']]
  },
  {
    name: 'GitHub Appの設定（認証情報）', url: 'https://github.com/settings/apps/x/credentials',
    body: `<div class="blankslate"><h2 class="blankslate-heading" id="t0">You have no client secrets</h2></div>
      <p class="blankslate-description" id="t1">Client secrets authenticate this GitHub App using the OAuth client flow.</p>
      `,
    checks: [['#t0', 'You have no client secrets'],
      ['#t1', 'Client secrets authenticate this GitHub App using the OAuth client flow.']],
    aria: [], keeps: []
  },
  {
    name: 'GitHub Appの設定（オプション機能）', url: 'https://github.com/organizations/octo-org/settings/apps/x/beta',
    body: `<strong class="mb-2" id="t0">User-to-server token expiration</strong>
      <p class="note" id="t1">User-to-server access tokens will expire after 8 hours. A Refresh Token will be provided which can be exchanged for a new access token.</p>
      <button class="btn" id="out" aria-label="Disable user-to-server token expiration for this app.">Opt-out</button>`,
    checks: [['#t0', 'User-to-server token expiration'],
      ['#t1', 'User-to-server access tokens will expire after 8 hours. A Refresh Token will be provided which can be exchanged for a new access token.'],
      ['#out', 'Opt-out']],
    aria: [['#out', 'Disable user-to-server token expiration for this app.']], keeps: []
  },
  {
    name: 'GitHub Appの設定（詳細）', url: 'https://github.com/settings/apps/x/advanced',
    body: `<label id="t0">Type the name of the GitHub App to confirm:</label>
      <label id="t1">New owner's GitHub username, organization, or enterprise name:</label>
      <label id="t2">Type in the name of the new owner</label>
      <p id="t3">When the transfer is completed, this app will be automatically uninstalled from your account.</p>
      <button><span class="Button-content"><span class="Button-label" id="t4">Transfer this GitHub App</span></span></button>
      <div class="Box-row"><strong id="t5">Transfer ownership of this GitHub App</strong></div>
      <button><span class="Button-content"><span class="Button-label" id="t6">Delete GitHub App</span></span></button>
      <h1 class="Overlay-title" id="t7">Delete GitHub App?</h1>
      <p id="t8">This will also uninstall the GitHub App from <strong>1 account</strong>.</p>
      <label id="t9">Please type in the name of the GitHub App to confirm</label>
      <button><span class="Button-content"><span class="Button-label" id="t10">I understand the consequences, delete this GitHub App</span></span></button>
      <div class="Box-row"><strong id="t11">Delete this GitHub App</strong></div>
      <div class="Box-row"><div id="t12">This cannot be undone. Please be certain.</div></div>
      <div class="Box-row"><strong id="t13">Make this GitHub App public</strong></div>
      <div class="Box-row"><div id="t14">Allow this GitHub App to be installed on other accounts.</div></div>
      <p id="many">This will also uninstall the GitHub App from <strong>12 accounts</strong>.</p><p>This action <strong>CANNOT</strong> be undone. This will permanently delete the <span class="branch-name text-bold ws-pre-wrap" id="name">Releases</span> GitHub App.</p><input id="who" placeholder="Search for new owner" aria-label="Type in the name of the GitHub App to confirm that you want to transfer this owner.">`,
    checks: [['#t0', 'Type the name of the GitHub App to confirm:'],
      ['#t1', 'New owner\'s GitHub username, organization, or enterprise name:'],
      ['#t2', 'Type in the name of the new owner'],
      ['#t3', 'When the transfer is completed, this app will be automatically uninstalled from your account.'],
      ['#t4', 'Transfer this GitHub App'],
      ['#t5', 'Transfer ownership of this GitHub App'],
      ['#t6', 'Delete GitHub App'],
      ['#t7', 'Delete GitHub App?'],
      ['#t8', 'This will also uninstall the GitHub App from <strong>1 account</strong>.'],
      ['#t9', 'Please type in the name of the GitHub App to confirm'],
      ['#t10', 'I understand the consequences, delete this GitHub App'],
      ['#t11', 'Delete this GitHub App'],
      ['#t12', 'This cannot be undone. Please be certain.'],
      ['#t13', 'Make this GitHub App public'],
      ['#t14', 'Allow this GitHub App to be installed on other accounts.'],
      ['#many', 'This will also uninstall the GitHub App from <strong>{count} accounts</strong>.', { count: '12' }]],
    aria: [['#who', 'Type in the name of the GitHub App to confirm that you want to transfer this owner.']], keeps: [['#name', 'Releases']]
  },
  {
    name: 'GitHub Appの設定（インストール）', url: 'https://github.com/settings/apps/x/installations',
    body: `<div class="BtnGroup"><span class="tooltipped" id="t0">Installed</span></div>
      <div class="Box-row"><span class="text-bold" id="account">Releases</span><a class="btn" id="gear" href="/settings/installations/1" aria-label="Installation settings"></a></div>`,
    checks: [['#t0', 'Installed']],
    aria: [['#gear', 'Installation settings']], keeps: [['#account', 'Releases']]
  },
  // CSS Modulesのクラス名の形式ごとに確かめる
  ...[['QuickSetupBox-module_mMHnnG_', 'GitCommandsBlock-module_enubWG_', 'SidebarAbout-module_eqNI3a_', ''], ['QuickSetupBox-module__', 'GitCommandsBlock-module__', 'SidebarAbout-module__', '__abc12']].map(([box, commands, about, hash]) => ({
    name: `空のリポジトリのトップ（${box}）`, url: REPO,
    body: `<ul class="list-style-none d-flex flex-shrink-0 flex-wrap"><li><button aria-labelledby="pin"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="pin">Pin octocat/Releases to your profile</span></li>
        <li><button id="fork" aria-label="Cannot fork because octocat/Releases is empty"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="empty">Cannot fork because octocat/Releases is empty</span></li>
        <li><div><div class="prc-ButtonGroup-Item-PqvDl"><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="lists">Star lists</span></div></div></li></ul>
      <div class="${about}noDescription${hash}"><span id="none">No description, website, or topics provided.</span></div><button id="edit" aria-label="Edit repository metadata"></button>
      <div class="prc-Card-Card-pYjuL OnboardingPrompts-module_2cbdmW_Prompt"><h3 id="copilot">Set up GitHub Copilot</h3><p id="agent">AI coding agent for tasks, projects, and automated work.</p><a class="prc-Button-ButtonBase-9n-Xk" href="/copilot"><span><span id="start">Get started with GitHub Copilot</span></span></a></div>
      <div class="prc-Card-Card-pYjuL OnboardingPrompts-module_2cbdmW_Prompt"><h3 id="add">Add collaborators to this repository</h3><p id="search">Search for people using their GitHub username or email address.</p><a class="prc-Button-ButtonBase-9n-Xk" href="${REPO}/settings/access"><span><span id="invite">Invite collaborators</span></span></a></div>
      <div class="${box}QuickSetup${hash}"><div class="${box}Header${hash}"><h3 class="${box}Title${hash}" id="quick"><strong>Quick setup</strong> — if you’ve done this kind of thing before</h3>
        <div><a class="prc-Button-ButtonBase-9n-Xk" href="x-github-client://x"><span><span id="desktop">Set up in GitHub Desktop</span></span></a><strong class="${box}OrSeparator${hash}" id="or">or</strong><ul id="protocol" aria-label="Clone protocol"></ul>
        <span class="${box}CloneInput${hash}"><input id="url" aria-label="Clone URL" value="https://github.com/octocat/Releases.git"><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="copy" aria-label="Copy URL to clipboard">Copy URL to clipboard</span></span></div>
        <p class="${box}Intro${hash}" id="intro">Get started by<!-- --> <a href="${REPO}/new/main">creating a new file</a> <!-- -->or<!-- --> <a href="${REPO}/upload">uploading an existing file</a>. We recommend every repository include a<!-- --> <a href="${REPO}/new/main?readme=1">README</a>,<!-- --> <a href="${REPO}/community/license/new">LICENSE</a>, and<!-- --> <a href="${REPO}/new/main?filename=.gitignore">.gitignore</a>.</p></div>
        <div class="${commands}CommandRow${hash}"><h3 class="${commands}CommandRowHeading${hash}" id="create">…or create a new repository on the command line</h3><div class="${commands}CommandRowBodyWrapper${hash}"><pre><code id="code">git init</code></pre><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="copyCreate">Copy create commands to clipboard</span></div></div>
        <div class="${commands}CommandRow${hash}"><h3 class="${commands}CommandRowHeading${hash}" id="push">…or push an existing repository from the command line</h3><div class="${commands}CommandRowBodyWrapper${hash}"><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="copyPush">Copy push commands to clipboard</span></div></div></div>
      <p class="${commands}ProTip${hash}"><svg></svg><span id="tip"><strong>ProTip!</strong> Use the URL for this page when adding GitHub as a remote.</span></p><h3 id="other"><strong>or</strong></h3><a class="btn" id="button" href="/x">or</a>`,
    checks: [['#pin', 'Pin {owner}/{repo} to your profile', { owner: 'octocat', repo: 'Releases' }], ['#empty', 'Cannot fork because {owner}/{repo} is empty', { owner: 'octocat', repo: 'Releases' }], ['#lists', 'Star lists'],
      ['#none', 'No description, website, or topics provided.'], ['#copilot', 'Set up GitHub Copilot'], ['#agent', 'AI coding agent for tasks, projects, and automated work.'], ['#start', 'Get started with GitHub Copilot'],
      ['#add', 'Add collaborators to this repository'], ['#search', 'Search for people using their GitHub username or email address.'], ['#invite', 'Invite collaborators'],
      ['#quick', '<strong>Quick setup</strong> — if you’ve done this kind of thing before'], ['#desktop', 'Set up in GitHub Desktop'], ['#or', 'or'], ['#copy', 'Copy URL to clipboard'],
      ['#intro', 'Get started by <a>creating a new file</a> or <a>uploading an existing file</a>. We recommend every repository include a <a>README</a>, <a>LICENSE</a>, and <a>.gitignore</a>.'],
      ['#create', '…or create a new repository on the command line'], ['#copyCreate', 'Copy create commands to clipboard'], ['#push', '…or push an existing repository from the command line'], ['#copyPush', 'Copy push commands to clipboard'],
      ['#tip', '<strong>ProTip!</strong> Use the URL for this page when adding GitHub as a remote.']],
    aria: [['#fork', 'Cannot fork because {owner}/{repo} is empty', { owner: 'octocat', repo: 'Releases' }], ['#edit', 'Edit repository metadata'], ['#protocol', 'Clone protocol'], ['#url', 'Clone URL'], ['#copy', 'Copy URL to clipboard']],
    keeps: [['#code', 'git init'], ['#other', 'or'], ['#button', 'or']],
    extra: () => assert.equal(page.document.querySelector('#url').value, 'https://github.com/octocat/Releases.git')
  })),
  ...[
    'Cannot fork because {owner}/{repo} has forking disabled', 'Cannot fork because {owner}/{repo} is locked', 'Cannot fork because {owner}/{repo} is disabled',
    'Cannot fork because {owner}/{repo} is unavailable due to a DMCA takedown', 'Cannot fork because {owner}/{repo} is currently unavailable', 'Cannot fork because repository is offline',
    'Cannot fork because the repository is outside of your enterprise', 'You own {owner}/{repo} and are not a member of any organizations', 'Cannot fork {owner}/{repo}'
  ].map((reason, i) => {
    const names = { owner: 'octo-org', repo: 'Star' };
    const text = reason.replace('{owner}/{repo}', 'octo-org/Star');
    // Codespacesのカードのボタンは、リンクでもbuttonでも訳す
    const tag = i % 2 ? 'a' : 'button';
    const card = (id, title, description, button, element) => `<div class="OnboardingPrompts-module_2cbdmW_PromptItem prc-Stack-StackItem-TzbLx"><div class="prc-Card-Card-pYjuL OnboardingPrompts-module_2cbdmW_Prompt"><div class="prc-Card-CardBody-W1o-l">
      <div class="prc-Card-CardContent-omZDS"><h3 class="prc-Card-CardHeading-3HXyS" id="${id}Title">${title}</h3><p class="prc-Card-CardDescription-MnJ3F" id="${id}Text">${description}</p></div>
      <${element} class="prc-Button-ButtonBase-9n-Xk"><span class="prc-Button-ButtonContent-Iohp5"><span class="prc-Button-Label-FWkx3" id="${id}Button">${button}</span></span></${element}></div></div></div>`;
    const codespaces = ['Start coding with Codespaces', 'Add a README file and start coding in a secure, configurable, and dedicated development environment.', 'Create a codespace'];
    const access = ['Give access to the people you work with', 'Ensure the right people and teams have access to this repository.', 'Manage access'];
    return {
      name: `Organizationの空のリポジトリのトップ（${reason}）`, url: `${GH}/octo-org/Star`,
      body: `<ul class="list-style-none d-flex flex-shrink-0 flex-wrap"><li><button id="fork" aria-label="${text}"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="reason">${text}</span></li></ul>
        <strong><a class="prc-Link-Link-9ZwDx" id="name" href="/octo-org/Star">Star</a></strong>${card('code', ...codespaces, tag)}${card('access', ...access, 'a')}`,
      checks: [['#reason', reason, names], ...[['code', codespaces], ['access', access]].flatMap(([id, keys]) => ['Title', 'Text', 'Button'].map((part, n) => [`#${id}${part}`, keys[n]]))],
      aria: [['#fork', reason, names]], keeps: [['#name', 'Star']]
    };
  }),
  {
    name: '公開リポジトリの設定（一般）', url: `${REPO}/settings`,
    body: `<div class="avatar-upload">${['Uploading...', 'This file is empty.', 'Please upload a picture smaller than 1 MB.', 'Please upload a picture smaller than 10,000x10,000.', 'We only support PNG, GIF, or JPG pictures.',
        'Something went really wrong and we can’t process that picture.', 'File contents don’t match the file extension.'].map((text, i) => `<div class="upload-state" id="state${i}"> ${text} </div>`).join('')}</div>
      <dialog class="Overlay" id="visibility-menu-dialog-private"><h1 class="Overlay-title" id="title">Make octocat/Releases private</h1><div class="Overlay-body" id="body" aria-label="Effects of making this repository private"><div id="repo-visibility-warning-private-container"><div class="mt-2">
        ${['Any custom Dependabot alert rules will be disabled unless GitHub Advanced Security is enabled for this repository.', 'Current forks will remain public and will be detached from this repository.', 'Advanced Security will be disabled.'
        ].map((text, i) => `<div class="TimelineItem repository-visibility-change-warning"><div class="TimelineItem-body" id="effect${i}"> ${text} </div></div>`).join('')}</div></div></div>
        <button type="submit"><span class="Button-content"><span class="Button-label" id="private">Make this repository private</span></span></button></dialog>
      <dialog class="Overlay"><div class="Overlay-body"><div class="flex-1"><p class="overflow-hidden mb-1" id="stop">Security features will be interrupted:</p><ul class="tmp-ml-3"><li><span id="scan">Code scanning will be paused</span></li></ul></div></div></dialog>`,
    checks: [['#state0', 'Uploading...'], ['#state1', 'This file is empty.'], ['#state2', 'Please upload a picture smaller than 1 MB.'], ['#state3', 'Please upload a picture smaller than 10,000x10,000.'],
      ['#state4', 'We only support PNG, GIF, or JPG pictures.'], ['#state5', 'Something went really wrong and we can’t process that picture.'], ['#state6', 'File contents don’t match the file extension.'],
      ['#title', 'Make {owner}/{repo} private', { owner: 'octocat', repo: 'Releases' }], ['#private', 'Make this repository private'], ['#stop', 'Security features will be interrupted:'], ['#scan', 'Code scanning will be paused'],
      ['#effect0', 'Any custom Dependabot alert rules will be disabled unless GitHub Advanced Security is enabled for this repository.'], ['#effect1', 'Current forks will remain public and will be detached from this repository.'],
      ['#effect2', 'Advanced Security will be disabled.']],
    aria: [['#body', 'Effects of making this repository private']]
  },
  // アーカイブ済みのリポジトリの案内は、どの画面にも出る。新しい画面と以前の形の画面で、作りと文が違う
  ...[['', '<div class="prc-Flash-Flash-q6HW0 ArchivedRepoBanner-module_x_Banner"><div><strong id="banner">This repo was archived by the owner on Apr 25, 2026. It is now read-only.</strong></div></div>', 'repo'],
    ['/issues', '<div class="prc-Flash-Flash-q6HW0 ArchivedRepoBanner-module_x_Banner"><div><strong id="banner">This repo was archived by the owner on Apr 25, 2026. It is now read-only.</strong></div></div>', 'repo'],
    ['/pulls', '<div class="flash flash-warn flash-full border-top-0" id="banner"> This repository was archived by the owner on Apr 25, 2026. It is now read-only. </div>', 'repository']
  ].map(([path, html, word]) => ({
    name: `アーカイブ済みのリポジトリの案内（${path || '/'}）`, url: REPO + path,
    body: `<main>${html}${path ? '' : `<div id="repo-title-component"><div data-testid="repo-name-wrapper"><strong><a id="name" data-testid="repo-name-link" href="/octo-org/Private">Private</a></strong></div>
      <span class="mr-1 v-align-middle prc-Label-Label-qG-Zu" id="label">Private archive</span></div>`}</main>`,
    checks: [['#banner', `This ${word} was archived by the owner on {date}. It is now read-only.`, { date: 'Apr 25, 2026' }], ...(path ? [] : [['#label', 'Private archive']])], keeps: path ? [] : [['#name', 'Private']]
  })),
  {
    name: 'アーカイブ済みのリポジトリの設定', url: `${REPO}/settings`,
    body: `<main><div class="flash flash-warn flash-full border-top-0" id="banner"> This repository was archived by the owner on Apr 25, 2026. It is now read-only. </div>
      <div id="options_bucket"><p id="hidden"> Most repository settings are hidden for archived repositories. This repository must be unarchived to change them. </p>
      <div class="Box Box--danger"><ul><li class="Box-row"><div class="flex-1"><strong id="unarchive">Unarchive this repository</strong><p class="mb-0" id="mark"> Mark this repository as unarchived and read-write. </p></div>
        <button class="Button--danger Button"><span class="Button-content"><span class="Button-label" id="open">Unarchive this repository</span></span></button></li></ul></div></div>
      <dialog class="Overlay"><h1 class="Overlay-title" id="title"> Unarchive repository </h1><scrollable-region><div class="Overlay-body"><div class="d-flex flex-nowrap"><div class="tmp-pl-3 flex-1"><p class="overflow-hidden" id="make">This will make <strong>octocat/Releases</strong> read-write.</p>
        <p class="overflow-hidden mb-1" id="once">Once unarchived, the following can be modified and commented on:</p><ul class="tmp-ml-3"><li id="issues">Issues</li></ul></div></div>
        <button class="Button--danger Button"><span class="Button-content"><span class="Button-label"><span class="d-md-inline-block d-none" id="long">I understand the consequences, unarchive this repository</span> <span class="d-inline-block d-md-none" id="short">Unarchive this repository</span></span></span></button></div></scrollable-region></dialog></main>`,
    checks: [['#banner', 'This repository was archived by the owner on {date}. It is now read-only.', { date: 'Apr 25, 2026' }],
      ['#hidden', 'Most repository settings are hidden for archived repositories. This repository must be unarchived to change them.'],
      ['#unarchive', 'Unarchive this repository'], ['#mark', 'Mark this repository as unarchived and read-write.'], ['#open', 'Unarchive this repository'], ['#title', 'Unarchive repository'],
      ['#make', 'This will make <strong>{owner}/{repo}</strong> read-write.', { owner: 'octocat', repo: 'Releases' }], ['#once', 'Once unarchived, the following can be modified and commented on:'], ['#issues', 'Issues'],
      ['#long', 'I understand the consequences, unarchive this repository'], ['#short', 'Unarchive this repository']]
  },
  // ボタンを押すたびに、次の段階の中身が差し込まれる。件数は、数字と語の間に空白がない
  ...[[0, 'stars', 1, 'watcher'], [1, 'star', '1,234', 'watchers']].map(([stars, star, watchers, watcher]) => {
    const counts = (step) => `<div class="TimelineItem repository-visibility-change-warning"><div class="TimelineItem-badge"></div><div class="TimelineItem-body text-bold" id="erase${step}"> Making this repository private could erase these counts by removing stars and watchers associated to users that will no longer have access to this repository: </div></div>
      <div class="tmp-mb-3 text-center"><span class="btn color-fg-danger cursor-default" id="stars${step}"><svg></svg>${stars}<span class="ml-1">${star}</span></span><span class="btn color-fg-danger cursor-default" id="watchers${step}"><svg></svg>${watchers}<span class="ml-1">${watcher}</span></span></div>`;
    const key = (count, word) => `${count === 1 ? 1 : '{count}'}<span>${word}</span>`;
    return {
      name: `プライベートへの変更で消えるスターとウォッチの数（${stars}・${watchers}）`, url: `${REPO}/settings`,
      body: `<dialog class="Overlay" id="visibility-menu-dialog-private"><div class="Overlay-body"><div class="text-center"><p class="text-bold f3 mt-2" id="target">Star</p></div><div id="repo-visibility-warning-private-container"><hr><div class="mt-2">${counts(2)}</div></div></div></dialog>`,
      prepare: (document) => document.querySelector('.Overlay-body').insertAdjacentHTML('beforeend', `<div id="repo-visibility-warning-private-container"><div class="flash tmp-mt-3 flash-warn" id="warning"> <svg></svg> Warning: this is a destructive action </div>${counts(3)}</div>`),
      checks: [['#warning', 'Warning: this is a destructive action'], ...[2, 3].flatMap((step) => [
        [`#erase${step}`, 'Making this repository private could erase these counts by removing stars and watchers associated to users that will no longer have access to this repository:'],
        [`#stars${step}`, key(stars, star), { count: stars }], [`#watchers${step}`, key(watchers, watcher), { count: watchers }]
      ])],
      keeps: [['#target', 'Star']]
    };
  }),
  {
    name: '公開範囲の変更と削除の確認ダイアログ', url: `${REPO}/settings`,
    body: `<dialog class="Overlay" id="visibility-menu-dialog-public"><div class="Overlay-body"><div id="repo-visibility-warning-public-container"><div class="mt-2">
        ${['The code will be visible to everyone who can visit https://github.com', 'Anyone can fork your repository.', 'All push rulesets will be disabled.', 'Your changes will be published as activity.',
          'Actions history and logs will be visible to everyone.'].map((text, i) => `<div class="TimelineItem TimelineItem--condensed repository-visibility-change-warning"><div class="TimelineItem-badge"></div><div class="TimelineItem-body" id="effect${i}"> ${text} </div></div>`).join('')}</div></div></div>
        <button type="button"><span class="Button-content"><span class="Button-label" id="read">I have read and understand these effects</span></span></button><button type="submit"><span class="Button-content"><span class="Button-label" id="public">Make this repository public</span></span></button></dialog>
      <dialog class="Overlay" id="repo-delete-menu-dialog"><div class="Overlay-body"><div id="repo-delete-warning-container"><div class="text-center"><p class="text-bold f3" id="target">octocat/Releases</p></div><div class="flash flash-warn" id="warn"> Unexpected bad things will happen if you don’t read this! </div>
        <div class="mt-2"><div class="TimelineItem repository-delete-warning"><div class="TimelineItem-badge"></div><div class="TimelineItem-body" id="lose"> This will permanently delete the <strong>octocat/Releases</strong> repository, wiki, issues, comments, packages, secrets, workflow runs, and remove all collaborator associations. </div></div>
        <div class="TimelineItem repository-delete-warning"><div class="TimelineItem-body" id="plan"> This will not change your billing plan. If you want to downgrade, you can do so in your Billing Settings. </div></div></div></div></div>
        <primer-text-field><label class="FormControl-label" id="type"> To confirm, type "octocat/Releases" in the box below </label></primer-text-field></dialog>`,
    checks: [['#effect0', 'The code will be visible to everyone who can visit https://github.com'], ['#effect1', 'Anyone can fork your repository.'], ['#effect2', 'All push rulesets will be disabled.'],
      ['#effect3', 'Your changes will be published as activity.'], ['#effect4', 'Actions history and logs will be visible to everyone.'], ['#read', 'I have read and understand these effects'], ['#public', 'Make this repository public'],
      ['#warn', 'Unexpected bad things will happen if you don’t read this!'], ['#plan', 'This will not change your billing plan. If you want to downgrade, you can do so in your Billing Settings.'],
      ['#lose', 'This will permanently delete the <strong>{owner}/{repo}</strong> repository, wiki, issues, comments, packages, secrets, workflow runs, and remove all collaborator associations.', { owner: 'octocat', repo: 'Releases' }],
      ['#type', 'To confirm, type "{owner}/{repo}" in the box below', { owner: 'octocat', repo: 'Releases' }]],
    keeps: [['#target', 'octocat/Releases']]
  },
  // Organizationのリポジトリの設定。個人のリポジトリとは文言が違う
  {
    name: 'Organizationのリポジトリの設定（一般）', url: `${REPO}/settings`,
    body: `<nav-list><ul><li><a class="ActionListContent" href="/octo-org/demo/settings/rules/dashboard"><span class="ActionListItem-label" id="dashboard"> Dashboard </span></a></li></ul></nav-list>
      <div id="options_bucket"><div class="form-checkbox js-repo-option"><input type="checkbox" id="allow_private_repository_forking"><label for="allow_private_repository_forking" class="color-fg-muted" id="forking">Allow forking</label><p id="unaffected" class="note">If disabled, existing forks will be unaffected.</p></div></div>
      <dialog class="Overlay" id="repo-delete-menu-dialog"><div class="Overlay-body"><div id="repo-delete-warning-container"><div class="mt-2"><div class="TimelineItem repository-delete-warning"><div class="TimelineItem-badge"></div><div class="TimelineItem-body" id="lose">
        This will permanently delete the <strong>octo-org/Star</strong> repository, wiki, issues, comments, packages, secrets, workflow runs, and remove all team associations. </div></div></div></div></div></dialog><h2 id="name">Dashboard</h2>`,
    checks: [['#dashboard', 'Dashboard'], ['#forking', 'Allow forking'], ['#unaffected', 'If disabled, existing forks will be unaffected.'],
      ['#lose', 'This will permanently delete the <strong>{owner}/{repo}</strong> repository, wiki, issues, comments, packages, secrets, workflow runs, and remove all team associations.', { owner: 'octo-org', repo: 'Star' }]],
    keeps: [['#name', 'Dashboard']]
  },
  {
    name: 'Organizationのリポジトリのルールセット', url: `${REPO}/settings/rules`,
    body: `<div class="d-flex my-2"><div></div><div class="color-fg-muted" id="notice">Your rulesets won't be enforced on this private repository until you<!-- --> <a class="prc-Link-Link-9ZwDx" href="/organizations/octo-org/billing/plans">upgrade this organization account to GitHub Team.</a></div></div>`,
    checks: [['#notice', "Your rulesets won't be enforced on this private repository until you <a>upgrade this organization account to GitHub Team.</a>"]]
  },
  {
    name: 'Organizationのリポジトリのルールセットのインサイト', url: `${REPO}/settings/rules/insights`,
    body: `<h1 class="Subhead-heading" id="title">Repository ruleset insights</h1><div class="border"><div><h1 class="Heading__wT3EQl prc-Heading-Heading-MtWFE" id="see">See how rulesets are affecting this repository</h1><span class="color-fg-muted tmp-mt-3" id="about">Enterprise accounts enable you to review commits against rulesets to track pass, fail, or bypass status for greater oversight and understanding.</span></div></div>`,
    checks: [['#title', 'Repository ruleset insights'], ['#see', 'See how rulesets are affecting this repository'],
      ['#about', 'Enterprise accounts enable you to review commits against rulesets to track pass, fail, or bypass status for greater oversight and understanding.']]
  },
  ...[1, 2].map((issues) => ({
    name: `ルールセットのダッシュボード（絞り込みの問題が${issues}件）`, url: `${REPO}/settings/rules/dashboard`,
    body: `<react-app class="loaded"><h1 class="prc-PageHeader-Title-p0Mgh" id="title">Repository ruleset dashboard</h1><div class="FormControl" id="filter" aria-label="Filter rule insights dashboard"><label class="FormControl-label sr-only" id="label">Filter rule insights dashboard</label>
        <div class="styled-input-container Box_0__HkKqOF"><div class="styled-input-content" id="query"><span><span>evaluate-status</span><span class="delimiter">:</span><span><span class="valid-filter-value">active</span></span></span></div></div></div>
      <section class="prc-Banner-Banner-IPLJ2"><h2 class="prc-Banner-BannerTitle-T4z0L"><span id="issues">Filter contains ${issues} ${issues === 1 ? 'issue' : 'issues'}:</span></h2></section>
      <div><h2 class="ChartCardTitleHeading__sxSzmH" id="suites">Rule Suites</h2><div class="ChartCardActionsContainer__F-oH47"><button></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="options">Chart options</span></div></div>
      ${['Allowed', 'Failed', 'Bypassed'].map((name) => `<div class="MetricCard__8uM4ln Box"><div class="Title__Sid8wP text-bold" id="${name}">${name}</div><div class="Link__CnooEK"><a class="prc-Link-Link-9ZwDx" href="${REPO}/settings/rules/insights" id="view${name}">View ${name.toLowerCase()} runs</a></div>
        <div class="Content__KyLTNB d-flex"><div class="Metric__4mTtby pr-1">0</div><div class="TimeSpan__ucc6NL" id="span${name}">in the time period</div></div></div>`).join('')}
      <h2 class="ChartCardTitleHeading__sxSzmH" id="actors">Bypasses by actor</h2><div class="ChartCardDescriptionText__7Lo3AT" id="most">Members who have bypassed the most</div><div class="highcharts-axis-labels"><span id="actor">Star</span></div></react-app>`,
    checks: [['#title', 'Repository ruleset dashboard'], ['#label', 'Filter rule insights dashboard'], ['#issues', ...(issues === 1 ? ['Filter contains 1 issue:'] : ['Filter contains {count} issues:', { count: issues }])],
      ['#suites', 'Rule Suites'], ['#options', 'Chart options'], ['#actors', 'Bypasses by actor'], ['#most', 'Members who have bypassed the most'],
      ...['Allowed', 'Failed', 'Bypassed'].flatMap((name) => [[`#${name}`, `${name} rule suites`], [`#view${name}`, `View ${name.toLowerCase()} runs`], [`#span${name}`, 'in the time period']])],
    aria: [['#filter', 'Filter rule insights dashboard']], keeps: [['#query', 'evaluate-status:active'], ['#actor', 'Star']]
  })),
  {
    name: 'リポジトリのカスタムプロパティ', url: `${REPO}/settings/custom-properties`,
    body: `<h1 class="prc-PageHeader-Title-p0Mgh" id="title">Repository custom properties</h1><p class="subtitleText__mfUnU4" id="about">Add metadata to your repositories, such as compliance frameworks, data sensitivity, or project details.</p>
      <form><div class="propertyRow__4Ig3kO" role="listitem" data-testid="property-row"><div class="FormControl__0qzNQe"><label class="FormControl_Label__Svv_Rm" id="property">Star</label><span class="FormControl_Caption__TryntS" id="description">Star</span></div></div><button id="save">Save changes</button></form>
      <div data-component="Portal"><div role="dialog"><div data-testid="filtered-action-list"><ul role="listbox"><li role="option" id="option">Star</li><li role="option"><span id="option2">Allowed</span></li></ul></div></div></div>`,
    checks: [['#title', 'Repository custom properties'], ['#about', 'Add metadata to your repositories, such as compliance frameworks, data sensitivity, or project details.']],
    keeps: [['#property', 'Star'], ['#description', 'Star'], ['#option', 'Star'], ['#option2', 'Allowed'], ['#added', 'Allowed']],
    // 選択肢は、ボタンを押したあとに描画される
    prepare: (document) => document.querySelector('[role="listbox"]').insertAdjacentHTML('beforeend', '<li role="option" id="added">Allowed</li>')
  },
  {
    name: 'OrganizationのリポジトリのActionsの設定', url: `${REPO}/settings/actions`,
    body: `<p class="note error"><span id="max">The organization has set a maximum duration of 90 days</span></p><p class="color-fg-subtle mt-n2 f6"><span id="limit"> Your organization has set a maximum limit of <strong>90</strong> days. </span></p>
      <div class="FormControl-checkbox-wrap"><input type="checkbox"><span class="FormControl-checkbox-labelWrap"><label class="FormControl-label">x</label><span class="FormControl-caption" id="approve"> Your organization does not allow GitHub Actions to create or approve pull requests. </span></span></div>
      <form><div class="form-checkbox"><label id="access"><input type="radio"> Accessible from repositories in the 'Star' organization <p class="note" id="note"> Workflows in other repositories that are part of the 'Star' organization can access the actions and reusable workflows in this repository. Access is allowed only from private repositories. </p></label></div></form>`,
    checks: [['#max', 'The organization has set a maximum duration of {count} days', { count: 90 }], ['#limit', 'Your organization has set a maximum limit of <strong>{count}</strong> days.', { count: 90 }],
      ['#approve', 'Your organization does not allow GitHub Actions to create or approve pull requests.'],
      ['#note', "Workflows in other repositories that are part of the '{owner}' organization can access the actions and reusable workflows in this repository. Access is allowed only from private repositories.", { owner: 'Star' }]],
    extra: (dict) => assert.ok(flat(page.text('#access')).startsWith(flat(fill(dict["Accessible from repositories in the '{owner}' organization"], { owner: 'Star' }))), page.text('#access'))
  },
  {
    name: 'OrganizationのリポジトリのCopilotコードレビューの設定', url: `${REPO}/settings/copilot/code_review`,
    body: `<div class="prc-Banner-BannerContainer-T-Siu"><div class="prc-Banner-BannerContent-LraS2" data-component="Banner.Content"><h3 class="sr-only" id="none">No Copilot code review access</h3><span></span>Copilot isn't enabled for this repository's organization, but these settings still apply to people who have access to Copilot code review.</div></div>
      <div class="description__-nN65w descriptionBox"><div class="Box__brJthC"><span class="d-block tmp-mt-1"><span class="d-flex flex-items-start gap-1"><svg></svg><span id="disabled">Disabled by your organization.<!-- --> Manage this in<!-- --> <a class="prc-Link-Link-9ZwDx" href="/organizations/octo-org/settings/copilot/code_review">organization Copilot settings</a>.</span></span></span></div></div>`,
    checks: [['#none', 'No Copilot code review access'], ['#disabled', 'Disabled by your organization. Manage this in <a>organization Copilot settings</a>.']],
    extra: (dict) => assert.ok(flat(page.text('[data-component="Banner.Content"]')).endsWith(flat(dict["Copilot isn't enabled for this repository's organization, but these settings still apply to people who have access to Copilot code review."])))
  },
  ...['Enabled', 'Disabled'].map((state) => ({
    name: `OrganizationのリポジトリのCopilot Cloudの設定（${state}）`, url: `${REPO}/settings/copilot/coding_agent`,
    body: `<p class="mb-0" id="about">With <!-- -->Copilot in the cloud<!-- -->, developers can delegate tasks to Copilot, freeing them to focus on the creative, complex, and high-impact work that matters most. Assign a task to Copilot, wait for the agent to request review, then leave feedback on the pull request to iterate.<!-- --> <a class="prc-Link-Link-9ZwDx" id="learn" href="https://docs.github.com/x">Learn more about <!-- -->Copilot in the cloud</a></p>
      <div class="blockControl__42J8dJ blockControl"><span class="d-flex flex-items-center gap-1 color-fg-muted"><svg></svg><span id="state"><span>${state}</span> <span>by your organization</span></span></span></div>`,
    checks: [['#about', 'With Copilot in the cloud, developers can delegate tasks to Copilot, freeing them to focus on the creative, complex, and high-impact work that matters most. Assign a task to Copilot, wait for the agent to request review, then leave feedback on the pull request to iterate. <a>Learn more about Copilot in the cloud</a>'],
      ['#state', `<span>${state}</span> <span>by your organization</span>`]]
  })),
  {
    name: 'Organizationのリポジトリで無効になっているPages', url: `${REPO}/settings/pages`,
    body: '<div class="Banner"><div class="Banner-message"><p class="Banner-title" id="disabled">Pages on this repository are disabled. Please contact your organization administrators</p></div></div>',
    checks: [['#disabled', 'Pages on this repository are disabled. Please contact your organization administrators']]
  },
  {
    name: 'Organizationのリポジトリのコード品質の設定', url: `${REPO}/settings/code-quality`,
    body: `<p class="description__lBMNXq"><span hidden></span>Ensure your codebases are reliable, maintainable, and efficient by proactively scanning for best practices, reducing bugs, improving readability, and enabling easier testing, collaboration, and scalability. Enabling this feature will incur charges in<!-- --> <a class="prc-Link-Link-9ZwDx" id="minutes" href="https://docs.github.com/x">action minutes.</a><br><br><span class="d-block mt-1 text-small" id="cannot">Code Quality cannot currently be enabled for this repository.<!-- --> <a class="prc-Link-Link-9ZwDx" href="https://docs.github.com/y">Learn more</a></span></p>
      <div class="color-fg-muted FAQContent__pfa5Bu" id="scan">GitHub will perform a point-in-time scan of the default branch of the repository, reporting back code quality findings and suggestions to developers. It will also proactively start scanning pull requests for code quality issues.<!-- --> <span id="opened">A pull request will also be opened to merge an AI-generated workflow YAML file that is needed to enable code coverage analysis.</span></div>
      <div class="color-fg-muted FAQContent__pfa5Bu" id="ai">Along with standard findings that are detected using the default CodeQL query suite, Code Quality also uses AI to detect additional findings, labeled as AI findings.<span id="coverage"> <!-- -->Additionally, to enable code coverage analysis, a workflow YAML file is generated using AI that will need to be reviewed and merged manually from the pull request that is opened.</span></div>
      <div class="color-fg-muted FAQContent__pfa5Bu" id="rules">We will support quality rules and languages found in this<!-- --> <a class="prc-Link-Link-9ZwDx" href="https://github.com/github/codeql">open source repository</a>. The languages supported with CodeQL for standard findings are: C#, Java, JavaScript/TypeScript, Python, Ruby, and Go. Other languages may be scanned with AI, but will not generate standard findings with CodeQL.</div>`,
    checks: [['#minutes', 'action minutes.'], ['#cannot', 'Code Quality cannot currently be enabled for this repository. <a>Learn more</a>'],
      ['#opened', 'A pull request will also be opened to merge an AI-generated workflow YAML file that is needed to enable code coverage analysis.'],
      ['#coverage', 'Additionally, to enable code coverage analysis, a workflow YAML file is generated using AI that will need to be reviewed and merged manually from the pull request that is opened.'],
      ['#rules', 'We will support quality rules and languages found in this <a>open source repository</a>. The languages supported with CodeQL for standard findings are: C#, Java, JavaScript/TypeScript, Python, Ruby, and Go. Other languages may be scanned with AI, but will not generate standard findings with CodeQL.']],
    extra: (dict) => {
      for (const [selector, key] of [
        ['p', 'Ensure your codebases are reliable, maintainable, and efficient by proactively scanning for best practices, reducing bugs, improving readability, and enabling easier testing, collaboration, and scalability. Enabling this feature will incur charges in'],
        ['#scan', 'GitHub will perform a point-in-time scan of the default branch of the repository, reporting back code quality findings and suggestions to developers. It will also proactively start scanning pull requests for code quality issues.'],
        ['#ai', 'Along with standard findings that are detected using the default CodeQL query suite, Code Quality also uses AI to detect additional findings, labeled as AI findings.']
      ]) assert.ok(flat(page.text(selector)).startsWith(flat(dict[key])), page.text(selector));
    }
  },
  ...['Star', 'default'].map((owner) => ({
    name: `Organizationが無効にしているデプロイキー（${owner}）`, url: `${REPO}/settings/keys`,
    body: `<div class="Banner"><p class="Banner-title" id="policy"> Some settings on this page can't be changed because of a <b>${owner}</b> policy. We recommend using <a class="Link--inTextBlock" href="https://docs.github.com/x">GitHub Apps</a> instead for fine grained control over repositories and <a class="Link--inTextBlock" href="https://docs.github.com/y">enhanced security</a>. </p></div>
      <div class="Subhead"><h2 class="Subhead-heading">Deploy keys</h2><div class="Subhead-actions"><div class="d-flex flex-items-center color-fg-muted" id="disabled"><svg></svg> Disabled by ${owner} </div></div></div>`,
    checks: [['#policy', "Some settings on this page can't be changed because of a <b>{owner}</b> policy. We recommend using <a>GitHub Apps</a> instead for fine grained control over repositories and <a>enhanced security</a>.", { owner }], ['#disabled', 'Disabled by {owner}', { owner }]]
  })),
  {
    name: 'OrganizationのWebhookにも送信されるリポジトリ', url: `${REPO}/settings/hooks`,
    body: '<p id="also"> We will also send events from this repository to your <a class="Link--inTextBlock" href="/organizations/octo-org/settings/hooks">organization webhooks</a>. </p>',
    checks: [['#also', 'We will also send events from this repository to your <a>organization webhooks</a>.']]
  },
  ...['secrets', 'variables'].flatMap((kind) => [
    `Organization ${kind} can only be used by public repositories on your plan. If you would like to use organization ${kind} in a private repository, you will need to upgrade your plan.`,
    `There are no organization ${kind} available to this repository.`
  ].map((message) => {
    const texts = [`Environment ${kind}`, `Repository ${kind}`, `Organization ${kind}`];
    const buttons = [`Manage environment ${kind}`, `New repository ${kind.slice(0, -1)}`, `Manage organization ${kind}`];
    return {
      name: `Organizationのリポジトリの${kind}（${message.slice(0, 20)}）`, url: `${REPO}/settings/${kind}/actions`,
      body: `<react-app class="loaded">${texts.map((text, i) => `<div><h2 class="tableHeading__b3e2hW" id="heading${i}">${text}</h2><a class="prc-Button-ButtonBase-9n-Xk" href="/x/y/settings"><span class="prc-Button-ButtonContent-Iohp5"><span class="prc-Button-Label-FWkx3" id="button${i}">${buttons[i]}</span></span></a></div>`).join('')}
        <span class="emptyMessage__1F6cno" id="message">${message}</span><table><tbody><tr><td><code id="name">STAR</code></td></tr></tbody></table></react-app>`,
      checks: [...texts.map((text, i) => [`#heading${i}`, text]), ...buttons.map((text, i) => [`#button${i}`, text]), ['#message', message]], keeps: [['#name', 'STAR']]
    };
  })),
  // 開発者名は、リンク先のユーザー名と表記が違っても訳さない
  ...['/Star', '/star', '/octo-org', 'https://example.com/'].map((href) => ({
    name: `リポジトリのGitHub App（${href}）`, url: `${REPO}/settings/installations`,
    body: `<ul><li class="Box-row d-flex"><div class="flex-auto"><strong id="app">Projects</strong><div class="text-small color-fg-subtle" id="developed"> Developed by <a class="Link--inTextBlock" id="developer" href="${href}">Star</a> </div></div></li></ul>`,
    keeps: [['#app', 'Projects'], ['#developer', 'Star']],
    extra: (dict) => assert.equal(flat(page.text('#developed')), flat(`${dict['Developed by']}Star`))
  })),
  {
    name: '設定のサイドバーの「Dashboard」', url: `${REPO}/settings`,
    body: `<ul>${['/octo-org/demo/settings/rules/dashboard', '/octo-org/demo/settings/rules/dashboard/', '/octo-org/demo/settings/rules/dashboard?q=1', `${REPO}/settings/rules/dashboard#x`,
        '/rules/dashboard', 'https://example.org/rules/dashboard', 'https://example.org/octo-org/demo/settings/rules/dashboard', '/octo-org/demo/tree/main/settings/rules/dashboard', 'https://['
      ].map((href, i) => `<li><a class="ActionListContent" href="${href}"><span class="ActionListItem-label" id="link${i}">Dashboard</span></a></li>`).join('')}</ul>`,
    checks: [0, 1, 2, 3].map((i) => [`#link${i}`, 'Dashboard']), keeps: [4, 5, 6, 7, 8].map((i) => [`#link${i}`, 'Dashboard'])
  },
  {
    name: '無料プランのプライベートリポジトリの設定（一般）', url: `${REPO}/settings`,
    body: `<div id="options_bucket"><article class="d-flex"><div><h1 class="h4" id="wiki">Upgrade or make this repository public to enable Wikis</h1><p class="color-fg-muted" id="about">GitHub Wikis is a simple way to let others contribute content. Any GitHub user can create and edit pages to use for documentation, examples, support, or anything you wish.</p>
        <div class="d-flex"><a class="f6" id="learn" href="https://docs.github.com/x">Learn more about wikis</a></div></div></article>
      <div class="flash"><div><h3 class="h5" id="show">Display a "Sponsor" button</h3><p class="mb-0" id="links">Add links to GitHub Sponsors or third-party methods your repository accepts for financial contributions to your project.</p></div><a class="btn btn-primary" id="set" href="${REPO}/new/main">Set up sponsor button</a></div>
      <p class="note" id="auto">Waits for merge requirements to be met and then merges automatically. <a class="small" href="https://docs.github.com/y">Why is this option disabled?</a></p></div>`,
    checks: [['#wiki', 'Upgrade or make this repository public to enable Wikis'], ['#learn', 'Learn more about wikis'], ['#show', 'Display a "Sponsor" button'], ['#set', 'Set up sponsor button'],
      ['#about', 'GitHub Wikis is a simple way to let others contribute content. Any GitHub user can create and edit pages to use for documentation, examples, support, or anything you wish.'],
      ['#links', 'Add links to GitHub Sponsors or third-party methods your repository accepts for financial contributions to your project.'],
      ['#auto', 'Waits for merge requirements to be met and then merges automatically. <a>Why is this option disabled?</a>']]
  },
  ...[false, true].map((selected) => ({
    name: `リポジトリの移譲（移譲先を${selected ? '選んだ後' : '選ぶ前'}）`, url: `${REPO}/transfer`,
    body: `<react-app><div><form class="container-md"><div><div class="prc-Stack-Stack-UQ9k6"><div><h1 class="f2 prc-Heading-Heading-MtWFE" id="title">Transfer repository: octocat/Releases</h1></div></div>
        <span class="fgColor-muted" id="about">Transfer this repository to another user or to an organization where you have the ability to create repositories.</span></div><div class="text-italic" id="required">Required fields are marked with an asterisk (*).</div>
      <div><div class="sectionWithBorder__MDYgwl"><section id="more" aria-label="Further information on repository transfers"><div class="prc-Flash-Flash-q6HW0" id="see"><svg></svg>To understand admin access, teams, issue assignments, and redirects after a repository is transferred, see<!-- --> <a class="prc-Link-Link-9ZwDx" href="https://docs.github.com/x">Transferring a repository</a> <!-- -->in GitHub Help.</div></section>
        <span class="inlineBlockText__IG2LHC" id="delay">Transferring may be delayed until the new owner approves the transfer.</span></div>
      <fieldset class="prc-CheckboxOrRadioGroup-GroupFieldset-wQbrJ"><legend class="prc-CheckboxOrRadioGroup-GroupLegend-qbh-X"><span class="prc-CheckboxOrRadioGroup-RadioGroupLabel-C-0pm"><div><div class="prc-CheckboxOrRadioGroup-GroupLabelChildren-ObjCg" id="new">New owner</div><span>*</span></div></span><span class="prc-src-InternalVisuallyHidden-2YaI6" id="must">, required</span></legend>
        <label class="prc-components-Label-2mrqP"><p id="select">Select one of my organizations</p><button type="button" id="owner-dropdown-header-button" aria-label="${selected ? 'Releases, Owner (Required)' : 'Choose an owner'}"><span data-component="buttonContent">${selected ? '<span data-component="leadingVisual"><img></span>' : ''}<span data-component="text" id="owner">${selected ? 'Releases' : 'Choose an owner'}</span></span></button></label>
        <label class="prc-components-Label-2mrqP"><p id="specify">Specify an organization or username</p></label></fieldset>
        ${selected ? '<div><label class="prc-components-Label-2mrqP"><span class="prc-components-RequiredText-7UsHS"><span id="name">Repository name</span><span>*</span></span></label><span class="prc-components-InputValidation-kbli-"><span class="prc-components-ValidationText-JEfut" id="free">Settings<!-- --> is available.</span></span></div>' : ''}
        <label class="prc-components-Label-2mrqP"><span class="prc-components-RequiredText-7UsHS"><span id="type">Type <b>octocat/Releases</b> to confirm.</span><span>*</span></span></label><input type="text" id="field" aria-label="Type octocat/Releases to confirm"></div>
      <button type="submit"><span><span id="submit">I understand, transfer this repository.</span></span></button></form></div></react-app>
      <div class="ownerDropdownFilter__JvTDUW"><input type="text" id="search" aria-label="Search owner"></div><div id="group" role="group" aria-label="Owners"><ul role="menu" aria-labelledby="owner-dropdown-header-button"><li role="menuitemradio"><span id="option">Releases</span></li></ul></div>`,
    checks: [['#title', 'Transfer repository: {owner}/{repo}', { owner: 'octocat', repo: 'Releases' }], ['#about', 'Transfer this repository to another user or to an organization where you have the ability to create repositories.'],
      ['#required', 'Required fields are marked with an asterisk (*).'], ['#see', 'To understand admin access, teams, issue assignments, and redirects after a repository is transferred, see <a>Transferring a repository</a> in GitHub Help.'],
      ['#delay', 'Transferring may be delayed until the new owner approves the transfer.'], ['#new', 'New owner'], ['#must', ', required'], ['#select', 'Select one of my organizations'], ['#specify', 'Specify an organization or username'],
      ['#type', 'Type <b>{owner}/{repo}</b> to confirm.', { owner: 'octocat', repo: 'Releases' }], ['#submit', 'I understand, transfer this repository.'],
      ...(selected ? [['#name', 'Repository name'], ['#free', '{repo} is available.', { repo: 'Settings' }]] : [['#owner', 'Choose an owner']])],
    aria: [['#more', 'Further information on repository transfers'], ['#field', 'Type {owner}/{repo} to confirm', { owner: 'octocat', repo: 'Releases' }], ['#search', 'Search owner'], ['#group', 'Owners'],
      ['#owner-dropdown-header-button', ...(selected ? ['{owner}, Owner (Required)', { owner: 'Releases' }] : ['Choose an owner'])]],
    keeps: [['#option', 'Releases'], ...(selected ? [['#owner', 'Releases']] : [])]
  })),
  {
    name: 'プルリクエストのポリシーが1つもないとき', url: `${REPO}/settings/pull-requests`,
    body: `<h1 class="Subhead-heading" id="title">Pull request policies</h1><div class="d-flex"><div><h2 id="none">No pull request policies yet</h2>
      <p class="color-fg-muted" id="about">Create a policy to automatically enroll matching pull requests in Agent merge.</p><a class="prc-Button-ButtonBase-9n-Xk" href="${REPO}/settings/pull-requests/new"><span><span id="new">New pull request policy</span></span></a></div></div>`,
    checks: [['#title', 'Pull request policies'], ['#none', 'No pull request policies yet'], ['#new', 'New pull request policy'],
      ['#about', 'Create a policy to automatically enroll matching pull requests in Agent merge.']]
  },
  {
    name: 'ブランチ保護ルールが1つもないとき', url: `${REPO}/settings/branches`,
    body: `<div class="prc-Banner-BannerContent-LraS2"><h2 id="title">Protect your branches with repository rulesets</h2><div class="BannerDescription" id="about"><a href="https://docs.github.com/a">Rulesets</a> <!-- -->are the recommended way to protect branches, with required deployments, bypass lists, org-level enforcement, and more.<!-- --> <a href="https://docs.github.com/b">Classic branch protections</a> <!-- -->are also available but offer fewer capabilities.</div></div>
      <a class="prc-Button-ButtonBase-9n-Xk BannerPrimaryAction" href="${REPO}/settings/rules/new"><span><span id="ruleset">Add branch ruleset</span></span></a><a class="prc-Button-ButtonBase-9n-Xk BannerPrimaryAction" href="${REPO}/settings/branch_protection_rules/new"><span><span id="classic">Add classic branch protection rule</span></span></a>`,
    checks: [['#title', 'Protect your branches with repository rulesets'], ['#ruleset', 'Add branch ruleset'], ['#classic', 'Add classic branch protection rule'],
      ['#about', '<a>Rulesets</a> are the recommended way to protect branches, with required deployments, bypass lists, org-level enforcement, and more. <a>Classic branch protections</a> are also available but offer fewer capabilities.']]
  },
  {
    name: '保護されたタグの設定', url: `${REPO}/settings/tag_protection`,
    body: `<div class="innerRow__xKs-31"><div class="textWrapper__GcZpdB"><p class="titleText__OCDb-1" id="level">Level up your tag protections with Repository Rules</p></div></div><h1 class="Subhead-heading" id="title">Protected tags</h1>
      <div class="blankslate"><h3 class="blankslate-heading" id="old">Protected tags have been deprecated</h3><div class="blankslate-action"><a class="Link" id="go" href="${REPO}/settings/rules">Go to rulesets to create new tag rules</a></div></div>`,
    checks: [['#level', 'Level up your tag protections with Repository Rules'], ['#title', 'Protected tags'], ['#old', 'Protected tags have been deprecated'], ['#go', 'Go to rulesets to create new tag rules']]
  },
  {
    name: 'Actionsの全般設定', url: `${REPO}/settings/actions`,
    body: `<div class="FormControl"><span class="FormControl-caption"><span class="text-small color-fg-muted" id="patterns">Wildcards, tags, and SHAs are allowed. Use <code>!</code> prefix to block.<br> Action examples: <code id="code">octo-org/octo-repo@*</code>, <code>!octo-org/octo-repo@v2</code><br> Reusable workflow examples: <code>octo-org/octo-repo/.github/workflows/build.yml@main</code><br> Entire organization or repository examples: <code>octo-org/*</code>, <code>octo-org/octo-repo/*</code></span></span></div>
      <form><div class="form-checkbox"><label id="access"><input type="radio"> Accessible from repositories owned by the user 'Releases' <p class="note" id="note">Workflows in other repositories that are owned by the user 'Releases' can access the actions and reusable workflows in this repository. Access is allowed only from private repositories.</p></label></div></form>`,
    checks: [['#note', "Workflows in other repositories that are owned by the user '{user}' can access the actions and reusable workflows in this repository. Access is allowed only from private repositories.", { user: 'Releases' }]],
    keeps: [['#code', 'octo-org/octo-repo@*']],
    extra: (dict) => {
      assert.ok(flat(page.text('#access')).startsWith(flat(fill(dict["Accessible from repositories owned by the user '{user}'"], { user: 'Releases' }))));
      assert.equal(flat(page.text('#patterns')), flat(`${dict['Wildcards, tags, and SHAs are allowed. Use']}!${dict['prefix to block.']}${dict['Action examples:']}octo-org/octo-repo@*,!octo-org/octo-repo@v2
        ${dict['Reusable workflow examples:']}octo-org/octo-repo/.github/workflows/build.yml@main${dict['Entire organization or repository examples:']}octo-org/*,octo-org/octo-repo/*`));
    }
  },
  {
    name: 'Actionsのポリシーが1つもないとき', url: `${REPO}/settings/actions/rules`,
    body: `<div class="d-flex"><div><p class="color-fg-muted" id="about">Define whether actions can run in specific contexts. <a id="learn" href="https://docs.github.com/x">Learn more about <!-- -->policies<!-- -->.</a></p></div></div>`,
    checks: [['#learn', 'Learn more about policies.']],
    extra: (dict) => assert.ok(flat(page.text('#about')).startsWith(flat(dict['Define whether actions can run in specific contexts.'])))
  },
  {
    name: 'Actionsポリシーのインサイト', url: `${REPO}/settings/actions/rules/insights`,
    body: `<h1 class="Subhead-heading" id="title">Actions policy insights</h1><div><h1 class="Heading__wT3EQl" id="see">See how rulesets are affecting this <!-- -->repository</h1>
      <span class="color-fg-muted Text__WZj9jl" id="about">Enterprise accounts enable you to review commits against rulesets to track pass, fail, or bypass status for greater oversight and understanding.</span><a class="btn-premium prc-Button-ButtonBase-9n-Xk" href="/account/enterprises/new"><span><span id="try">Try GitHub Enterprise</span></span></a></div>`,
    checks: [['#title', 'Actions policy insights'], ['#see', 'See how rulesets are affecting this repository'], ['#try', 'Try GitHub Enterprise'],
      ['#about', 'Enterprise accounts enable you to review commits against rulesets to track pass, fail, or bypass status for greater oversight and understanding.']]
  },
  {
    name: 'OIDCの設定', url: `${REPO}/settings/actions/oidc-configuration`,
    body: `<div class="sectionContainer__pNZVij"><p class="subtitleText__mvylBC" id="about">Customize the subject (sub) claim in the OIDC token, used to identify the workflow run context.</p></div>
      <span class="prc-FormControl-Caption-GNJPU" data-component="FormControl.Caption" id="template">When selected, use upstream template for the subject claim. Unselect to set a custom template.</span>
      <div class="subClaimPrefixControl__v3adhG"><span class="snippetLabel__I0ZZkL" id="label">Default subject claim prefix</span><div class="snippetRow__Mc8TSc"><code class="snippet__3_zHjl" id="value">Releases</code><button aria-labelledby="copy"></button>
      <span class="prc-TooltipV2-Tooltip-tLeuB tooltip__XwO6MO" id="copy" aria-label="Copy subject claim prefix">Copy subject claim prefix</span></div><span class="snippetCaption__CtEWpO" id="use">Use this prefix when configuring trust policies in your cloud provider.</span></div>`,
    checks: [['#about', 'Customize the subject (sub) claim in the OIDC token, used to identify the workflow run context.'], ['#label', 'Default subject claim prefix'], ['#copy', 'Copy subject claim prefix'],
      ['#template', 'When selected, use upstream template for the subject claim. Unselect to set a custom template.'], ['#use', 'Use this prefix when configuring trust policies in your cloud provider.']],
    aria: [['#copy', 'Copy subject claim prefix']], keeps: [['#value', 'Releases']]
  },
  {
    name: 'Webhookの一覧', url: `${REPO}/settings/hooks`,
    body: `<ul><li class="listgroup-item hook-item"><div class="mb-2 flex-auto"><span class="item-status"><a id="status" href="${REPO}/settings/hooks/1?tab=deliveries" aria-label="Deliveries"></a></span>
      <a class="css-truncate" href="${REPO}/settings/hooks/1"><span class="hook-url css-truncate-target" id="hook">https://example.com/Releases</span></a> <em class="description css-truncate" id="events">(<span class="css-truncate-target" id="all">all events</span>)</em><p class="mb-n1" id="never">This hook has never been triggered.</p></div></li></ul>`,
    checks: [['#all', 'all events'], ['#never', 'This hook has never been triggered.']], aria: [['#status', 'Deliveries']], keeps: [['#hook', 'https://example.com/Releases']]
  },
  {
    name: 'Codespacesのプリビルドが1つもないとき', url: `${REPO}/settings/codespaces`,
    body: `<div class="Subhead"><h3 class="Subhead-heading" id="title">Prebuild configuration</h3><div class="Subhead-actions"><a class="btn-primary btn" id="set" href="${REPO}/settings/codespaces/prebuild_configurations/new">Set up prebuild</a></div></div>
      <div class="Box-body text-center"><div class="container-sm"><div><h4 id="none">There are no prebuilds configured for this repository</h4></div><p class="color-fg-subtle" id="about">Prebuild configurations speed up Codespace creations significantly by pre-executing all the tasks required to build your development environment.</p><div><a class="Link--inTextBlock Link" id="learn" href="https://docs.github.com/x">Learn more about setting up prebuilds</a></div></div></div>`,
    checks: [['#title', 'Prebuild configuration'], ['#set', 'Set up prebuild'], ['#none', 'There are no prebuilds configured for this repository'], ['#learn', 'Learn more about setting up prebuilds'],
      ['#about', 'Prebuild configurations speed up Codespace creations significantly by pre-executing all the tasks required to build your development environment.']]
  },
  {
    name: 'GitHub Pagesの設定', url: `${REPO}/settings/pages`,
    body: `<svg id="saved" class="octicon" aria-label="Page source has been saved"></svg><ul id="branches" class="ActionListWrap" aria-label="Select branch options"></ul><ul id="folders" class="ActionListWrap" aria-label="Select folder options"></ul>`,
    checks: [], aria: [['#saved', 'Page source has been saved'], ['#branches', 'Select branch options'], ['#folders', 'Select folder options']]
  },
  {
    name: '高度なセキュリティの設定', url: `${REPO}/settings/security_analysis`,
    body: `<a class="Button--secondary Button" href="${REPO}/new/main"><span class="Button-content"><span class="Button-label" id="create">Create dependabot.yml</span></span></a><dependabot-runner-settings><div><tool-tip class="sr-only" id="tip">Edit runner type</tool-tip></div></dependabot-runner-settings>
      ${['alerts', 'updates', 'grouping'].map((id, i) => `<dialog class="Overlay" id="vulnerability-${id}-dialog"><scrollable-region><div class="Overlay-body" id="${id}"> ${["Dependabot alerts needs the dependency graph to be enabled, so we'll turn that on too.", "Dependabot security updates needs the dependency graph and Dependabot alerts to be enabled, so we'll turn them on too.",
        "Grouped security updates needs the dependency graph, Dependabot alerts and Dependabot security updates to be enabled, so we'll turn them on too"][i]} </div></scrollable-region></dialog>`).join('')}`,
    checks: [['#create', 'Create dependabot.yml'], ['#tip', 'Edit runner type'], ['#alerts', "Dependabot alerts needs the dependency graph to be enabled, so we'll turn that on too."],
      ['#updates', "Dependabot security updates needs the dependency graph and Dependabot alerts to be enabled, so we'll turn them on too."],
      ['#grouping', "Grouped security updates needs the dependency graph, Dependabot alerts and Dependabot security updates to be enabled, so we'll turn them on too"]]
  },
  ...[['secrets/actions', 'secrets', 'Anyone with collaborator access to this repository can use these secrets and variables for actions. They are not passed to workflows that are triggered by a pull request from a fork.'],
    ['secrets/dependabot', 'secrets', 'Secrets are not passed to forks.'], ['variables/actions', 'variables', 'Anyone with collaborator access to this repository can use these secrets and variables for actions. They are not passed to workflows that are triggered by a pull request from a fork.'],
    ['variables/agents', 'variables', 'Anyone with collaborator access to this repository can use these secrets and variables for the Copilot cloud agent.']
  ].map(([path, kind, about]) => ({
    name: `シークレットと変数の設定（${path}）`, url: `${REPO}/settings/${path}`,
    body: `<h1 class="Subhead-heading" id="title">Agents secrets and variables</h1><p id="about">${about}</p>
      ${['environment', 'repository'].map((id) => `<div class="prc-Blankslate-Blankslate-Eihy3"><p class="Blankslate-Description"><span class="emptyMessage__1F6cno" id="${id}">This ${id} has no ${kind}.</span></p></div>`).join('')}<table><tbody><tr><td><code id="name">Releases</code></td></tr></tbody></table>`,
    checks: [['#title', 'Agents secrets and variables'], ['#about', about], ['#environment', `This environment has no ${kind}.`], ['#repository', `This repository has no ${kind}.`]], keeps: [['#name', 'Releases']]
  })),
  {
    name: 'GitHub Appが1つもないとき', url: `${REPO}/settings/installations`,
    body: `<div class="Subhead"><div class="Subhead-description" id="about"> GitHub Apps augment and extend your workflows on GitHub with commercial, open source, and homegrown tools. </div></div><div class="blankslate"><h2 class="blankslate-heading" id="none">There aren't any GitHub Apps installed on this repository.</h2></div>`,
    checks: [['#about', 'GitHub Apps augment and extend your workflows on GitHub with commercial, open source, and homegrown tools.'], ['#none', "There aren't any GitHub Apps installed on this repository."]]
  },
  {
    name: 'オートリンク参照が1つもないとき', url: `${REPO}/settings/key_links`,
    body: `<div class="Subhead"><div class="Subhead-actions"><a class="btn btn-sm" id="add" href="${REPO}/settings/key_links/new">Add autolink reference</a></div></div><div class="blankslate"><h2 class="blankslate-heading" id="none">No custom autolink references have been created yet.</h2></div>`,
    checks: [['#add', 'Add autolink reference'], ['#none', 'No custom autolink references have been created yet.']]
  },
  {
    name: 'Copilotのインターネットアクセスの設定', url: `${REPO}/settings/copilot/internet_access`,
    body: `<div class="descriptionBox"><a id="learn" href="https://docs.github.com/x" aria-label="Learn more about the recommended allowlist">Learn more</a></div>`,
    checks: [], aria: [['#learn', 'Learn more about the recommended allowlist']]
  },
  {
    name: 'ルールセットが1つもないとき', url: `${REPO}/settings/rules`,
    // リンクの文言は、Reactが「rulesets」を別のテキストノードに分ける
    body: `<div class="d-flex"><div><h2 id="none">You haven't created any rulesets</h2><p class="color-fg-muted" id="about">Define whether collaborators can delete or force push and set requirements for any pushes, such as passing status checks or a linear commit history. <a id="learn" href="https://docs.github.com/x">Learn more about <!-- -->rulesets<!-- -->.</a></p>
      <button><span id="new">New ruleset</span></button></div></div>`,
    checks: [['#none', "You haven't created any rulesets"], ['#learn', 'Learn more about rulesets.'], ['#new', 'New ruleset']],
    extra: (dict) => assert.ok(flat(page.text('#about')).startsWith(flat(dict['Define whether collaborators can delete or force push and set requirements for any pushes, such as passing status checks or a linear commit history.'])))
  },
  ...[[
    ['{count} branch rules • targeting {count2} branches', { count: '5', count2: '0' }], ['{count} branch rules • targeting 1 branch', { count: '5' }],
    ['1 branch rule • targeting {count} branches', { count: '3' }], ['1 branch rule • targeting 1 branch', {}],
    ['{count} tag rules • targeting {count2} tags', { count: '5', count2: '30' }], ['{count} tag rules • targeting 1 tag', { count: '5' }],
    ['1 tag rule • targeting {count} tags', { count: '3' }], ['1 tag rule • targeting 1 tag', {}]
  ]].map((rules) => ({
    name: 'ルールセットの一覧', url: `${REPO}/settings/rules`,
    body: `<ul>${rules.map(([text, values], i) => `<li class="Box-row d-flex"><div><div class="f5 text-bold"><a id="name${i}" class="color-fg-default" href="${REPO}/settings/rules/${i}">Releases</a></div>
        <div class="d-flex"><span class="text-small color-fg-muted mr-1"><span id="rules${i}">${fill(text, values)}</span></span></div></div><button aria-labelledby="menu${i}"></button><span id="menu${i}" class="prc-TooltipV2-Tooltip-tLeuB">Ruleset menu</span></li>`).join('')}</ul>`,
    checks: rules.flatMap(([text, values], i) => [[`#rules${i}`, text, values], [`#menu${i}`, 'Ruleset menu']]),
    keeps: rules.map((_, i) => [`#name${i}`, 'Releases'])
  })),
  {
    name: 'プライベートリポジトリの設定（一般）', url: `${REPO}/settings`,
    body: `<h1 class="sr-only" id="title">Settings: octocat/Releases</h1><div id="options_bucket">
      <form><tool-tip id="tip" role="tooltip">Rename branch</tool-tip></form><div class="flash"><h3 id="start">Get started with Discussions</h3></div>
      <div class="js-select-one-warning flash" id="one"> You must select at least one option </div>
      <div class="js-no-merge-commit-warning flash" id="linear"> You must select squashing or rebasing option. This is because linear history is required on at least one protected branch. </div>
      <label id="limit">Up to <input type="number" value="5"> branches and tags can be updated in a push</label>
      <ul><li class="Box-row"><div class="flex-auto"><strong>Change repository visibility</strong><div class="mb-0" id="private"> This repository is currently private. </div></div></li></ul></div>
      <dialog class="Overlay"><h1 class="Overlay-title" id="public">Make octocat/Releases public</h1><div class="Overlay-body" role="region" id="effects" aria-label="Effects of making this repository public"></div></dialog>
      <dialog class="Overlay"><div class="Overlay-body"><ul class="tmp-ml-4 mb-2"><li id="rule">Branch protection rule enforcement</li><li id="api">Branch protection rule APIs</li></ul></div></dialog>
      <dialog class="Overlay"><h1 class="Overlay-title" id="archive">Archive repository</h1><div class="Overlay-body"><ul class="tmp-ml-3"><li id="update">Updating any repository settings</li>
      <li id="close">Closing all open issues and pull requests</li><li id="note">Making a note in your README</li></ul><p id="type">Please type <strong>octocat/Releases</strong> to confirm.</p></div>
      <button><span class="Button-label"><span class="d-md-inline-block d-none" id="confirm">I understand the consequences, archive this repository</span></span></button></dialog>
      <dialog class="Overlay"><div class="Overlay-body"><ul class="ActionListWrap"><li><span id="branch">Releases</span></li></ul></div></dialog>`,
    checks: [['#title', 'Settings: {owner}/{repo}', { owner: 'octocat', repo: 'Releases' }], ['#tip', 'Rename branch'], ['#start', 'Get started with Discussions'],
      ['#one', 'You must select at least one option'], ['#private', 'This repository is currently private.'],
      ['#linear', 'You must select squashing or rebasing option. This is because linear history is required on at least one protected branch.'],
      ['#public', 'Make {owner}/{repo} public', { owner: 'octocat', repo: 'Releases' }], ['#rule', 'Branch protection rule enforcement'], ['#api', 'Branch protection rule APIs'],
      ['#archive', 'Archive repository'], ['#update', 'Updating any repository settings'], ['#close', 'Closing all open issues and pull requests'],
      ['#note', 'Making a note in your README'], ['#type', 'Please type <strong>{owner}/{repo}</strong> to confirm.', { owner: 'octocat', repo: 'Releases' }],
      ['#confirm', 'I understand the consequences, archive this repository']],
    aria: [['#effects', 'Effects of making this repository public']], keeps: [['#branch', 'Releases']],
    extra: (dict) => assert.equal(flat(page.text('#limit')), flat(`${dict['Up to']} ${dict['branches and tags can be updated in a push']}`))
  },
  {
    name: 'プライベートリポジトリの設定（コラボレーター）', url: `${REPO}/settings/access`,
    body: `<div class="gap-3 d-flex"><div><strong id="kind">Private repository</strong><span class="flex-1 color-fg-muted" id="only">Only those with access to this repository can view it</span></div></div><span id="name">Releases</span>
      <dialog open role="dialog" id="add-access-dialog-team-dialog"><ul role="listbox"><li role="none"><button role="option"><span><img class="avatar avatar-small circle" src="data:,"></span>
        <span class="ActionListItem-descriptionWrap"><span class="ActionListItem-label" id="team">Star</span><span class="ActionListItem-description">octo-org/star</span></span></button></li>
        <li role="none"><button role="option"><span class="ActionListItem-label" id="fixed">Teams</span></button></li></ul></dialog>`,
    checks: [['#kind', 'Private repository'], ['#only', 'Only those with access to this repository can view it'], ['#fixed', 'Teams']], keeps: [['#name', 'Releases'], ['#team', 'Star']]
  },
  {
    name: 'Organizationのリポジトリのアクセス権', url: `${REPO}/settings/access`,
    body: `<div class="border color-border-muted"><div class="d-flex"><span class="flex-auto f5" id="base">Base role</span><span class="Label" id="value">Write</span></div>
        <p class="f6 color-fg-muted" id="unset"> <strong>No base role set.</strong> Only <a href="/orgs/o/people">Owners</a> and those with direct access can access this repository. <a href="/x">Set base role</a>. </p></div>
      <div class="border color-border-muted"><p class="f6 color-fg-muted" id="direct"> <strong>2 entities</strong> have access to this repository. <a href="/x">2 members</a>. </p></div>
      <div class="border color-border-muted"><p class="f6 color-fg-muted" id="through"> <strong> 0 users and </strong> <strong> <a href="/x">0 teams</a> </strong> can access this repository through the organization. <a href="/x">Manage</a>. </p></div>
      <button id="role-filter-menu-button"><span id="filter">Role</span></button><ul role="menu" id="role-filter-menu-list"><li><a role="menuitemradio" id="write">Write</a></li></ul>
      <button id="current">Role: write</button><button id="tab">Write</button><button id="role">Role</button>
      <div id="repository-access-table"><div class="Box"><div class="sr-only" id="loaded"> 2 results loaded </div>
        <div class="col-6"><a href="/octocat"><strong id="display">Releases</strong></a><span class="f6 color-fg-muted" id="login"> star </span></div>
        <div class="col-6"><span class="f6 color-fg-muted" id="collaborator"> octocat • Collaborator </span></div><a id="mixed-role-1"><span class="f6" id="mixed">Mixed roles</span></a></div></div>
      <dialog open role="dialog" id="permission-select-user-1-dialog"><h1 class="h5" id="option">Write</h1><span class="f6 text-normal" id="can">Can read, clone, and push to this repository. Can also manage issues, pull requests, and repository settings, including adding collaborators.</span>
        <p id="granular">Enterprise accounts offer organizations granular control over permissions, and up to three custom repository roles.</p><div class="h5" id="custom">Add custom roles with <span class="color-text-premium">GitHub Enterprise</span></div></dialog>
      <dialog open role="dialog" id="add-access-dialog-user-dialog"><h1 id="add">Add teams to Star</h1><ul role="listbox"><li role="none"><button role="option"><img class="avatar" src="data:,"><span class="ActionListItem-label" id="person">Star</span>
        <span class="ActionListItem-description" id="already">•Already has access to this repository</span></button></li></ul><div class="SelectPanel-emptyPanel"><h2 id="empty">No matching team found</h2></div></dialog>
      <div class="SelectMenu-title" id="menu">Filter by member type</div><a class="SelectMenu-item" id="outside"> Outside Collaborators </a><input placeholder="Search by name" id="search">
      <div class="col-lg-8"><p class="color-fg-muted" id="enterprise">Enterprise accounts offer organizations more granular control over permissions by allowing you to configure up to 20 custom repository roles. This enables greater control over who and how your users access code and data in your organization.</p></div>
      <div class="remove-button-container"><details-dialog role="dialog"><p>Another sentence about <span class="text-bold" id="team">Star</span> here.</p><p id="removed"> Once removed, <span class="text-bold">octocat</span> will no longer have direct access to this repository. However, they may still have access to this repository if they are a member of a team that is granted access. </p>
        <button id="remove">Remove octocat from this repository</button></details-dialog></div>
      <div id="panel-organization-access-tab"><div class="d-flex"><span id="actors">0 actors</span></div><div class="d-flex flex-column"><span id="nobody">No people or teams have organization-based access to this repository</span></div>
        <div><span id="inner">Releases</span></div></div>`,
    checks: [['#base', 'Base role'], ['#value', 'Write role'], ['#write', 'Write role'], ['#option', 'Write role'], ['#custom', 'Add custom roles with <span>GitHub Enterprise</span>'],
      ['#can', 'Can read, clone, and push to this repository. Can also manage issues, pull requests, and repository settings, including adding collaborators.'],
      ['#granular', 'Enterprise accounts offer organizations granular control over permissions, and up to three custom repository roles.'],
      ['#add', 'Add teams to {repo}', { repo: 'Star' }], ['#already', '•Already has access to this repository'], ['#empty', 'No matching team found'],
      ['#menu', 'Filter by member type'], ['#outside', 'Outside Collaborators'],
      ['#enterprise', 'Enterprise accounts offer organizations more granular control over permissions by allowing you to configure up to 20 custom repository roles. This enables greater control over who and how your users access code and data in your organization.'], ['#tab', 'Write'], ['#filter', 'Role'], ['#current', 'Role: write'],
      ['#unset', '<strong>No base role set.</strong> Only <a>Owners</a> and those with direct access can access this repository. <a>Set base role</a>.'],
      ['#direct', '<strong>{count} entities</strong> have access to this repository. <a>{count2} members</a>.', { count: 2, count2: 2 }],
      ['#through', '<strong>{count} users and</strong> <strong>{count2} teams</strong> can access this repository through the organization. <a>Manage</a>.', { count: 0, count2: 0 }],
      ['#loaded', '{count} results loaded', { count: 2 }], ['#collaborator', '{user} • Collaborator', { user: 'octocat' }], ['#mixed', 'Mixed roles'],
      ['#removed', 'Once removed, <span>{user}</span> will no longer have direct access to this repository. However, they may still have access to this repository if they are a member of a team that is granted access.', { user: 'octocat' }],
      ['#remove', 'Remove {user} from this repository', { user: 'octocat' }], ['#actors', '{count} actors', { count: 0 }],
      ['#nobody', 'No people or teams have organization-based access to this repository']],
    keeps: [['#role', 'Role'], ['#display', 'Releases'], ['#login', 'star'], ['#inner', 'Releases'], ['#team', 'Star'], ['#person', 'Star']]
  },
  ...['IssuesIndexSearch-module_32Hskq_FilterRow', 'FilterRow__32Hskq'].map((className) => ({
    name: `イシュー一覧の操作（${className}）`, url: `${REPO}/issues`,
    body: `<div class="${className}"><button aria-labelledby="view"></button><span id="view" class="prc-TooltipV2-Tooltip-tLeuB">View options</span></div>
      <div id="state" aria-label="Filter issues by state"></div><div id="controls" aria-label="Issue list controls"></div><ul id="density" aria-label="Issues display density"></ul>
      <span id="other" class="prc-TooltipV2-Tooltip-tLeuB">Releases</span>`,
    checks: [['#view', 'View options']], keeps: [['#other', 'Releases']],
    aria: [['#state', 'Filter issues by state'], ['#controls', 'Issue list controls'], ['#density', 'Issues display density']]
  })),
  ...['v0.5.3', 'untagged-0123456789abcdef0123', 'storage/v1.2.3'].map((tag) => ({
    name: `リリースの編集画面の下書きの案内と添付ファイル（${tag}）`, url: `${REPO}/releases/edit/${tag}`,
    body: `<main><div class="Subhead"><h1 class="Subhead-heading"><strong id="title">Edit profile</strong></h1></div><div class="flash-messages"><div class="flash flash-warn" id="flash">
        <details><summary id="discard"> Discard draft </summary><details-dialog><div class="flash flash-error flash-full" id="warn"> This will delete the information for this draft. </div><form><button id="delete"> Delete this draft </button></form></details-dialog></details>
        <span></span> This is a draft and won’t be seen by the public unless it is published </div></div>
      <form class="js-release-form"><button aria-label="Tag: Select tag"><span class="RefSelectorText__x"><span class="fgColor-muted">Tag:</span><span id="select"> <!-- -->Select tag</span></span></button>
        <button aria-label="Tag: Release"><span class="RefSelectorText__x"><span class="fgColor-muted">Tag:</span><span id="tag"> <!-- -->Release</span></span></button>
        <div class="d-flex gap-1"><button></button><tool-tip id="generate">Automatically add the Markdown for all the merged pull requests from this diff and contributors of this release</tool-tip><tool-tip id="generate2">Select a valid tag to automatically add the Markdown for all the merged pull requests from this diff and contributors of this release</tool-tip></div>
        <markdown-toolbar><div class="ActionBar-item"><tool-tip id="attach">Attach files</tool-tip></div></markdown-toolbar>
        <ul><li class="js-release-file"><div><button></button><tool-tip id="remove">Remove attached binary Release</tool-tip></div><div class="delete-pending"><span class="text-mono color-fg-danger" id="file">Release</span> <span class="color-fg-muted" id="deleted">will be deleted</span></div></li>
          <li class="js-release-file"><tool-tip id="remove2">Remove attached binary</tool-tip></li></ul>
        <button class="js-save-draft"><span id="saved"> A draft of this release has been saved! </span><span id="saving"> Saving release… </span><span id="failed"> Saving draft failed. Try again? </span></button>
        <button><span id="word">will be deleted</span></button></form></main>`,
    checks: [['#discard', 'Discard draft'], ['#warn', 'This will delete the information for this draft.'], ['#delete', 'Delete this draft'], ['#select', 'Select tag'], ['#attach', 'Attach files'],
      ['#generate', 'Automatically add the Markdown for all the merged pull requests from this diff and contributors of this release'],
      ['#generate2', 'Select a valid tag to automatically add the Markdown for all the merged pull requests from this diff and contributors of this release'], ['#remove2', 'Remove attached binary'], ['#deleted', 'will be deleted'],
      ['#saved', 'A draft of this release has been saved!'], ['#saving', 'Saving release…'], ['#failed', 'Saving draft failed. Try again?']],
    keeps: [['#file', 'Release'], ['#tag', 'Release'], ['#word', 'will be deleted']],
    extra: (dict) => {
      // リリースとファイルの名前は、辞書の語と同じでも、固定の語とつなげた全体が辞書にあっても（「Edit profile」）訳さない
      assert.equal(page.text('#title'), `${dict['Edit release:']} profile`);
      assert.equal(page.text('#remove'), `${dict['Remove attached binary:']} Release`);
      assert.ok(page.text('#flash').trim().endsWith(dict['This is a draft and won’t be seen by the public unless it is published']));
    }
  })),
  {
    name: 'リリースが1つもないとき', url: `${REPO}/releases`,
    body: `<div class="blankslate mx-auto"><h2 id="none">There aren’t any releases here</h2>
      <p id="about">You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a class="Link--inTextBlock" href="https://docs.github.com/x">our docs</a>.</p></div>
      <div class="blankslate"><h3 id="missing">No releases found</h3><p id="query">There are no releases containing "Releases".</p></div>`,
    checks: [['#none', 'There aren’t any releases here'], ['#missing', 'No releases found'],
      ['#about', 'You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a>our docs</a>.']],
    keeps: [['#query', 'There are no releases containing "Releases".']]
  },
  {
    name: 'タグが1つもないとき', url: `${REPO}/tags`,
    body: `<div class="blankslate mx-auto"><h2 id="none">There aren’t any releases here</h2>
      <p id="about">You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a href="https://docs.github.com/x">our docs</a>.</p></div>`,
    checks: [['#none', 'There aren’t any releases here'],
      ['#about', 'You can create a release to package software, along with release notes and links to binary files, for other people to use. Learn more about releases in <a>our docs</a>.']]
  },
  {
    name: '0件のPR一覧', url: `${REPO}/pulls`,
    // Reactは「pull requests」を別のテキストノードに分ける
    body: `<aside id="nav" aria-label="Pull requests navigation"><nav><a href="${REPO}/stacks"><span id="stacks">Stacks</span></a></nav></aside>
      <button aria-labelledby="types"><span id="types" class="sr-only">Change the <!-- -->pull requests<!-- --> type filter</span></button>
      <button id="sort" aria-label="Sort by Newest descending"><span><span class="sr-only">Sort by </span><span id="by">Newest</span><span class="sr-only" id="order"> <!-- -->descending</span></span></button>
      <button id="updated" aria-label="Sort by Updated ascending"></button>
      <ul id="density" aria-label="Pull requests display density"><li><button aria-label="Compact display density" id="compact"></button></li></ul>
      <h2 id="none">No pull requests matched your search</h2>
      <p class="Blankslate-Description">Try a different search query.<!-- --> <a id="learn" href="https://docs.github.com/x">Learn more about searching and filtering <!-- -->pull requests<!-- -->.</a></p>`,
    checks: [['#stacks', 'Stacks'], ['#types', 'Change the pull requests type filter'], ['#by', 'Newest'], ['#order', 'descending'],
      ['#none', 'No pull requests matched your search'], ['#learn', 'Learn more about searching and filtering pull requests.']],
    aria: [['#nav', 'Pull requests navigation'], ['#sort', 'Sort by Newest descending'], ['#updated', 'Sort by Updated ascending'],
      ['#density', 'Pull requests display density'], ['#compact', 'Compact display density']]
  },
  ...[
    ['Type <kbd>g</kbd> <kbd>p</kbd> on any issue or pull request to go back to the pull request listing page.'],
    ['Type <kbd>g</kbd> <kbd>i</kbd> on any issue or pull request to go back to the issue listing page.'],
    ['Exclude your own issues with <a>-author:{user}</a>.', { user: 'octocat' }]
  ].map(([text, values = {}]) => ({
    // 語の「Type」だけが「タイプ」と訳されて、文が混ざらないことも確かめる
    name: `一覧の下のヒント（${text}）`, url: `${REPO}/issues`,
    body: `<div id="issues-index-tip"><svg></svg> <strong>ProTip!</strong> ${fill(text, values)}</div>`,
    checks: [['#issues-index-tip', `<strong>ProTip!</strong> ${text}`, values]]
  })),
  {
    name: 'マイルストーンが1つもないとき', url: `${REPO}/milestones`,
    body: `<h2 id="none">You haven’t created any Milestones.</h2><p id="about" class="Blankslate-Description">Use Milestones to create collections of Issues and Pull Requests for a particular release or project.</p>
      <a class="btn" href="${REPO}/milestones/new"><span id="create">Create a milestone</span></a><p id="description">Releases</p>`,
    checks: [['#none', 'You haven’t created any Milestones.'], ['#create', 'Create a milestone'],
      ['#about', 'Use Milestones to create collections of Issues and Pull Requests for a particular release or project.']],
    keeps: [['#description', 'Releases']]
  },
  {
    name: '個人のプライベートリポジトリのSecurityの概要', url: `${REPO}/security`,
    body: `<h1 class="sr-only" id="title">Security: octocat/Releases</h1><ul class="Box Box--responsive"><li class="Box-row d-flex"><div><span class="color-fg-muted"><span id="only">Advanced Security is only available for Organizations</span></span></div>
      <div class="d-flex flex-column"><a id="more" href="https://docs.github.com/x">Find out more</a></div></li></ul>`,
    checks: [['#title', 'Security: {owner}/{repo}', { owner: 'octocat', repo: 'Releases' }], ['#only', 'Advanced Security is only available for Organizations'], ['#more', 'Find out more']]
  },
  {
    name: 'リポジトリトップ', url: REPO,
    body: `<div class="Box__B2eZet"><a id="message" class="Link--secondary" href="/octo-org/demo/commit/0123456">Releases</a><a id="author" href="/octo-org/demo/commits?author=x">Commits</a>
      <div class="d-flex gap-2"><a class="d-none d-lg-flex linkButton__rBg5F1" href="/octo-org/demo/commits/main/"><span><span id="commits" class="fgColor-default">1,094 Commits</span></span></a>
      <div class="d-flex d-lg-none"><a href="/octo-org/demo/commits/main/"><svg></svg></a>${tooltip('tip', '1 Commit')}</div></div></div>
      <div class="SidebarSection-module_TOhNLG_moreLink"><a href="/octo-org/demo/releases"><span id="releases">+ 29 releases</span></a></div>
      ${[['seconds', '36 seconds'], ['second', '1 second'], ['minutes', '5 minutes'], ['minute', '1 minute'], ['hours', '2 hours'], ['hour', '1 hour']].map(([id, time]) => `<div class="prc-Flash-Flash-x RecentlyTouchedBranches-module_x_Flash"><div class="RecentlyTouchedBranches-module_x_Box" id="push-${id}"><svg></svg><a class="text-bold branch" href="/octo-org/demo/tree/Release">Release</a> had recent pushes ${time} ago</div><a data-component="LinkButton" href="/octo-org/demo/compare/Release?expand=1"><span>Compare &amp; pull request</span></a></div>`).join('')}
      <div class="prc-Flash-Flash-x"><div id="push-other">had recent pushes 1 hour ago</div></div>
      <button id="star" aria-label="Star octo-org/demo"></button><button id="unstar" aria-label="Unstar octo-org/demo"></button>
      <button id="pin" aria-label="Pin octo-org/demo"></button><button id="unpin" aria-label="Unpin octo-org/demo"></button>
      <button id="sponsor" aria-label="Sponsor octo-org/demo"></button><a id="fork" aria-label="Fork your own copy of octo-org/demo" href="/octo-org/demo/fork"></a>
      <button id="all" aria-label="Unwatch: All Activity in octo-org/demo. 2 ${WATCHING}"></button>
      <button id="one" aria-label="Unwatch: All Activity in octo-org/demo. 1 user is watching this repository. Click to change subscription settings."></button>
      <button id="some" aria-label="Watch: Participating in octo-org/demo. 0 ${WATCHING}"></button><button id="ignore" aria-label="Stop ignoring in octo-org/demo. 3 ${WATCHING}"></button>`,
    checks: [['#commits', '{count} Commits', { count: '1,094' }], ['#tip', '1 Commit'], ['#releases', '+ {count} releases', { count: 29 }]],
    aria: [['#star', 'Star {owner}/{repo}', NWO], ['#unstar', 'Unstar {owner}/{repo}', NWO], ['#pin', 'Pin {owner}/{repo}', NWO], ['#unpin', 'Unpin {owner}/{repo}', NWO],
      ['#sponsor', 'Sponsor {owner}/{repo}', NWO], ['#fork', 'Fork your own copy of {owner}/{repo}', NWO],
      ['#all', `Unwatch: All Activity in {owner}/{repo}. {count} ${WATCHING}`, { ...NWO, count: 2 }],
      ['#one', 'Unwatch: All Activity in {owner}/{repo}. 1 user is watching this repository. Click to change subscription settings.', NWO],
      ['#some', `Watch: Participating in {owner}/{repo}. {count} ${WATCHING}`, { ...NWO, count: 0 }],
      ['#ignore', `Stop ignoring in {owner}/{repo}. {count} ${WATCHING}`, { ...NWO, count: 3 }]],
    keeps: [['#message', 'Releases'], ['#author', 'Commits'], ['#push-other', 'had recent pushes 1 hour ago']],
    extra: (dict) => {
      for (const [id, key, count] of [['seconds', '{count} seconds', 36], ['second', '1 second'], ['minutes', '{count} minutes', 5], ['minute', '1 minute'], ['hours', '{count} hours', 2], ['hour', '1 hour']]) {
        assert.equal(flat(page.text(`#push-${id}`)), flat(`Release${fill(dict[`had recent pushes ${key} ago`], { count })}`), id);
      }
    }
  },
  {
    name: 'プルリクエスト一覧の、最近pushしたブランチの案内', url: `${REPO}/pulls`,
    body: `<div class="prc-Flash-Flash-x Flash__x"><div class="Box__x" id="push"><svg></svg><a class="text-bold" id="branch" href="/octo-org/demo/tree/Release">Release</a> had recent pushes 2 minutes ago</div><a data-component="LinkButton" href="/octo-org/demo/compare/Release?expand=1"><span id="compare">Compare &amp; pull request</span></a></div>`,
    // 同じ見た目の、ほかの通知。クラス名が「Box」で終わっていても、ブランチへのリンクがあっても、ユーザーが付けた名前は訳さない
    prepare: (document) => ['', 'Box__x', 'MessageBox__x', 'Other-module__Box__x'].forEach((name) => {
      document.body.insertAdjacentHTML('beforeend', `<div class="prc-Flash-Flash-x"><div class="${name} notice">Release</div></div>
        <div class="prc-Flash-Flash-x"><div class="${name}"><a href="/octo-org/demo/tree/main">main</a><span class="notice">Release</span></div></div>
        <div class="prc-Flash-Flash-x"><div class="${name} notice2"><a href="/octo-org/demo/tree/main">main</a> Release</div></div>`);
    }),
    checks: [['#compare', 'Compare & pull request']],
    keeps: [['#branch', 'Release']],
    extra: (dict) => {
      const texts = (selector) => [...page.document.querySelectorAll(selector)].map((el) => el.textContent.trim());
      assert.deepEqual(texts('.notice'), Array(8).fill('Release'));
      assert.deepEqual(texts('.notice2'), Array(4).fill('main Release'));
      assert.equal(flat(page.text('#push')), flat(`Release${fill(dict['had recent pushes {count} minutes ago'], { count: 2 })}`));
    }
  },
  {
    name: 'イシュー一覧', url: `${REPO}/issues`,
    body: `<div id="_R_1_-list-view-select-all-container"><p class="count__x sr-only"><span id="of" class="sr-only">0 of 41 selected</span><span id="issues" class="sr-only">0 issues of 41 selected</span></p></div>
      <h2><span id="results">41 results</span></h2><h2><span id="one">1 result</span></h2><a id="page" aria-label="Page 2" href="?page=2">2</a><a id="more" aria-label="Page 7..." href="?page=7">…</a>
      <button id="assignee" class="IssueListItem-module_-giDzW_assigneeFilterButton" data-hovercard-type="user" aria-label="Filter by assignee octocat"><span id="inner">Releases</span></button>
      <button id="user" data-hovercard-type="user" aria-label="Releases">Releases</button><p id="text">41 results</p>`,
    checks: [['#of', '{count} of {count2} selected', { count: 0, count2: 41 }], ['#issues', '{count} issues of {count2} selected', { count: 0, count2: 41 }],
      ['#results', '{count} results', { count: 41 }], ['#one', '1 result']],
    aria: [['#page', 'Page {count}', { count: 2 }], ['#more', 'Page {count}...', { count: 7 }], ['#assignee', 'Filter by assignee {user}', { user: 'octocat' }]],
    extra: () => assert.equal(page.document.querySelector('#user').getAttribute('aria-label'), 'Releases'),
    keeps: [['#text', '41 results'], ['#inner', 'Releases'], ['#user', 'Releases']]
  },
  {
    name: 'PR一覧', url: `${REPO}/pulls`,
    body: `<div id="_R_1_-list-view-select-all-container"><p class="sr-only"><span id="pulls">3 pull requests of 120 selected</span></p></div><span data-testid="timestamp-container"><a id="author" class="filterLink__O Link__H" data-testid="author-filter-link" aria-label="Filter by author Release" href="?q=x">Release</a></span>
      <button id="assignee" class="assigneeFilterButton__jTgqFx" aria-label="Filter by assignee Release">Release</button><button id="signedOut" data-testid="author-filter-link"><span class="sr-only" id="by">Filter by author </span>Release</button>
      <span id="owner" aria-label="This user is the owner of the demo repository."></span><span id="committed" aria-label="This user has previously committed to the demo repository."></span>
      <span id="member" aria-label="This user is a member of the octo-org organization."></span><span id="you" aria-label="You are the owner of the demo repository."></span>`,
    checks: [['#pulls', '{count} pull requests of {count2} selected', { count: 3, count2: 120 }], ['#by', 'Filter by author']],
    keeps: [['#author', 'Release'], ['#assignee', 'Release']],
    extra: () => assert.equal(page.document.querySelector('#signedOut').lastChild.nodeValue, 'Release'),
    aria: [['#author', 'Filter by author {user}', { user: 'Release' }], ['#assignee', 'Filter by assignee {user}', { user: 'Release' }], ['#owner', 'This user is the owner of the {repo} repository.', NWO],
      ['#committed', 'This user has previously committed to the {repo} repository.', NWO], ['#member', 'This user is a member of the {owner} organization.', NWO],
      ['#you', 'You are the owner of the {repo} repository.', NWO]]
  },
  {
    name: 'マイルストーン一覧', url: `${REPO}/milestones`,
    body: `<li><h3><a id="name" href="/octo-org/demo/milestone/2">complete</a></h3><div class="overDue__x"><span id="overdue">Overdue by 3 day(s)</span></div><div class="milestoneData__x"><span id="due">Due by<!-- --> <!-- -->December 24, 2026</span></div><div class="milestoneIssueCount__x"><span>•</span><span id="issues">2/6 issues closed</span></div>
      <div class="listMetadata__x"><span id="complete"><span class="progressPercentage__x">33<!-- -->%</span> complete</span><a id="open" class="link__x" href="/octo-org/demo/milestone/2"><span class="progressPercentage__x">4</span> open</a>
      <a id="closed" class="link__x" href="/octo-org/demo/milestone/2?closed=1"><span class="progressPercentage__x">2</span> closed</a></div></li>`,
    checks: [['#due', 'Due by {date}', { date: 'December 24, 2026' }], ['#overdue', 'Overdue by {count} day(s)', { count: 3 }], ['#issues', '{count}/{count2} issues closed', { count: 2, count2: 6 }],
      ['#open', '<span>{count}</span> open', { count: 4 }], ['#closed', '<span>{count}</span> closed', { count: 2 }]],
    extra: (dict) => assert.equal(page.text('#complete'), `33% ${dict.complete}`),
    keeps: [['#name', 'complete']]
  },
  {
    name: 'マイルストーンの一覧に、条件に合うものがないとき', url: `${REPO}/milestones`,
    body: `<h2 class="sr-only" id="list">List view</h2><h2 class="Blankslate-Heading" id="none">We couldn’t find anything!</h2><p class="Blankslate-Description" id="again">There aren't any milestones that match. Give it another shot above.</p>`,
    checks: [['#list', 'List view'], ['#none', 'We couldn’t find anything!'], ['#again', "There aren't any milestones that match. Give it another shot above."]]
  },
  {
    name: '保存済みのビューの一覧', url: `${REPO}/issues/views`,
    body: '<main><a href="/x"><span class="RepositoryViews-module_x_viewDescription" id="new">Release</span></a><a href="/x"><span class="viewDescription__x" id="old">Release</span></a><a href="/x" id="link">Release</a><button id="create">New view</button><div class="RepositoryViews-module_x_sectionTitleGroup"><span class="prc-TooltipV2-Tooltip-x" id="expand">Expand Private</span></div></main>',
    checks: [['#link', 'Release'], ['#create', 'New view'], ['#expand', 'Expand Private']], keeps: [['#new', 'Release'], ['#old', 'Release']]
  },
  {
    name: '自分のプロフィール', url: `${GH}/octocat`,
    body: `<div class="js-profile-editable-replace"><span class="position-relative"><a href="/x"></a><tool-tip id="avatar">Change your avatar</tool-tip></span><button id="edit" name="button">Edit profile</button><a class="btn" id="sponsorships-profile-button" href="/sponsors/octocat/dashboard">Sponsors dashboard</a>
        <div><h2 class="h4" id="highlights">Highlights</h2><ul><li class="mt-2"><a class="Link--primary" id="program" href="https://docs.github.com/x">Developer Program Member</a></li></ul></div><div><a class="Link--primary" id="other" href="/orgs/x">Release</a></div></div>
      <form class="js-profile-editable-form"><label id="bio-label">Bio</label><label id="badge"> Display <span class="Label Label--purple"> Pro </span> badge. </label><p class="note" id="note">You can <strong>@mention</strong> other users and organizations to link to them.</p>
        <select class="js-profile-editable-pronouns-select"><option value="" id="none">Don't specify</option><option value="they/them" id="they">they/them</option><option value="Custom" id="custom-pronouns">Custom</option></select><textarea placeholder="Add a bio">Release</textarea></form>
      <button id="customize">Customize your pins</button><dialog open><h1 class="Overlay-title" id="items">Edit pinned items</h1><profile-pins><p class="color-fg-muted" id="select">Select up to six public repositories or gists you'd like to show to anyone.</p><span class="text-bold" id="show">Show:</span>
        <label class="text-normal" id="gists">Gists</label><div class="flex-self-center text-small" id="remaining">0 remaining</div><form><ul><li><label class="pinned-item-name"><strong id="pin">Release</strong></label></li></ul><div class="color-fg-muted" id="nothing">No repositories or gists found.</div></form></profile-pins></dialog>
      <button id="settings">Contribution settings</button><ul role="menu"><li><button role="menuitemcheckbox"><span id="private">Private contributions</span><span class="ActionListItem-description" id="off">Turning off private contributions will show only public activity on your profile.</span></button></li></ul>`,
    checks: [['#avatar', 'Change your avatar'], ['#edit', 'Edit profile'], ['#sponsorships-profile-button', 'Sponsors dashboard'], ['#highlights', 'Highlights'], ['#program', 'Developer Program Member'], ['#bio-label', 'Bio'],
      ['#badge', 'Display <span>Pro</span> badge.'], ['#note', 'You can <strong>@mention</strong> other users and organizations to link to them.'], ['#none', "Don't specify"], ['#custom-pronouns', 'Custom'], ['#customize', 'Customize your pins'], ['#items', 'Edit pinned items'],
      ['#select', "Select up to six public repositories or gists you'd like to show to anyone."], ['#show', 'Show:'], ['#gists', 'Gists'], ['#remaining', '{count} remaining', { count: 0 }], ['#nothing', 'No repositories or gists found.'],
      ['#settings', 'Contribution settings'], ['#private', 'Private contributions'], ['#off', 'Turning off private contributions will show only public activity on your profile.']],
    keeps: [['#other', 'Release'], ['#they', 'they/them'], ['#pin', 'Release'], ['textarea', 'Release']]
  },
  {
    name: 'マイルストーンの作成', url: `${REPO}/milestones/new`,
    body: `<p class="milestonePageDescription__x" id="about">Create a new milestone to help organize your issues and pull requests. <!-- --> <!-- -->Learn more about <!-- --> <a href="https://docs.github.com/x">milestones and issues</a>.</p>
      <div role="dialog"><div><span class="sr-only" id="grid">Select a date from the grid.</span><button aria-label="Go to previous month" id="previous"></button><button aria-label="Go to next month" id="next"></button>
        <div role="dialog"><span class="title__x" id="month">December 2026</span><div role="grid"><div role="row"><div role="columnheader" aria-label="Sunday" id="sunday">Su</div><div role="columnheader" aria-label="Monday">Mo</div><div role="columnheader" aria-label="Tuesday">Tu</div><div role="columnheader" aria-label="Wednesday">We</div><div role="columnheader" aria-label="Thursday">Th</div><div role="columnheader" aria-label="Friday">Fr</div><div role="columnheader" aria-label="Saturday" id="saturday">Sa</div></div></div></div><button id="clear" aria-label="Clear selected date"></button><button id="today" aria-label="Go to today's date"><span>Today</span></button></div></div>
      <h2 id="title">December 2026</h2><button id="other">Su</button>
      <div role="dialog"><h1 class="title__x" id="heading">December 2026</h1><div role="grid"><div role="row">${'<div role="columnheader"><button class="column">Su</button></div>'.repeat(3)}</div></div></div>
      <div role="dialog"><span class="title__x" id="heading2">December 2026</span></div>
      <div role="dialog"><span class="title__x" id="heading3">December 2026</span><div role="grid"><div role="row">${['Release', 'Mo', 'Fork', 'Star', 'Su', 'Tu', 'We'].map((name) => `<div role="columnheader" class="field">${name}</div>`).join('')}</div></div></div>
      <div role="grid"><div role="row">${'<div role="columnheader"><button class="column">Su</button></div>'.repeat(7)}</div></div>`,
    checks: [['#about', 'Create a new milestone to help organize your issues and pull requests. Learn more about <a>milestones and issues</a>.'], ['#grid', 'Select a date from the grid.'],
      ['#month', 'December {count}', { count: 2026 }], ['#sunday', 'Su'], ['#saturday', 'Sa'], ['#today', 'Today']],
    aria: [['#previous', 'Go to previous month'], ['#next', 'Go to next month'], ['#clear', 'Clear selected date'], ['#today', "Go to today's date"]], keeps: [['#title', 'December 2026'], ['#other', 'Su'], ['#heading', 'December 2026'], ['#heading2', 'December 2026'], ['#heading3', 'December 2026']],
    extra: () => {
      assert.deepEqual([...page.document.querySelectorAll('.field')].map((el) => el.textContent).filter((name) => /^[A-Z][a-z]$/.test(name)), ['Mo', 'Su', 'Tu', 'We']);
      assert.deepEqual([...new Set([...page.document.querySelectorAll('.column')].map((el) => el.textContent))], ['Su']);
    }
  },
  {
    name: 'マイルストーンの一覧の「…」のメニューと、サイドバーを開くボタン', url: `${REPO}/milestones`,
    body: `<div class="prc-PageHeader-LeadingAction-x"><button></button><span class="prc-TooltipV2-Tooltip-x" id="sidebar">Open Issues sidebar navigation</span></div>
      <ul role="menu"><li role="menuitem"><span id="close">Close</span></li></ul><button id="dismiss">Close</button>`,
    checks: [['#sidebar', 'Open Issues sidebar navigation'], ['#close', 'Close milestone'], ['#dismiss', 'Close']]
  },
  {
    name: 'マイルストーンの詳細で開いたチェックの一覧', url: `${REPO}/milestone/2`,
    body: `<h1 class="prc-PageHeader-Title-x" id="name">All checks have passed</h1><span class="HiddenAboveNarrow__x"><button></button><span class="prc-TooltipV2-Tooltip-x" id="more">More milestone actions</span></span>
      <div role="dialog"><h1 class="prc-Dialog-Title-x" id="title"><span>Some checks haven’t completed yet</span></h1></div>`,
    checks: [['#more', 'More milestone actions'], ['#title', 'Some checks haven’t completed yet']], keeps: [['#name', 'All checks have passed']]
  },
  {
    name: '保存済みのビューの詳細で開いたチェックの一覧', url: `${REPO}/issues/views/1`,
    body: `<h1 id="name">All checks have passed</h1><div role="dialog"><h1 class="prc-Dialog-Title-x" id="title"><span>All checks have passed</span></h1></div>`,
    checks: [['#title', 'All checks have passed']], keeps: [['#name', 'All checks have passed']]
  },
  {
    name: 'マイルストーンの詳細', url: `${REPO}/milestone/2`,
    body: `<h1 id="name">Closed</h1><button id="reopen"><span>Reopen Milestone</span></button>
      <div class="status__x" data-testid="milestone-status"><span class="prc-StateLabel-StateLabel-x milestoneStatus__x" id="state">Closed </span><div class="milestoneDataContainer__x"><div class="milestoneData__x"><span id="due">Due by<!-- --> <!-- -->December 24, 2026</span></div>
        <span class="middot__x">•</span><span id="closed">Closed <relative-time>now</relative-time></span><span id="updated">Last updated <relative-time>now</relative-time></span></div></div>
      <div class="progressSection__x"><span id="progress"><span class="progressPercentage__x">100<!-- -->%</span> complete</span></div><div id="description">Closed</div>
      <ul class="stateFilters__x"><li><a class="container__x" href="/octo-org/demo/milestone/2"><div class="title__x" id="openTab">Open</div></a></li><li><a class="container__x" href="/octo-org/demo/milestone/2?closed=1"><div class="title__x" id="closedTab">Closed</div></a></li></ul>
      <a href="/octo-org/demo/milestone/3"><span id="other">Closed</span></a>
      <p class="Blankslate-Description" id="empty">Try a different search query. <a id="learn" href="https://docs.github.com/x">Learn more about searching and filtering issues and pull requests.</a></p>`,
    checks: [['#reopen', 'Reopen Milestone'], ['#state', 'Closed'], ['#due', 'Due by {date}', { date: 'December 24, 2026' }], ['#openTab', 'Open'], ['#closedTab', 'Closed'],
      ['#learn', 'Learn more about searching and filtering issues and pull requests.']],
    keeps: [['#name', 'Closed'], ['#description', 'Closed'], ['#other', 'Closed']],
    extra: (dict) => {
      assert.equal(page.text('#progress'), `100% ${dict.complete}`);
      assert.equal(flat(page.text('#closed')), flat(`${dict.Closed}now`));
      assert.equal(flat(page.text('#updated')), flat(`${dict['Last updated']}now`));
      assert.ok(flat(page.text('#empty')).startsWith(flat(dict['Try a different search query.'])));
    }
  },
  {
    name: 'イシュー詳細の右の欄', url: `${REPO}/issues/1`,
    body: `<div class="ActivityHeader-module__x__footer IssueBodyHeader-module_x_footerSection"><span id="opened">opened </span><a href="#x"><relative-time>now</relative-time></a></div>
      <div class="IssueBodyHeader-module_x_actionsSection"><span class="prc-TooltipV2-Tooltip-x" id="actions">Issue body actions</span></div><h2 id="mentioned">Mentioned in</h2>
      <div data-testid="issue-comments-header"><div><span class="prc-TooltipV2-Tooltip-x" id="sort">Sort comments: Oldest</span></div></div><span id="outside">None yet</span>
      <div data-testid="sticky-sidebar"><div class="Section-module_x_headerContentWrapper"><span class="Section-module_x_emptyText" id="type">No type</span></div><span class="Section-module_x_emptyText" id="projects">No projects</span><span class="Section-module_x_emptyText" id="relations">None yet</span>
        <button><span class="IssueFieldItem-module_x_issueFieldLabel" id="field">Release</span><span class="IssueFieldItem-module_x_issueFieldValueText" id="value">Choose an option</span></button>
        <button><span class="issueFieldLabel__x" id="field2">Today</span><span class="issueFieldValueText__x" id="value2">Choose an option</span></button><button><span class="issueFieldValueText__x" id="chosen3">Release</span></button>
        <div class="IssueTypeToken-module_x_issueTypeTokenContainer"><a href="/octo-org/demo/issues?q=x"><span class="IssueTypeToken-module_x_tokenText" id="typename">Release</span></a></div>
        <button><span class="FieldWrapper-module_x_fieldValueText"><span class="prc-Token-TokenTextContainer-x" id="status">Release</span></span></button>
        <button><span class="FieldWrapper-module_x_fieldValueText"><span class="prc-Token-TokenTextContainer-x" id="option1">Choose an option</span></span></button>
        <button><span class="IssueFieldItem-module_x_issueFieldValueText IssueFieldItem-module_x_hasValue" id="option2">Choose an option</span></button><button><span class="FieldWrapper-module_x_fieldValueText" id="value3">Choose an option</span></button>
        <button><span class="IssueFieldItem-module_x_issueFieldValueText" id="chosen">Open</span><span class="IssueFieldItem-module_x_issueFieldValueText"><span id="chosen2">Release</span></span></button>
        <a data-testid="issue-milestone-container" href="/octo-org/demo/milestone/2"><span id="milestone">Closed</span><div class="MilestoneDescription-module_x_subtle" id="ms1">Closed<!-- --> <relative-time>now</relative-time>, 100% complete</div></a>
        <a class="LinkedPullRequests-module_x_ReleaseLink" href="/octo-org/demo/releases/tag/Latest"><span id="release">Latest</span><span class="prc-Label-Label-x" id="latest">Latest</span></a><p class="my-2 f6 fgColor-muted" id="subscribed">You're receiving notifications because you're subscribed to this thread.</p>
        <button class="ActivityComment-module__x_Toggle"><span class="ActivityComment-module__x_Summary" id="commented"><strong>octocat</strong> commented</span></button>
        <div class="MilestoneDescription-module_x_danger" id="ms2">Past due by<!-- --> <relative-time>now</relative-time>, 97% complete</div><div class="MilestoneDescription-module_x_subtle" id="ms3">Due by<!-- --> <!-- -->January 4, 2027</div>
        <div class="MilestoneDescription-module_x_subtle" id="ms4">Due by<!-- --> <!-- -->January 4, 2027<!-- -->, 20% complete</div>
        <span class="DevelopmentSection-module_x_developmentHelpText"><span id="dev">No branches or pull requests</span></span><span class="DevelopmentSection-module_x_developmentHelpText" id="branch"><button><span><span>Create a branch</span></span></button> <!-- -->for this issue or link a pull request.<span></span></span>
        <button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph1">Choose options</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph2">Choose a date</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph3">Choose an iteration</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph4">Enter text…</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText" id="ph5">Enter number…</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText IssueFieldItem-module_x_hasValue" id="typed">Enter text…</span></button><button><span class="IssueFieldItem-module_x_issueFieldValueText IssueFieldItem-module_x_hasValue" id="typed2">Choose a date</span></button>
        <span class="IssueFieldItem-module_x_issueFieldValueText" id="ph6">None yet</span><button><span class="FieldWrapper-module_x_fieldPlaceholderText"><div class="SingleSelectField-module_x_statusPlaceholder" id="ph7">No status<svg></svg></div></span></button><span class="fieldPlaceholderText__x" id="ph8">No status</span>
        <div class="ProjectItemSectionView-module_x_statusFieldContainer"><button></button><span class="prc-TooltipV2-Tooltip-x" id="morefields">Show more project fields</span><button></button><span class="prc-TooltipV2-Tooltip-x" id="hidefields">Hide project fields</span></div>
        <div class="HeaderParentTitle-module_x_parentTitleContainer"><span class="HeaderParentTitle-module_x_parentLabel" id="parent">Parent:</span><a class="HeaderParentTitle-module_x_parentTitleLink" href="/octo-org/demo/issues/2"><span class="markdown-title" id="parentname">Release</span></a></div><p class="my-2 f6 fgColor-muted" id="notify">You're not receiving notifications from this thread.</p></div>`,
    checks: [['#latest', 'Latest'], ['#subscribed', "You're receiving notifications because you're subscribed to this thread."], ['#commented', '<strong>{user}</strong> commented', { user: 'octocat' }], ['#opened', 'opened'], ['#actions', 'Issue body actions'], ['#mentioned', 'Mentioned in'], ['#sort', 'Sort comments: Oldest'], ['#type', 'No type'], ['#projects', 'No projects'], ['#relations', 'None yet'], ['#value', 'Choose an option'],
      ['#ms3', 'Due by {date}', { date: 'January 4, 2027' }], ['#ms4', 'Due by {date}, {count}% complete', { date: 'January 4, 2027', count: 20 }], ['#dev', 'No branches or pull requests'], ['#branch', '<button>Create a branch</button> for this issue or link a pull request.'], ['#parent', 'Parent:'], ['#ph1', 'Choose options'], ['#ph2', 'Choose a date'], ['#ph3', 'Choose an iteration'], ['#ph4', 'Enter text…'], ['#ph5', 'Enter number…'], ['#ph6', 'None yet'], ['#ph7', 'No status'], ['#ph8', 'No status'], ['#morefields', 'Show more project fields'], ['#hidefields', 'Hide project fields'], ['#value2', 'Choose an option'], ['#value3', 'Choose an option'], ['#notify', "You're not receiving notifications from this thread."]],
    keeps: [['#outside', 'None yet'], ['#field', 'Release'], ['#field2', 'Today'], ['#chosen3', 'Release'], ['#typename', 'Release'], ['#parentname', 'Release'], ['#option1', 'Choose an option'], ['#option2', 'Choose an option'], ['#typed', 'Enter text…'], ['#typed2', 'Choose a date'], ['#status', 'Release'], ['#chosen', 'Open'], ['#chosen2', 'Release'], ['#milestone', 'Closed'], ['#release', 'Latest']],
    extra: (dict) => {
      const percent = (count) => dict[', {count}% complete'].replace('{count}', count);
      assert.equal(flat(page.text('#ms1')), flat(`${dict.Closed}now${percent(100)}`));
      assert.equal(flat(page.text('#ms2')), flat(`${dict['Past due by']}now${percent(97)}`));
    }
  },
  {
    name: 'イシューの履歴', url: `${REPO}/issues/1`,
    body: [
      ['label', 'added <div class="labelContainer__x"><a href="#l"><span>added</span></a></div> <!-- -->'],
      ['both', '<span>added <div class="labelContainer__x"><a href="#l"><span>bug</span></a></div> <span>and </span>removed <div class="labelContainer__x"><a href="#l"><span>to</span></a></div> </span>'],
      ['more', '<span>added </span><button class="summaryButton__x">and 9 more</button> '],
      ['more2', '<span>added </span><button class="summaryButton__x">and 12 more (10 added, 2 removed)</button> '],
      ['title', 'changed the title<!-- --> <span class="defaultColor__x"><del><span>[-]</span>closed this<span>[/-]</span></del></span> <span class="defaultColor__x"><ins>to</ins></span> '],
      ['mention', 'mentioned this<!-- --> '],
      ['mentions', '<span>mentioned this in 1 pull request, 2 issues and 3 commits</span> <span class="mentionCount__x"><span>·</span><button><span>4 pull requests and 1 issue</span></button></span>'],
      ['closed', 'closed this <!-- -->as <a class="stateReasonLink__x" data-testid="state-reason-link" href="/octo-org/demo/issues?q=x">completed</a>in <a class="closerLink__x" href="/octo-org/demo/pull/3">#3</a>'],
      ['duplicate', 'closed this <!-- -->as  a <a class="stateReasonLink__x" href="/octo-org/demo/issues?q=x">duplicate</a>of <a href="/octo-org/demo/issues/3">#3</a> '],
      ['self', '<div class="assigneeEventContainer__x"><span>self-assigned this</span></div>'],
      ['assigned', 'assigned <div class="assigneeEventContainer__x"><a class="assigneeLink__x" href="/to">to</a><div class="O__x">and</div><a class="assigneeLink__x" href="/and">and</a></div>'],
      ['milestone', 'added this to the<!-- --> <a class="milestoneLink__x" href="/octo-org/demo/milestone/2">milestone</a> <!-- -->milestone '],
      ['type', 'added the<div class="issueTypeTokenWrapper__x"><a href="#t"><span>Bug</span></a></div>issue type '],
      ['field', 'set<div class="issueFieldTokenWrapper__x">Priority</div>to<div class="issueFieldTokenWrapper__x"><a href="#f"><span>Medium</span></a></div>'],
      ['status', 'moved this from Backlog to <!-- -->In progress in <span class="projectWrapper__x"> <a class="projectLink__x" href="/orgs/octo-org/projects/1">Release</a></span>'],
      ['status2', 'moved this to <!-- -->Backlog in <span class="projectWrapper__x"> <a class="projectLink__x" href="/orgs/octo-org/projects/1">Release</a></span>'],
      ['status3', 'moved this from In　progress to <!-- -->A  B in <span class="projectWrapper__x"> <a href="/orgs/octo-org/projects/1">Release</a></span>'],
      ['status4', 'moved this from Backlog to <!-- -->by moving to Done in <span class="projectWrapper__x"> <a href="/orgs/octo-org/projects/1">Release</a></span>'],
      ['closing', 'closed this <!-- -->as <a class="stateReasonLink__x" href="/octo-org/demo/issues?q=x">completed</a>by moving to Check　 in <!-- -->in <span class="projectWrapper__x"> <a href="/orgs/octo-org/projects/1">Release</a></span>'],
      ['locked', 'locked <!-- -->as spam <!-- -->and limited conversation to collaborators '],
      ['marked', 'marked <a href="/octo-org/demo/issues/3">#3</a> <!-- -->as a duplicate of this issue<!-- --> '],
      ['blocked', '<span>marked this as blocked</span> '],
      ['blocks', '<span>marked this as blocking 3 issues</span> '],
      ['commits', 'added 2 commits that reference this issue '],
      ['ban', '<span>temporarily  blocked </span><a href="/removed">removed</a>']
    ].map(([id, html]) => `<li><div class="EventRow-module_x_timelineBodyContent" id="${id}"><div class="eventActorContainer__x"><a href="/added"><span>added</span></a></div>${html}<a class="timelineAgoLink__x" href="#e"><relative-time>now</relative-time></a></div></li>`).join('') +
      '<div><span id="outside">added</span><button id="issues">3 issues</button><button id="to">to</button></div>',
    checks: [],
    keeps: [['#outside', 'added'], ['#issues', '3 issues'], ['#to', 'to']],
    extra: (dict, code) => {
      const row = (id, ...parts) => assert.equal(flat(page.text(`#${id}`)), flat(`added${parts.join('')}now`), `#${id}`);
      const [comma, and] = ['ja', 'zh-CN', 'zh-TW'].includes(code) ? ['、', dict.and] : [',', dict.and];
      const n = (key, ...counts) => counts.reduce((text, count, i) => text.replace(`{count${i ? i + 1 : ''}}`, count), dict[key]);
      row('label', dict.added, 'added');
      row('both', dict.added, 'bug', dict.and, dict.removed, 'to');
      row('more', dict.added, n('and {count} more', 9));
      row('more2', dict.added, n('and {count} more ({count2} added, {count3} removed)', 12, 10, 2));
      row('title', dict['changed the title'], '[-]closed this[/-]', 'to');
      row('mention', dict['mentioned this']);
      row('mentions', dict['mentioned this in'], dict['1 pull request'], comma, n('{count} issues', 2), and, n('{count} commits', 3), '·', n('{count} pull requests', 4), and, dict['1 issue']);
      row('closed', dict['closed this'], dict.as, dict.completed, dict['Closed by:'], '#3');
      row('duplicate', dict['closed this'], dict['as a'], dict.duplicate, dict.of, '#3');
      row('self', dict['self-assigned this']);
      row('assigned', dict['Assigned:'], 'to', dict.and, 'and');
      row('milestone', dict['added this to the'], 'milestone', dict.milestone);
      row('type', dict['added the'], 'Bug', dict['issue type']);
      row('field', dict.set, 'Priority', dict.to, 'Medium');
      row('status', dict['moved this from'], 'Backlog', dict.to, 'In progress', dict['Project:'], 'Release');
      row('status2', dict['moved this to'], 'Backlog', dict['Project:'], 'Release');
      row('status3', dict['moved this from'], 'In progress', dict.to, 'A B', dict['Project:'], 'Release');
      row('status4', dict['moved this from'], 'Backlog', dict.to, 'by moving to Done', dict['Project:'], 'Release');
      row('closing', dict['closed this'], dict.as, dict.completed, dict['by moving to'], 'Check in', dict['Project:'], 'Release');
      // 名前の中の空白は、全角・連続する半角のどちらも変えない
      for (const [id, name] of [['status3', 'In　progress'], ['status3', 'A  B'], ['closing', 'Check　 in']]) assert.ok(page.text(`#${id}`).includes(name), `#${id} ${name}`);
      row('locked', dict.locked, dict['as spam'], dict['and limited conversation to collaborators']);
      row('marked', dict.marked, '#3', dict['as a duplicate of this issue']);
      row('blocked', dict['marked this as blocked']);
      row('blocks', n('marked this as blocking {count} issues', 3));
      row('commits', n('added {count} commits that reference this issue', 2));
      row('ban', dict['temporarily blocked'], 'removed');
    }
  },
  {
    name: 'コミットの詳細', url: `${REPO}/commit/0123abc`,
    body: `<h1 class="prc-PageHeader-Title-x" id="title">Commit <span>0123abc</span></h1><div class="commit-header-actions__x"><div><a class="browseFilesButton__x" id="browse" href="/octo-org/demo/tree/0123abc"><span>Browse files</span></a></div></div>
      <div class="CommitAttributionContainer__x"><a href="/authored">authored</a><span id="authored">authored</span><span id="and">and</span><span id="committed">committed</span></div><header><h2 id="top">Comments</h2><div class="commitMessageContainer__x"><span><div id="message">Star</div></span><span class="extended-commit-description-container" id="description">My repositories</span></div></header>
      <div class="commitFilesChangedContainer__x"><div><p id="files">61<!-- --> file<!-- -->s<!-- --> changed</p><p id="file">1<!-- --> file<!-- --> changed</p></div></div>
      <h2 class="prc-Banner-BannerTitle-x" id="hidden">Some content is hidden</h2><div class="react-comments-container"><div class="h4" id="comments">Comments</div><p class="f6" id="notify">You're not receiving notifications from this thread.</p></div>`,
    checks: [['#browse', 'Browse files'], ['#authored', 'authored'], ['#and', 'and'], ['#committed', 'committed'], ['#files', '{count} files changed', { count: 61 }], ['#file', '1 file changed'],
      ['#hidden', 'Some content is hidden'], ['#top', 'Comments'], ['#comments', 'Comments'], ['#notify', "You're not receiving notifications from this thread."]],
    keeps: [['#message', 'Star'], ['#description', 'My repositories'], ['a[href="/authored"]', 'authored']],
    extra: (dict) => assert.equal(flat(page.text('#title')), flat(`${dict.Commit}0123abc`))
  },
  {
    name: 'コミットの一覧', url: `${REPO}/commits/main`,
    body: '<h3 data-testid="commit-group-title" id="day">Commits on Dec 24, 2026</h3><h4><a id="commit" href="/octo-org/demo/commit/0123abc">Commit</a></h4><div class="CommitAttributionContainer__x"><span id="authored">authored</span></div><button id="outside">Commit</button><nav><a id="tab" href="/x">Downloads</a></nav>',
    checks: [['#day', 'Commits on {date}', { date: 'Dec 24, 2026' }], ['#authored', 'authored']], keeps: [['#commit', 'Commit'], ['#outside', 'Commit'], ['#tab', 'Downloads']]
  },
  {
    name: 'ブランチ・ファイル表示・タグ・リリース', url: `${REPO}/tags`,
    body: `<ul class="list-style-none f6"><li><div class="color-fg-muted"><span id="immutable"> Immutable <span class="sr-only">. This tag is bound to an immutable release and cannot be reused.</span></span></div></li>
      <li><a class="Link--muted" id="notes" href="/octo-org/demo/releases/tag/v1"><svg></svg> Notes </a></li><li><a class="Link--muted" id="downloads" href="/octo-org/demo/releases/tag/v1"> Downloads </a></li></ul><h2><a id="tag" href="/octo-org/demo/releases/tag/Notes">Notes</a></h2>
      <dialog id="delete_release_1_Star"><div class="Overlay-body"><div class="flash flash-error">This will delete the information for the tag <strong id="name">Star</strong> and cannot be undone.</div></div></dialog>`,
    checks: [['#notes', 'Notes'], ['#downloads', 'Downloads']], keeps: [['#tag', 'Notes'], ['#name', 'Star']],
    extra: (dict) => assert.equal(flat(page.text('#immutable')), flat(dict.Immutable + dict['. This tag is bound to an immutable release and cannot be reused.']))
  },
  {
    name: 'リリースの一覧の要約', url: `${REPO}/releases`,
    body: `<div class="d-flex flex-wrap color-fg-muted"><div><span id="immutable"> Immutable <span class="sr-only">release. Only release title and notes can be modified.</span></span></div></div>
      <div class="Box-footer"><div><div class="mt-2 color-fg-muted" id="people"> octocat, dependabot, and 2 other contributors </div></div></div>
      <div class="Box-footer"><div><div class="mt-2 color-fg-muted" id="three"> octocat, dependabot, and hubot </div></div></div><div class="Box-footer"><div><div class="mt-2 color-fg-muted" id="two"> octocat and hubot </div></div></div><h2 id="outside">Terms and conditions</h2>
      <div class="d-flex flex-wrap color-fg-muted"><div id="draft"><a href="/Star" id="author">Star</a> drafted this <relative-time>now</relative-time></div></div><dialog id="delete-release-1-dialog"><div class="flash flash-error"><strong id="name">Star</strong></div></dialog>`,
    checks: [['#people', '{user}, {user2}, and {count} other contributors', { user: 'octocat', user2: 'dependabot', count: 2 }],
      ['#three', '{user}, {user2}, and {user3}', { user: 'octocat', user2: 'dependabot', user3: 'hubot' }], ['#two', '{user} and {user2}', { user: 'octocat', user2: 'hubot' }]],
    keeps: [['#outside', 'Terms and conditions'], ['#name', 'Star'], ['#author', 'Star']],
    extra: (dict) => {
      assert.equal(flat(page.text('#immutable')), flat(dict.Immutable + dict['release. Only release title and notes can be modified.']));
      assert.equal(flat(page.text('#draft')), flat(`Star${dict['drafted this']}now`));
    }
  },
  {
    name: 'ファイル表示の行数', url: `${REPO}/blob/main/a.md`,
    body: '<div data-testid="blob-size"><span id="size">1,122 lines (77 loc) · 6.15 KB</span><span id="one">1 line (1 loc) · 6 Bytes</span></div><div class="markdown-body"><p id="body">Commit</p></div>', checks: [], keeps: [['#body', 'Commit']],
    extra: (dict) => {
      assert.equal(page.text('#size'), `${dict['{count} lines ({count2} loc)'].replace('{count}', '1,122').replace('{count2}', '77')} · 6.15 KB`);
      assert.equal(page.text('#one'), `${dict['1 line ({count} loc)'].replace('{count}', '1')} · 6 Bytes`);
    }
  },
  {
    name: 'PRのマージ済みの表示とレビュー', url: `${REPO}/pull/1`,
    body: `<div data-testid="for-you-item-subtext" id="merged"><span><a href="/in">in</a> merged<!-- --> in <a href="/octo-org/demo/commit/0123abc">0123abc</a> <relative-time>now</relative-time></span></div>
      <div data-testid="comment-header-left-side-items"><div><a href="/approved" id="user">approved</a><span class="HeaderMutedText__x" id="approved">approved<!-- --> </span></div><div><span class="HeaderMutedText__x" id="commented">commented</span></div></div><span class="helpText__x" id="close">Merging this pull request may close these issues.</span>`,
    checks: [['#close', 'Merging this pull request may close these issues.'], ['#commented', 'left a comment']], keeps: [['#user', 'approved']],
    extra: (dict) => {
      assert.equal(flat(page.text('#merged')), flat(`in${dict.merged}0123abcnow`));
      assert.equal(page.text('#approved').trim(), dict.approved);
    }
  },
  {
    name: 'イシューの一覧の案内', url: `${REPO}/issues`,
    body: `<div class="text-center rounded-2"><div class="col-8"><h2 id="want">👋 Want to contribute to <!-- -->octo-org/demo<!-- -->?</h2><span id="read"><span>If you have a bug or an idea, read the </span><a data-testid="contributing-guidelines" href="/octo-org/demo/blob/HEAD/CONTRIBUTING.md">contributing guidelines</a><span> before opening an issue. </span></span></div></div>
      <span class="issueMetadata__x"><span id="opened">opened </span></span><span id="outside">opened</span>`,
    checks: [['#want', '👋 Want to contribute to {owner}/{repo}?', { owner: 'octo-org', repo: 'demo' }]], keeps: [['#outside', 'opened']],
    extra: (dict) => {
      assert.equal(page.text('#opened').trim(), dict.opened);
      assert.equal(flat(page.text('#read')), flat(['If you have a bug or an idea, read the', 'contributing guidelines', 'before opening an issue.'].map((key) => dict[key]).join('')));
    }
  },
  {
    name: 'ディスカッションの非表示のコメント', url: `${REPO}/discussions/1`,
    body: `<div id="partial-discussion-header"><div class="color-fg-muted my-1" id="where"> <span><a href="/and">and</a></span> announced in <a href="/octo-org/demo/discussions/categories/team-general">General</a> </div></div>
      <summary><div><h3 class="timeline-comment-header-text"><div id="spam"> This comment was marked as spam. </div></h3><div class="Details-content--closed" id="show"><svg></svg>Show comment</div></div></summary>
      <button id="replies"><span>Show 3 previous replies</span></button><button id="items"> 35 hidden items </button><div class="discussion-sidebar-heading" id="category"> Category </div><span class="participation-more" id="others">and others</span>`,
    checks: [['#spam', 'This comment was marked as spam.'], ['#show', 'Show comment'], ['#replies', 'Show {count} previous replies', { count: 3 }], ['#items', '{count} hidden items', { count: 35 }], ['#category', 'Category'], ['#others', 'and others']],
    extra: (dict) => assert.equal(flat(page.text('#where')), flat(`and${dict['announced in']}General`))
  },
  {
    name: 'Organizationのディスカッション', url: `${GH}/orgs/octo-org/discussions/1`,
    body: `<span class="State" id="pinned"><svg></svg> Pinned </span><div class="discussion-sidebar-heading" id="labels"> Labels </div><h3 class="timeline-comment-header-text"><div id="topic"> This comment was marked as off-topic. </div></h3><div class="markdown-body"><p id="body">Labels</p></div>`,
    checks: [['#pinned', 'Pinned'], ['#labels', 'Labels'], ['#topic', 'This comment was marked as off-topic.']], keeps: [['#body', 'Labels']]
  },
  {
    name: 'PRのコミットの一覧', url: `${REPO}/pull/1/commits`,
    body: '<div class="CommitAttributionContainer__x"><a href="/committed" id="author">committed</a><span id="committed">committed</span></div>', checks: [['#committed', 'committed']], keeps: [['#author', 'committed']]
  },
  {
    name: 'Actionsの実行の一覧', url: `${REPO}/actions`,
    body: `<h3 id="runs">2500+ workflow runs</h3><h4><a href="/octo-org/demo/actions/runs/1"><span id="run">Scheduled</span></a></h4><div class="MainContent__x"><div><div class="d-flex flex-wrap"><strong id="workflow">Release</strong><span>#12:</span><span id="scheduled">Scheduled</span><span id="manual">Manually run</span></div>
      <div class="d-flex flex-wrap"><span id="sync">synchronize</span><span id="opened">opened</span><span id="by">by</span><a href="/labeled">labeled</a></div></div></div>`,
    checks: [['#runs', '{count}+ workflow runs', { count: 2500 }], ['#scheduled', 'Scheduled'], ['#manual', 'Manually run'], ['#sync', 'synchronize'], ['#opened', 'Opened'], ['#by', 'Run by']],
    keeps: [['#run', 'Scheduled'], ['#workflow', 'Release'], ['a[href="/labeled"]', 'labeled']]
  },
  {
    name: 'Actionsの実行の詳細', url: `${REPO}/actions/runs/12`,
    body: `<ul><li><a class="prc-ActionList-ActionListContent-x" href="/octo-org/demo/actions/runs/12"><span id="summary">Summary</span></a></li><li><a class="prc-ActionList-ActionListContent-x" href="/octo-org/demo/actions/runs/12/job/3"><span id="job">Summary</span></a></li></ul>
      <span class="mb-1 d-block text-small" id="via"> Triggered via schedule <relative-time>now</relative-time></span>`,
    checks: [['#summary', 'Summary']], keeps: [['#job', 'Summary']], extra: (dict) => assert.equal(flat(page.text('#via')), flat(`${dict['Triggered via schedule']}now`))
  },
  {
    name: 'セキュリティアドバイザリ', url: `${REPO}/security/advisories/GHSA-x`,
    body: `<h1 class="gh-header-title" id="name">Attack vector</h1><div class="TableObject-item" id="published"> <a href="/by">by</a> published <span>GHSA-x</span> <relative-time>now</relative-time></div><div class="d-flex"><span class="Label" id="low"> Low </span></div>
      <div class="d-flex flex-column mt-2"><h4 id="base">CVSS v3 base metrics</h4><div class="d-flex p-1" id="vector"> Attack vector <div id="network"> Network </div></div></div><div class="Overlay-body"><span class="text-small" id="simple">More severe for the least complex attacks.</span></div>
      <div class="d-flex flex-column mt-2"><h5 id="exploit">Exploitability Metrics</h5><div class="d-flex p-1"> Attack Requirements <span id="present">Present</span></div><div class="d-flex p-1"> User interaction <span id="active">Active</span></div></div>
      <div class="Overlay-body"><h5 id="dialog">Exploitability Metrics</h5><div><span class="text-small" id="term">Integrity:</span></div></div><div class="discussion-sidebar-item"><h3 id="cve">CVE ID</h3><div class="color-fg-muted" id="none"> No known CVE </div></div>`,
    checks: [['#low', 'Low'], ['#base', 'CVSS v3 base metrics'], ['#network', 'Network'], ['#simple', 'More severe for the least complex attacks.'],
      ['#exploit', 'Exploitability Metrics'], ['#present', 'Present'], ['#active', 'Active user interaction'], ['#cve', 'CVE ID'], ['#none', 'No known CVE']],
    keeps: [['#name', 'Attack vector'], ['#dialog', 'Exploitability Metrics'], ['#term', 'Integrity:']],
    extra: (dict) => {
      assert.equal(flat(page.text('#published')), flat(`by${dict.published}GHSA-xnow`));
      assert.equal(flat(page.text('#vector')), flat(dict['Attack vector'] + dict.Network));
    }
  },
  {
    name: 'プロフィール', url: `${GH}/octocat`,
    body: `<h1><span class="p-name" id="name">Pinned</span></h1><div class="user-profile-bio"><div id="bio">More</div></div><a class="Link--secondary" id="followers" href="https://github.com/octocat?tab=followers"><span>335k</span> followers</a>
      <h2 class="h4"><a class="Link--primary" id="achievements" href="/octocat?tab=achievements">Achievements</a></h2><h2 class="f4" id="pinned"> Pinned <span></span></h2>
      <div class="pinned-item-list-item"><a href="/octocat/Less"><span class="repo" id="repo">Less</span></a><span class="Label" id="public">Public</span><p class="pinned-item-desc" id="desc">More</p></div>
      <div class="js-yearly-contributions"><h2 class="f4" id="year"> 4,105
        contributions in the last year </h2><h2 class="f4" id="year2"> 58 contributions in 2025 </h2><h2 class="f4" id="year3"> 1 contribution in 2025 </h2><div class="pinned-item-list-item-content"><p class="pinned-item-desc color-fg-muted text-small" id="about-pinned"> Public </p></div><table><tr><td class="ContributionCalendar-label"><span class="sr-only">December</span><span id="month">Dec</span></td><td class="ContributionCalendar-label"><span id="day"> Mon </span></td></tr></table>
        <div class="float-left"><a id="learn" href="https://docs.github.com/x"> Learn how we count contributions</a></div><div class="float-right"><span id="less">Less</span><span id="more">More</span></div></div>
      <h3 class="f5" id="overview"> Activity overview </h3><div class="d-flex"><div class="wb-break-word" id="to"> Contributed to <a href="/octo-org/demo">octo-org/demo</a><span class="no-wrap" id="others"> and 6 other repositories </span></div></div>
      <div class="contribution-activity"><h2 class="f4" id="activity"> Contribution activity </h2><h3 class="h6"><span id="when">December <span>2026</span></span></h3>
        <details><summary><span class="color-fg-default" id="commits"> Created 324 commits in 1 repository </span></summary></details><details><summary><span class="color-fg-default" id="prs"> Opened 6 other pull requests in 4 repositories </span></summary></details>
        <a class="Link" id="link" href="/octo-org/Created">More</a><a class="Link color-fg-muted" id="count" href="/octo-org/demo/commits?author=octocat"> 324 commits </a>
        <h4 id="created"> Created a pull request in <a href="/octo-org/demo">octo-org/demo</a> that received 14 comments </h4></div><button id="show">Show more activity</button>`,
    checks: [['#achievements', 'Achievements'], ['#pinned', 'Pinned'], ['#public', 'Public'], ['#year', '{count} contributions in the last year', { count: '4,105' }], ['#year2', '{count} contributions in {count2}', { count: 58, count2: 2025 }], ['#year3', '1 contribution in {count}', { count: 2025 }],
      ['#month', 'Dec'], ['#day', 'Mon'], ['#learn', 'Learn how we count contributions'], ['#less', 'Less'], ['#more', 'More'], ['#overview', 'Activity overview'], ['#others', 'and {count} other repositories', { count: 6 }],
      ['#activity', 'Contribution activity'], ['#commits', 'Created {count} commits in 1 repository', { count: 324 }], ['#prs', 'Opened {count} other pull requests in {count2} repositories', { count: 6, count2: 4 }],
      ['#count', '{count} commits', { count: 324 }], ['#created', 'Created a pull request in <a>{owner}/{repo}</a> that received {count} comments', { owner: 'octo-org', repo: 'demo', count: 14 }], ['#show', 'Show more activity']],
    keeps: [['#about-pinned', 'Public'], ['#name', 'Pinned'], ['#bio', 'More'], ['#repo', 'Less'], ['#desc', 'More'], ['#link', 'More']],
    extra: (dict) => {
      assert.equal(flat(page.text('#followers')), flat(`335k${dict.followers}`));
      assert.equal(flat(page.text('#to')), flat(`${dict['Contributed to']}octo-org/demo${dict['and {count} other repositories'].replace('{count}', 6)}`));
      assert.equal(flat(page.text('#when')), flat(`${dict.December}2026`));
    }
  },
  {
    name: '組織のトップ', url: `${GH}/octo-org`,
    body: `<h1 class="h2" id="name">People</h1><a class="Link--primary no-wrap" id="followers" href="/orgs/octo-org/followers"><span>2k</span> followers</a><h3 class="f4" id="repos"> Repositories </h3>
      <div id="org-repositories"><a class="Link f4" id="repo" href="/octo-org/Public">Public</a><span class="Label" id="public"> Public </span><p id="desc">People</p><span class="color-fg-muted d-block" id="fork"> Forked from <a href="/a/b">a/b</a></span>
        <a class="no-wrap" id="help" href="/octo-org/demo/issues?q=x">(2 issues need help)</a><span class="no-wrap" id="updated"> Updated <relative-time>now</relative-time></span><div class="Box-footer"><a id="all" href="/orgs/octo-org/repositories">View all repositories</a></div></div>
      <a href="/orgs/octo-org/people"><h4 class="f4" id="people">People</h4></a><div class="mt-2"><a class="Link" id="view" href="/orgs/octo-org/people">View all</a></div><h4 class="f4" id="languages">Top languages</h4><h4 class="f4" id="topics">Most used topics</h4><a class="topic-tag" id="topic" href="/topics/people">People</a>`,
    checks: [['#repos', 'Repositories'], ['#public', 'Public'], ['#help', '({count} issues need help)', { count: 2 }], ['#all', 'View all repositories'], ['#people', 'People'], ['#view', 'View all'], ['#languages', 'Top languages'], ['#topics', 'Most used topics']],
    keeps: [['#name', 'People'], ['#repo', 'Public'], ['#desc', 'People'], ['#topic', 'People']],
    extra: (dict) => {
      assert.equal(flat(page.text('#followers')), flat(`2k${dict.followers}`));
      assert.equal(flat(page.text('#fork')), flat(`${dict['Forked from']}a/b`));
      assert.equal(flat(page.text('#updated')), flat(`${dict.Updated}now`));
    }
  },
  {
    name: 'ラベル一覧', url: `${REPO}/labels`,
    body: '<h2 class="sr-only"><span id="labels">12 labels</span></h2><h2><span id="one">1 label</span></h2>',
    checks: [['#labels', '{count} labels', { count: 12 }], ['#one', '1 label']]
  },
  {
    name: 'PRの変更ファイル', url: `${REPO}/pull/1/files`,
    body: `<div class="file-controls__x"><span id="viewed" class="ml-1 ProgressContainer__x"><span class="FilesCountText__x">0</span> / <span class="FilesCountText__x">53</span> <span class="ViewedText__x">viewed</span></span>
      <span id="files" class="sr-only">0 of 53 files viewed</span></div><div class="diff-file-header__x"><h3><a id="file" href="#diff-1">Releases</a></h3><div class="hide-on-mobile__x"><div>
      ${['9 additions &amp; 3 deletions', '9 additions &amp; 1 deletion', '1 addition &amp; 3 deletions', '1 addition &amp; 1 deletion'].map((text, i) => `<span id="lines${i}" class="sr-only">Lines changed: ${text}</span>`).join('')}</div></div></div>
      <button id="up" aria-label="Expand file up from line 54"></button><button id="down" aria-label="Expand file down from line 78"></button><button id="range" aria-label="Expand file from line 64 to line 68"></button>`,
    checks: [['#viewed', '<span>{count}</span> / <span>{count2}</span> <span>viewed</span>', { count: 0, count2: 53 }], ['#files', '{count} of {count2} files viewed', { count: 0, count2: 53 }],
      ['#lines0', 'Lines changed: {count} additions & {count2} deletions', { count: 9, count2: 3 }], ['#lines1', 'Lines changed: {count} additions & 1 deletion', { count: 9 }],
      ['#lines2', 'Lines changed: 1 addition & {count} deletions', { count: 3 }], ['#lines3', 'Lines changed: 1 addition & 1 deletion']],
    aria: [['#up', 'Expand file up from line {count}', { count: 54 }], ['#down', 'Expand file down from line {count}', { count: 78 }],
      ['#range', 'Expand file from line {count} to line {count2}', { count: 64, count2: 68 }]],
    keeps: [['#file', 'Releases']]
  },
  {
    name: 'リリース一覧', url: `${REPO}/releases`,
    body: `<div class="js-reactions-container"><button><span id="reactions">28 reactions</span></button><button><span id="reaction">1 reaction</span></button><div id="people" class="color-fg-muted">45 people reacted</div></div>
      <div class="js-reactions-container"><div id="person" class="color-fg-muted">1 person reacted</div></div>`,
    checks: [['#reactions', '{count} reactions', { count: 28 }], ['#reaction', '1 reaction'], ['#people', '{count} people reacted', { count: 45 }], ['#person', '1 person reacted']]
  },
  {
    name: '依存元', url: `${REPO}/network/dependents`,
    body: '<div id="dependents"><p role="status">Repositories that depend on <strong id="package">Package</strong></p></div>',
    extra: (dict) => assert.equal(page.text('p').replace(/\s+/g, ' ').trim(), `${dict['Repositories that depend on']} Package`),
    keeps: [['#package', 'Package']]
  },
  {
    name: 'Securityの概要', url: `${REPO}/security`,
    body: '<div id="repo-content-pjax-container"><div id="more" class="color-fg-muted text-small"><svg></svg> Learn more about advisories related to <strong>octo-org/demo</strong> in the <a href="/advisories">GitHub Advisory Database</a> </div></div>',
    checks: [['#more', 'Learn more about advisories related to <strong>{owner}/{repo}</strong> in the <a>GitHub Advisory Database</a>', NWO]]
  },
  {
    name: 'ディスカッション一覧', url: `${REPO}/discussions`,
    body: `<nav><a href="/x"><span id="all">All discussions</span></a></nav><h2 class="sr-only" id="pinned">Pinned Discussions</h2><label class="sr-only" id="search"> Search all discussions </label>
      <div class="PageHeader-LeadingAction-x"><span class="prc-TooltipV2-Tooltip-x" id="open">Open Discussion categories</span></div><span class="Content__x"><span class="prc-TooltipV2-Tooltip-x" id="manage">Manage categories</span></span>
      <div aria-label="Discussion categories"></div><button id="vote" aria-label="Upvote: 12">12</button><a id="participant" aria-label="Release (participant)" href="/Release"></a>
      ${['Open', 'Closed', 'Locked', 'Unlocked', 'Answered', 'Unanswered', 'Verified', 'All'].map((state) => `<button id="filter${state}"><span class="Button-label">Filter: ${state}</span></button>`).join('')}
      <div class="SelectPanel-emptyPanel"><h2 id="none">No labels found. Sorry about that.</h2></div><div class="Overlay-footer"><p id="exclude">Use <kbd>⌥</kbd> + <kbd>click/return</kbd> to exclude labels.</p></div>
      <div class="blankslate"><h3 id="empty">There are no matching discussions.</h3><p id="help">You can open a <a href="/x">new discussion</a> to ask questions about this repository or get help.</p></div>
      ${['started', 'asked', 'announced'].map((verb) => `<h3><a class="markdown-title" id="title${verb}" href="/octocat/Star/discussions/1">Release</a></h3><div class="text-small color-fg-muted mt-1" id="${verb}">
        <a id="author${verb}" aria-label="Release (author)" href="/Release">Release</a> ${verb} <relative-time datetime="2026-01-01T00:00:00Z"></relative-time> <span class="in"> in </span> <a class="category" aria-label="Tips (category)" href="/octocat/Star/discussions/categories/tips">Tips</a>
        <a class="standard" aria-label="Ideas (category)" href="/octocat/Star/discussions/categories/ideas">Ideas</a>
        <span class="text-bold"><span class="closed"> · Closed </span><span class="answered"> · Answered </span><span class="unanswered"> · Unanswered </span></span></div>`).join('')}
      <h3 id="word1">started</h3><h3 id="word2">in</h3><h3 id="word3">by</h3>`,
    checks: [['#all', 'All discussions'], ['#pinned', 'Pinned Discussions'], ['#search', 'Search all discussions'], ['#open', 'Open Discussion categories'], ['#manage', 'Manage categories'],
      ...['Open', 'Closed', 'Locked', 'Unlocked', 'Answered', 'Unanswered', 'Verified', 'All'].map((state) => [`#filter${state}`, `Filter: ${state}`]),
      ['#none', 'No labels found. Sorry about that.'], ['#exclude', 'Use <kbd>{key}</kbd> + <kbd>click/return</kbd> to exclude labels.', { key: '⌥' }], ['#empty', 'There are no matching discussions.'],
      ['#help', 'You can open a <a>new discussion</a> to ask questions about this repository or get help.'],
      ...['started', 'asked', 'announced'].flatMap((verb) => [[`#${verb} .in`, 'Category:'], [`#${verb} .standard`, 'Ideas'], [`#${verb} .closed`, '· Closed'], [`#${verb} .answered`, '· Answered'], [`#${verb} .unanswered`, '· Unanswered']])],
    aria: [['#vote', 'Upvote: {count}', { count: 12 }], ['[aria-label]:empty', 'Discussion categories'], ['#participant', '{user} (participant)', { user: 'Release' }],
      ['#authorasked', '{user} (author)', { user: 'Release' }], ['#asked .standard', '{category} (category)', { category: 'Ideas' }]],
    keeps: [...['started', 'asked', 'announced'].flatMap((verb) => [[`#title${verb}`, 'Release'], [`#author${verb}`, 'Release'], [`#${verb} .category`, 'Tips']]), ['#word1', 'started'], ['#word2', 'in'], ['#word3', 'by']],
    extra: (dict) => {
      for (const verb of ['started', 'asked', 'announced']) {
        assert.equal(page.document.querySelector(`#author${verb}`).nextSibling.nodeValue.trim(), dict[verb]);
      }
    }
  },
  {
    name: 'イシュー一覧の各行', url: `${REPO}/issues`,
    body: `<div class="container__x"><span>demo#1</span><span> · <button id="author1" class="filterLink__x" data-testid="author-filter-link" data-hovercard-type="user"><span id="by1">Filter by author </span>Release</button> <span id="opened">opened</span> <relative-time></relative-time></span></div>
      <div class="container__x"><span>demo#2</span><span> · <span id="by">by </span><button id="author2" data-testid="author-filter-link" data-hovercard-type="user">Release</button> <span id="closed">was closed</span> <relative-time></relative-time></span><span id="duplicate" data-testid="state-reason"> · Duplicate</span></div>
      <div class="container__x"><span> · <button data-testid="author-filter-link">octocat</button> <relative-time></relative-time></span><span id="planned" data-testid="state-reason"> · Not planned</span></div>
      <h3 id="word">was closed</h3><h3 id="word2">opened</h3>`,
    checks: [['#by1', 'Filter by author'], ['#opened', 'opened'], ['#by', 'by'], ['#closed', 'was closed'], ['#duplicate', '· Duplicate'], ['#planned', '· Not planned']],
    keeps: [['#author2', 'Release'], ['#word', 'was closed'], ['#word2', 'opened']],
    extra: () => assert.equal(page.document.querySelector('#author1').lastChild.nodeValue, 'Release')
  },
  {
    name: 'PR一覧の各行', url: `${REPO}/pulls`,
    body: `<li id="_r_a_-list-view-node-_r_j_" class="listItem__x" aria-label="Releases"><span data-testid="timestamp-container"><span>·</span><span id="by">by </span><a id="author" class="filterLink__x" data-testid="author-filter-link" href="?q=x">Release</a><span id="merged"> was merged </span><relative-time></relative-time></span>
      <span class="taskListProgress__x"><span>·</span><span id="tasks">2 of 6 tasks</span><span id="task">0 of 1 task</span></span></li>`,
    checks: [['#by', 'by'], ['#merged', 'was merged'], ['#tasks', '{count} of {count2} tasks', { count: 2, count2: 6 }], ['#task', '{count} of 1 task', { count: 0 }]],
    keeps: [['#author', 'Release']],
    // 行のaria-labelは「<タイトル>. More information available below.」。タイトルはユーザーが書いたもの
    extra: () => assert.equal(page.document.querySelector('li').getAttribute('aria-label'), 'Releases')
  },
  {
    name: 'Organizationのリポジトリ一覧', url: `${GH}/orgs/octo-org/repositories`,
    body: `<h2><span id="count">7 repositories</span></h2><h2><span id="single">1 repository</span></h2><div class="ReposListContainer__x"><li><h4><a id="name" href="/octo-org/Releases">Releases</a></h4><div class="LabelsContainer__x">
      ${['fork', 'star', 'issue', 'pull request'].map((kind, i) => tooltip(`many${i}`, `2 ${kind}s in octo-org/demo`) + tooltip(`one${i}`, `1 ${kind} in octo-org/demo`)).join('')}</div></li></div>`,
    checks: [['#count', '{count} repositories', { count: 7 }], ['#single', '1 repository'],
      ...['fork', 'star', 'issue', 'pull request'].flatMap((kind, i) => [[`#many${i}`, `{count} ${kind}s in {owner}/{repo}`, { ...NWO, count: 2 }], [`#one${i}`, `1 ${kind} in {owner}/{repo}`, NWO]])],
    keeps: [['#name', 'Releases']]
  },
  {
    name: 'Organizationのチーム一覧', url: `${GH}/orgs/octo-org/teams`,
    body: `<ul><li class="js-team-row"><a id="name" href="/orgs/octo-org/teams/releases">Releases</a><div class="team-buttons"><a id="members" class="Link--secondary" href="/orgs/octo-org/teams/releases/members">2 members</a>
      <a id="member" class="Link--secondary" href="/orgs/octo-org/teams/releases/members">1 member</a><a id="roles" class="Link--secondary" href="/x">0 roles</a><a id="role" href="/x">1 role</a>
      <span class="d-none d-sm-inline"><span id="teams" class="mr-2"> 0 teams </span><span id="team" class="mr-2"> 1 team </span></span></div></li></ul>`,
    checks: [['#members', '{count} members', { count: 2 }], ['#member', '1 member'], ['#roles', '{count} roles', { count: 0 }], ['#role', '1 role'], ['#teams', '{count} teams', { count: 0 }], ['#team', '1 team']],
    keeps: [['#name', 'Releases']]
  },
  {
    name: 'プロフィール', url: `${GH}/octocat`,
    body: `<h1><span id="name">Releases</span></h1><div id="bio">followers</div><div><a id="followers" href="${GH}/octocat?tab=followers"><svg></svg> <span class="text-bold">3</span> followers </a> · <a id="following" href="${GH}/octocat?tab=following"> <span class="text-bold">4</span> following </a></div>`,
    checks: [['#followers', '<span>{count}</span> followers', { count: 3 }], ['#following', '<span>{count}</span> following', { count: 4 }]],
    keeps: [['#name', 'Releases'], ['#bio', 'followers']]
  },
  {
    name: '個人のリポジトリ設定', url: `${GH}/settings/repositories`,
    body: `<a id="many" href="/x">2 collaborators</a><a id="one" href="/x">1 collaborator</a><details-dialog id="dialog" aria-label="Are you sure you want to leave octo-org/demo?"><h3 id="title">Are you sure you want to leave octo-org/demo?</h3>
      <div id="lose" class="flash"> You will lose push and pull access. </div><ul><li id="commits">Your commits won’t be lost</li><li id="view">You will not be able to view this repository anymore</li>
      <li id="ask"> You can always ask <strong>octo-org</strong> for access again </li></ul><button id="leave"> I understand, leave this repository </button></details-dialog>`,
    checks: [['#many', '{count} collaborators', { count: 2 }], ['#one', '1 collaborator'], ['#title', 'Are you sure you want to leave {owner}/{repo}?', NWO], ['#lose', 'You will lose push and pull access.'],
      ['#commits', 'Your commits won’t be lost'], ['#view', 'You will not be able to view this repository anymore'],
      ['#ask', 'You can always ask <strong>{owner}</strong> for access again', NWO], ['#leave', 'I understand, leave this repository']],
    aria: [['#dialog', 'Are you sure you want to leave {owner}/{repo}?', NWO]]
  },
  {
    name: '認可済みのアプリ', url: `${GH}/settings/applications`,
    body: ['week', '3 weeks', 'month', '8 months'].map((time, i) => `<div class="js-revoke-item"><p id="used${i}" class="text-small color-fg-muted"> ${LAST_USED} ${time} · Owned by <a id="owner${i}" href="/x">Releases</a> </p></div>`).join('') +
      '<div class="js-revoke-item"><p id="never" class="text-small color-fg-muted"> Never used · Owned by <a href="/x">github</a> </p></div>',
    extra: (dict) => {
      for (const [i, [key, count]] of [['week'], ['{count} weeks', 3], ['month'], ['{count} months', 8]].entries()) {
        assert.equal(flat(page.text(`#used${i}`)), flat(`${fill(dict[`${LAST_USED} ${key} · Owned by`], { count })} Releases`));
      }
      assert.equal(flat(page.text('#never')), flat(`${dict['Never used · Owned by']} github`));
    },
    keeps: [['#owner0', 'Releases']]
  },
  {
    name: 'トークンの一覧', url: `${GH}/settings/personal-access-tokens`,
    body: ['week', '3 weeks', 'month', '8 months'].map((time, i) => `<div class="js-revoke-item"><span id="used${i}" class="text-small color-fg-muted mr-1"> ${LAST_USED} ${time} • </span></div>`).join(''),
    checks: [['week'], ['{count} weeks', { count: 3 }], ['month'], ['{count} months', { count: 8 }]].map(([key, values], i) => [`#used${i}`, `${LAST_USED} ${key} •`, values])
  },
  {
    name: 'スポンサーのダッシュボードの概要', url: `${GH}/sponsors/octocat/dashboard`,
    body: `<ol><li class="breadcrumb-item"><a class="Link" id="accounts" href="/x">GitHub Sponsors accounts</a></li><li class="breadcrumb-item breadcrumb-item-selected"><a class="Link" id="crumb" href="/x">Release</a></li></ol>
      <h2 class="f4 Truncate-text" id="account">Release</h2><h3 id="type">User account</h3><summary role="button" id="menu"> Sponsors dashboard menu <div></div> </summary>
      <div class="color-fg-muted text-small text-uppercase" id="total">Total Sponsors</div><div class="text-uppercase" id="income">Monthly Estimated Income</div><a href="/x" id="all">View all →</a>
      <p id="probation"> Payouts to newly approved GitHub Sponsors accounts have a probation period of up to 90 days. Read more about payouts in the <a href="/x">GitHub Sponsors Additional Terms</a>. </p>
      <p class="Banner-title" id="live"> Your profile is live at <a href="https://github.com/sponsors/octocat">https://github.com/sponsors/octocat</a> </p>
      <details class="sponsors-foldable-details"><div class="Box-row d-flex"><div><div class="text-bold mb-1" id="enable">Enable the sponsor button</div>
        <p id="button"> <span id="b1">The sponsor button is now live on</span> <a href="/octocat">@octocat</a><span id="b2">’s user profile! You can also customize the sponsor button on all</span> <a href="/octocat">@octocat</a><span id="b3">’s repositories by</span> <a id="edit" href="/octo-org/.github/edit/main/FUNDING.yml">editing the <code>.github/FUNDING.yml</code> file in octo-org/.github</a>. </p>
        <div class="text-mono color-fg-muted text-small" id="preview"> Preview </div></div></div>
        <div class="Box-row d-flex"><div class="flex-auto" id="fill"> Fill out your <a href="/x">profile details</a> </div></div>
        <div class="Box-row d-flex"><div class="flex-auto" id="confirm"> Confirm your <button id="identity"><span>identity</span></button> <dialog-helper><h1 id="who"> Confirm Your Identity </h1><span class="FormControl-caption" id="required"> Required for certain countries </span></dialog-helper> </div></div>
        <div class="d-flex"><div class="flex-auto" id="stripe"> Create a <a href="/x"> Stripe Connect account <svg></svg> </a> </div></div><div class="d-flex"><div class="flex-auto" id="publish"> Publish your GitHub Sponsors profile </div></div></details>`,
    checks: [['#accounts', 'GitHub Sponsors accounts'], ['#type', 'User account'], ['#menu', 'Sponsors dashboard menu'], ['#total', 'Total Sponsors'], ['#income', 'Monthly Estimated Income'], ['#all', 'View all →'],
      ['#probation', 'Payouts to newly approved GitHub Sponsors accounts have a probation period of up to {count} days. Read more about payouts in the <a>GitHub Sponsors Additional Terms</a>.', { count: 90 }],
      ['#live', 'Your profile is live at <a>https://github.com/sponsors/{user}</a>', { user: 'octocat' }], ['#enable', 'Enable the sponsor button'], ['#b1', 'The sponsor button is now live on'],
      ['#b2', '’s user profile! You can also customize the sponsor button on all'], ['#b3', '’s repositories by'], ['#preview', 'Preview'], ['#fill', 'Fill out your <a>profile details</a>'],
      ['#identity', 'identity'], ['#who', 'Confirm Your Identity'], ['#required', 'Required for certain countries'], ['#stripe', 'Create a <a>Stripe Connect account</a>'], ['#publish', 'Publish your GitHub Sponsors profile']],
    keeps: [['#crumb', 'Release'], ['#account', 'Release'], ['#edit code', '.github/FUNDING.yml']],
    extra: (dict) => {
      const edit = page.document.querySelector('#edit');
      assert.deepEqual([edit.firstChild, edit.lastChild].map((node) => node.nodeValue.trim()), [dict['editing the'], dict['file in {owner}/.github'].replace('{owner}', 'octo-org')]);
      assert.equal(page.document.querySelector('#confirm').firstChild.nodeValue.trim(), dict['Confirm your']);
    }
  },
  {
    name: 'スポンサーのプロフィールの詳細', url: `${GH}/sponsors/octocat/dashboard/profile`,
    body: `<h3 id="work">Featured work <span>(optional)</span></h3><div class="Overlay-body"><div class="flash flash-error" id="limit"> Please select 6 or fewer repositories </div></div>
      <div class="Overlay-footer"><span role="status" id="added"> 5 out of 6 repos added </span></div><tool-tip role="tooltip" id="tip">Heading</tool-tip>
      <dialog id="edit-featured-sponsorships-dialog"><h1 id="title"> Add up to 10 funders to your GitHub Sponsors profile </h1><label id="search">Search @octocat sponsors:</label><div class="auto-search-group"><input placeholder="Search by username" id="find"><span><span class="sr-only" id="loading">Loading</span></span></div><div class="ActionList-sectionDivider"><h3 id="others"> Other sponsors </h3></div>
        <ul><li class="ActionListItem"><button><span class="ActionListItem-label" id="sponsor"> Release </span></button></li></ul><div class="Overlay-footer"><span id="remaining">9 remaining</span></div><button id="save"><span>Save</span></button></dialog>
      <label class="d-flex"><div id="opt"> Optional: Opt-in to get featured on <a href="/x">github.com/sponsors</a> <p id="why"> If we choose to feature you, we'll show your avatar and short bio on the Sponsors page—another way for potential sponsors to find you! </p></div></label>`,
    checks: [['#limit', 'Please select {count} or fewer repositories', { count: 6 }], ['#added', '{count} out of {count2} repos added', { count: 5, count2: 6 }], ['#tip', 'Heading'],
      ['#title', 'Add up to {count} funders to your GitHub Sponsors profile', { count: 10 }], ['#search', 'Search @{user} sponsors:', { user: 'octocat' }], ['#others', 'Other sponsors'], ['#remaining', '{count} remaining', { count: 9 }], ['#save', 'Save'], ['#loading', 'Loading'],
      ['#why', "If we choose to feature you, we'll show your avatar and short bio on the Sponsors page—another way for potential sponsors to find you!"]],
    keeps: [['#sponsor', 'Release']],
    extra: (dict) => {
      assert.equal(page.document.querySelector('#find').placeholder, dict['Search by username']);
      assert.equal(page.document.querySelector('#work').firstChild.nodeValue.trim(), dict['Featured work']);
      assert.equal(page.document.querySelector('#opt').firstChild.nodeValue.trim(), dict['Optional: Opt-in to get featured on']);
    }
  },
  {
    name: 'スポンサーの目標', url: `${GH}/sponsors/octocat/dashboard/goals`,
    body: `<div class="tmp-mb-3"><a class="btn" id="set" href="/x">Set a goal</a><span class="color-fg-muted" id="one"> You can set <strong>1</strong> goal at a time. If you reach your goal, you'll be able to set a new one. </span></div>
      <details><summary role="button" id="ideas"> <svg></svg> Need ideas? </summary><div class="tmp-my-3" id="examples"> Here are examples of goals to start with on your Sponsors profile. When starting, it can be helpful to have a smaller goal, such as reaching 10 sponsors or $50 a month. </div>
        <label id="g1">@snowtocat's goal is to have 10 sponsors</label><p id="q1"> It would mean the world to me if I had 10 sponsors. 💖 </p><label id="g2">@dinocat's goal is to earn $5,000 per month</label></details>`,
    checks: [['#set', 'Set a goal'], ['#one', "You can set <strong>1</strong> goal at a time. If you reach your goal, you'll be able to set a new one."], ['#ideas', 'Need ideas?'],
      ['#examples', 'Here are examples of goals to start with on your Sponsors profile. When starting, it can be helpful to have a smaller goal, such as reaching {count} sponsors or ${count2} a month.', { count: 10, count2: 50 }],
      ['#g1', "@{user}'s goal is to have {count} sponsors", { user: 'snowtocat', count: 10 }], ['#q1', 'It would mean the world to me if I had {count} sponsors. 💖', { count: 10 }], ['#g2', "@{user}'s goal is to earn ${count} per month", { user: 'dinocat', count: '5,000' }]]
  },
  {
    name: 'スポンサーティア', url: `${GH}/sponsors/octocat/dashboard/tiers`,
    body: `<div class="container-md"><ul class="mt-2"><li id="total"> You can have a total of <strong>10</strong> published monthly tiers and <strong>10</strong> published one-time tiers. </li><li id="max">The maximum tier amount is <strong>$12,000</strong>.</li></ul>
      <h4 id="tier">$5 a month</h4><span class="Label" id="draft">Draft</span><a class="Link--inTextBlock" id="none" href="/x" aria-label="0 sponsors for $5 a month">0 sponsors</a><nav id="tabs" aria-label="Tier frequency"></nav><a id="embed" href="/x" aria-label="Sponsor @octocat"></a>
      <h2 id="empty">You haven't published any one-time tiers yet</h2><p class="blankslate-description" id="publish">When you publish tiers, they will be visible on your GitHub Sponsors profile.</p><a class="Link--inTextBlock" id="single" href="/x">1 sponsor</a><div class="markdown-body" id="reward"><p>Release</p></div>
      <div class="tmp-pt-4 color-fg-muted" id="left"> You have 0 published tiers and 1 draft tier. You can publish up to <strong>10</strong> more monthly tiers. </div><div class="color-fg-muted" id="left2"> You have 2 published tiers and 3 draft tiers. You can publish up to <strong>1</strong> more one-time tier. </div></div>
      <div class="border"><div class="h4 tmp-mb-3"> <g-emoji>🎉</g-emoji> <strong id="heading">Recognition</strong> </div><div class="d-flex"><div class="markdown-body"><p>x</p></div><div class="no-wrap" id="price"> $1,000 one time </div></div></div>`,
    checks: [['#total', 'You can have a total of <strong>{count}</strong> published monthly tiers and <strong>{count2}</strong> published one-time tiers.', { count: 10, count2: 10 }], ['#max', 'The maximum tier amount is <strong>${count}</strong>.', { count: '12,000' }],
      ['#tier', '${count} a month', { count: 5 }], ['#draft', 'Draft'], ['#none', '{count} sponsors', { count: 0 }], ['#single', '1 sponsor'],
      ['#left', 'You have {count} published tiers and 1 draft tier. You can publish up to <strong>{count2}</strong> more monthly tiers.', { count: 0, count2: 10 }],
      ['#left2', 'You have {count} published tiers and {count2} draft tiers. You can publish up to <strong>1</strong> more one-time tier.', { count: 2, count2: 3 }], ['#empty', "You haven't published any one-time tiers yet"], ['#publish', 'When you publish tiers, they will be visible on your GitHub Sponsors profile.'], ['#heading', 'Recognition'], ['#price', '${count} one time', { count: '1,000' }]],
    aria: [['#none', '{count} sponsors for ${count2} a month', { count: 0, count2: 5 }], ['#tabs', 'Tier frequency'], ['#embed', 'Sponsor @{user}', { user: 'octocat' }]], keeps: [['#reward', 'Release']]
  },
  {
    name: 'スポンサー一覧', url: `${GH}/sponsors/octocat/dashboard/your_sponsors`,
    body: `<nav><a href="/x" id="active">Active sponsors</a><a href="/x" id="feed">Activity feed</a></nav><button><span id="filter">Filter: <!-- -->All sponsors (1 sponsor)</span></button><ul role="menu"><li role="menuitemradio" id="tier">$6 one time (12 sponsors)</li></ul>
      <table><tr><th class="sponsor-cell sponsor-header-cell" id="amount">Amount</th><th class="sponsor-header-cell" id="start">Start</th></tr><tr><td class="sponsor-cell"><a class="Link" href="/x"><span id="name">Release</span></a></td><td class="sponsor-cell"><span id="once"> One time </span><span id="custom"> (custom) </span></td></tr></table>
      <div class="Overlay-body"><form><p id="mail"> We'll start the export process and email you at <strong>octocat@example.com</strong> with the export attached when it's done. Update your <a href="/x">contact email settings</a> to change where the file is sent. </p></form></div><select aria-label="sponsorships export year"><option value="2026">2026</option></select>`,
    checks: [['#active', 'Active sponsors'], ['#feed', 'Activity feed'], ['#tier', '${count} one time ({count2} sponsors)', { count: 6, count2: 12 }], ['#amount', 'Amount'], ['#start', 'Start'], ['#once', 'One time'], ['#custom', '(custom)'],
      ['#mail', "We'll start the export process and email you at <strong>{email}</strong> with the export attached when it's done. Update your <a>contact email settings</a> to change where the file is sent.", { email: 'octocat@example.com' }]],
    aria: [['select', 'sponsorships export year']], keeps: [['#name', 'Release']],
    extra: (dict) => assert.equal(flat(page.text('#filter')), flat(dict['Filter:'] + dict['All sponsors (1 sponsor)']))
  },
  {
    name: 'スポンサーのアクティビティ', url: `${GH}/sponsors/octocat/dashboard/activity`,
    body: `<div class="tmp-mx-4"><div class="d-flex"><details><summary role="button"><i>Period:</i> <span id="period">All-time</span></summary><div role="listbox"><a role="option" id="option">All-time</a></div></details><span class="ml-2 color-fg-muted" id="range"> Dec 17, 2026 to Dec 24, 2026 </span><span><tool-tip id="note">Note: activity is not retroactive and is only available from December 2019</tool-tip></span></div>
      <div class="TimelineItem"><div class="TimelineItem-body color-fg-muted" id="row"> <a href="/x"></a> <a id="name" href="/Release">Release</a> sponsored you for <span>$6</span> <a class="Link--inTextBlock Link" id="once" href="/x">one-time</a> <relative-time></relative-time> </div></div></div>`,
    checks: [['#period', 'All-time'], ['#option', 'All-time'], ['#range', '{date} to {date2}', { date: 'Dec 17, 2026', date2: 'Dec 24, 2026' }], ['#note', 'Note: activity is not retroactive and is only available from December 2019'], ['#once', 'one-time']],
    keeps: [['#name', 'Release']],
    extra: (dict) => assert.equal(page.document.querySelector('#name').nextSibling.nodeValue.trim(), dict['sponsored you for'])
  },
  {
    name: 'スポンサーのWebhookと設定', url: `${GH}/sponsors/octocat/dashboard/settings`,
    body: `<h3 id="hooks">You haven't created any webhooks yet</h3><p id="post"> Webhooks can allow notifications to external services when certain events happen. When you receive new sponsors OR existing sponsors make changes to their sponsorships, you'll receive a <code>POST</code> request to each of the URLs you provide. </p>
      <p class="note" id="patreon"> Connect a Patreon account for <strong>@octocat</strong> to give credit on GitHub to those sponsoring the linked Patreon account via Patreon. </p><span class="text-bold d-block" id="stripe">Stripe Connect accounts</span><span class="Label" id="state">Active</span>
      <div class="Overlay-body"><p id="only"> You can't delete @octocat's only active Stripe Connect account. </p></div><a id="edit" href="/x">Edit in Stripe Connect account settings <svg></svg></a><button id="unpublish"><span>Unpublish profile</span></button><a id="bank" href="/x"> Edit your bank information <svg></svg> </a>
      <p id="disable"> To disable your GitHub Sponsors account entirely, please <a href="/x">contact support</a>. </p>`,
    checks: [['#hooks', "You haven't created any webhooks yet"], ['#post', "Webhooks can allow notifications to external services when certain events happen. When you receive new sponsors OR existing sponsors make changes to their sponsorships, you'll receive a <code>POST</code> request to each of the URLs you provide."],
      ['#patreon', 'Connect a Patreon account for <strong>@{user}</strong> to give credit on GitHub to those sponsoring the linked Patreon account via Patreon.', { user: 'octocat' }], ['#stripe', 'Stripe Connect accounts'], ['#state', 'Active'],
      ['#only', "You can't delete @{user}'s only active Stripe Connect account.", { user: 'octocat' }], ['#edit', 'Edit in Stripe Connect account settings'], ['#unpublish', 'Unpublish profile'], ['#bank', 'Edit your bank information'],
      ['#disable', 'To disable your GitHub Sponsors account entirely, please <a>contact support</a>.']]
  },
  {
    name: 'スポンサーのダッシュボード以外にある、同じ文字の名前', url: `${REPO}`,
    body: `<div role="menu"><a role="menuitemradio" id="w0">identity</a><a role="menuitemradio" id="w1">Select</a><a role="menuitemradio" id="w2">Amount</a><a role="menuitemradio" id="w3">Start</a><a role="menuitemradio" id="w4">One time</a><a role="menuitemradio" id="w5">one-time</a><a role="menuitemradio" id="w6">(custom)</a><a role="menuitemradio" id="w7">Recognition</a><a role="menuitemradio" id="w8">Project work</a><a role="menuitemradio" id="w9">All-time</a></div>`,
    checks: [], keeps: [['#w0', 'identity'], ['#w1', 'Select'], ['#w2', 'Amount'], ['#w3', 'Start'], ['#w4', 'One time'], ['#w5', 'one-time'], ['#w6', '(custom)'], ['#w7', 'Recognition'], ['#w8', 'Project work'], ['#w9', 'All-time']]
  },
  {
    name: 'PRの状態のカード（CIの実行中・失敗）', url: `${REPO}/pull/1`,
    body: `<div class="CondensedForYouContainer__x"><ul><li><div id="counts" data-testid="for-you-item-subtext">3 in progress, 1 queued, 1 successful checks.</div><div id="expected" data-testid="for-you-item-subtext">1 expected check.</div><div id="expected2" data-testid="for-you-item-subtext">1 queued, 2 expected checks.</div><div id="counts2" data-testid="for-you-item-subtext">1,234 skipped, 1 frobnicated checks.</div><span role="tooltip" id="blocked">Merging is blocked due to pending merge requirements</span></li></ul><span id="outside">3 in progress, 1 queued, 1 successful checks.</span><div class="MiniStatusGrid___x"><section aria-label="Merge status" class="MiniStatusWrapper__x"><section class="MiniStatus__x" data-testid="mini-status">
        <button><span id="toggle">Collapse comments</span></button><button aria-label="1 failing. Expand checks" id="failing">1 failing</button>
        <div data-testid="multicolor-progress"><span class="sr-only" id="total" aria-label="15 of 16 checks successful or skipped. 8 successful checks, 7 skipped checks, 1 optional failing check"></span><span aria-label="x"><span id="bar">8 successful checks</span></span></div>
        <button id="pending">2 workflow approvals pending, 3 required pending</button><p class="sr-only" id="blocking">1 unresolved comment</p><span id="unknown">3 pending, 2 frobnicated</span></section></section>
      <section class="StatusDrawer__x"><div class="checksContainer__x"><button aria-label="Collapse 1 in progress check group" id="group"><span id="head">1 in progress check</span></button><h3 class="sr-only" id="list">in progress checks</h3>
        <ul aria-label="in progress checks"><li aria-label="Test in progress"><div><h4><a id="linked" href="/octo-org/demo/actions/runs/1/job/2"><span>Test</span></a></h4><span class="titleDescription__x"><span id="started">Started </span><relative-time>now</relative-time> <span id="about">— This check has started...</span></span></div></li>
        <li aria-label="Queued queued"><div><h4><span id="plain">Queued</span></h4><span class="titleDescription__x"><span id="queued">Queued</span><span id="waiting">— Waiting for status to be reported</span><span id="waiting2">— Waiting to run this check...</span></span></div></li>
        <li aria-label="x"><h4><span id="named">Release</span></h4><span class="titleDescription__x"><span id="success">Successful in 45s</span><span id="success2">Failing after 12m</span><span id="app">— Release</span><span id="combined">3 pending, Release</span></span></li></ul></div>
        <div class="ScrollRegion__x"><h3><button>1<span id="other">other unresolved</span></button></h3><ul><li><a href="/octo-org/demo/pull/1#discussion_r1"><span>Copilot</span><span id="excerpt">Approved</span></a></li></ul></div>
        <ul><li class="reviewerRow__x"><a href="/Release"><span id="reviewer">Release</span></a><span id="review">approved</span><span class="indicators__x"><span id="note">octocat approved these changes</span><span id="bot">github-actions[bot] left review comments</span><span id="notbot">github-actions[app] left review comments</span><span id="owner">octocat is a code owner</span></span></li></ul></section>
      <div class="BlockedSectionMessage__x"><div id="push">You're not authorized to push to this branch. Visit <a href="https://docs.github.com/x">https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches</a> for more information.</div></div></div></div>`,
    checks: [['#toggle', 'Collapse comments'], ['#failing', '{count} failing', { count: 1 }], ['#bar', '{count} successful checks', { count: 8 }], ['#blocking', '1 unresolved comment'], ['#head', '1 in progress check'], ['#list', 'in progress checks'],
      ['#started', 'Started'], ['#about', '— This check has started...'], ['#queued', 'Queued'], ['#waiting', '— Waiting for status to be reported'], ['#waiting2', '— Waiting to run this check...'], ['#blocked', 'Merging is blocked due to pending merge requirements'], ['#success', 'Successful in {count}s', { count: 45 }], ['#success2', 'Failing after {count}m', { count: 12 }],
      ['#other', 'other unresolved'], ['#review', 'approved'], ['#note', '{user} approved these changes', { user: 'octocat' }], ['#bot', '{user} left review comments', { user: 'github-actions[bot]' }], ['#owner', '{user} is a code owner', { user: 'octocat' }],
      ['#push', "You're not authorized to push to this branch. Visit <a>https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches</a> for more information."]],
    aria: [['#group', 'Collapse 1 in progress check group']],
    keeps: [['#counts2', '1,234 skipped, 1 frobnicated checks.'], ['#outside', '3 in progress, 1 queued, 1 successful checks.'], ['#notbot', 'github-actions[app] left review comments'], ['#linked', 'Test'], ['#plain', 'Queued'], ['#named', 'Release'], ['#app', '— Release'], ['#excerpt', 'Approved'], ['#reviewer', 'Release'], ['#unknown', '3 pending, 2 frobnicated'], ['#combined', '3 pending, Release']],
    extra: (dict, code) => {
      const [comma, period] = { ja: ['、', '。'], 'zh-CN': ['，', '。'], 'zh-TW': ['，', '。'] }[code] || [', ', '. '];
      const t = (key, count, count2) => dict[key].replaceAll('{count}', count).replaceAll('{count2}', count2);
      const aria = (id) => page.document.querySelector(id).getAttribute('aria-label');
      assert.equal(page.text('#expected'), dict['1 expected check'] + period.trim());
      assert.equal(page.text('#expected2'), [dict['1 queued check'], t('{count} expected checks', 2)].join(comma) + period.trim());
      assert.equal(page.text('#counts'), [t('{count} in progress checks', 3), dict['1 queued check'], dict['1 successful check']].join(comma) + period.trim());
      assert.equal(aria('#failing'), t('{count} failing', 1) + period + dict['Expand checks']);
      assert.equal(page.text('#pending'), t('{count} workflow approvals pending', 2) + comma + t('{count} required pending', 3));
      assert.equal(aria('#total'), t('{count} of {count2} checks successful or skipped', 15, 16) + period +
        [t('{count} successful checks', 8), t('{count} skipped checks', 7), dict['1 optional failing check']].join(comma));
    }
  },
  {
    name: 'コミットの横の状態と、押すと開くチェックの一覧', url: `${REPO}/commits/main/`,
    body: `<main><button id="badge" data-testid="checks-status-badge-icon" aria-labelledby="tip"></button><span id="tip" class="prc-TooltipV2-Tooltip-x">1 in progress and 2 successful checks</span>
        <button data-testid="checks-status-badge-icon"></button><span id="tip2" class="prc-TooltipV2-Tooltip-x">pending</span>
        <button id="badge2" data-testid="checks-status-badge-button" aria-label="Status checks: failure">1 / 3</button><button id="badge3" data-testid="checks-status-badge-button" aria-label="2 / 3 checks OK">2 / 3</button><button id="badge4" data-testid="checks-status-badge-button" aria-label="4/13 checks passing">4/13</button>
        <button><span id="word">success</span></button><button><span id="word2">pending</span></button><p id="outside">1 in progress and 2 successful checks</p></main>
      <div role="dialog" class="CheckStatusDialog-module_x_Dialog"><h1><span id="title">Some checks haven’t completed yet</span></h1><h2 id="summary" class="prc-Dialog-Subtitle-x">1 errored, 2 failing, 1 pending, and 1,234 successful checks</h2><ul>
        ${checkRun('r1', 'Release', '<span class="CheckRunItem-module_x_Text_2">In progress</span>', '<span class="CheckRunItem-module_x_Text_2">This check has started...</span>')}
        ${checkRun('r2', 'Details', 'Successful in 32s')}
        ${checkRun('r3', 'success', 'Failing after 1m', 'Release')}
        ${checkRun('r4', 'build', '<span class="CheckRunItem-module_x_Text_2">Pending</span>', '<span class="CheckRunItem-module_x_Text_2">Queued</span>')}
        ${checkRun('r5', 'lint', '<span class="CheckRunItem-module_x_Text_2">Queued</span>', '<span class="CheckRunItem-module_x_Text_2">Waiting to run this check...</span>')}
        ${checkRun('r6', 'ci', '', 'Success')}${checkRun('r7', 'CodeQL', 'Successful in 2s', 'No new alerts in code changed by this pull request')}</ul></div>
      <div role="dialog" class="Dialog__x"><h1 id="error">Checks unavailable</h1><div class="ErrorBox__x"><p id="message" class="ErrorMessage__x">Couldn't load checks. Try again.</p></div><div id="approval">2 workflows awaiting approval</div><h2 id="summary2" class="prc-Dialog-Subtitle-x">2 failing and 17 successful checks</h2><h2 id="unknown" class="prc-Dialog-Subtitle-x">1 failing and 2 frobnicated checks</h2></div>`,
    checks: [['#tip2', 'pending'], ['#title', 'Some checks haven’t completed yet'], ['#r1 .details', 'Details'], ['#r2 .details', 'Details'], ['#r1 .tip', '@{user} generated this status.', { user: 'github-actions' }],
      ['#error', 'Checks unavailable'], ['#message', "Couldn't load checks. Try again."], ['#approval', '{count} workflows awaiting approval', { count: 2 }]],
    aria: [['#badge2', 'Status checks: failure'], ['#r1 .avatar', 'Avatar']],
    keeps: [['#word', 'success'], ['#word2', 'pending'], ['#outside', '1 in progress and 2 successful checks'], ['#unknown', '1 failing and 2 frobnicated checks'], ['#badge2', '1 / 3'],
      ['#r1 .name', 'Release'], ['#r2 .name', 'Details'], ['#r3 .name', 'success']],
    extra: (dict, code) => {
      const comma = { ja: '、', 'zh-CN': '，', 'zh-TW': '，' }[code] || ', ';
      const t = (key, count, count2) => dict[key].replaceAll('{count}', count).replaceAll('{count2}', count2);
      assert.equal(page.text('#tip'), [dict['1 in progress check'], t('{count} successful checks', 2)].join(comma));
      assert.equal(page.text('#summary'), [dict['1 errored check'], t('{count} failing checks', 2), dict['1 pending check'], t('{count} successful checks', '1,234')].join(comma));
      assert.equal(page.text('#summary2'), [t('{count} failing checks', 2), t('{count} successful checks', 17)].join(comma));
      assert.equal(page.document.querySelector('#badge4').getAttribute('aria-label'), t('{count}/{count2} checks passing', 4, 13));
      assert.equal(page.document.querySelector('#badge3').getAttribute('aria-label'), t('{count} / {count2} checks OK', 2, 3));
      assert.equal(page.text('#r1 .run'), `Release ${dict['In progress']} - ${dict['This check has started...']}`);
      assert.equal(page.text('#r2 .run'), `Details ${t('Successful in {count}s', 32)}`);
      // アプリが書いた説明は、辞書の語と同じでも訳さない
      assert.equal(page.text('#r3 .run'), `success ${t('Failing after {count}m', 1)} - Release`);
      assert.equal(page.text('#r7 .run'), `CodeQL ${t('Successful in {count}s', 2)} - ${dict['No new alerts in code changed by this pull request']}`);
      assert.equal(page.text('#r6 .run').replace(/\s+/g, ' '), 'ci - Success');
      assert.equal(page.text('#r4 .run'), `build ${dict.pending} - Queued`);
      assert.equal(page.text('#r5 .run'), `lint ${dict.Queued} - ${dict['Waiting to run this check...']}`);
    }
  },
  {
    name: 'PRの状態のカードにある、辞書の語と同じチェック名・説明・ユーザー名', url: `${REPO}/pull/1`,
    body: `<div class="CondensedForYouContainer__x"><section class="StatusDrawer__x"><div class="checksContainer__x"><ul>
        <li id="row1" aria-label="1 pending"><h4><span>1</span></h4><span class="titleDescription__x"><span id="d1">— optional</span><span id="d2">— <!-- -->optional</span><span id="d3">— Waiting to run this check...</span></span></li>
        <li><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d5">Queued</span> <span id="d6">— <span>Release</span></span></span></li>
        <li><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d7"><span>Skipped</span></span> — <b id="d8"><span>Skipped</span></b></span><span id="d9">Required</span></li>
        <li><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d10">Failing after 1m — <span>Release</span></span></span></li>
        <li><h4><span>Test</span></h4><span class="titleDescription__x" id="d11">Failing after 1m — <!-- -->Release</span></li>
        <li id="row2" aria-label="Test requested changes"><h4><span>Test</span></h4><span class="titleDescription__x"><span id="d4">Failing after 2m</span></span></li></ul></div>
        <ul><li class="reviewerRow__x"><span class="reviewerName__x" id="team">Release</span><span class="indicators__x"><span id="digits">123 requested changes</span></span></li>
        <li class="reviewerRow__x"><span class="indicators__x"><span id="digit">1 requested changes</span></span></li></ul></section>
      <div id="split" data-testid="for-you-item-subtext">3 in progress, <!-- -->1 successful checks.</div>
      <section data-testid="mini-status"><span id="split2">2 failing, <!-- -->1 pending</span><span id="many">123 requested changes</span><span id="one">1 requested changes</span><span id="pending">1 pending</span><span id="open">1 unresolved</span><span id="still">1 still required</span><span id="required">1 required pending</span></section></div>
      <div class="identity__x"><span class="attribution__y" id="created"><span>Created</span> by <span class="actorLogin__x" id="login">Release</span></span></div>`,
    checks: [['#d3', '— Waiting to run this check...'], ['#d4', 'Failing after {count}m', { count: 2 }], ['#d5', 'Queued'], ['#d7', 'Skipped'], ['#d9', 'Required'], ['#digits', '{user} requested changes', { user: '123' }], ['#digit', '{user} requested changes', { user: '1' }],
      ['#many', '{count} requested changes', { count: 123 }], ['#one', '1 requested changes'], ['#pending', '1 pending'], ['#open', '1 unresolved'], ['#still', '1 still required'], ['#required', '1 required pending']],
    keeps: [['#d1', '— optional'], ['#d2', '— optional'], ['#d6', '— Release'], ['#d8', 'Skipped'], ['#d10', 'Failing after 1m — Release'], ['#d11', 'Failing after 1m — Release'], ['#team', 'Release'], ['#login', 'Release']],
    extra: (dict, code) => {
      const [comma, period] = { ja: ['、', '。'], 'zh-CN': ['，', '。'], 'zh-TW': ['，', '。'] }[code] || [', ', '.'];
      const count = (key, value) => dict[key].replace('{count}', value);
      assert.equal(page.text('#split'), `${count('{count} in progress checks', 3)}${comma}${dict['1 successful check']}${period}`);
      assert.equal(page.text('#split2'), `${count('{count} failing', 2)}${comma}${dict['1 pending']}`);
      assert.equal(page.document.querySelector('#row1').getAttribute('aria-label'), '1 pending');
      assert.equal(page.document.querySelector('#row2').getAttribute('aria-label'), 'Test requested changes');
      assert.equal(flat(page.text('#created')), flat(`${dict['Created by']}Release`));
    }
  },
  {
    name: 'PRの見出しと説明欄', url: `${REPO}/pull/1`,
    body: `<div class="actorGroup__x"><span class="attribution__x"><a class="text-bold" href="/Release" id="author">Release</a><span id="opened"> opened <relative-time>now</relative-time></span><span><span id="merged"> and merged </span><relative-time>now</relative-time></span></span></div>
      <div class="identity__x"><span class="attribution__y" id="created"><span>Created</span> by <span class="actorLogin__x">octocat</span> <relative-time>now</relative-time></span></div>
      <div class="identity__x"><span class="attribution__y" id="edited"><span>Last edited</span> by <span class="actorLogin__x">octocat</span> <relative-time>now</relative-time></span></div>
      <div class="body__x"><div><div class="fgColor-muted text-italic" id="nodesc">No description provided.</div></div></div>
      <p class="emptyDescription__x" id="empty">Artifacts shared with this pull request will be available in this section. <a href="https://docs.github.com/x">Learn how to create your first artifact</a>.</p><span class="skipLinkContainer__x"><a class="skipLink__x" id="skip" href="#x">Skip comments</a></span>`,
    checks: [['#nodesc', 'No description provided.'], ['#merged', 'and merged'], ['#skip', 'Skip comments']], keeps: [['#author', 'Release']],
    extra: (dict) => {
      const text = (id) => flat(page.text(id));
      assert.equal(text('#opened'), flat(`${dict.opened}now`));
      assert.equal(text('#created'), flat(`${dict['Created by']}octocatnow`));
      assert.equal(text('#edited'), flat(`${dict['Last edited by']}octocatnow`));
      assert.ok(text('#empty').startsWith(flat(dict['Artifacts shared with this pull request will be available in this section.'])));
    }
  },
  {
    name: 'PRのレビュー・コメントの送信ボタン', url: `${REPO}/pull/1`,
    body: `<button><span><span class="submitTextFull__x" id="full">Submit <!-- -->comments</span><span class="submitTextShort__x" id="short">Comments</span></span></button><button><span id="review">Submit <!-- -->review</span></button><span id="await" aria-label="Awaiting requested review from octocat"></span>
      <div role="dialog"><h1 id="title">Finish your comments</h1><label><span id="approve">Only users with explicit access to this repository may approve pull requests</span></label><button><span><div class="d-flex" id="send">Submit comments</div></span></button></div>`,
    prepare: (document) => {
      // ログイン直後の画面では、間にコメントのない別々のテキストノードになる
      document.querySelector('#send').replaceChildren('Submit ', 'comments');
    },
    checks: [['#full', 'Submit comments'], ['#short', 'Comments'], ['#review', 'Submit review'], ['#title', 'Finish your comments'], ['#send', 'Submit comments'],
      ['#approve', 'Only users with explicit access to this repository may approve pull requests']],
    aria: [['#await', 'Awaiting requested review from {user}', { user: 'octocat' }]]
  },
  {
    name: 'PRの右の欄の操作と、上部のツールチップ', url: `${REPO}/pull/1`,
    body: `<ul><li><button id="archive"><span class="prc-ActionList-ItemLabel-x">Archive <!-- -->pull request</span></button></li><li><button id="unarchive"><span class="prc-ActionList-ItemLabel-x">Unarchive <!-- -->pull request</span></button></li></ul>
      <div class="actions__x"><span class="prc-TooltipV2-Tooltip-x" id="wait">Waiting for checks to finish. Click to view details in the merge panel.</span><span class="prc-TooltipV2-Tooltip-x" id="loading">Loading merge status</span><span class="prc-TooltipV2-Tooltip-x" id="run">Waiting for required checks to run. Click to view details in the merge panel.</span><span class="prc-TooltipV2-Tooltip-x" id="ready">Ready to merge when you are. Click to view details in the merge panel.</span></div>
      <div class="editMetadata__x"><span class="prc-TooltipV2-Tooltip-x" id="edit">Edit description</span></div><span class="sortNoticeAnchor__x"><span class="prc-TooltipV2-Tooltip-x" id="sort">Sort comments: Newest</span></span>
      <div class="branch__x"><span class="prc-TooltipV2-Tooltip-x" id="branch">Release</span></div>
      <span class="branchWithButton__x"><a href="/octo-org/demo/tree/Release" id="head">Release</a><span class="prc-TooltipV2-Tooltip-x" id="update">Update branch</span><span class="prc-TooltipV2-Tooltip-x" id="head2">Release</span><span class="prc-TooltipV2-Tooltip-x" id="head3"> Update\u3000branch </span>
        <span class="prc-TooltipV2-Tooltip-x" id="head4">Pull&nbsp;requests</span><span class="prc-TooltipV2-Tooltip-x" id="head5">Update\u3000<!-- -->branch</span></span><button id="rebase"><span class="prc-Button-Label-x">Rebase branch</span></button>`,
    checks: [['#archive', 'Archive pull request'], ['#unarchive', 'Unarchive pull request'], ['#wait', 'Waiting for checks to finish. Click to view details in the merge panel.'],
      ['#run', 'Waiting for required checks to run. Click to view details in the merge panel.'], ['#ready', 'Ready to merge when you are. Click to view details in the merge panel.'], ['#edit', 'Edit description'], ['#sort', 'Sort comments: Newest'],
      ['#loading', 'Loading merge status'], ['#update', 'Update branch'], ['#rebase', 'Rebase branch']],
    keeps: [['#branch', 'Release'], ['#head', 'Release'], ['#head2', 'Release'], ['#head3', 'Update\u3000branch'], ['#head4', 'Pull\u00a0requests'], ['#head5', 'Update\u3000branch']]
  },
  {
    name: 'PRの作成画面', url: `${REPO}/compare/main...topic?expand=1`,
    body: `<div class="text-small color-fg-muted mt-3"><svg></svg><span id="rules"> Remember, contributions to this repository should follow its <a class="Link--inTextBlock" href="/octo-org/demo/blob/main/CONTRIBUTING.md">contributing guidelines</a>. </span></div>
      <markdown-toolbar><tool-tip class="sr-only" id="bold">Bold</tool-tip></markdown-toolbar>
      <div class="discussion-sidebar-item"><div class="js-issue-sidebar-form"><details><summary>x</summary><details-menu><span class="select-menu-title" id="request">Request up to 15 reviewers</span><div class="warning" id="limit"> You can only select 15 reviewers. </div></details-menu></details><span class="css-truncate" id="none"> No reviews—at least 0 approving reviews are required. </span></div></div>
      <div class="discussion-sidebar-item js-discussion-sidebar-item"><div class="js-issue-sidebar-form"><div class="js-issue-labels" id="labels"> None yet </div></div></div>
      <div class="discussion-sidebar-item js-discussion-sidebar-item"><div class="js-issue-sidebar-form"><div class="js-issue-labels"><a class="IssueLabel" id="label" href="/octo-org/demo/labels/Release"><span>Release</span></a></div><a class="assignee" id="assignee" href="/Release"><span>Release</span></a></div></div>
      <div class="discussion-sidebar-item"><div class="js-issue-sidebar-form"> No milestone </div><p id="closing"> Use <a class="Link--inTextBlock" href="https://docs.github.com/x">Closing keywords</a> in the description to automatically close issues </p></div>
      <div class="discussion-sidebar-item"><div class="text-bold mb-2" id="help">Helpful resources</div><ul class="list-style-none"><li><a id="conduct" href="/octo-org/demo/blob/main/CODE_OF_CONDUCT.md">Code of conduct</a></li></ul></div>
      <ul class="d-block list-style-none"><li class="flex-1 text-left"><span class="text-emphasized"> 1 </span><span class="color-fg-muted" id="commit">commit</span></li><li class="flex-1"><span class="color-fg-muted" id="files">files changed</span></li></ul>
      <div class="TimelineItem-body"><h3 id="date">Commits on Dec 24, 2026</h3><p class="mb-1"><a class="Link--primary" id="title" href="/octo-org/demo/commit/abc123">commit</a></p><div class="f6 color-fg-muted" id="by"><a class="commit-author user-mention" href="/octo-org/demo/commits?author=x">Release</a> committed <relative-time>now</relative-time></div></div>
      <div class="toc-diff-stats" id="stats"> Showing <button class="btn-link"> 1 changed file </button> with <strong>3 additions</strong> and <strong>1 deletion</strong>. </div>`,
    checks: [['#rules', 'Remember, contributions to this repository should follow its <a>contributing guidelines</a>.'], ['#bold', 'Bold'], ['#request', 'Request up to {count} reviewers', { count: 15 }], ['#limit', 'You can only select {count} reviewers.', { count: 15 }],
      ['#none', 'No reviews—at least {count} approving reviews are required.', { count: 0 }], ['#labels', 'None yet'], ['#closing', 'Use <a>Closing keywords</a> in the description to automatically close issues'], ['#help', 'Helpful resources'], ['#conduct', 'Code of conduct'],
      ['#commit', 'commit'], ['#files', 'files changed'], ['#date', 'Commits on {date}', { date: 'Dec 24, 2026' }], ['#stats', 'Showing <button>1 changed file</button> with <strong>{count} additions</strong> and <strong>1 deletion</strong>.', { count: 3 }]],
    keeps: [['#label', 'Release'], ['#assignee', 'Release'], ['#title', 'commit']],
    extra: (dict) => {
      assert.equal(page.document.querySelector('#by').childNodes[1].nodeValue.trim(), dict.committed);
      assert.equal(page.document.querySelector('#by a').textContent, 'Release');
    }
  },
  {
    name: 'PRの画面以外にある、状態の語と同じ文字の名前', url: `${REPO}`,
    body: `<div role="menu"><a role="menuitemradio" id="p0">approved</a><a role="menuitemradio" id="p1">requested changes</a><a role="menuitemradio" id="p2">merge conflicts</a><a role="menuitemradio" id="p3">Started</a><a role="menuitemradio" id="p4">Queued</a><a role="menuitemradio" id="p5">Expected</a><a role="menuitemradio" id="p6">commit</a><a role="menuitemradio" id="p7">commits</a><a role="menuitemradio" id="p8">contributors</a><a role="menuitemradio" id="p9">committed</a><a role="menuitemradio" id="p10">opened</a></div>`,
    checks: [], keeps: [['#p0', 'approved'], ['#p1', 'requested changes'], ['#p2', 'merge conflicts'], ['#p3', 'Started'], ['#p4', 'Queued'], ['#p5', 'Expected'], ['#p6', 'commit'], ['#p7', 'commits'], ['#p8', 'contributors'], ['#p9', 'committed'], ['#p10', 'opened']]
  },
  {
    name: '個人のスポンサーシップログ', url: `${GH}/settings/sponsors-log`,
    body: `<div class="Subhead"><h2>Sponsorship log</h2><div class="Subhead-description" id="lead">New sponsorships, changes, and cancellations</div></div>
      <details><summary class="btn-sm btn" role="button"><i>Period:</i> <span id="period">All-time</span></summary><div class="SelectMenu-modal"><header class="SelectMenu-header"><h3 class="SelectMenu-title" id="filter"> Filter activity </h3></header>
      <div role="listbox">${['day', 'week', 'month', 'year'].map((unit) => `<a class="SelectMenu-item" role="option" href="/x" id="${unit}"><svg></svg> Past ${unit}</a>`).join('')}</div></div></details>
      <div class="blankslate"><h2 class="blankslate-heading" id="none"> No sponsorship activity in this time period </h2><p class="blankslate-description" id="about"> This is where you can review activity from your sponsorships. </p></div>
      <h3><a href="/All-time" id="sponsor">All-time</a></h3><p class="color-fg-muted border-top" id="dashboard"> You can see activity for sponsorships you receive in your <a class="Link--inTextBlock" href="/x">Sponsors dashboard</a>. </p>`,
    checks: [['#lead', 'New sponsorships, changes, and cancellations'], ['#period', 'All-time'], ['#filter', 'Filter activity'],
      ...['day', 'week', 'month', 'year'].map((unit) => [`#${unit}`, `Past ${unit}`]), ['#none', 'No sponsorship activity in this time period'],
      ['#about', 'This is where you can review activity from your sponsorships.'], ['#dashboard', 'You can see activity for sponsorships you receive in your <a>Sponsors dashboard</a>.']],
    keeps: [['#sponsor', 'All-time']]
  },
  {
    name: 'Organizationのスポンサーシップログ', url: `${GH}/organizations/octo-org/settings/sponsors-log`,
    body: `<div class="Subhead"><h2>Sponsorship log</h2><div class="Subhead-description" id="lead">New sponsorships, changes, and cancellations</div></div>
      <details><summary class="btn-sm btn" role="button"><i>Period:</i> <span id="period">All-time</span></summary><div class="SelectMenu-modal"><header class="SelectMenu-header"><h3 class="SelectMenu-title" id="filter"> Filter activity </h3></header>
      <div role="listbox">${['day', 'week', 'month', 'year'].map((unit) => `<a class="SelectMenu-item" role="option" href="/x" id="${unit}"><svg></svg> Past ${unit}</a>`).join('')}</div></div></details>
      <div class="blankslate"><h2 class="blankslate-heading" id="none"> No sponsorship activity in this time period </h2><p class="blankslate-description" id="about"> This is where you can review activity from Star's sponsorships. </p></div>`,
    checks: [['#lead', 'New sponsorships, changes, and cancellations'], ['#period', 'All-time'], ['#filter', 'Filter activity'],
      ...['day', 'week', 'month', 'year'].map((unit) => [`#${unit}`, `Past ${unit}`]), ['#none', 'No sponsorship activity in this time period'],
      ['#about', "This is where you can review activity from {owner}'s sponsorships.", { owner: 'Star' }]]
  },
  {
    name: '個人のパッケージ', url: `${GH}/settings/packages`,
    body: '<div id="deleted-packages-empty"><b id="none">No recoverable packages were found for octocat.</b></div>',
    checks: [['#none', 'No recoverable packages were found for {user}.', { user: 'octocat' }]]
  },
  {
    name: '個人のCodespaces', url: `${GH}/settings/codespaces`,
    body: `<h3 id="selected"> Selected 3 repositories. </h3><h3 id="one"> Selected 1 repository. </h3><p class="note error"><span id="less">Timeout must be 240 minutes or less.</span><span id="more">Timeout must be 5 minutes or more.</span></p>
      <p class="note error"><span id="days">Retention period must be 30 days or less.</span><span id="between">Retention period must be between 0 and 30 days.</span></p>`,
    checks: [['#selected', 'Selected {count} repositories.', { count: 3 }], ['#one', 'Selected 1 repository.'], ['#less', 'Timeout must be {count} minutes or less.', { count: 240 }],
      ['#more', 'Timeout must be {count} minutes or more.', { count: 5 }], ['#days', 'Retention period must be {count} days or less.', { count: 30 }],
      ['#between', 'Retention period must be between {count} and {count2} days.', { count: 0, count2: 30 }]]
  },
  {
    name: 'Billing', url: `${GH}/settings/billing`,
    body: `<p id="reset" class="description__x">Included usage limits reset in 8 days.</p><p id="tomorrow" class="description__x">Included usage limits reset in 1 day.</p>
      <p id="credits" class="subtitle__x">Based on 0 additional AI credits beyond your included usage.</p><p id="credit" class="subtitle__x">Based on 1 additional AI credit beyond your included usage.</p>`,
    checks: [['#reset', 'Included usage limits reset in {count} days.', { count: 8 }], ['#tomorrow', 'Included usage limits reset in 1 day.'],
      ['#credits', 'Based on {count} additional AI credits beyond your included usage.', { count: 0 }], ['#credit', 'Based on 1 additional AI credit beyond your included usage.']]
  },
  {
    name: 'OrganizationのActions', url: `${GH}/organizations/octo-org/settings/actions`,
    body: `<span id="any" class="FormControl-caption"> Any action or reusable workflow defined in a repository within the octo-org organization can be used. </span>
      <span id="match" class="FormControl-caption"> Any action or reusable workflow that matches the specified criteria, plus those defined in a repository within the octo-org organization, can be used. <a href="/x">Learn more about allowing specific actions and reusable workflows to run.</a> </span>
      <span id="approve" class="FormControl-caption">All users that are not a member or owner of the repository and not a member of the octo-org organization will require approval to run workflows.</span>
      ${['versions per image.', 'days for unused version retention.', 'days for maximum version age.'].map((rest, i) => `<span class="prc-FormControl-Caption-GNJPU"><span id="max${i}">${fill(MAXIMUM, { count: 90 })} ${rest}</span></span>`).join('')}
      <p><span id="set">You can set a maximum limit of <strong>400</strong> days.</span></p><p class="note error"><span id="less">Duration must be 400 or less</span><span id="more">Duration must be 1 or more.</span></p>`,
    checks: [['#any', 'Any action or reusable workflow defined in a repository within the {owner} organization can be used.', NWO],
      ['#match', 'Any action or reusable workflow that matches the specified criteria, plus those defined in a repository within the {owner} organization, can be used. <a>Learn more about allowing specific actions and reusable workflows to run.</a>', NWO],
      ['#approve', 'All users that are not a member or owner of the repository and not a member of the {owner} organization will require approval to run workflows.', NWO],
      ...['versions per image.', 'days for unused version retention.', 'days for maximum version age.'].map((rest, i) => [`#max${i}`, `${MAXIMUM} ${rest}`, { count: 90 }]),
      ['#set', 'You can set a maximum limit of <strong>{count}</strong> days.', { count: 400 }], ['#less', 'Duration must be {count} or less', { count: 400 }], ['#more', 'Duration must be {count} or more.', { count: 1 }]]
  },
  {
    name: 'OrganizationのCopilotコードレビュー', url: `${GH}/organizations/octo-org/settings/copilot/code_review`,
    body: `<section data-component="Banner"><div data-component="Banner.Content" class="prc-Banner-BannerContent-LraS2" id="banner"><span class="prc-VisuallyHidden-VisuallyHidden-Q0qSB"><h2 data-component="Banner.Title">No Copilot code review access</h2></span>Copilot isn't enabled for this organization, but these settings still apply to members who have access to Copilot code review.</div></section>
      <h4 class="Heading__toON9Z"><span id="level">Default review effort level</span></h4><div class="description__-nN65w descriptionBox"><div class="Box__brJthC" id="controls">Controls the depth of analysis when Copilot reviews pull requests. <span id="override">Repositories can override this default.</span> <a href="https://docs.github.com/x">Learn more about review effort level pricing.</a><span class="d-block mt-1" id="starting">Starting January 14, 2027, Default uses Adaptive instead of Balanced.</span></div></div>
      <div class="description__-nN65w descriptionBox"><div class="Box__brJthC"><span id="limits">Limits the review effort Copilot can use in this organization. Repositories can only set a stricter limit.</span></div></div>
      <button><span class="prc-Button-Label-FWkx3" id="enableAll">Enable all<span class="prc-VisuallyHidden-VisuallyHidden-Q0qSB"> security scans</span></span></button><p class="Description__6nBmoy" id="defaults">These are the defaults for this organization's repositories. Repository admins can override them.</p>
      <div class="description__-nN65w descriptionBox"><p class="Text__9H1KOo" id="choose">Choose where Copilot can approve pull requests and where those approvals can count toward merge requirements.</p></div><button data-component="ActionMenu.Button"><span class="prc-Button-Label-FWkx3"><span id="disabled">Disabled everywhere</span></span></button>
      ${copilotMenu(["Enabled everywhere", "Enable for selected repositories", "Inherit the GitHub default review effort level", "Copilot approvals are enabled for every repository in this organization.", "Repository admins can decide this in repository settings.", "Copilot approvals are enabled only in the repositories you select.", "Copilot approvals are disabled for every repository in this organization."])}`,
    checks: [['#level', 'Default review effort level'], ['#override', 'Repositories can override this default.'], ['#starting', 'Starting {date}, Default uses Adaptive instead of Balanced.', { date: 'January 14, 2027' }],
      ['#limits', "Limits the review effort Copilot can use in this organization. Repositories can only set a stricter limit."], ['#defaults', "These are the defaults for this organization's repositories. Repository admins can override them."],
      ['#choose', "Choose where Copilot can approve pull requests and where those approvals can count toward merge requirements."], ['#disabled', 'Disabled everywhere'],
      ...["Enabled everywhere", "Enable for selected repositories", "Inherit the GitHub default review effort level", "Copilot approvals are enabled for every repository in this organization.", "Repository admins can decide this in repository settings.", "Copilot approvals are enabled only in the repositories you select.", "Copilot approvals are disabled for every repository in this organization."].map((key, i) => [`#menu${i}`, key])],
    extra: (dict) => {
      assert.ok(flat(page.text('#banner')).endsWith(flat(dict["Copilot isn't enabled for this organization, but these settings still apply to members who have access to Copilot code review."])));
      assert.equal(flat(page.text('#enableAll')), flat(dict['Enable all'] + dict['security scans']));
    }
  },
  {
    name: 'OrganizationのCopilotの有効化', url: `${GH}/organizations/octo-org/settings/copilot/enable`,
    body: `<p class="mt-2 text-normal" id="about"> AI coding agent for tasks, projects, and automated work. Once you complete onboarding, you’ll have the ability to manage policies and control which users or teams will have access to <a class="Link--inTextBlock" href="https://github.com/features/copilot">GitHub Copilot</a> inside your organization. </p><a class="Button--primary Button" href="/x"><span class="Button-content"><span class="Button-label" id="enable">Enable GitHub Copilot</span></span></a>`,
    checks: [['#about', "AI coding agent for tasks, projects, and automated work. Once you complete onboarding, you’ll have the ability to manage policies and control which users or teams will have access to <a>GitHub Copilot</a> inside your organization."], ['#enable', 'Enable GitHub Copilot']]
  },
  {
    name: 'OrganizationのクラウドのCopilot', url: `${GH}/organizations/octo-org/settings/copilot/coding_agent`,
    body: `<h3 id="toggle-anthropic-code-agent" class="Heading__toON9Z"><span id="claude">Allow <!-- -->Claude<!-- --> <span>coding agent</span></span></h3><h3 id="toggle-openai-code-agent" class="Heading__toON9Z"><span id="codex">Allow <!-- -->Codex<!-- --> <span>coding agent</span></span></h3>
      ${copilotMenu(["Repository admins decide where to enable automations", "Disabled across this organization", "Shared automations run as the organization and are billed to it.", "Only personal automations, billed to their creator.", "Only users with write access can trigger automations across all repositories.", "Repository administrators control whether automations can be triggered by users without write access.", "Every automation in every repository limits its writes to the triggering resource.", "Repository administrators control whether automations must limit their writes.", "Enabled in all repositories", "Disabled in all repositories"])}`,
    checks: [['#claude', 'Allow Claude <span>coding agent</span>'], ['#codex', 'Allow Codex <span>coding agent</span>'],
      ...["Repository admins decide where to enable automations", "Disabled across this organization", "Shared automations run as the organization and are billed to it.", "Only personal automations, billed to their creator.", "Only users with write access can trigger automations across all repositories.", "Repository administrators control whether automations can be triggered by users without write access.", "Every automation in every repository limits its writes to the triggering resource.", "Repository administrators control whether automations must limit their writes.", "Enabled in all repositories", "Disabled in all repositories"].map((key, i) => [`#menu${i}`, key])]
  },
  {
    name: 'OrganizationのCopilotのインターネットアクセス', url: `${GH}/organizations/octo-org/settings/copilot/internet_access`,
    body: `${['Copilot in the cloud', 'Copilot code review'].map((name, i) => `<p class="mt-1 mb-0"><span id="configure${i}">Configure firewall rules for ${name} across all repositories in this organization.</span> <a href="https://docs.github.com/x">Learn more about customizing network access.</a></p>
        <div class="description__-nN65w descriptionBox"><div class="Box__brJthC" id="limit${i}">Limit Internet access for ${name} to only allow access to allowlisted locations.</div></div>`).join('')}
      <h3 class="Heading__toON9Z" id="custom">Allow repository custom rules</h3><div class="descriptionBox"><p class="Text__9H1KOo" id="add">Allow repository administrators to add their own custom allowlist rules in addition to the organization allowlist.</p></div>
      <a class="title__SMQnPj linkOverlay__HlpFwW" href="/organizations/octo-org/settings/copilot/internet_access/allowlist"><h3 class="Heading__toON9Z" id="list">Organization custom allowlist</h3></a><div class="descriptionBox"><p class="Text__9H1KOo" id="access">Allow access to specific domains, IP addresses, or URLs for all repositories in this organization.</p></div>${copilotMenu(["Let repository admins decide whether to enable the firewall", "Require the firewall to be enabled across all repositories", "Disable the firewall across all repositories", "Let repository admins decide whether to use the recommended allowlist", "Enable the recommended allowlist across all repositories", "Disable the recommended allowlist across all repositories", "Allow repository administrators to add custom allowlist rules in all repositories", "Prevent repository administrators from adding custom allowlist rules"])}`,
    checks: [...['Copilot in the cloud', 'Copilot code review'].flatMap((name, i) => [[`#configure${i}`, `Configure firewall rules for ${name} across all repositories in this organization.`], [`#limit${i}`, `Limit Internet access for ${name} to only allow access to allowlisted locations.`]]),
      ['#custom', 'Allow repository custom rules'], ['#add', "Allow repository administrators to add their own custom allowlist rules in addition to the organization allowlist."],
      ['#list', 'Organization custom allowlist'], ['#access', "Allow access to specific domains, IP addresses, or URLs for all repositories in this organization."],
      ...["Let repository admins decide whether to enable the firewall", "Require the firewall to be enabled across all repositories", "Disable the firewall across all repositories", "Let repository admins decide whether to use the recommended allowlist", "Enable the recommended allowlist across all repositories", "Disable the recommended allowlist across all repositories", "Allow repository administrators to add custom allowlist rules in all repositories", "Prevent repository administrators from adding custom allowlist rules"].map((key, i) => [`#menu${i}`, key])]
  },
  ...['Copilot in the cloud', 'Copilot code review'].map((name) => ({
    name: `OrganizationのCopilotのカスタム許可リスト（${name}）`, url: `${GH}/organizations/octo-org/settings/copilot/internet_access/allowlist`,
    body: `<nav><ol><li><a class="prc-Breadcrumbs-Item-jcraJ selected" id="crumb" href="/organizations/octo-org/settings/copilot/internet_access/allowlist">Custom allowlist for ${name}</a></li></ol></nav><h2 class="Subhead-heading" id="title">Custom allowlist for ${name}</h2>
      <p class="mb-0"><span id="add">Add items to the allowlist to enable ${name} to access specific domains, IP addresses, or URLs.</span> <a id="docs" href="https://docs.github.com/x">See the GitHub Docs for syntax and examples.</a></p>
      <form><label id="rule">Rule to add</label><input id="input" placeholder="e.g. https://example.com/a/path or example.com"><button><span class="prc-Button-Label-FWkx3" id="addRule">Add rule</span></button></form><h2 class="Blankslate-Heading" id="none">No rules yet</h2><p class="Blankslate-Description" id="tip">Tip: Paste a list of rules into the input to add them all at once.</p>`,
    checks: [['#crumb', `Custom allowlist for ${name}`], ['#title', `Custom allowlist for ${name}`], ['#add', `Add items to the allowlist to enable ${name} to access specific domains, IP addresses, or URLs.`],
      ['#docs', 'See the GitHub Docs for syntax and examples.'], ['#rule', 'Rule to add'], ['#addRule', 'Add rule'], ['#none', 'No rules yet'], ['#tip', "Tip: Paste a list of rules into the input to add them all at once."]],
    extra: (dict) => assert.equal(page.document.querySelector('#input').placeholder, dict['e.g. https://example.com/a/path or example.com'])
  })),
  {
    // 製品名は、Reactが別のテキストノードに分ける
    name: 'OrganizationのCopilotのランナーの種類', url: `${GH}/organizations/octo-org/settings/copilot/runner_type`,
    body: `${['Copilot cloud agent', 'Copilot code review'].map((name, i) => `<p class="mb-0" id="select${i}">Select the default runner type for <!-- -->${name}<!-- --> sessions.<!-- --> <span>Repositories in this organization will use the selected runner type unless overridden at the repository level.</span> <a href="https://docs.github.com/x">Learn about GitHub Actions runners.</a></p>
        <div class="description__-nN65w descriptionBox"><div class="Box__brJthC" id="type${i}">Select the runner type for <!-- -->${name}<!-- --> sessions.</div></div><div role="dialog"><h1 class="prc-Dialog-Title-M-iPn" id="edit${i}">Edit runner type for ${name}</h1></div>
        <div class="descriptionBox"><p class="Text__9H1KOo" id="when${i}">When enabled, repositories can specify their own runner via their ${['copilot-setup-steps', 'copilot-code-review'][i]}.yml file.</p></div>`).join('')}
      <h3 class="Heading__toON9Z" id="configuration">Runner type configuration</h3><h3 class="Heading__toON9Z" id="customize">Allow repositories to customize the runner type</h3>`,
    checks: [...['Copilot cloud agent', 'Copilot code review'].flatMap((name, i) => [
      [`#select${i}`, `Select the default runner type for ${name} sessions. <span>Repositories in this organization will use the selected runner type unless overridden at the repository level.</span> <a>Learn about GitHub Actions runners.</a>`],
      [`#type${i}`, `Select the runner type for ${name} sessions.`], [`#edit${i}`, `Edit runner type for ${name}`],
      [`#when${i}`, `When enabled, repositories can specify their own runner via their ${['copilot-setup-steps', 'copilot-code-review'][i]}.yml file.`]]),
      ['#configuration', 'Runner type configuration'], ['#customize', 'Allow repositories to customize the runner type']]
  },
  {
    name: 'OrganizationのActionsの一般設定', url: `${GH}/organizations/octo-org/settings/actions`,
    body: `<h2 id="h0"> General actions permissions </h2><h2 id="h1"> Repository self-hosted runners </h2><h2 id="h2"> Custom images </h2><h2 id="h3"> Standard hosted runners </h2><h2 id="h4"> Fork pull request workflows in private and internal repositories </h2><p id="p0"> Choose which repositories are permitted to use GitHub Actions. </p><p id="p1"> Choose which repositories are allowed to create repository-level self-hosted runners. </p><p id="p2"> Choose the default settings for custom image retention in this enterprise. </p><p id="p3"> Choose if repositories are allowed to use standard hosted runner labels. If disabled, hosted runners can only be accessed via a runner group. </p><p id="p4"> Allow live debugging on self-hosted runners. Repositories must individually opt in. </p><p id="p5"> These settings apply to private and internal repositories. Repository administrators will only be able to change the settings that are enabled here. </p><p id="p6"> Repository administrators will only be able to change the default permissions to a more restrictive setting. </p><p><span id="choose">Choose the default repository settings for checks, workflow runs, statuses, artifacts, and logs.</span></p>
      <details open><summary role="button"><span class="Button-label"><span id="current">Not allowed</span></span></summary><details-menu class="SelectMenu" role="menu"><div class="SelectMenu-list">
        <button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m0"> Actions can be run by any repository in the organization </div></div></button><button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m1"> Actions can only be run by specifically selected repositories </div></div></button><button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m2"> GitHub Actions is disabled for all repositories in the organization </div></div></button><button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m3"> Repo-level self-hosted runners can be used by any repository in the organization </div></div></button><button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m4"> Repo-level self-hosted runners can be used by specifically selected repositories </div></div></button><button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m5"> Repo-level self-hosted runners are disabled for all repositories in the organization </div></div></button><button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m6"> Allow live debugging on self-hosted runners </div></div></button><button class="SelectMenu-item flex-items-start" role="menuitemradio"><div><div class="f5 text-bold">Allowed</div><div class="color-fg-muted" id="m7"> Do not allow live debugging on self-hosted runners </div></div></button>
        <button class="SelectMenu-item" role="menuitemradio"><div><div class="f5 text-bold" id="not"> Not allowed </div></div><span id="notButton"> Not allowed </span></button></div></details-menu></details>
      <label id="l0"> Maximum versions per image </label><label id="l1"> Unused version retention </label><label id="l2"> Maximum version age </label><label id="l3"> Disable for all repositories </label><div class="inputRow__ymSMsY"><span class="TextInput-wrapper"></span><span id="versions">versions</span></div><div class="inputRow__ymSMsY"><span id="days">days</span></div>`,
    checks: [
      ...["General actions permissions", "Repository self-hosted runners", "Custom images", "Standard hosted runners", "Fork pull request workflows in private and internal repositories"].map((key, i) => [`#h${i}`, key]),
      ...["Choose which repositories are permitted to use GitHub Actions.", "Choose which repositories are allowed to create repository-level self-hosted runners.", "Choose the default settings for custom image retention in this enterprise.", "Choose if repositories are allowed to use standard hosted runner labels. If disabled, hosted runners can only be accessed via a runner group.", "Allow live debugging on self-hosted runners. Repositories must individually opt in.", "These settings apply to private and internal repositories. Repository administrators will only be able to change the settings that are enabled here.", "Repository administrators will only be able to change the default permissions to a more restrictive setting."].map((key, i) => [`#p${i}`, key]),
      ...["Actions can be run by any repository in the organization", "Actions can only be run by specifically selected repositories", "GitHub Actions is disabled for all repositories in the organization", "Repo-level self-hosted runners can be used by any repository in the organization", "Repo-level self-hosted runners can be used by specifically selected repositories", "Repo-level self-hosted runners are disabled for all repositories in the organization", "Allow live debugging on self-hosted runners", "Do not allow live debugging on self-hosted runners"].map((key, i) => [`#m${i}`, key]),
      ...["Maximum versions per image", "Unused version retention", "Maximum version age", "Disable for all repositories"].map((key, i) => [`#l${i}`, key]),
      ['#choose', "Choose the default repository settings for checks, workflow runs, statuses, artifacts, and logs."], ['#current', 'Not allowed'], ['#not', 'Not allowed'], ['#notButton', 'Not allowed'], ['#versions', 'versions'], ['#days', 'days']]
  },
  {
    // セルフホストランナーの名前は、辞書の語と同じ文字にして、訳されないことを確かめる
    name: 'OrganizationのRunners', url: `${GH}/organizations/octo-org/settings/actions/runners`,
    body: `<div class="Subhead"><h2 class="Subhead-heading">Runners</h2><div class="Subhead-description" id="includes">Includes all runners across self-hosted and GitHub-hosted runners.</div></div><p class="mb-2" id="host"> Host your own runners and customize the environment used to run jobs in your GitHub Actions workflows. Runners added to this organization can be used to process jobs in multiple repositories in your organization. <a href="https://docs.github.com/x">Learn more about self-hosted runners</a>. </p>
      <input id="search" placeholder="Search runners" aria-label="Search runners"><experimental-action-menu><button id="runner-creation-menu-button"><span class="Button-content"><span class="Button-label" id="new">New runner</span></span></button>
        <ul id="runner-creation-menu-list" class="ActionListWrap"><li class="ActionListItem"><a class="ActionListContent" href="/x"><span class="ActionListItem-label" id="self"> New self-hosted runner </span><span class="ActionListItem-description" id="bring"> Bring your own infrastructure </span></a></li>
        <li class="ActionListItem"><button class="ActionListContent"><span class="ActionListItem-label" id="hosted"> New GitHub-hosted runner </span><span class="ActionListItem-description" id="pay"> Pay-as-you-go, customizable, secure, scaled &amp;<br> managed by GitHub </span><span class="ActionListItem-description color-fg-severe" id="only"> Only available on paid Team or Enterprise plans </span></button></li></ul></experimental-action-menu>
      <div id="runner-list" class="Box"><div class="Box-header d-flex"><span class="flex-1" id="runners">Runners</span><span class="col-1" id="status">Status</span></div><ul>
        <li class="Box-row d-flex"><span class="flex-1 d-flex"><div><div id="github-hosted-runners" class="h4"><a class="Link--primary Link" id="standard" href="/organizations/octo-org/settings/actions/github-hosted-runners">Standard GitHub-hosted runners</a></div><div class="color-fg-muted text-small" id="ready"> Ready-to-use runners managed by GitHub. <a href="https://docs.github.com/x">Learn more about GitHub-hosted runners</a>. </div></div></span><span class="col-1 d-flex"><svg></svg><span id="jobs">0 active jobs</span></span></li>
        <li class="Box-row d-flex"><span class="flex-1 d-flex"><div><div class="h4"><a class="Link--primary Link" id="runner" href="/organizations/octo-org/settings/actions/runners/5">Star</a></div><span class="Label" id="runnerLabel">Projects</span></div></span></li></ul></div>`,
    checks: [['#includes', "Includes all runners across self-hosted and GitHub-hosted runners."], ['#host', "Host your own runners and customize the environment used to run jobs in your GitHub Actions workflows. Runners added to this organization can be used to process jobs in multiple repositories in your organization. <a>Learn more about self-hosted runners</a>."],
      ['#new', 'New runner'], ['#self', 'New self-hosted runner'], ['#bring', 'Bring your own infrastructure'], ['#hosted', 'New GitHub-hosted runner'], ['#only', 'Only available on paid Team or Enterprise plans'],
      ['#runners', 'Runners'], ['#status', 'Status'], ['#standard', 'Standard GitHub-hosted runners'], ['#ready', "Ready-to-use runners managed by GitHub. <a>Learn more about GitHub-hosted runners</a>."], ['#jobs', '{count} active jobs', { count: 0 }]],
    aria: [['#search', 'Search runners']], keeps: [['#runner', 'Star'], ['#runnerLabel', 'Projects']],
    extra: (dict) => assert.equal(flat(page.text('#pay')), flat(dict['Pay-as-you-go, customizable, secure, scaled &'] + dict['managed by GitHub']))
  },
  {
    name: 'OrganizationのRunner groups', url: `${GH}/organizations/octo-org/settings/actions/runner-groups`,
    body: `<p class="mb-0 px-2" id="control"> Control access to your runners by specifying the repositories that are able to use your shared organization runners. New runners will be automatically assigned to the default group if no other group is specified. </p><a class="btn btn-primary" id="new" href="/x"> New runner group </a><input id="search" aria-label="Search runner groups">
      <div class="Box"><div class="Box-header d-flex"><div class="flex-1" id="group"> Group </div><div class="col-2" id="runners"> Runners </div></div><ul><li class="Box-row d-flex"><div class="d-flex flex-1"><div class="d-flex">
        <a id="runner-group-1" class="Link--primary Link" href="/organizations/octo-org/settings/actions/runner-groups/1">Default</a><span class="Label Label--secondary" id="default">Default</span></div><span class="text-small color-fg-muted" id="selected"> Selected repositories (0), excluding public repositories </span></div>
        <details open><summary role="button"></summary><details-menu class="dropdown-menu" aria-label="Show More" id="more"><details open><summary class="dropdown-item btn-link" id="remove"> Remove group </summary><details-dialog class="Box" aria-label="Remove group"><h1 class="Box-title" id="title">Remove group</h1>
        <div class="Box-body"><p id="removing"> Removing a runner group permanently removes it from your organization. </p></div><button class="Button--danger"><span class="Button-content"><span class="Button-label" id="confirm">Remove this runner group</span></span></button></details-dialog></details></details-menu></details></li>
        <li class="Box-row d-flex"><a id="runner-group-3" class="Link--primary Link" href="/organizations/octo-org/settings/actions/runner-groups/3">Star</a></li></ul></div>`,
    checks: [['#control', "Control access to your runners by specifying the repositories that are able to use your shared organization runners. New runners will be automatically assigned to the default group if no other group is specified."],
      ['#new', 'New runner group'], ['#group', 'Group'], ['#runners', 'Runners'], ['#default', 'Default'], ['#selected', 'Selected repositories ({count}), excluding public repositories', { count: 0 }],
      ['#remove', 'Remove group'], ['#title', 'Remove group'], ['#removing', "Removing a runner group permanently removes it from your organization."], ['#confirm', 'Remove this runner group']],
    aria: [['#search', 'Search runner groups'], ['#more', 'Show More']], keeps: [['#runner-group-1', 'Default'], ['#runner-group-3', 'Star']]
  },
  ...['new', '3'].map((id) => ({
    // 詳細の見出しのグループ名は、辞書の語と同じ文字にして、訳されないことを確かめる
    name: `OrganizationのRunner groupの${id === 'new' ? '作成' : '詳細'}`, url: `${GH}/organizations/octo-org/settings/actions/runner-groups/${id}`,
    body: `<div class="Subhead"><h2 class="Subhead-heading"><a href="/organizations/octo-org/settings/actions/runner-groups">Runner groups</a> / <span class="css-truncate css-truncate-target" id="heading">${id === 'new' ? 'New Runner Group' : 'Star'}</span></h2></div>
      <form class="d-flex flex-column js-runner-group-form"><label class="f3 text-normal" id="name">Group name</label><div class="f3 text-normal" id="repositoryAccess">Repository access</div>
        <label><div class="select-menu-item" role="menuitemradio"><div class="select-menu-item-text"><span class="select-menu-item-heading">Selected repositories</span><span class="text-normal description" id="r1"> Runners can be used by specifically selected repositories. </span></div></div></label>
        <label><div class="select-menu-item" role="menuitemradio"><div class="select-menu-item-text"><span class="select-menu-item-heading">All repositories</span><span class="text-normal description" id="r2"> Runners can be used by public and private repositories. </span></div></div></label>
        <div class="js-runner-group-targets-count"><span class="mr-1 color-fg-muted"><span id="noneSelected">No repositories selected</span></span><button aria-labelledby="pick"></button><span class="prc-TooltipV2-Tooltip-tLeuB" id="pick">Select repositories</span></div>
        <div class="Box-row"><span class="text-bold"><label id="allow">Allow public repositories</label></span><div class="color-fg-muted pt-1" id="public"> Runners can be used by public repositories. Allowing self-hosted or image-generation runners on public repositories and allowing workflows on public forks introduces a significant security risk. <a href="https://docs.github.com/x">Learn more about self-hosted runners.</a> </div></div>
        <div class="f3 text-normal" id="workflowAccess">Workflow access</div><span class="color-fg-muted mb-2" id="control"> Control how these runners are used by restricting them to specific workflows. <a href="https://docs.github.com/x">Learn more about managing runner groups.</a> </span>
        <label><div class="select-menu-item" role="menuitemradio"><div class="select-menu-item-text"><span class="select-menu-item-heading" id="w0">Selected workflows</span><span class="text-normal description" id="w1"> Restrict these runners to specific workflow files. </span></div></div></label>
        <label><div class="select-menu-item" role="menuitemradio"><div class="select-menu-item-text"><span class="select-menu-item-heading">All workflows</span><span class="text-normal description" id="w2"> Any workflow can use these runners. </span></div></div></label>
        <selected-item-count><div id="count"><span> 2 </span> selected <span hidden> workflow </span><span id="workflows"> workflows </span></div></selected-item-count>
        <details open><summary role="button" aria-label="Configure workflows" id="configure"></summary><details-dialog role="dialog"><label class="text-normal" id="enter"> Enter the workflow files allowed to use this runner group: </label><p class="text-small color-fg-muted" id="references"> References are mandatory: branches, tags, and SHAs are allowed. </p>
          <div class="Box-footer"><div class="text-small color-fg-muted" id="managing"> Learn more about <a href="https://docs.github.com/x">managing access to runner groups</a></div></div></details-dialog></details>
        <p class="color-fg-danger text-small" id="you">You have selected a public repository, please check the "Allow public repositories" checkbox.</p><p class="color-fg-danger text-small" id="vnet">It is not safe to use Larger Runners with VNET injection enabled in public repositories. Public repositories can potentially run dangerous code on runners with access to your internal network via a vNet by creating a pull request that executes the code in a workflow.</p></form>
      <div class="Box"><div class="blankslate"><h3>There are no runners configured</h3><p id="using"><a href="https://docs.github.com/x">Learn more about using runners</a> to run actions on your own servers.</p></div></div>`,
    checks: [...(id === 'new' ? [['#heading', 'New Runner Group']] : []), ['#name', 'Group name'], ['#repositoryAccess', 'Repository access'], ['#r1', 'Runners can be used by specifically selected repositories.'], ['#r2', 'Runners can be used by public and private repositories.'],
      ['#noneSelected', 'No repositories selected'], ['#pick', 'Select repositories'], ['#allow', 'Allow public repositories'], ['#public', "Runners can be used by public repositories. Allowing self-hosted or image-generation runners on public repositories and allowing workflows on public forks introduces a significant security risk. <a>Learn more about self-hosted runners.</a>"],
      ['#workflowAccess', 'Workflow access'], ['#control', "Control how these runners are used by restricting them to specific workflows. <a>Learn more about managing runner groups.</a>"], ['#w0', 'Selected workflows'],
      ['#w1', 'Restrict these runners to specific workflow files.'], ['#w2', 'Any workflow can use these runners.'], ['#workflows', 'selected workflows'], ['#enter', 'Enter the workflow files allowed to use this runner group:'],
      ['#references', 'References are mandatory: branches, tags, and SHAs are allowed.'], ['#managing', 'Learn more about <a>managing access to runner groups</a>'],
      ['#you', 'You have selected a public repository, please check the "Allow public repositories" checkbox.'], ['#vnet', "It is not safe to use Larger Runners with VNET injection enabled in public repositories. Public repositories can potentially run dangerous code on runners with access to your internal network via a vNet by creating a pull request that executes the code in a workflow."],
      ['#using', '<a>Learn more about using runners</a> to run actions on your own servers.']],
    aria: [['#configure', 'Configure workflows']], keeps: id === 'new' ? [] : [['#heading', 'Star']],
    extra: (dict) => assert.equal(flat(page.text('#count')), flat(`2${dict['selected workflow']}${dict['selected workflows']}`))
  })),
  {
    name: 'OrganizationのActions caches', url: `${GH}/organizations/octo-org/settings/actions/caches`,
    body: `<div class="table-list-header-toggle states"><strong id="count">0 caches</strong></div><button><span class="Button-label"><span id="sort">Largest size</span></span></button><ul><li><a class="ActionListContent" href="?sort=x"><span class="ActionListItem-label" id="small"> Smallest size </span></a></li></ul>
      <div class="blankslate"><h2 class="blankslate-heading" id="none">No repository uses caches</h2><p id="nothing">Nothing has been cached by workflows running in any repositories of this organization.</p></div>`,
    checks: [['#count', '{count} caches', { count: 0 }], ['#sort', 'Largest size'], ['#small', 'Smallest size'], ['#none', 'No repository uses caches'], ['#nothing', "Nothing has been cached by workflows running in any repositories of this organization."]]
  },
  {
    name: 'OrganizationのOIDCのカスタムプロパティ', url: `${GH}/organizations/octo-org/settings/actions/oidc-configuration`,
    body: `<label id="template">Subject claim template</label><div class="sectionContainer__pNZVij"><h3 class="sectionTitle__psdiaG" id="claims">Custom property claims</h3><p class="subtitleText__mvylBC" id="specify">Specify which custom properties should be included as claims in the OIDC token.</p></div>
      <h3 id="select">Select custom properties for inclusion</h3><p id="custom-property-inclusions" class="Text__9H1KOo">Manage the included custom properties.</p><button><span class="prc-Button-Label-FWkx3" id="open">Select custom properties</span></button><button><span class="prc-Button-Label-FWkx3" id="save">Save custom property claims</span></button>
      <div role="dialog"><label id="picker-filter-label" class="FormControl-label sr-only">Filter custom properties</label><ul role="listbox" aria-label="Custom properties list" id="list"><li class="prc-ActionList-ActionListItem-So4vC item__R8wLih" role="option"><span class="prc-ActionList-ItemLabel-81ohH" id="property">Star</span></li></ul><button><span class="prc-Button-Label-FWkx3" id="choose">Select</span></button></div>`,
    checks: [['#template', 'Subject claim template'], ['#claims', 'Custom property claims'], ['#specify', "Specify which custom properties should be included as claims in the OIDC token."],
      ['#select', 'Select custom properties for inclusion'], ['#custom-property-inclusions', 'Manage the included custom properties.'], ['#open', 'Select custom properties'], ['#save', 'Save custom property claims'],
      ['#picker-filter-label', 'Filter custom properties'], ['#choose', 'Select']],
    aria: [['#list', 'Custom properties list']], keeps: [['#property', 'Star']]
  },
  {
    name: 'OrganizationのActionsポリシーの一覧', url: `${GH}/organizations/octo-org/settings/actions/rules`,
    body: `<div class="f5 text-bold"><a class="color-fg-default" id="policy" href="/organizations/octo-org/settings/actions/rules/1">Star</a></div><span class="text-small color-fg-muted mr-1"><span id="count">3 actions policies</span></span><span class="text-small color-fg-muted mr-1"><span id="one">1 actions policy</span></span>`,
    checks: [['#count', '{count} actions policies', { count: 3 }], ['#one', '1 actions policy']], keeps: [['#policy', 'Star']]
  },
  ...['rules', 'actions/rules'].map((path) => ({
    name: `OrganizationのSettings > ${path} > insightsで一致がないとき`, url: `${GH}/organizations/octo-org/settings/${path}/insights`,
    body: `<label class="FormControl-label sr-only" id="filter">Filter rules insights</label><div class="blankslate"><h2 class="blankslate-heading" id="none">No rule evaluations matched your search</h2><p id="try">Try expanding your search or creating a new ruleset in evaluate mode</p></div>`,
    checks: [['#filter', 'Filter rules insights'], ['#none', 'No rule evaluations matched your search'], ['#try', "Try expanding your search or creating a new ruleset in evaluate mode"]]
  })),
  {
    name: 'Organizationのプロフィール', url: `${GH}/organizations/octo-org/settings/profile`,
    body: `<p id="type" class="tmp-mt-4">Please type <strong>octo-org</strong> to confirm.</p><p id="delete" class="Banner-title"> Deleting the <strong>octo-org</strong> organization will delete all of its repositories. The <strong>octo-org</strong> username will be unavailable for 90 days. </p>
      <span class="form-checkbox-details"><span id="business" class="note">This business — not <strong>octocat</strong> (your user account), will own and/or control any content posted to the organization</span></span>`,
    checks: [['#type', 'Please type <strong>{owner}</strong> to confirm.', NWO],
      ['#delete', 'Deleting the <strong>{owner}</strong> organization will delete all of its repositories. The <strong>{owner}</strong> username will be unavailable for {count} days.', { ...NWO, count: 90 }],
      ['#business', 'This business — not <strong>{user}</strong> (your user account), will own and/or control any content posted to the organization', { user: 'octocat' }]]
  },
  {
    name: 'メンバー権限', url: `${GH}/organizations/octo-org/settings/member_privileges`,
    body: `<p id="enabled" class="note"> If enabled, all users with read access can create and comment on discussions in octo-org’s repositories. </p>
      ${[['2 members have', '7 repositories'], ['2 members have', '1 repository'], ['1 member has', '7 repositories'], ['1 member has', '1 repository']].map(([members, repositories], i) => `<div id="change${i}" class="Overlay-body"> This may change the permission that the organization’s ${members} on its ${repositories}. <form></form></div>`).join('')}`,
    checks: [['#enabled', 'If enabled, all users with read access can create and comment on discussions in {owner}’s repositories.', NWO],
      ['#change0', 'This may change the permission that the organization’s {count} members have on its {count2} repositories.', { count: 2, count2: 7 }],
      ['#change1', 'This may change the permission that the organization’s {count} members have on its 1 repository.', { count: 2 }],
      ['#change2', 'This may change the permission that the organization’s 1 member has on its {count} repositories.', { count: 7 }],
      ['#change3', 'This may change the permission that the organization’s 1 member has on its 1 repository.']]
  },
  {
    name: 'OrganizationのCode quality', url: `${GH}/organizations/octo-org/settings/code-quality`,
    body: `<div class="Subhead"><p class="color-fg-muted" id="about">Find and fix code quality issues like code coverage, maintainability risks, reliability problems, and more. Get quality insights directly in your development workflow with Copilot-powered autofix.</p></div>
      <div class="content__3V6eAr"><h2 class="heading__naHypZ" id="banner">Build resilient code, at scale</h2><button aria-haspopup="true"><span id="enable">Enable Code Quality</span></button></div>
      <ul role="menu"><li role="menuitem"><span class="prc-ActionList-ItemLabel-x" id="none">No repositories</span><span class="prc-ActionList-Description-x" id="disabled">Code Quality will be disabled on all current and future repositories.</span></li>
        <li role="menuitem"><span class="prc-ActionList-Description-x" id="keep">Maintains access for currently enabled repositories and allows future changes.</span></li></ul>
      <h2 class="h3" id="faq">Frequently asked questions</h2><div class="accordion__eg-_1M"><h3><button><span class="triggerText__x"><span class="f4" id="q1">What happens once I turn on code quality scanning?</span></span></button></h3>
        <h3><button><span class="triggerText__x"><span class="f4" id="q2">Does Code Quality use AI?</span></span></button></h3><div role="region"><div class="color-fg-muted FAQContent__pfa5Bu" id="a2">Along with standard findings that are detected using the default CodeQL query suite, Code Quality also uses AI to detect additional findings, labeled as AI findings.</div></div>
        <h3><button><span class="triggerText__x"><span class="f4" id="q3">What quality rules and languages are supported?</span></span></button></h3></div>`,
    checks: [
      ['#about', 'Find and fix code quality issues like code coverage, maintainability risks, reliability problems, and more. Get quality insights directly in your development workflow with Copilot-powered autofix.'],
      ['#banner', 'Build resilient code, at scale'],
      ['#enable', 'Enable Code Quality'],
      ['#none', 'No repositories'],
      ['#disabled', 'Code Quality will be disabled on all current and future repositories.'],
      ['#keep', 'Maintains access for currently enabled repositories and allows future changes.'],
      ['#faq', 'Frequently asked questions'],
      ['#q1', 'What happens once I turn on code quality scanning?'],
      ['#q2', 'Does Code Quality use AI?'],
      ['#a2', 'Along with standard findings that are detected using the default CodeQL query suite, Code Quality also uses AI to detect additional findings, labeled as AI findings.'],
      ['#q3', 'What quality rules and languages are supported?']
    ]
  },
  {
    // ユーザー名・ラベル・ブランチ名・マイルストーン名は、固定の語と同じ文字にして、訳されないことを確かめる
    name: '以前の形のPR画面の履歴と見出し', url: `${REPO}/pull/1`,
    body: `<main><div class="fgColor-muted summaryContainer__6Iz7T9" id="open"><a class="prc-Link-Link-x" href="/label">label</a> <!-- -->wants to merge 1 commit into<div class="branches__3hqMzX"><a class="branchName__a prc-BranchName-BranchName-x" href="/octo-org/demo/tree/main">branch</a><span class="prc-TooltipV2-Tooltip-x">octo-org/demo:branch</span><span>from </span><div><a class="branchName__a prc-BranchName-BranchName-x" href="/octo-org/demo/tree/from">from</a></div></div></div>
      <div class="fgColor-muted summaryContainer__6Iz7T9" id="merged"><a href="/octocat">octocat</a> <!-- -->merged 5 commits into<div class="branches__3hqMzX"><a class="prc-BranchName-BranchName-x" href="/octo-org/demo/tree/main">main</a></div></div>
      ${[
        ['draft', 'marked this pull request as draft'], ['ready', 'marked this pull request as ready for review'], ['self', 'self-requested a review'],
        ['ask', 'requested a review from <a href="/x"><span class="Link--primary text-bold">reviewed</span></a>'],
        ['commit', 'merged commit <a href="/octo-org/demo/commit/abc1234"><code class="Link--primary">abc1234</code></a> into <span class="commit-ref"><span class="base-ref"><span class="css-truncate-target">branch</span></span></span>'],
        ['delete', 'deleted the <span class="commit-ref"><span class="css-truncate">label</span></span> branch'],
        ['unknown', 'Release'], ['pinned', 'Pinned']
      ].map(([id, html]) => `<div class="TimelineItem-body"><div class="d-flex"><div class="flex-auto"><div class="flex-auto" id="${id}"><a class="author" href="/reviewed" data-hovercard-type="user">reviewed</a> ${html} <a href="#e"><relative-time>now</relative-time></a></div></div></div></div>`).join('')}
      ${[
        ['commits', 'added <span class="">2</span> commits'], ['commit1', 'added <span class="">1</span> commit'], ['close', 'closed this'], ['closeIn', 'closed this in <code><a href="/octo-org/demo/commit/abc1234">abc1234</a></code>'], ['reopen', 'reopened this'],
        ['assign', 'self-assigned this'], ['label1', 'added the <a class="IssueLabel" href="/octo-org/demo/labels/label">label</a> label'],
        ['label2', 'added <a class="IssueLabel" href="/octo-org/demo/labels/added">added</a> <a class="IssueLabel" href="/octo-org/demo/labels/into">into</a> labels'],
        ['milestone', 'added this to the <a class="Link--primary" href="/octo-org/demo/milestone/2">milestone</a> milestone'],
        ['title', 'changed the title <del class="markdown-title">label</del> <ins class="markdown-title">branch</ins>']
      ].map(([id, html]) => `<div class="TimelineItem-body" id="${id}"><a class="author" href="/label" data-hovercard-type="user">label</a> ${html} <a href="#e"><relative-time>now</relative-time></a></div>`).join('')}
      <div class="TimelineItem-body"><div id="mention"><strong class="author">label</strong> mentioned this pull request <a href="#e">now</a></div><div class="mt-2"><div class="flex-auto"><a class="Link--primary" id="other" href="/octo-org/demo/issues/2">Release</a></div></div></div>
      ${[['approve', 'approved these changes'], ['request', 'requested changes'], ['suggest', 'suggested changes'], ['review', 'reviewed']]
        .map(([id, text]) => `<div class="TimelineItem-body d-flex"><div class="flex-auto" id="${id}"><strong><a class="author" href="/label" data-hovercard-type="user">label</a></strong> ${text} <span class="color-fg-muted"><a href="#e">now</a></span></div><div><a class="Button" href="/octo-org/demo/pull/1/files/abc1234"><span class="Button-label" id="view-${id}">View reviewed changes</span></a></div></div>`).join('')}
      <div class="timeline-comment-header"><h3><div id="comment"><strong><a class="author" href="/label" data-hovercard-type="user">label</a></strong> commented <a href="#e">now</a></div></h3></div><div class="markdown-body" id="text"><p>Release</p></div></main>`,
    checks: ['approve', 'request', 'suggest', 'review'].map((id) => [`#view-${id}`, 'View reviewed changes']),
    keeps: [['#other', 'Release'], ['#text', 'Release'], ['#unknown', 'reviewed Release now'], ['#pinned', 'reviewed Pinned now']],
    extra: (dict) => {
      const same = (id, expected) => assert.equal(flat(page.text(`#${id}`)), flat(expected), id);
      same('open', `label${dict['wants to merge 1 commit into']}branchocto-org/demo:branch${dict.from}from`);
      same('merged', `octocat${fill(dict['merged {count} commits into'], { count: 5 })}main`);
      same('draft', `reviewed${dict['marked this pull request as draft']}now`);
      same('ready', `reviewed${dict['marked this pull request as ready for review']}now`);
      same('self', `reviewed${dict['self-requested a review']}now`);
      same('ask', `reviewed${dict['requested a review from']}reviewednow`);
      same('commit', `reviewed${dict['merged commit']}abc1234${dict.into}branchnow`);
      same('delete', `reviewed${dict['deleted the']}label${dict.branch}now`);
      same('commits', `label${fill(dict['added {count} commits'], { count: 2 })}now`);
      same('commit1', `label${dict['added <span>1</span> commit']}now`);
      same('close', `label${dict['closed this pull request']}now`);
      same('closeIn', `label${dict['closed this pull request in']}abc1234now`);
      same('reopen', `label${dict['reopened this pull request']}now`);
      same('assign', `label${dict['self-assigned this pull request']}now`);
      same('label1', `label${dict['added the']}label${dict.label}now`);
      same('label2', `label${dict.added}addedinto${dict.labels}now`);
      same('milestone', `label${dict['added this pull request to the']}milestone${dict.milestone}now`);
      same('title', `label${dict['changed the title']}labelbranchnow`);
      same('mention', `label${dict['mentioned this pull request']}now`);
      same('approve', `label${dict.approved}now`);
      same('request', `label${dict['requested changes']}now`);
      same('suggest', `label${dict['suggested changes']}now`);
      same('review', `label${dict.reviewed}now`);
      same('comment', `label${dict['left a comment']}now`);
    }
  },
  {
    name: '以前の形のPR画面のコメント欄と右の欄', url: `${REPO}/pull/1`,
    body: `<main><button id="try"><span>Try the Overview page</span></button>
      <review-thread-collapsible><a class="text-mono Link--primary" id="file" href="/octo-org/demo/pull/1/files">Release</a><span class="Label Label--secondary" id="resolved">Resolved</span><button id="reply">Reply...</button><button id="resolve"><span>Resolve conversation</span></button><button id="unresolve"><span>Unresolve conversation</span></button></review-thread-collapsible>
      <div class="mergePartialContainer__x"><div class="contentLayout__x"><p class="fgColor-muted" id="changes">2 changes requested by reviewers with write access.</p><p id="change">1 change requested by reviewers with write access.</p></div><button id="requested"><span>1 requested change</span></button></div>
      <div id="issue-comment-box"><p class="CommentBox-placeholder" id="placeholder">Add your comment here...</p><action-bar><div class="ActionBar-item"><tool-tip id="bold">Bold</tool-tip></div></action-bar>
        <div class="text-small color-fg-muted mt-3"><span id="remember">Remember, contributions to this repository should follow its <a href="/octo-org/demo/blob/main/x.md">code of conduct</a>.</span></div>
        <div class="protip" id="patch"><strong>ProTip!</strong> Add <a href="/octo-org/demo/pull/1.patch">.patch</a> or <a href="/octo-org/demo/pull/1.diff">.diff</a> to the end of URLs for Git’s plaintext views.</div>
        <div class="protip" id="files"><strong>ProTip!</strong> Add comments to specific lines under <a href="/octo-org/demo/pull/1/files">Files changed</a>.</div></div>
      <div class="discussion-sidebar-item sidebar-assignee js-discussion-sidebar-item"><span id="reviewer"><a class="assignee" href="/x" data-hovercard-type="user">Release</a></span><span id="reviewer2"><a class="assignee" href="/x"><span>None yet</span></a></span><tool-tip id="again">Re-request review</tool-tip>
        <div class="py-2 d-flex"><span class="mr-1" id="progress">Still in progress?</span><details open><details-dialog><h3 class="Box-title" id="convert">Convert this pull request to draft?</h3><div class="flash" id="subscribed">People who are already subscribed will not be unsubscribed.</div></details-dialog></details></div></div>
      <div class="discussion-sidebar-item js-discussion-sidebar-item"><div class="js-issue-labels d-flex flex-wrap" id="nolabels">None yet</div></div>
      <div class="discussion-sidebar-item js-discussion-sidebar-item"><div class="js-issue-labels d-flex flex-wrap"><a class="IssueLabel" id="label" href="/octo-org/demo/labels/x">None yet</a></div></div>
      <development-menu><form class="js-issue-sidebar-form"><p id="close">Successfully merging this pull request may close these issues.</p><div class="js-updatable-content"><p id="none">None yet</p><a id="issue" href="/octo-org/demo/issues/2">Release</a></div></form></development-menu>
      <div class="thread-subscription-status"><p class="reason" id="reason">You’re receiving notifications because your review was requested.</p></div></main>`,
    checks: [['#try', 'Try the Overview page'], ['#resolved', 'Resolved'], ['#reply', 'Reply...'], ['#resolve', 'Resolve conversation'], ['#unresolve', 'Unresolve conversation'],
      ['#changes', '{count} changes requested by reviewers with write access.', { count: 2 }], ['#change', '1 change requested by reviewers with write access.'], ['#requested', '1 requested change'],
      ['#placeholder', 'Add your comment here...'], ['#bold', 'Bold'], ['#remember', 'Remember, contributions to this repository should follow its <a>code of conduct</a>.'],
      ['#patch', '<strong>ProTip!</strong> Add <a>.patch</a> or <a>.diff</a> to the end of URLs for Git’s plaintext views.'],
      ['#files', '<strong>ProTip!</strong> Add comments to specific lines under <a>Files changed</a>.'], ['#again', 'Re-request review'], ['#progress', 'Still in progress?'],
      ['#convert', 'Convert this pull request to draft?'], ['#subscribed', 'People who are already subscribed will not be unsubscribed.'], ['#nolabels', 'None yet'],
      ['#close', 'Successfully merging this pull request may close these issues.'], ['#none', 'None yet'], ['#reason', 'You’re receiving notifications because your review was requested.']],
    keeps: [['#file', 'Release'], ['#reviewer', 'Release'], ['#reviewer2', 'None yet'], ['#label', 'None yet'], ['#issue', 'Release']]
  },
  {
    // アーティファクト名とユーザー名は、固定の語と同じ文字にして、訳されないことを確かめる
    name: 'PRの概要のアーティファクト', url: `${REPO}/pull/1`,
    body: `<section><div class="body__vE2hGh listBody__MUwGE4"><ul>${[['1', 'Current commit', 'updated'], ['2', 'Outdated', 'octocat'], ['3', 'No associated commit', 'bot']].map(([n, state, login]) => `<li class="row__uvksAs"><a class="prc-Link-Link-x" href="/octo-org/demo/pull/1/artifacts/${n}"><span class="heading__fe1aIM"><span class="name__BXsyuy" id="name${n}">Current commit</span><span class="prc-Label-Label-qG-Zu" id="state${n}">${state}</span></span>
      <span class="description__kJ9zbg"><span class="Attribution__MrgXEr Compact__Ev_sLA" id="by${n}"><span>Added by <span class="Login__a14Ncl">${login}</span>${n === '3' ? '' : '<span>,</span>'}</span>${n === '3' ? '<span><span class="prc-Label-Label-x">bot</span></span><span>on behalf of octocat,</span>' : ''}<span>updated<!-- --> <time>Dec 18, 2026</time></span></span></span></a></li>`).join('')}</ul></div>
      <div class="footer__8dneun"><a class="footerLink__aI7_Mm" id="all" href="/octo-org/demo/pull/1/artifacts">View all artifacts</a></div></section>
      <div class="body__vE2hGh"><div class="status__BYeWk7"><span id="loading">Loading artifacts…</span></div></div><div class="body__vE2hGh"><div class="status__BYeWk7"><span id="failed">Artifacts could not be loaded.</span></div></div>
      <a href="/octo-org/demo/pull/1"><span class="prc-Label-Label-x" id="other">Outdated</span></a>`,
    checks: [['#state1', 'Current commit'], ['#state2', 'Outdated'], ['#state3', 'No associated commit'], ['#all', 'View all artifacts'], ['#loading', 'Loading artifacts…'], ['#failed', 'Artifacts could not be loaded.']],
    keeps: [['#name1', 'Current commit'], ['#name2', 'Current commit'], ['#name3', 'Current commit'], ['#other', 'Outdated']],
    extra: (dict) => {
      for (const [n, login] of [['1', 'updated'], ['2', 'octocat']]) assert.equal(flat(page.text(`#by${n}`)), flat(`${dict['Added by']}${login},${dict['artifact updated']}Dec 18, 2026`));
      assert.equal(flat(page.text('#by3')), flat(`${dict['Added by']}bot${dict.Bot === 'Bot' ? 'bot' : dict.Bot}${fill(dict['on behalf of {user},'], { user: 'octocat' })}${dict['artifact updated']}Dec 18, 2026`));
    }
  },
  {
    name: 'PRのアーティファクトのタブ', url: `${REPO}/pull/1/artifacts/2`,
    body: `<nav><input type="text" id="filter" placeholder="Filter artifacts" aria-label="Filter artifacts"><a href="/octo-org/demo/pull/1/artifacts/2"><span class="SidebarArtifactName__I8wQy9" id="side">Outdated</span><span class="prc-Label-Label-x" id="old">Outdated</span></a><div class="emptySearchResultsItem__0JPUos" id="nomatch">No artifacts match your search</div></nav>
      <div id="artifacts-content" role="region"><section class="Artifact__A5ShNf"><h2 id="selected-artifact-heading">Outdated</h2><p class="Attribution__MrgXEr" id="by"><span>Added by <span class="Login__a14Ncl">updated</span><span>,</span></span><span>updated <time>Dec 18, 2026</time></span></p>
        <div class="FileHeader__sacVza"><div class="FileHeaderActions__FSY_ll"><span class="Commit__jPwsTi"><span id="on">Generated on</span><a class="Sha__CO32P6" href="/octo-org/demo/commit/abc1234">abc1234</a><span id="behind">(3 commits behind)</span></span><span class="prc-TooltipV2-Tooltip-x" id="actions">Artifact actions</span></div></div>
        <div class="FileHeaderActions__FSY_ll"><span class="Commit__jPwsTi"><span id="behind1">(1 commit behind)</span></span></div><div class="FileHeaderActions__FSY_ll"><span class="Commit__jPwsTi"><span id="notcurrent">(not the current commit)</span></span></div><div class="FileHeaderActions__FSY_ll"><span id="nocommit">No associated commit</span></div>
        <span class="Warning__MTpyAU" id="warning">Previewing runs this code, which may send its contents to external sites.</span><span class="Unavailable__L4HHP3"><span id="unavailable">Preview unavailable</span></span>
        <div class="FileBody__L39M4C"><div class="markdown-body" id="content"><h1>Outdated</h1><p>Current commit</p></div></div><pre class="Source__5XvExU" id="source">Outdated</pre></section></div>
      <div class="prc-Blankslate-Blankslate-x"><h2 id="context">Add context to your code review</h2><p class="prc-Blankslate-Description-x" id="reports">Reports, diagrams, and other supporting material help reviewers understand your changes.</p><p class="prc-Blankslate-Description-x" id="publish">Publish an artifact to this pull request from your tools or workflows to see it here.</p><a href="https://gh.io/x"><span class="Link--inTextBlock" id="learn">Learn more about artifacts</span></a></div>
      <div class="prc-Blankslate-Blankslate-x"><h2 id="missing">404 - Artifact not found</h2><p class="prc-Blankslate-Description-x" id="requested">The requested artifact could not be found.</p></div><h2 id="unable">Unable to load artifacts</h2>
      <button><span id="shownav">Show artifact navigation</span></button><ul role="menu"><li role="menuitem" id="delete">Delete artifact</li></ul>
      <div role="dialog"><span id="default">Show preview by default</span><p class="SettingsDescription__dpK7F7" id="auto">Automatically run HTML artifacts when you open them.</p></div><button aria-label="HTML preview settings" id="settings"></button>
      <div role="alertdialog"><h1 id="title">Delete artifact</h1><h2 class="prc-Dialog-Subtitle-x" id="confirm">Delete <strong>Delete</strong> and all its versions? This action cannot be undone.</h2><section class="prc-Banner-Banner-x"><div id="gone">This artifact is no longer available, or you no longer have permission to delete it.</div></section><button id="button"><span>Delete</span></button></div>`,
    checks: [['#old', 'Outdated'], ['#nomatch', 'No artifacts match your search'], ['#on', 'Generated on'], ['#behind', '({count} commits behind)', { count: 3 }], ['#behind1', '(1 commit behind)'],
      ['#notcurrent', '(not the current commit)'], ['#nocommit', 'No associated commit'], ['#actions', 'Artifact actions'], ['#warning', 'Previewing runs this code, which may send its contents to external sites.'],
      ['#unavailable', 'Preview unavailable'], ['#context', 'Add context to your code review'], ['#reports', 'Reports, diagrams, and other supporting material help reviewers understand your changes.'],
      ['#publish', 'Publish an artifact to this pull request from your tools or workflows to see it here.'], ['#learn', 'Learn more about artifacts'], ['#missing', '404 - Artifact not found'],
      ['#requested', 'The requested artifact could not be found.'], ['#unable', 'Unable to load artifacts'], ['#shownav', 'Show artifact navigation'], ['#delete', 'Delete artifact'], ['#title', 'Delete artifact'],
      ['#default', 'Show preview by default'], ['#auto', 'Automatically run HTML artifacts when you open them.'], ['#gone', 'This artifact is no longer available, or you no longer have permission to delete it.'], ['#button', 'Delete']],
    keeps: [['#side', 'Outdated'], ['#selected-artifact-heading', 'Outdated'], ['#content', 'OutdatedCurrent commit'], ['#source', 'Outdated'], ['#confirm strong', 'Delete']],
    extra: (dict) => {
      assert.equal(page.document.querySelector('#filter').placeholder, dict['Filter artifacts']);
      assert.equal(page.document.querySelector('#settings').getAttribute('aria-label'), dict['HTML preview settings']);
      assert.equal(flat(page.text('#by')), flat(`${dict['Added by']}updated,${dict['artifact updated']}Dec 18, 2026`));
      assert.equal(flat(page.text('#confirm')), flat(`${dict['Delete the artifact']}Delete${dict['and all its versions? This action cannot be undone.']}`));
    }
  },
  ...['', '/members'].map((tab) => ({
    // チーム名とユーザー名は、辞書の語や、文の一部と同じ文字にして、訳されないことを確かめる
    name: `Organizationのチームのメンバー（${tab || 'タブなし'}）`, url: `${GH}/orgs/octo-org/teams/star${tab}`,
    body: `<div class="Layout"><div class="Layout-sidebar"><div class="border-bottom"><h2 id="name">Invite</h2></div><p class="description" id="description">Change role</p></div>
      <div id="team-members"><span class="sr-only" id="shown">1 member shown.</span><button id="add"><span class="Button-label">Add a member</span></button>
      <button class="js-membership-tab" id="child"><span class="Button-label">0 child team members</span></button><button id="child1"><span class="Button-label">1 child team member</span></button>
      <input type="checkbox" id="all" aria-label="Select all team members"><button id="selected"><span>1 member selected</span></button><button id="selected2"><span>12 members selected</span></button>
      <div class="table-list-header-toggle"><details open><summary id="role"> Role </summary><details-menu role="menu"><div class="select-menu-header"><span class="select-menu-title" id="filter">Filter by role</span></div>
        <a class="select-menu-item" role="menuitem" href="/orgs/octo-org/teams/star?query="><div class="select-menu-item-text" id="everyone">Everyone</div></a></details-menu></details></div>
      <ul><li><button><span id="change">Change role</span></button></li><li><button><span id="remove">Remove from team</span></button></li></ul>
      <ul><li class="member-list-item"><a class="f4" href="/Invite" id="member">Invite</a><span class="f5 color-fg-muted" id="login">Invite</span></li></ul></div></div>
      <dialog open id="add-team-member"><h1 id="addTitle">Add a member</h1><strong id="addTo">Add member to Star & Fork</strong><div id="search-instructions">Search by username, full name or email address</div>
        <ul id="team-invite-complete-results"><li role="option" id="candidate"><span>Invite</span></li></ul><button id="invite"><span>Invite</span></button><div class="js-add-members-loading-state"><span><span class="sr-only" id="loading2">Loading</span></span></div></dialog>
      <div class="auto-search-group"><span><span class="sr-only" id="loading">Loading</span></span></div>
      <dialog open id="change-role-dialog"><h1 id="roleTitle"> Change the team role of octocat? </h1><div class="flash flash-warn" id="owners"> This action has no effect on Organization owners. </div><form><p id="new">Select a new role:</p>
        <label>Maintainer</label><p class="note" id="maintainer"> Can add and remove team members and create child teams. </p><p class="note" id="none"> Has no administrative permissions on the team. </p></form></dialog>
      <dialog open id="remove-member-dialog"><h1 id="removeTitle"> Removing 1 member from Star & Fork </h1><h1 id="removeTitle2"> Removing 3 members from Star & Fork </h1>
        <div class="flash flash-warn" id="forks"> Removing members from the Star & Fork team will also delete their forks of any private Star & Fork-owned repositories. This may take up to 24 hours to occur. </div>
        <div><p id="following">The following members will be removed:</p><ul><li class="confirm-removal-list-item" id="target"> Invite </li></ul></div><button id="removeAll"><span>Remove members</span></button></dialog>`,
    checks: [['#loading', 'Loading'], ['#loading2', 'Loading'], ['#shown', '1 member shown.'], ['#add', 'Add a member'], ['#child', '{count} child team members', { count: 0 }], ['#child1', '1 child team member'], ['#selected', '1 member selected'],
      ['#selected2', '{count} members selected', { count: 12 }], ['#role', 'Role'], ['#filter', 'Filter by role'], ['#everyone', 'Everyone in the team'], ['#change', 'Change role'], ['#remove', 'Remove from team'],
      ['#addTitle', 'Add a member'], ['#addTo', 'Add member to {team}', { team: 'Star & Fork' }], ['#search-instructions', 'Search by username, full name or email address'], ['#invite', 'Invite'],
      ['#roleTitle', 'Change the team role of {user}?', { user: 'octocat' }], ['#owners', 'This action has no effect on Organization owners.'], ['#new', 'Select a new role:'],
      ['#maintainer', 'Can add and remove team members and create child teams.'], ['#none', 'Has no administrative permissions on the team.'], ['#removeTitle', 'Removing 1 member from {team}', { team: 'Star & Fork' }],
      ['#removeTitle2', 'Removing {count} members from {team}', { count: 3, team: 'Star & Fork' }],
      ['#forks', 'Removing members from the {team} team will also delete their forks of any private {team}-owned repositories. This may take up to 24 hours to occur.', { team: 'Star & Fork' }],
      ['#following', 'The following members will be removed:'], ['#removeAll', 'Remove members']],
    aria: [['#all', 'Select all team members']],
    keeps: [['#name', 'Invite'], ['#description', 'Change role'], ['#member', 'Invite'], ['#login', 'Invite'], ['#candidate', 'Invite'], ['#target', 'Invite']]
  })),
  {
    name: 'Organizationのチームの子チーム', url: `${GH}/orgs/octo-org/teams/star/teams`,
    body: `<div class="orgs-help-shelf"><h1 id="title">Seamless communication with teams</h1><p class="orgs-help-lead" id="lead">Teams are a great way for groups of people to communicate and work on code together. Take a look at why they’re great.</p>
      <h2 id="access">Flexible repository access</h2><p id="access2">You can add repositories to your teams with more flexible levels of access (Admin, Write, Read).</p>
      <h2 id="join">Request to join teams</h2><p id="join2"> Members can quickly request to join any team. An owner or team maintainer can approve the request. </p>
      <h2 id="mentions">Team mentions</h2><p id="mentions2">Use team @mentions (ex. <strong>@github/design</strong> for the entire team) in any comment, issue, or pull request.</p>
      <details open><summary class="btn btn-primary" id="add"> Add a team </summary><details-dialog id="dialog" role="dialog" aria-label="Add a team"><div class="blankslate"><h3 id="addTo">Add a team to <strong>Star</strong></h3>
        <p id="child">Teams will become a child of Star & Fork.</p><p><a href="https://docs.github.com/articles/about-teams" id="more">Learn more</a></p></div><h3>Unknown text <strong id="team">Star</strong></h3>
        <ul id="child-team-results"><li role="option" id="candidate"><span>Star</span></li></ul></details-dialog></details><a class="btn" href="https://docs.github.com/articles/about-teams" id="learn"> Learn more about teams </a></div>
      <input id="search" placeholder="Search by team name or create a new team">`,
    checks: [['#title', 'Seamless communication with teams'], ['#lead', 'Teams are a great way for groups of people to communicate and work on code together. Take a look at why they’re great.'], ['#access', 'Flexible repository access'], ['#access2', 'You can add repositories to your teams with more flexible levels of access (Admin, Write, Read).'], ['#join', 'Request to join teams'], ['#join2', 'Members can quickly request to join any team. An owner or team maintainer can approve the request.'], ['#mentions', 'Team mentions'], ['#mentions2', 'Use team @mentions (ex. <strong>@github/design</strong> for the entire team) in any comment, issue, or pull request.'], ['#add', 'Add a team'], ['#addTo', 'Add a team to <strong>{team}</strong>', { team: 'Star' }], ['#child', 'Teams will become a child of {team}.', { team: 'Star & Fork' }], ['#more', 'Learn more'], ['#learn', 'Learn more about teams']],
    aria: [['#dialog', 'Add a team']],
    keeps: [['#team', 'Star'], ['#candidate', 'Star']]
  },
  {
    name: 'Organizationのチームのリポジトリ', url: `${GH}/orgs/octo-org/teams/star/repositories`,
    body: `<h3 id="title">Repositories with access</h3><div class="auto-search-group"><input id="find" aria-label="Find a repository"><span><span class="sr-only" id="loading">Loading</span></span></div>
      <details open><summary class="btn btn-primary" id="add"> Add repository </summary><details-dialog id="dialog" role="dialog" aria-label="Add repository to Star & Fork"><div class="Box-header"><h3 class="Box-title" id="boxTitle">Add repository to Star & Fork</h3></div>
        <div class="f3 text-center" id="addTo"> Add repository to <strong id="team">Star</strong><p id="only">Only repositories that you have admin privileges for can be added.</p></div>
        <ul id="repo-popup"><li role="option" id="candidate"><span>Star</span></li></ul><button id="submit"> Add repository to team </button></details-dialog></details>
      <div id="org-team-repositories"><div class="blankslate"><h3 id="none">This team doesn’t have any repositories.</h3></div><ul><li><a href="/octo-org/Star" id="repo">Star</a><p id="about">Add repository</p></li></ul></div>`,
    checks: [['#title', 'Repositories with access'], ['#loading', 'Loading'], ['#add', 'Add repository'], ['#boxTitle', 'Add repository to {team}', { team: 'Star & Fork' }], ['#only', 'Only repositories that you have admin privileges for can be added.'], ['#submit', 'Add repository to team'], ['#none', 'This team doesn’t have any repositories.']],
    aria: [['#dialog', 'Add repository to {team}', { team: 'Star & Fork' }], ['#find', 'Find a repository']],
    keeps: [['#team', 'Star'], ['#candidate', 'Star'], ['#repo', 'Star'], ['#about', 'Add repository']],
    extra: (dict) => assert.ok(page.text('#addTo').trim().startsWith(`${dict['Add repository to']} Star`), page.text('#addTo'))
  },
  {
    name: 'Organizationのチームのプロジェクト', url: `${GH}/orgs/octo-org/teams/star/projects`,
    body: `<h1 class="sr-only" id="title">Star & Fork projects</h1><nav id="views" aria-label="Projects views"></nav><label class="sr-only" id="searchLabel"> Search all projects </label>
      <dialog open><h1 id="update"> Update team collaborator permissions </h1><scrollable-region><div class="Overlay-body" id="willAdd"> This team currently has no access permissions on this project. To provide access to the project, the team "Star & Fork" will be added as a collaborator with read permissions. </div></scrollable-region><button><span id="addTeam">Add team as collaborator</span></button></dialog>
      <dialog open><scrollable-region><div class="Overlay-body" id="willRemove"> This team currently has access permissions to this project. If this project is removed, "Star & Fork" access will be revoked and the team will no longer be able to access the project. </div></scrollable-region><button><span id="removeTeam">Remove team as collaborator</span></button></dialog>
      <select-panel id="projects-select-menu"><button><span id="link">Link a project</span></button><dialog open><h1 id="linkTitle"> Link projects </h1><h2 id="linkAbout"> Link a project from the organization to this team </h2>
        <span class="FormControl-input-leadingVisualWrap"><span><span class="sr-only" id="loading">Loading</span></span></span><div class="Overlay-body"><ul role="listbox"><li role="none"><button role="option" id="candidate"><span>Star</span></button></li></ul><div class="SelectPanel-emptyPanel"><h2 id="empty">No projects found</h2></div></div></dialog></select-panel>
      <div id="memexes-results"><span class="sr-only" id="projects-search-results-text"> 3 open and 1 closed projects found. </span><ul><li><a href="/orgs/octo-org/projects/1" id="project">Star</a><a href="/orgs/octo-org/projects/2" id="project2">Fork projects</a></li></ul>
        <div class="blankslate"><h2 class="blankslate-heading" id="quick"> Provide quick access to relevant projects. </h2><p class="blankslate-description" id="view">Add projects from your organization to view them here.</p></div></div>`,
    checks: [['#title', '{team} projects', { team: 'Star & Fork' }], ['#searchLabel', 'Search all projects'], ['#update', 'Update team collaborator permissions'], ['#willAdd', 'This team currently has no access permissions on this project. To provide access to the project, the team "{team}" will be added as a collaborator with read permissions.', { team: 'Star & Fork' }], ['#addTeam', 'Add team as collaborator'], ['#willRemove', 'This team currently has access permissions to this project. If this project is removed, "{team}" access will be revoked and the team will no longer be able to access the project.', { team: 'Star & Fork' }], ['#removeTeam', 'Remove team as collaborator'], ['#link', 'Link a project'], ['#linkTitle', 'Link projects'], ['#linkAbout', 'Link a project from the organization to this team'], ['#empty', 'No projects found'], ['#loading', 'Loading'], ['#projects-search-results-text', '{count} open and {count2} closed projects found.', { count: 3, count2: 1 }], ['#quick', 'Provide quick access to relevant projects.'], ['#view', 'Add projects from your organization to view them here.']],
    aria: [['#views', 'Projects views']],
    keeps: [['#candidate', 'Star'], ['#project', 'Star'], ['#project2', 'Fork projects']]
  },
  {
    name: 'OrganizationのチームのCopilotのカスタマイズ', url: `${GH}/orgs/octo-org/teams/star/copilot`,
    body: `<div class="Layout-sidebar"><div class="border-bottom"><h2 id="name">Star</h2></div><p class="description" id="description">Star</p></div><h1 class="Subhead-heading" id="title">Customize Copilot for your team</h1>
      <div class="Subhead-description" id="about">The Copilot plugins this team's direct members get from day one. Doesn't apply to members of child teams.</div><div class="blankslate"><h2 id="need">Team customizations need Copilot</h2>
      <p class="blankslate-description" id="members">Members of octo-org need Copilot Business or Copilot Enterprise to get this team's customizations.</p><a href="/organizations/octo-org/settings/copilot" id="settings">Organization Copilot settings</a></div>`,
    checks: [['#title', 'Customize Copilot for your team'], ['#about', "The Copilot plugins this team's direct members get from day one. Doesn't apply to members of child teams."], ['#need', 'Team customizations need Copilot'], ['#members', "Members of {owner} need Copilot Business or Copilot Enterprise to get this team's customizations.", { owner: 'octo-org' }], ['#settings', 'Organization Copilot settings']],
    keeps: [['#name', 'Star'], ['#description', 'Star']]
  },
  ...['/settings', '/organizations/octo-org/settings'].map((base) => ({
    // 削除済みリポジトリの一覧と、復元の確認ダイアログ
    name: `削除済みリポジトリ（${base}）`, url: `${GH}${base}/deleted_repositories`,
    body: `<h2 id="title">Deleted Repositories</h2><div class="Box"><div class="Box-body text-center"><strong id="none">No recoverable repositories were found for octo-org.</strong><p id="hour">It may take up to an hour for repositories to be displayed here. You can only restore repositories that are not forks, or have not been forked. <a href="https://docs.github.com/x">Learn more about restoring deleted repositories</a></p></div></div>
      <div class="flash" id="flash"> It may take up to an hour for repositories to be displayed here. You can only restore repositories that are not forks, or have not been forked. <a href="https://docs.github.com/x">Learn more about restoring deleted repositories</a></div>
      <div class="Box-row"><span class="flex-auto" id="repo">Restore</span><span class="js-restore-status" id="status"> Deleted <relative-time datetime="2026-12-15T00:00:00Z"></relative-time> by octocat </span>
        <details open><summary class="btn btn-sm" id="restore"> Restore </summary><details-dialog id="dialog" aria-label="Are you sure you want to restore octocat/Star?"><h3 class="Box-title" id="sure">Are you sure you want to restore octocat/Star?</h3>
          <div class="Box-body"><p id="private">This repository will be in a private state when it is restored. To change this state, go to settings once the repo is restored.</p><p id="permissions">Any team or collaborator permissions that previously existed for this repository will not be restored. If you require specific team or collaborator permissions, you will need to configure them in settings.</p><button id="submit"> I understand, restore this repository </button></div></details-dialog></details></div>`,
    checks: [['#title', 'Deleted Repositories'], ['#none', 'No recoverable repositories were found for {user}.', { user: 'octo-org' }], ['#hour', "It may take up to an hour for repositories to be displayed here. You can only restore repositories that are not forks, or have not been forked. <a>Learn more about restoring deleted repositories</a>"],
      ['#flash', "It may take up to an hour for repositories to be displayed here. You can only restore repositories that are not forks, or have not been forked. <a>Learn more about restoring deleted repositories</a>"],
      ['#restore', 'Restore'], ['#sure', 'Are you sure you want to restore {owner}/{repo}?', { owner: 'octocat', repo: 'Star' }], ['#private', "This repository will be in a private state when it is restored. To change this state, go to settings once the repo is restored."],
      ['#permissions', "Any team or collaborator permissions that previously existed for this repository will not be restored. If you require specific team or collaborator permissions, you will need to configure them in settings."],
      ['#submit', 'I understand, restore this repository']],
    aria: [['#dialog', 'Are you sure you want to restore {owner}/{repo}?', { owner: 'octocat', repo: 'Star' }]],
    keeps: [['#repo', 'Restore']],
    extra: (dict) => assert.equal(flat(page.text('#status')), flat(dict.Deleted + dict['by {user}'].replace('{user}', 'octocat')))
  })),
  {
    name: 'Organizationの監査ログの設定', url: `${GH}/orgs/octo-org/audit-log/event_settings`,
    body: `<nav id="nav" aria-label="Audit Log"></nav><div class="Subhead"><h2 class="Subhead-heading" id="title">Disclose actor IP addresses in audit logs</h2></div>
      <form><div class="form-checkbox"><input type="checkbox" id="ip"><label for="ip" id="enable">Enable source IP disclosure</label><p class="note" id="note"> Enabling will allow you to view IP addresses of current members for organization audit log events. As this feature makes your users' IP addresses automatically available, you should review this change with your legal team to determine whether any user notification is required. When enabled at the enterprise level it will be automatically enabled for all organizations owned by the enterprise, the reverse is not true. </p></div></form>`,
    checks: [['#title', 'Disclose actor IP addresses in audit logs'], ['#enable', 'Enable source IP disclosure'],
      ['#note', "Enabling will allow you to view IP addresses of current members for organization audit log events. As this feature makes your users' IP addresses automatically available, you should review this change with your legal team to determine whether any user notification is required. When enabled at the enterprise level it will be automatically enabled for all organizations owned by the enterprise, the reverse is not true."]],
    aria: [['#nav', 'Audit Log']]
  },
  {
    name: 'Organizationの個人アクセストークンの設定（きめ細かい）', url: `${GH}/organizations/octo-org/settings/personal-access-tokens`,
    body: `<div class="Subhead"><div class="Subhead-heading" id="title"> Personal access tokens </div></div><nav id="nav" aria-label="Personal Access tokens categories navigation"></nav>
      <p id="default"> By default, fine-grained personal access tokens cannot access content owned by your organization via the Public API or Git. This includes both public and private resources such as repositories. </p>
      <p id="api"> API and Git access will be allowed using approved organization member's fine-grained personal access tokens </p>
      <h3 id="approval">Require approval of fine-grained personal access tokens</h3>
      <p id="review"> Access requests by organization members can be subject to review by administrator before approval. </p>
      <div class="form-checkbox"><label id="admin"><input type="radio"> Require administrator approval </label></div>
      <p id="all"> All access requests by organization members to this organization must be approved before the token is usable. </p>
      <div class="form-checkbox"><label id="noadmin"><input type="radio"> Do not require administrator approval </label></div>
      <p id="immediately"> Tokens requested for this organization will work immediately, and organization members are not required to provide a justification when creating the token. </p>
      <div class="form-checkbox"><label id="allow"><input type="radio"> Allow access via fine-grained personal access tokens </label></div>
      <div class="form-checkbox"><label id="restrict"><input type="radio"> Restrict access via fine-grained personal access tokens </label></div>
      <p id="restrict2"> Organization members will not be allowed to access your organization using a fine-grained personal access token </p>
      <div class="form-checkbox"><label id="expire"><input type="radio"> Fine-grained personal access tokens must expire </label></div>
      <p id="select"> Select a maximum lifetime for fine-grained personal access tokens to be allowed to access your organizations. </p>
      <h3 id="life">Set maximum lifetimes for personal access tokens</h3>
      <div class="form-checkbox-details"><select id="limit" aria-label="Select the maximum lifetime for fine-grained personal access tokens"><option>7 days</option></select><input type="number" id="custom" aria-label="Enter a custom maximum lifetime for fine-grained personal access tokens">
        <small id="between">between 1 and 366 days</small></div><input type="submit" name="commit" value="Save" id="save">`,
    checks: [['#title', 'Personal access tokens'], ['#between', 'between {count} and {count2} days', { count: 1, count2: 366 }],
      ['#default', "By default, fine-grained personal access tokens cannot access content owned by your organization via the Public API or Git. This includes both public and private resources such as repositories."],
      ['#api', "API and Git access will be allowed using approved organization member's fine-grained personal access tokens"],
      ['#approval', "Require approval of fine-grained personal access tokens"],
      ['#review', "Access requests by organization members can be subject to review by administrator before approval."],
      ['#admin', "Require administrator approval"],
      ['#all', "All access requests by organization members to this organization must be approved before the token is usable."],
      ['#noadmin', "Do not require administrator approval"],
      ['#immediately', "Tokens requested for this organization will work immediately, and organization members are not required to provide a justification when creating the token."],
      ['#allow', "Allow access via fine-grained personal access tokens"],
      ['#restrict', "Restrict access via fine-grained personal access tokens"],
      ['#restrict2', "Organization members will not be allowed to access your organization using a fine-grained personal access token"],
      ['#expire', "Fine-grained personal access tokens must expire"],
      ['#select', "Select a maximum lifetime for fine-grained personal access tokens to be allowed to access your organizations."],
      ['#life', "Set maximum lifetimes for personal access tokens"]],
    aria: [['#nav', 'Personal Access tokens categories navigation'], ['#limit', 'Select the maximum lifetime for fine-grained personal access tokens'], ['#custom', 'Enter a custom maximum lifetime for fine-grained personal access tokens']],
    // nameの付いた送信ボタンの表示は、そのまま送信されるので訳さない
    extra: () => assert.equal(page.document.querySelector('#save').value, 'Save')
  },
  {
    name: 'Organizationの個人アクセストークンの設定（クラシック）', url: `${GH}/organizations/octo-org/settings/personal-access-tokens?tab=classic`,
    body: `<div class="Subhead"><div class="Subhead-heading" id="title"> Personal access tokens </div></div><nav id="nav" aria-label="Personal Access tokens categories navigation"></nav>
      <h3 id="classic">Restrict personal access tokens (classic) from accessing your organizations</h3>
      <p id="default"> By default, personal access tokens (classic) can access content owned by your organization via the GitHub API or Git over HTTPS. This includes both public and private resources such as repositories. </p>
      <p id="api"> API and Git access will be allowed using an organization member's personal access token (classic) </p>
      <p id="control"> Control the maximum lifetime for personal access tokens (classic) in your organizations. If set, your organization members can only use personal access tokens (classic) against your resources if the tokens are set to expire within the period you provide. <a href="https://docs.github.com/x">Learn more about token expiration policies.</a> </p>
      <div class="form-checkbox"><label id="allow"><input type="radio"> Allow access via personal access tokens (classic) </label></div>
      <div class="form-checkbox"><label id="restrict"><input type="radio"> Restrict access via personal access tokens (classic) </label></div>
      <p id="restrict2"> Organization members will not be allowed to access your organization using a personal access token (classic) </p>
      <div class="form-checkbox"><label id="expire"><input type="radio"> Personal access tokens (classic) must expire </label></div>
      <p id="select"> Select a maximum lifetime for personal access tokens (classic) to be allowed to access your organizations. </p>
      <h3 id="life">Set maximum lifetimes for personal access tokens</h3>
      <div class="form-checkbox-details"><select id="limit" aria-label="Select the maximum lifetime for personal access tokens (classic)"><option>7 days</option></select><input type="number" id="custom" aria-label="Enter a custom maximum lifetime for personal access tokens (classic)">
        <small id="between">between 1 and 366 days</small></div><input type="submit" name="commit" value="Save" id="save">`,
    checks: [['#title', 'Personal access tokens'], ['#between', 'between {count} and {count2} days', { count: 1, count2: 366 }],
      ['#classic', "Restrict personal access tokens (classic) from accessing your organizations"],
      ['#default', "By default, personal access tokens (classic) can access content owned by your organization via the GitHub API or Git over HTTPS. This includes both public and private resources such as repositories."],
      ['#api', "API and Git access will be allowed using an organization member's personal access token (classic)"],
      ['#control', "Control the maximum lifetime for personal access tokens (classic) in your organizations. If set, your organization members can only use personal access tokens (classic) against your resources if the tokens are set to expire within the period you provide. <a>Learn more about token expiration policies.</a>"],
      ['#allow', "Allow access via personal access tokens (classic)"],
      ['#restrict', "Restrict access via personal access tokens (classic)"],
      ['#restrict2', "Organization members will not be allowed to access your organization using a personal access token (classic)"],
      ['#expire', "Personal access tokens (classic) must expire"],
      ['#select', "Select a maximum lifetime for personal access tokens (classic) to be allowed to access your organizations."],
      ['#life', "Set maximum lifetimes for personal access tokens"]],
    aria: [['#nav', 'Personal Access tokens categories navigation'], ['#limit', 'Select the maximum lifetime for personal access tokens (classic)'], ['#custom', 'Enter a custom maximum lifetime for personal access tokens (classic)']],
    // nameの付いた送信ボタンの表示は、そのまま送信されるので訳さない
    extra: () => assert.equal(page.document.querySelector('#save').value, 'Save')
  },
  {
    // トークン名・ユーザー名・リポジトリ名は、辞書の語と同じ文字にして、訳されないことを確かめる
    name: 'Organizationの個人アクセストークンの一覧', url: `${GH}/organizations/octo-org/settings/personal-access-tokens/active`,
    body: `<div class="Subhead"><div class="Subhead-heading" id="title">Fine-grained personal access tokens</div></div>
      <input id="q" placeholder="Search token names or filter with owner:, repository:, permission:" aria-label="Search token names or filter with owner:, repository:, permission:">
      <div class="select-all-dropdown"><label><span id="tokens">Tokens</span></label></div><button><span id="selected">1 token selected…</span></button><button><span id="selected2">3 tokens selected…</span></button>
      <details open><summary>Owner</summary><details-menu role="menu"><div class="SelectMenu-title" id="byOwner">Filter by owner</div><label class="SelectMenu-item" role="menuitemradio"><input type="radio" name="owner" id="org-members-clear"><div><div id="clear">Clear</div></div></label>
        <label class="SelectMenu-item" role="menuitemradio"><input type="radio" name="owner"><div><div class="text-bold" id="ownerItem">Star</div><div class="color-fg-muted" id="ownerName">Fork</div></div></label></details-menu></details>
      <details open><summary>Repository</summary><details-menu role="menu"><div class="SelectMenu-title" id="byRepo">Filter by repository</div><label class="SelectMenu-item" role="menuitemradio"><input type="radio" name="repository" id="org-repositories-clear"><div><div id="clear2">Clear</div></div></label>
        <label class="SelectMenu-item" role="menuitemradio"><input type="radio" name="repository" id="repository-Star"><div><div id="repoItem">Star</div></div></label></details-menu></details>
      <details open><summary>Permissions</summary><details-menu role="menu"><div class="SelectMenu-title" id="byPermission">Filter by permission</div><input id="permissions" placeholder="Filter permissions"><div class="SelectMenu-divider" id="divider">Repository</div>
        <label class="SelectMenu-item" role="menuitemradio"><input type="radio" name="permission"><div><div id="actions">Actions</div><div class="color-fg-muted" id="read">read</div></div></label>
        <label class="SelectMenu-item" role="menuitemradio"><input type="radio" name="permission"><div><div>Actions</div><div class="color-fg-muted" id="write">write</div></div></label></details-menu></details>
      <ul><li class="js-bulk-actions-item"><label><input type="checkbox"></label><a id="grant-1" href="/organizations/octo-org/settings/personal-access-tokens/1">Star</a><p id="tokenId"> Token ID: 12345678. </p><p id="expires"> Expires on Tue, Sep 28 2027 </p>
        <a class="text-bold" id="user" href="/Star">Star</a><small class="last-used" id="used">Last used within the last 4 months</small></li><li><small class="last-used" id="used2">Last used within the last week</small></li></ul>
      <modal-dialog role="dialog"><h1 id="revokeTitle">Revoke access for 1 token?</h1><h1 id="revokeTitle2">Revoke access for 3 tokens?</h1><p id="following">Access will be <strong>revoked</strong> for the following tokens:</p><ul><li class="confirm-removal-list-item" id="target"> Star </li></ul>
        <p id="reason">Please provide a reason:</p><input id="reasonInput" aria-label="Type in a reason for revoking the personal access token(s)."></modal-dialog>`,
    checks: [['#title', 'Fine-grained personal access tokens'], ['#tokens', 'Tokens'], ['#selected', '1 token selected…'], ['#selected2', '{count} tokens selected…', { count: 3 }], ['#byOwner', 'Filter by owner'], ['#clear', 'Clear'],
      ['#byRepo', 'Filter by repository'], ['#clear2', 'Clear'], ['#byPermission', 'Filter by permission'], ['#divider', 'Repository'], ['#read', 'Read'], ['#write', 'Write role'], ['#tokenId', 'Token ID: {count}.', { count: 12345678 }],
      ['#expires', 'Expires on {date}', { date: 'Tue, Sep 28 2027' }], ['#used', 'Last used within the last {count} months', { count: 4 }], ['#used2', 'Last used within the last week'], ['#revokeTitle', 'Revoke access for 1 token?'],
      ['#revokeTitle2', 'Revoke access for {count} tokens?', { count: 3 }], ['#following', 'Access will be <strong>revoked</strong> for the following tokens:'], ['#reason', 'Please provide a reason:']],
    aria: [['#q', 'Search token names or filter with owner:, repository:, permission:'], ['#reasonInput', 'Type in a reason for revoking the personal access token(s).']],
    keeps: [['#grant-1', 'Star'], ['#user', 'Star'], ['#ownerItem', 'Star'], ['#ownerName', 'Fork'], ['#repoItem', 'Star'], ['#target', 'Star']]
  },
  {
    name: 'Organizationの個人アクセストークンのリクエスト', url: `${GH}/organizations/octo-org/settings/personal-access-token-requests`,
    body: `<div class="Subhead"><div class="Subhead-heading" id="title">Fine-grained personal access token requests</div></div><input id="q" aria-label="Filter fine-grained personal access tokens requests">
      <div class="select-all-dropdown"><label><span id="requests">Requests</span></label></div><div class="blankslate"><h2 id="none">There aren't any personal access token requests for this organization</h2></div>`,
    checks: [['#title', 'Fine-grained personal access token requests'], ['#requests', 'Requests'], ['#none', "There aren't any personal access token requests for this organization"]],
    aria: [['#q', 'Filter fine-grained personal access tokens requests']]
  },
  {
    name: 'Organizationの個人アクセストークンの詳細', url: `${GH}/organizations/octo-org/settings/personal-access-tokens/1`,
    body: `<div class="Subhead"><h2 class="Subhead-heading"><div class="d-flex"><div class="mr-2"><a href="/organizations/octo-org/settings/personal-access-tokens/active" id="back">Fine-grained personal access tokens</a> / </div><div><span class="css-truncate css-truncate-target" id="token">Star</span></div></div></h2></div>
      <modal-dialog role="dialog"><h1 id="revoke">Revoke token?</h1><form id="revoke-token-form"><div id="sure"> Are you sure you want to revoke access for the token "Star & Fork"? </div></form></modal-dialog>
      <div class="tmp-mt-3 tmp-mb-4"><div><span class="color-fg-muted" id="name"> Name: </span><span class="ml-2" id="nameValue"> Star </span></div><div><span class="color-fg-muted" id="id"> Token ID: </span><span class="ml-2"> 12345678 </span></div>
        <div><span class="color-fg-muted" id="owner"> Owner: </span><span class="ml-2"><a class="text-bold" href="/Star" id="ownerValue">Star</a></span></div><div><span class="color-fg-muted" id="created"> Created: </span></div>
        <div><span class="color-fg-muted" id="last"> Last used: </span><span class="ml-1" id="used"> Last used within the last 4 months </span></div></div>
      <h5 id="none">This token does not have any organization permissions.</h5><h5 id="access">Repository Access</h5><h5 id="all">This token has access to all current and future repositories owned by your organization.</h5>`,
    checks: [['#back', 'Fine-grained personal access tokens'], ['#revoke', 'Revoke token?'], ['#sure', 'Are you sure you want to revoke access for the token "{token}"?', { token: 'Star & Fork' }], ['#name', 'Name:'], ['#id', 'Token ID:'], ['#owner', 'Owner:'],
      ['#created', 'Created:'], ['#last', 'Last used:'], ['#used', 'Last used within the last {count} months', { count: 4 }], ['#none', 'This token does not have any organization permissions.'], ['#access', 'Repository Access'],
      ['#all', 'This token has access to all current and future repositories owned by your organization.']],
    keeps: [['#token', 'Star'], ['#nameValue', 'Star'], ['#ownerValue', 'Star']]
  },
  {
    name: 'Organizationのインストール済みGitHub App', url: `${GH}/organizations/octo-org/settings/installations`,
    body: `<h2>Installed GitHub Apps</h2><p id="manage"> Manage the access of apps installed on this organization here. Apps registered by this organization are managed separately under Registered GitHub Apps. </p><p id="augment"> GitHub Apps augment and extend your workflows on GitHub with commercial, open source, and homegrown tools. </p>
      <div class="Box-row"><span class="text-bold" id="app">Projects</span></div><h4 id="pending">Pending GitHub Apps installation requests</h4><p id="members">Members in your organization can request that GitHub Apps be installed. Pending requests are listed below.</p>`,
    checks: [['#manage', "Manage the access of apps installed on this organization here. Apps registered by this organization are managed separately under Registered GitHub Apps."], ['#augment', 'GitHub Apps augment and extend your workflows on GitHub with commercial, open source, and homegrown tools.'], ['#pending', 'Pending GitHub Apps installation requests'], ['#members', "Members in your organization can request that GitHub Apps be installed. Pending requests are listed below."]],
    keeps: [['#app', 'Projects']]
  },
  ...['/settings', '/organizations/octo-org/settings'].map((base) => ({
    // アプリ名と開発者名は、辞書の語と同じ文字にして、訳されないことを確かめる
    name: `インストール済みGitHub Appの設定（${base}）`, url: `${GH}${base}/installations/1`,
    body: `<h2 class="f2 text-normal" id="app">Projects</h2><div class="text-small color-fg-muted"><span class="tmp-mr-3" id="installed"> Installed <relative-time datetime="2026-12-21T00:00:00Z"></relative-time></span>
        <span class="tmp-mr-3" id="developed"> Developed by <a href="/Star" id="developer">Star</a></span></div>
      <ul><li class="Box-row" id="read"><svg></svg> <strong>Read</strong> access to metadata and pull requests </li><li class="Box-row" id="write"><svg></svg> <strong>Read</strong> and <strong>write</strong> access to actions, checks, and unknown things </li></ul>
      <label>All repositories</label><span class="FormControl-caption" id="all"> This applies to all current and future repositories owned by the resource owner. Also includes public repositories (read-only). </span><span class="FormControl-caption" id="selected"> Select at least one repository. Also includes public repositories (read-only). </span>
      <div class="integrations-repository-picker"><details open><summary role="button" id="open">Select repositories</summary><details-menu class="select-menu-modal" role="menu"><div id="repository-menu-list" class="select-menu-list">
        <button class="width-full select-menu-item" role="menuitem"><span class="text-bold" id="repo">Projects</span><span class="repo-desc" id="description">Star</span></button></div></details-menu></details>
        <div class="js-max-repository-warning flash" id="max"> Finish installing to select more than <strong>100</strong> repositories. </div><div class="js-min-repository-error" id="min"><span> Select at least one repository. </span></div></div>
      <div class="Box Box--danger"><div class="Box-row"><strong id="suspend">Suspend your installation</strong><div id="block"> This will block the app access to your resources. </div></div>
        <div class="Box-row"><strong id="uninstall">Uninstall "Star & Fork"</strong><div id="remove"> This will remove the app and revoke access to all resources. </div></div></div>`,
    checks: [['#installed', 'Installed'], ['#open', 'Select repositories'], ['#max', 'Finish installing to select more than <strong>{count}</strong> repositories.', { count: 100 }], ['#min', 'Select at least one repository.'], ['#all', "This applies to all current and future repositories owned by the resource owner. Also includes public repositories (read-only)."],
      ['#selected', "Select at least one repository. Also includes public repositories (read-only)."], ['#suspend', 'Suspend your installation'], ['#block', 'This will block the app access to your resources.'],
      ['#uninstall', 'Uninstall "{app}"', { app: 'Star & Fork' }], ['#remove', 'This will remove the app and revoke access to all resources.']],
    keeps: [['#app', 'Projects'], ['#developer', 'Star'], ['#repo', 'Projects'], ['#description', 'Star']],
    extra: (dict) => {
      assert.equal(flat(page.text('#developed')), flat(`${dict['Developed by']}Star`));
      const [read, write] = ['#read', '#write'].map((selector) => page.text(selector).toLowerCase());
      for (const word of [dict.Read, dict.Metadata, dict['Pull requests']]) assert.ok(read.includes(word.toLowerCase()), read);
      for (const word of [dict.Read, dict['Write role'], dict.Actions, dict.Checks, 'unknown things']) assert.ok(write.includes(word.toLowerCase()), write);
      assert.doesNotMatch(read + write, /access to/);
    }
  })),
  {
    name: 'OrganizationのOAuthアプリのポリシー', url: `${GH}/organizations/octo-org/settings/oauth_application_policy`,
    body: `<h2 id="title"> Third-party application access policy </h2><p id="policy"> Policy: <strong id="restricted">Access restricted</strong> <svg></svg></p><p id="only"> Only approved applications can access data in this organization. Applications owned by <strong>octo-org</strong> always have access. </p>
      <details open><summary class="btn btn-danger" id="removeButton"> Remove restrictions </summary><details-dialog aria-label="Are you sure?"><div class="flash flash-warn" id="about"> You’re about to remove all third-party application restrictions. Please read this carefully. </div>
        <p id="removing">Removing third-party application restrictions will immediately give member authorized applications access to private data in the <strong>octo-org</strong> organization.</p><p id="sure">Please be sure you want to do this.</p><button id="yes"> Yes, remove application restrictions </button></details-dialog></details>
      <h4 id="none">No pending requests</h4><p id="when"><svg></svg> When authorized, applications can act on behalf of organization members. Your access policy determines which applications can access data in your organization. <a href="https://docs.github.com/x">Read more about third-party access and organizations.</a> </p>`,
    checks: [['#title', 'Third-party application access policy'], ['#restricted', 'Access restricted'],
      ['#only', "Only approved applications can access data in this organization. Applications owned by <strong>{owner}</strong> always have access.", { owner: 'octo-org' }],
      ['#removeButton', 'Remove restrictions'], ['#about', 'You’re about to remove all third-party application restrictions. Please read this carefully.'],
      ['#removing', "Removing third-party application restrictions will immediately give member authorized applications access to private data in the <strong>{owner}</strong> organization.", { owner: 'octo-org' }],
      ['#sure', 'Please be sure you want to do this.'], ['#yes', 'Yes, remove application restrictions'], ['#none', 'No pending requests'],
      ['#when', "When authorized, applications can act on behalf of organization members. Your access policy determines which applications can access data in your organization. <a>Read more about third-party access and organizations.</a>"]],
    extra: (dict) => assert.equal(flat(page.text('#policy')), flat(dict['Policy:'] + dict['Access restricted']))
  },
  {
    name: 'PRのマージ方法のメニュー', url: `${REPO}/pull/1`,
    body: `<div class="prc-ButtonGroup-Item-x"><button aria-haspopup="true" aria-labelledby="tip"></button><span class="prc-TooltipV2-Tooltip-x" id="tip">Select merge method</span></div>
      <ul role="menu"><li role="menuitemradio"><span class="prc-ActionList-Description-x" id="merge">All commits from this branch will be added to the base branch via a merge commit.</span></li>
        <li role="menuitemradio"><span class="prc-ActionList-Description-x" id="squash">The 2 commits from this branch will be combined into one commit in the base branch.</span></li>
        <li role="menuitemradio"><span class="prc-ActionList-Description-x" id="squash1">The 1 commit from this branch will be added to the base branch.</span></li>
        <li role="menuitemradio"><span class="prc-ActionList-Description-x" id="rebase">The 2 commits from this branch will be rebased and added to the base branch.</span></li>
        <li role="menuitemradio"><span class="prc-ActionList-Description-x" id="rebase1">The 1 commit from this branch will be rebased and added to the base branch.</span></li></ul>`,
    checks: [['#tip', 'Select merge method'], ['#merge', 'All commits from this branch will be added to the base branch via a merge commit.'],
      ['#squash', 'The {count} commits from this branch will be combined into one commit in the base branch.', { count: 2 }],
      ['#squash1', 'The 1 commit from this branch will be added to the base branch.'],
      ['#rebase', 'The {count} commits from this branch will be rebased and added to the base branch.', { count: 2 }],
      ['#rebase1', 'The 1 commit from this branch will be rebased and added to the base branch.']]
  },
  {
    name: 'リポジトリの設定', url: `${REPO}/settings`,
    body: `<dialog id="visibility-menu-dialog-private"><div class="text-center"><p class="text-bold f3 mt-2" id="name">Releases</p><div id="counts" class="mt-2"><svg></svg> 34 stars <svg></svg> 1 watcher </div></div></dialog>
      <dialog id="repo-delete-menu-dialog"><h1 id="delete"> Delete octo-org/demo </h1><div class="text-center"><p class="text-bold f3 mt-2" id="name2">Tool</p><div id="counts2" class="mt-2"><svg></svg> 1 star <svg></svg> 2 watchers </div></div></dialog>
      <p id="rules"> <strong>2 branch protection rules</strong> will be disabled as part of this action </p><p id="rule"> <strong>1 branch protection rule</strong> will be disabled as part of this action </p>`,
    checks: [['#delete', 'Delete {owner}/{repo}', NWO], ['#rules', '<strong>{count} branch protection rules</strong> will be disabled as part of this action', { count: 2 }],
      ['#rule', '<strong>1 branch protection rule</strong> will be disabled as part of this action']],
    keeps: [['#name', 'Releases'], ['#name2', 'Tool']],
    extra: (dict) => {
      assert.equal(flat(page.text('#counts')), flat(fill(dict['{count} stars'], { count: 34 }) + dict['1 watcher']));
      assert.equal(flat(page.text('#counts2')), flat(dict['1 star'] + fill(dict['{count} watchers'], { count: 2 })));
    }
  }
];

// クラス名を「name__<hash>」「Module-module__name__<hash>」から「Module-module_<hash>_name」に書き換える。GitHubでは同じ画面でも、直接開いたか、
// リポジトリのトップから画面を移ったかで、どちらの書き方になるかが変わる。content.jsが部品の名前（Module）まで
// 指定しているものは、その名前にする
const CLASS_MODULES = Object.fromEntries([...readRepoFile('content.js').matchAll(/moduleClass\('(\w+)', '(\w+)'\)/g)].map(([, module, name]) => [name, module]));
function toModuleClass(name) {
  // <hash>には「_」が1つずつ入ることがある（「snippet__3_zHjl」）。「__」は区切りとみなす
  const [, module, local, hash] = name.match(/^(?:(\w+)-module__)?([\w-]+?)__([A-Za-z0-9-](?:(?!__)[\w-])*)$/) ?? [];
  if (!local || local.includes('-module')) return name;
  return `${module ?? CLASS_MODULES[local] ?? 'Module'}-module_${hash}_${local}`;
}
export function toModuleClasses(html) {
  return html.replace(/class="([^"]*)"/g, (_, names) => `class="${names.split(' ').map(toModuleClass).join(' ')}"`);
}

// 1つの言語の同梱の辞書で、すべての画面を確かめる。addSlashなら、URLの末尾に「/」を付ける。
// convertは、画面のHTMLを読み込む前に書き換える関数
export async function checkPages(code, addSlash, convert = (html) => html) {
  const dict = bundled(code);
  const expected = (key, values = {}) => {
    assert.ok(Object.hasOwn(dict, key), key);
    return flat(fill(dict[key], values));
  };
  for (const { name, url, body, checks = [], aria = [], keeps = [], extra, prepare } of PAGES) {
    const pageUrl = new URL(url);
    if (addSlash && !pageUrl.pathname.endsWith('/')) pageUrl.pathname += '/';
    page = await loadPage({ url: pageUrl.href, dict, settings: { language: code }, body: convert(body) });
    // HTMLでは作れない、隣り合った別々のテキストノードを足す
    if (prepare) {
      prepare(page.document);
      await page.settle();
    }
    for (const [selector, key, values] of checks) assert.equal(flat(page.text(selector)), expected(key, values), `${name} ${selector}`);
    for (const [selector, key, values] of aria) {
      assert.equal(flat(page.document.querySelector(selector).getAttribute('aria-label')), expected(key, values), `${name} ${selector}`);
    }
    for (const [selector, text] of keeps) assert.equal(page.text(selector).trim(), text, `${name} ${selector}`);
    extra?.(dict, code);
    page.close();
  }
}

// 言語を順番に割り振り、part番目（1から）のファイルで確かめる分を登録する。言語を増やしても、割り振りは自動で決まる
export const PAGE_TEST_PARTS = 3;
export function describePages(part) {
  describe('件数や名前を含む一覧・ボタン・設定の文', () => {
    afterEach(closePage);

    for (const [i, { code }] of JSON.parse(readRepoFile('languages.json')).languages.entries()) {
      if (i % PAGE_TEST_PARTS !== part - 1) continue;
      it(`${code}: 件数や名前を残して訳し、ユーザーが付けた名前は訳さない`, () => checkPages(code, false));
    }
  });
}
