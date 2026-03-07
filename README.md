# Touch Grass

A funny meme website you can link in replies. Features a dramatic 3D scene where the user reaches out and touches grass. Built with Rails + Three.js + Stimulus.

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

## Requirements

- Ruby 3.3+
- Node (for Tailwind CSS compilation)
- SQLite (default, minimal usage)
