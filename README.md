# The Auction Floor

A cricket auction game with IPL franchise tables, solo practice, private multiplayer rooms, and live chat. Guests enter a name and claim an available team. Each room seats 2–10 people, with two required to start.

## Run locally

Use Node.js 24+, run `npm ci`, then `npm run build` and `npm run dev`. Run `npm test` after building to check the room and guest flows. A local SQLite database stores room state. Set `GUEST_SESSION_KEY` in your shell if you want guest sessions to survive restarts of the local server.

## Deploy on Vercel

Use the project’s native Vercel Functions deployment and connect a private Vercel Blob store. The storage integration supplies `BLOB_READ_WRITE_TOKEN`. Optionally set a separate stable `GUEST_SESSION_KEY` to keep guest cookies valid when the storage token rotates. Room records are private and version-checked on update.
