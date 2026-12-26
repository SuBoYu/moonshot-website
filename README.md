# Moonshot 射月計畫

Official website source. GitHub is the source of truth; Cloudflare Pages Git integration is the deployment target, matching SuBoYu/tonysu's hosting approach. Cloudflare connection must be configured once in its dashboard; creating this repository does not establish that connection.

## Edit and preview

Edit `src/index.html` (Traditional Chinese copy, responsive CSS, inline brand illustration, platform links and mobile menu). No dependencies or installation required.

```sh
npm run build
npm run preview
```

Open http://localhost:4173. The build validates navigation targets, JavaScript syntax and required brand links before copying the site to `dist/`. Host monograms are brand illustrations, not portraits. No episodes, schedules or host biographies are invented.

## Cloudflare Pages settings

| Setting | Value |
| --- | --- |
| Integration | GitHub, SuBoYu/moonshot-website |
| Project name | moonshot-website (requested; subject to availability) |
| Production branch | main |
| Framework preset | None |
| Root directory | Repository root / leave blank |
| Build command | npm run build |
| Build output directory | dist |
| Node.js | 22 (NODE_VERSION environment variable if needed) |

Enable production branch builds and preview branch deployments. No Cloudflare API token or GitHub deployment secret is needed for this Git integration. GitHub Actions checks the source; Cloudflare runs its own build and deployment. A GitHub CI failure alone does not prevent Cloudflare deploying main: require the check in a branch rule if desired, and merge only passing PRs. Cloudflare's own build also runs the validation.

## Updates

Create a branch, edit, build, push and open a pull request. Check GitHub CI and Cloudflare preview before merging into main. After merge, confirm Cloudflare reports a successful production deployment.

## Deployment guide

See [docs/cloudflare-pages-guide.md](docs/cloudflare-pages-guide.md) for one-time setup, domains, verification, rollback and the reusable Tommy checklist.

The earlier Sites prototype remains separate and is not automatically synchronized. Use this repository for future official website changes. Do not copy the prior Sites `.openai/hosting.json` or private deployment credentials here.

## Latest episodes

The homepage combines the pixel-space hero with a latest-content library for Podcast, long videos and Shorts. `src/data/episodes.json` is a reviewed snapshot of the official SoundOn RSS (resolved from Apple Podcasts show 1682741765). Episode title, date, duration and direct links are real feed metadata. It is not a live browser feed. With the Cloudflare schedule configured below, each scheduled build refreshes the official metadata before publishing.

Refresh with `npm run content:update` for Podcast, YouTube and Shorts together, or `npm run episodes:update` for Podcast only. Review the checked-in snapshots, then build. The latest-content library replaces the former rocket-planning feature; upcoming YouTube premieres are displayed separately from published content. See the content-update section below.

## Pixel mission-control design variant

`/pixel/` is an independent dark pixel-art design direction. Edit `src/pixel.html` for the design; it shares reviewed upcoming/published episode data with the light homepage. The existing `/` homepage is preserved.

The original Moonshot art uses a midnight, mint and coral palette, pixel moon/rocket scenery, an original pixel moon mark, geometric crew avatars and native keyboard-accessible topic disclosures. Hero art is illustrative, not mission photography or a representation of a specific rocket. There are no SpaceX logos or borrowed Instagram assets.

The hero asset lives in `src/pixel-assets/pixel-moon.png` and is bundled locally. See `docs/pixel-art-direction.md` for provenance and the generation brief. Builds copy this asset into `dist/pixel/assets/`.

## Default homepage design

The selected pixel-space opening and spacious light editorial content now form the default homepage at `/`. Edit `src/index.html`; artwork is bundled at `/assets/pixel-moon.png`. The `/hybrid/` comparison page has been removed. `/pixel/` remains the earlier all-dark design comparison. No hidden game is included.

## SpaceX launch tracker

`/launches/` lists the next SpaceX launch (countdown, pad on a dot-matrix globe, launch sequence), upcoming and recent launches, and every Starship flight test. Edit `src/launches.html`; the homepage nav links to it. The design follows the homepage: warm-white navigation, a dark mission-control opening with mint countdown accents, then spacious warm-white lists and a pale sage Starship history section.

Data comes from [Launch Library 2](https://thespacedevs.com/llapi) (The Space Devs). `src/data/launches.json` is a checked-in snapshot, so builds need no network. Refresh it with `npm run launches:update` (three API requests; the free tier allows 15 per hour), review the diff, then build. In the browser the page also asks Launch Library for the latest ten upcoming and ten previous launches, at most once every 30 minutes per visitor, and keeps showing the snapshot if that request fails. This is the one place the site calls a third-party API from visitors' browsers. `scripts/launch-normalize.mjs` is shared by the snapshot script and the page (the build inlines it).

The page uses no photographs, SpaceX logos or web fonts. The globe is drawn from `src/data/land-mask.json`, a coarse land grid generated from Natural Earth (public domain) by `scripts/make-land-mask.mjs`; the Starship outline is an original schematic. Mission descriptions are shown in English as provided by the data source. The page states that it is unofficial and not affiliated with SpaceX.

## Light and dark appearance

The header's moon/sun button switches all pages between light and dark styles. The initial default is dark; an explicit preference is saved as `moonshot.theme` in local storage, restored before the first paint and synchronized across tabs. Navigation between the homepage, launch tracker and pixel comparison retains the same choice. The dark cinematic hero remains in both themes.

Shared behavior and styles live in `src/shared/theme.js` and `src/shared/theme.css`, copied to `/theme.js` and `/theme.css` during builds. The toggle continues working when storage is blocked. Run `npm test` for launch formatting/cache checks and theme persistence, accessibility state, blocked-storage and cross-tab checks.

## Brand naming

The umbrella website brand is **Moonshot 射月計畫**. Do not append PODCAST to its wordmark or describe the entire brand as a podcast. YouTube videos, podcast conversations and on-location exploration are formats under the broader brand. Keep Podcast labels where they identify an actual listening format or platform, and preserve existing platform URLs.

The homepage and launch tracker share `src/shared/header.html` and `src/shared/header.js`. Edit the shared template to change both top navigation bars; the build resolves homepage/launch links for each route. Launch-specific section links and the data status live inside the launch hero.


## Brand identity

The shared header, page-footer wordmark, favicon, touch icon and social preview use the Moonshot brand kit v1. `src/brand-assets/` contains outlined SVG lockups (no font download needed), pixel-crescent icons and a warm-paper stacked-ink 1200×630 share card. Light and dark logos switch with the saved theme; the first visit defaults to dark. Visible wordmarks use lowercase `moonshot`, while page titles and accessible names remain “Moonshot 射月計畫”.

Build metadata uses `https://moonshot-website-4b9.pages.dev` as the production origin. Set `SITE_URL` to the new HTTPS origin when a custom domain is adopted. The share card matches the warm social-account identity; its outlined SVG source is included as `src/brand-assets/social-card-warm.svg`. The same share-card design is used across pages with page-specific titles and descriptions. Production artwork is used directly; the AI application mockup is not shipped.


## Latest Podcast, YouTube and Shorts

The homepage and pixel variant share a content library built from `src/data/episodes.json` (six Podcast episodes) and `src/data/youtube.json` (six published long videos, up to six Shorts, plus separate premiere previews). Official titles, UTC publication dates, durations and direct links come from SoundOn RSS and the official Moonshot YouTube channel `UCiNEkd8toUd14Welk7HLt5g`. Premieres marked upcoming by YouTube are never listed as published videos. The former rocket-planning notice has been replaced by the latest Podcast feature; an exact matching YouTube title adds an optional video link.

Run `npm run content:update`, review the two data snapshots, then `npm test` and `npm run build`. Builds use checked-in metadata and require no network. `npm run episodes:update` refreshes only the six RSS entries. Refreshing public YouTube HTML needs no API key; incomplete watch-page responses can reuse an already verified published record only when the current official listing has the identical title and still indicates published content. These records are logged and tracked in reusedMetadataIds. A real owner mismatch, explicitly unavailable video, changed title or unverifiable new item still fails before replacing the snapshots. Check the official pages and adjust the parser rather than inventing titles or dates. Live view counts are deliberately omitted. Thumbnails load lazily from YouTube. Clicking a published video or Short opens an on-demand, privacy-enhanced YouTube player; closing removes its iframe and stops playback. External YouTube links remain available. Podcast cards open a platform chooser; SoundOn links to the selected episode, while Spotify, Apple Podcasts and KKBOX are explicitly labeled show-page destinations.

Manual refresh is available for local review. Scheduled Cloudflare builds use build:cloudflare; GitHub Actions remains disabled.


## Cloudflare scheduled content refresh

The cron Worker in `workers/content-sync` requests a Pages Deploy Hook every six hours (`0 */6 * * *`, UTC). Set the Pages build command to `npm run build:cloudflare`, which refreshes official channel metadata before building; no Git commits or GitHub Actions are needed for scheduled refreshes. Every tick starts a build, including unchanged content (four builds/day). Production retains the last successful deployment if fetching or validation fails.

Follow [the setup guide](docs/automatic-content-updates.md), or run `bash scripts/setup-content-sync.sh` after merging this PR. The hook URL is a Worker secret, `PAGES_DEPLOY_HOOK`; never commit it. Cloudflare sign-in, Pages settings and a real hook are required to activate the schedule. The setup guide distinguishes build-request acceptance from a successful deployment.


## Listening and viewing flow

The newest published long video is the main feature, followed by three recent long videos (expand for more), a swipeable Shorts row on mobile, and three Podcast episodes (expand for more). Reviewed Shorts include a “watch the full episode” action; unmatched new Shorts lead back to the long-video library. The native dialog supports Escape, trapped keyboard focus and focus restoration; no YouTube iframe is loaded until a visitor requests playback. Videos open with user-initiated autoplay, which browser settings may still block. If embedding is restricted by the video owner, region or age settings, use the visible external YouTube link.

Podcast selection never silently redirects to SoundOn. The chooser offers Spotify, Apple Podcasts, YouTube, KKBOX and SoundOn; the last used platform is labeled on the next visit but never opens automatically. Only SoundOn currently has verified per-episode URLs. Without JavaScript, Podcast links go to the on-page platform section and video links open YouTube directly.

Podcast platform choice prioritizes Spotify, Apple Podcasts and YouTube. Exact title or unambiguous season/episode matches connect YouTube to the corresponding embedded full episode; otherwise the option is labeled as the channel page. Episode numbers from different seasons are never paired.

Updater regression tests: `npm run test:updater`. Public requests retry transient 429/5xx or connection errors up to three attempts; watch-page concurrency is limited to two. Only the six required published long videos are fetched; extra archive requests are made only to fill gaps caused by upcoming entries.
