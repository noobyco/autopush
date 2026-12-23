# AutoPush

An Electron desktop studio for making Grok videos and publishing YouTube Shorts.

## Start

1. Run `npm ci` and `npm start` with Node 24 or later, or launch the packaged AutoPush executable.
2. On a new install, the setup asks for an AutoPush account, a video provider and YouTube. You can skip each step or go straight to Studio. To add Grok later, open **My settings → Providers**, paste an [xAI API key](https://console.x.ai/) and choose **Connect Grok** or launch with `XAI_API_KEY` in the environment. Generation uses paid API credits.
3. Enter a prompt, choose a format and confirm the estimate. It uses the provider's list price. The side panel shows what xAI really charged once a Grok video is made. Synthesia and LTX do not report a cost per video. Start with 9:16 for Shorts. Press Enter to review your request. Shift + Enter adds a line. Play results in Studio or Library.
4. Choose **Accounts → Add YouTube**, choose your channel in the browser, and approve access. Leave auto-upload off to review first.

## Switch accounts

- Choose **Accounts → Add Grok** for each additional API key. Give each key a label or use the name from xAI. AutoPush checks [key status](https://docs.grok.com/developers/rest-api-reference/inference/other) without generating a video. Model access and available credits are checked by xAI at generation time.
- Use the Grok selector in Studio and the YouTube selector under auto-upload or manual upload. The new selection is also active in Accounts. Check both before confirming a batch.
- Queued jobs and retries keep their original key and channel. If a connection is missing, reconnect that same key or channel before resuming. Finish or cancel pending jobs before disconnecting their accounts. A key supplied through the environment is managed outside the app.
- Select **Auto sign-out for new accounts** before adding a connection. Choose 1 or 3 days, 1 or 2 weeks, 1 month, or Never (default). Each account has its own deadline, measured from successful connection. Existing connections keep their original deadlines. Never removes the local time limit. Google or xAI can still revoke access.
- Accounts and selections survive restarts. Expired accounts are removed when AutoPush is running or next opens. If a queued job needs a missing account, reconnect and resume the queue. Selecting an account in the list changes the default for new jobs.

## Connect YouTube

Choose **Accounts → Add YouTube** and select a Google account and channel in your browser. Grant both permissions and return to AutoPush. Repeat to connect more channels. Reconnecting the same channel renews its authorization.

### Backend setup for YouTube-enabled builds

AutoPush no longer bundles Google OAuth secrets into the desktop executable. Instead, the app connects to [`autopush-backend`](https://github.com/noobyco/autopush-backend) (configured with `AUTOPUSH_API_URL`, e.g. `https://autopush-backend.onrender.com`).

- Create a [Google Cloud project](https://console.cloud.google.com/) and enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
- Configure Google Auth Platform branding and audience. If testing an external app, add the channel owner as a test user. Configure data access for `youtube.upload` and `youtube.readonly`.
- Create a dedicated [Desktop app OAuth client](https://console.cloud.google.com/auth/clients). Set `AUTOPUSH_GOOGLE_CLIENT_ID` and `AUTOPUSH_GOOGLE_CLIENT_SECRET` as **environment variables on the backend server** (not in the desktop app or Git).
- At runtime, the app fetches only the public client ID from `GET /oauth/google/config`, runs the local PKCE browser sign-in, and sends the authorization code / refresh token through the backend (`/oauth/google/exchange` and `/oauth/google/refresh`) using the signed-in user's session token.
- Each user's YouTube tokens and Grok API keys stay encrypted **only** on their computer (`safeStorage`).
- Sign in to your AutoPush account before connecting YouTube.
- Upload a private test video first. Google can require verification or renewed consent depending on your project. Disconnect clears the local connection and asks Google to revoke its access, which also ends it for the same Google account on your other computers. Signing out of AutoPush does not revoke it. You can also [revoke account access](https://myaccount.google.com/connections) yourself.

## Batch production

One prompt makes one video, even if it has blank lines, so a whole script stays together. To make several videos at once, separate the prompts with blank lines and turn on **Make N videos, split at blank lines** under the prompt box, up to 20 at a time. The switch turns off again after sending. Bookmark saves the prompt text. With a Grok model, the image button attaches one JPEG or PNG up to 4 MiB as the first frame for every prompt in the batch. The image determines the aspect ratio. Choose a vertical image for Shorts. The draft remembers text and options across launches. Reattach images and re-enable auto-upload after reopening.

For automatic uploads, select an audience and visibility. Leave the title empty to use each prompt's first 90 characters or use `{n}` for sequence numbers. Shared descriptions support hashtags. Each upload declares synthetic media, uses People & Blogs, and disables subscriber notifications. Scheduled times use the computer's local timezone. Videos upload as private with a future public release time. Allow time for all generations and uploads. Missed times fail instead of publishing immediately. Check processing and final visibility in YouTube Studio.

Keep AutoPush open while working. Pause stops new jobs after the current job. Closing interrupts the worker. On restart it continues queued jobs and rechecks known request IDs and upload sessions. If an upload session is lost, check YouTube Studio before making another upload. If a generation was interrupted before an ID was received, check billing before reusing the prompt. Cancelling locally cannot reverse provider charges. Remote generation may continue while closed. Once YouTube accepts a schedule, it handles publication.

## AutoPush account and cloud backup

Sign in at the bottom of the chat sidebar. AutoPush encrypts your chat history, saved prompts and job history on your computer, in a vault whose key is derived from your password. Videos are encrypted before upload with a random key kept inside that vault. Both are stored in [UploadThing](https://uploadthing.com/) through `autopush-backend`, so the storage provider only holds encrypted files. This is not end-to-end encryption: the backend receives your password when you sign in, and it keeps a protected recovery copy of the vault key so that a forgotten password can be reset. Whoever operates the backend could therefore open a backup. Grok API keys and YouTube tokens stay on this computer and are not uploaded. Uninstalling the app does not delete the library backup. Sign in on a new install to restore it, then connect Grok and YouTube again.

- **Create account** calls `POST /auth/register`, creates your encrypted vault, emails a welcome message from `admin@moinuddin.site`, and returns a 30-day per-user session token stored in the OS keyring (`safeStorage`).
- **Sign in** calls `POST /auth/login`, verifies your password, issues a fresh session token, and restores your chats, saved prompts and job history. Videos in cloud storage then download in the background, one at a time, while you work. Use the same email and password on every computer.
- **Forgot password** calls `POST /auth/recover` to email a 30-minute reset code and steps, then `POST /auth/reset` uses the recovery copy of the vault key to set a new password, and emails a confirmation that does not contain the password. Cloud videos stay; the old password stops working.
- **Sign out** deletes local videos, chats, saved prompts, the session token, and connected Grok/YouTube copies from this computer, and calls `POST /auth/logout` to end the session on the server. Sign in again to restore the library from cloud storage. Reconnect Grok and YouTube on that computer. If any video on this computer has no confirmed cloud copy, AutoPush first tries to back it up, then asks before deleting it.
- **Expired session**: your library and accounts stay on this computer, and signing in again with the same email continues where you left off. Signing in with a different email first asks to remove that library, with its API keys and YouTube connections. It is never merged into the other account.
- Jobs that were waiting or running when a library was saved do not start by themselves on another computer. They appear as Failed with an explanation, and you decide whether to resume them.
- AutoPush opens immediately and restores your library in the background. Videos missing from this computer follow one at a time. Until a video arrives it cannot be played, edited or uploaded. If a download fails, choose **Restore from cloud** to try again.
- Sync runs shortly after local changes, or within 30 seconds for draft text. Each video is uploaded once. Videos backed up by older versions are replaced with encrypted copies on the next sync from a computer that has them. Update AutoPush on every computer: older versions cannot play encrypted backups. Use **Restore from cloud** if you need to restore/push immediately.
- Cloud storage is limited per account. The backend sets the limit, and the status panel shows how much is used. When a video does not fit, chats, prompts and smaller videos still sync, and AutoPush shows how many videos exist only on this computer. Delete videos to free space. Waiting videos are retried on the next sync after space is freed or the limit is raised.

### Backend configuration (production)

The packaged desktop app ships **no secrets** — only `api.json` containing the public backend URL:

```env
AUTOPUSH_API_URL=https://autopush-backend.onrender.com
```

All third-party secrets (`UPLOADTHING_TOKEN`, `RESEND_API_KEY`, `AUTOPUSH_MAIL_FROM`, `AUTOPUSH_GOOGLE_CLIENT_ID`, `AUTOPUSH_GOOGLE_CLIENT_SECRET`, and `AUTOPUSH_SESSION_SECRET` / `AUTOPUSH_APP_KEY`) live only as encrypted environment variables on the backend host (Render).

- Each user's requests authenticate with `Authorization: Bearer <user-session-token>`. There is no hardcoded bearer token or shared app key in the executable.
- The backend enforces per-user ownership on `/storage/*` (`403` for any file or prefix belonging to another account).
- UploadThing has no real folders, so files are named `autopush/<account-id>/…` (where `<account-id>` is a SHA-256 hash of the email, never the raw email).
- For offline local development without `AUTOPUSH_API_URL`, AutoPush falls back to `~/.autopush-library` (override with `AUTOPUSH_CLOUD_DIR`). Set `AUTOPUSH_MAIL_DIR` to write test emails to disk.

## Data and performance

One renderer and one sequential worker in the main process. Videos stream between disk and the APIs. The library initially renders 30 entries and loads video sources as they enter view. Use Show file to locate MP4s. Deleting a job removes its local copy and, when you are signed in, its cloud copy. If the cloud copy cannot be deleted, for example while offline, AutoPush remembers it and tries again on every sync. YouTube uploads stay online.

Prompts, job history, temporary first frames, resumable session URLs and MP4s are local files under Electron userData and, when you are signed in, an encrypted UploadThing backup. Protect this folder and your AutoPush password. API credentials use Electron safeStorage. On Hyprland, AutoPush selects GNOME libsecret. If the keyring is unavailable, unlock it and restart AutoPush before adding accounts. The environment key remains available until removed from the launching environment.

## Development

- `npm test` runs offline provider and queue tests.
- `npm run smoke` builds and launches an isolated Electron profile with mocked network calls. It needs a desktop display and FFmpeg with libx264 for a sample clip.
- `npm run package` builds an unsigned host executable under `out/` containing only `api.json` (no secrets). Keep the executable with its supporting files.

[Video generation](https://docs.x.ai/developers/model-capabilities/video/generation) · [Standard pricing](https://docs.x.ai/developers/models/grok-imagine-video-1.5) · [Lite pricing](https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite) · [LTX pricing](https://docs.ltx.io/pricing) · [Shorts eligibility](https://support.google.com/youtube/answer/15424877) · [Desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) · [Resumable uploads](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol) · [Publishing fields](https://developers.google.com/youtube/v3/docs/videos)

## Desktop updates

Open **Settings → About AutoPush** to check for a newer stable GitHub release or copy runtime details. Automatic checks run at startup and every six hours while enabled in General. The sidebar shows release notes and download progress. Downloading and restarting are separate user actions.

Publish a new stable tag such as `v0.2.0` through the release workflow. It derives the packaged version from the tag. Use a new tag for each build, and edit the GitHub release description to provide user-facing notes. Keep the installer filenames in electron-builder.yml aligned with desktop/updates.mjs. The updater requires GitHub's SHA-256 asset digest and verifies the file before installation.

The first release containing the updater must be installed manually. Subsequent updates use NSIS on Windows, replace a writable AppImage on Linux, or stage a verified app bundle beside the installed app on macOS. Install the Mac app outside its disk image first. Development and unpacked Linux builds can download and reveal the installer for manual installation. If the installation directory is read-only, use **Show installer** after the failed restart.
