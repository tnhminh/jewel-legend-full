# Kim Cương Huyền Thoại — Full Production

Match-3 jewel game (Jewel Legend style) — **full option · offline · PWA · production server**.

Inspired by [Jewel Legend](https://play.google.com/store/apps/details?id=com.linkdesks.jewellegend) gameplay (not a copy of proprietary assets).

## Live (production)

| | URL |
|--|-----|
| **GitHub Pages (public)** | https://tnhminh.github.io/jewel-legend-full/ |
| **Repo** | https://github.com/tnhminh/jewel-legend-full |
| **Local prod** | `NODE_ENV=production PORT=8790 npm start` → `/health` |

Static Pages serves the full client (PWA offline). Express server adds helmet, compression, cache, health.

## Features (full)

| Area | Options |
|------|---------|
| Levels | **100** levels · 10 worlds · hard & boss |
| Match-3 | Swap · cascade · rocket · bomb · rainbow |
| Blockers | Ice (1–2 layers) · stone · holes |
| Economy | 💎 gems · shop · daily streak rewards |
| Lives | 5 lives · 20 min regen · buy refill |
| Boosters | Hammer · shuffle · rocket · bomb · rainbow · pre-level |
| Meta | Achievements · stats · tutorial · VI/EN |
| Audio | SFX + music bed (Web Audio) |
| Client | PWA (install + offline SW) |
| Server | Express · helmet · compression · cache |

## Quick start

```bash
cd jewel-legend
npm install
npm start
# open http://localhost:8788
```

```bash
npm run test:engine   # board smoke test
NODE_ENV=production npm run prod
```

### Docker

```bash
docker build -t jewel-legend .
docker run -p 8788:8788 jewel-legend
```

## Structure

```
jewel-legend/
  index.html
  server.js              # production HTTP
  sw.js / manifest       # PWA
  css/style.css
  js/                    # engine + UI
  scripts/test-engine.js
  Dockerfile
```

## Save data

`localStorage` key: `jewel_legend_full_v2`  
(Auto-migrates stars/progress from v1 when present.)

## License

Fan recreation for education/entertainment. Not affiliated with LinkDesks.
