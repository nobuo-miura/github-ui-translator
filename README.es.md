# GitHub UI Translator

[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Русский](README.ru.md) | [Українська](README.uk.md)

[![Latest Release](https://img.shields.io/github/v/release/nobuo-miura/github-ui-translator?label=Latest%20Release)](https://github.com/nobuo-miura/github-ui-translator/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/igdplojdbbpfbedgoaokfcagpkofmngk?label=Chrome%20Web%20Store&logo=googlechrome)](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/dynamic/json?label=Microsoft%20Edge%20Add-ons&logo=microsoftedge&query=%24.version&prefix=v&url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Ffgjocjmjjghflobobinafkbkeildanoj)](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj)
[![Firefox Add-ons](https://img.shields.io/amo/v/github-ui-translator?label=Firefox%20Add-ons&logo=firefoxbrowser)](https://addons.mozilla.org/firefox/addon/github-ui-translator/)
[![Validation](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml/badge.svg)](https://github.com/nobuo-miura/github-ui-translator/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

GitHub UI Translator es una extensión para Chrome, Edge y Firefox que traduce la interfaz en inglés de GitHub al japonés, chino simplificado, chino tradicional, español, alemán, portugués de Brasil, coreano, francés, ruso o ucraniano mediante diccionarios locales.
No depende de API de traducción ni de servicios en la nube externos: toda la traducción se realiza localmente en el navegador.

![Resultado de la traducción al español](docs/images/screenshot-es.png)

<details>
<summary>Capturas de 10 idiomas</summary>

La primera fila muestra la interfaz original de GitHub en inglés; las filas siguientes muestran el resultado en cada idioma.

![Resultados de traducción en 10 idiomas](docs/images/languages.png)

</details>

## Características

- Realiza toda la traducción de forma local, sin enviar el contenido de las páginas ni la configuración a servicios externos
- Traduce textos fijos de la interfaz de GitHub, como elementos de navegación y botones, y evita las áreas con contenido creado por usuarios, como archivos README, incidencias, comentarios y bloques de código
- Permite activar o desactivar la traducción desde la ventana emergente de la extensión
- Traduce el encabezado global después de que finalice la hidratación de React de GitHub para reducir el riesgo de interferir con la búsqueda global; esta opción también se puede desactivar desde la ventana emergente

## Documentación

- [Ámbito de traducción (English)](docs/translation-scope.md) ([日本語](docs/translation-scope.ja.md))

## Limitaciones

- Actualmente se admiten japonés, chino simplificado, chino tradicional, español, alemán, portugués de Brasil, coreano, francés, ruso y ucraniano. Se añadirán más idiomas a medida que se amplíe la cobertura.
- Las fechas y horas relativas que GitHub muestra con `<relative-time>` aparecen en el idioma seleccionado. Las palabras que las acompañan, como `opened`, y los recuentos como `3 commits` pueden seguir en inglés. También se excluye el contenido creado por usuarios, como los nombres de usuario. Consulta el [ámbito de traducción](docs/translation-scope.md) para obtener más información.
- Se admite GitHub Enterprise Cloud en `github.com`. Si usas la residencia de datos, agrega cada host de tu empresa (por ejemplo, `octo.ghe.com`) en la pestaña «GitHub Enterprise» de la página de opciones y permite el acceso. GitHub Enterprise Server no es compatible.
  - También puedes pegar una URL HTTPS de la barra de direcciones (por ejemplo, `https://octo.ghe.com/orgs/x`). El permiso se aplica a todo el sitio.
  - No necesitas permitir el acceso a `*.ghe.com` en el administrador de complementos de Firefox. Si ya lo permitiste, quita ese permiso en la pestaña «GitHub Enterprise» antes de agregar sitios.
- Se ha probado en Chrome, Edge y Firefox. Es posible que también funcione en otros navegadores basados en Chromium, pero no se han probado expresamente.

## Instalación

### Chrome

Se necesita Chrome 121 o una versión posterior.

Instala [GitHub UI Translator desde Chrome Web Store](https://chromewebstore.google.com/detail/github-ui-translator/igdplojdbbpfbedgoaokfcagpkofmngk).

Si Chrome Web Store no está disponible en tu entorno, por ejemplo, en un dispositivo administrado por una empresa:

1. Descarga el archivo que termina en `-chromium.zip` de la [versión más reciente](https://github.com/nobuo-miura/github-ui-translator/releases/latest) y extráelo.
2. Abre `chrome://extensions` en Chrome y activa el modo de desarrollador.
3. Haz clic en «Cargar descomprimida» y selecciona la carpeta extraída.

Las extensiones instaladas manualmente no se actualizan de forma automática. Repite estos pasos cuando se publique una versión nueva. Es posible que las políticas de tu organización también bloqueen el modo de desarrollador o las extensiones instaladas manualmente; en ese caso, ponte en contacto con el administrador.

### Edge

Instala [GitHub UI Translator desde Complementos de Microsoft Edge](https://microsoftedge.microsoft.com/addons/detail/fgjocjmjjghflobobinafkbkeildanoj).

### Firefox

Se necesita Firefox 142 o una versión posterior.

Instala [GitHub UI Translator desde Complementos para Firefox](https://addons.mozilla.org/firefox/addon/github-ui-translator/).

Después de instalarlo, abre una página de GitHub como `https://github.com/...` y los textos compatibles de la interfaz se traducirán automáticamente al idioma seleccionado.

### Instalación para desarrollo (cargar desde el repositorio)

Para personalizar un diccionario o colaborar con el desarrollo, clona el repositorio y carga la extensión directamente.

```sh
git clone https://github.com/nobuo-miura/github-ui-translator.git
```

- **Chrome / Edge**: abre `chrome://extensions` en Chrome o `edge://extensions` en Edge, activa el modo de desarrollador, haz clic en «Cargar descomprimida» y selecciona la carpeta clonada que contiene `manifest.json`.
- **Firefox**: abre `about:debugging#/runtime/this-firefox`, haz clic en «Cargar complemento temporal…» y selecciona el archivo `manifest.json` del repositorio. Los complementos temporales se eliminan al reiniciar Firefox, por lo que hay que volver a cargarlos en cada sesión.

## Uso

- Haz clic en el icono de la extensión en la barra de herramientas para abrir el interruptor de traducción y el selector de idioma. Actualmente se incluyen japonés, chino simplificado, chino tradicional, español, alemán, portugués de Brasil, coreano, francés, ruso y ucraniano; la lista desplegable puede ampliarse cuando se añadan nuevos diccionarios.
- Mientras no elijas un idioma, la extensión usa el idioma de visualización del navegador. Si no hay un diccionario para ese idioma, no se traduce nada hasta que elijas uno. Selecciona «Automático» en el selector para volver a este comportamiento.
- Al cambiar el interruptor o el idioma, las pestañas de GitHub abiertas se vuelven a cargar para aplicar la nueva configuración.
- La ventana emergente también permite decidir si se traduce el encabezado global e incluye un enlace a este repositorio. Cambiar esta opción también vuelve a cargar las pestañas de GitHub. La traducción del encabezado global está activada de forma predeterminada y espera a que termine la hidratación de React de GitHub; desactívala si la búsqueda global no se abre.
- Para evitar que se vea brevemente el texto en inglés, la página permanece oculta hasta que termina la primera traducción (0,8 segundos como máximo). Si las páginas tardan en aparecer, desactiva «Reducir el parpadeo en inglés» en la ventana emergente. El cambio se aplica la próxima vez que abras una página.
- Es posible que las pestañas de GitHub que ya estaban abiertas antes de actualizar la extensión no se vuelvan a cargar automáticamente. Si un ajuste no se aplica, vuelve a cargar la pestaña manualmente.
- Abre la página de opciones de la extensión (`chrome://extensions` en Chrome, `edge://extensions` en Edge o `about:addons` en Firefox) para consultar la información de los diccionarios incluidos y la versión de la extensión.

### Páginas sin traducir

- Activa «No traducir esta página» en la ventana emergente para dejar de traducir la página actual. Activa «No traducir este repositorio» para dejar de traducir todas las páginas de ese repositorio (issues, pull requests, código, etc.).
- Las exclusiones se guardan por separado para cada host. Las páginas se identifican por la ruta de la URL. Se ignoran las consultas como `?tab=...` y todo lo que va después de `#`.
- La pestaña en la que cambias el ajuste lo aplica de inmediato (se vuelve a cargar al dejar de traducir). Las demás pestañas de GitHub abiertas no se vuelven a cargar, para que no pierdas lo que estés escribiendo; aplican el cambio la próxima vez que navegues a otra página. Al desactivar el ajuste, las pestañas abiertas empiezan a traducir de inmediato.
- La página de opciones muestra las páginas y los repositorios excluidos en «Páginas sin traducir». Quita uno para volver a traducirlo.

### Tus propias traducciones (diccionario de usuario)

![Tus traducciones en la página de opciones](docs/images/user-dictionary-es.png)

- Haz Alt+clic (Opción+clic en Mac) en un texto traducido de GitHub para abrir un editor. Puedes cambiar la traducción, elegir «Mostrar en inglés (no traducir)» o volver a la traducción incluida. Al guardar se recarga la pestaña actual; en las demás pestañas de GitHub abiertas, el cambio se aplica al recargarlas. Puedes desactivarlo en la ventana emergente.
- La página de opciones (también accesible desde «Gestionar tus traducciones» en la ventana emergente) muestra todos los textos incluidos del idioma seleccionado. Puedes buscar, editar, mostrar solo los editados y restablecerlos.
- Tus traducciones solo sustituyen textos incluidos existentes; no pueden añadir textos nuevos. Se guardan solo en este dispositivo (`storage.local`). Usa Exportar / Importar en la página de opciones para hacer una copia de seguridad o llevarlas a otro navegador.
- Al editar la traducción de `3 comments`, verás `{count} comments` como texto original. Conserva `{count}` en la traducción. El cambio se aplica a todas las cantidades que coincidan con esa clave. Deja intactos los enlaces que solo contienen un nombre, como `<a>{user}</a>`.
- «Sugerir en GitHub» abre el formulario de solicitud de traducción de este repositorio con tu sugerencia ya completada, uno por uno o hasta 20 textos seleccionados a la vez. Tu sugerencia va incluida en la URL de la página, por lo que se envía a GitHub al abrir el formulario. No se crea ni se publica ninguna issue hasta que revises el formulario y lo envíes tú. No se necesita ningún token y no se incluye la URL de la página que estabas viendo.

## Personalización del diccionario

Puedes añadir o modificar traducciones editando directamente el diccionario del idioma correspondiente, por ejemplo, `dictionaries/ja.json`, `dictionaries/zh-CN.json`, `dictionaries/zh-TW.json`, `dictionaries/es.json`, `dictionaries/de.json`, `dictionaries/pt-BR.json`, `dictionaries/ko.json`, `dictionaries/fr.json`, `dictionaries/ru.json` o `dictionaries/uk.json`.
Las entradas se agrupan por pantalla de GitHub (navegación del repositorio, configuración del repositorio, configuración de la organización, etc.) y cada grupo comienza con una línea de comentario `// ====`. Así es más fácil identificar dónde aparece cada entrada y detectar cambios en los textos de la interfaz de GitHub.

```jsonc
{
  "language": "ja",
  "name": "日本語",
  "translations": {
    // ==== Navegación del repositorio ====
    "Code": "コード",
    "Issues": "イシュー",
    // ==== Detalles de la discusión ====
    "1 comment": "1 件のコメント",
    "{count} comments": "{count} 件のコメント"
  }
}
```

- El archivo es JSON con comentarios de línea `//` (estilo JSONC). Solo se admiten comentarios que ocupen toda la línea; no se admiten comentarios al final de una línea después de un valor. La extensión elimina las líneas de comentarios antes de analizar el archivo, ya que `JSON.parse` y `fetch().json()` no admiten comentarios.
- La extensión busca primero una coincidencia exacta tras normalizar los espacios en blanco. Antes de comparar el texto visible y los valores de atributos como `aria-label`, `placeholder`, `value` de los botones, `data-disable-with` y `data-confirm`, la extensión elimina los espacios iniciales y finales y reduce los espacios consecutivos, incluidos los saltos de línea, a un solo espacio. Las claves del diccionario no deben contener espacios iniciales ni finales.
- Si no hay una coincidencia exacta, la extensión compara todo el texto original con las claves que contienen variables. Un espacio en la parte fija también admite saltos de línea y varios espacios seguidos. En el nombre de la categoría (`{category}`) se conservan los espacios consecutivos y los ideográficos.
- Después de editar el diccionario, vuelve a cargar la extensión desde `chrome://extensions` en Chrome, `edge://extensions` en Edge o `about:debugging` en Firefox.

### Añadir un idioma

1. Añade `dictionaries/<code>.json` (por ejemplo, `dictionaries/en.json`) con el mismo formato.
2. Añade `{ "code": "<code>", "name": "<display name>" }` a `languages.json`. Tanto la ventana emergente como la página de opciones cargan esta lista compartida. Añade también el código a `BUNDLED_LANGUAGES` en `shared.js`, en el mismo orden.
3. Ejecuta `node scripts/validate.mjs` para comprobar el formato de los diccionarios, las claves duplicadas, las variables y etiquetas en línea, los metadatos, la igualdad de claves entre los diccionarios incluidos, las asignaciones a sí mismas, las cadenas de traducción y los ciclos que no convergen.

La ventana emergente, la página de opciones y los metadatos de la extensión utilizan el mecanismo `_locales` de las extensiones del navegador de forma independiente a los diccionarios de traducción de GitHub. Para añadir un idioma a la propia interfaz de la extensión, crea también `_locales/<code>/messages.json` con las mismas claves que `_locales/en/messages.json`.

## Estructura del proyecto

```text
github-ui-translator/
├─ manifest.json
├─ shared.js        # Consulta del diccionario, lista de idiomas y localización de la interfaz
├─ languages.json   # Idiomas incluidos para traducir GitHub
├─ background.js    # Permisos de Enterprise, registro de scripts de contenido y carga de diccionarios
├─ cloak.js/css     # Oculta la página hasta que termina la traducción para evitar que se vea el texto en inglés
├─ content.js       # Motor de traducción que examina el DOM mediante una lista permitida
├─ popup.html/js    # Ventana emergente de la barra de herramientas con el interruptor de traducción
├─ options.html/js  # Diccionario de usuario, exclusiones y ajustes de Enterprise
├─ _locales/        # Mensajes localizados de la ventana emergente, las opciones y los metadatos
├─ dictionaries/
│  ├─ ja.json       # Diccionario japonés
│  ├─ zh-CN.json    # Diccionario de chino simplificado
│  ├─ zh-TW.json    # Diccionario de chino tradicional
│  ├─ es.json       # Diccionario español
│  ├─ de.json       # Diccionario alemán
│  ├─ pt-BR.json    # Diccionario de portugués de Brasil
│  ├─ ko.json       # Diccionario coreano
│  ├─ fr.json       # Diccionario francés
│  ├─ ru.json       # Diccionario ruso
│  └─ uk.json       # Diccionario ucraniano
├─ docs/
│  ├─ translation-scope.md     # Versión en inglés
│  └─ translation-scope.ja.md  # Versión en japonés
├─ scripts/
│  ├─ contributors.mjs   # Verificación de los créditos de traducción
│  ├─ inline-text.mjs    # Posición del texto junto a las etiquetas en línea
│  ├─ manifest-for.mjs   # Generación de manifiestos por navegador
│  ├─ validate.mjs       # Validación de diccionarios y localización
│  └─ variables.mjs      # Validación de variables del diccionario
├─ test/            # Pruebas automatizadas
└─ icons/
```

## Contribuir

Las mejoras de las traducciones y los informes de errores son bienvenidos. Son especialmente útiles las correcciones de hablantes nativos que hacen que las traducciones suenen más naturales.

- Puedes proponer mejoras o traducciones que falten mediante una [solicitud de traducción](https://github.com/nobuo-miura/github-ui-translator/issues/new?template=translation_request.yml). Puedes escribir en inglés o en español
- Haz Alt+clic (Opción+clic en Mac) en un texto traducido para ver el original en inglés; con «Sugerir en GitHub» se abre una solicitud de traducción ya rellenada
- Puedes informar de errores o solicitar funciones en [Issues](https://github.com/nobuo-miura/github-ui-translator/issues/new/choose)
- Antes de abrir una pull request, lee la [guía de contribución](.github/CONTRIBUTING.es.md)

### Colaboradores de las traducciones

Gracias a todas las personas que han ayudado con las traducciones.

| Idioma | Colaboradores |
| --- | --- |
| Русский | <a href="https://github.com/valfutz"><img src="https://github.com/valfutz.png?size=48" width="24" height="24" alt=""> @valfutz</a> |
| Українська | <a href="https://github.com/bigvovan"><img src="https://github.com/bigvovan.png?size=48" width="24" height="24" alt=""> @bigvovan</a> |

## Licencia

[Licencia MIT](./LICENSE)
