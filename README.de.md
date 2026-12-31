# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHub UI Translator ist eine Browsererweiterung für Chrome, Edge und Firefox. Sie übersetzt die englische GitHub-Oberfläche mithilfe lokaler Wörterbücher auf Japanisch, vereinfachtes Chinesisch, traditionelles Chinesisch, Spanisch, Deutsch, brasilianisches Portugiesisch, Koreanisch, Französisch, Russisch oder Ukrainisch.
Die Erweiterung benötigt weder externe Übersetzungs-APIs noch Cloud-Dienste; sämtliche Übersetzungen erfolgen lokal im Browser.

![Ergebnis der deutschen Übersetzung](docs/images/screenshot-de.png)

<details>
<summary>Screenshots in 10 Sprachen</summary>

Die erste Zeile zeigt die englische Originaloberfläche von GitHub. Darunter ist jeweils das Übersetzungsergebnis für eine Sprache zu sehen.

![Übersetzungsergebnisse in 10 Sprachen](docs/images/languages.png)

</details>

## Funktionen

- Führt sämtliche Übersetzungen lokal aus, ohne Seiteninhalte oder Einstellungen an externe Dienste zu senden
- Übersetzt feste Texte der GitHub-Oberfläche wie Navigationselemente und Schaltflächen, lässt aber von Benutzern erstellte Bereiche wie READMEs, Probleme, Kommentare und Codeblöcke unverändert
- Ermöglicht das Ein- und Ausschalten der Übersetzung über das Erweiterungs-Pop-up
- Übersetzt den globalen Header erst nach Abschluss der React-Hydration von GitHub, um Konflikte mit der globalen Suche möglichst zu vermeiden; die Funktion lässt sich im Pop-up deaktivieren

## Dokumentation

- [Übersetzungsumfang (English)](docs/translation-scope.md) ([日本語](docs/translation-scope.ja.md))

## Einschränkungen

- Derzeit werden Japanisch, vereinfachtes Chinesisch, traditionelles Chinesisch, Spanisch, Deutsch, brasilianisches Portugiesisch, Koreanisch, Französisch, Russisch und Ukrainisch unterstützt. Weitere Sprachen sind geplant, sobald die jeweilige Abdeckung ausreichend ist.
- Datumsangaben und relative Zeitangaben im GitHub-Element `<relative-time>` erscheinen in der gewählten Sprache. Begleitende Wörter wie `opened` und Angaben wie `3 commits` können auf Englisch bleiben. Auch benutzergenerierte Inhalte wie Benutzernamen bleiben unverändert. Weitere Informationen enthält der [Übersetzungsumfang](docs/translation-scope.md).
- GitHub Enterprise Cloud auf `github.com` wird unterstützt. Bei Datenresidenz füge jeden Unternehmenshost (z. B. `octo.ghe.com`) im Tab „GitHub Enterprise“ der Optionsseite hinzu und erlaube den Zugriff. GitHub Enterprise Server wird nicht unterstützt.
  - Du kannst auch eine HTTPS-URL aus der Adressleiste einfügen (z. B. `https://octo.ghe.com/orgs/x`). Die Berechtigung gilt für die gesamte Website.
  - Du musst den Zugriff auf `*.ghe.com` in der Add-ons-Verwaltung von Firefox nicht erlauben. Falls du ihn bereits erlaubt hast, entferne diese Berechtigung im Tab „GitHub Enterprise“, bevor du Websites hinzufügst.
- Die Erweiterung wurde mit Chrome, Edge und Firefox getestet. Andere Chromium-basierte Browser funktionieren möglicherweise ebenfalls, wurden jedoch nicht ausdrücklich getestet.

## Installation

### Chrome

Chrome 121 oder neuer ist erforderlich.

Installiere [GitHub UI Translator aus dem Chrome Web Store](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk).

Falls der Chrome Web Store in deiner Umgebung nicht verfügbar ist, etwa auf einem vom Unternehmen verwalteten Gerät:

1. Lade die Datei, die auf `-chromium.zip` endet, aus der [neuesten Version](https://github.com/nobuo-miura/github-ui-translator/releases/latest) herunter und entpacke sie.
2. Öffne `chrome://extensions` in Chrome und aktiviere den Entwicklermodus.
3. Klicke auf „Entpackte Erweiterung laden“ und wähle den entpackten Ordner aus.

Manuell installierte Erweiterungen werden nicht automatisch aktualisiert. Wiederhole diese Schritte, sobald eine neue Version veröffentlicht wird. Möglicherweise untersagen die Richtlinien deiner Organisation auch den Entwicklermodus oder manuell installierte Erweiterungen. Wende dich in diesem Fall an die zuständige Administration.

### Edge

Installiere [GitHub UI Translator aus Microsoft Edge-Add-Ons](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj).

### Firefox

Firefox 142 oder neuer ist erforderlich.

Installiere [GitHub UI Translator von Firefox Add-ons](https://addons.mozilla.org/firefox/addon/github-ui-translator/).

Öffne nach der Installation eine GitHub-Seite wie `https://github.com/...`. Unterstützte Oberflächentexte werden automatisch in die ausgewählte Sprache übersetzt.

### Entwicklungsinstallation (direkt aus dem Repository laden)

Klone das Repository und lade die Erweiterung direkt, wenn du ein Wörterbuch anpassen oder an der Entwicklung mitwirken möchtest.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge**: Öffne `chrome://extensions` in Chrome oder `edge://extensions` in Edge, aktiviere den Entwicklermodus, klicke auf „Entpackte Erweiterung laden“ und wähle den geklonten Ordner aus, der `manifest.json` enthält.
- **Firefox**: Öffne `about:debugging#/runtime/this-firefox`, klicke auf „Temporäres Add-on laden…“ und wähle `manifest.json` aus dem Repository aus. Temporäre Add-ons werden beim Neustart von Firefox entfernt und müssen daher in jeder Sitzung erneut geladen werden.

## Verwendung

- Klicke auf das Erweiterungssymbol in der Symbolleiste, um den Übersetzungsschalter und die Sprachauswahl zu öffnen. Derzeit sind Japanisch, vereinfachtes Chinesisch, traditionelles Chinesisch, Spanisch, Deutsch, brasilianisches Portugiesisch, Koreanisch, Französisch, Russisch und Ukrainisch enthalten. Die Auswahlliste lässt sich durch weitere Wörterbücher ergänzen.
- Solange du keine Sprache auswählst, richtet sich die Erweiterung nach der Anzeigesprache deines Browsers. Gibt es dafür kein Wörterbuch, wird nichts übersetzt, bis du eine Sprache auswählst. Mit „Automatisch“ in der Sprachauswahl kehrst du zu diesem Verhalten zurück.
- Wenn du den Schalter oder die Sprache änderst, werden geöffnete GitHub-Tabs neu geladen, damit die neue Einstellung wirksam wird.
- Im Pop-up kannst du außerdem die Übersetzung des globalen Headers festlegen und dieses Repository öffnen. Auch eine Änderung dieser Option lädt geöffnete GitHub-Tabs neu. Die Header-Übersetzung ist standardmäßig aktiviert und wartet auf den Abschluss der React-Hydration von GitHub. Deaktiviere sie, falls sich die globale Suche nicht öffnen lässt.
- Damit beim Öffnen kein englischer Text aufblitzt, bleibt die Seite bis zum Abschluss der ersten Übersetzung ausgeblendet (höchstens 0,8 Sekunden). Wenn Seiten zu langsam erscheinen, deaktiviere im Pop-up „Aufblitzen von Englisch reduzieren“. Die Änderung gilt ab dem nächsten Öffnen einer Seite.
- GitHub-Tabs, die schon vor einem Update der Erweiterung geöffnet waren, werden möglicherweise nicht automatisch neu geladen. Wird eine Einstellung nicht übernommen, lade den Tab manuell neu.
- Auf der Optionsseite der Erweiterung (`chrome://extensions` in Chrome, `edge://extensions` in Edge oder `about:addons` in Firefox) findest du Informationen zu den enthaltenen Wörterbüchern und zur Erweiterungsversion.

### Nicht übersetzte Seiten

- Aktiviere im Pop-up „Diese Seite nicht übersetzen“, um die aktuelle Seite nicht mehr zu übersetzen. Mit „Dieses Repository nicht übersetzen“ werden alle Seiten dieses Repositorys (Issues, Pull Requests, Code usw.) nicht mehr übersetzt.
- Ausnahmen werden für jeden Host separat gespeichert. Seiten werden anhand des URL-Pfads erkannt. Abfragen wie `?tab=...` und alles nach `#` werden ignoriert.
- Der Tab, in dem du die Einstellung änderst, übernimmt sie sofort (er wird neu geladen, wenn du die Übersetzung ausschaltest). Andere geöffnete GitHub-Tabs werden nicht neu geladen, damit nichts verloren geht, was du gerade schreibst; sie übernehmen die Änderung, sobald du zu einer anderen Seite wechselst. Schaltest du die Einstellung wieder aus, beginnen geöffnete Tabs sofort mit der Übersetzung.
- Auf der Optionsseite findest du die ausgenommenen Seiten und Repositorys unter „Nicht übersetzte Seiten“. Entferne einen Eintrag, um ihn wieder zu übersetzen.

### Eigene Übersetzungen (Benutzerwörterbuch)

![Eigene Übersetzungen auf der Optionsseite](docs/images/user-dictionary-de.png)

- Alt+Klick (auf dem Mac Wahltaste+Klick) auf übersetzten Text in GitHub öffnet einen Editor. Dort kannst du die Übersetzung ändern, „Auf Englisch anzeigen (nicht übersetzen)“ wählen oder zur mitgelieferten Übersetzung zurückkehren. Beim Speichern wird der aktuelle Tab neu geladen; in anderen geöffneten GitHub-Tabs wird die Änderung nach dem Neuladen übernommen. Die Funktion lässt sich im Popup ausschalten.
- Die Optionsseite (auch über „Eigene Übersetzungen verwalten“ im Popup erreichbar) listet alle mitgelieferten Texte der gewählten Sprache auf. Du kannst suchen, bearbeiten, nur bearbeitete Texte anzeigen und sie zurücksetzen.
- Eigene Übersetzungen überschreiben nur vorhandene mitgelieferte Texte; neue Texte können nicht hinzugefügt werden. Sie werden nur auf diesem Gerät gespeichert (`storage.local`). Mit Exportieren / Importieren auf der Optionsseite kannst du sie sichern oder in einen anderen Browser übernehmen.
- Wenn du die Übersetzung von `3 comments` bearbeitest, zeigt der Editor `{count} comments` als Original an. Behalte `{count}` in der Übersetzung bei. Die Änderung gilt für alle Zahlen, die zu diesem Schlüssel passen. Lass Links, die nur einen Namen enthalten, etwa `<a>{user}</a>`, unverändert.
- „Auf GitHub vorschlagen“ öffnet das Formular für Übersetzungsanfragen dieses Repositorys mit deinem Vorschlag – einzeln oder bis zu 20 ausgewählte Texte auf einmal. Dein Vorschlag steht in der URL der Seite und wird daher beim Öffnen des Formulars an GitHub übertragen. Ein Issue wird erst erstellt und veröffentlicht, wenn du das Formular geprüft und selbst abgeschickt hast. Es ist kein Token nötig, und die URL der angezeigten Seite wird nicht übernommen.

## Wörterbuch anpassen

Übersetzungen lassen sich hinzufügen oder ändern, indem du die Wörterbuchdatei der gewünschten Sprache direkt bearbeitest, zum Beispiel `dictionaries/ja.json`, `dictionaries/zh-CN.json`, `dictionaries/zh-TW.json`, `dictionaries/es.json`, `dictionaries/de.json`, `dictionaries/pt-BR.json`, `dictionaries/ko.json`, `dictionaries/fr.json`, `dictionaries/ru.json` oder `dictionaries/uk.json`.
Die Einträge sind nach GitHub-Seiten gruppiert (Repository-Navigation, Repository-Einstellungen, Organisationseinstellungen usw.). Jede Gruppe beginnt mit einer `// ====`-Kommentarzeile. So ist sofort erkennbar, zu welcher Seite ein Eintrag gehört, und Änderungen an GitHubs Oberflächentexten fallen leichter auf.

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== Repository-Navigation ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== Diskussionsdetails ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- Die Datei ist JSON mit `//`-Zeilenkommentaren (JSONC-Stil). Unterstützt werden nur vollständige Kommentarzeilen, nicht jedoch Kommentare hinter einem Wert. Da `JSON.parse` und `fetch().json()` keine Kommentare unterstützen, entfernt die Erweiterung die Kommentarzeilen vor dem Einlesen.
- Die Erweiterung sucht zuerst nach einer exakten Übereinstimmung, nachdem sie die Leerzeichen vereinheitlicht hat. Vor dem Abgleich entfernt die Erweiterung bei sichtbarem Text und bei Attributwerten wie `aria-label`, `placeholder`, `value` von Schaltflächen, `data-disable-with` und `data-confirm` Leerraum am Anfang und Ende. Aufeinanderfolgende Leerzeichen und Zeilenumbrüche fasst sie zu einem Leerzeichen zusammen. Die Wörterbuchschlüssel selbst dürfen keine führenden oder nachgestellten Leerzeichen enthalten.
- Gibt es keinen exakten Treffer, vergleicht die Erweiterung den gesamten Originaltext mit Schlüsseln, die Variablen enthalten. Ein Leerzeichen im festen Text steht auch für Zeilenumbrüche und mehrere Leerzeichen. Mehrfache und ideografische Leerzeichen im Kategorienamen `{category}` bleiben erhalten.
- Lade die Erweiterung nach der Bearbeitung neu (`chrome://extensions` in Chrome, `edge://extensions` in Edge oder `about:debugging` in Firefox).

### Neue Sprache hinzufügen

1. Lege `dictionaries/<code>.json` (z. B. `dictionaries/en.json`) im gleichen Format an.
2. Ergänze `{ "code": "<code>", "name": "<display name>" }` in `languages.json`. Das Pop-up und die Optionsseite laden beide diese gemeinsame Liste. Ergänze den Code in derselben Reihenfolge auch in `BUNDLED_LANGUAGES` in `shared.js`.
3. Führe `node scripts/validate.mjs` aus, um Wörterbuchformat, doppelte Schlüssel, Variablen und Inline-Tags, Metadaten, die Schlüsselgleichheit aller enthaltenen Wörterbücher, Selbstzuordnungen, Übersetzungsketten und nicht konvergierende Zyklen zu prüfen.

Pop-up, Optionsseite und Erweiterungsmetadaten verwenden unabhängig von den GitHub-Übersetzungswörterbüchern den `_locales`-Mechanismus für Browsererweiterungen. Um auch die Oberfläche der Erweiterung in einer neuen Sprache anzubieten, lege zusätzlich `_locales/<code>/messages.json` mit denselben Nachrichtenschlüsseln wie `_locales/en/messages.json` an.

## Projektstruktur

```text
github-ui-translator/
├─ manifest.json
├─ shared.js        # Wörterbuchsuche, Sprachliste und Lokalisierung der Erweiterung
├─ languages.json   # Enthaltene Sprachen für die GitHub-Übersetzung
├─ background.js    # Enterprise-Berechtigungen, Registrierung von Inhaltsskripten und Laden der Wörterbücher
├─ cloak.js/css     # Blendet die Seite bis zum Abschluss der Übersetzung aus, damit kein englischer Text aufblitzt
├─ content.js       # Übersetzungsmodul, das das DOM anhand einer Positivliste durchsucht
├─ popup.html/js    # Symbolleisten-Pop-up mit Übersetzungsschalter
├─ options.html/js  # Benutzerwörterbuch, Ausschlüsse und Enterprise-Einstellungen
├─ _locales/        # Lokalisierte Meldungen für Pop-up, Optionen und Erweiterungsmetadaten
├─ dictionaries/
│  ├─ ja.json       # Japanisches Wörterbuch
│  ├─ zh-CN.json    # Wörterbuch für vereinfachtes Chinesisch
│  ├─ zh-TW.json    # Wörterbuch für traditionelles Chinesisch
│  ├─ es.json       # Spanisches Wörterbuch
│  ├─ de.json       # Deutsches Wörterbuch
│  ├─ pt-BR.json    # Wörterbuch für brasilianisches Portugiesisch
│  ├─ ko.json       # Koreanisches Wörterbuch
│  ├─ fr.json       # Französisches Wörterbuch
│  ├─ ru.json       # Russisches Wörterbuch
│  └─ uk.json       # Ukrainisches Wörterbuch
├─ docs/
│  ├─ translation-scope.md     # Englische Version
│  └─ translation-scope.ja.md  # Japanische Version
├─ scripts/
│  ├─ contributors.mjs   # Prüfung der Angaben zu Mitwirkenden
│  ├─ inline-text.mjs    # Textpositionen an Inline-Tags
│  ├─ manifest-for.mjs   # Erstellung browserspezifischer Manifeste
│  ├─ validate.mjs       # Prüfung von Wörterbüchern und Lokalisierung
│  └─ variables.mjs      # Prüfung der Wörterbuchvariablen
├─ test/            # Automatisierte Tests
└─ icons/
```

## Mitwirken

Verbesserungen der Übersetzungen und Fehlerberichte sind willkommen. Besonders hilfreich sind Korrekturen von Muttersprachlerinnen und Muttersprachlern, durch die die Übersetzungen natürlicher klingen.

- Verbesserte oder fehlende Übersetzungen kannst du über eine [Übersetzungsanfrage](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml) vorschlagen. Du kannst auf Englisch oder Deutsch schreiben
- Mit Alt+Klick (auf dem Mac Wahltaste+Klick) auf übersetzten Text siehst du das englische Original und kannst über „Auf GitHub vorschlagen“ eine bereits ausgefüllte Übersetzungsanfrage öffnen
- Fehler und Funktionswünsche kannst du über [Issues](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose) melden
- Bitte lies vor dem Erstellen eines Pull Requests den [Leitfaden für Beiträge](.github/CONTRIBUTING.de.md)

### Mitwirkende an den Übersetzungen

Vielen Dank an alle, die bei den Übersetzungen mitgeholfen haben.

| Sprache | Mitwirkende |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## Lizenz

[MIT-Lizenz](./LICENSE)
