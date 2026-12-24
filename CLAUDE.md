# Claude Code Instructions

Hard rules and gotchas for agents editing this repo. Stack/setup/features: README.md.

## CSS

- New styles go in the matching `src/styles/` file, not `globals.css`. Custom properties go in `globals.css` `:root` only.
- Every CSS file must be imported in `src/app/layout.tsx` — a new file under `src/styles/` does nothing until it is. `blog.css` is the exception: imported by `src/app/blog/layout.tsx` only, so it loads on `/blog/*` alone. Never import it elsewhere; its `html:has(.blog-root)` rules leak onto the host page.
- Breakpoint is 640px everywhere (`--breakpoint-small`, media queries, `useIsSmallScreen`).
- Keep hover styles inside `@media (hover: hover)` — otherwise touch devices get stuck states.
- Reduced motion is handled by one catch-all block at the end of `animations.css`. Don't add per-file `prefers-reduced-motion` blocks, except in `*.module.css`: a global sheet can't name hashed module classes. It can't reach JS-driven motion, so anything animating from JS checks `matchMedia('(prefers-reduced-motion: reduce)')` itself — `useScrollParallax` and `NameDisplay`'s pointer tilt via `useReducedMotion`, plus `useCursorGlow` and `lib/utils.ts` inline. Prefer the hook: it re-reads the preference, where an inline check in an effect body latches it at mount.
- CSS modules rename keyframe names, so `animation: shimmer` in a `*.module.css` never finds the global `@keyframes shimmer` and silently does nothing. Declare a local copy in the module.
- Never hand-type `cubic-bezier(...)`. Use `--ease-out-expo` / `--ease-in-out-soft` / `--ease-out-quint` / `--ease-out-quart` / `--ease-out-back`.
- `:focus-visible` is styled globally. No `outline: none` without a replacement indicator.
- **`--color-accent` fails WCAG AA as small text** (3.11:1 sand, 3.60:1 charcoal) — large/bold text and UI chrome only. Body text and links use `--color-accent-on-light` / `--color-accent-on-dark`.
- Palette — read it from `globals.css` `:root`, don't recall hex values from memory: `--color-landing-bg #f2e9d8`, `--color-about-bg #2A2F35`, `--color-nav-bg #363D44`, `--color-nav-panel #444C55`, `--color-text-on-dark #f2e9d8`, `--color-text-on-light #2A2F35`, `--color-accent #E5532C`, `--color-accent-hover #D64626`, `--color-accent-on-light #b73e1d`, `--color-accent-on-dark #e87a4d`, `--color-terracotta #e87a4d`, `--color-card-bg #e4d9c2`, `--color-border #d6cbb3`, `--color-dropdown-hover #e9dfca`, `--color-muted #666666`.
- The blog segment shares this palette. `src/styles/blog.css` only aliases blog-local names (`--color-background`, `--color-card`, …) onto these; it declares no colours of its own.
- Blog components style through inline `style={{}}`, so their colours are `'var(--color-…)'` strings, not hexes — the vars resolve on `.blog-root`. Alpha variants use `color-mix(in srgb, var(--color-accent) N%, transparent)`; a hex with an alpha suffix can't take a var.
- `blog.css` sets link colour with `.blog-root a` — specificity (0,1,1), which beats any bare class. Blog rules that recolour an anchor need the `.blog-root` prefix to win; module rules use two classes (`.footer .link`).
- The blog `Footer` and `Tooltip` style through their own `footer.module.css` / `tooltip.module.css`, not `blog.css`, so `/projects` renders them without the blog sheet. `Footer` attaches the blog font variables itself.
- The footer reads its avatar with a plain `fetch` (`supabase/settings.ts`). Don't import the Supabase client there: it adds 66 KB gzipped to `/projects`.
- The `/blog` scene's sky and sea are custom shaders sharing one `Atmosphere`; see `docs/blog-3d-animation.md` before editing the GLSL.
- Random moment (`components/blog/moments/`) is a pile of photos that unfolds into a drifting line of clips and rope. A column from 768px up, a `<dialog>` sheet below. The line renders its photos twice to loop, so both halves must stay the same height: photo shapes live in `MomentDeck`, shared by both.
- `src/styles/blog/colors.ts` is **WebGL only** — three.js materials need a literal, so `accent` and `background` are re-stated there. Nothing in the DOM may import it; keep the two values equal to `globals.css`.

## Comments

The owner wants code without comments: say it with names and small functions, and put what a name can't say in this file. Only directives (`prettier-ignore`, `eslint-disable`) stay.

## Components

- Props are declared and exported from the component that takes them. `src/types/index.ts` holds only cross-file types (`ResponsiveProps`, `ContactFormData`, `FormState`, `useIntersectionAnimation`). No `*Props` there, and never in both places.
- Theme is owned by the scroll listener in `page.tsx`. Nothing else sets it; `setIsDarkTheme` reaches no child. Scroll helpers just scroll. Don't thread a theme setter down the tree.
- `ScrollContainer` uses `forwardRef`; `page.tsx` passes a plain ref and wires the listener in a mount-once `useEffect`. An inline callback ref leaked a listener per render — don't reintroduce it.
- **Viewport branching is CSS by default.** No `isSmallScreen` prop, no screen-size state in `page.tsx`. Styling-only cases belong in a 640px media query. `useIsSmallScreen()` is for when CSS can't swap the tree (`FullScreenNav`); it returns `false` on the server, so a JS branch costs a post-hydration flip.
- `NameScene` is DOM + CSS transforms despite living in `components/3d/`. It uses no 3D libs, even though the blog installs them.
- `Tooltip` (`components/ui/`) clones its single child to attach a ref and handlers, and portals the tip to `document.body` (z-index 4000, above the hamburger's 3001). It returns the child untouched when `(hover: hover) and (pointer: fine)` fails, so nothing it says can be the only place that information exists. `followCursor` anchors to the pointer instead of the trigger box (keyboard focus still uses the box) and updates by writing `style.left/top` on the tip directly from a rAF callback — deliberately outside React, and the tip size is cached at open so the move handler never reads layout. Consumers: `SocialIconLink`, the footer email link, `NameDisplay` (follow).
- Overlays (`FullScreenNav`, `ContactPopup`) use `useFocusTrap` and keep `role="dialog"` + `aria-modal="true"`. The nav passes its animated `handleClose` as dismiss so Escape plays the exit.

## Behaviors

- **Landing parallax** (`useScrollParallax`): bidirectional, rAF-throttled, skips sub-0.5px updates, denominator `innerHeight * 0.9`, no-op under reduced motion. `NameDisplay` slides up 40vh from scroll 0; `LandingButtons` the same but only after `innerHeight * 0.2` — name exits first, buttons follow.
- Those distances are passed as **fractions of the viewport** (`maxDistanceVh: 0.4`, `triggerThresholdVh: 0.2`) and multiplied by a live `innerHeight` inside the hook. Don't go back to passing pixels: the callers had to compute them from `window.innerHeight` at render time, and since a resize re-renders nothing in the landing tree, the travel distance went stale while the hook's own viewport read stayed current.
- The hook's rAF id is `number | null` and is cleared as the first statement of the frame callback. A truthiness guard treats id `0` as "no frame pending", and an early return before the clear leaves the throttle latched, which silently kills the parallax for the life of the component. `useScrollParallax.test.tsx` covers both.
- **About entrance plays once**: `useIntersectionAnimation` latches on a `hasAnimated` ref (threshold 0.15, rootMargin -50px). `AboutSection` owns the target ref and passes `isVisible` to `AboutContent`. No replay on return from contact.
- About section: `height: 100dvh` desktop; `height: auto` + `min-height: 100dvh` at ≤640px.
- About has a short-desktop block (`max-height: 760px`, e.g. 150% zoom) and a large-screen block (`min-width: 1800px` and `min-height: 1100px`, e.g. 67% zoom). Sizes in between are untouched. The cards use `align-content: safe center` so they never spill up onto the headline.
- About expertise is **numbered pillars** on the charcoal: ghost `01`–`03` in `--font-body`, hairline column rules, no cream card chrome. At ≤640px they become index-left / copy-right rows. Don't bring back `CardScene` or the cream tiles.
- All 3 sections use `scroll-snap-align: start` + `scroll-snap-stop: always`; `.scroll-container` has `scroll-snap-type: y mandatory`.
- Theme thresholds in `page.tsx`: `< 0.9*vh` landing/light, `0.9–1.9*vh` about/dark, above contact/light. `isDarkTheme` only drives `HamburgerButton`.
- The hamburger's opacity transition is asymmetric on purpose — 0.25s in (base rule), 0.5s out (`--faded`). A transition comes from the state being entered, so the base rule only affects fade-in.

## Known issues — real, unfixed

- Contact rate limiter (`src/lib/rateLimit.ts`) is an in-process `Map` → per-instance on serverless. Deliberate; see `docs/backlog.md`.

## Removed — do not re-add

- `CardScene.tsx` — cream-card 3D tilt. About expertise is numbered pillars now.
- `src/components/seo/BreadcrumbSchema.tsx` and the whole `seo/` dir. A one-page site has no breadcrumb trail, and its items were `#about` / `#contact` fragments, which are not pages. Earned no rich result. `Person` in `layout.tsx` is the only structured data now.
- ~~`three`, `@react-three/fiber`, `@react-three/drei` — uninstalled~~ — reinstated by the blog merge. They render the `/blog` terminal cube only; nothing under `/` uses WebGL, and `/projects` has its own small shader without them.
- `NameDisplay`'s name/initials toggle and its `onToggle`/`showInitials`/`isFading`/`isSmallScreen` props; it takes only `containerRef`. Check why it was disabled before "fixing" it back.
- `ContactSection`'s `onOpenNav` prop.
- `VisitorCount.tsx`, the site's own `src/app/api/visits/route.ts` and the `.contact-section__visits*` rules. (`/blog/api/visits` is a different route, still live, feeding the blog's terminal cube.) A visit counter under the social icons broke the footer's rhythm. GoatCounter still records; read the numbers at `xsooi.goatcounter.com`. The route existed only to dodge content blockers for that display.
- `setIsDarkTheme` props on `FullScreenNavProps` / `AboutSectionProps` / `AboutHeaderProps`, and the `ThemeProps` / `AnimationState` / `SectionWrapperProps` / `ContactFormProps` interfaces.
- `src/lib/utils.ts` exports only `scrollToAbout`, `scrollToContact` and `scrollToTop`, all argument-less. `scrollToSection` and `getThemeForScrollPosition` don't exist.

## Routing

`/blog/*` is served from `src/app/blog/` in this repo — the rewrite to
`blog.xsooi.com` is gone, as is the blog's `basePath`. Consequences:

- Internal blog links must be written `/blog/...` in full. Nothing prefixes them.
- Blog public assets live in `public/blog/`; blog metadata references them as `/blog/...`.
- `revalidatePath` in `src/app/blog/api/revalidate/route.ts` targets `/blog`, not `/`.
- One `robots.txt` and one root `sitemap.xml`, both owned by site. The blog has its own `/blog/sitemap.xml`.

## Projects

- `/projects` is the gallery (`ProjectsGallery`); `/projects/[slug]` is one page per `works` entry in `src/lib/projects.ts`. Panels are plain links to those pages. Don't bring back the panel that opened inside the gallery: it repeated the page, had no URL and broke the back button.
- `WorkReel` shows one full screen per project. The section pins and plain vertical scroll moves the panels sideways, slowing at each one; after the last, the page goes on down. One turn costs `--turn-length` of scroll, longer on wide screens, so a flick moves about one project and never races past all three (the owner found one screen per turn too fast). Scroll timelines drive it in CSS, with a small JS fallback (`--turn`). The track is `overflow: clip`, because the browser can still scroll a hidden one sideways. Links, focus and the names at the bottom scroll to a panel's `.projects-reel__mark` (`#work-<slug>`), because the panels themselves never move down. Every panel carries its own copy of those names in its own colours, held in place and hidden from screen readers; Tab goes through the panels. The keyframes have one stop per project. Under reduced motion or on very short screens the panels are a plain column. `tone` in `projects.ts` picks the background and the menu button's colour. Past 1920px the sides stay clear: the art would blur. No pointer tilt, and nobody has to swipe sideways.
- `ProjectTabs` is pinned on every project page: top centre, or the bottom at 960px and below, where the nav fills the top.
- An entry with a `caseStudy` (Homelab, NTHU Confession) is professional work: a panel with a real result, a picture hero, then facts and Problem / What I did / Result (`WorkDetails`). One without (Portfolio & Blog) is a showcase: a panel without a result, and a page that opens on its design scenes, then its drawing, with few words. Results must be true and checkable: no invented numbers. The hero stays short, and an arrow sits on its lower edge, so the first screen shows that more follows.
- Tools and outside links on project pages are logos (`Logo`, outlines in `src/lib/logos.ts` from Simple Icons, CC0), not lists of words. A new `stack` entry needs its outline there first.
- `DesignConcepts` opens the Portfolio & Blog page. `day/DayScene` is one day of a mangrove in still water: scrolling moves the sun and grows the tree, and dragging the sun scrolls, so one value drives it all. The leaves on the water float together into the site icon's X in the morning and S in the evening (`raft.ts` reads `sand-mark.ts`). After dark (`DAY_SHARE` in `camera.ts`) all leaves glow, fly up and become a sun (`LEAF_SUN`), the camera flies into it, and it becomes the ground of the last words. Those words tell one story: a site that began as "Under Construction" and is still being rebuilt, as a mangrove never stops putting down roots. The owner sees no point in telling that two sites were merged. "250+ commits" is checkable on GitHub, so keep it below the real count. The river stones that were here before are gone: the owner is tired of rocks.
- Everything of that scene lives in `src/components/projects/day/`. React only holds the buttons (`DayScene`, `SunSlider`, `PersonView`); `startDay` in `loop.ts` runs the scene without React and hands back its controls. `overlay.ts` places the HTML on the drawing and writes only what changed.
- `mangrove.ts` grows the tree from fixed numbers, the same one every time, in `mangrove.worker.ts`, because it takes longer than a frame. Keep the order of the `random()` calls, or it becomes another tree. Every corner and leaf knows when it is born, so growing costs nothing but one number (`growth`). `camera.ts` holds all times, colours and camera moves, `measures.ts` the sizes. The camera goes low to show the tree twice, up to read the letters, and aside so the tree never stands behind the words; `camera.test.ts` checks that both letters fit the screen.
- `renderer.ts` is plain WebGL2 without `three`, in three passes: the mirrored world into a small picture, then sky and water at about one pixel per CSS pixel, then tree, leaves, boat and person over them at the screen's full sharpness. Sky and water are soft and dear, leaves are sharp and cheap: don't draw all at one size again. Leaf colour is worked out per corner, only the fold and the midrib per pixel, and no leaf uses `discard`. Phones get half the leaves.
- `quality.ts` watches 20 frames at a time. A slow machine first loses pixels in the water, then in the tree, and climbs back later. If fewer pixels don't help (a phone in Low Power Mode is held at 30 fps), it goes back to full sharpness. The loop draws at most about 60 frames a second, half of that when only the water moves, and none while paused or out of sight. A lost WebGL context gets a new canvas twice before the sunrise takes over.
- The pointer stirs the water: leaves part and drift back, a tap makes a ring. `touch-action: pan-y` keeps scrolling on phones.
- A person wades about on their own (`roam` in `wanderer.ts`, no DOM): mostly in front of the tree, with rests, now and then a push of the paper boat. They don't climb (creepy), nobody steers or picks a move, and there are no vehicles to ride: the owner decided against all four. Under a pointer or focus they stop, turn and wave, and tapping them shows it all through their eyes, with Zoom and Pause (WCAG 2.2.2), which stops the whole scene.
- That person is worked out live for every frame, in five steps. `gait.ts` moves the feet: a foot that stands never slides, and stops and turns end with small closing steps. `skeleton.ts` places the joints: legs and arms bend towards where feet and hands must be (boat, pocket, hat brim, wave). `cloth.ts` hangs the coat over the thighs and lets the scarf blow. `patches.ts` is the mesh, `outfit.ts` the shapes and materials, and `figure.ts` joins them. No recorded moves.
- The walk follows measured human numbers (Bruderlin & Calvert 1989: step length from steps a minute, both feet down for a set share, knee angles). `gait.test.ts` and `skeleton.test.ts` hold them. A faster pace looks like a wind-up toy. The feet stand a little under the water (`wading`), or the person seems to walk on it.
- In `patches.ts`, a ring's right × ahead must point against the order of its rows, or the part is inside out. The coat's lining is seen from below in the water, so its back faces are drawn too.
- Red coat with a tan hat looks like a Canadian Mountie, so the hat is charcoal.
- The one orange there is `--color-accent`: mix light towards it, because added light clips to yellow. Leaves go to wine red in the shade, or the crown turns to flat salmon. Reduced motion shows one still picture that only a hand moves. Without WebGL, or without a graphics chip, the words lie on a CSS sunrise; browser tests call `drawAnyway` to get the scene.
- The NTHU panel's ground is `--color-accent`, not `--color-terracotta`. Its text is darker than charcoal, which is too faint there when small.
- `projects` is the subset with a scroll story (`ProjectPanel`): Homelab (`MacMiniArtwork`) and Portfolio & Blog (`SiteArtwork`). Each story's closing text lives in its `ending` field.
- The chosen picture grows into its page's hero: `ProjectArt` gives both the same `<ViewTransition>` name. All its crops share one `sizes` value so the browser reuses the file; a different one shows a blank frame mid-move. Browser back and forward don't animate (React skips them).
- `<html data-scroll-behavior="smooth">` lets Next jump, not glide, on route changes. The gallery sets `scroll-behavior: smooth`.
- Text on these pages uses the `--text-*` scale in `globals.css`. Don't track big type tighter than `-0.035em`: the letters touch. The live status panel keeps its own sizes.
- Portfolio and Blog are one entry (slug `portfolio`); `next.config.ts` 308s `/projects/blog` to it. Don't split them again without removing that redirect.
- Story drawings share one recipe: flat parts drawn on a page, laid into an isometric `matrix(...)` plane, moved by per-part keyframes on the `--project-scene` view timeline. Each moving part (and the logos, labels and ring) is its own `Layer`: a small `<svg>` in an HTML box, so the compositor moves it. Never animate shapes inside one big SVG; Chrome repaints the whole drawing every frame. Keyframe offsets are drawing units (`var(--unit)`), and a layer's box is the part's fill-box, so rotations pivot where they did. `partMotion` in `ProjectScene` mirrors those keyframes for browsers without scroll timelines, so change both together. The story camera (zoom and pan) is off in the phone layout (≤960px portrait): it is aimed at the desktop drawing.
- The Mac mini's app logos (`[data-app]`) are local copies in `public/projects/apps/` (Jellyfin from dashboard-icons, the rest from the homelab dashboard). They sit behind the chassis and only move, never fade, so the case hides them when shut. `mini-app` keyframes and the `data-app` branch in `ProjectScene` share timing.
- The gallery ends with `ContactCallout` beside a small `SunField`: a fixed mellow yellow sun on charcoal whose beam follows the pointer (or a tap) and lights hidden notes. The beam is an HTML box with a soft conic mask, turned on the compositor; its notes counter-turn. No SVG blur: it repainted every turn on phones. Phones crop the sides, so keep notes within x 310-890, and the first one centred over the sun, where the resting beam shows it whole. It replaced the drag-and-flip letter box.
- Lenis (`ProjectScroll`) runs on the gallery and the detail pages. The gallery glides longer (`lerp`) and leaves anchors to the browser, because it sets `scroll-behavior: smooth`. `GalleryScroll` loads it there only for a mouse or trackpad: a phone would gain nothing and wait on its touch listeners. It runs frames only while easing: anything new that starts a Lenis scroll must call `wake`. Lenis forgets one timer on `destroy`, which puts its class back on `<html>`, so `ProjectScroll` clears it.
- The projects menu button is pinned (`position: fixed`) and `ProjectNavigation` picks its `data-tone` from the topmost surface behind it (`data-tone`). Its menu links to `#selected-work` and `#made-to-play`.
- Outer sections pad with `--project-edge` (the gutter, growing past 1760px so content stays within 1600px). Story panels pad themselves with `--project-gutter`, and `.projects-detail__story` adds the rest of the edge.
- `/api/homelab/status` merges `homelab.xsooi.com/api/uptime` (machine boot time, per-app 24h uptime and response time) by service name. That feed is optional: a failure or bad entry drops the numbers, never the status.
- That route is cached at the edge for 30s (`s-maxage`), so open tabs share one check. Errors stay `no-store`.
- `artSizes` in `ProjectArt` derives the image `sizes` from each cover's `width`/`height` in `projects.ts`. The crop draws wide art far wider than its box, so keep those numbers true to the file.
- A `liveUrl` starting with `/` is internal and opens in the same tab.
- Loading states are shimmer skeletons on the global `shimmer` keyframes: the Homelab status list, cover images and the footer avatar (`data-loaded`). Lazy ones sit in a `content-visibility: auto` box, or they would shimmer unseen forever.
- The hero's backdrop is `SandGarden`: raked, grainy sand parting around a matte X and S (no highlights) from the site icon, drawn in one WebGL pass (`SandRenderer`). It is still until touched, smooths back after, and draws no frames at rest. `prepareLetterFields` works the letters out in parts, so the page never blocks on them. The one exception is a fingertip that draws a short groove every 10 seconds (never under reduced motion). Pressing the sand or any key ends it for good: WCAG 2.2.2 wants a way to stop motion that repeats. Touching it moves real sand on a CPU height grid (`sand-grid.ts`): a tip digs, the sand banks up beside it, steep piles slide, then it levels out. Never warp the raked lines or grains instead: stretched grains look like hair. The shader reads the grid per vertex, with no float textures, so it runs on any phone. Per point, `loose` holds height, how far the raking is wiped out, two slopes and how often the grains were turned over; `still` holds the place and how far the letters part the line. The letters' outlines live in `sand-mark.ts` (traced from `public/icon.png`; retrace if the icon changes), which works out their relief, shadow and the lines' flow once at load, in code: browsers that block fingerprinting add noise to a 2D canvas that is read back. The letters are painted, and each has an invisible `.projects-sand__letter` handle. Only a held letter pushes the other; two that both collide can block each other from getting home, and the frames would never stop. Under reduced motion it is a still picture. Without WebGL the hero is plain charcoal.
- The relief is lower behind the hero text (`relief()` in the shader). Move the text and that has to move too, with `markHome`.
- `.projects-collection__list` is a grid with `minmax(0, 1fr)` columns. An implicit `auto` column grows to the widest content and pushes the page sideways on narrow screens.
- The `confession` numbers in `projects.ts` are hand-copied from the public profile (no API: the Graph API account is suspended). Update `asOf` with the numbers.

## Env vars

- `RESEND_API_KEY` — contact route returns 503 without it.
- `NEXT_PUBLIC_SITE_URL` — defaults to `https://www.xsooi.com`; feeds layout metadata, `robots.ts`, `sitemap.ts`. www is canonical: the apex 308s to it, so every emitted URL must carry the `www.`.
- `NEXT_PUBLIC_GOATCOUNTER_CODE` — GoatCounter site code (the subdomain, not a URL). Unset means no script is rendered, which keeps dev and preview traffic out of the stats. `NEXT_PUBLIC_` is inlined at build time, so changing it needs a redeploy, not just a restart.
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` — blog content. The build fails without them: `/blog/posts/[slug]` and `/blog/series/[slug]` call `generateStaticParams`.
- `REVALIDATE_SECRET` — `/blog/api/revalidate` returns 401 without a matching `x-revalidate-secret`. Shared with `blog-admin`.
- `VISITS_OFFSET` — pre-GoatCounter visit count added to the blog cube's total.

## Contact API

- Never return raw provider errors or the Resend response body to the client — log server-side, send a generic message.
- `name` and `email` are CRLF-stripped before the `subject` header. Keep that.
- Validation at the top of the route: 5 req/hour/IP, email regex, length caps (name 100, email 200, message 5000).

## SEO surfaces — keep in sync when sections change

`layout.tsx` metadata + JSON-LD `Person`, `sitemap.ts` (`/`, `/projects`, one `/projects/<slug>` per `works` entry; no fragments), `robots.ts`.

Project pages build their OpenGraph and Twitter tags with `shareMetadata` (`src/lib/share-metadata.ts`). Next merges metadata shallowly, so a page that sets `openGraph` alone keeps the home page's Twitter card.

## Fonts

- `next/font/local` from `src/fonts/`, via `--font-roboto-mono` / `--font-hubot-sans`. Don't go back to `@fontsource` — no preload.
- Blog faces live in `src/fonts/blog.ts`, not `index.ts`: next/font preloads every face in an imported module, so one file put them on `/`.
- **Ship only Roboto Mono 400/500 and Hubot Sans 400.** CSS asks for 700; that bold is synthesised and the design is built on it. A real 700 file changes the type — tried once, reverted.
- Both faces keep next/font's default `adjustFontFallback` (`size-adjust` metrics, holds CLS down), which only works while every rendered character exists in the font. The CTA arrow was `↓` (U+2193), absent from Roboto Mono, and the Arial fallback redrew it — it's a lucide `ArrowDown` now. Check the cmap before adding non-ASCII to Roboto Mono text.

## Before pushing

Bun installs and runs scripts; Next, Vitest and Playwright still run on Node. Use `bun run test`, never `bun test`: that starts Bun's own test runner.

`bun install && bun run build`, plus `bun run test`, `bun run lint`, `bun run format:check`. CI runs all five. Prettier config is `.prettierrc.json` (single quotes, semicolons); `bun run format` fixes.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
