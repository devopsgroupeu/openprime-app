# DESIGN.md - frontend design guide for agents (`openprime-app`)

Read this before you add or change any page, component, dialog, menu or string. It says how the UI
looks and behaves today, so new work matches it. The UI was aligned to the openprime-ai web app
(same shell, tokens and shadcn components) in November 2026.

## 1. Purpose, how to use this file, precedence

- Every class, token value, size and prop below is copied from the file named next to it; open that
  file before you build. Paths are relative to the repo root (`@/` is `src/`); short component paths
  such as `ui/button.jsx` are relative to `src/components/`.
- Find your surface in section 4 (layout) or 6 (patterns), reuse the component of section 5, check
  copy against section 7, then run sections 8 and 11.
- What to build: decisions D-1 to D-15 (section 2) are binding; do not reopen them in a feature.
- How it is built: the code wins. If this file and the code disagree, follow the code and fix this
  file in the same change. If the code contradicts a decision, follow the code and report it
  (section 10); never "fix" it on the side.
- If nothing here or in the code answers your question, stop and ask. Never invent a token, size,
  component, icon set or pattern.

## 2. Principles

Users are engineers setting up AWS infrastructure. The UI must feel calm, dense and obvious.

1. One next step per region: `--primary` marks only the forward action (primary button, sendable
   Send, a switch that is on, the selected radio card, the current wizard step).
2. Same anatomy everywhere: one shell, page header, card, row group, dialog, menu and empty state.
3. Dense but calm: 13 px text, 32 px controls, 28 px nav rows, hairline rings, motion only for state.
4. Honest states: a status is the last job's outcome; what is not built or not used yet says so.
5. Never a dead end: every empty, filtered or failed state has one recovery action; errors keep the
   server's message and its Error ID.
6. Technical values (ids, regions, prefixes, URLs) are visible but secondary: `font-mono text-xs`,
   with a copy button where people need them.

| Id   | Decision (do not reopen)                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1  | Every signed-in screen is a page of the one shell (`AppLayout`: sidebar, top bar, content area). Only the content area changes; the wizard, the catalog wait, Not found and a page crash render inside it. Only the screens before sign-in are full screen (`FullScreenState`).                                                                                                                                                                                      |
| D-2  | The sidebar is always there, a neutral grey from the page ramp (`--sidebar`), never a brand tint. Users may hide it (offcanvas, Cmd/Ctrl+B); below md it is a Sheet. While hidden, the top bar shows "Show sidebar" and "New environment".                                                                                                                                                                                                                           |
| D-3  | The wizard is a normal shell page (`/environments/create`, `/environments/:id/edit`) with no top bar of its own: draft status, Start over, Aura and Cancel go into the shell top bar through `TopBarActions`.                                                                                                                                                                                                                                                        |
| D-4  | The cover gradient (`CoverGradient`) is the only decorative gradient: environment cards and the detail header, picked from the environment id, decorative only. Its round provider avatar is 40 px so the AWS wordmark stays legible.                                                                                                                                                                                                                                |
| D-5  | Logos are official files, never recolored: chart and git logos only through `LogoTile` on the white `--logo-tile`, AWS services through `ServiceIcon`, providers through `ProviderIcon`. Sources and terms: `public/assets/chart-logos/README.md`.                                                                                                                                                                                                                   |
| D-6  | Aura is shown with the OpenPrime AI mark (`AuraMark`), the brand file unchanged, animated only while Aura answers. No filled teal Aura surface, no white mark.                                                                                                                                                                                                                                                                                                       |
| D-7  | The backend contract is fixed: UI work adds no endpoint and no payload field. UX additions (search, filters, sort, detail tabs, palette, copy buttons, type-to-confirm, unsaved guard) are frontend-only.                                                                                                                                                                                                                                                            |
| D-8  | Helm custom values are not kept, as on main: the values dialog checks the YAML and marks the chart `customValues: true`; the text is never sent or saved (D-7), and create and save drop a `values` text an earlier client stored. Generated repositories use the chart defaults; the Helm step and the dialog say so.                                                                                                                                               |
| D-9  | Roadmap items are disabled cards with a "Roadmap" badge, never working controls: the Azure, Google Cloud and On-premises provider cards and the eight industry and compliance presets.                                                                                                                                                                                                                                                                               |
| D-10 | A status is the outcome of the last job: Ready, Failed, Not generated, Processing (`statusDisplay`). OpenPrime generates code and never deploys: no "Running" or "Deployed".                                                                                                                                                                                                                                                                                         |
| D-11 | One job at a time per environment page (generate, push or the ZIP download); Push asks first; a failure shows in the inline job Callout with Try again, never also in a toast. The primary button is "Generate repository" for Not generated and Failed, "Edit" otherwise.                                                                                                                                                                                           |
| D-12 | Deleting an environment is type-to-confirm and says what is not touched (AWS resources, the state bucket, code already pushed).                                                                                                                                                                                                                                                                                                                                      |
| D-13 | Create and Save are allowed with incomplete delivery, as on main; Review says what stays unavailable. Only the name, resource prefix, provider, region and an invalid domain block Basics. A git or state-backend section switched on with an empty required field is a delivery gap: Review warns, it never blocks. Edit mode locks the name and resource prefix; an existing state bucket shows read-only, and Change offers another existing bucket or a new one. |
| D-14 | Breadcrumbs only from depth 2 (detail, wizard); list and settings pages have none; below sm the first crumb is dropped.                                                                                                                                                                                                                                                                                                                                              |
| D-15 | No illustrations in empty states, no emoji anywhere in the UI.                                                                                                                                                                                                                                                                                                                                                                                                       |

## 3. Tokens

### 3.1 Token files

| File                       | Holds                                                                                                                                                    | Rule                                                                                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/styles/fonts.css`     | Inter and JetBrains Mono `@font-face` (latin, latin-ext) from `@fontsource-variable`                                                                     | Self-hosted: the production CSP allows `font-src 'self' data:`. Never import a font CDN.                                                                                                                                 |
| `src/index.css`            | Tailwind layers, colors (`:root`, `.dark`), radius, shadows, tracking, base layer, scrollbars, reduced motion                                            | Keep token names stable; `src/styles/__tests__/tokens-contrast.test.js` asserts the AA pairs.                                                                                                                            |
| `src/styles/motion.css`    | `--dur-fast` 120 ms, `--dur-base` 180 ms, `--dur-slow` 240 ms, `--ease-out`, `--ease-in`, entrance and stagger, overlay timings by `data-slot`           | New motion tokens go here.                                                                                                                                                                                               |
| `src/styles/ui-tokens.css` | Warning and info, `text-sm` remap (13 px), `text-md` (14 px), content widths, `--logo-tile`, ring and button shadows, chat type scope, `.cover-gradient` | An isolated Tailwind root that emits only the utilities in its `@source inline(...)` lines (`text-md` with `sm:` `md:` `lg:` `max-md:` `max-sm:`; warning and info at `/5` to `/80`). Add a missing variant there first. |
| `src/lib/utils.js`         | `cn()` (tailwind-merge knows `text-md`), `TOUCH_HIT`                                                                                                     | Always merge classes with `cn()`.                                                                                                                                                                                        |

Import order is fixed in `src/index.jsx`: fonts, index, motion, ui-tokens (last). Non-scale values
are variables, never literals: `max-w-(--content-settings)`, `max-w-(--content-detail)`,
`sm:max-w-(--palette-width)`, `shadow-(--shadow-ring-xs)`, `bg-(--logo-tile)`. `--chart-1` to
`--chart-5` and `--table-max-height` are defined but unused (no charts, no tables).

### 3.2 Color roles

One cool neutral ramp (OKLCH hue 264); elevation background < card < popover < accent (hover).

| Token                               | Light                                              | Dark                                               | Use                                                   |
| ----------------------------------- | -------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------- |
| `--background`                      | `oklch(0.982 0.002 264)`                           | `oklch(0.215 0.005 264)`                           | Page canvas                                           |
| `--card`                            | #ffffff                                            | `oklch(0.26 0.005 264)`                            | Cards, dialogs, sheets, row groups                    |
| `--popover`                         | #ffffff                                            | `oklch(0.285 0.005 264)`                           | Menus, select lists, popovers, toasts, Aura window    |
| `--secondary`                       | `oklch(0.962 0.003 264)`                           | `oklch(0.305 0.005 264)`                           | Secondary buttons, select triggers, active filter tab |
| `--muted`                           | `oklch(0.962 0.003 264)`                           | `oklch(0.3 0.005 264)`                             | Tiles, skeletons, tags, previews, code blocks         |
| `--accent`                          | `oklch(0.945 0.004 264)`                           | `oklch(0.345 0.006 264)`                           | Hover and highlighted rows                            |
| `--border` / `--input`              | `oklch(0.912 0.005 264)` / `oklch(0.64 0.008 264)` | `oklch(0.335 0.006 264)` / `oklch(0.57 0.008 264)` | Hairlines / field boundary (>= 3:1), dashed boxes     |
| `--foreground`                      | `oklch(0.215 0.006 264)`                           | `oklch(0.945 0.003 264)`                           | Text, also on every tint                              |
| `--muted-foreground`                | `oklch(0.51 0.008 264)`                            | `oklch(0.73 0.006 264)`                            | Descriptions, meta, placeholders                      |
| `--primary` / `--ring`              | #1e7366                                            | #35b0a0                                            | Forward action, focus; foreground #ffffff / #04312c   |
| `--destructive`                     | #dc2626                                            | #f87171                                            | Destructive; foreground #ffffff / #f8fafc             |
| `--warning` / `--info`              | `oklch(0.52 0.125 60)` / `oklch(0.51 0.2 268)`     | `oklch(0.85 0.135 82)` / `oklch(0.7 0.17 265)`     | Amber / blue-indigo                                   |
| `--sidebar` / `-accent` / `-border` | `oklch(0.945 0.003 264)` / L `0.88` / L `0.912`    | `oklch(0.24 0.005 264)` / L `0.32` / L `0.28`      | Sidebar surface / hover and active row / separators   |
| `--sidebar-foreground` / `-ring`    | `--foreground` / #1e7366                           | `--foreground` / #35b0a0                           | Rows at `/80`, labels at `/70`; sidebar focus         |
| `--logo-tile`                       | `oklch(1 0 0)`                                     | `oklch(1 0 0)`                                     | Logo tiles, white in both themes                      |
| `--provider-{aws,azure,gcp}`        | #d97706 / #0078d4 / #1e8e3e                        | same                                               | Region map dots when environments span providers      |

Recipes: hover `bg-accent` (cards `hover:bg-accent/40`, rows `hover:bg-muted/40`); quiet fills
`bg-muted`, `bg-muted/30` (open rows), `bg-muted/40` (code), `bg-muted/60` (previews); success
`bg-primary/10 text-primary`; warning `bg-warning/10` with a `text-warning` icon; info
`bg-info/10 ring-info/20` with a `text-info` icon; destructive `bg-destructive/10` with a
`text-destructive` icon; scrim `bg-black/15 dark:bg-black/60` (overlays only); inverted
`bg-foreground text-background` (tooltips only). On every tint the text stays `text-foreground`: red
text on a red tint fails AA (`src/styles/__tests__/destructive-tint-labels.test.jsx`).

Never: hex or `rgb()`, raw palette classes (`bg-red-500`), `text-white`, `bg-black` without opacity,
`text-[13px]`, `transition-all`, inline `style={{ color }}`. Color never carries meaning alone.

### 3.3 Typography

Inter (`font-sans`) for UI, JetBrains Mono (`font-mono`) for ids, regions, URLs, YAML and JSON.

| Role                                                                       | Classes                                                           |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| UI body: buttons, inputs, menu items, nav rows, row titles                 | `text-sm` (13 / 18 px)                                            |
| Meta, badges, tooltips, row and card descriptions, stat labels (the floor) | `text-xs` (12 / 16 px)                                            |
| Card titles, route tabs, Helm category names, empty-state titles           | `text-md` (14 / 20 px)                                            |
| Dialog title, section H2 (`SettingsSection`)                               | `text-base font-medium`                                           |
| Stat value / page H1                                                       | `text-lg font-semibold tabular-nums` / `text-xl font-semibold`    |
| The Get started hero number ("2 / 5", 6.4a), the only larger size          | `text-3xl leading-none font-semibold tabular-nums`                |
| Aura messages                                                              | `text-sm` inside `[data-slot="chat-thread"]`, remapped to 14 / 24 |
| Inputs below md (no iOS zoom)                                              | `text-base md:text-sm` (Aura composer `md:text-md`)               |

`font-medium` for buttons, labels and titles, `font-semibold` for H1, card names, stat values and
the Aura greeting's "Hi, I'm Aura".
Sentence case, no uppercase labels, `tabular-nums` for counts, times and step numbers.

### 3.4 Spacing and sizes

Base 4 px. Touch: `max-md:min-h-11` on text controls, `TOUCH_HIT` (44 px invisible hit area) on icon
buttons, switches, checkboxes, radios and tab triggers.

| Element                                    | Classes                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| Button default / sm / lg / xs              | `h-8 px-2.5` / `h-7 px-2` / `h-9 px-3.5` / `h-6 px-1.5`                              |
| Icon button `icon` / `-sm` / `-xs` / `-lg` | `size-8` / `size-7` / `size-6` / `size-9`                                            |
| Input, select trigger, native select       | `h-8 px-2.5` (`size="sm"`: `h-7`); textarea `min-h-24 px-2.5 py-2`                   |
| Menu, select, command item                 | `min-h-7.5 px-2 py-1.5 gap-2`; palette items `h-10`                                  |
| Filter tab / tab track / route tab         | `h-7 px-2.5` / `h-8 p-0.5` / `h-11 px-3 lg:h-13`                                     |
| Sidebar / rows / top bar                   | `15rem` (`18rem` mobile Sheet) / `h-7 gap-1.5 px-1.5`, groups `pt-2.5` / `h-13 px-2` |
| Card body, settings row / stat card        | `p-3.5` / `p-2.5`                                                                    |
| List rows / detail rows / dialog           | `px-3.5 py-3 gap-3` / `px-3.5 py-2.5` / `p-4 gap-4`                                  |
| Page stack / sections / heading to body    | `gap-6` / `gap-8` / `gap-3`                                                          |

### 3.5 Radii

`--radius` 0.5rem: `rounded-sm` 4, `-md` 6, `-lg` 8, `-xl` 12, `-2xl` 16.

| Radius         | Elements                                                                                                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rounded-sm`   | Kbd, checkbox, `xs` icon and logo tiles                                                                                                                                             |
| `rounded-md`   | Menu, select and command items, `sm` / `xs` / `icon-sm` / `icon-xs` buttons, tooltips, skeleton bars, tab triggers, tag badges                                                      |
| `rounded-lg`   | Default buttons, inputs, select triggers, menus, cards, stat cards, callouts, filter tabs, toasts, nav rows, radio and template cards, code blocks, the setup guide's sidebar card  |
| `rounded-xl`   | Dialogs, popovers, hover cards, the guide's highlight card, row groups, empty boxes and their 44 px tile, SaveBar, detail cover band, Aura window and greeting, user message bubble |
| `rounded-2xl`  | Aura composer                                                                                                                                                                       |
| `rounded-full` | Badges, switches, avatars, Aura launcher and greeting Dismiss, Send and Stop, suggested prompts, stepper markers, the provider avatar on a cover                                    |

### 3.6 Elevation, borders, z-index

| Element                                                                                | Classes                                                                          |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Resource card, stat card, logo tile                                                    | `shadow-(--shadow-ring-xs)`; card hover `bg-accent/40 shadow-(--shadow-ring-sm)` |
| Row group (settings rows, detail list, service and chart lists)                        | `rounded-xl bg-card ring-1 ring-border ring-inset divide-y divide-border`        |
| Radio, checkbox and template cards                                                     | `rounded-lg border bg-card`                                                      |
| Primary / secondary button, select trigger                                             | `shadow-(--shadow-button-primary)` / `shadow-(--shadow-button-secondary)`        |
| Menus, select lists, popovers, hover cards, toasts, Aura launcher, greeting and window | `border shadow-lg`                                                               |
| Dialogs, sheets, SaveBar / tooltips                                                    | `border shadow-xl` / `shadow-sm`                                                 |

No side-stripe borders, glows or nested cards; the one halo is the setup guide's ring (6.4a): the
passive ring's `shadow-[0_0_0_4px] shadow-primary/20`, the tour ring's 30 % glow and the dim around
it (`guide-dim`; the glow alone once its point is done). Z-index: `z-70` toasts, `z-[66]` / `z-[65]` the setup guide's highlight card /
ring and its click catcher (above dialogs, so the ring can mark a part of the AWS dialog, 6.4a),
`z-50` portalled overlays (dialogs, sheets, menus, popovers) and the skip link, `z-40`
floating Aura (under every overlay), `z-20` SaveBar, `z-10` card actions and controls above a
stretched link. Do not add layers.

### 3.7 Focus (MUST)

| Control                                                        | Classes                                                                                        |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Inputs, textareas, selects, checkboxes, radios, input groups   | `focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50`                    |
| Buttons, filter tabs, tab triggers                             | `focus-visible:ring-2 focus-visible:ring-ring`                                                 |
| Rows and full-width triggers (route tabs, collapsibles, steps) | `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset`                        |
| Cards (stretched link)                                         | `has-[a[data-stretched]:focus-visible]:ring-2 has-[a[data-stretched]:focus-visible]:ring-ring` |
| Switch, radio, checkbox and template cards                     | `ring-2 ring-ring ring-offset-2 ring-offset-background` (offset tells focus from selection)    |
| Sidebar controls / Aura composer                               | `focus-visible:ring-sidebar-ring` / `focus-within:border-ring`, no glow                        |
| Invalid                                                        | `aria-invalid:border-destructive aria-invalid:ring-destructive/20` plus visible error text     |

Never `outline-none` without one of these. Menu items focus as `focus:bg-accent`. A heading focused
by script (the wizard step h1, `PageHeader headingRef`) is `outline-none` and announced.

### 3.8 Motion

| What                                       | How                                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Hover, press, color                        | `transition-[color,background-color,...] duration-(--dur-fast)`, properties named; primary `hover:brightness-110`  |
| Menu, select, tooltip, popover, hover card | Fade + small translate, enter `--dur-fast`, exit 90 ms; tooltips from scale 0.96                                   |
| Dialog, alert dialog / sheet               | Fade + scale 0.98, `--dur-base`, exit 135 ms / slide, `--dur-slow`, exit 180 ms                                    |
| Sidebar, chevrons                          | `duration-(--dur-slow) ease-(--ease-out)`; chevrons `transition-transform duration-(--dur-fast)`, `rotate-90` open |
| Entrance                                   | `motion-enter` (PageShell, ResourceCard, SaveBar, toasts); grids `motion-stagger` (30 ms steps, max 150 ms)        |
| Loading                                    | `animate-pulse` skeletons, `Spinner`, Aura's animated mark                                                         |

Only transform, opacity and filter animate (color and box-shadow on hover); nothing over 240 ms but
spinners and loops (skeleton pulse, the setup guide's passive `guide-pulse` glow, 1.6 s; its tour
ring is still); no JS animation library. Under `prefers-reduced-motion`, `src/index.css` clamps
animations and transitions to 0.01 ms, overlays keep a `--dur-fast` fade, spinners turn, `AuraMark`
is static, the guide's pulse stops and its static ring stays.

### 3.9 Dark mode

`ThemeContext` (`src/contexts/ThemeContext.jsx`) sets `.dark` on `<html>`: the stored choice
(`openprime-theme-v2`) wins, else the OS setting at load; users switch in the user menu (Theme) or the
palette ("Toggle theme"). `dark:` utilities are token based only (`dark:bg-input/10`,
`dark:bg-black/60`). The dark destructive button is a tint
(`dark:border dark:border-destructive/60 dark:bg-destructive/15`); the sidebar turns charcoal (above
the page, below the card) with the white-wordmark logo, the logo tile stays white, and
`.cover-gradient` gets a 22 % page-color veil.

## 4. Layout

### 4.1 Shell (`src/components/layout/`)

| Part              | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame             | `AppLayout.jsx`: `SidebarProvider className="h-dvh"`, sidebar, `SidebarInset` (the `<main id="main">`) with the top bar and the one scroller; the viewport never scrolls, a new route starts at the top. Content gets `pb-16` (room for the Aura launcher) except under a SaveBar and in the wizard (`h-full`).                                                                                                                                                                                                                                                                                                                                                              |
| Sidebar           | `AppSidebar.jsx`: logo (home), Search (palette), Hide sidebar; then "New environment" (active on create) and "Environments" (list, detail, edit); at the bottom the setup guide's card (6.4a) above the user menu. On `/settings/*` it swaps to "Back to app" + "Personal" with the `SETTINGS_TABS`. Never a second nav column in the content.                                                                                                                                                                                                                                                                                                                               |
| Rows              | `ROW` = `h-7 gap-1.5 rounded-lg px-1.5 text-sidebar-foreground/80`, `LABEL` = `h-6 px-1.5 text-xs font-normal text-sidebar-foreground/70`; active rows carry `aria-current="page"`. Any navigation closes the mobile Sheet.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Nav registry      | `src/config/nav.js`: `SETTINGS_TABS` (id, label, icon, description) feeds settings, its sidebar and the palette; `wizardRoute(pathname)` tells create from edit. Never hard-code either.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Top bar           | `AppTopBar.jsx`: `h-13 px-2`, hairline only when scrolled (`data-scrolled:border-border`); "Show sidebar", "New environment" and the setup guide's "Get started" while the sidebar is hidden; crumbs from `breadcrumbsFor` (D-14); the `TopBarActions` slot at the right end.                                                                                                                                                                                                                                                                                                                                                                                                |
| Icon buttons      | `IconAction` (`label`, `icon`, `shortcutId`, `to`, `onClick`): ghost `icon-sm`, tooltip below with the label and `ShortcutKeys`, no tooltip below md.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| User menu         | `UserMenu.jsx`, opens upward, `w-60`, non-modal: name and email, Theme (Light, Dark), Settings, Help (Documentation, Keyboard shortcuts), Sign out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Shortcuts         | `src/lib/shortcuts.js`: Cmd/Ctrl+K palette, Cmd/Ctrl+B sidebar, Cmd/Ctrl+/ shortcuts dialog (`KeyboardShortcutsDialog.jsx`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Waits and crashes | While the catalog loads, the list and detail pages show their loading state, the wizard `WizardPageSkeleton`; other pages do not wait. `ErrorBoundary resetKey={pathname} fallback={PageCrash}` keeps the shell when a page crashes; a route change clears it. The root boundary in `App.jsx` is full screen.                                                                                                                                                                                                                                                                                                                                                                |
| Floating Aura     | `AuraChatButton hidden={wizard} greet={list}`: on every page but the wizard, where it stays mounted so its conversation survives; `greet` (`/environments` once the list shows its data, `useAuraGreeting`) shows the greeting once per page load (6.4).                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Setup guide       | State in `OnboardingContext` (from `App.jsx`), UI in `onboarding/` (6.4a): `GuideSidebarCard` in the sidebar footer above the user menu, `GuideTopBarButton` in the top bar while the sidebar is hidden (a popover), both listing the steps (`GuideStepList`: hover explains a step, a click shows the way); `GuideHost` in `AppLayout` mounts the highlight and the deploy guide once (step 1 leads to Settings' own AWS dialog). All of it renders nothing without an `OnboardingProvider`, while the environment list failed or after the five steps. The page `/get-started` lists the steps; the Environments page shows the setup panel while there is no environment. |
| Skip link, title  | `SkipLink` ("Skip to content" to `#main`); tab title "<page> - OpenPrime" via `PageHeader` or `useDocumentTitle`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### 4.2 Pages: width, header, list, detail, settings

`PageShell width` (`shared/page-shell.jsx`) renders `motion-enter mx-auto flex w-full flex-col gap-6`;
one per page, and no page sets its own `max-w`.

| `width`          | Max width                      | Gutters                            | Use for                                                |
| ---------------- | ------------------------------ | ---------------------------------- | ------------------------------------------------------ |
| `wide` (default) | none                           | `px-4 pt-6 pb-16 md:px-8 md:pt-12` | Environments list                                      |
| `detail`         | `--content-detail` 52rem       | list gutters                       | Environment detail, Get started, Not found, page crash |
| `settings`       | `--content-settings` 53.125rem | `px-4 py-6 md:px-8 md:py-8`        | Settings pages, the wizard's step column               |

- Header: `PageHeader` (`shared/page-header.jsx`; `title`, `description`, `status`, `actions`, `menu`,
  `icon`, `tile`, `documentTitle`, `headingRef`) is the only h1: `text-xl font-semibold text-balance`,
  a one-line `max-w-2xl text-sm text-muted-foreground` description, `status` beside the title,
  `actions` (at most one primary) then `menu` on the right, wrapping under the title below sm. List
  and settings pages show no tile; the detail page has its cover band above the header.
- List (environments): `PageHeader` (primary "New environment" once there are environments) >
  `ErrorState`, or the first-run `EmptyState` (with the setup guide's setup panel under it while
  the guide runs, 6.4a), or the stat
  strip (`grid grid-cols-2 gap-2 sm:gap-4 @[59rem]:grid-cols-4` of compact `StatCard`s in an
  `@container`) > `ListToolbar` > a filtered `EmptyState` or the `ResourceCardGrid`. Loading keeps
  the header and shows `ListPageSkeleton` (5.9). There are no data tables.
- Detail (`width="detail"`): `EnvironmentCover` (`h-20 rounded-xl sm:h-24`) > `PageHeader` (name,
  `StatusBadge`, facts divided by hairlines) > `JobCallout` > route tabs > `SettingsSection`s holding
  a `DetailList` or a row list. Route tabs are links in a `<nav>` labelled "Environment sections",
  the tab in `?tab=` (Overview is the bare URL):
  `h-11 border-b-2 border-transparent px-3 text-md font-medium text-muted-foreground lg:h-13`,
  current `border-foreground text-foreground` with `aria-current="page"`, count `text-xs tabular-nums`.
  Owned resources get a page, never a modal.
- Get started (`/get-started`, `GetStartedPage.jsx`, 6.4a): depth 1, no breadcrumb; the setup
  guide's steps as a page, reached from the guide's "View all steps".
- Settings (`/settings/:tab`; `/settings` and unknown tabs go to `/settings/account`):
  `PageShell width="settings" className="grow"` > `PageHeader` (label and description from
  `SETTINGS_TABS`) > `Separator` > a `gap-8` stack of `SettingsSection`s > `SaveBar`.

### 4.3 Wizard (`src/components/WizardPage.jsx`)

It fills the content area with `@container/wizard flex h-full min-h-0 border-t`; each column scrolls
on its own.

| Column  | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stepper | `wizard-page/WizardStepSidebar.jsx`: `w-60 border-r`, from a 56rem content area (`@4xl/wizard:block`). Marker `size-6 rounded-full`: done `bg-primary/10 text-primary` + check, current `ring-2 ring-primary`, else `ring-1 ring-border`; Basics with errors reads "Needs attention" (`text-destructive`). Earlier and done steps are buttons, the current one has `aria-current="step"`, no jump to an unvisited step. Without it, `WizardStepProgress` shows "Step N of M" and a track. |
| Form    | `PageShell width="settings"` keyed per step, `PageHeader` with the step title and summary (`wizard-page/stepDefs.js`), focused on every step change; then the step.                                                                                                                                                                                                                                                                                                                       |
| Footer  | `wizard-page/WizardFooter.jsx`: `border-t bg-background`, inner `max-w-(--content-settings)`: secondary "Back", "Step N of M" (next to the stepper), primary "Continue", last "Create environment" or "Save changes". A click within 400 ms of Continue never submits.                                                                                                                                                                                                                    |
| Aura    | An `aside` with `w-80 border-l bg-card` from 2xl while open (`localStorage` `op-wizard-aura-open`); below 2xl a right Sheet (`w-full p-0 sm:max-w-md`).                                                                                                                                                                                                                                                                                                                                   |
| Top bar | `wizard-page/WizardActions.jsx` in `TopBarActions`: "Draft saved HH:MM" or "Draft restored" (from md), ghost sm "Start over", "Aura" (a toggle with `aria-pressed` at 2xl, the Sheet trigger below), ghost sm "Cancel".                                                                                                                                                                                                                                                                   |

Steps: Basics, Services, Helm charts (only while a Kubernetes service is enabled), Review. Edit mode
opens on Services with Basics done; its Review line reads "Check and save".

### 4.4 Responsive

Breakpoints `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536; check 390, 768, 1280 and 1536 px,
sidebar shown and hidden; no horizontal page scroll. Below md: sidebar Sheet, 44 px targets,
hover-only actions visible (`max-md:opacity-100 pointer-coarse:opacity-100`), tooltips hidden on
coarse pointers. Below lg: the detail header keeps only the primary and the menu (`max-lg:hidden` on
buttons, `className: "lg:hidden"` on menu actions). Below sm: first crumb dropped, stat cards compact,
toasts from the top, floating Aura full screen. Containers: the wizard stepper from `@4xl/wizard`,
detail rows put the label beside the value from `@md`.

## 5. Components

Primitives in `ui/`, building blocks in `shared/`. Search before you create. Every control needs
default, hover, focus-visible, active, disabled, pending and error states where they apply.

### 5.1 Buttons (`ui/button.jsx`)

Base `rounded-lg text-sm font-medium gap-1.5`, icons `size-4`, `disabled:opacity-50`.

| `variant`     | Look                                                                                       | Use                                              |
| ------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `default`     | `bg-primary text-primary-foreground shadow-(--shadow-button-primary) hover:brightness-110` | The one forward action of a region               |
| `secondary`   | `bg-secondary shadow-(--shadow-button-secondary) hover:bg-accent`                          | Other actions, Back, Try again, empty-state CTAs |
| `ghost`       | `text-foreground/80 hover:bg-accent`                                                       | Cancel, Discard, icon buttons, quiet actions     |
| `destructive` | `bg-destructive text-destructive-foreground`, in dark a tint with a border                 | The confirm of a destructive dialog              |
| `link`        | `text-foreground/80 underline underline-offset-2`                                          | Inline links                                     |
| `outline`     | Same as secondary                                                                          | Compatibility only, not in new code              |

Sizes `default` h-8, `sm` h-7, `lg` h-9, `xs` h-6, `icon` size-8, `icon-sm` size-7, `icon-xs` size-6,
`icon-lg` size-9. Icon-only buttons need `aria-label` and a Tooltip. Pending: `<Spinner aria-hidden />`
before the label ("Generating..."), plus `disabled`. A link that looks like a button is
`<Button asChild><Link /></Button>`. The danger-zone button is ghost `lg` with
`bg-destructive/10 text-foreground hover:bg-destructive/15 [&_svg]:text-destructive`.

### 5.2 Inputs, selects, search

- `Input` (`ui/input.jsx`): `h-8 rounded-lg border border-input bg-transparent px-2.5 text-base md:text-sm dark:bg-input/10`.
  `Textarea`: `min-h-24 field-sizing-content`; code editors add `font-mono md:text-xs`. `InputGroup`
  (`ui/input-group.jsx`) holds leading icons, logos and inline buttons.
- `SearchField` (`shared/list-toolbar.jsx`): leading `Search`, `aria-label` = placeholder, a "Clear
  search" `X` while it has a value, `sm:w-72`. Never build another search input.
- `Select` (`ui/select.jsx`) for a choice in a toolbar (the environments sort): trigger
  `h-8 rounded-lg bg-secondary px-2.5 shadow-(--shadow-button-secondary)`, `w-fit`, items
  `min-h-7.5 rounded-md` with a trailing check. `NativeSelect` (`ui/native-select.jsx`) in forms,
  settings rows and catalog fields: `h-8 rounded-lg border border-input px-2.5 pr-9`.

### 5.3 Menus (`ui/dropdown-menu.jsx`, `shared/resource-actions-menu.jsx`)

Panel `min-w-48 rounded-lg border bg-popover p-1 shadow-lg`; items
`min-h-7.5 rounded-md px-2 py-1.5 text-sm focus:bg-accent`, icons `size-4 text-muted-foreground`;
separator `-mx-1 my-1 h-px bg-border`; a destructive item is `variant="destructive"`, last, after a
separator. The `...` menu of a card, row or header is `ResourceActionsMenu`: ghost `icon-sm`
`MoreHorizontal`, tooltip "More actions", `label` names the object ("More actions for demo-prod").
An action has `label`, `icon`, `onSelect`, `disabled`, `destructive`, `hint` and `className`:
destructive ones sort last, `hint` says why a disabled item is off, `className` (`lg:hidden`) moves
header buttons into the menu on small screens.

### 5.4 Dialogs, alert dialogs, sheets

- `Dialog` (`ui/dialog.jsx`) for short forms (credentials, rotate SSH key), the Helm values editor,
  Aura per service and the shortcuts list. Overlay `bg-black/15 dark:bg-black/60`; content
  `rounded-xl border bg-card p-4 gap-4 shadow-xl`; close `size-7 rounded-md` at `top-3 right-3`;
  title `text-base font-medium`; description `text-sm text-muted-foreground`; footer
  `flex flex-col-reverse gap-2 sm:flex-row sm:justify-end`, ghost "Cancel" then the primary verb.
  Field labels inside are `text-xs`. Width only through `size`: `sm` `sm:max-w-md`, `md` `sm:max-w-lg`
  (default), `lg` `sm:max-w-2xl`, `xl` `sm:max-w-4xl` (the palette keeps `--palette-width`).
- `AlertDialog` (`ui/alert-dialog.jsx`, `sm:max-w-md`, ghost Cancel) for confirms and leave guards:
  the title names the object or asks the question ("Push to <repo> (<branch>)?"), then one sentence.
- `ConfirmDestructiveDialog` (`shared/confirm-destructive-dialog.jsx`; `title`, `description`,
  `confirmLabel`, `typeToConfirm`, `onConfirm`, `children`) stays open and disabled with a spinner
  while `onConfirm` runs, submits on Enter, asks "Type <name> to confirm" with `typeToConfirm`, and
  puts `children` above the input. `modals/ConfirmDeleteModal.jsx` wraps it for environments and
  credentials.
- `Sheet` (`ui/sheet.jsx`): `bg-card shadow-xl`, right `w-3/4 border-l sm:max-w-sm` (call sites widen
  it); the wizard Aura and the mobile sidebar.
- `Popover` (`ui/popover.jsx`, Radix, non-modal): `z-50 w-72 rounded-xl border bg-popover p-4
shadow-lg`, the menus' motion. Only the setup guide's top bar entry uses it (its step list,
  6.4a); it names itself with `aria-labelledby`. Not for menus (5.3) or tooltips (5.5). Every
  overlay returns focus to its opener (`src/lib/focus-return.js`).
- `HoverCard` (`ui/hover-card.jsx`, Radix): the popover's surface and motion
  (`z-50 w-64 rounded-xl border bg-popover p-4 shadow-lg`), opened by hover and keyboard focus
  with a delay and closing 300 ms after the pointer leaves (Radix has no grace area). Read only:
  nothing to click inside, and what it says is also the trigger's `aria-describedby`. Only the setup guide's step explanations use it (6.4a).

### 5.5 Tooltips, Kbd, tabs, filter tabs

- `TooltipContent` (`ui/tooltip.jsx`):
  `rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-sm max-w-64`, no
  arrow, `pointer-coarse:hidden`. They open at once: the app's only `TooltipProvider` is the one in
  `SidebarProvider` (`ui/sidebar.jsx`, `delayDuration={0}`); do not add another. Only on icon-only
  controls, truncated text and disabled controls
  that need a reason; never the only place of information. `HelpTooltip` (`shared/settings.jsx`)
  explains a term with a `size-3.5` `CircleQuestionMark`.
- `Kbd` (`ui/kbd.jsx`, `h-5 rounded-sm bg-muted px-1 text-xs`) only in tooltips (`ShortcutKeys`) and
  the shortcuts dialog; labels are ASCII ("Cmd", "Ctrl") from `keyLabels()`.
- List filters (statuses, service categories): `FilterTabs` (`shared/list-toolbar.jsx`),
  `h-7 rounded-lg px-2.5 text-xs font-medium`, inactive `text-muted-foreground`, active
  `bg-secondary text-foreground ring-1 ring-border`, `aria-pressed`, optional count.
- Content inside a section (JSON / YAML, SSH key tabs): `Tabs` (`ui/tabs.jsx`), track
  `h-8 rounded-lg bg-muted p-0.5 ring-1 ring-border`, trigger `px-3 text-xs font-medium`, active
  `bg-background shadow-xs`; `variant="line"` is an underline row. Page sections are route tabs (4.2).

### 5.6 Cards and row groups

- `ResourceCard` (`shared/resource-card.jsx`; `href`, `title`, `description`, `cover`, `badges`,
  `meta`, `actions`, `children`) is the only card: `rounded-lg bg-card shadow-(--shadow-ring-xs)`,
  hover `bg-accent/40 shadow-(--shadow-ring-sm)`, `cover` on top, body `p-3.5 gap-3`, name
  `h2 truncate text-md font-semibold` as a stretched link, description
  `line-clamp-2 text-xs text-muted-foreground`, `meta` in `text-xs` divided by `divide-x divide-border`.
  `actions` sit top-right on a `bg-card` pill, fade in on hover and focus, and stay visible on touch
  and while their menu is open. `ResourceCardGrid`:
  `motion-stagger grid grid-cols-[repeat(auto-fill,minmax(min(18rem,100%),1fr))] gap-4`. Controls
  inside a card sit above the link (`relative z-10`), never with `stopPropagation`.
- `StatCard` (`shared/settings.jsx`; `label`, `value`, `hint`, `compact`, `children`):
  `rounded-lg bg-card p-2.5 shadow-(--shadow-ring-xs)`, label `text-xs`, value `text-lg font-semibold`,
  then `children`, a small picture (`mt-2.5`); `compact` is one line below sm, without the picture.
- `SettingsSection` (h2 `text-base font-medium`, `description`, `action` beside the heading),
  `SettingsRowGroup`, `SettingsRow` (`title` `text-sm font-medium`, `description` `text-xs`, one
  `control` on the right, stacked below sm; `controlId`, `fullWidth`, `lockedReason`) and
  `SettingToggleRow`.
- `DetailList`, `DetailRow`, `Mono`, `NotConfigured` (`environment-detail/DetailList.jsx`):
  read-only facts, label `text-xs text-muted-foreground @md:w-44 @md:text-sm`, value `text-sm`, copy
  and open `actions` at the end; `NotConfigured` = "Not configured" + a ghost xs "Configure" link.
- Expandable rows (services, charts): `Collapsible` with a full-row trigger (`hover:bg-muted/40`,
  inset ring), chevron `rotate-90` when open, content `border-t bg-muted/30 px-3.5 py-3`.

### 5.7 Badges and status

`Badge` (`ui/badge.jsx`): `h-5 rounded-full px-1.5 gap-1 text-xs font-medium`, icons `size-3.5`.

| Variant     | Look                                                         | Use                                                       |
| ----------- | ------------------------------------------------------------ | --------------------------------------------------------- |
| `success`   | `bg-primary/10 text-primary`                                 | Ready; Helm category "2 of 4" with a selection            |
| `neutral`   | `bg-muted text-muted-foreground`                             | Processing (`Spinner size-3`), Not generated, Unavailable |
| `attention` | `bg-warning/10 text-foreground [&>svg]:text-warning`         | "Needs VPC", "Needs attention" (`TriangleAlert`)          |
| `error`     | `bg-destructive/10 text-foreground [&>svg]:text-destructive` | Failed                                                    |
| `info`      | `bg-info/10 text-foreground [&>svg]:text-info`               | Unused for now                                            |
| `tag`       | `rounded-md bg-muted font-normal text-muted-foreground`      | "Default", "Roadmap", chart versions (`font-mono`)        |
| `outline`   | `border-border text-foreground`                              | The setup guide's "Step N of 5" in a popover (6.4a)       |

Statuses only through `StatusBadge` (`ui/status-badge.jsx`, drawing `StatusPill` from
`shared/badges.jsx`), driven by `getEffectiveStatus()` and `statusDisplay()`
(`src/utils/environmentStats.js`): `succeeded` and `running` read Ready (success, `CircleCheck`),
`failed` and `error` Failed (error, `CircleAlert`), `pending` Not generated, `deploying` Processing
(spinner), `stopped` and `destroyed` neutral. `deploying` wins, else the newest job (by `last_*_at`),
else `status`.

### 5.8 Callouts and toasts

- `Callout` (`shared/callout.jsx`; `variant`, `title`, `icon`, `action`, `announce`):
  `flex items-start gap-2 rounded-lg px-3 py-2 text-sm text-foreground ring-1 ring-inset`, icon
  `size-4`, bold `title` first, `action` on the right. `info` (default, `bg-info/10 ring-info/20`):
  notes, the running job with `icon={Spinner}`. `warning` (`bg-warning/10 ring-warning/30`):
  incomplete delivery, a credential in use. `neutral` (`bg-muted ring-border`): tips. `error`
  (`bg-destructive/10 ring-destructive/20`): `role="alert"` unless `announce={false}` (a failure
  already there when the view opens).
- Toasts (`src/contexts/ToastContext.jsx`): `useToast()` gives `success`, `error`, `warning` and
  `info(message, { title, action, duration })`. Look `rounded-lg border bg-popover p-4 text-sm shadow-lg`,
  icons `CircleCheck` `text-primary`, `CircleAlert` `text-destructive`, `TriangleAlert`
  `text-warning`, `Info` `text-info`, an optional secondary xs action. A polite region bottom-right
  above the Aura launcher, from the top below sm, left of the wizard Aura column at 2xl. 5 s (10 s
  with an action), held on hover or focus; an identical toast refreshes instead of stacking. Toast
  only out-of-view outcomes and failures that have no inline surface.

### 5.9 States and skeletons (`shared/states.jsx`, `shared/skeletons.jsx`)

| State           | Component                                      | Look and copy                                                                                                                                                                           |
| --------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First-run empty | `EmptyState icon title description action`     | Dashed box `rounded-xl border border-dashed border-input px-6 py-12`, `size-11 rounded-xl bg-muted` tile, title `text-md`, one small action; `children` between the text and the action |
| Filtered empty  | `EmptyState variant="filtered" onClearFilters` | "No results found" / "Try a different keyword or clear the filters." + "Clear filters" (`clearLabel` "Clear search")                                                                    |
| Error           | `ErrorState thing message requestId onRetry`   | "Couldn't load <thing>.", the server message, "Error ID" with copy, secondary sm "Try again"; a polite status                                                                           |
| Not found       | `NotFound thing title`                         | "This environment doesn't exist or you don't have access." / "Page not found" + "Back to environments"                                                                                  |
| Page crash      | `PageCrash` (`ErrorBoundary.jsx`)              | "Something went wrong." / "Reload the page to try again." + "Reload", "Back to environments"                                                                                            |
| Before sign-in  | `FullScreenState logo loading title primary`   | Centered `max-w-100`, OpenPrime symbol: "Redirecting to sign in...", or "Couldn't reach the sign-in service" + "Try again"                                                              |

Skeletons: `ListPageSkeleton`, `DetailPageSkeleton`, `SettingsPageSkeleton tab` and
`WizardPageSkeleton mode` (an edit that loads; the catalog wait on a wizard route), built from
`Skeleton` (`animate-pulse rounded-md bg-muted`, `aria-hidden`).

- A loading page keeps its static header (the list's, a settings tab's) and puts what waits in one
  `role="status" aria-busy="true"` region named for it: "Loading environments", "Loading
  environment", "Loading account", "Loading the wizard", "Loading your setup steps". The region goes
  when the data is there.
- They copy the loaded classes (grids, container switches, `max-sm` compact tiles, `max-md` 44 px
  controls, radii) and fill each text line box with a bar and margins (`my-0.5 h-3` is a 16 px
  `text-xs` line); the region map's block keeps its 2.6 aspect. Header, stat strip, toolbar and the
  first cards or rows do not move when the data arrives.
- The page keeps its `PageShell` and header mounted from loading to loaded, so the entrance does
  not replay and focus stays. The list and the detail page count the catalog wait (4.1) as loading;
  the wizard routes show `WizardPageSkeleton` until it ends. One skeleton, never a spinner first.
- Skeletons do not fade in; under reduced motion the pulse stops (`src/index.css`). Spinners are for
  actions and waits of unknown shape: a pending action is a spinner in its button, the sign-in wait
  a `FullScreenState`, never a page spinner.

### 5.10 Icons, logos, cover gradient

- lucide-react only, sized with `size-*` (never `h-4 w-4`): `size-4` in buttons, menus and nav,
  `size-3.5` in badges and meta, `size-5` in empty tiles. Decorative icons get `aria-hidden`.
- `IconTile` (`shared/icon-tile.jsx`), the one `bg-muted text-muted-foreground` tile: `xs` 16, `sm` 20,
  `menu` 24, `md` 28, `lg` 32, `row` 36, `xl` 40, `2xl` 56. Never hand-roll one.
- `ServiceIcon` (`icons/ServiceIcon.jsx`): official AWS icons for vpc, eks, msk, rds, aurora,
  opensearch, elasticache, ecr, waf, s3, lambda, sqs, sns, cloudfront and route53, else the lucide
  icon of `src/config/serviceIcons.js`; `size-8` in rows, `size-5` on cards. `ProviderIcon`: the official AWS,
  Azure and Google Cloud logos in their own colors (the AWS wordmark white in dark, AWS's reverse
  logo), `Server` for on-premises.
- `LogoTile` (`shared/logo-tile.jsx`) takes `chartLogo(key)`, `chartLogos(keys)` or `gitLogo(url)`
  from `src/config/logos.js`: the file on `bg-(--logo-tile)` at about 70 %,
  `shadow-(--shadow-ring-xs)`; no file or a failed load shows `Package` or `GitBranch` on `bg-muted`.
  Sizes `xs` 16 (git URL field), `sm` 24 (closed categories, git rows), `md` 36 (default: chart rows,
  dialog header, previews), `lg` 48. A new logo needs a file in `public/assets/chart-logos/`, a README
  entry with source and terms, and a key in `logos.js`.
- `AuraMark` (`shared/aura-mark.jsx`, `thinking` animates it) is Aura's only icon: `size-4`, `size-5`
  in headers, `size-6` on the launcher.
- `<CoverGradient id className>` (`shared/cover-gradient.jsx`) hashes the id (FNV-1a) into one of 16
  palettes and 4 layouts (`.cover-gradient[data-gradient][data-layout]`: three OKLCH blobs, grain, a
  dark veil). It is `aria-hidden`: no text or control on it. `EnvironmentCover` (`EnvironmentCard.jsx`)
  adds the provider avatar, an `IconTile size="xl"` with
  `absolute bottom-3 left-3 rounded-full bg-card shadow-(--shadow-ring-sm)`. Card band
  `h-24 sm:h-28`, detail band `h-20 rounded-xl sm:h-24`.

### 5.11 Switches, checkboxes, choice cards

- `Switch`: `h-5 w-9`, thumb `size-3.5`, on `bg-primary`, off `bg-input`; it always has a label or an
  `aria-label` naming what it turns on ("Enable Amazon EKS", "Install Loki"). `Checkbox`:
  `size-4 rounded-sm border-input`, checked `bg-primary`.
- `RadioCardGroup`, `RadioCard`, `CheckboxCard` (`modals/wizard/basic-config/RadioCard.jsx`):
  `rounded-lg border bg-card`, hover `border-ring/60`, selected `border-ring ring-2 ring-ring`, an
  optional `art` band `h-14 bg-muted/60`, then control, title, `badge`, description. Disabled cards
  are `cursor-not-allowed text-muted-foreground`.
- Template cards (`modals/wizard/StarterTemplates.jsx`): one button each, the same card with
  `active:scale-[0.99]`, a `h-24 bg-muted/60` preview of the real icons (a dashed `border-input` frame
  with the network or cluster icon on its corner), name, a count ("2 services") and one line.

### 5.12 Forms, save bar, unsaved guard

- `Field`, `FieldLabel` (`text-sm font-medium`, `text-xs` in dialogs), `FieldDescription`
  (`text-xs text-muted-foreground`) and `FieldError` (`role="alert"`, `text-sm text-destructive`)
  from `ui/field.jsx`. In rows the control goes into `SettingsRow` `control`, wrapped by
  `FieldControl` (`modals/wizard/basic-config/FieldControl.jsx`, `sm:w-72`, the error below) with
  `invalidProps(id, error)` (`aria-invalid`, `aria-describedby` to `<id>-error`).
- Validate on Continue, Save or Create, then focus the first `[aria-invalid="true"]`. Optional fields
  say "(optional)" in the label; required ones carry no mark. Error text is always visible.
- `SaveBar` (`shared/save-bar.jsx`; `dirty`, `saving`, `onSave`, `onDiscard`, `within`, `label`) shows
  only when dirty: `sticky bottom-4 z-20 mx-auto mt-auto max-w-xl rounded-xl border bg-card py-2 pr-2 pl-4 shadow-xl`,
  "Unsaved changes", ghost "Discard", primary "Save" with a spinner; its leave dialog reads "Discard
  unsaved changes?" ("Keep editing" / "Discard changes").
- `useUnsavedGuard(dirty, { within })` returns `{ pending, stay, leave }` for a page's own leave
  dialog. It covers reload, in-app link clicks (not new tabs, downloads, other origins, the same path
  or paths under `within`) and `guardedNavigate(go, to)`, which every programmatic navigation past a
  dirty form or a running job must use.

### 5.13 Copy button, code block, command palette

- `CopyButton` (`shared/copy-button.jsx`; `text`, `label`, `visibleLabel`, `size`): ghost `icon-sm`
  with a tooltip (`icon-xs` inline), or secondary with `visibleLabel`; for 1.5 s a check and
  "Copied", no toast.
- `CodeBlock` (`shared/code-block.jsx`; `lang`, `code`, `copyLabel`): `rounded-lg border bg-muted/40`,
  a bar `h-8 border-b text-xs` with the language in mono and a copy button, `pre`
  `p-3 font-mono text-xs leading-5`.
- `CommandPalette` (`layout/CommandPalette.jsx`): cmdk in a top-anchored Dialog
  (`top-16 md:top-32 max-h-120 sm:max-w-(--palette-width) p-0`), input row `h-14 px-4`, items
  `h-10 rounded-md`. Groups: Quick actions (New environment, Add AWS credentials, Toggle theme), the
  open page's group, Environments (status dot `bg-primary`, `bg-destructive` or `bg-muted-foreground`;
  region in mono), Navigate, Help. Empty: `No results for "<query>".` + "Clear search". Navigation
  goes through `guardedNavigate`. A page adds its group with `usePaletteActions({ heading, actions })`
  (detail: "This environment").

## 6. Patterns

### 6.1 Environments list (`EnvironmentsPage.jsx`, `EnvironmentCard.jsx`)

- Provider filter, only while the environments span two or more providers (`providerFilters`;
  OpenPrime is AWS-only until Azure, Google Cloud or on-prem is enabled in `providersConfig.js`):
  `FilterTabs` "Provider" above the stat strip, "All" + each provider that occurs with its
  `ProviderIcon`, short name and count, kept in `?provider=` (an unknown one resets to All). It
  scopes the whole page: the stat strip, the status tabs and the list. One filter row above the
  charts, not a filter per tile, so the tiles never disagree.
- Stat strip, always (`EnvironmentStatStrip.jsx`): Environments, Services, Regions, Last
  generated (relative or "Never"), four in a row from a 59rem content column (`@[59rem]`, 204 px of
  content per tile; the four-provider region legend needs 198 px on one line), else 2 x 2.
  Each tile has a picture drawn only from the environments (no invented trend), hidden below sm;
  region dots and generate rows name their point in a tooltip:
  - Environments: a row per status that occurs (filter-tab order): the `StatusPill` icon in the
    status color (Not generated `CircleDashed`), label, count and share (from a 12rem tile), over a
    4 px meter of that share. Statuses are few, so the tile keeps its height.
  - Services: every service in use (`servicesInUse`, most used first): `ServiceIcon`, short name
    (`shortServiceName`: VPC, EKS, Lambda), a `bg-chart-1` bar of the environments using it (from
    a 12rem tile) and "used/all", the catalog name in a tooltip. Services of several providers come
    as a list per provider ("Azure services") under its logo and short name, each counted against
    its own provider's environments. Four 20 px rows show (headings count); more scroll inside the
    tile (a focusable "Services in use" region) with a mask fade at the edge that has rows behind
    it, so the tile never grows.
  - Regions: `RegionMap` (`environments/RegionMap.jsx`), an Equal Earth map framed to the regions
    in use (land from `environments/worldLand.js`, generated once from Natural Earth; region
    `city` and `at` in `providersConfig.js` for AWS, Azure and Google Cloud, a test fails without
    them), a `bg-chart-1` dot with a halo that grows with its environments. Names are in the dots'
    tooltips and an sr-only list. Regions of several providers take the `--provider-*` colors
    (brand hues moved into the categorical band and checked for colorblind separation; red stays
    Failed's), name the provider in the tooltip and add a one-line legend under the map: a 6 px dot
    and the provider's short name (`providerLegendName`: AWS, Azure, GCP, On-prem; only here is
    Google Cloud "GCP", its `legendName`), no counts, `aria-hidden` (a color key; the sr-only list
    names each region's provider). All four need 198 px, which every tile has from sm up (204 px at
    the narrowest); a narrower one would wrap between names, never inside one. Regions within 1.5
    degrees (Frankfurt on AWS and Google Cloud) sit side by side 12 px apart. On-premise datacenters
    have no place: the legend gives them a hollow dot.
  - Last generated: the value is the last successful generate or push (a push runs the full
    generate first). Under it, like a CI run list, a row per environment's last run
    (`generations`): the more recent of its generate and push, as the status pill takes it (a tie
    goes to generate), newest first, never generated last by name: the outcome icon (generated
    `CircleCheck` in `text-primary`, failed `CircleAlert` in
    `text-destructive`, never generated `CircleDashed` in `text-muted-foreground`), the name
    (truncated) and a short age (`formatAge`: "now", "2h", "1d", "5mo"; "Never" without a
    generate). Screen readers hear the outcome, the long age and the exact UTC
    time ("failed 2 days ago, Nov 25, 2026, 8:05 AM UTC"; a push reads "pushed" or "push failed");
    the tooltip gives the whole name, the outcome and the exact UTC time, on a 20 px row whose hit
    area reaches 24 px. Same 20 px rows, 8 px gaps and scroll as Services: past four rows the list
    scrolls in a focusable "Recent generates" region with the edge fade (`ScrollRows`, shared with
    Services), so the tile never grows.
- `ListToolbar`: status `FilterTabs` "All" + only the statuses that occur (Ready, Not generated,
  Failed first) with counts, a live "N environments", a search field reading "Search environments"
  that matches name, resource prefix or region, and the sort (Recently modified, Name A to Z, Most
  services). Tabs and count left, search and sort right on one row; where that row does not fit
  (tablet widths with the sidebar open) search and sort wrap under the tabs instead of squeezing
  them.
- Card: cover with provider avatar, name, `StatusBadge`, region and "Resource prefix" (the prefix
  in mono), up to six `ServiceIcon`s with tooltips and "+N", "Modified 3 days ago" (exact UTC time
  for screen readers only), menu Open, Edit, Copy environment ID, Delete. Opening the list re-reads
  `GET /environments`.

### 6.2 Environment detail and jobs (`EnvironmentDetailPage.jsx`, `environment-detail/`)

- Header: "Generate repository" (`Download`), secondary "Push to git" (`GitBranch`), "Edit"
  (`Pencil`); primary per D-11. Without a git URL, Push is disabled with "Add a git repository in
  Edit > Basics to push." (tooltip, or `hint` in the menu). Menu: job actions below lg, Copy
  environment ID, Copy link, Delete environment (as on main, also while a job runs). While the
  setup guide is at its push step, Push to git and Edit stay buttons at every width (as on main)
  and leave the menu, so the guide's highlight can ring them.
- Jobs: `POST /environments/:id/generate` or `/push` with `X-Async-Jobs: true`, then poll
  `/jobs/:jobId` (2 s, 5 s, then 10 s). While one runs every job button is disabled, the label reads
  "Generating..." or "Pushing..." and the status Processing; afterwards the page re-reads the
  environment and hands it to the list.
- `JobCallout`: running = info with a spinner, "Generating repository. This can take a few minutes."
  and an `m:ss` timer; failed = error "Couldn't generate the repository." (push and download alike)
  with the server message, Error ID and "Try again" ("Download again" for the ZIP, which never
  generates again). A failure stored before the visit is not announced; `deploying` hides it.
- Generate downloads `<name>-infrastructure.zip`; Push asks "Push to <repo> (<branch>)?", also on Try
  again, and toasts "Pushed to <repo>." with "Open repository". Leaving during a generate or download
  asks "Leave this page?" ("Stay on page" / "Leave"); switching tabs does not.
- Tabs: Overview (Services, Helm charts with EKS, Last generated, Last pushed; Delivery facts; the
  first five services), Services (expandable rows with summaries such as "PostgreSQL, t3.medium, 100
  GB"), Helm charts (logo, chart id, namespace, version; no custom values, D-8), Configuration (Basics facts with copy, Git repository with "Rotate key", Terraform
  state, the JSON / YAML configuration file, Danger zone).

### 6.3 Wizard

- Catalog-driven: services and fields come from `SERVICES_CONFIG`, hydrated from `GET /catalog` (the
  backend's `/api/catalog`) when `VITE_USE_RUNTIME_CATALOG` is on; otherwise, or when the fetch
  fails, from `src/config/services/aws.js`. Mock mode serves `src/mocks/catalog.json`. Fields render
  through `DynamicFieldRenderer.jsx` (text, number, toggle, dropdown, multiselect, textarea, array as
  one item per line, object as JSON); a dropdown value no longer offered stays visible as "(no longer
  supported)". Never hard-code a service form.
- Basics (`modals/wizard/BasicConfigStep.jsx`): Environment (Name, Resource prefix), Cloud (provider
  cards per D-9, Region, Credentials (optional)), Domain, Terraform state backend and Git repository
  (each with a `Switch` as its section action; switched on, Git repository opens with `GitFlow`:
  OpenPrime, push, the repository's logo, and pull, Argo CD only with EKS, as `LogoTile`s on a
  `bg-muted/60` band with one text alternative), and the disabled presets ("They do not change the
  generated infrastructure yet."). A new wizard starts in the provider's default region (as on
  main, the Settings preference is not read). `wizard-page/basicErrors.js`: `basicFieldErrors`
  (name, resource prefix, provider, region, an invalid domain) show under the fields, gate
  Continue, Create and Save, mark the stepper and are listed on Review; `deliveryGaps` (a
  switched-on state backend without a bucket, git without a URL; D-13) never block: Review warns
  about them, and they show under their fields while the errors are shown (after a blocked
  Continue, or Review's "Go to Basics").
- Services (`modals/wizard/ServicesConfigStep.jsx`, `DynamicServiceConfig.jsx`): search, "N of M
  enabled", a "Service actions" menu (Enable all, Disable all), category `FilterTabs`, a
  `SettingsSection` per category. Row: `ServiceIcon`, name (a stretched trigger once on), "Needs
  <service>" or "Needs attention", one line, "Ask Aura about <service>"
  (at every width, as on main; on hover or focus, always on touch),
  `Switch`, chevron. Switching on opens the row; the first row with a problem opens on entry.
- "Start with a template" cards show while nothing is enabled and no filter is set ("VPC and EKS",
  "Basic stack"; Helm: "Monitoring stack", "Ingress stack"). Applying one turns on only what the
  catalog offers and focuses the step heading.
- Helm charts (`modals/wizard/HelmChartsStep.jsx`, `HelmChartsSelector.jsx`): "Deploys to Amazon EKS
  in <name>. Argo CD and Karpenter are always installed.", "N selected" + "Clear all", the D-8 info
  callout ("Charts are generated with their default values. Custom values are not kept yet: edit a
  chart's values file in the generated repository."), then a collapsible card per category (open
  while it holds a selection; closed it shows the logos and "N of M") with rows: logo, name, chart
  id, version, ghost xs "Add custom values" (once on), `Switch` "Install <chart>". A preset and
  Clear all write `{ enabled, customValues: false }`, as main did. Implicit charts are never listed.
- Helm values (`modals/wizard/HelmValuesDialog.jsx`, `size="lg"`): logo, name, `repository/chart`,
  the D-8 sentence ("OpenPrime does not keep these values yet. Save marks the chart as customized;
  generated repositories use its defaults, so edit its values file after the push."), a mono `h-72`
  textarea, empty on every open, "YAML, as in the chart's values.yaml. Up to 64 KB.". Save checks
  size, syntax, one document and a mapping (shows "Line N: ..." with the cursor there), then marks
  the chart `customValues: true` and drops the text. Footer: ghost "Cancel", primary "Save
  values". Escape discards.
- Review (`WizardReviewStep.jsx`): problems first ("Basics needs attention." and "Services need
  attention." with "Go to Basics" / "Go to Services"; the warning "Delivery is incomplete." with
  what stays unavailable: git off or without a URL, no deploy key, a state backend without a
  bucket), then Basics, Services (N), Helm charts (N) and Delivery, each with a ghost sm "Edit";
  empty values "-".
- Drafts (create only) save per user on every change, without secrets (`src/utils/wizardDraft.js`).
  "Start over" asks first when services are enabled; in the setup guide it repeats the guide's
  prefill and clears the old key's "copied" and "added on GitHub" ticks. Cancel leaves without asking ("Draft saved.
  Resume it from New environment."); edit mode asks "Discard changes?" when edited. Success toasts
  "Created <name>." or "Saved changes to <name>.".

### 6.4 Aura (`AuraChatButton.jsx`, `AuraChatWindow.jsx`, `modals/ai-chat/`)

- Surfaces: the floating window, the wizard column or Sheet (`WizardAssistant.jsx`, prompts per step)
  and "Ask Aura about <service>" (`modals/AIChatModal.jsx`, `SuggestionBox` "Apply changes" /
  "Dismiss"). All share `AuraHeader`, `ChatThread`, `ChatMessage` and `Composer`; never a second
  renderer.
- Floating: launcher `size-12 rounded-full border bg-popover shadow-lg`, tooltip "Ask Aura"; window
  `sm:w-100 sm:h-[min(35rem,calc(100dvh-7rem))]`, non-modal from sm, a full-screen modal below; header
  `h-13` with the mark, "Aura", "AI assistant for OpenPrime", "Close Aura". Both move up above a
  SaveBar.
- Greeting: a `w-72 rounded-xl border bg-popover px-4 py-3 text-sm shadow-lg` button above the
  launcher (`mb-3`, right-aligned, `motion-enter`): "Hi, I'm Aura" (`font-semibold`) and "Ask me
  about your environments, services or the configurations." (`text-balance`, muted); a round
  `icon-xs` "Dismiss" (`border bg-popover shadow-sm`) on its top-right corner. Once per page load
  (while the shell is mounted), 1 s after the environments list shows its data (never over its
  skeleton, nor over the setup guide's setup panel); never on another page or while the window is
  open. Clicking it opens the window;
  Dismiss and Escape (focus in it) close it and send keyboard focus to the launcher. Gone after
  10 s unless hovered or focused. No live region, never focused by script.
- Empty: "Ask about AWS services, Terraform or Helm charts." and suggested questions
  (`h-8 rounded-full border px-3 text-xs`) that fill the composer, never send, and hide once there is
  text.
- Composer: `rounded-2xl border border-input bg-card focus-within:border-ring`, auto-growing textarea
  "Message Aura", Enter sends, Shift+Enter adds a line, IME-safe; the round Send is primary only when
  sendable and is "Stop" while Aura answers; under it "Aura can be wrong. Check its answers.".
- Thread: user turns `max-w-[85%] rounded-xl bg-secondary px-3.5 py-2`; Aura turns under "Aura" with
  the mark (animated while pending, "Thinking" before text), code as `CodeBlock`. Failures are markers
  with "Try again" ("Aura couldn't answer right now. Try again in a moment.", "You stopped this
  answer.", "Aura took too long to answer."). A polite sr-only status announces finished answers.
- Conversations and drafts live above each surface, so closing or a wizard visit loses nothing.
  Requests to `/ai/chat` never carry Helm values text.

### 6.4a Setup guide (`onboarding/`, `src/contexts/OnboardingContext.jsx`)

- State: `OnboardingProvider` (`App.jsx`, above the routes; it waits for the environments list)
  works out five steps (`guideSteps.js` `STEP_ORDER`): "Connect your AWS account", "Create an empty
  repository on GitHub", "Describe your environment", "Send the code to your repository" and "Start
  the deployment". They tick from real data (a saved AWS key, an environment, a successful push);
  what the app cannot see (the repository address, the deployment) and whether the guide is
  collapsed live in the user's preferences (`onboarding`), so it reads the same on every device.
  It looks again when the tab comes back into view. Pages that host a step report their progress
  (`setAwsProgress` from `AwsQuickConnect`, `setWizard` from the wizard, `setRepoProgress` from step
  2's form on the Get started page: Open GitHub clicked, the field filled; page memory only). The
  steps' words (titles, descriptions, notes, `where`, `action`, `start`, `found`, points and the
  highlight's text) live in `guideSteps.js`, shared by every surface and the tests. The context also
  holds what the surfaces share: `justDone`, `deployGuideOpen`, `targetFound` and the highlight
  (`showing`, `showOn`, `shownPoint`, started by `showWhere(from, path)` and ended by
  `endShowing(refocus)`). The guide is `active` while it is ready and a step is left; it is never
  ready while the environment list failed to load (the first load or Retry). A failed quiet reload
  (a tab coming back, the list page) changes nothing, as on main, so it neither hides the guide nor
  closes its dialogs.
- Order: the guide is done in order, in its UI only (`stepStatus(steps, id)`): the current step is
  the first one not done, a step after it that is not done is locked, and a later step done early
  (a repository saved before AWS) stays done. What counts as done does not depend on the order. A
  locked step says which step comes first: `lockedHint` "Do step N first: <title>." (`blockedBy`
  gives that step's id, number and title).
- Surfaces (Langdock's "Get started", without points or ranks): the sidebar card, the top bar entry
  while the sidebar is hidden, the page `/get-started` and, on the Environments page while there is
  no environment, the setup panel. The card and the entry list the five steps with the same rows
  (`GuideStepList.jsx`): hovering or focusing a row explains its step, clicking it shows the way
  there. `GuideHost` (`AppLayout`) mounts the highlight and the deploy guide ("Open the deployment
  guide") once; the others open them through the context. The AWS connect dialog is Settings' own
  (6.5): step 1 leads there. `GuideHost` also notices a step ticking: `justDone` holds its
  `doneText` for 8 s, read out from GuideHost's sr-only `role="status"` region (always mounted while
  the guide runs, on every screen: "<doneText> Next step: <title>."), and the last one ends the guide
  with the toast "Your first environment is set up.". `useGuidePoints` works out the current step's
  points on this page for all of them.
- Sidebar card (`GuideSidebarCard.jsx`, in `SidebarFooter` above the user menu, only while active):
  a `section` named "Get started", `rounded-lg border bg-card text-sm` (the card is a step lighter
  than the sidebar in both themes; `--border`, because `--sidebar-border` vanishes on the card in
  dark). Its header is one button (`aria-expanded`) that collapses or expands the card
  (`guide.collapsed`, saved): "Get started" (`font-semibold`), "N% done" (`text-xs
text-muted-foreground tabular-nums`), a `ChevronRight` turned `rotate-90` while expanded, and a
  `h-1.5 rounded-full bg-border` bar with a `bg-primary` fill (width set inline, not animated).
  Expanded: while `justDone` is set, "<doneText> Next step below." with a `text-primary`
  `CircleCheck` (visible only; GuideHost announces it), then the five steps as sidebar rows
  (`min-h-7 gap-1.5 rounded-lg px-1.5 py-1`, `hover:bg-sidebar-accent`, `max-md:min-h-11`), titles
  truncated, in a list capped at `max-h-[40svh]` that scrolls inside (`overflow-y-auto pt-0.5`), so
  the user menu below stays on a short screen; the current row `bg-sidebar-accent font-medium` with
  `aria-current="step"` and a second `text-xs` line, its current point on this page ("Name it",
  "Open the AWS terminal"); done titles muted and `line-through`, locked titles muted. The muted
  lines are `text-sidebar-foreground/70` in the card (`text-muted-foreground` is 4.0:1 on
  `sidebar-accent` in light) and `text-muted-foreground` in the popover. Markers (`StepIcon.jsx`, by
  `state`): done is a `bg-primary` circle with a check, named "Done"; the current step a
  `CircleDashed` in `text-primary` (the one step to do now, like the wizard's current step); a
  locked step a muted `Lock` (`size-3.5` in the 16 px box, `data-slot="step-locked"`); the last two
  are unnamed (the title, `aria-current` and the row's description say it). Last a `border-t` link
  "View all steps" with `ArrowRight` to `/get-started` (it also closes the mobile sheet).
- Explanation (hover and keyboard focus on a row): a `HoverCard` (5.4) opens after 300 ms and
  closes 300 ms after the pointer or the focus leaves (time to cross the gap onto it): `w-72 max-w-[calc(100vw-2rem)] text-sm`, an
  `outline` `Badge` "Step N of 5" (foreground text on a hairline: AA on the popover in both themes,
  where a muted pill vanished in dark), the title (`font-semibold`), the description (muted), the
  note (`text-xs`); for the current step on its own page the description is the wizard's "One form
  in N parts. You are in part N: <part>." and its "go back" hint follows (`text-xs font-medium`);
  then the place, a `text-xs` muted line with a `size-3.5` `MapPin`: for the current step where it
  is done (`where`), for a done step where it is now (`found`, step 2's with the saved address), so
  the user learns where things live; a locked step ends with "Do step N first: <title>." (`text-xs
font-medium`, a muted `Lock`).
  Read only, nothing to click. It opens beside the sidebar (`side="right" align="center"`, 12 px
  beyond the sidebar's edge, `collisionPadding` 16), above the row in the mobile sheet, beside the
  top bar entry's popover (below the row under md). Focus from a click or a tap, or given back by a
  dialog or the highlight, does not open it, and after a click it stays shut until the pointer or
  the focus leaves the row. Each row also carries what the card says (the description, the "go
  back" hint, the note and the locked line; not the place line, which the page's rows carry) in
  `aria-describedby` (a hidden span), so screen readers get it without the card.
- Click (or Enter, Space) on a row shows the way (`useGuideTour.js`, also every button on the Get
  started page and the setup panel that runs a step), through `guardedNavigate` (a dirty form asks
  first; the same path replaces its history entry):

  | Step                     | A click                                                                                                                                                                                                                                                                                                                                                                                 |
  | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 1 `aws`, current         | `/settings/cloud-credentials` (without `state.addCredential`, so no dialog opens by itself); highlights "Click Add credentials" on the page's Add credentials (`add-credentials`). It ends when the dialog opens (its own numbered parts take over and the sidebar card keeps ticking them); Got it, Close, Escape or a click on the dim leave the user on Settings, Cloud credentials. |
  | 2 `repo`, current        | `/get-started` with step 2 open; a three-point tour: "Create the repository on GitHub" on Open GitHub (`repo-open-github`, done once clicked), "Paste its address" on the field (`repo-address`, done while it has a value) and "Save it" on Continue (`repo-save`, "Click Continue."), "1 of 3" to "3 of 3", Next, Next, Got it.                                                       |
  | 3 `environment`, current | `/environments/create` (the wizard restores the draft in progress); highlights the step's current point.                                                                                                                                                                                                                                                                                |
  | 4 `push`, current        | `/environments/<pushTarget.id>`; highlights the push point ("Click Push to git", or "Add a repository" on Edit when the environment has none). Without an environment, `/get-started` on the step.                                                                                                                                                                                      |
  | 5 `deploy`, current      | Opens the deploy guide (`openDeployGuide`). No highlight.                                                                                                                                                                                                                                                                                                                               |
  | A done or locked step    | `/get-started` with that step open (`location.state.step`), scrolled to the top and focused: its `doneText` and where it is now, or "Do step N first" with "Go to step N". No highlight.                                                                                                                                                                                                |

  The row takes the focus first (in the top bar's popover the entry does, as the popover closes;
  in the mobile sheet, which closes and takes the row with it, the top bar's entry
  `[data-guide-entry]`, else `#main`), so the highlight and the deploy guide opened next give it
  back there (`showWhere(from, path)`, `openDeployGuide(from)`, the deploy guide's
  `onCloseAutoFocus={guide.returnDialogFocus}`); when the row's page is gone (Settings, the wizard),
  the highlight gives it to the ringed element if it is on screen (Add credentials), else to
  `#main`. The row of a step whose explanation is open stays highlighted (`data-[state=open]`).
  Step 1 from the create wizard leaves it without asking (its leave guard only runs in edit mode)
  and the draft is restored on the way back. On Settings the dialog gives the focus back to the
  button that opened it (`SettingsPage` `onCloseAutoFocus`), or, when that one went away (the empty
  state's, once the first account is saved), to the Add credentials now on screen; its toasts are
  Settings' ("Added <name>." or `describeError`). Step 1 ends there: once AWS is connected and the
  guide runs, Settings, Cloud credentials shows a `neutral` `Callout` with a `CircleCheck`
  (`GuideNextStep.jsx`), "AWS account connected. Next: step N, <title>.", and a secondary `sm`
  "Continue setup" that runs the current step's click (the sidebar card's "Next step below" is not
  on screen with the sidebar hidden or on a phone). The palette's "Add AWS credentials" still opens
  the dialog at once (`state.addCredential`).

- Top bar entry (`GuideTopBarButton.jsx`): while the sidebar is hidden (offcanvas, or the sheet
  below md), after "Show sidebar" and "New environment": a ghost `sm` button with an 18 px progress
  ring (`ProgressRing.jsx`: fill `stroke-primary`; the small rings, 18 px here and 16 px on the page,
  draw their track in `stroke-input`, so the whole ring shows, reads as progress rather than a
  spinner and stays visible as the only mark of the button below sm) and "Get started" from sm, the
  ring alone below (`size-7` plus `TOUCH_HIT`), named "Get started, N of 5 done". It opens a
  `Popover` (5.4) below it (`side="bottom" align="start"`, 8 px, `collisionPadding` 16), `w-72 p-0`,
  scrolling inside the available height and named by its h2 "Get started": the card's header (title,
  "N% done", the bar), the same step rows in popover tokens (`hover:bg-accent`, the current one
  `bg-accent`; the same markers and locked titles), and a `border-t` footer link "View all steps".
- Step body (`GuideStepBody.jsx`, on the Get started page), by the step's status:
  - Current, in this order: its description (muted; in the wizard "One form in N parts. You are in
    part N: <part>."), its note (`text-xs` muted), where it is done (`where`, a `text-xs` muted line
    with a `size-3.5` `MapPin`, a link where OpenPrime has a page: "In Settings, Cloud credentials";
    "On GitHub, then here", "In Environments, New environment", "On your environment's page, Push to
    git", "On GitHub, in your repository's Actions tab"), then "What you will do" (`text-xs
font-medium`) over a numbered `text-xs` muted list (`stepPreview`, labels only, no ticks): "Click
    Add credentials" and the AWS dialog's three parts; the wizard's points not filled in already
    (the saved repository is); "Click Push to git" or "Add a repository"; the deploy guide's four
    parts (`DEPLOY_PARTS`, which the dialog's headings use too); none for step 2, whose form is the
    row. (The points with live ticks, the deploy keys lines and the wizard's "go back" hint render
    only where the step's points are on the same page, which is never the Get started page: step
    1's are in Settings' dialog, step 3's in the wizard, step 4's on the environment's page.) Then
    the action row and, for step 2, its form.
  - Done: its description, its `doneText` (`font-medium`) with a `text-primary` `CircleCheck`, then
    where it is now (`found`, the same line): "You find it in Settings, Cloud credentials." and "You
    find it in Environments." (links), "Saved address: <address>" (the address `font-mono
wrap-anywhere`, so it moves to its own line before it breaks; when the preferences hold it),
    "Push to git is on your environment's page." (linked to the environment whose push
    succeeded), "You follow it on GitHub, in your repository's Actions tab.".
  - Locked: its description and note, then a `neutral` `Callout` with a `Lock` icon, "Do step N
    first: <title>." and, in its action slot, a secondary `sm` "Go to step N" that runs the current
    step's click (secondary: the current step's row, open on the same page, has the primary for that
    click). Nothing else of the step.
- Actions: one primary per row, named after its action (`STEPS[step].action`), which runs the
  step's click (the table above) from the row, so the highlight or the deploy guide gives the focus
  back to the row: "Connect AWS" (hidden while Settings' AWS dialog reports progress), "Show me how"
  with a secondary "Open GitHub" (the repository tour's first target; a new tab), "Create
  environment" (off the wizard), "Show me Push to git" (off the environment's page), "Open the
  deployment guide" with a ghost "Mark as done". Next to a current point the inline link "Show me
  where" (`aria-pressed`, disabled until its element is on screen) starts the same highlight; a
  done point that opens a page keeps "Open again"; the deploy keys point adds a primary "Open deploy
  keys" and the three clicks on GitHub, "Tick Allow write access." in a warning `Callout`. External
  links open a new tab (`rel="noopener noreferrer"`) with the `ExternalLink` icon.
- Step 2 form (under the action row): `Field` "Created it? Paste the address from your browser:", a
  mono `Input` (`data-guide="repo-address"`) and a secondary "Continue" (`data-guide="repo-save"`,
  secondary because the row's primary is "Show me how"), off while empty; a wrong address shows a
  `FieldError` (`aria-invalid`, `aria-describedby`). Its ids are per instance
  (`guide-repo-address-<useId>`). Back from GitHub in another tab, the empty field takes focus,
  unless the highlight shows (its card keeps the focus; its Next leads to the field). Whether the
  field has a value goes to the guide (`setRepoProgress`), which ticks "Paste its address".
- Page (`GetStartedPage.jsx`, `/get-started`, `PageShell width="detail"`, no breadcrumb): a hero,
  a half-circle gauge (SVG 160 x 88, 12 px round stroke, track `stroke-border`, fill
  `stroke-primary`) with "N / 5" (`text-3xl leading-none font-semibold tabular-nums`, " / 5" muted)
  and "steps done" under it, one paragraph; then `PageHeader` "Get started with OpenPrime" (tab
  "Get started - OpenPrime") with "Five steps from sign-up to a running environment.". Then one row
  group (`rounded-xl bg-card ring-1 ring-border ring-inset`), a `section` "Set up OpenPrime": a
  `border-b` header with the h2 (`text-md font-semibold`), "N / 5" (muted `text-sm`) and "N% done"
  (`text-xs`) with a 16 px ring, then the five steps as `Collapsible` rows, each trigger a button
  inside an h3: `px-3.5 py-3 gap-3` (`max-md:min-h-11`), `hover:bg-muted/40`, inset focus ring,
  the 20 px `StepIcon` by status (a `size-4` lock), the title (wrapping; `font-medium` and
  `aria-current="step"` when current, struck through and muted when done, muted when locked) and a
  chevron that turns `rotate-90`. An open row is `bg-muted/30` as a whole (no `border-t`), its
  `GuideStepBody` indented under the title (`pl-11.5`). The current step is open on load, a step
  that becomes current opens too, and so does the step a navigation asks for
  (`location.state.step`, from a row's click); others open and close freely. That step's row then
  scrolls to the top (`block: "start"`, smooth unless reduced motion) and takes the focus (after a
  popover or sheet the click came from has closed, 500 ms at most), so it never opens below the
  fold; not when the click started step 2's tour here (the tour scrolls and takes the focus). A
  locked row's trigger is described by "Do step N first: <title>." (a hidden span; the lock is
  unnamed). An action in a body first focuses its row and starts from it. Once all five are done the rows stay, all done. While
  the guide is not ready: the gauge's track and a bar (the hero is `aria-hidden`) and a skeleton of
  the card in the region "Loading your setup steps"; if the environment list failed, the list's
  `ErrorState` ("environments", Try again) instead.
- Setup panel (`GuideSetupPanel.jsx`, the Environments page, 4.2): while the guide is active and
  there is no environment at all (a search or a filter without matches keeps its own state), a card
  under the first-run `EmptyState`. The empty state keeps "No environments yet" and its "New
  environment", now secondary, and adds "New here? Start with the steps below." to its sentence;
  the panel holds the page's one primary. The card is the Get started page's (`rounded-xl bg-card
ring-1 ring-border ring-inset`, a `section` named by its h2): a header row `border-b px-3.5 py-3`
  with the label "Get started" (`text-md font-semibold`, not a heading: the sidebar card is the
  region "Get started") and "N% done" with the 16 px `ProgressRing` on the
  right, then a body `p-3.5` (`p-5` from a 42 rem wide card, `@[42rem]`) in two columns from 42 rem
  (`gap-8`, stacked with `gap-5` below): on the left "Step N of 5" (`text-xs` muted,
  `tabular-nums`), the h2 "Set up your first environment" (`text-base font-medium`), "Five short
  steps take you from here to infrastructure running in your AWS account." (`max-w-sm text-sm`
  muted) and the actions; on the right the five titles in an `ol` "Setup steps", rows `min-h-7
gap-2 rounded-lg px-2 py-1 text-sm` with the card's 16 px markers; the current one `bg-accent
font-medium text-foreground` with `aria-current="step"`, the others muted, done ones struck
  through; a locked row adds "Do step N first: <title>." in an `sr-only` span. Read only: the one
  action is the primary `sm` "Start step N: <start>" (`STEPS[step].start`: "Connect AWS", "Create a
  repository", "Create environment"), which runs the current step's click, next to a secondary `sm`
  link "View all steps" to `/get-started`. The header has no "New environment" while it shows, as
  with the empty state alone. The guide reads its preferences and credentials after the list:
  until it is ready the list's skeleton stays, so the empty state never shows without the panel
  first. Aura does not greet over the panel. Without a running guide, the first-run `EmptyState`
  as before, its "New environment" primary.
- Highlight (`GuideSpotlight.jsx`, driven by `GuideHost`; Langdock's tour): `showWhere(from, path)`
  waits until `path` is on screen and has the step's tour points (`tourPoints`: the current step's
  points on this page, step 2's three on `/get-started`, step 1's "Click Add credentials" on
  Settings, Cloud credentials until its dialog opens), then pins to the first one not done
  (`shownPoint`); a click that never gets there gives up after 5 s. The element gets a ring 4 px
  larger on every side (its 2 px border 2 px off the element's edge), `pointer-events-none fixed
z-[65] border-2 border-primary`, its radius the element's plus 4 px. In a tour the ring is still
  and carries `guide-dim` (`src/index.css`): a 4 px glow of `--primary` at 30 % (`color-mix`) and
  a `0 0 0 9999px` shadow that dims the whole app, sidebar included, black at 0.45 (0.6 in dark, as
  the dialog overlay). Under it, in the same layer, the click catcher (`data-slot="guide-catcher"`,
  `fixed inset-0`, transparent, `aria-hidden`) whose `clip-path` polygon has a hole at the ring's
  box, so the element stays usable through it (the hole is square, the ring round: its corners
  click through too). Dim and catcher only while the tour has a ring and its point is not done:
  not for the passive ring, nor for a card without one; once the point is done the ring keeps the
  glow alone (`shadow-[0_0_0_4px] shadow-primary/30`) and the card stays, so the user's next click
  (Continue, the next field) reaches what it is on and ends the highlight there. The position is
  read every frame, so the ring and the hole follow scrolling, resizing and elements that appear
  late; they cover only the part of the element the page's scroller (`[data-slot="page-scroller"]`)
  shows, so neither lies over the top bar when the page scrolls under it (none of it shown: no
  ring, dim or catcher, the card stays; elements outside the scroller, the top bar's or a
  dialog's, keep their box). The element scrolls to the center once per point (`behavior:
"smooth"`, `"auto"` under reduced motion). Next to it the card,
  `role="dialog" aria-modal="false"` named by its title and described by its text,
  `fixed z-[66] motion-enter flex flex-col gap-1 rounded-xl border bg-popover p-3.5 text-sm
text-popover-foreground shadow-lg`, 288 px wide (less when the area is narrower): centered on
  the element, above it when there is room, else below (a point with `placement: "below"`, Add
  credentials, Open GitHub and Continue, tries below first, clear of the empty state's title, the
  step's title and the address), kept 16 px inside the content area (right of the sidebar, under
  the top bar). A field's own label right above it (`labels` of the input, up
  to 80 px up, with its hint in between) stays clear: the card goes above the label. The title
  (`font-medium`, `pr-7` clear of the X) is the point's label, with a `text-primary` `CircleCheck`
  named "Done" once the point ticked; the point's sentence (`text-[13px]` muted) under it, then a
  note if the point has one (`text-xs`), all in a polite `aria-atomic` live region, so the point
  Next moves to is read out; a footer with "N of M" (`text-xs text-muted-foreground tabular-nums`)
  in a tour of more than one point, a `secondary` `sm` link where the point opens a page (the
  deploy keys point's "Open deploy keys", then "Open again"; opening it ticks the point) and the
  primary `sm` "Next", which reads "Got it" on the last point; a ghost `icon-xs` X named "Close" at
  `top-2.5 right-2.5` (`icon-xs` carries the 44 px hit area below md).
- Highlight behavior: a point that ticks stays on screen, marked done, until Next (typing is never
  interrupted), without the dim from then on: a click on the next control (Continue, the next
  field) ends the highlight and does what it says, on the first click; Next moves to the next point
  not done on this part of the page, dimmed again. A point in another
  part of the wizard gets the card without a ring (and without dim or catcher, so Back stays
  clickable), its text main's `whereHint` ("This is in part 1 of the form. Click Back to go
  there."), and the button reads "Got it". An element that does not turn up within 1.5 s gets the
  card without a ring at the top of the content area (Settings still loading, or failing, on step
  1). Once up, the card stays up until the highlight ends: Next to a point whose element is not
  there yet moves it off the ring (to the top of the content area) instead of removing it and the
  focus in it. The focus moves to the card's primary button when it opens (after an overlay that
  is still closing, such as the mobile sheet, 500 ms at most). Escape (unless an open menu or
  select took it, or it ends an IME composition), Close and "Got it" end it and give the focus
  back to the row, the button or the "Show me where" link that started it (when that is gone, to
  the ringed element's control if it is on screen, else `#main`); Escape in the ringed element
  ends it and leaves the focus there. A click on the dim ends
  it on its `click` (so nothing under the dim gets it) and leaves the focus on `body`; a touch
  ends it only once it is a tap. Tab from the card's last control moves to the ringed element (its
  first control) and Shift+Tab from there back to the card, and the highlight stays; otherwise the
  focus leaving the card and the element (Tab, Shift+Tab) ends it, while working on the element
  itself does not. Wheel and touch scrolling over the dim do not scroll the page (only scrolling
  over the hole does; the element was scrolled into view first).
  On a phone the dim covers the top bar, so the sheet cannot open during a tour. A modal dialog
  that opens over the element (Push to git's confirm, the dialog Add credentials opens) ends it and
  drops the ring; leaving the page, the point going away or the step ticking end it too. Toasts
  (`z-70`) stay above and clickable.
- Passive ring: without a highlight, the current point's element gets the same 4 px ring, without
  dim, card or catcher, with the soft halo `shadow-[0_0_0_4px] shadow-primary/20` and the
  `guide-pulse` glow (`src/index.css`: 8 px of `--primary` around the ring fading in to 16 % and
  out again, opacity only), while the card is on screen: the sidebar shown and the card expanded
  (not while collapsed, offcanvas or below md), and not while a modal dialog that does not hold the
  element is open. It still reports the element (`targetFound`), so "Show me where" knows when it
  can work. Step 1's and step 2's tours are not points: they get no passive ring. Under reduced
  motion the pulse stops and the static primary ring stays.
- Deploy guide (`DeployGuideDialog.jsx`, step 5's "Open the deployment guide" and its row):
  `Dialog size="lg"`, content
  `flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0`: header `border-b` ("Start the deployment" with
  a muted `Rocket`, the description), a scrolling body `p-4`, footer `border-t` (ghost "Close",
  primary "Both approved, done"). Four parts on the stepper's markers (decorative; each h3 keeps its
  "1. " for screen readers): the Argo CD key (secondary "Create the Argo CD key", "Creating the
  key..." with a `Spinner`), the three secrets (the AWS key from step 1 or a pasted line, then a row
  group table with `icon-xs` `CopyButton`s, each off until it has a value; a pasted text that is
  not the line is a `FieldError` (`role="alert"`) that the field's `aria-invalid` and
  `aria-describedby` point to), starting the pipeline
  and approving it twice. GitHub pages are secondary link buttons; a repository not on github.com
  gets a warning `Callout` and no links. Escape, the X and "Close" close it, an outside click does
  not (it would lose the pasted line and the key), and closing forgets both.
- AWS quick connect (`modals/AwsQuickConnect.jsx`): adding an AWS credential on Settings, Cloud
  credentials (where the guide's step 1 leads; 6.5) opens `CloudCredentialModal` on it: "Connect
  your AWS account", `size="lg"`,
  scrolling inside `max-h-[calc(100dvh-2rem)]`. A numbered list on the stepper's markers: "Open the
  AWS terminal" (secondary "Open AWS CloudShell"), "Copy this command, paste it into the terminal and
  press Enter" (the command in the code block style
  `rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-5`, scrolling past `max-h-28`;
  secondary "Copy command", then "Copied"), "Paste the line it prints, starting with openprime:" (a
  mono password `Input`; "AWS account <id> recognized" with a `text-primary` `CircleCheck`, read
  out from an always-mounted sr-only `role="status"` region, or a `FieldError` (`role="alert"`)
  that the field's `aria-invalid` and `aria-describedby` point to). Footer: the link "I already
  have an access key" (the key form) left, primary "Connect" right. Adding and editing are both a
  modal `Dialog`: Escape, the X and Cancel close it unless it is saving; an outside click does not,
  as on main (coming back from CloudShell it would lose the pasted line). The dialog's own numbered
  parts guide the user (the "Click Add credentials" highlight ends as it opens); behind the
  overlay the sidebar card keeps ticking its points but is `aria-hidden` and takes no clicks, so
  no highlight starts while connecting. The passive ring, above the overlay, still marks the
  current part while the card is on screen. Saving goes through Settings
  (`handleSaveCredential`), which also refreshes the guide and keeps the new key for step 5.
- Targets: an element the guide points at carries `data-guide="<name>"`, named by a point's `target`
  in `guideSteps.js` (step 2's `repo-address` also as `REPO_TARGET` in `useGuidePoints.js`) and found
  with `document.querySelector`: `add-credentials` (Settings' Add credentials, the header's or the
  empty state's), `aws-open-cloudshell`, `aws-copy-command`, `aws-paste-line`, `aws-connect`,
  `repo-open-github`, `repo-address`, `repo-save`, `wizard-name`, `wizard-create-backend`,
  `wizard-repo-url`, `wizard-public-key`, `wizard-deploy-keys-link`, `wizard-next`, `push-button`,
  `edit-button`. Put it on the visible control (the `<a>` inside `Button asChild`, the
  `InputGroup`), keep it visible at every width while its step is current (the detail header keeps
  `push-button` and `edit-button` out of its menu then, 6.2), keep one element per name on screen,
  and never rename or move one without `guideSteps.js` and its tests.

### 6.5 Settings, save models, destructive actions

- Account: Profile rows First name, Last name, Email. Preferences: Default cloud provider and
  Default region (`NativeSelect`; as on main, the wizard does not read it). The region select shows what
  Save sends: a provider change keeps a region the provider lists, else takes the saved region on
  the saved provider or the provider's default region, and a stored region its provider does not
  list loads as that default. As on main, every provider is selectable: AWS, Azure, Google
  Cloud and On-premises (OP-271); D-9 applies to the wizard's provider cards, not this default.
  They are drafts with one `SaveBar` on every settings tab that saves both; off
  the edited tab it reads "Unsaved changes in Account" (or "in Account and Preferences"). The
  profile saves as typed, empty names and email included (the backend takes them); Save only
  checks a changed, non-empty email ("Enter a valid email address."), opens Account and focuses
  it; then "Changes saved". Never mix this with another save model
  on one surface.
- Cloud credentials: "AWS credentials" with primary "Add credentials" (in the empty state when there
  are none; `data-guide="add-credentials"` on both, where the setup guide's step 1 ends with its
  highlight, 6.4a); rows with the AWS mark, name, "Default" tag, account ID with copy, "Checked 2 days ago"
  or "Not checked yet", secondary sm "Test" and a menu (Edit, Delete); then "Azure and Google Cloud
  credentials are on the roadmap.". `CloudCredentialModal` adds (the AWS quick connect first,
  6.4a) and edits, each save on its own, and gives the focus back to the button that opened it (or
  to the Add credentials on screen when that one went away). While the setup guide runs and AWS is
  connected, a `Callout` above the section says what comes next ("Continue setup", 6.4a).
- Destructive: a destructive menu item (last, after a separator) or the Danger zone row opens
  `ConfirmDeleteModal`: `Delete "demo-prod"?`, one sentence of consequences, focus on Cancel, a
  destructive "Delete". Environments need the typed name (D-12); a credential shows where it is used
  ("OpenPrime deletes its copy of the keys. The access key itself stays active in AWS."). Success
  toasts "Deleted <name>."; a failure toasts `describeError` and keeps the object. Never while a job
  runs on it.

### 6.6 URL and browser state

The status filter lives in `?status=` (All is no parameter), the detail tab in `?tab=`, the settings
tab in the path. Search is component state; sort, theme, the wizard Aura column and drafts live in
`localStorage` (`openprime-environments-sort`, `openprime-theme-v2`, `op-wizard-aura-open`,
`wizardDraft.js`), every read and write in try/catch. No secrets in storage. Server data only through
`authService` (`src/services/authService.js`), never `fetch` in a component.

## 7. Copy

1. Sentence case, short, calm, no exclamation marks, no emoji, ASCII only (no curly quotes, no em or
   en dashes). Strings live in the JSX (there is no i18n layer).
2. A page description says what the page is for, in one line: "AWS environments that OpenPrime turns
   into Terraform, Helm and Argo CD code.".
3. Buttons are verb + object: "New environment", "Generate repository", "Push to git", "Add
   credentials", "Save values", "Download again", "Rotate key". Never "Submit" or "OK". Failures offer
   "Try again".
4. Empty states say what goes here and offer one action: "No environments yet" / "Create an
   environment to generate Terraform, Helm and Argo CD code for AWS.".
5. Errors say what failed and what to do: "Couldn't load <thing>."; actions use
   `describeError(error, action)` (`src/lib/describe-error.js`): "Couldn't <action>: <message> (Error
   ID: <id>)", or "Couldn't <action>. Check your connection and try again." when offline. Field errors
   are imperative: "Enter a name for this environment.", "Enter the repository URL or switch this
   off.".
6. Name things by their names (`Delete "demo-prod"?`, "Ask Aura about Amazon EKS"), never by type.
7. Say plainly what is not done yet ("Custom values are not kept yet.",
   "Roadmap"). Toasts are a past-tense outcome + object ("Created demo-prod.", "Pushed to <repo>.").
8. Time is relative ("3 days ago") with the absolute UTC time in a tooltip and for screen readers
   (`RelativeTime` in `shared/format.jsx`).
9. The prefix is "Resource prefix" everywhere: wizard, Review, card, detail header and Configuration
   tab ("Copy resource prefix"). Product names as their owners write them: AWS, Amazon EKS, Argo CD,
   GitHub, GitLab.

## 8. Accessibility checklist

- [ ] Exactly one h1 per page and a tab title "<page> - OpenPrime".
- [ ] Every control has an accessible name; icon-only ones `aria-label` + Tooltip; menus and switches
      name their object.
- [ ] Visible focus everywhere (3.7), a full keyboard path, no traps; the skip link reaches `#main`.
- [ ] Esc closes one overlay at a time, ignores the Escape that ends an IME composition; focus returns
      to the opener.
- [ ] No nested interactive elements: card and row controls are siblings above the stretched link.
- [ ] `aria-current="page"` on nav rows and route tabs, `aria-current="step"` in the stepper,
      `aria-pressed` on filter tabs and toggles.
- [ ] Polite live regions for counts, loading and Aura answers; new errors `role="alert"`; focus moves
      by script when the context changes (step h1, first invalid field, the composer).
- [ ] Invalid fields have visible text, `aria-invalid` and `aria-describedby`.
- [ ] Contrast from tokens only, labels on tints `text-foreground`, never color alone; 44 px touch
      targets below md; reduced motion respected.

## 9. Do and don't

| Do                                                                                                        | Don't                                                                  |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Every signed-in screen in `AppLayout`, page controls in `TopBarActions`                                   | A full-screen page, a second top bar or nav column                     |
| Reuse `PageShell`, `PageHeader`, `ListToolbar`, `ResourceCard`, `SettingsRow`, `DetailList`, `EmptyState` | A page-local card, header, toolbar, row or empty box                   |
| Tokens and `ui-tokens.css` variables; add missing variants to its `@source inline` list                   | Hex, raw palette classes, `text-white`, `text-[13px]`, literal widths  |
| `CoverGradient` for an environment band                                                                   | Any other gradient, gradient text or decorative image                  |
| `LogoTile`, `ServiceIcon`, `ProviderIcon`, `AuraMark`; lucide `size-*`; `IconTile`                        | Recolored logos, emoji, another icon set, `h-4 w-4`, hand-rolled tiles |
| One primary per region, `Spinner` inside the pending button                                               | Two primaries, a primary Cancel, page spinners for an action           |
| An inline Callout for a failure on its page; toasts for out-of-view outcomes                              | A toast and a Callout for the same failure                             |
| `ConfirmDestructiveDialog`, the typed name for environments                                               | `window.confirm`, a plain Dialog, deleting without confirm             |
| `FilterTabs` for list filters, `Tabs` inside a section                                                    | Tabs or segmented controls as list filters                             |
| `guardedNavigate` for programmatic navigation                                                             | `navigate()` past a dirty form or a running job                        |
| Disabled cards with "Roadmap" for what is not built                                                       | Hidden options, or controls that look like they work and do nothing    |
| `transition-[...]` with `duration-(--dur-fast)`                                                           | `transition-all`, durations over 240 ms, a JS animation library        |
| Self-hosted fonts; new data from the backend first                                                        | Font CDNs; endpoints or payload fields invented in the UI              |

## 10. Known gaps between the decisions and the code

Follow the code unless your task is to close one of these; never "fix" them on the side.

None known.

## 11. Definition of done and commands

Done means: it matches this file, every state of the surface exists (loading, first run, filtered,
error, not found, pending, disabled), tests pin the new behavior (a bug fix starts with a failing
test) and the CI gate is green. From the repo root:

```sh
npm ci --legacy-peer-deps
npm run format:check   # prettier, src/**/*.{js,jsx,json,css,md}
npm run lint           # eslint, src/ and scripts/
npm run catalog:check  # catalog:parity + catalog:lint against src/mocks/catalog.json
npm test               # vitest + Testing Library
npm run build:mock     # vite build --mode mock
npm run test:e2e       # playwright-core flows in e2e/ against a running app (PLAYWRIGHT_BASE_URL)
```

CI (`.github/workflows/reusable-test.yml`) runs the first five checks, then
`node e2e/runner.js catalogOnlyService` against `npm run preview`; the other e2e flows need the full
stack. Visual check: `npm run dev:mock` (MSW fixtures, mock auth, the runtime catalog from
`.env.mock`, port 3000); open every route you touched in light and dark at 390, 768, 1280 and 1536 px,
with the sidebar shown and hidden, next to a neighbor page of the same pattern, and walk every state:
loading, first run, filtered, error with Error ID, not found, pending and failed jobs, disabled with a
reason, unsaved changes and the leave guard. The setup guide (6.4a) has its own starting points
in mock mode: `?mock=step1` (or `?mock=empty`) to `?mock=step5` open the app at that step with the
ones before it done, `?mock=done` with all five done; what you create there is kept until the next
`?mock=` (`src/mocks/handlers.js`).
