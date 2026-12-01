// Where the relay (../../proxy/server.js) is.
//   relay:   a fixed address, wss://host/wisp/
//   pointer: a small JSON file that says where the relay is right now ({ "relay": "wss://…/wisp/" }), for a
//            relay behind a tunnel whose address changes (../../proxy/home.mjs writes it)
// Both empty = not set up yet.
window.APEX_WEB = {
  pointer: 'https://gist.githubusercontent.com/reidwcoleman/de99510cf8503c12d8bbb44466f3d2ee/raw/relay.json',
  relay: '',
};
