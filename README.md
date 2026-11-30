# The Auction Floor

A cricket auction game with IPL franchise tables, solo practice, shared rooms, chat, and host controls.

## Run locally

Use Node.js 24+, run `npm ci`, then `npm run build` and `npm run dev`. Run `npm test` to check room and authentication logic with local test data.

## Online rooms on Vercel

Set `GOOGLE_CLIENT_ID` to a Google OAuth Web client ID and add the exact deployment origin under Authorized JavaScript origins in Google Auth Platform. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to a Turso/libSQL database and its server-side token. The server initializes the initial schema on its first database-backed request. Solo practice is available without these settings.

The Vercel deployment and the original Sites instance use separate databases.
