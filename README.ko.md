# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHub UI Translator는 로컬 사전을 사용해 GitHub의 영어 UI를 일본어, 중국어 간체, 중국어 번체, 스페인어, 독일어, 브라질 포르투갈어, 한국어, 프랑스어, 러시아어 또는 우크라이나어로 번역하는 Chrome, Edge 및 Firefox용 브라우저 확장 프로그램입니다.
외부 번역 API나 클라우드 서비스에 의존하지 않으며 모든 번역은 브라우저 안에서 로컬로 처리됩니다.

![한국어 번역 결과](docs/images/screenshot-ko.png)

<details>
<summary>10개 언어의 스크린샷</summary>

첫 번째 행은 GitHub의 원본 영어 UI이며, 그 아래 각 행은 언어별 번역 결과입니다.

![10개 언어의 번역 결과](docs/images/languages.png)

</details>

## 주요 기능

- 페이지 내용이나 설정을 외부 서비스로 보내지 않고 모든 번역을 로컬에서 처리합니다
- 탐색 항목과 버튼 같은 GitHub의 고정 UI 문구만 번역하고 README, 이슈, 댓글, 코드 블록 등 사용자가 작성한 콘텐츠 영역은 제외합니다
- 확장 프로그램 팝업에서 번역을 간편하게 켜거나 끌 수 있습니다
- GitHub의 React 하이드레이션이 완료된 뒤 전역 헤더를 번역하여 전역 검색과 충돌할 가능성을 낮춥니다. 이 기능은 팝업에서 끌 수도 있습니다

## 문서

- [번역 범위(English)](docs/translation-scope.md) ([日本語](docs/translation-scope.ja.md))

## 제한 사항

- 현재 일본어, 중국어 간체, 중국어 번체, 스페인어, 독일어, 브라질 포르투갈어, 한국어, 프랑스어, 러시아어, 우크라이나어를 지원합니다. 번역 범위가 충분히 갖춰지는 대로 다른 언어도 추가할 예정입니다.
- GitHub에서 `<relative-time>`으로 표시하는 날짜와 상대 시간은 선택한 언어로 표시됩니다. 시간 앞뒤의 `opened` 같은 단어나 `3 commits`처럼 개수를 나타내는 문구는 영어로 남을 수 있습니다. 사용자 이름 등 사용자가 작성한 콘텐츠도 번역 대상에서 제외됩니다. 자세한 내용은 [번역 범위](docs/translation-scope.md)를 참고하세요.
- `github.com`에서 GitHub Enterprise Cloud를 지원합니다. 데이터 레지던시를 사용하는 경우 옵션 페이지의 "GitHub Enterprise" 탭에서 기업 호스트 이름(예: `octo.ghe.com`)을 하나씩 추가하고 접근을 허용하세요. GitHub Enterprise Server는 지원하지 않습니다.
  - 주소 표시줄에서 HTTPS URL(예: `https://octo.ghe.com/orgs/x`)을 복사해 붙여넣어도 됩니다. 접근 권한은 사이트 전체에 적용됩니다.
  - Firefox 부가 기능 관리자에서 `*.ghe.com`에 대한 접근을 허용할 필요는 없습니다. 이미 허용했다면 "GitHub Enterprise" 탭에서 해당 권한을 취소한 후 사이트를 추가하세요.
- Chrome, Edge 및 Firefox에서 테스트했습니다. 다른 Chromium 기반 브라우저에서도 작동할 수 있지만 명시적으로 테스트하지는 않았습니다.

## 설치

### Chrome

Chrome 121 이상이 필요합니다.

[Chrome 웹 스토어](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)에서 GitHub UI Translator를 설치하세요.

회사에서 관리하는 기기 등 Chrome 웹 스토어를 사용할 수 없는 환경에서는 다음과 같이 수동으로 설치할 수 있습니다.

1. [최신 릴리스](https://github.com/nobuo-miura/github-ui-translator/releases/latest)에서 이름이 `-chromium.zip`으로 끝나는 파일을 내려받아 압축을 풉니다.
2. Chrome에서 `chrome://extensions`를 열고 개발자 모드를 켭니다.
3. “압축해제된 확장 프로그램을 로드합니다”를 클릭한 뒤 압축을 푼 폴더를 선택합니다.

수동으로 설치한 확장 프로그램은 자동으로 업데이트되지 않습니다. 새 버전이 출시되면 위 단계를 반복하세요. 조직 정책에 따라 개발자 모드나 수동 설치 확장 프로그램이 차단될 수도 있습니다. 이 경우 관리자에게 문의하세요.

### Edge

[Microsoft Edge 추가 기능](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)에서 GitHub UI Translator를 설치하세요.

### Firefox

Firefox 142 이상이 필요합니다.

[Firefox 부가 기능](https://addons.mozilla.org/firefox/addon/github-ui-translator/)에서 GitHub UI Translator를 설치하세요.

설치한 뒤 `https://github.com/...` 같은 GitHub 페이지를 열면 지원되는 UI 문구가 선택한 언어로 자동 번역됩니다.

### 개발용 설치(저장소에서 직접 로드)

사전을 사용자 지정하거나 개발에 참여하려면 저장소를 복제한 뒤 확장 프로그램을 직접 로드하세요.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge**: Chrome에서는 `chrome://extensions`, Edge에서는 `edge://extensions`를 열고 개발자 모드를 켭니다. “압축해제된 확장 프로그램을 로드합니다”를 클릭한 뒤 `manifest.json`이 들어 있는 복제 폴더를 선택합니다.
- **Firefox**: `about:debugging#/runtime/this-firefox`를 열고 “임시 부가 기능 로드…”를 클릭한 다음 저장소의 `manifest.json`을 선택합니다. 임시 부가 기능은 Firefox를 다시 시작하면 제거되므로 세션마다 다시 로드해야 합니다.

## 사용 방법

- 도구 모음에서 확장 프로그램 아이콘을 클릭하면 번역 켜기/끄기 스위치와 언어 선택기가 열립니다. 현재 일본어, 중국어 간체, 중국어 번체, 스페인어, 독일어, 브라질 포르투갈어, 한국어, 프랑스어, 러시아어, 우크라이나어가 포함되어 있으며 사전을 추가하면 목록에 새 언어를 더할 수 있습니다.
- 언어를 선택하기 전에는 브라우저 표시 언어에 맞춰 번역합니다. 해당 언어의 사전이 없으면 언어를 선택할 때까지 번역하지 않습니다. 언어 선택기에서 "자동"을 선택하면 이 동작으로 돌아갑니다.
- 번역 스위치나 언어를 변경하면 열려 있는 GitHub 탭이 새로고침되어 새 설정이 적용됩니다.
- 팝업에서는 전역 헤더 번역 여부를 선택할 수 있으며 이 저장소로 이동하는 링크도 제공합니다. 이 옵션을 변경해도 열려 있는 GitHub 탭이 새로고침됩니다. 전역 헤더 번역은 기본적으로 켜져 있고 GitHub의 React 하이드레이션이 끝날 때까지 기다린 뒤 동작합니다. 전역 검색이 열리지 않는 경우 이 옵션을 끄세요.
- 영어가 잠깐 보이는 현상을 막기 위해 첫 번역이 끝날 때까지(최대 0.8초) 페이지를 숨깁니다. 페이지가 늦게 표시된다고 느껴지면 팝업에서 ‘영어 깜빡임 줄이기’를 끄세요. 변경 사항은 다음에 페이지를 열 때부터 적용됩니다.
- 확장 프로그램을 업데이트하기 전부터 열려 있던 GitHub 탭은 자동으로 새로고침되지 않을 수 있습니다. 설정이 적용되지 않으면 탭을 직접 새로고침하세요.
- 확장 프로그램 옵션 페이지(Chrome의 `chrome://extensions`, Edge의 `edge://extensions`, Firefox의 `about:addons`)에서 포함된 사전 정보와 확장 프로그램 버전을 확인할 수 있습니다.

### 번역하지 않는 페이지

- 팝업에서 "이 페이지 번역 안 함"을 켜면 현재 페이지를 번역하지 않습니다. "이 리포지토리 번역 안 함"을 켜면 해당 리포지토리의 모든 페이지(이슈, 풀 리퀘스트, 코드 등)를 번역하지 않습니다.
- 번역 제외 설정은 호스트별로 저장됩니다. 페이지는 URL 경로로 구분합니다. `?tab=...` 같은 쿼리와 `#` 뒤의 내용은 구분하지 않습니다.
- 설정을 바꾼 탭에는 바로 적용됩니다(번역하지 않도록 설정하면 새로고침됩니다). 열려 있는 다른 GitHub 탭은 작성 중인 내용이 사라지지 않도록 새로고침하지 않으며, 다음에 다른 페이지로 이동할 때 적용됩니다. 설정을 해제하면 열려 있는 탭에서도 바로 번역을 시작합니다.
- 옵션 페이지의 "번역하지 않는 페이지"에서 번역하지 않는 페이지와 리포지토리를 확인할 수 있으며, 삭제하면 다시 번역합니다.

### 내 번역(사용자 사전)

![옵션 페이지의 내 번역](docs/images/user-dictionary-ko.png)

- GitHub에서 번역된 텍스트를 Alt+클릭(Mac에서는 Option+클릭)하면 편집기가 열립니다. 번역을 변경하거나, "영어로 표시(번역 안 함)"를 선택하거나, 기본 번역으로 되돌릴 수 있습니다. 저장하면 현재 탭이 다시 로드되며, 열려 있는 다른 GitHub 탭은 다시 로드하면 반영됩니다. 팝업에서 이 기능을 끌 수 있습니다.
- 옵션 페이지(팝업의 "내 번역 관리"에서도 열 수 있음)에는 선택한 언어의 기본 사전 항목이 모두 나열됩니다. 검색, 편집, 편집한 항목만 보기, 초기화를 할 수 있습니다.
- 내 번역은 기본 사전에 있는 항목만 덮어쓸 수 있으며 새 항목은 추가할 수 없습니다. 이 기기(`storage.local`)에만 저장됩니다. 백업하거나 다른 브라우저로 옮기려면 옵션 페이지의 내보내기/가져오기를 사용하세요.
- `3 comments`의 번역을 편집하면 원문에 `{count} comments`가 표시됩니다. 번역문에 `{count}`를 그대로 두세요. 이 키에 일치하는 다른 숫자에도 변경 사항이 적용됩니다. `<a>{user}</a>`처럼 이름만 들어 있는 링크는 그대로 두세요.
- "GitHub에서 제안"을 선택하면 제안 내용이 입력된 이 저장소의 번역 요청 양식이 열립니다(한 번에 1개 또는 선택한 최대 20개). 제안 내용은 페이지 URL에 포함되므로 양식을 여는 시점에 GitHub로 전송됩니다. 이슈는 양식을 확인하고 직접 제출해야만 생성되고 공개됩니다. 토큰이 필요 없으며, 보고 있던 페이지의 URL은 포함되지 않습니다.

## 사전 사용자 지정

원하는 언어의 사전 파일을 직접 편집하여 번역을 추가하거나 변경할 수 있습니다. 예: `dictionaries/ja.json`, `dictionaries/zh-CN.json`, `dictionaries/zh-TW.json`, `dictionaries/es.json`, `dictionaries/de.json`, `dictionaries/pt-BR.json`, `dictionaries/ko.json`, `dictionaries/fr.json`, `dictionaries/ru.json`, `dictionaries/uk.json`.
항목은 저장소 탐색, 저장소 Settings, 조직 Settings 등 GitHub 화면별로 그룹화되어 있으며 각 그룹 앞에는 `// ====` 주석 줄이 있습니다. 이를 통해 항목이 어느 화면에 속하는지 빠르게 파악하고 GitHub UI 문구 변경도 쉽게 발견할 수 있습니다.

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== 저장소 탐색 ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== 토론 상세 화면 ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- 이 파일은 `//` 줄 주석이 포함된 JSON(JSONC 형식)입니다. 줄 전체가 주석인 경우만 지원하며 값 뒤에 이어지는 인라인 주석은 지원하지 않습니다. 표준 `JSON.parse`와 `fetch().json()`은 주석을 처리하지 못하므로 확장 프로그램이 주석 줄을 제거한 뒤 파일을 파싱합니다.
- 확장 프로그램은 먼저 공백을 정리한 원문과 정확히 일치하는 키를 찾습니다. 표시 텍스트와 `aria-label`, `placeholder`, 버튼의 `value`, `data-disable-with`, `data-confirm` 같은 속성 값은 모두 비교 전에 앞뒤 공백을 제거하고 줄바꿈을 포함한 연속 공백을 공백 하나로 합칩니다. 사전 키 자체에는 앞뒤 공백을 넣을 수 없습니다.
- 일치하는 키가 없으면 공백을 정리하기 전의 원문 전체를 변수가 있는 키와 비교합니다. 고정된 부분의 공백 하나는 줄바꿈이나 연속된 공백과도 일치합니다. 카테고리 이름(`{category}`)에 들어 있는 연속 공백과 전각 공백은 그대로 유지됩니다.
- 사전을 편집한 뒤 확장 프로그램을 다시 로드하세요. Chrome은 `chrome://extensions`, Edge는 `edge://extensions`, Firefox는 `about:debugging`을 사용합니다.

### 새 언어 추가

1. 같은 형식으로 `dictionaries/<code>.json`(예: `dictionaries/en.json`)을 추가합니다.
2. `languages.json`에 `{ "code": "<code>", "name": "<display name>" }`을 추가합니다. 팝업과 옵션 페이지는 모두 이 공통 목록을 불러옵니다. `shared.js`의 `BUNDLED_LANGUAGES`에도 같은 순서로 언어 코드를 추가합니다.
3. `node scripts/validate.mjs`를 실행하여 사전 형식, 중복 키, 변수와 인라인 태그, 메타데이터, 포함된 사전 간 키 일치 여부, 자기 매핑, 번역 체인 및 수렴하지 않는 순환을 검사합니다.

팝업, 옵션 페이지 및 확장 프로그램 메타데이터는 GitHub 번역 사전과 별도로 브라우저 확장의 `_locales` 메커니즘을 사용합니다. 확장 프로그램 자체 UI에도 새 언어를 추가하려면 `_locales/en/messages.json`과 동일한 메시지 키를 가진 `_locales/<code>/messages.json`도 추가하세요.

## 프로젝트 구조

```text
github-ui-translator/
├─ manifest.json
├─ shared.js        # 사전 검색, 언어 목록 및 확장 프로그램 UI 현지화
├─ languages.json   # 포함된 GitHub 번역 언어
├─ background.js    # Enterprise 권한 관리, 콘텐츠 스크립트 등록 및 사전 로드
├─ cloak.js/css     # 번역이 끝날 때까지 페이지를 숨겨 영어가 잠깐 보이는 현상을 방지
├─ content.js       # 허용 목록을 사용해 DOM을 탐색하는 번역 엔진
├─ popup.html/js    # 번역 스위치가 있는 도구 모음 팝업
├─ options.html/js  # 사용자 사전, 제외 항목 및 Enterprise 설정
├─ _locales/        # 팝업, 옵션 및 확장 프로그램 메타데이터의 현지화 메시지
├─ dictionaries/
│  ├─ ja.json       # 일본어 사전
│  ├─ zh-CN.json    # 중국어 간체 사전
│  ├─ zh-TW.json    # 중국어 번체 사전
│  ├─ es.json       # 스페인어 사전
│  ├─ de.json       # 독일어 사전
│  ├─ pt-BR.json    # 브라질 포르투갈어 사전
│  ├─ ko.json       # 한국어 사전
│  ├─ fr.json       # 프랑스어 사전
│  ├─ ru.json       # 러시아어 사전
│  └─ uk.json       # 우크라이나어 사전
├─ docs/
│  ├─ translation-scope.md     # 영어 버전
│  └─ translation-scope.ja.md  # 일본어 버전
├─ scripts/
│  ├─ contributors.mjs   # 번역 기여자 정보 검사
│  ├─ inline-text.mjs    # 인라인 태그 주변의 텍스트 위치 검사
│  ├─ manifest-for.mjs   # 브라우저별 매니페스트 생성
│  ├─ validate.mjs       # 사전 및 현지화 검증
│  └─ variables.mjs      # 사전 변수 검사
├─ test/            # 자동화 테스트
└─ icons/
```

## 기여하기

번역 개선과 버그 신고를 환영합니다. 특히 각 언어의 원어민이 번역을 더 자연스럽게 다듬어 주시면 큰 도움이 됩니다.

- 번역 개선이나 아직 번역되지 않은 문구는 [번역 요청](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml)으로 제안해 주세요. 영어나 한국어로 작성할 수 있습니다
- 번역된 텍스트를 Alt+클릭(Mac에서는 Option+클릭)하면 영어 원문을 확인할 수 있습니다. 이어서 "GitHub에서 제안"을 선택하면 원문이 입력된 번역 요청이 열립니다
- 버그 신고나 기능 요청은 [이슈](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose)에 남겨 주세요
- 풀 리퀘스트를 보내기 전에 [기여 가이드](.github/CONTRIBUTING.ko.md)를 읽어 주세요

### 번역 기여자

번역에 도움을 주신 분들입니다. 감사합니다.

| 언어 | 기여자 |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## 라이선스

[MIT 라이선스](./LICENSE)
