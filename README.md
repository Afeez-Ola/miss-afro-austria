# Miss Afro Austria 2027

The official website for Miss Afro Austria 2027 — a new chapter of African beauty,
heritage and leadership in Vienna. Presented by Iroko Events International, est. 1994.

**Live site:** `https://miss-afro-austria.pages.dev` (Cloudflare Pages)
**Repository:** `https://github.com/Afeez-Ola/miss-afro-austria`

---

## Preview

![Miss Afro Austria 2027 homepage](docs/preview/home-desktop.jpg)

![Application page](docs/preview/apply-desktop.jpg)

More screenshots in [`docs/preview/`](docs/preview/).

## What is in this build

An editorial marketing site with a first-party applicant portal and admin review dashboard.

- **Home** — hero, live countdown to 28 February 2027, legacy story, three pillars,
  four-phase roadmap, the four looks, benefits, eligibility, campaign gallery with
  lightbox, partner tiers, FAQ and final application call.
- **The story** — the 2001 Budapest legacy, the 2027 vision and purpose beyond the crown.
- **Experience** — selection criteria, what to prepare, roadmap, bootcamp and finale.
- **Apply** — eligibility, requirements and a gateway into the applicant portal.
- **Applicant portal** — account creation, four-step application, autosave, secure R2
  photo uploads, submission and live status tracking.
- **Admin portal** — application stats, search/filter, review, statuses, internal notes,
  R2 photo previews, CSV export and an email outbox.
- **Partners** — partnership proposition, audience, tiers and contact routes.
- **Contact** — official channels, application/partnership/press notes and full FAQ.
- **Legal** — privacy policy, terms and imprint.
- **SEO** — canonical URLs, Open Graph/Twitter cards, JSON-LD (Organization + FAQ),
  sitemap, robots.txt and a web manifest.
- **Privacy** — no analytics, no advertising cookies, no third-party front-end JavaScript.
  Portal and admin pages are `noindex`.

## Tech stack

- [Astro 5](https://astro.build) — static build, zero client framework
- Custom CSS design system — plum, champagne gold, ivory and Austrian crimson
- Self-hosted variable fonts — Bodoni Moda + Jost
- Astro Assets for responsive WebP images
- Cloudflare Pages Functions for the API, auth and admin
- Cloudflare D1 for users, sessions, applications, events and the email outbox
- Cloudflare R2 for applicant photographs
- Vanilla JS for the countdown, mobile menu, reveals, lightbox, portal and admin
- Deployed on Cloudflare Pages from GitHub

## Tech stack


## Local development

```bash
npm install
npm run dev
# http://localhost:4321
```

Build and preview:

```bash
npm run build
npm run preview
```

`npm run build` outputs to `dist/`.

For the full stack locally (Pages Functions + D1 + R2), build first and run Wrangler:

```bash
npx wrangler d1 migrations apply miss-afro-austria --local --config wrangler.toml
npm run build
npx wrangler pages dev dist --config wrangler.toml
```

## Deployment

Cloudflare Pages is connected to this GitHub repository:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/` |
| Node version | 22 |
| D1 binding | `DB` → `miss-afro-austria` |
| R2 binding | `MEDIA` → `miss-afro-austria-media` |

Every push to `main` triggers a production deployment. Pull requests create preview
deployments. D1 and R2 bindings are declared in `wrangler.toml`; the Cloudflare project
picks them up on build.

To change the canonical domain, update **both**:

1. `site` in `astro.config.mjs`
2. The sitemap URL in `public/robots.txt`

Then add the custom domain in Cloudflare Pages → Custom domains.

## The applicant portal

The old FormSubmit form has been replaced by a first-party portal:

| Route | Purpose |
| --- | --- |
| `/portal/register/` | Create an applicant account |
| `/portal/login/` | Sign in |
| `/portal/` | Applicant dashboard, status and progress |
| `/portal/apply/` | Four-step application with autosave and uploads |
| `/admin/` | Team overview |
| `/admin/applications/` | Search, filter and open applications |
| `/admin/application/?id=…` | Review an application, set a status, add notes |
| `/admin/emails/` | Email outbox |

- **Sessions** are HttpOnly, Secure and SameSite=Lax; passwords use PBKDF2-SHA256.
- **CSRF** uses a double-submit cookie plus an Origin check on every mutation.
- **Photos** are stored privately in R2 and streamed only through authenticated routes.
- **Statuses** are `draft → submitted → under_review → shortlisted / audition → finalist`,
  plus `declined` and `withdrawn`. Every change is recorded in `application_events`.
- **Admin access** uses the dedicated staff sign-in at `/admin/login/`. Public signup
  creates applicant accounts. Staff sign-in requires an address in `ADMIN_EMAILS` and
  the staff password configured in the production secret.
- **Emails** are queued in D1 and sent through Resend when `RESEND_API_KEY` is set. Without
  it, nothing is lost: every message is visible in `/admin/emails/`.

### Database migrations

```bash
npx wrangler d1 migrations apply miss-afro-austria --remote --config wrangler.toml
```

### Staff sign-in

1. Set `ADMIN_EMAILS` to the staff address. It defaults to `irokoawards@gmail.com`.
2. Run the command below from the project directory and enter a new staff password.
3. Save the printed hash as an encrypted Cloudflare Pages production secret named
   `ADMIN_PASSWORD_HASH`. Deploy after saving the secret, then open `/admin/login/`.

```bash
python3 -c 'import base64, getpass, hashlib, secrets; p = getpass.getpass("Staff password: "); assert len(p) >= 16, "Use at least 16 characters"; s = secrets.token_bytes(16); b = lambda x: base64.b64encode(x).decode(); print("pbkdf2$100000$" + b(s) + "$" + b(hashlib.pbkdf2_hmac("sha256", p.encode(), s, 100000)))'
```

The first successful staff sign-in creates or updates the staff account.

To use Resend, add the secret in Cloudflare Pages → Settings → Environment variables:
`RESEND_API_KEY`, and optionally `EMAIL_FROM` (a verified sender).

To change the admin recipient, update `ADMIN_EMAILS` in `wrangler.toml` and redeploy.

## Editing content

Most copy lives in one of two places:

- `src/data/site.js` — contact details, deadline, pillars, phases, looks, benefits,
  eligibility, requirements, FAQs.
- The page files in `src/pages/` — section copy.

Design tokens (colour, type, spacing) are at the top of `src/styles/global.css`.

### Replacing campaign imagery

The current hero and story crops are taken from the supplied 2027 campaign flyers. They
are intentionally used as an interim solution. Before the public campaign, replace them
with original high-resolution photography from a shoot:

- `src/assets/hero-portrait.jpg` — portrait for the homepage hero (portrait crop)
- `src/assets/about-portrait.jpg` — portrait for the story section
- `src/assets/poster-story.jpg`, `poster-apply.jpg`, `poster-activation.jpg` — campaign gallery
- `public/og.jpg` — 1200×630 social share image
- `public/brand/logo.png`, `logo.webp`, `logo-256.webp`, icons — official mark

Keep the same filenames and the site will pick them up. Run `npm run build` afterwards.

## Pre-launch checklist

- [ ] Configure `ADMIN_PASSWORD_HASH` and verify staff sign-in at `/admin/login/`.
- [ ] Complete the **imprint** with the registered company name, address, company register
      number and VAT ID (Austrian ECG/ECG requirements). The current imprint is marked
      pending.
- [ ] Add a `RESEND_API_KEY` and verified sender for live email delivery.
- [ ] Confirm the legal wording of the privacy policy, terms and photo consent with counsel.
- [ ] Confirm the application fee policy and refund/withdrawal wording.
- [ ] Add confirmed venue, date and ticket details when available.
- [ ] Add official social media handles (none were supplied in the source material).
- [ ] Replace interim campaign crops with original photography.
- [ ] Add a custom domain (e.g. `missafroaustria.com`) and update `site`/`robots.txt`.
- [ ] Optionally add privacy-friendly analytics (Plausible/Cloudflare Web Analytics) with
      consent.
- [ ] Review the roadmap dates against the organiser’s actual schedule.

## Project structure

```text
miss-afro-austria/
├─ functions/              # Pages Functions API, auth, admin, media
├─ migrations/             # D1 schema
├─ public/                 # static assets, fonts, icons, OG image, robots, manifest
├─ src/
│  ├─ assets/              # optimised source imagery
│  ├─ components/          # header, footer, hero sections, gallery, FAQ…
│  ├─ data/site.js         # editable page data
│  ├─ layouts/             # BaseLayout, PortalLayout, AdminLayout
│  ├─ pages/               # marketing, portal and admin routes
│  ├─ scripts/             # client portal and admin logic
│  └─ styles/              # design system + portal styles
├─ astro.config.mjs
├─ wrangler.toml
└─ package.json
```

## Next steps

See [`docs/features.md`](docs/features.md) for the competitor-inspired feature roadmap.
The application portal is now live; the next phases are the contestant directory and
journal, ticketing/livestream, press kit, EN/DE, alumni, public voting, merch and sponsor
reporting.

---

© 2026 Iroko Events International. Miss Afro Austria and the 2027 mark are used with
permission of the organiser.
