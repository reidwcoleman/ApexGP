# Web relay

The server behind the in-site browser (`public/web`). GitHub Pages can only serve files, and a page cannot
open a connection to another site by itself, so the browser page sends its traffic through this relay over
one WebSocket (the [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) protocol). The page encrypts
its own traffic, so the relay sees which host and port a stream goes to and nothing else, and logs none of it.

`server.js` lists the limits it enforces (allowed origins, web ports only, no private addresses, connection
caps, idle connections closed).

## Run it locally

    npm install
    npm start            # port 5199

`public/web` uses `ws://localhost:5199/wisp/` by itself when it is opened from localhost
(`npm run dev`, then `/web/index.html`).

## Where it runs: a Mac at home, behind a free tunnel

`home.mjs` starts the relay on the machine it runs on, keeps two free Cloudflare quick tunnels open to it
(on different connection types, so one dropping leaves the other) and writes their current addresses into a
gist, which `public/web/config.js` names as its `pointer`. Free, and sites see a home connection (YouTube
plays, Reddit loads; neither does through a cloud server). It only works while that Mac is on, and whoever
uses the browser page browses from that home's internet address.

The page side of this is the top of `public/web/app.js`: it tries the addresses it remembers and the
pointer's at the same time and uses whichever answers first, checks the relay every 30 seconds, moves to
another address when one stops answering, and loads again by itself whatever was waiting.

A launchd job keeps it running (`~/Library/LaunchAgents/com.apexgp.webrelay.plist`, which also names the gist):

    launchctl kickstart -k gui/$(id -u)/com.apexgp.webrelay     # restart (the tunnels get new addresses)
    launchctl bootout gui/$(id -u)/com.apexgp.webrelay          # stop until the next login
    tail -f ~/Library/Logs/apex-web-relay.log                   # tunnel address, restarts; never where anyone goes

It needs `cloudflared` and a signed-in `gh` (with the gist scope) on that Mac, and `npm install` in this folder.

## Or: Cloud Run (costs money past the free tier)

It ran on Cloud Run first, service `apex-web-relay` in the `trueoffline-studio-rc26` project (now closed to
the public, see the end of this section):

    gcloud run deploy apex-web-relay --source proxy --project trueoffline-studio-rc26 --region us-central1 \
      --allow-unauthenticated --max-instances 1 --concurrency 250 --timeout 3600 --cpu 1 --memory 512Mi \
      --set-env-vars "^;^ALLOWED_ORIGINS=https://eplnewshub.com,https://www.eplnewshub.com"

The address it prints goes in `public/web/config.js` as `relay: 'wss://<host>/wisp/'` (with `pointer` empty).

Cost: Cloud Run bills while a connection is open (about $0.09 an hour past 50 free hours a month) and for
data sent out (about $0.12 a GB past the first). The service is still there but nobody can call it, so it
costs nothing. To open it again, or to remove it:

    gcloud run services add-iam-policy-binding apex-web-relay --project trueoffline-studio-rc26 \
      --region us-central1 --member allUsers --role roles/run.invoker
    gcloud run services delete apex-web-relay --project trueoffline-studio-rc26 --region us-central1

Settings (environment): `ALLOWED_ORIGINS`, `MAX_PER_IP` (8), `MAX_TOTAL` (150), `IDLE_MS` (180000).
