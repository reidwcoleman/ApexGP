# Vendored proxy engine

Unmodified builds, copied from npm. The in-site browser (`../app.js`, `../sw.js`) loads them as plain scripts.

| File | Package | Version | License |
|---|---|---|---|
| `scramjet.js`, `scramjet.wasm` | [@mercuryworkshop/scramjet](https://github.com/MercuryWorkshop/scramjet) | 2.1.0 | AGPL-3.0-only |
| `controller.api.js`, `controller.inject.js`, `controller.sw.js` | @mercuryworkshop/scramjet-controller | 0.1.0 | AGPL-3.0-only |
| `scramjet-utils.js` | @mercuryworkshop/scramjet-utils | 0.1.0 | AGPL-3.0-only |
| `libcurl.js` | [@mercuryworkshop/libcurl-transport](https://github.com/MercuryWorkshop/libcurl-transport) (`dist/index.js`) | 2.0.6 | AGPL-3.0-only |

Source for each is at the links above (same versions on npm). The three Scramjet packages must be updated together:
the controller and utils check the Scramjet version they were built against when they load.

To update: `npm pack` each package at the new version and copy the same `dist/` files over these.
