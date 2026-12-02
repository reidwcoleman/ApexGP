# Sports Hub feeds

The server behind Sports Hub Live (`public/live`). GitHub Pages can only serve files, so the Live page
reaches the sites it reads over one WebSocket to this server. The page encrypts its own traffic: the server
sees which host and port a connection goes to and nothing else, and logs none of it.

`server.js` lists the limits it enforces (allowed origins, web ports only, no private addresses, connection
caps, idle connections closed).

## Run it locally

    npm install
    npm start            # port 5199

`public/live` uses `ws://localhost:5199/feed/` by itself when it is opened from localhost
(`npm run dev`, then `/live/index.html`).

## Where it runs: a Mac at home, behind free tunnels

`home.mjs` starts the server on the machine it runs on, keeps two free Cloudflare quick tunnels open to it
(on different connection types, so one dropping leaves the other) and writes their current addresses into
`feeds.json` in a gist, which `public/live/config.js` names as its `list`. It only works while that Mac is on.

The page side of this is the top of `public/live/app.js`: it tries the addresses it remembers and the list's
at the same time and uses whichever answers first, checks the connection every 30 seconds, moves to another
address when one stops answering, and loads again by itself whatever was waiting.

A launchd job keeps it running (`~/Library/LaunchAgents/com.sportshub.feeds.plist`, which also names the gist):

    launchctl kickstart -k gui/$(id -u)/com.sportshub.feeds     # restart (the tunnels get new addresses)
    launchctl bootout gui/$(id -u)/com.sportshub.feeds          # stop until the next login
    tail -f ~/Library/Logs/sports-hub-feeds.log                 # tunnel addresses and restarts only

It needs `cloudflared` and a signed-in `gh` (with the gist scope) on that Mac, and `npm install` in this folder.

Settings (environment): `ALLOWED_ORIGINS`, `MAX_PER_IP` (8), `MAX_TOTAL` (150), `IDLE_MS` (180000),
`FEEDS_GIST`, `PORT` (5199), `HOST`.
