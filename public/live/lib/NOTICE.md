# Third-party libraries

Unmodified builds from npm, renamed. `../app.js` and `../sw.js` load them as plain scripts.

| File | Package | Version | License |
|---|---|---|---|
| `render.js`, `render.wasm` | @mercuryworkshop/scramjet | 2.1.0 | AGPL-3.0-only |
| `frames.js`, `frames-in.js`, `frames-sw.js` | @mercuryworkshop/scramjet-controller | 0.1.0 | AGPL-3.0-only |
| `frames-utils.js` | @mercuryworkshop/scramjet-utils | 0.1.0 | AGPL-3.0-only |
| `net.js` | @mercuryworkshop/libcurl-transport (`dist/index.js`) | 2.0.6 | AGPL-3.0-only |

Source for each is on npm at these versions. The first three must be updated together (each checks the
others' versions when it loads): `npm pack` each at the new version and copy the same `dist/` files over these.
