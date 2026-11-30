# The Auction Floor

A cricket auction game with IPL franchise tables, solo practice, private multiplayer rooms, and live chat. Guests enter a name and claim an available team. Each room seats 2–10 people, with two required to start.

## Run locally

Use Node.js 24+, run `npm ci`, then `npm run build` and `npm run dev`. Run `npm test` after building to check the room and guest flows. A local SQLite database stores room state. Set `GUEST_SESSION_KEY` in your shell if you want guest sessions to survive restarts of the local server.

## Deploy on Vercel

Use the project’s native Vercel Functions deployment and connect a private Vercel Blob store. The storage integration supplies `BLOB_READ_WRITE_TOKEN`. Optionally set a separate stable `GUEST_SESSION_KEY` to keep guest cookies valid when the storage token rotates. Room records are private and version-checked on update.

## Player data and XI scoring

- The [official IPL 2026 auction list](https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf) supplies the 369 listed players, auction sets, roles and reserve prices.
- Performance is calculated from [Cricsheet IPL match data](https://cricsheet.org/downloads/) for 2022–2026 and joined using the [Cricsheet Register](https://cricsheet.org/register/). Cricsheet data is available under the [ODC Attribution License](https://cricsheet.org/licensing/). Players without a matched record receive a neutral player rating of 5/10.
- Each franchise can buy up to 13 players. The game evaluates all combinations to select the strongest balanced XI available. Eight of the ten points come from the 11 player ratings and two come from lineup balance. The game checks for a wicketkeeper, four batting options, five bowling options, and at most four overseas players. Keepers count as batting options and all-rounders count for both batting and bowling. Short XIs receive a proportional score.
- The host can pause and finish the auction to see the final rankings. New rooms use the official player pool. Existing rooms keep their original player pool to preserve past purchases.
