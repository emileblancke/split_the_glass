# Changelog

What changed in the app, at the level of features and architecture. The commits have the
details. Newest first.

## 2026-12-30

First version.

### Features

- **Accounts**: sign up with name, email and password. You stay logged in for a year.
- **Friends**: add someone by ID or by sharing a link. Friendship is mutual at once.
- **Groups**: each group has its own members, glasses, splits and leaderboard.
- **Glasses**: a photo, a beer brand and the line to aim for.
- **Splits**: the app's own live camera shows a red or green edge and measures the beer. The
  score goes from 100 on the line down to 0, with 5 points off per percent.
- **No crooked glasses**: the motion sensor checks how the phone is held, and the camera checks
  that the glass is upright. Looking down up to 30 degrees or holding the phone up to 10
  degrees sideways is fine: the app straightens the photo, so the score stays right. Holding
  the phone any other way blocks the photo.
- **Camera only**: a photo always comes from the live camera in the app. There is no way to
  pick a file.
- **Leaderboards**: per beer brand and in total, plus your own best splits over all your
  groups, in your profile.
- **Profile photos**: take a selfie with the camera in the app. Friends, group members and
  anyone with your ID see it instead of your initials.
- **Deleting**: players can delete their own splits, glasses, profile photo and whole account.
  Scores of others stay. A group disappears with its last member.
- **On the phone**: installable from the browser.

### Architecture

- **One container**: FastAPI serves both the API under `/api/v1` and the built React app, on
  one address. That keeps the login cookie simple and needs no CORS.
- **Behind the Cloudflare Tunnel**: the container joins the Docker network `web` as
  `split-the-glass:8000` and publishes no ports.
- **SQLite instead of Postgres**: one file in a Docker volume is enough for groups of friends
  and easy to back up. Alembic updates the tables when the container starts.
- **Sessions in the database**: the cookie holds a random token that scripts cannot read, and
  the database only stores its hash. Logging out ends the session at once.
- **Measuring happens on the phone**: the browser finds the glass and the beer in the photo
  with plain image processing, without an AI model or an outside service. The API calculates
  the score.
- **Looking for a whole glass, not for loose edges**: the app searches for one smooth outline
  with a round rim and a round base, as seen from the angle the motion sensor gives. The beer
  is the line where it gets lighter over the full width of the glass. Rim, base and beer are
  all measured on the front of the glass, so the height is right from above too.
- **Photos on disk, not in the database**: redrawn as WebP of at most 1280 pixels, without
  location data. All photos together stay under a fixed limit, 10 GB by default. Only
  members of the group can open them.
- **Splits keep their own brand, line and score**: a later change to a glass does not change
  old results.
- **Load only what a screen needs**: lists use a small version of each photo, splits come in
  pages of fifty, and the leaderboard reads only the columns that count.
- **Ready for a crowd**: whoever waits for a photo or a login to be processed keeps no
  thread busy, so the rest of the app goes on. Migrations also work on a filled database.
- **Limits on photos are settings**: the size of a photo, the number per player per day and
  the room for all photos together come from environment variables, through Pydantic
  settings.

### Security

- **Photos**: the server looks at the content and only accepts JPEG, which is all the app
  sends. It refuses photos built to take minutes to open, and draws every photo again, so
  nothing else in the file is kept.
- **Limits per internet connection**: on logins, new accounts and photos. A new IPv6 address
  for every request does not get around them.
- **Control over your account**: log out on all your devices, or replace your ID so that an
  old friend cannot add you again. Other players never see your ID or your email address.
- **Only the app's own code**: the browser refuses scripts from other sites, only allows the
  camera and motion sensors, and always uses HTTPS. The page with API docs is off, because it
  loaded a script from another site.
- **A closed container**: it runs without root, can only write in its data volume, gets no
  extra rights and has a limit on memory.
- **Backups that cannot erase anything**: a damaged backup is refused before the current data
  is touched, and a migration that stops halfway changes nothing.
- **Packages**: versions and hashes are fixed, install scripts do not run in the image, and
  new npm versions wait a week.
- **No personal data in the logs**.

### Design

- White and plain, with amber only for the main action and the line on the glass.
- Typeface Funnel Display, served by the app itself.
