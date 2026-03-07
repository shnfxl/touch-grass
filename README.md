# Touch Grass

A meme website you can link in replies. Features a 3D scene where the user reaches out and touches grass. Built with Rails + Three.js + Stimulus.

## Setup

```bash
bundle install
bin/rails db:prepare
bin/dev
```

Visit `http://localhost:3000`

## Features

- Interactive 3D scene with procedural grass and a low-poly hand
- Mouse/touch parallax camera movement
- Tap/click to "touch grass" with satisfying grass animation
- Random funny confirmation messages
- Copy link button for sharing
- `?for=username` query param for personalized messages
- WebGL fallback for unsupported devices
- Mobile-first, fast-loading

## Tech Stack

- Ruby on Rails 8.1 (importmap, Tailwind CSS)
- Three.js (procedural 3D scene)
- Stimulus (scene lifecycle management)
- No React, no build step beyond Tailwind

## Deployment

Works on any standard Rails host. Optimized for:
- Render
- Fly.io
- Railway
- Vercel (with Rails adapter)

```bash
RAILS_ENV=production bin/rails assets:precompile
```

### Hetzner + Namecheap (this repo)

1. Provision a Hetzner Ubuntu server and install Docker + Docker Compose plugin + Nginx + Certbot.
2. Copy env file and set secrets:
```bash
cp .env.example .env
# set RAILS_MASTER_KEY and adjust host/thread values if needed
```
3. Start app container:
```bash
docker compose up -d --build
```
4. Before DNS/SSL is ready, use `nginx-initial.conf`:
```bash
sudo cp nginx-initial.conf /etc/nginx/sites-available/touchgrass
sudo ln -sf /etc/nginx/sites-available/touchgrass /etc/nginx/sites-enabled/touchgrass
sudo nginx -t && sudo systemctl reload nginx
```
5. In Namecheap:
   - Set nameservers correctly (Namecheap BasicDNS or Hetzner DNS, pick one authority).
   - Add `A` records for `@` and `www` to your Hetzner server IP.
6. After DNS resolves publicly:
```bash
dig @1.1.1.1 NS touchgrass.gdn +short
dig @1.1.1.1 A touchgrass.gdn +short
```
7. Issue SSL and switch to `nginx.conf`:
```bash
sudo certbot --nginx -d touchgrass.gdn -d www.touchgrass.gdn
sudo cp nginx.conf /etc/nginx/sites-available/touchgrass
sudo nginx -t && sudo systemctl reload nginx
```
8. Verify:
```bash
curl -I https://touchgrass.gdn
curl -fsS https://touchgrass.gdn/up
```

Automated helper:
```bash
script/deploy.sh deploy root@<hetzner-ip>
CERTBOT_EMAIL=you@example.com script/deploy.sh enable-ssl root@<hetzner-ip> touchgrass.gdn www.touchgrass.gdn
```

## Requirements

- Ruby 3.3+
- Node (for Tailwind CSS compilation)
- SQLite (default, minimal usage)
