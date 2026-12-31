# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHub UI Translator est une extension pour Chrome, Edge et Firefox qui traduit l’interface anglaise de GitHub en japonais, chinois simplifié, chinois traditionnel, espagnol, allemand, portugais brésilien, coréen, français, russe ou ukrainien à l’aide de dictionnaires locaux.
Elle ne dépend d’aucune API de traduction ni d’aucun service cloud externe : toute la traduction s’effectue localement dans le navigateur.

![Résultat de la traduction en français](docs/images/screenshot-fr.png)

<details>
<summary>Captures d’écran en 10 langues</summary>

La première ligne montre l’interface anglaise d’origine de GitHub ; chaque ligne suivante présente le résultat dans une langue.

![Résultats de traduction en 10 langues](docs/images/languages.png)

</details>

## Fonctionnalités

- Effectue toutes les traductions localement, sans envoyer le contenu des pages ni les paramètres à des services externes
- Traduit les textes fixes de l’interface de GitHub, tels que les éléments de navigation et les boutons, tout en évitant les zones de contenu créées par les utilisateurs, comme les fichiers README, les problèmes, les commentaires et les blocs de code
- Permet d’activer ou de désactiver la traduction depuis la fenêtre contextuelle de l’extension
- Attend la fin de l’hydratation React de GitHub avant de traduire l’en-tête global afin de réduire le risque d’interférence avec la recherche globale ; cette fonction peut aussi être désactivée dans la fenêtre contextuelle

## Documentation

- [Périmètre de traduction (English)](docs/translation-scope.md) ([日本語](docs/translation-scope.ja.md))

## Limitations

- Le japonais, le chinois simplifié, le chinois traditionnel, l’espagnol, l’allemand, le portugais brésilien, le coréen, le français, le russe et l’ukrainien sont actuellement pris en charge. D’autres langues seront ajoutées à mesure que leur couverture progressera.
- Les dates et les indications de temps relatif que GitHub affiche avec `<relative-time>` apparaissent dans la langue choisie. Les mots qui les entourent, comme `opened`, et les décomptes comme `3 commits` peuvent rester en anglais. Le contenu créé par les utilisateurs, comme les noms d’utilisateur, est également exclu. Consultez le [périmètre de traduction](docs/translation-scope.md) pour plus de détails.
- GitHub Enterprise Cloud est pris en charge sur `github.com`. Si vous utilisez la résidence des données, ajoutez chaque hôte de votre entreprise (par exemple `octo.ghe.com`) dans l’onglet « GitHub Enterprise » de la page d’options et autorisez l’accès. GitHub Enterprise Server n’est pas pris en charge.
  - Vous pouvez aussi coller une URL HTTPS depuis la barre d’adresse (par exemple `https://octo.ghe.com/orgs/x`). L’autorisation s’applique à l’ensemble du site.
  - Il n’est pas nécessaire d’autoriser l’accès à `*.ghe.com` dans le gestionnaire de modules complémentaires de Firefox. Si vous avez déjà accordé cette autorisation, retirez-la dans l’onglet « GitHub Enterprise » avant d’ajouter des sites.
- L’extension a été testée sur Chrome, Edge et Firefox. D’autres navigateurs basés sur Chromium peuvent également fonctionner, mais n’ont pas été testés explicitement.

## Installation

### Chrome

Chrome 121 ou une version ultérieure est requis.

Installez [GitHub UI Translator depuis le Chrome Web Store](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk).

Si le Chrome Web Store n’est pas accessible dans votre environnement, par exemple sur un appareil administré par une entreprise :

1. Téléchargez le fichier se terminant par `-chromium.zip` dans la [dernière version](https://github.com/nobuo-miura/github-ui-translator/releases/latest), puis extrayez-le.
2. Ouvrez `chrome://extensions` dans Chrome et activez le mode développeur.
3. Cliquez sur « Charger l’extension non empaquetée », puis sélectionnez le dossier extrait.

Les extensions installées manuellement ne se mettent pas à jour automatiquement. Répétez ces étapes lorsqu’une nouvelle version est publiée. Les règles de votre organisation peuvent également interdire le mode développeur ou les extensions installées manuellement ; dans ce cas, contactez votre administrateur.

### Edge

Installez [GitHub UI Translator depuis les modules complémentaires Microsoft Edge](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj).

### Firefox

Firefox 142 ou une version ultérieure est requis.

Installez [GitHub UI Translator depuis Firefox Add-ons](https://addons.mozilla.org/firefox/addon/github-ui-translator/).

Après l’installation, ouvrez une page GitHub telle que `https://github.com/...` : les textes d’interface pris en charge seront automatiquement traduits dans la langue sélectionnée.

### Installation pour le développement (chargement depuis le dépôt)

Pour personnaliser un dictionnaire ou contribuer au développement, clonez le dépôt et chargez directement l’extension.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge** : ouvrez `chrome://extensions` dans Chrome ou `edge://extensions` dans Edge, activez le mode développeur, cliquez sur « Charger l’extension non empaquetée », puis sélectionnez le dossier cloné qui contient `manifest.json`.
- **Firefox** : ouvrez `about:debugging#/runtime/this-firefox`, cliquez sur « Charger un module complémentaire temporaire… », puis sélectionnez le fichier `manifest.json` du dépôt. Un module temporaire est supprimé au redémarrage de Firefox et doit donc être rechargé à chaque session.

## Utilisation

- Cliquez sur l’icône de l’extension dans la barre d’outils pour afficher l’interrupteur de traduction et le sélecteur de langue. Le japonais, le chinois simplifié, le chinois traditionnel, l’espagnol, l’allemand, le portugais brésilien, le coréen, le français, le russe et l’ukrainien sont actuellement inclus ; la liste pourra accueillir d’autres langues lorsque de nouveaux dictionnaires seront ajoutés.
- Tant que vous n’avez pas choisi de langue, l’extension suit la langue d’affichage du navigateur. S’il n’existe pas de dictionnaire pour cette langue, rien n’est traduit tant que vous n’avez pas choisi de langue. Sélectionnez « Automatique » dans le sélecteur pour revenir à ce comportement.
- Toute modification de l’interrupteur ou de la langue recharge les onglets GitHub ouverts afin d’appliquer le nouveau paramètre.
- La fenêtre contextuelle permet aussi de choisir si l’en-tête global doit être traduit et contient un lien vers ce dépôt. La modification de cette option recharge également les onglets GitHub. La traduction de l’en-tête global est activée par défaut et attend la fin de l’hydratation React de GitHub ; désactivez-la si la recherche globale ne s’ouvre pas.
- Pour éviter l’affichage bref du texte anglais, la page reste masquée jusqu’à la fin de la première traduction (0,8 seconde au maximum). Si les pages semblent lentes à s’afficher, désactivez « Réduire le scintillement en anglais » dans la fenêtre contextuelle. La modification s’applique à la prochaine ouverture d’une page.
- Les onglets GitHub déjà ouverts avant une mise à jour de l’extension peuvent ne pas se recharger automatiquement. Si un paramètre n’est pas appliqué, rechargez l’onglet manuellement.
- Ouvrez la page des options de l’extension (`chrome://extensions` dans Chrome, `edge://extensions` dans Edge ou `about:addons` dans Firefox) pour consulter les informations sur les dictionnaires inclus et la version de l’extension.

### Pages non traduites

- Activez « Ne pas traduire cette page » dans la fenêtre contextuelle pour ne plus traduire la page affichée. Activez « Ne pas traduire ce dépôt » pour ne plus traduire aucune page de ce dépôt (issues, pull requests, code, etc.).
- Les exclusions sont enregistrées séparément pour chaque hôte. Les pages sont identifiées par le chemin de l’URL. Les paramètres comme `?tab=...` et tout ce qui suit `#` sont ignorés.
- L’onglet dans lequel vous modifiez le réglage l’applique immédiatement (il est rechargé lorsque vous désactivez la traduction). Les autres onglets GitHub ouverts ne sont pas rechargés, afin de ne pas perdre ce que vous êtes en train de saisir ; ils appliquent la modification à la prochaine page que vous ouvrez. Si vous désactivez le réglage, les onglets ouverts commencent aussitôt à traduire.
- La page des options liste les pages et dépôts exclus sous « Pages non traduites ». Retirez-en un pour le traduire de nouveau.

### Vos propres traductions (dictionnaire utilisateur)

![Vos traductions sur la page d’options](docs/images/user-dictionary-fr.png)

- Faites Alt+clic (Option+clic sur Mac) sur un texte traduit de GitHub pour ouvrir un éditeur. Vous pouvez modifier la traduction, choisir « Afficher en anglais (ne pas traduire) » ou rétablir la traduction fournie. L’enregistrement recharge l’onglet actuel ; dans les autres onglets GitHub ouverts, la modification s’applique après rechargement. Cette fonction peut être désactivée dans la fenêtre contextuelle.
- La page d’options (également accessible via « Gérer vos traductions » dans la fenêtre contextuelle) liste tous les textes fournis pour la langue sélectionnée. Vous pouvez rechercher, modifier, n’afficher que les textes modifiés et les réinitialiser.
- Vos traductions remplacent uniquement des textes fournis existants ; elles ne peuvent pas en ajouter de nouveaux. Elles sont enregistrées uniquement sur cet appareil (`storage.local`). Utilisez Exporter / Importer sur la page d’options pour les sauvegarder ou les transférer vers un autre navigateur.
- Lorsque vous modifiez la traduction de `3 comments`, l’éditeur affiche `{count} comments` comme texte d’origine. Conservez `{count}` dans la traduction. La modification s’applique à tous les nombres qui correspondent à cette clé. Laissez tels quels les liens qui ne contiennent qu’un nom, comme `<a>{user}</a>`.
- « Suggérer sur GitHub » ouvre le formulaire de demande de traduction de ce dépôt avec votre suggestion pré-remplie, un texte à la fois ou jusqu’à 20 textes sélectionnés en une fois. Votre suggestion figure dans l’URL de la page : elle est donc transmise à GitHub à l’ouverture du formulaire. Aucune issue n’est créée ni publiée tant que vous n’avez pas vérifié et soumis le formulaire vous-même. Aucun jeton n’est nécessaire et l’URL de la page consultée n’est pas incluse.

## Personnalisation du dictionnaire

Vous pouvez ajouter ou modifier des traductions en éditant directement le dictionnaire de la langue concernée, par exemple `dictionaries/ja.json`, `dictionaries/zh-CN.json`, `dictionaries/zh-TW.json`, `dictionaries/es.json`, `dictionaries/de.json`, `dictionaries/pt-BR.json`, `dictionaries/ko.json`, `dictionaries/fr.json`, `dictionaries/ru.json` ou `dictionaries/uk.json`.
Les entrées sont regroupées par écran GitHub (navigation du dépôt, paramètres du dépôt, paramètres de l’organisation, etc.). Chaque groupe commence par une ligne de commentaire `// ====`, ce qui permet d’identifier rapidement l’écran correspondant et de repérer les changements dans les textes de l’interface GitHub.

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== Navigation du dépôt ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== Détails de la discussion ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- Le fichier est au format JSON avec des commentaires de ligne `//` (style JSONC). Seuls les commentaires occupant une ligne entière sont pris en charge ; les commentaires placés après une valeur ne le sont pas. Comme `JSON.parse` et `fetch().json()` ne gèrent pas les commentaires, l’extension supprime les lignes de commentaire avant l’analyse.
- L’extension recherche d’abord une correspondance exacte après avoir normalisé les espaces. Avant la comparaison, l’extension supprime les espaces en début et en fin de chaîne et réduit les suites d’espaces, y compris les sauts de ligne, à une seule espace. Cette règle vaut pour le texte visible et les valeurs d’attributs comme `aria-label`, `placeholder`, `value` des boutons, `data-disable-with` et `data-confirm`. Les clés elles-mêmes ne doivent pas comporter d’espaces initiaux ou finaux.
- En l’absence de correspondance exacte, l’extension compare le texte d’origine dans son intégralité aux clés contenant des variables. Une espace dans la partie fixe peut aussi correspondre à des sauts de ligne ou à plusieurs espaces consécutives. Les espaces consécutives et idéographiques du nom de catégorie (`{category}`) sont conservées.
- Après avoir modifié un dictionnaire, rechargez l’extension depuis `chrome://extensions` dans Chrome, `edge://extensions` dans Edge ou `about:debugging` dans Firefox.

### Ajout d’une langue

1. Ajoutez `dictionaries/<code>.json` (par exemple `dictionaries/en.json`) en conservant le même format.
2. Ajoutez `{ "code": "<code>", "name": "<display name>" }` à `languages.json`. La fenêtre contextuelle et la page des options utilisent toutes deux cette liste commune. Ajoutez aussi le code à `BUNDLED_LANGUAGES` dans `shared.js`, dans le même ordre.
3. Exécutez `node scripts/validate.mjs` pour vérifier le format des dictionnaires, les clés en double, les variables et les balises en ligne, les métadonnées, l’égalité des clés entre les dictionnaires inclus, les auto-correspondances, les chaînes de traduction et les cycles qui ne convergent pas.

La fenêtre contextuelle, la page des options et les métadonnées de l’extension utilisent le mécanisme `_locales` des extensions de navigateur, indépendamment des dictionnaires de traduction de GitHub. Pour proposer également l’interface de l’extension dans une nouvelle langue, ajoutez `_locales/<code>/messages.json` avec les mêmes clés de message que `_locales/en/messages.json`.

## Structure du projet

```text
github-ui-translator/
├─ manifest.json
├─ shared.js        # Recherche dans le dictionnaire, liste des langues et localisation de l’interface
├─ languages.json   # Langues incluses pour la traduction de GitHub
├─ background.js    # Autorisations Enterprise, enregistrement des scripts de contenu et chargement des dictionnaires
├─ cloak.js/css     # Masque la page jusqu’à la fin de la traduction pour éviter l’affichage bref du texte anglais
├─ content.js       # Moteur de traduction qui parcourt le DOM à l’aide d’une liste d’autorisation
├─ popup.html/js    # Fenêtre contextuelle de la barre d’outils avec interrupteur de traduction
├─ options.html/js  # Dictionnaire utilisateur, exclusions et paramètres Enterprise
├─ _locales/        # Messages localisés de la fenêtre contextuelle, des options et des métadonnées
├─ dictionaries/
│  ├─ ja.json       # Dictionnaire japonais
│  ├─ zh-CN.json    # Dictionnaire chinois simplifié
│  ├─ zh-TW.json    # Dictionnaire chinois traditionnel
│  ├─ es.json       # Dictionnaire espagnol
│  ├─ de.json       # Dictionnaire allemand
│  ├─ pt-BR.json    # Dictionnaire portugais brésilien
│  ├─ ko.json       # Dictionnaire coréen
│  ├─ fr.json       # Dictionnaire français
│  ├─ ru.json       # Dictionnaire russe
│  └─ uk.json       # Dictionnaire ukrainien
├─ docs/
│  ├─ translation-scope.md     # Version anglaise
│  └─ translation-scope.ja.md  # Version japonaise
├─ scripts/
│  ├─ contributors.mjs   # Vérification des crédits de traduction
│  ├─ inline-text.mjs    # Position du texte autour des balises en ligne
│  ├─ manifest-for.mjs   # Génération du manifeste pour chaque navigateur
│  ├─ validate.mjs       # Validation des dictionnaires et de la localisation
│  └─ variables.mjs      # Vérification des variables du dictionnaire
├─ test/            # Tests automatisés
└─ icons/
```

## Contribuer

Les améliorations des traductions et les signalements de bugs sont les bienvenus. Les corrections proposées par des locuteurs natifs pour rendre les traductions plus naturelles sont particulièrement utiles.

- Proposez des traductions améliorées ou manquantes via une [demande de traduction](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml). Vous pouvez écrire en anglais ou en français
- Faites Alt+clic (Option+clic sur Mac) sur un texte traduit pour voir l’original en anglais ; « Suggérer sur GitHub » ouvre une demande de traduction préremplie
- Signalez les bugs ou proposez des fonctionnalités dans les [Issues](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose)
- Avant d’ouvrir une pull request, veuillez lire le [guide de contribution](.github/CONTRIBUTING.fr.md)

### Contributeurs aux traductions

Merci à toutes les personnes qui ont contribué aux traductions.

| Langue | Contributeurs |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## Licence

[Licence MIT](./LICENSE)
