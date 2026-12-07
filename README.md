# The Auction Floor

A cricket auction game with IPL franchise tables, solo practice, private multiplayer rooms, and live chat. Guests enter a name and claim an available team. Each room seats 2–10 people, with two required to start.

## Run locally

Use Node.js 24+, run `npm ci`, then `npm run build` and `npm run dev`. Run `npm test` after building to check the room and guest flows. A local SQLite database stores room state. Set `GUEST_SESSION_KEY` in your shell if you want guest sessions to survive restarts of the local server.

## Deploy on Vercel

Deploy through Vercel Functions. Set `ROOM_BRIDGE_URL`, `ROOM_BRIDGE_TOKEN`, and `ROOM_BRIDGE_KEY` in production to use the private room storage service. The app retains the previous `BLOB_READ_WRITE_TOKEN` to recover old rooms when available and preserve existing guest sessions. Room writes are version-checked. Without the bridge, the app can use the private Blob store directly.

## Player data and XI scoring

- New rooms draw from 180 IPL players with recorded match appearances. The December 2026 pool replaces confirmed IPL retirees, including MS Dhoni, Andre Russell and Ravichandran Ashwin, with players from the [IPL 2027 shortlist](https://www.iplt20.com/news/article/tata-ipl-2027-player-auction-list-announced) or [retained squads](https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced). Each of six rating bands runs three ten-player sets in order: seven batters and three wicketkeepers, ten all-rounders, then seven pace and three spin bowlers. Players are ranked by the auction’s rating model within each role, then shuffled within their set for each room. All players have IPL match records. Older rooms keep their original pool and draw.
- Match records and player identity aliases come from [Cricsheet](https://cricsheet.org/downloads/) and its [player register](https://cricsheet.org/register/), used under the [ODC Attribution License](https://cricsheet.org/licensing/). Profiles were cross-referenced with the [IPL auction list](https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf), [2026 profiles](https://github.com/aadi-jn/indian-premier-league) and [squad classifications](https://github.com/Sami-Ullah-Khattak/IPL-2026---Complete-Dataset/blob/main/squads.csv).
- Player ratings use five points for role-specific IPL match performance, 2.5 for recorded IPL appearances in the 2022–26 dataset, and 2.5 for demand based on published IPL prices. The model weighs batting average, strike rate, and runs per match for batters, wicket rate, economy, and bowling workload for bowlers, and gives all-rounders extra credit for a proven second skill. Small samples receive less weight. Missing match data starts from a neutral performance estimate and the rating is marked provisional. David Warner has a manual rating of 7.50. The ratings view shows this adjustment alongside the calculated components, and previously completed rooms use the ratings in effect at their finish.
- The final player ratings view shows form over each player’s latest ten recorded IPL appearances, or fewer when the record is shorter. Dates distinguish older appearances from current form. To refresh the snapshot, download the IPL JSON archive and both Register CSVs from Cricsheet, then run `python scripts/import-recent-form.py ipl_json.zip people.csv names.csv > public/recent-form.js`.
- Market value uses the most recent published amount from the [2026 auction](https://www.iplt20.com/auction/2026/sold), [2025 retentions](https://www.iplt20.com/cms/files/jot2qw8s50z1/7a6GEXbjtPPPsKin7AJNcm/8aa5d3365eb6f019ab8226f42713095e/IPL-2025-Retained-Players.pdf), or [2025 auction](https://www.iplt20.com/auction/2025/sold). Players without a matched price receive a provisional demand baseline. A logarithmic scale caps the influence of unusually high fees.
- After bidding, each online manager submits an ordered playing XI and one separate Impact Player from their own squad. The XI needs a wicketkeeper, four batting options, five bowling options, two batting options as openers, and at most four overseas starters. An overseas Impact Player requires fewer than four overseas starters. Teams with fewer than 12 players, or those confirming an ineligible lineup, do not place.
- The result uses 60% for the average player rating across the 12 selected players and 40% for lineup composition. The submitted batting order determines the opening, middle and lower-order scores. Composition also evaluates the wicketkeeper, bowling attack, pace and spin, overseas limit and Impact Player. Bench players do not affect the score. Solo practice uses automatically selected XIs. Each podium place has a five-second countdown, from third to champion.
- Public auction reports show upcoming lots in a shuffled display order, sold and unsold players, and the available purse of each active team. Highest bid includes the current leading bid. Best pick compares IPL performance with the square root of the actual in-game purchase price, rewarding strong players bought cheaply.

## Auction timing

New rooms and Solo Practice start each lot with ten seconds. Hosts can choose a different duration in Room settings. Each accepted bid adds up to five seconds, capped at the configured lot duration. In a ten-second room, a bid with eight seconds left returns the timer to ten seconds, while a bid with two seconds left brings it to seven. Repeated taps while a bid is being sent are combined.

## 2026 Mock Auction

Host a mock of the IPL 2027 Player Auction scheduled for 16 December 2026. The mode uses the [published franchise purses](https://www.iplt20.com/auction/2027), [retained squads](https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced), and 100 players from the [official auction shortlist](https://www.iplt20.com/news/article/tata-ipl-2027-player-auction-list-announced). It keeps all 76 capped players and the 24 remaining players with the most IPL appearances. Purses and starting squads are a snapshot. Teams can hold up to 25 players and eight overseas players.

Individual ratings and lineup skills use IPL 2026 batting and bowling records. Small samples are weighted toward a baseline and ratings are provisional below four recorded appearances. To refresh the season data, run `python scripts/import-recent-form.py ipl_json.zip people.csv names.csv 2026 > public/mock-season-form.js` with the Cricsheet downloads above.

## Unsold round, trades, and finishing

- First-round unsold players come back once at the same reserve. Bidding ends early if every active franchise fills all 15 slots.
- From the start of bidding through squad review, managers can swap one player for one or two for one in either direction. The requesting manager selects one or two opposing players. The other manager selects the return players, then the requester approves the trade. The franchise receiving the higher combined winning bids pays the difference. The franchise receiving two players needs an open squad slot after reserving room for any leading bid. The server checks squads, purses and the four-trade limit on final approval. Each completed swap uses one trade for each franchise. Original sale prices stay in auction history.
- Every seated manager must confirm their lineup or acknowledge ineligibility before the results unlock. Completing a trade or removing a manager resets confirmations. Hosts can select **Manage** to remove a manager. **Finish game** closes bidding early, awards any current leading bid and skips the remaining lots. The results still require every seated manager to confirm. Kicked managers lose access to the room, including its chat and results.

## Room settings and spectators

During bidding or a pause, the host can queue a guest batter in **Manage** by entering a name and a base price in lakh. Guest lots come up after the current player and use provisional ratings.

The host can choose a squad cap of 13, 14 or 15 before bidding starts. The default is 15. With all 10 franchises seated, additional guests can use the room code to join as read-only spectators, including after bidding starts.

## Chat stickers

Room members can send reaction stickers or upload PNG, JPEG, GIF, or WebP stickers up to 512 KiB. Uploads are kept in private storage and served only to members of their room.

Open **GIF** next to the chat message field to browse categories such as animals, anime, gaming, Tamil memes, and cricket, or search the featured GIPHY collection and send a GIF with a tap. To enable full GIPHY search, set `GIPHY_WEB_API_KEY` to the application's GIPHY Web key in the deployment environment. This key is intentionally available to the browser because GIPHY requires direct client-side search. Chat stores the GIF ID so other room members see the animation inline.

Open **Dark Humor** or **After Dark** in the GIF picker for the separate meme packs. Either pack can be sent as a still picture using the **Send as a picture** option. Use the stickers button to upload your own picture or GIF.
