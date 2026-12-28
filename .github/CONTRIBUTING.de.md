[English](/.github/CONTRIBUTING.md) | [日本語](/.github/CONTRIBUTING.ja.md) | [简体中文](/.github/CONTRIBUTING.zh-CN.md) | [繁體中文](/.github/CONTRIBUTING.zh-TW.md) | [Español](/.github/CONTRIBUTING.es.md) | [Deutsch](/.github/CONTRIBUTING.de.md) | [Português (Brasil)](/.github/CONTRIBUTING.pt-BR.md) | [한국어](/.github/CONTRIBUTING.ko.md) | [Français](/.github/CONTRIBUTING.fr.md) | [Русский](/.github/CONTRIBUTING.ru.md)

# Zu GitHub UI Translator beitragen

Danke für dein Interesse, GitHub UI Translator zu verbessern. Dieses Dokument erklärt, wie du Probleme meldest, wie du die Übersetzungswörterbücher bearbeitest und welche Bedingungen deine Änderungen erfüllen müssen, bevor sie gemergt werden können.

Wie du die Erweiterung installierst und verwendest, steht in der [README](/README.de.md).

## Möglichkeiten, beizutragen

| Was du tun möchtest | Wo |
| --- | --- |
| Ein Verhalten melden, das nicht funktioniert | [Bug report](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=bug_report.yml) |
| Eine Übersetzung für eine bereits unterstützte Sprache vorschlagen | [Translation request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml) |
| Eine neue Funktion oder eine neue Sprache vorschlagen | [Feature request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=feature_request.yml) |
| Eine Frage stellen oder eine Idee besprechen | [Discussions](https://github.com/nobuo-miura/github-ui-translator/discussions) |

Leere Issues sind deaktiviert, wähle also bitte die passende Vorlage. Jede Vorlage bittet dich zu bestätigen, dass du die vorhandenen Issues bereits durchsucht hast.

## Bevor du anfängst

Lies zuerst den [Übersetzungsumfang (English)](/docs/translation-scope.md). Dort ist die wichtigste Regel dieses Projekts festgelegt: **Die Erweiterung übersetzt nur feste Texte der GitHub-Oberfläche und lässt von Nutzern erstellte Inhalte bewusst unübersetzt.**

READMEs, Issue-Texte, Kommentare, Codeblöcke, Dateinamen, Repository-Namen, Benutzernamen und Titel von Wiki-Seiten werden absichtlich ausgeschlossen, auch wenn sie genau einem Schlüssel im Wörterbuch entsprechen. Eine Änderung, die einen dieser Inhalte übersetzt, wird nicht gemergt. Es lohnt sich also, diese Grenze zu verstehen, bevor du Code schreibst.

## Entwicklungsumgebung einrichten

Klone das Repository und lade es als entpackte Erweiterung.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome**: Öffne `chrome://extensions`, aktiviere den Entwicklermodus, klicke auf „Entpackte Erweiterung laden“ und wähle den geklonten Ordner (den Ordner mit `manifest.json`).
- **Firefox**: Öffne `about:debugging#/runtime/this-firefox`, klicke auf „Temporäres Add-on laden…“ und wähle `manifest.json`. Ein temporäres Add-on wird beim Neustart von Firefox entfernt, lade es also in jeder Sitzung neu.

Zum Laden und Ausführen der Erweiterung sind weder ein Build-Schritt noch die Installation von Abhängigkeiten nötig. Lade nach jeder Dateiänderung die Erweiterung neu und aktualisiere die GitHub-Seite, auf der du testest.

Für die Wörterbuchvalidierung und die Tests brauchst du Node.js. Installiere die Testabhängigkeiten mit pnpm in der Version, die unter `packageManager` in `package.json` angegeben ist. Die CI verwendet Node 26.

## Wörterbücher bearbeiten

Die Übersetzungen liegen in `dictionaries/<Code>.json`. Derzeit sind es zehn: [`ja.json`](/dictionaries/ja.json), [`zh-CN.json`](/dictionaries/zh-CN.json), [`zh-TW.json`](/dictionaries/zh-TW.json), [`es.json`](/dictionaries/es.json), [`de.json`](/dictionaries/de.json), [`pt-BR.json`](/dictionaries/pt-BR.json), [`ko.json`](/dictionaries/ko.json), [`fr.json`](/dictionaries/fr.json), [`ru.json`](/dictionaries/ru.json) und [`uk.json`](/dictionaries/uk.json).

```jsonc
{
  "language": "de",
  "name": "Deutsch",
  "translations": {
    // ==== Repository navigation ====
    "Code": "Code",
    "Issues": "Issues"
  }
}
```

Acht Regeln sind wichtig. Das Validierungsskript prüft, was sich aus den Dateien ermitteln lässt; der Rest muss im Review geprüft werden.

**1. Alle Wörterbücher müssen genau dieselben Schlüssel enthalten.** Hier passieren die meisten Fehler. Wenn du einen Eintrag nur zu `ja.json` hinzufügst und die anderen Wörterbücher vergisst, schlägt die CI mit `missing keys` fehl. Füge den Eintrag im selben Pull Request zu *allen* Wörterbüchern hinzu. Wenn du ihn in eine Sprache, die du nicht sprichst, nicht übersetzen kannst, schreib das in den Pull Request, statt den Schlüssel wegzulassen.

**2. Gleiche Schlüssel mit dem gesamten englischen Text ab.** Die Erweiterung sucht zuerst nach einer exakten Übereinstimmung, nachdem sie die Leerzeichen vereinheitlicht hat. Vor dem Abgleich entfernt die Erweiterung bei sichtbarem Text und bei Attributwerten wie `aria-label`, `placeholder`, `value` von Schaltflächen, `data-disable-with` und `data-confirm` Leerraum am Anfang und Ende. Aufeinanderfolgende Leerzeichen und Zeilenumbrüche fasst sie zu einem Leerzeichen zusammen. Die Wörterbuchschlüssel selbst dürfen keine führenden oder nachgestellten Leerzeichen enthalten. Gibt es keinen exakten Treffer, vergleicht die Erweiterung den gesamten Originaltext mit Schlüsseln, die Variablen enthalten. Ein Leerzeichen im festen Text steht auch für Zeilenumbrüche und mehrere Leerzeichen. Mehrfache und ideografische Leerzeichen im Kategorienamen `{category}` bleiben erhalten. Prüfe beim Review, ob der Schlüssel zum vollständigen englischen Text auf GitHub passt.

**3. Kommentare sind nur als ganze Zeilen erlaubt.** Die Dateien sind JSON mit `//`-Zeilenkommentaren (JSONC-Format). Da `JSON.parse` keine Kommentare unterstützt, entfernt die Erweiterung Kommentarzeilen vor dem Parsen. Ein Kommentar am Ende derselben Zeile wie ein Wert führt zu einem Parse-Fehler.

**4. Gruppiere die Einträge nach GitHub-Seite.** Jede Gruppe beginnt mit einem Kommentar `// ==== Abschnittsname ====`. Füge neue Einträge in die passende Gruppe ein und nicht ans Ende der Datei. So lässt sich erkennen, welcher Abschnitt betroffen ist, wenn GitHub seine Oberfläche ändert. Die Platzierung wird nicht geprüft, ein Eintrag in der falschen Gruppe besteht die CI also trotzdem.

**5. Rücke Schlüssel mit vier Leerzeichen ein.** Die Prüfung auf doppelte Schlüssel liest die Rohdatei Zeile für Zeile und erkennt nur Schlüssel mit genau dieser Einrückung. Eine andere Einrückung erzeugt keinen Fehler, sondern nimmt diese Schlüssel stillschweigend aus der Prüfung heraus, sodass ein echtes Duplikat unbemerkt bleiben kann.

**6. Übersetzungsketten müssen konvergieren.** Manchmal ist eine Übersetzung absichtlich identisch mit dem Original, etwa `"Wiki": "Wiki"`, um festzuhalten, dass ein Produktname nicht übersetzt wird. Das Validierungsskript meldet solche Selbstzuordnungen als Warnungen, nicht als Fehler. Eine Übersetzung, die zwischen zwei oder mehr verschiedenen Werten wechselt, etwa `A → B → A`, konvergiert dagegen nie und wird als Fehler gemeldet. Ketten ohne Zyklus, deren Ergebnis sich beim nächsten Durchlauf erneut ändert, werden ebenfalls als Warnung gemeldet, damit sie geprüft werden können.

**7. Behalte Typ und Reihenfolge der Inline-Tags bei.** Enthält ein Schlüssel Tags wie `<a>`, `<strong>` oder `<code>`, muss die Übersetzung dieselben Tag-Typen in derselben Reihenfolge enthalten. Entferne keine Tags und ändere ihre Reihenfolge nicht. Die Erweiterung ersetzt nur Text, ohne bestehende DOM-Elemente umzuordnen. Füge aus demselben Grund keinen Text an Stellen ein, an denen das Original keinen hat: vor dem ersten Tag, nach dem letzten Tag oder zwischen zwei direkt aufeinanderfolgenden Tags. Auf der Seite gibt es dort keinen Text, der ersetzt werden könnte, sodass der ganze Satz unübersetzt bleibt. Setze solchen Text stattdessen in das Tag oder formuliere den Satz um (schreibe zum Beispiel `<a>….</a>` und nicht `<a>…</a>.`). Lass den Text in `<code>` genau wie im Original: Die Seite übersetzt den Inhalt von `<code>` nicht, und eine Änderung führt dazu, dass der ganze Satz unübersetzt bleibt. Das Validierungsskript prüft ebenfalls, ob Typ und Reihenfolge der Tags mit dem Original übereinstimmen, ob an diesen Stellen kein Text hinzugefügt wurde und ob der Text in `<code>` unverändert ist. Manche `<span>`-Elemente werden je nach Bildschirmbreite ein- oder ausgeblendet (zum Beispiel `Save <span>changes</span>`). In diesen Fällen muss die Übersetzung auch ohne den Text darin verständlich sein. Andere `<span>`-Elemente, etwa um Passwortanforderungen, Benutzernamen oder Tasten, gehören immer zum Satz.

**8. Verwende Variablen für Benutzer- und Repository-Namen.** Enthält ein Satz einen Namen, der je nach Person oder Repository unterschiedlich ist, schreibe an dieser Stelle `{user}`, `{owner}` oder `{repo}` (zum Beispiel `Export data for <strong>@{user}</strong>.`). Für E-Mail-Adressen gibt es `{email}`, für Telefonnummern `{phone}`, für Tasten `{key}`, für Diskussionskategorien `{category}`, für GitHub-App-Namen auf den App-Einstellungsseiten `{app}`, für Teamnamen auf den Teamseiten einer Organisation `{team}`, für Namen persönlicher Zugriffstoken auf den Token-Seiten einer Organisation `{token}`, für Branch-Namen auf den Seiten „Pulse“ und „Contributors“ `{branch}` und für Datumsangaben `{date}`. Der Name auf der Seite wird unverändert in die Übersetzung eingesetzt. Enthält ein Satz zwei verschiedene Namen, füge eine Nummer hinzu, etwa `{user}` und `{user2}`. Verwende in der Übersetzung dieselben Variablen wie im Original; das Validierungsskript prüft das. Verwende für Anzahlen `{count}` und lege für die englische Einzahl einen eigenen Schlüssel an (zum Beispiel `1 key` und `{count} keys`). Hängt die Wortform in deiner Sprache von der Zahl ab, wähle eine Formulierung, die für jede Zahl passt. Andere Variablen werden nicht unterstützt.

Dieselbe Variable steht bei jeder Wiederholung für denselben Wert. Verwende für unterschiedliche Werte die Zusätze 2–9. Unterscheidet sich die Übersetzung je nach Anzahl bei gleichem englischem Wortlaut, lege separate Schlüssel wie `1 new` und `{count} new` an. Behalte Inhalt und Reihenfolge von Links bei, die nur einen Namen enthalten, etwa `<a>{user}</a>`. Füge kein `@` hinzu und vertausche keine Namen zwischen Links. Die Linkziele bleiben unverändert.

Werte müssen nicht leere Strings sein. Doppelte Schlüssel innerhalb einer Datei sind ein Fehler.

## Übersetzungsrichtlinien

- Bevorzuge die Begriffe, die Entwicklerinnen und Entwickler mit der jeweiligen Muttersprache tatsächlich verwenden. Eine Übersetzung, die sich in der Oberfläche natürlich liest, ist wichtiger als eine wörtliche Übernahme der offiziellen GitHub-Lokalisierung.
- Nimm Übersetzung und Schreibweise der offiziellen GitHub-Dokumentation als Referenz. Siehe die [japanische](https://docs.github.com/ja), [vereinfacht chinesische](https://docs.github.com/zh), [spanische](https://docs.github.com/es), [deutsche](https://docs.github.com/de), [portugiesische](https://docs.github.com/pt), [koreanische](https://docs.github.com/ko), [französische](https://docs.github.com/fr) und [russische Dokumentation](https://docs.github.com/ru). Für traditionelles Chinesisch gibt es keine offizielle Dokumentation.
- Prüfe den Kontext auf der aktuellen GitHub-Seite und berücksichtige die bekannten Stellen, an denen derselbe englische Schlüssel verwendet wird. Da ein Wörterbuchschlüssel nur eine Übersetzung haben kann, bevorzuge Formulierungen, die in all diesen Kontexten verständlich sind.
- Halte Übersetzungen und Schreibweisen einheitlich mit verwandten Einträgen im bestehenden Wörterbuch und behalte Produkt- und Funktionsnamen bei, die GitHub auf Englisch lässt.
- Wenn du eine andere Übersetzung als die offizielle Dokumentation wählst oder eine bestehende Übersetzung änderst, begründe das im Pull Request. Wenn Maintainer und muttersprachliche Mitwirkende unterschiedlicher Meinung sind, hat das Urteil der Muttersprachler Vorrang.

## Eine neue Sprache hinzufügen

1. Füge `dictionaries/<Code>.json` im obigen Format hinzu. Das Feld `language` muss `<Code>` entsprechen und das Feld `name` dem Anzeigenamen, den du in Schritt 2 einträgst.
2. Füge `{ "code": "<Code>", "name": "<Anzeigename>" }` zu [`languages.json`](/languages.json) hinzu. Das Pop-up und die Optionsseite lesen beide diese Liste.
3. Füge `_locales/<Locale-Code>/messages.json` mit denselben Nachrichtenschlüsseln wie [`_locales/en/messages.json`](/_locales/en/messages.json) hinzu. Damit wird die Oberfläche der Erweiterung selbst lokalisiert (das Pop-up, die Optionsseite sowie Name und Beschreibung der Erweiterung). Das ist ein anderer Mechanismus als die Übersetzungswörterbücher für GitHub.

**Der Name des Locale-Verzeichnisses ist nicht immer gleich dem Wörterbuch-Code.** WebExtensions verlangt `Sprache_REGION` mit Unterstrich, während die Wörterbuch-Codes die BCP-47-Form mit Bindestrich verwenden. Vereinfachtes Chinesisch und brasilianisches Portugiesisch sind bestehende Beispiele.

| | Wörterbuch-Code | Locale-Verzeichnis |
| --- | --- | --- |
| Japanisch | `ja` | `_locales/ja` |
| Vereinfachtes Chinesisch | `zh-CN` | `_locales/zh_CN` |
| Traditionelles Chinesisch | `zh-TW` | `_locales/zh_TW` |
| Spanisch | `es` | `_locales/es` |
| Deutsch | `de` | `_locales/de` |
| Brasilianisches Portugiesisch | `pt-BR` | `_locales/pt_BR` |
| Koreanisch | `ko` | `_locales/ko` |
| Französisch | `fr` | `_locales/fr` |
| Russisch | `ru` | `_locales/ru` |
| Ukrainisch | `uk` | `_locales/uk` |

Der Browser ignoriert Verzeichnisse mit den Namen `_locales/zh-CN` oder `_locales/pt-BR`, und nichts erkennt das. [`scripts/validate.mjs`](/scripts/validate.mjs) vergleicht nur die Nachrichtenschlüssel zwischen den vorhandenen Locale-Verzeichnissen und prüft nicht, ob sie zu den Codes in `languages.json` passen. Oberfläche und Metadaten der Erweiterung fallen dann stillschweigend auf Englisch zurück.

Ein neues Wörterbuch braucht alle Schlüssel der bestehenden Wörterbücher, es ist also eine große Änderung. Erstelle vor dem Start bitte einen Feature request, damit wir den Umfang abstimmen können.

## Änderungen validieren

Installiere vor dem Erstellen eines Pull Requests die Abhängigkeiten und führe die Wörterbuchvalidierung und die Tests aus.

```bash
pnpm install --frozen-lockfile
pnpm run validate
pnpm test
```

Die Wörterbuchvalidierung (`pnpm run validate`) prüft Format und Metadaten der Wörterbücher, doppelte Schlüssel, leere Schlüssel oder Schlüssel mit Leerzeichen an den Rändern, ob die Schlüssel in allen Wörterbüchern und in allen `_locales` übereinstimmen, ob alle `__MSG_*__`-Platzhalter in `manifest.json` aufgelöst werden und ob `shared.js` im ersten `content_scripts`-Eintrag vor `content.js` geladen wird. Außerdem prüft sie die Einstellungen in `manifest.json` für die Unterstützung von GitHub Enterprise Cloud (`*.ghe.com`): Statische Content Scripts und öffentliche Ressourcen (`web_accessible_resources`) gelten nur für `github.com`, bei der Installation sind keine Host-Berechtigungen erforderlich, `https://*.ghe.com/*` ist die einzige optionale Host-Berechtigung, die Berechtigung `scripting` ist vorhanden, der letzte Eintrag von `background.scripts` ist dieselbe Datei wie `background.service_worker` und lädt die vorherigen Einträge mit `importScripts`, und diese Dateien sind in der von `build.sh` erstellten ZIP-Datei enthalten. Außerdem warnt es vor Selbstzuordnungen und Übersetzungsketten, deren Ergebnis sich beim nächsten Durchlauf erneut ändert, und lehnt Übersetzungszyklen der Länge zwei oder mehr als Fehler ab. Bei Erfolg zeigt es die Anzahl der Einträge pro Sprache und gegebenenfalls informative Warnungen an. Sie prüft auch, ob Typ und Reihenfolge der Inline-Tags mit dem Original übereinstimmen, ob die Übersetzung außerhalb der Tags keinen Text an Stellen hinzufügt, an denen das Original keinen hat, und ob der Text in `<code>` unverändert ist.

`pnpm run validate` prüft mit `scripts/variables.mjs`, ob alle Variablen unterstützt werden und ob Original und Übersetzung dieselben Variablen verwenden. Ein Schlüssel mit Variablen muss außerhalb von Tags und Variablen mindestens einen ASCII-Buchstaben enthalten. `pnpm test` prüft, ob die mitgelieferten Übersetzungen die Regeln des Benutzerwörterbuchs erfüllen, auch für verlinkte Namen.

Es prüft dagegen **nicht** die Platzierung der Abschnitte, die Einrückung der Schlüssel und ob die Namen der Locale-Verzeichnisse zu den Codes in `languages.json` passen. Diese drei Punkte müssen von Hand geprüft werden.

Die CI führt bei jedem Pull Request die oben genannten Wörterbuchprüfungen und Tests sowie JavaScript-Syntaxprüfungen (`node --check`) aus. Wenn du sie vorher lokal ausführst, sparst du dir Rückfragen.

## Pull Requests

- Erstelle deinen Branch von `main` und öffne den Pull Request gegen `main`.
- In `main` sammeln sich die Änderungen für das nächste Release. Pull Requests werden per Squash gemergt.
- Releases übernehmen die Maintainer. Nachdem ein Pull Request gemergt wurde, der die Version in `manifest.json` erhöht, wird auf `main` ein Tag im Format `vX.Y.Z` gesetzt und das Release-Zip automatisch erstellt.
- Schreibe Commit-Nachrichten auf Englisch.
- Beschränke jeden Pull Request auf eine logische Änderung. Wörterbucheinträge für eine GitHub-Seite, ein Bugfix und ein Doku-Update sind drei Pull Requests, nicht einer.
- Verlinke das zugehörige Issue, falls es eines gibt.
- Die CI muss erfolgreich sein.
- Bei Übersetzungsänderungen helfen Screenshots vom Zustand vorher und nachher sehr.

## Lizenz

Mit deinem Beitrag erklärst du dich einverstanden, dass er unter der [MIT-Lizenz](/LICENSE) dieses Projekts lizenziert wird.
