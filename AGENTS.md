# AGENTS.md

Guidelines for agents working in the **AutoPush** repository.

## Keep this file current (mandatory)

Update `AGENTS.md` in the same change whenever you:

- add, rename, move or remove a file or module listed in the code map
- change a command, environment variable, branch or release step
- change how the app and the backend talk to each other
- add a shared component or a UI rule
- learn something that cost you time and that the code does not show

Rules for editing it:

- Correct or delete a line that is wrong. Do not add a second line that contradicts it.
- Write only facts you checked. Keep each one to a line or two, and link to the code or `README.md` instead of copying it.
- This repository is public. Never add secrets, personal data or details of an unfixed security problem.
- Before you finish a task, reread the sections that cover the files you changed. If nothing needs updating, say so in the pull request.

The backend repository, [autopush-backend](https://github.com/noobyco/autopush-backend), has its own `AGENTS.md` with the same rule. A change to the API between them updates both files.

## Code map

AutoPush is an Electron app. The main process in `desktop/` owns all data, keys, files and network calls. The React interface in `src/` has no Node access.

| Path | Purpose |
| --- | --- |
| `desktop/main.mjs` | Window, IPC actions, job queue, local state, cloud sync and sign in |
| `desktop/preload.cjs` | The only bridge to the interface: `window.studio`, `window.appUpdates` and `window.dragClip` |
| `desktop/models.mjs` | The only table of providers and models: lengths, ratios, resolutions, list prices and account facts. The interface reads it too |
| `desktop/providers.mjs` | Video generation, provider key checks and YouTube upload |
| `desktop/prompts.mjs` | How many videos a prompt makes. The interface reads it too |
| `desktop/accounts.mjs`, `desktop/jobs.mjs` | Provider and YouTube accounts, and building jobs |
| `desktop/api.mjs` | Backend client for sign in, recovery and Google OAuth |
| `desktop/cloud.mjs` | Storage through the backend, plus a local folder store for offline development |
| `desktop/backup.mjs` | Backup and restore of the library, including merge rules |
| `desktop/library.mjs` | Checks every library read from the cloud vault or `studio.json` |
| `desktop/video-download.mjs` | Safe download of finished videos from a provider |
| `desktop/window.mjs` | Application menu and which local files the window may load |
| `desktop/crypto.mjs`, `desktop/recovery.mjs` | Vault and clip encryption, password reset |
| `desktop/storage.mjs` | Cloud usage, which videos are not backed up, what signing out would delete, and cloud copies still to delete |
| `desktop/downloads.mjs`, `desktop/sync-timer.mjs` | Background clip downloads and sync timing |
| `desktop/updates.mjs` | In-app updater |
| `src/main.tsx` | App shell (sidebar, header, tabs), Studio and dialogs |
| `src/library-view.tsx`, `src/editor-view.tsx` | Library and Editor tabs, each with its own CSS file |
| `src/video-job.tsx` | Job type, state labels and video placeholders shared by all tabs |
| `src/status-panel.tsx`, `src/model-picker.tsx`, `src/clip-player.tsx` | Right side panel, model picker and player |
| `src/provider-facts.tsx`, `src/spending.ts` | Account facts a provider returned, the "Not shared by" row, and what videos cost |
| `src/storage-usage.ts` | Texts and levels for the storage bar and sign out warning |
| `src/setup-flow.tsx` | Full window setup on a fresh install: account, provider, YouTube |
| `src/mascot.tsx`, `src/mascot-motion.ts`, `src/mascot-body.ts`, `src/mascot-scene.ts` | Animated 3D logo: component, moves as data, solid shape, WebGL drawing |
| `src/lab-settings.tsx` | Lab page in Settings for experimental features |
| `src/pets.tsx`, `src/pet-view.ts` | Walking pet and previews, effects around a pet |
| `src/pet-bodies.ts`, `src/pet-motion.ts`, `src/pet-scene.ts` | Pets as data, their moves and behaviour, WebGL drawing |
| `src/keyframes.ts` | Keyframes and springs shared by the logo and the pets |
| `src/dot-field.tsx` | Dot animation for videos that are generating or downloading |
| `src/preferences.tsx`, `src/general-settings.tsx`, `src/connection-settings.tsx` | Settings pages |
| `src/app-updates.tsx` | Update badge, popover and About page |
| `src/error-boundary.tsx` | Screen shown when the interface crashes |
| `src/components/ui/` | Shared components. Reuse these before writing a new one |
| `src/index.css`, `src/themes.json`, `src/studio.css` | Theme tokens, themes and layout |
| `pages/` | Public website and the Linux install script |

How data moves:

- The interface calls `window.studio.call(action, value)`. The main process answers and sends full snapshots on the `update` channel.
- The app opens at once and restores the library in the background. Actions not listed in `IMMEDIATE_ACTIONS` wait for that restore.
- Local state is `studio.json`. It also records `owner`, the account the library belongs to, and `deletions`, the cloud copies still to delete. It is stored with videos in `clips/`, both in Electron's `userData` folder. Provider keys and YouTube tokens stay on the computer and are never uploaded.

## Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install. Node 24 or later |
| `npm start` | Build and open the app |
| `npm test` | Offline tests |
| `npm run build` | Type check and build the interface |
| `npm run smoke` | Drive the real app with mocked network calls. Needs a display and FFmpeg |
| `npm run package` | Build an unsigned app for this computer in `out/` |

- Set `AUTOPUSH_API_URL` in `.env` to use a backend during development. Without it, the app uses a local folder store.
- `tests/app-harness.mjs` runs the real `desktop/main.mjs` without Electron. Use it to test IPC actions.
- Launch Electron with a temporary `--user-data-dir` when testing, so that you never touch a real library.

## Branches and releases

- Branch from `dev` and open pull requests into `dev`.
- A push to `master` that changes `pages/` publishes the website.
- A `v*` tag builds and publishes the installers. See `.github/workflows/release.yml`.

## Rules the code does not show

- Installed copies update when their owner chooses, so older versions stay in use. Changes to the backend API, vault format or clip format must keep released versions working.
- The backend sets the storage limit per user. Read it from `GET /storage/usage`, and never write the number in the app. An older backend has no such route, so the bar is hidden.
- Never delete a video that has no cloud copy without asking the user.
- Keep vault encryption settings unchanged unless every released version can still open the vault.
- A new job field must be added to `JOB_FIELDS` in `desktop/library.mjs`, or it is lost on the next start or restore.
- Jobs from the cloud vault never start by themselves.
- Requests to the backend and to provider APIs never follow redirects, because a redirect could carry a password, token or key to another host.
- Sign out calls `POST /auth/logout`. An older backend answers 404, which is fine.
- Never put a secret in the app. It ships only the public backend URL.
- Validate everything that comes from the interface, the cloud vault or a provider before using it.

## Providers and models

- A limit, price or account fact lives only in `desktop/models.mjs`, next to the docs page it was copied from. To add a model, add an entry there and a request test in `tests/models.test.mjs`.
- Show only what a provider's API returned. For a useful fact it does not return, use `NotShared` from `src/provider-facts.tsx`. Never fill the gap with a default such as "Active".
- `job.cost` is what the provider charged in USD, and `job.costSource` says who reported it. A list price is an estimate: label it, and never add it to a real cost.
- One prompt makes one video. Split a prompt only through `promptsOf`, and only when the user turned on `several`, because each video costs money.
- Pass settings from a draft, an old job or a model switch through `fitSettings`. `createJobs` refuses values the model does not support.
- Old jobs can use the model name `ltx-video` and carry values that were never sent. `withoutGuesses` removes those before anything shows them.
- LTX returns the finished video in `result.video_url`. It has no account endpoint, so its key check asks for a job that does not exist: 401 means a bad key and 404 a good one.
- Synthesia takes the length from the script and has no resolution setting. Its API reference moved to developers.synthesia.io.

## Mandatory UI Theme Rule

**On every UI modification (new component, edit, refactor, or fix), verify that every touched component strictly follows the user's selected theme.**

- Use semantic CSS theme tokens—never hardcoded hex/rgb colors for surfaces, text, borders, icons, overlays, or accents:
  - Surfaces: `var(--background)`, `var(--card)`, `var(--popover)`, `var(--sidebar, var(--card))`, `var(--chrome, var(--background))`, `var(--muted)`, `var(--secondary)`, `var(--accent)`
  - Text & icons: `var(--foreground)`, `var(--muted-foreground)`, `var(--card-foreground)`, `var(--popover-foreground)`, `var(--primary-foreground)`, `var(--sidebar-foreground, var(--foreground))`
  - Borders & focus rings: `var(--border)`, `var(--input)`, `var(--ring)`, `var(--sidebar-border, var(--border))`
  - Semantic statuses: `var(--primary)`, `var(--destructive)`, `var(--success)`, `var(--warning)`
- For translucent overlays, hover states, and menus, derive from theme tokens with `color-mix(in srgb, ...)` and respect `var(--glass, 100%)` on popovers/dialogs.
- Check both **dark** and **light** theme modes (plus custom themes like Omarchy and C Matrix) so text contrast and borders remain legible.
- Respect `html[data-motion="reduced"]` for any new CSS transitions or animations.
- Only keep hardcoded colors for fixed third-party brand logos or artwork backing that must not invert.

## Tab layout

- The setup flow shows only while `onboarded` is missing in localStorage and the app is unused. `setupStep` remembers the step after a restart. Tests that open a fresh profile must choose **Skip to Studio** first.
- To give the mascot a new move, add an entry to `moves` in `src/mascot-motion.ts`. Every track must end at its resting value. Its face uses only colors from the logo.
- The numbers in `src/mascot-body.ts` were fitted to the logo artwork. After changing one, check that the front view still matches `src/assets/logo.png`.
- Put experimental features on the Lab page and keep them off by default. Store their settings with `useLab`.
- To add a pet, describe it in `src/pet-bodies.ts`. Every move in `src/pet-motion.ts` must start and end at rest. Pets keep their own colors in every theme and never take clicks.
- Studio, Library and Editor share one sidebar, header and side panel from `src/main.tsx`. A tab fills only the area between them, so nothing around it moves when the user switches.
- The side panel holds only what users check constantly, in four sections: Now, Next video, Spending and Storage. Keep navigation and account details out of it.
- Put a new tab in its own file. Do not add page titles or navigation bars inside a tab.

## Mandatory dropdown style — T3 Code Select

- Use the shared **Select** from `@/components/ui/select` for every single-value dropdown in AutoPush. The reference is T3 Code → Settings → Appearance → Chat width (“Wide”). Keep the `select-trigger`, `select-popup`, and `select-item` slots. Do not introduce native selects, NativeSelect, or per-screen dropdown implementations.
- Use the shared styling in `src/components/ui/select.css`. On desktop use a 28px trigger, small trailing chevron, right-aligned popup with a 4px gap and 4px inset, and 28px rows. Highlight the selected row with a subtle fill. Preserve keyboard navigation, typeahead, visible focus, collision handling, and larger touch targets.
- For action menus use Radix DropdownMenu with the shared `menu-popup` and `menu-item` slots. Keep multi-control panels such as the provider/model picker as popovers and use Select for individual dropdowns inside them. Always inherit the active theme, font and glass setting.

## Icon button hover style

- Keep icon-only ghost buttons consistent with the Grok and Google provider buttons in the model picker: use the shared muted hover surface, foreground icon color, rounded shape and visible keyboard focus. Do not add a one-off hover color or shape for an icon button. For controls over video or artwork, use a translucent mix of the same semantic theme tokens so the icon remains legible.
