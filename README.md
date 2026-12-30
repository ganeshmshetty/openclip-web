# OpenClip website

Marketing site and docs for OpenClip. The site is a Next.js App Router app that exports static files to `out/`. Cloudflare Workers Static Assets serves the files, and `worker.ts` handles the routes that need a request at runtime.

## Commands

```bash
bun dev            # pages only at http://localhost:3000
bun run lint
bun run build      # sync content and export the site to out/
bun run preview    # build and serve the site like production at http://localhost:8787
bun run deploy     # build and deploy to Cloudflare Workers
```

Run `bun run preview` before shipping. It serves `out/` with `public/_headers`, `public/_redirects`, and the Worker routes.

## Deployment

Workers Builds runs `bun run build`, then `npx wrangler deploy`. Config lives in `wrangler.jsonc`. Previews run `npx wrangler versions upload`.

Next.js writes every page to `out/` as HTML, RSC payloads, OG images, the sitemap, and `/api/v1/stars`. Static Assets serves those files without running the Worker. A page is as fresh as the last deploy.

The Worker handles these routes through `run_worker_first` and `src/worker/`:

- `/api/v1/extensions` serves prebuilt JSON from `scripts/build-extensions-api.ts` or searches the baked catalog.
- `/api/v1/icon/:id` serves a baked icon or falls back to the upstream icon.
- `/download` redirects to the latest GitHub release.

The build fails when the shared extensions catalog on GitHub Pages cannot be fetched or is malformed. Optional syncs fall back to committed copies.

### Environment

| Name | Scope | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | build | Canonical origin. Defaults to `https://www.getopenclip.app`. |
| `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` | build | Cloudflare Web Analytics beacon. The build omits it when unset. |
| `GITHUB_TOKEN` | Worker and build | Raises GitHub rate limits for `/download` and build-time fetches. |

Set the Worker secret with `bunx wrangler secret put GITHUB_TOKEN`.

The extensions publish workflow dispatches `sync-extensions` here. It fetches the shared `catalog.json` and `details/<id>.json` from the `openclip-extensions` GitHub Pages deployment, mirrors published icons, regenerates `extension-icon-hashes.json` and `extensionsData.json`, and pushes to `main`. That push triggers the Cloudflare build.
