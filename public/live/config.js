// Where the live feed server (../../feeds/server.js) is.
//   fixed: one fixed address, wss://host/feed/
//   list:  a small JSON file listing where it is right now ({ "feeds": ["wss://…/feed/"] }), for a server
//          behind tunnels whose addresses change (../../feeds/home.mjs writes it)
//   backup: the paid cloud copy (Cloud Run, a 2 GB monthly cap), used only while no `list` address answers
// All empty = not set up yet.
window.HUB_LIVE = {
  list: 'https://gist.githubusercontent.com/reidwcoleman/de99510cf8503c12d8bbb44466f3d2ee/raw/feeds.json',
  fixed: '',
  backup: 'wss://sports-hub-feeds-376931210745.us-central1.run.app/feed/',
};
