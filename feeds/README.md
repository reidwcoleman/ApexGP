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

## The backup: Cloud Run, capped at 2 GB a month

The same server runs on Cloud Run as service `sports-hub-feeds` (project `trueoffline-studio-rc26`,
us-central1, one instance at most). `public/live/config.js` names it as `backup`: the page uses it only while
no home address answers, and moves back home as soon as one does.

`CAP_GB=2` caps the data it carries each calendar month (both directions, about what Cloud Run bills as
traffic out). The month's total is kept in `gs://sports-hub-feeds-usage-376931210745/usage.json`, written
every 30 seconds and on shutdown, so restarts keep counting. Past the cap it answers `ok: false`, closes what
is open and refuses new connections until the 1st. Its root shows the month so far: `{ ok, used, cap }`.

    gcloud run deploy sports-hub-feeds --source feeds --project trueoffline-studio-rc26 --region us-central1 \
      --allow-unauthenticated --max-instances 1 --concurrency 250 --timeout 3600 --cpu 1 --memory 512Mi \
      --set-env-vars "^;^ALLOWED_ORIGINS=https://eplnewshub.com,https://www.eplnewshub.com,https://reidwcoleman.github.io;CAP_GB=2;USAGE_BUCKET=sports-hub-feeds-usage-376931210745"

To raise or lower the cap: `gcloud run services update sports-hub-feeds --project trueoffline-studio-rc26
--region us-central1 --update-env-vars CAP_GB=<n>`. To stop it costing anything: remove it from config.js, or
`gcloud run services delete sports-hub-feeds ...`.

## Game rooms (/room/)

**Since 2026-12-23 the games ask the room server on Cloudflare first** (`cloud/rooms.js`, free plan,
`sports-hub-rooms`): the same addresses and messages, up whether or not this Mac is. The one below, on the
Mac, stands behind it. Deploy with `cd cloud && npx wrangler deploy` (after `npx wrangler login` once), then
`node cloud/test.mjs` (every rule, ~50 s). The free plan's day is 100,000 requests, 20 messages counting as
one: about 7 hours of one Boostball guest who can't link up directly. Past that it says so and the games use
the Mac's. A change to the rules goes in both files.


The same server is also the games' meeting place when two players' browsers can't link up directly (school
and office networks, managed Chromebooks with WebRTC switched off or blocked): `rooms.js`, plain WebSockets
on `/room/`. A host keeps a line open there; a guest's link is held until the host answers, then the two
are joined and every message passes through unread. The games' side is `src/core/link.ts`: direct WebRTC
first, the room server if that hasn't opened in 5 seconds. Hosts use the home addresses, and the backup
only while none answers (a host holds its line open all game, and Cloud Run bills for the time). Room
traffic counts towards the backup's 2 GB cap. Test: `node tools/linknet.mjs --game farafield --nortc guest`.
