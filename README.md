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

Production runs at **https://stackglint.net** on the VPS (187.77.185.134):

```
visitor → Cloudflare (HTTPS) → host nginx :443 → 127.0.0.1:3006 → web container (nginx) → /api/ → mailer container
```

| Container | Built from (`Dockerfile` target) | Does |
|---|---|---|
| `web`    | `web`    | nginx serving the static site on **127.0.0.1:3006** (localhost only), proxies `/api/` to the mailer |
| `mailer` | `mailer` | Node inquiry mailer (`server/`), sends contact-form emails over SMTP |

Every push to `main` runs `.github/workflows/deploy.yml`:

1. **build** — builds both images and pushes them to GHCR as `ghcr.io/stackglint/stg`
   (tags `web-<sha>`, `mailer-<sha>`, `web-latest`, `mailer-latest`).
2. **deploy** — checks the `APP_ENV` secret, uploads `docker-compose.yml`, `.env` (image tag) and
   `server/.env` to `~/stg`, logs the VPS in to GHCR temporarily, runs `docker compose pull && docker compose up -d`,
   and waits until both containers are healthy (prints their logs if not).

The VPS never builds anything and needs no source code. The workflow only touches `~/stg` and the
`stg` Compose project — never the host nginx, certificates or other apps.

### One-time setup (done by hand)

1. **Cloudflare**: DNS `A` records `stackglint.net` and `www` → `187.77.185.134`, Proxied.
   SSL/TLS mode **Full (strict)**. Create an Origin Certificate (SSL/TLS → Origin Server).
2. **VPS host nginx**:
   - certificate in `/etc/ssl/stg/origin.pem` and key in `/etc/ssl/stg/origin.key` (`chmod 600`)
   - `deploy/host-nginx/stg.net.conf` copied to `/etc/nginx/conf.d/stg.net.conf`
   - `nginx -t && systemctl reload nginx`
3. **VPS**: Docker Engine with the Compose plugin. Port 3006 stays closed to the internet (bound to 127.0.0.1).
4. **GitHub → Settings → Secrets and variables → Actions → Secrets**:

   | Secret | Value |
   |---|---|
   | `VPS_HOST` | `187.77.185.134` |
   | `VPS_PORT` | `22` (or your SSH port) |
   | `VPS_USER` | SSH user (root, or a user in the `docker` group) |
   | `VPS_PASSWORD` | SSH password |
   | `APP_ENV` | Gmail settings, e.g. below |

   ```env
   GMAIL_USER=stackglintt@gmail.com
   GMAIL_APP_PASSWORD=abcdefghijklmnop
   ```

   Get the App Password at myaccount.google.com/apppasswords (needs 2-Step Verification).
   Inquiries go to `GMAIL_USER`; add `MAIL_TO=other@address` to send them elsewhere.

### On the server

```bash
cd ~/stg                               # docker-compose.yml, .env, server/.env
docker compose ps
docker compose logs -f web
docker compose logs -f mailer          # "Gmail SMTP connection OK" on start
curl http://127.0.0.1:3006/healthz     # ok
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
