# StackGlint website

Company website for **StackGlint**: intelligent solutions, from code to cloud.

## Stack

- **Next.js 15** (App Router, static export) + **React 19** + **TypeScript**
- **Tailwind CSS 4** for styling, with design tokens in `app/globals.css`
- **Motion** (formerly Framer Motion) for animations
- Self-hosted fonts via **Fontsource**: Outfit, Manrope, JetBrains Mono

## Develop

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static site in ./out
npm run typecheck
```

## Project structure

```
app/
  layout.tsx       fonts, SEO and social metadata
  page.tsx         page composition
  globals.css      Tailwind theme tokens and a few custom effects
components/
  Header.tsx       sticky nav, mobile menu, ⌘K command palette
  Hero.tsx         headline, deploy log
  Globe.tsx        draggable canvas globe with orbiting service icons
  StackLayers.tsx  3D service stack with tabs
  IdeaSection.tsx  idea -> product animation and project planner
  Work.tsx         project showcase with filters (data in lib/content.ts → PROJECTS)
  Sections.tsx     trust band, elements table, pipeline, how we work, contact, footer
  Dropdown.tsx     animated, accessible select used in the contact form
  StackLogo.tsx    brand logo tiles for the elements table
  ui.tsx           logo, icons, buttons, chips, section headings
lib/
  content.ts       all site copy (edit text here)
  site.ts          email, site URL, inquiry endpoint
  stackIcons.ts    brand logo paths (Simple Icons, CC0)
server/            inquiry mailer (Node + nodemailer, SMTP)
  brand.ts         generated logo and icon vectors
  geo.json         world map data for the globe
public/            favicon, Apple touch icon, social share image
```

## Edit content

All text (services, stages, tech, planner options, projects) lives in `lib/content.ts`.
Project screenshots live in `public/work/` (1200×750 WebP). To add a project, add an image there and an entry to `PROJECTS`.
The contact email lives in `lib/site.ts`.

## Deploy (VPS, Docker)

Production runs at **https://stackglint.net** on the VPS (187.77.185.134) with Docker Compose, behind Cloudflare.
nginx config lives in `deploy/nginx/` (site, Cloudflare real-IP ranges, security headers).

| Container | Built from (`Dockerfile` target) | Does |
|---|---|---|
| `web`    | `web`    | nginx serving the static export over HTTPS (Cloudflare Origin Certificate), proxies `/api/` to the mailer |
| `mailer` | `mailer` | Node inquiry mailer (`server/`), sends contact-form emails over SMTP |

Every push to `main` runs `.github/workflows/deploy.yml`: typecheck + build, then
upload the project to `~/stg` (the SSH user's home, e.g. `/root/stg`) over SSH (password auth), write `server/.env`
and `deploy/certs/` from secrets, and run `docker compose up -d --build`.

### One-time setup

1. **Cloudflare**
   - DNS: `A` records `stackglint.net` and `www` → `187.77.185.134`, **Proxied** (orange cloud).
   - SSL/TLS → Overview: mode **Full (strict)**. Edge Certificates: turn on **Always Use HTTPS**.
   - SSL/TLS → Origin Server → **Create Certificate** (RSA, hostnames `stackglint.net`, `*.stackglint.net`,
     PEM). Copy the certificate into the `CF_ORIGIN_CERT` secret and the private key into `CF_ORIGIN_KEY`
     (the key is shown only once).
2. **VPS**: install Docker Engine with the Compose plugin; open ports 80 and 443 (TCP).
   If `VPS_USER` is not root, add it to the `docker` group. Password SSH login must be enabled.
3. **GitHub → Settings → Secrets and variables → Actions → Secrets**:

   | Secret | Value |
   |---|---|
   | `VPS_HOST` | `187.77.185.134` |
   | `VPS_PORT` | `22` (or your SSH port) |
   | `VPS_USER` | SSH user |
   | `VPS_PASSWORD` | SSH password |
   | `APP_ENV` | full contents of `server/.env` (see below) |
   | `CF_ORIGIN_CERT` | Cloudflare Origin Certificate (PEM, starts with `-----BEGIN CERTIFICATE-----`) |
   | `CF_ORIGIN_KEY` | its private key (PEM, starts with `-----BEGIN PRIVATE KEY-----`) |

   `APP_ENV` example (Gmail with an App Password):

   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=you@gmail.com
   SMTP_PASS=your16charapppassword
   MAIL_TO=you@gmail.com
   MAIL_FROM=you@gmail.com
   ```

   `ALLOWED_ORIGINS`, `TRUST_PROXY` and `PORT` are set in `docker-compose.yml`.
4. **Settings → Pages**: disable GitHub Pages if it was enabled before.

### On the server

```bash
cd ~/stg
docker compose ps
docker compose logs -f web      # nginx access/errors
docker compose exec web nginx -t
docker compose logs -f mailer   # "SMTP connection OK" on start
```

## Inquiry form email (SMTP)

The contact form posts to `/api/inquiry`; nginx forwards it to the mailer in
`server/`, which sends the inquiry over SMTP with Reply-To set to the visitor.
It validates input, has a spam honeypot, rate-limits per IP and only accepts
requests from `ALLOWED_ORIGINS`. For Gmail, use an App Password
(myaccount.google.com/apppasswords, requires 2-Step Verification).

If `NEXT_PUBLIC_INQUIRY_ENDPOINT` is empty at build time, the form falls back to
opening the visitor's email app with the brief filled in.

Local test without Docker:

```bash
cd server && npm install && cp .env.example .env   # fill in, ALLOWED_ORIGINS=http://localhost:3000
npm start
# other terminal, project root:
NEXT_PUBLIC_INQUIRY_ENDPOINT=http://localhost:8787/inquiry npm run dev
```
