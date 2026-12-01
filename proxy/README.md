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

## Deploy

It runs on Cloud Run, service `apex-web-relay` in the `trueoffline-studio-rc26` project:

    gcloud run deploy apex-web-relay --source proxy --project trueoffline-studio-rc26 --region us-central1 \
      --allow-unauthenticated --max-instances 1 --concurrency 250 --timeout 3600 --cpu 1 --memory 512Mi \
      --set-env-vars ALLOWED_ORIGINS=https://reidwcoleman.github.io

The address it prints goes in `public/web/config.js` as `wss://<host>/wisp/`.

Cost: Cloud Run bills while a connection is open, and for data sent out. One instance at most, and idle
connections are dropped after three minutes, so it costs nothing while nobody is browsing. To turn it off:
`gcloud run services delete apex-web-relay --project trueoffline-studio-rc26 --region us-central1`.

Settings (environment): `ALLOWED_ORIGINS`, `MAX_PER_IP` (8), `MAX_TOTAL` (150), `IDLE_MS` (180000).
