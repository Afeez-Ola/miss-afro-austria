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

A fully static, editorial marketing site with:

- **Home** — hero, live countdown to 28 February 2027, legacy story, three pillars,
  four-phase roadmap, the four looks, benefits, eligibility, campaign gallery with
  lightbox, partner tiers, FAQ and final application call.
- **The story** — the 2001 Budapest legacy, the 2027 vision and purpose beyond the crown.
- **Experience** — selection criteria, what to prepare, roadmap, bootcamp and finale.
- **Apply** — eligibility, requirements, a complete application form with photo uploads
  and a branded thank-you page.
- **Partners** — partnership proposition, audience, tiers and contact routes.
- **Contact** — official channels, application/partnership/press notes and full FAQ.
- **Legal** — privacy policy, terms and imprint.
- **SEO** — canonical URLs, Open Graph/Twitter cards, JSON-LD (Organization + FAQ),
  sitemap, robots.txt and a web manifest.

No analytics, no advertising cookies, no third-party JavaScript. Fonts are self-hosted.

## Tech stack

- [Astro 5](https://astro.build) — static build, zero client framework
- Custom CSS design system — plum, champagne gold, ivory and Austrian crimson
- Self-hosted variable fonts — Bodoni Moda + Jost
- Astro Assets for responsive WebP images
- Vanilla JS for the countdown, mobile menu, reveals, lightbox and form validation
- Deployed on Cloudflare Pages from GitHub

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

## Deployment

Cloudflare Pages is connected to this GitHub repository:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/` |
| Node version | 22 |

Every push to `main` triggers a production deployment. Pull requests create preview
deployments.

To change the canonical domain, update **both**:

1. `site` in `astro.config.mjs`
2. The sitemap URL in `public/robots.txt`

Then add the custom domain in Cloudflare Pages → Custom domains.

## The application form

The form posts to [FormSubmit](https://formsubmit.co) and is delivered to
`irokoawards@gmail.com`. It includes a honeypot, native validation, age check, word-count
check, 5 MB photo limit and a redirect to `/thank-you/`.

**Before launch, activate the form:** submit one real test application from the live site.
FormSubmit sends an activation email to `irokoawards@gmail.com`; click the activation link
inside it. Until that happens, the first submission may be held. After activation,
submissions and photo attachments arrive as a table email.

To change the recipient, update the `action` URL in
`src/components/ApplicationForm.astro` and the contact details in `src/data/site.js`.

> Note: FormSubmit supports attachments, but very large total attachments can be rejected.
> The form asks for max 5 MB per photo and offers an email/portfolio-link fallback.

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

- [ ] Activate the FormSubmit form with a test submission.
- [ ] Complete the **imprint** with the registered company name, address, company register
      number and VAT ID (Austrian ECG/ECG requirements). The current imprint is marked
      pending.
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
├─ public/                  # static assets, fonts, icons, OG image, robots, manifest
├─ src/
│  ├─ assets/               # optimised source imagery
│  ├─ components/           # header, footer, hero sections, form, gallery, FAQ…
│  ├─ data/site.js          # editable page data
│  ├─ layouts/BaseLayout.astro
│  ├─ pages/                # routes
│  └─ styles/global.css     # design system
├─ astro.config.mjs
└─ package.json
```

## Next steps

See [`docs/features.md`](docs/features.md) for the competitor-inspired feature roadmap:
application portal, contestant directory, voting, ticketing/livestream, news, alumni,
multilingual support and sponsor reporting.

---

© 2026 Iroko Events International. Miss Afro Austria and the 2027 mark are used with
permission of the organiser.
