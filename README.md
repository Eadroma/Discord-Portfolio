# Discord-Inspired Portfolio

A personal portfolio styled like a Discord profile: profile card, skills, public GitHub repos, a
work timeline, and a contact form that lands in a Discord channel. English and French, dark mode
by default.

Live at https://portfolio.eadroma.dev.

Built with React 19, TypeScript, Vite and Tailwind CSS 4. Hosted on Vercel as a static site plus
one serverless function for the contact form.

## Getting started

Requires Node.js 20 or newer.

```bash
git clone https://github.com/yourusername/discord-portfolio.git
cd discord-portfolio
npm install
cp .env.example .env   # then fill it in, see below
npm run dev
```

`npm run dev` also serves the functions in `api/` (contact form, admin), the same way Vercel does:
`api/auth/login.ts` answers `/api/auth/login`. Server-only variables are read from `.env`.

| Command                | What it does                                             |
| ---------------------- | -------------------------------------------------------- |
| `npm run dev`          | Dev server with hot reload                               |
| `npm test`             | Unit tests (Vitest)                                      |
| `npm run lint`         | ESLint with type checking, React and accessibility rules |
| `npm run format`       | Format every file with Prettier                          |
| `npm run format:check` | Check formatting without changing files (what CI runs)   |
| `npm run build`        | Type check and production build                          |

CI runs `format:check`, `lint`, `test` and `build` on every push. Lint fails on any warning, on
text that skips translations, and on hardcoded colors: use the theme tokens in `src/index.css`.

## Configuration

### Environment variables

| Variable                    | Where it is used                                             | Public? |
| --------------------------- | ------------------------------------------------------------ | ------- |
| `DISCORD_WEBHOOK_URL`       | `api/contact.ts`, posts contact messages                     | No      |
| `VITE_DISCORD_CLIENT_ID`    | "Login with Discord" button                                  | Yes     |
| `VITE_DISCORD_REDIRECT_URI` | OAuth redirect, e.g. `https://you.dev/auth/discord/callback` | Yes     |
| `VITE_ADMIN_DISCORD_ID`     | Discord user id of the admin; empty turns `/admin` off       | Yes     |
| `DISCORD_CLIENT_SECRET`     | Admin login (code exchange with Discord)                     | No      |
| `SESSION_SECRET`            | Signs the admin session cookie                               | No      |
| `GITHUB_TOKEN`              | Admin publishing: commits `profile.json`                     | No      |
| `GITHUB_REPO`               | Repository the admin commits to, `owner/name`                | No      |
| `GITHUB_BRANCH`             | Branch the admin commits to; must exist on GitHub            | No      |

Anything starting with `VITE_` is copied into the public JavaScript bundle. Never put a secret
in a `VITE_` variable. In production, set the same variables in your host's environment settings.

### Discord login

The "Login with Discord" button sends the visitor to Discord, which sends them back to
`VITE_DISCORD_REDIRECT_URI` with a token. Discord only redirects to URIs listed in the application's
settings, and the match must be exact (protocol, host, port and path).

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create an
   application (its name cannot contain "discord"; visitors see it on the authorization screen).
2. Copy its **Client ID** (OAuth2 page) into `VITE_DISCORD_CLIENT_ID`. No client secret is needed.
3. Under **OAuth2 → Redirects**, add one URI per place the site runs, then save:
   - local: `http://localhost:5173/auth/discord/callback`
   - production: `https://<your-domain>/auth/discord/callback`
4. In each environment, set `VITE_DISCORD_REDIRECT_URI` to that environment's URI. It is read at
   build time, so rebuild after changing it.

Without `VITE_DISCORD_CLIENT_ID` the login button is hidden; the rest of the site works.

### Admin area

`/admin` lets the owner edit the profile (texts in both languages, availability status, contact
details, banner colors, skills, experience, projects and their case studies) from the browser.
Publishing commits
`src/content/profile.json` to `GITHUB_BRANCH`, and Vercel rebuilds that branch.

How access works: the admin signs in with Discord's code grant, handled by the server
(`api/auth/`). The server checks that the Discord account is `VITE_ADMIN_DISCORD_ID`, then sets a
signed `__Host-` cookie (HttpOnly, Secure, SameSite=Strict, 8 hours). The Discord token never
reaches the browser, and every `/api/admin/*` request checks the cookie again. Someone who edits
their browser storage only gets the sign-in screen.

Setup:

1. `VITE_ADMIN_DISCORD_ID`: your Discord user id (Discord settings → Advanced → Developer mode,
   then right-click your name → Copy User ID).
2. `DISCORD_CLIENT_SECRET`: Developer Portal → your application → OAuth2 → Client Secret
   (Reset Secret shows it once). Under **OAuth2 → Redirects**, also add the admin callback for each
   place the site runs: `http://localhost:5173/api/auth/callback` and
   `https://<your-domain>/api/auth/callback`.
3. `SESSION_SECRET`: at least 32 random bytes, different per environment. This command prints
   32 random bytes as text: `node -e "console.log(crypto.randomBytes(32).toString('base64url'))"`.
   Changing it signs everyone out.
4. `GITHUB_TOKEN`: GitHub → Settings → Developer settings → Fine-grained tokens. Repository access:
   this repository only. Permissions: **Contents: Read and write**, nothing else.
5. `GITHUB_REPO` (`owner/name`) and `GITHUB_BRANCH`. The branch must already exist on GitHub. To
   review changes before they go live, point it at a working branch and merge it into the
   production branch yourself.

Edits made in `/admin` land on GitHub, not in your local copy: `git pull` before editing
`profile.json` by hand. If two tabs publish from the same starting point, the second one is
refused and asked to reload instead of overwriting the first.

#### If a secret leaks

Act on the secret that leaked; the others can stay. Vercel only applies a changed variable to new
deployments, so redeploy after each change.

- **`SESSION_SECRET`**: set a new value (see step 3) in every Vercel environment that has one,
  Development included, then redeploy. Every existing admin session cookie stops working,
  including an intruder's, because each request checks the cookie's signature against the current
  secret. Sign in again afterwards.
- **`GITHUB_TOKEN`**: revoke it in GitHub (Settings → Developer settings → Fine-grained tokens),
  create a new one with the same rights (this repository only, **Contents: Read and write**,
  nothing else), put it in Vercel, then redeploy. That token can write anywhere in the repository,
  on every branch, not only `profile.json`: review every commit pushed to any branch since the
  leak, and any new branch or tag (on GitHub: the branches list, or Insights → Network). Revert
  or delete anything you did not write, and check Vercel's deployment list for deployments you
  did not trigger. To limit the damage next time, protect your production branch so it only changes
  through a pull request, with "Do not allow bypassing the above settings" checked (otherwise an
  admin's token can bypass it). Only do this if `GITHUB_BRANCH` (step 5) is a different branch: the
  admin commits straight to `GITHUB_BRANCH`, so protecting that branch would block publishing from
  `/admin`.
- **`DISCORD_CLIENT_SECRET`**: Developer Portal → your application → OAuth2 → Reset Secret, put the
  new one in Vercel, then redeploy.
- **`DISCORD_WEBHOOK_URL`**: in the Discord channel settings → Integrations → Webhooks, delete the
  webhook, create a new one, put its URL in Vercel, then redeploy.
- **`UPSTASH_REDIS_REST_TOKEN`** (only once Upstash is set up): in the Upstash console, rotate the
  database's REST token, put it in Vercel, then redeploy.

Changing `GITHUB_TOKEN` or a Discord secret does not end admin sessions already open. If someone
may have signed in as the admin, change `SESSION_SECRET` as well. A session also expires on its own
after 8 hours, but that is no reason to wait: change the secret.

### Your profile

Edit `src/content/profile.json`, including `socials.github` (your GitHub username, used for the repos panel). `src/content/profile.example.json` shows every field. Text that
changes with the language is written as `{ "en": "...", "fr": "..." }`. The build fails if a
field is missing or has the wrong type, so mistakes show up before deploy.

The file is written with `JSON.stringify(…, null, 2)` (that is what the admin produces) and is left
out of Prettier, which would fold short arrays differently.

### Projects and case studies

`projects` in `profile.json` lists your projects. The first three are pinned on the home page, and
each one gets a case study at `/projets/<slug>`. Only `slug`, `repo` (a repository of
`socials.github`), `title`, `summary` and `stack` are required. The case-study sections (`role`,
`period`, `demo`, `images`, `problem`, `choices`, `result`, `lessons`) appear once written; until
then the page says the case study is being written. Screenshots go in `public/projects/` and are
referenced as `/projects/<file>`; `profile.example.json` has a complete project to copy. Write and
reorder projects in `/admin`; screenshot files themselves still have to be committed by hand.

### Contact form

Messages are limited to 5 per 10 minutes per IP. Set `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` (free Upstash Redis, from the Vercel Marketplace) so that limit is shared
by every serverless instance; without them each instance counts on its own.

A visitor signed in with Discord sends their token along with the message. The server asks Discord
who owns it and signs the message with that account (`<@id>`, clickable to answer by DM). Anyone
else is marked "name not verified" in the Discord message.

### Translations

Interface text lives in `src/locales/en.json` and `src/locales/fr.json`. A test checks that both
files have the same keys.

## Project structure

```
api/contact.ts        Vercel function: rate limit, verifies the Discord sender, posts to the webhook
api/auth/             Admin sign-in with Discord: login, callback, logout
api/admin/profile.ts  Reads and commits profile.json (admin session required)
api/_lib/             Server helpers: session cookie, GitHub client, rate limit (not routes)
src/
  components/         UI components (shadcn-style primitives in components/ui/, admin/ for /admin)
  content/            profile.json and its type
  lib/                Pure logic shared by UI and api/: validation, Discord login, dates
  locales/            en.json, fr.json
  pages/              One file per route: Home, Contact, Project, Admin, DiscordAuthCallback, NotFound
  types/              Shared TypeScript types
vercel.json           Sends every non-API path to index.html
```

## Contributing

Every pull request needs a `## Changelog` section in its description: one or two sentences in French
(300 characters at most) on what changes for the owner, or « Aucun changement visible ». The
`changelog` job fails without it, and runs again when the description is edited. It runs
`.github/scripts/changelog-check.sh` from the base branch, so a pull request that changes the rule
is judged by the old one. The workflow file itself is still read from the pull request: review any
change to `changelog.yml` closely. Pull requests opened by Dependabot are exempt: the job passes
without checking their description.

After the merge, `changelog-update.yml` adds that sentence to [CHANGELOG.md](CHANGELOG.md), under
« Ajouté » (`feat`), « Corrigé » (`fix`) or « Modifié » (any other title type). « Aucun changement
visible » writes nothing. Never edit that file in a pull request. The workflow pushes a
`[skip ci]` commit to `main`, so pull before working on `main`; `ignoreCommand` in `vercel.json` stops
Vercel from building when only `CHANGELOG.md` changed since the last successful deployment (it builds
when in doubt). The changelog commit usually arrives while the merge is still building, so Vercel
builds it too: this is expected. To redeploy from Vercel, uncheck « Use project's Ignore Build Step »,
or the redeploy is canceled. The workflow's tests run with `npm test` and need `bash`, `git` and `jq`.

CI also runs shellcheck on every `*.sh` file and actionlint on the workflows. actionlint is updated
by hand (Dependabot does not see it): change `VERSION` and `SHA256` together in
`.github/workflows/ci.yml`, with the `linux_amd64` checksum published in the actionlint release.

## License

MIT. See [LICENSE](LICENSE).
