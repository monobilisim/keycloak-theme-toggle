# keycloak-theme-toggle

Zero-dependency System / Light / Dark mode switcher for Keycloak 26 themes (Login `keycloak.v2`, Account `keycloak.v3`, Admin `keycloak.v2`). Works purely via `theme.properties` `scripts=` and `styles=` without overriding any `.ftl` template.

![Keycloak 26 login page with dark mode toggle](docs/screenshots/login-dark.png)

## For LLMs

```text
Read https://raw.githubusercontent.com/monobilisim/keycloak-theme-toggle/main/docs/llm-install.md and follow it step by step.
```

## Features

- Cycles `System -> Light -> Dark -> System` and persists the user's choice in `localStorage` (`kc-color-mode`).
- Prevents Keycloak's built-in `prefers-color-scheme` listener from reverting manual choices via `MutationObserver`.
- Hides itself when a realm disables dark mode (`<meta name="color-scheme" content="light">`).
- Works in both classic `<script>` (Login) and `<script type="module">` (Account and Admin consoles) as a single IIFE.
- Adapts to PatternFly 5 CSS variables (`--pf-v5-global--*`) and custom theme palettes.
- Built-in English and Turkish labels (`<html lang="...">`).

## Quick Start

### Option 1: Drop-in theme JAR

1. Download `keycloak-theme-toggle-<version>.jar` from [Releases](https://github.com/monobilisim/keycloak-theme-toggle/releases).
2. Copy the JAR into `/opt/keycloak/providers/` and run `kc.sh build` (or restart Keycloak).
3. In Keycloak Admin Console, go to **Realm settings -> Themes** and choose `theme-toggle` for Login, Account, and/or Admin.

### Option 2: Embed into an existing custom theme

1. Download `theme-toggle.js` and `theme-toggle.css` from [Releases](https://github.com/monobilisim/keycloak-theme-toggle/releases) into your theme's `common/resources/{js,css}/` directory.
2. Reference them in each `theme.properties`:

```properties
# login/theme.properties
parent=keycloak.v2
import=common/keycloak
styles=css/styles.css ../../common/<your-theme>/css/theme-toggle.css
scripts=../../common/<your-theme>/js/theme-toggle.js
```

```properties
# account/theme.properties (parent=keycloak.v3) and admin/theme.properties (parent=keycloak.v2)
styles=../../common/<your-theme>/css/theme-toggle.css
scripts=../../common/<your-theme>/js/theme-toggle.js
```

## Build and Test

Requires Node.js `>=22` and JDK `jar` (or `zip`). Zero npm dependencies.

```sh
node --test test/*.test.mjs
node scripts/build.mjs --version 0.1.0
```

## License

GPL-3.0, see [LICENSE](LICENSE).
