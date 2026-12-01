# The Auction Floor

A cricket auction game with IPL franchise tables, solo practice, private multiplayer rooms, and live chat. Guests enter a name and claim an available team. Each room seats 2–10 people, with two required to start.

## Run locally

Use Node.js 24+, run `npm ci`, then `npm run build` and `npm run dev`. Run `npm test` after building to check the room and guest flows. A local SQLite database stores room state. Set `GUEST_SESSION_KEY` in your shell if you want guest sessions to survive restarts of the local server.

## Deploy on Vercel

Deploy through Vercel Functions. Set `ROOM_BRIDGE_URL`, `ROOM_BRIDGE_TOKEN`, and `ROOM_BRIDGE_KEY` in production to use the private room storage service. The app retains the previous `BLOB_READ_WRITE_TOKEN` to recover old rooms when available and preserve existing guest sessions. Room writes are version-checked. Without the bridge, the app can use the private Blob store directly.

## Player data and XI scoring

- New rooms use the supplied slot sheet for categories and reserve prices. Each room or practice auction shuffles the 25 players within each of the ten sets, keeping the sets in numeric order. Online rooms save the draw so everyone shares the same schedule. The 21 incomplete entries are filled with distinct real IPL players with recorded performances, keeping the requested category and price. Their replacements are listed in the importer. Older rooms resume their original player pool.
- Match records and player identity aliases come from [Cricsheet](https://cricsheet.org/downloads/) and its [player register](https://cricsheet.org/register/), used under the [ODC Attribution License](https://cricsheet.org/licensing/). Profiles were cross-referenced with the [IPL auction list](https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf), [2026 profiles](https://github.com/aadi-jn/indian-premier-league) and [squad classifications](https://github.com/Sami-Ullah-Khattak/IPL-2026---Complete-Dataset/blob/main/squads.csv).
- Player ratings use five points for role-specific IPL match performance, 2.5 for recorded IPL appearances in the 2022–26 dataset, and 2.5 for demand based on published IPL prices. The model weighs batting average, strike rate, and runs per match for batters, wicket rate, economy, and bowling workload for bowlers, and gives all-rounders extra credit for a proven second skill. Small samples receive less weight. Missing match data starts from a neutral performance estimate and the rating is marked provisional.
- Market value uses the most recent published amount from the [2026 auction](https://www.iplt20.com/auction/2026/sold), [2025 retentions](https://www.iplt20.com/cms/files/jot2qw8s50z1/7a6GEXbjtPPPsKin7AJNcm/8aa5d3365eb6f019ab8226f42713095e/IPL-2025-Retained-Players.pdf), or [2025 auction](https://www.iplt20.com/auction/2025/sold). Players without a matched price receive a provisional demand baseline. A logarithmic scale caps the influence of unusually high fees.
- Franchise seats show signed players and winning bids throughout the auction. After the auction, every entrant can see the standings, each squad's selected XI, bench, and scoring breakdown. The optimizer chooses a legal XI from up to 13 signed players. Squads with fewer than 11 are eliminated. An XI needs a wicketkeeper, four batting options, five bowling options, and no more than four overseas players to place.
- The final score uses 60% selected XI player ratings and 40% XI composition. Individual stats and player ratings appear in the final results, including a searchable player list. Composition evaluates the wicketkeeper, top order, middle order, batting depth, the five strongest bowling options, pace/spin variety, and overseas balance. Ranking uses the full score, then composition and franchise ID for exact ties. The podium counts down from third to the champion.
- Public auction reports show upcoming lots, sold and unsold players, and the available purse of each active team. Highest bid includes the current leading bid. Best pick compares IPL performance with the square root of the actual in-game purchase price, rewarding strong players bought cheaply.

## Auction timing

New rooms and Solo Practice start each lot with ten seconds. Hosts can choose a different duration in Room settings. Each accepted bid adds five seconds to the time remaining. For example, a bid at eight seconds moves the countdown to thirteen seconds. Repeated taps while a bid is being sent are combined.

## Chat stickers

Room members can send reaction stickers or upload PNG, JPEG, GIF, or WebP stickers up to 512 KiB. Uploads are kept in private storage and served only to members of their room.

Open **GIF** next to the chat message field to browse categories such as animals, anime, gaming, Tamil memes, and cricket, or search the featured GIPHY collection and send a GIF with a tap. To enable full GIPHY search, set `GIPHY_WEB_API_KEY` to the application's GIPHY Web key in the deployment environment. This key is intentionally available to the browser because GIPHY requires direct client-side search. Chat stores the GIF ID so other room members see the animation inline.

Open **Dark Humor** or **After Dark** in the GIF picker for the separate meme packs. Either pack can be sent as a still picture using the **Send as a picture** option. Use the stickers button to upload your own picture or GIF.
