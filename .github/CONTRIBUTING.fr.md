[English](/.github/CONTRIBUTING.md) | [日本語](/.github/CONTRIBUTING.ja.md) | [简体中文](/.github/CONTRIBUTING.zh-CN.md) | [繁體中文](/.github/CONTRIBUTING.zh-TW.md) | [Español](/.github/CONTRIBUTING.es.md) | [Deutsch](/.github/CONTRIBUTING.de.md) | [Português (Brasil)](/.github/CONTRIBUTING.pt-BR.md) | [한국어](/.github/CONTRIBUTING.ko.md) | [Français](/.github/CONTRIBUTING.fr.md) | [Русский](/.github/CONTRIBUTING.ru.md)

# Contribuer à GitHub UI Translator

Merci de l’intérêt que vous portez à l’amélioration de GitHub UI Translator. Ce document explique comment signaler un problème, comment modifier les dictionnaires de traduction et quelles conditions vos modifications doivent remplir pour être fusionnées.

Pour installer et utiliser l’extension, consultez le [README](/README.fr.md).

## Comment contribuer

| Ce que vous voulez faire | Où aller |
| --- | --- |
| Signaler un comportement qui ne fonctionne pas | [Bug report](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=bug_report.yml) |
| Proposer une traduction pour une langue déjà prise en charge | [Translation request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml) |
| Proposer une nouvelle fonctionnalité ou une nouvelle langue | [Feature request](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=feature_request.yml) |
| Poser une question ou discuter d’une idée | [Discussions](https://github.com/nobuo-miura/github-ui-translator/discussions) |

Les issues vierges sont désactivées : choisissez le modèle qui convient. Chaque modèle vous demande de confirmer que vous avez déjà cherché parmi les issues existantes.

## Avant de commencer

Lisez d’abord la [portée de la traduction (English)](/docs/translation-scope.md). Elle définit la règle la plus importante de ce projet : **l’extension traduit uniquement le texte fixe de l’interface de GitHub et laisse volontairement sans traduction le contenu créé par les utilisateurs.**

Les README, le corps des issues, les commentaires, les blocs de code, les noms de fichiers, les noms de dépôts, les noms d’utilisateur et les titres des pages du Wiki sont exclus délibérément, même lorsqu’ils correspondent exactement à une clé du dictionnaire. Une modification qui traduit l’un de ces éléments ne sera pas fusionnée : mieux vaut donc comprendre cette limite avant d’écrire du code.

## Préparer l’environnement de développement

Clonez le dépôt et chargez-le comme extension non empaquetée.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome** : ouvrez `chrome://extensions`, activez le mode développeur, cliquez sur « Charger l’extension non empaquetée » et sélectionnez le dossier cloné (celui qui contient `manifest.json`).
- **Firefox** : ouvrez `about:debugging#/runtime/this-firefox`, cliquez sur « Charger un module complémentaire temporaire… » et sélectionnez `manifest.json`. Un module temporaire est supprimé au redémarrage de Firefox : rechargez-le à chaque session.

Aucune étape de build ni installation de dépendances n’est nécessaire pour charger et utiliser l’extension. Après avoir modifié un fichier, rechargez l’extension et actualisez la page GitHub sur laquelle vous faites vos tests.

La validation des dictionnaires et les tests nécessitent Node.js. Installez les dépendances de test avec la version de pnpm indiquée par `packageManager` dans `package.json`. La CI utilise Node 26.

## Modifier les dictionnaires

Les traductions se trouvent dans `dictionaries/<code>.json`. Il y en a actuellement dix : [`ja.json`](/dictionaries/ja.json), [`zh-CN.json`](/dictionaries/zh-CN.json), [`zh-TW.json`](/dictionaries/zh-TW.json), [`es.json`](/dictionaries/es.json), [`de.json`](/dictionaries/de.json), [`pt-BR.json`](/dictionaries/pt-BR.json), [`ko.json`](/dictionaries/ko.json), [`fr.json`](/dictionaries/fr.json), [`ru.json`](/dictionaries/ru.json) et [`uk.json`](/dictionaries/uk.json).

```jsonc
{
  "language": "fr",
  "name": "Français",
  "translations": {
    // ==== Repository navigation ====
    "Code": "Code",
    "Issues": "Issues"
  }
}
```

Huit règles sont importantes. Le script de validation vérifie ce qu’il peut déterminer à partir des fichiers ; le reste doit être contrôlé lors de la revue.

**1. Tous les dictionnaires doivent contenir exactement les mêmes clés.** C’est l’erreur la plus fréquente. Si vous ajoutez une entrée uniquement à `ja.json` sans l’ajouter aux autres dictionnaires, la CI échoue avec `missing keys`. Ajoutez l’entrée à *tous* les dictionnaires dans la même pull request. Si vous ne pouvez pas la traduire dans une langue que vous ne maîtrisez pas, indiquez-le dans la pull request plutôt que d’omettre la clé.

**2. Faites correspondre la clé à l’intégralité du texte anglais.** L’extension recherche d’abord une correspondance exacte après avoir normalisé les espaces. Avant la comparaison, l’extension supprime les espaces en début et en fin de chaîne et réduit les suites d’espaces, y compris les sauts de ligne, à une seule espace. Cette règle vaut pour le texte visible et les valeurs d’attributs comme `aria-label`, `placeholder`, `value` des boutons, `data-disable-with` et `data-confirm`. Les clés elles-mêmes ne doivent pas comporter d’espaces initiaux ou finaux. En l’absence de correspondance exacte, l’extension compare le texte d’origine dans son intégralité aux clés contenant des variables. Une espace dans la partie fixe peut aussi correspondre à des sauts de ligne ou à plusieurs espaces consécutives. Les espaces consécutives et idéographiques du nom de catégorie (`{category}`) sont conservées. Lors de la revue, vérifiez que chaque clé correspond à l’intégralité du texte anglais affiché sur GitHub.

**3. Les commentaires doivent occuper une ligne entière.** Les fichiers sont au format JSON avec des commentaires de ligne `//` (format JSONC). Comme `JSON.parse` ne prend pas en charge les commentaires, l’extension supprime les lignes de commentaire avant l’analyse. Un commentaire placé en fin de ligne après une valeur provoque une erreur d’analyse.

**4. Regroupez les entrées par écran de GitHub.** Chaque groupe commence par un commentaire `// ==== Nom de la section ====`. Ajoutez les nouvelles entrées dans le groupe correspondant, et non à la fin du fichier. C’est ce qui permet de savoir quelle section est concernée lorsque GitHub modifie son interface. L’emplacement n’est pas vérifié : une entrée placée dans le mauvais groupe passe la CI.

**5. Indentez les clés avec quatre espaces.** La détection des clés en double lit le fichier brut ligne par ligne et ne reconnaît que les clés ayant exactement cette indentation. Une indentation différente ne provoque pas d’erreur : elle exclut silencieusement ces clés de la vérification, si bien qu’un vrai doublon peut passer inaperçu.

**6. Les chaînes de traduction doivent converger.** Une traduction est parfois identique à l’original pour indiquer qu’un nom de produit ne doit pas être traduit, comme `"Wiki": "Wiki"`. Le script de validation signale ces auto-correspondances comme des avertissements, et non comme des erreurs. En revanche, une traduction qui alterne entre deux valeurs différentes ou plus, comme `A → B → A`, ne converge jamais et provoque une erreur. Une chaîne qui ne forme pas de cycle mais dont le résultat change encore au passage suivant est aussi signalée comme avertissement pour pouvoir être revue.

**7. Conservez les types et l’ordre des balises en ligne.** Si une clé contient des balises telles que `<a>`, `<strong>` ou `<code>`, la traduction doit conserver les mêmes types de balises dans le même ordre. Ne supprimez pas les balises et ne les réorganisez pas. L’extension remplace uniquement le texte, sans réorganiser les éléments DOM existants. Pour la même raison, n’ajoutez pas de texte là où l’original n’en a pas : avant la première balise, après la dernière ou entre deux balises adjacentes. La page n’y contient aucun texte à remplacer, et toute la phrase reste alors non traduite. Placez ce texte dans une balise ou reformulez la phrase (par exemple, écrivez `<a>….</a>` et non `<a>…</a>.`). Laissez le texte à l’intérieur de `<code>` exactement comme dans l’original : la page ne traduit pas le contenu de `<code>`, et le modifier laisse toute la phrase non traduite. Le script de validation vérifie aussi que les types et l’ordre des balises correspondent à l’original, qu’aucun texte n’est ajouté à ces endroits et que le texte à l’intérieur de `<code>` est inchangé. Certaines balises `<span>` sont affichées ou masquées selon la largeur de l’écran (par exemple, `Save <span>changes</span>`). Dans ce cas, la traduction doit rester compréhensible sans le texte qu’elles contiennent. Les autres balises `<span>`, comme celles des exigences de mot de passe, des noms d’utilisateur ou des touches du clavier, font toujours partie de la phrase.

**8. Utilisez des variables pour les noms d’utilisateur et de dépôt.** Si une phrase contient un nom qui varie selon la personne ou le dépôt, écrivez `{user}`, `{owner}` ou `{repo}` à sa place (par exemple, `Export data for <strong>@{user}</strong>.`). Pour les adresses e-mail, utilisez `{email}` ; pour les numéros de téléphone, `{phone}` ; pour les touches du clavier, `{key}` ; pour les catégories de discussions, `{category}` ; pour les noms de GitHub Apps dans les pages de paramètres de l’application, `{app}` ; pour les noms d’équipe sur les pages d’équipe d’une organisation, `{team}` ; pour les noms de jetons d’accès personnels sur les pages de jetons d’une organisation, `{token}` ; pour les noms de branche sur les pages Pulse et Contributors, `{branch}` ; pour les dates, `{date}`. Le nom affiché sur la page est inséré tel quel dans la traduction. Si une phrase contient deux noms différents, ajoutez un numéro, comme dans `{user}` et `{user2}`. Utilisez dans la traduction les mêmes variables que dans l’original ; le script de validation le vérifie. Pour les quantités, utilisez `{count}` et ajoutez une clé distincte pour le singulier anglais (par exemple, `1 key` et `{count} keys`). Si la forme du mot dépend du nombre dans votre langue, choisissez une formulation valable pour tous les nombres. Les autres variables ne sont pas prises en charge.

Si vous répétez une variable, sa valeur doit être la même à chaque occurrence. Utilisez les suffixes de 2 à 9 pour distinguer les valeurs. Si la traduction varie selon le nombre alors que le texte anglais reste identique, créez des clés distinctes comme `1 new` et `{count} new`. Conservez le contenu et l’ordre des liens qui ne contiennent qu’un nom, comme `<a>{user}</a>`. N’ajoutez pas de `@` et n’intervertissez pas les noms entre les liens, car leurs destinations restent les mêmes.

Les valeurs doivent être des chaînes non vides. Une clé en double dans un même fichier est une erreur.

## Principes de traduction

- Privilégiez les termes que les développeurs dont c’est la langue maternelle utilisent réellement. Une traduction qui se lit naturellement à l’écran compte davantage qu’une reprise littérale de la localisation officielle de GitHub.
- Servez-vous de la traduction et de l’écriture de la documentation officielle de GitHub comme référence. Consultez la [documentation en japonais](https://docs.github.com/ja), [en chinois simplifié](https://docs.github.com/zh), [en espagnol](https://docs.github.com/es), [en allemand](https://docs.github.com/de), [en portugais](https://docs.github.com/pt), [en coréen](https://docs.github.com/ko), [en français](https://docs.github.com/fr) et [en russe](https://docs.github.com/ru). Il n’existe pas de documentation officielle en chinois traditionnel.
- Vérifiez le contexte sur l’écran actuel de GitHub et tenez compte des endroits connus où la même clé anglaise est utilisée. Comme une clé de dictionnaire ne peut avoir qu’une seule traduction, privilégiez une formulation qui reste claire dans tous ces contextes.
- Restez cohérent avec les traductions et l’écriture associées du dictionnaire existant, et conservez les noms de produits et de fonctionnalités que GitHub laisse en anglais.
- Si vous choisissez une traduction différente de la documentation officielle ou modifiez une traduction existante, expliquez pourquoi dans la pull request. En cas de désaccord entre les mainteneurs et les contributeurs natifs, l’avis des locuteurs natifs prévaut.

## Ajouter une nouvelle langue

1. Ajoutez `dictionaries/<code>.json` au format ci-dessus. Le champ `language` doit être égal à `<code>` et le champ `name` doit être égal au nom d’affichage que vous enregistrez à l’étape 2.
2. Ajoutez `{ "code": "<code>", "name": "<nom d’affichage>" }` à [`languages.json`](/languages.json). La fenêtre contextuelle et la page d’options lisent toutes deux cette liste.
3. Ajoutez `_locales/<code de paramètres régionaux>/messages.json` avec les mêmes clés de message que [`_locales/en/messages.json`](/_locales/en/messages.json). Cela localise l’interface propre à l’extension (la fenêtre contextuelle, la page d’options, ainsi que le nom et la description de l’extension) ; c’est un mécanisme distinct des dictionnaires de traduction de GitHub.

**Le nom du répertoire de paramètres régionaux n’est pas toujours identique au code du dictionnaire.** WebExtensions exige le format `langue_RÉGION` séparé par un tiret bas, alors que les codes de dictionnaire utilisent le format BCP 47 séparé par un trait d’union. Le chinois simplifié et le portugais brésilien en sont des exemples existants.

| | Code du dictionnaire | Répertoire de paramètres régionaux |
| --- | --- | --- |
| Japonais | `ja` | `_locales/ja` |
| Chinois simplifié | `zh-CN` | `_locales/zh_CN` |
| Chinois traditionnel | `zh-TW` | `_locales/zh_TW` |
| Espagnol | `es` | `_locales/es` |
| Allemand | `de` | `_locales/de` |
| Portugais brésilien | `pt-BR` | `_locales/pt_BR` |
| Coréen | `ko` | `_locales/ko` |
| Français | `fr` | `_locales/fr` |
| Russe | `ru` | `_locales/ru` |
| Ukrainien | `uk` | `_locales/uk` |

Le navigateur ignore les répertoires nommés `_locales/zh-CN` ou `_locales/pt-BR`, et rien ne le détecte. [`scripts/validate.mjs`](/scripts/validate.mjs) compare seulement les clés de message entre les répertoires de paramètres régionaux existants et ne vérifie pas leur correspondance avec les codes de `languages.json`. L’interface et les métadonnées de l’extension reviennent alors silencieusement à l’anglais.

Un nouveau dictionnaire doit contenir toutes les clés des dictionnaires existants : c’est donc une modification importante. Avant de commencer, ouvrez un Feature request pour que nous nous mettions d’accord sur la portée.

## Valider vos modifications

Avant d’ouvrir une pull request, installez les dépendances et exécutez la validation des dictionnaires et les tests.

```bash
pnpm install --frozen-lockfile
pnpm run validate
pnpm test
```

Le validateur de dictionnaires (`pnpm run validate`) vérifie le format et les métadonnées des dictionnaires, les clés en double, les clés vides ou entourées d’espaces, la correspondance des clés entre tous les dictionnaires et entre tous les `_locales`, la résolution de tous les espaces réservés `__MSG_*__` de `manifest.json`, et le chargement de `shared.js` avant `content.js` dans la première entrée de `content_scripts`. Il vérifie aussi les réglages de `manifest.json` pour la prise en charge de GitHub Enterprise Cloud (`*.ghe.com`) : les content scripts statiques et les ressources publiques (`web_accessible_resources`) sont limités à `github.com`, aucune autorisation d’hôte n’est requise à l’installation, `https://*.ghe.com/*` est la seule autorisation d’hôte facultative, l’autorisation `scripting` est présente, la dernière entrée de `background.scripts` est le même fichier que `background.service_worker` et charge les entrées précédentes avec `importScripts`, et ces fichiers sont inclus dans le zip créé par `build.sh`. Il signale aussi les auto-correspondances et les chaînes de traduction dont le résultat change encore au passage suivant, et rejette les cycles de traduction de longueur deux ou plus. En cas de succès, il affiche le nombre d’entrées par langue et les éventuels avertissements informatifs. Il vérifie aussi que les types et l’ordre des balises en ligne correspondent à l’original, que la traduction n’ajoute pas de texte hors des balises là où l’original n’en a pas, et que le texte à l’intérieur de `<code>` est inchangé.

`pnpm run validate` utilise `scripts/variables.mjs` pour vérifier que toutes les variables sont prises en charge et que le texte d’origine et la traduction utilisent le même ensemble de variables. Une clé contenant des variables doit comporter au moins une lettre ASCII en dehors des balises et des variables. `pnpm test` vérifie que les traductions fournies respectent les règles du dictionnaire utilisateur, y compris celles qui concernent les noms sous forme de liens.

En revanche, il **ne vérifie pas** l’emplacement des sections, l’indentation des clés, ni la correspondance entre les noms des répertoires de paramètres régionaux et les codes de `languages.json`. Ces trois points doivent être vérifiés à la main.

La CI exécute la validation des dictionnaires et les tests ci-dessus, ainsi que les vérifications de syntaxe JavaScript (`node --check`), sur chaque pull request. Les exécuter en local vous évite des allers-retours.

## Pull requests

- Créez votre branche de travail à partir de `main` et ouvrez la pull request vers `main`.
- `main` accumule les modifications de la prochaine version. Les pull requests sont fusionnées en squash.
- Les versions sont publiées par les mainteneurs. Une fois fusionnée la pull request qui augmente la version dans `manifest.json`, un tag au format `vX.Y.Z` est ajouté sur `main` et le zip de la version est créé automatiquement.
- Rédigez les messages de commit en anglais.
- Limitez chaque pull request à une seule modification logique. L’ajout d’entrées au dictionnaire pour un écran, une correction de bug et une mise à jour de la documentation font trois pull requests, et non une.
- Si une issue est liée, ajoutez son lien.
- La CI doit réussir.
- Pour les modifications de traduction, des captures d’écran avant et après sont très utiles.

## Licence

En contribuant, vous acceptez que vos contributions soient placées sous la [licence MIT](/LICENSE) de ce projet.
