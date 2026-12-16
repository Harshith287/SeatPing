# SeatPing production migration

Status is preparation only. This source copy excludes credentials, user databases and local runtime state. The original application remains in its existing directory.

## Target
Use the existing AWS account for an Amplify pilot. Verify the account, region, hosting product and expected bill before creating resources.

## Work still required
- Replace local SQLite and JSON persistence with a hosted database and backups.
- Configure public origin validation and secure session cookies.
- Move provider snapshots into an authenticated shared API.
- Integrate the live panel into the React source instead of browser injection.
- Preserve unknown seat counts as null. The current feed endpoint requires numeric seats and cannot accept the extension data faithfully.
- Implement per-user subscriptions, durable alert delivery and retry deduplication.
- Validate unattended provider collection before promising continuous coverage.
- Configure Google OAuth origins for the chosen HTTPS domain.
- Verify deployment, account isolation, restore and stale-data behaviour.

## Frontend packaging
The existing Vite build produces a library bundle. bundle.mjs places that bundle in index.html. A hosting artifact must contain only public files, never the application root or account databases.

## Reference
https://docs.aws.amazon.com/amplify/latest/userguide/frameworks.html
## Shared BookMyShow pilot

Set a random BMS_FEED_KEY in the server's .env. Keep BMS_DB_PATH on persistent storage when hosting the Node server. Build and run the app, then reload the unpacked extension from this repository's SeatPingMonitor folder. In Shared BookMyShow feed, enter the server origin and collector key and approve access to that origin. Start BMS monitoring or upload a recent scan. The Discover page reads the shared snapshot every 30 seconds, including from browsers without the extension.

For BookMyShow, open a Hyderabad showtimes page, select a date, open SeatPing Monitor, and click **Track this listing**. The extension monitors one BookMyShow tab at a time. Switching the tracked tab leaves previously uploaded listings in the dashboard, where viewers can switch movies and dates. Older Avengers uploads are preserved automatically. The District preset still uses the original Avengers listing. Counts are showtimes and exact seats remain unknown. Scans expire visually after seven minutes or after the listing date. The browser collector must stay open. Use HTTPS for a hosted server. The current Node server is configured for localhost, so external hosting is still pending.
