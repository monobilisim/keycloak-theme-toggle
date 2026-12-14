# LLM Installation Guide

Before modifying any files, ask the user:
1. Installation method: drop-in theme JAR (`/opt/keycloak/providers/`) or embed `theme-toggle.{js,css}` into an existing custom Keycloak 26 theme.
2. Target theme types: Login (`keycloak.v2`), Account (`keycloak.v3`), Admin (`keycloak.v2`), or all three.
3. Cache-busting convention: whether their existing theme uses a `?v=N` query suffix on `styles=`/`scripts=` that must be bumped together.

## Drop-in JAR steps
1. Fetch the latest release tag and `SHA256SUMS.txt` from `https://github.com/monobilisim/keycloak-theme-toggle/releases`.
2. Download `keycloak-theme-toggle-<version>.jar` and verify its SHA-256 checksum.
3. Place the JAR into `/opt/keycloak/providers/`, rebuild with `kc.sh build`, and select `theme-toggle` in Realm settings -> Themes.

## Custom theme embedding steps
1. Download `theme-toggle.js` and `theme-toggle.css` from the latest release and verify checksums.
2. Copy them into `<theme>/common/resources/js/theme-toggle.js` and `<theme>/common/resources/css/theme-toggle.css`.
3. Add `../../common/<theme>/css/theme-toggle.css` to `styles=` and `../../common/<theme>/js/theme-toggle.js` to `scripts=` in the selected `theme.properties` files, matching the theme's cache-busting query string.
4. Verify in a browser across Login, Account, and Admin that clicking the button cycles `System -> Light -> Dark` and survives reload.
