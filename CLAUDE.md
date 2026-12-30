# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Marketing/institutional website for **RM PrimeTI Tecnologia** (IT consulting, computer/notebook repair, and web/system development, based in Minas Gerais, Brazil). It is a **static HTML/CSS/JS site with no build step, no bundler, and no `package.json`** — files are served as-is. Deployed on **Vercel** (see `vercel.json` for security headers and static-asset cache-control rules).

## Commands

There is no build/lint/test tooling in this repo. To preview locally, serve the folder with any static file server, e.g.:

```bash
python -m http.server 8080   # then open http://localhost:8080/index.html
# or
npx serve .
```

There are no automated tests. When verifying UI changes, open the page in a browser (or drive it headlessly) and check the console for errors.

`chromium-cli` is not installed in this environment. To drive a headless browser instead: `npm install puppeteer-core` in a scratch directory, then launch it with `executablePath` pointing at the cached Chromium binary under `~/.cache/puppeteer/chrome/*/chrome-win64/chrome.exe` (glob for the version dir — don't hardcode it, it changes when the cache updates). Serve the site first (`python -m http.server`), then `page.goto('http://localhost:8080/index.html')`.

Git commands in this environment may fail with `detected dubious ownership in repository` (the working directory owner differs from the current OS user). Don't run `git config --global --add safe.directory ...` (that permanently changes global git config) — instead pass it per-invocation: `git -c safe.directory="$(pwd)" status`.

## Pages

- `index.html` — the main landing page (hero, services, plans, business systems, portfolio, reviews, about, FAQ, quick-quote form, contact form, footer).
- `politica-de-privacidade.html` — LGPD privacy policy page. Shares the same navbar/footer/cookie-banner/lang-switcher markup pattern as `index.html`; keep them in sync when editing shared components (navbar links, footer, lang switcher).
- `painel/index.html` — internal, login-protected contacts panel (`/painel`), pt-BR only and outside the i18n, analytics and page-view code. Uses `js/painel.js`, `css/painel.css` and a self-hosted Supabase build in `js/vendor/`. Access is enforced by RLS in `supabase/painel.sql`, never by the page: sign-up is open on the Supabase API, so never grant anything to plain `authenticated`. Its CSP is in `vercel.json` (no inline scripts or styles; update `connect-src` if the Supabase project changes).

The two public pages set `<body data-page="index">` / `<body data-page="privacy">` — `js/i18n.js` uses this attribute to pick the right `<title>`/meta-description translation per page.

## JS architecture (`js/`)

Plain scripts, no modules/bundler — load order in the HTML matters:

1. **`config.js`** — Supabase URL/anon key and EmailJS IDs (placeholders `SUA_*` until configured). The anon key is intentionally public; access is restricted via Supabase Row Level Security, not secrecy.
2. **`i18n.js`** — the language engine (see below). Must load before `forms.js`/`main.js` since both call `window.i18n.t()`.
3. **`forms.js`** — Supabase-backed lead form, quick-quote form status is actually handled in `main.js`; `forms.js` owns the main contact form (`#leadForm`), the newsletter form (`#newsletterForm`, with an EmailJS confirmation email), and page-view tracking. If Supabase isn't configured (`config.js` still has placeholder values), it falls back to opening a pre-filled WhatsApp link instead of submitting.
4. **`main.js`** — everything else: cookie-consent banner (gates loading GA4/Microsoft Clarity — Clarity is a placeholder ID until filled in), navbar scroll/active-link/mobile-toggle behavior, the hero scene (`initHeroScene`: building whose windows go dark as the clock goes from 16h to 20h, also driven by the range input), lights that switch on when a section enters the screen (`initLights`, `.unlit`), FAQ accordion, the quick-quote form (`#quickQuoteForm`) and back-to-top button.

Both `forms.js` and `main.js` define a local `t(key, fallback)` helper that delegates to `window.i18n.t()` for translating dynamically-generated status messages (form success/error text, button loading states).

## i18n system (`js/i18n.js`)

Supports **pt-BR** (default), **pt-PT**, and **en**, switched via a flag+code dropdown in the navbar (`.lang-switcher`).

- The HTML is always authored/shipped in **pt-BR**. Translatable elements carry `data-i18n="key"` (innerHTML), `data-i18n-aria-label`, `data-i18n-placeholder`, or `data-i18n-title` attributes.
- On first run, the engine captures each tagged element's original pt-BR content into `data-i18n-orig*` attributes before applying any translation — this is what lets it restore pt-BR without re-fetching the page.
- Translation strings live in the `T['pt-PT']` and `T['en']` objects inside `i18n.js` (no pt-BR object needed — pt-BR always falls back to the captured original). Values may contain inline HTML (e.g. `<strong>`) since they're set via `innerHTML`.
- `META.index` / `META.privacy` hold per-page, per-language `<title>` and meta-description strings, matched via `<body data-page>`.
- Choice persists in `localStorage` under `primetitec_lang` and dispatches a `primetitec:langchange` CustomEvent on change.
- `window.i18n.t(key, fallback)` is the public API for JS-generated strings (form status messages, etc.); `window.i18n.getLang()` / `setLang()` are also exposed.
- pt-PT and en deliberately differ from pt-BR: repair, monthly plans and on-site visits are sold only in Brazil, so those elements carry `data-br-only` (hidden in other languages; `.intl-only` is the reverse) and the hero there is about consulting and systems.
- **When adding new UI text:** add the `data-i18n*` attribute + key to the HTML (source of truth is pt-BR), then add matching entries to both `T['pt-PT']` and `T['en']` in `i18n.js`. Keys are dot-namespaced by section (e.g. `services.svc1.title`, `pp.s3.thCookie`, `form.opt.consulting`). WhatsApp deep-link pre-filled messages (`wa.me/...?text=...`) are intentionally left untranslated in all languages, since the recipient (the business) reads Portuguese.

## Styling (`css/styles.css`)

Single stylesheet, no preprocessor. Design tokens (colors, fonts, radii, easing) are defined as CSS custom properties on `:root` at the top of the file — reuse these instead of hardcoding values. Used by both pages. Breakpoints are 1100, 900, 640 and 360px; at `max-width: 1100px` the nav becomes an off-canvas menu and the `.nav-toggle` hamburger appears.

## Backend (Supabase)

`supabase/schema.sql` is the source of truth for the database — idempotent, safe to re-run in the Supabase SQL editor. Tables: `leads`, `newsletter`, `page_views`, all with RLS enabled (`anon` role can only `INSERT`; `authenticated` has no access unless listed in `privado.painel_acesso`, see `supabase/painel.sql`). Includes convenience views `v_leads_novos`, `v_visitas_por_dia`, `v_newsletter_ativos`, created with `security_invoker = true` and no `anon` access; keep both on any new view, otherwise it bypasses RLS and exposes leads to visitors. When changing form fields in the HTML/JS, keep the columns here in sync.

Every insert into `leads` fires `avisar_novo_lead()`, which emails the lead to comercial@primetitec.com.br through Resend (`pg_net`). The API key lives only in Supabase Vault as `resend_api_key`. The function must never raise, or the lead would not be saved. New `leads` columns must be added to the email body there too.

## Conventions

Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`) with descriptions in Portuguese (see `git log`).

## Third-party integrations

- **Supabase JS** (UMD build via CDN) — leads, newsletter signups, page-view tracking.
- **EmailJS** (via CDN) — sends the newsletter confirmation email; template source is `emailjs_template.html`.
- **Google Analytics 4** and **Microsoft Clarity** — only loaded after cookie consent is accepted (`primetiti_cookies` = `yes`). GA4 lives in an inline `<head>` block duplicated in both public pages (`primetiCarregarGA()`, also called by `loadAnalytics()` in `main.js`); Clarity is in `loadAnalytics()` and uses a placeholder ID (`XXXXXXXXXX`) until configured.
- Google Fonts (Gabarito, Figtree) and Font Awesome — loaded via CDN `<link>` tags in each page's `<head>`.
