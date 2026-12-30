/**
 * Bakes the extension store into the build, so nothing about it runs at request
 * time (the site is a static export; see worker.ts):
 *
 * 1. Fetches the shared catalog.json published by openclip-extensions on GitHub
 *    Pages (the single source for listings, download counts, keywords, featured
 *    ids and metadata) and validates its schema version.
 * 2. Icons: any catalog extension without a local icon in public/icons/extensions
 *    is downloaded from openclip-extensions and the icon hash map is refreshed, so
 *    every `iconURL` points at a static file instead of the /api/v1/icon proxy.
 * 3. public/_api/extensions/catalog.json: the merged catalog (shared catalog +
 *    detail metadata synced from the same publish artifacts), featured ids and the
 *    site origin. The pages read it at build time and the Worker reads it for
 *    search, so both use one snapshot.
 * 4. public/_api/extensions/limit-<N>/page-<P>.json for every PREBUILT_LIMITS value,
 *    plus an out-of-range.json per limit for pages past the end. Built with the
 *    same pure functions the Worker uses for search (mergeCatalog +
 *    buildExtensionsPage), so the bytes match.
 *
 * Freshness: every catalog change rebuilds the site through the
 * openclip-extensions sync workflow and its commit to main.
 *
 * The catalog never falls back: if it can't be fetched or is malformed, the build
 * fails, so a deploy never bakes an empty store. A missing or empty featured list
 * falls back to CURATED_FEATURED_IDS. A missing icon only warns: that extension
 * keeps the /api/v1/icon proxy URL. Runs after sync-extensions (it reads the
 * synced metadata that script writes).
 */
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join, resolve, sep } from 'path';
import {
  OUT_OF_RANGE_PAGE_MARKER,
  PREBUILT_API_DIR,
  PREBUILT_CATALOG_PATH,
  PREBUILT_LIMITS,
  prebuiltOutOfRangePath,
  prebuiltPagePath,
} from '../src/lib/extensions-query';
import type { ExtensionItem } from '../src/lib/extensions';

const PUBLIC_DIR = join(__dirname, '../public');
const ICONS_DIR = join(PUBLIC_DIR, 'icons/extensions');
const ICON_HASHES_FILE = join(__dirname, '../src/lib/extension-icon-hashes.json');
const ATTEMPTS = 3;
const SUPPORTED_SCHEMA_VERSION = 1;
const TOKEN_HOSTS = new Set(['raw.githubusercontent.com', 'codeload.github.com', 'api.github.com', 'github.com']);
const ID_PATTERN = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i;

const REPO = 'ganeshmshetty/openclip-extensions';
const CATALOG_URL = 'https://ganeshmshetty.github.io/openclip-extensions/catalog.json';
const RAW_ICONS_URL = `https://raw.githubusercontent.com/${REPO}/main/published/icons`;
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

function requestHeaders(url: string): HeadersInit {
  const headers: HeadersInit = { 'User-Agent': 'OpenClip-Web-Build' };
  if (!token) return headers;
  try {
    if (TOKEN_HOSTS.has(new URL(url).hostname.toLowerCase())) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {}
  return headers;
}

async function fetchWithRetry(url: string, label: string): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, { headers: requestHeaders(url), signal: AbortSignal.timeout(15000) });
      if (res.ok) return res;
      lastError = new Error(`HTTP ${res.status}`);
      if (res.status === 404) break;
    } catch (err) {
      lastError = err;
    }
    if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  throw new Error(`[ExtensionsAPI] ${label} fetch failed: ${(lastError as Error).message}`);
}

async function fetchSharedCatalog(): Promise<Record<string, unknown>> {
  const payload = (await (await fetchWithRetry(CATALOG_URL, 'catalog.json')).json()) as Record<string, unknown>;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('[ExtensionsAPI] catalog.json is not a JSON object');
  }
  if (payload.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    throw new Error(
      `[ExtensionsAPI] catalog.json has unsupported schemaVersion ${String(payload.schemaVersion)} (expected ${SUPPORTED_SCHEMA_VERSION})`
    );
  }
  return payload;
}

/** Downloads icons the committed/synced set lacks; returns how many were added. */
async function bakeMissingIcons(ids: string[]): Promise<number> {
  mkdirSync(ICONS_DIR, { recursive: true });
  const root = resolve(ICONS_DIR);
  const validIds = [...new Set(ids.map((id) => id.toLowerCase()))].filter((id) =>
    ID_PATTERN.test(id) && !id.includes('..')
  );
  if (validIds.length !== ids.length) {
    console.warn('[ExtensionsAPI] ⚠ Ignoring catalog extension ids that are not valid file names');
  }
  const missing = validIds.filter((id) => !existsSync(join(ICONS_DIR, `${id}.svg`)));
  let added = 0;
  await Promise.all(
    missing.map(async (id) => {
      const dest = resolve(ICONS_DIR, `${id}.svg`);
      if (!dest.startsWith(`${root}${sep}`) || !dest.endsWith('.svg')) return;
      try {
        const svg = await (await fetchWithRetry(`${RAW_ICONS_URL}/${id}.svg`, `icon ${id}`)).text();
        if (!svg.trim().startsWith('<svg')) throw new Error('not an SVG');
        writeFileSync(dest, svg);
        added++;
      } catch (err) {
        console.warn(`[ExtensionsAPI] ⚠ ${(err as Error).message}; ${id} keeps the /api/v1/icon proxy URL`);
      }
    })
  );
  // Same format as scripts/sync-extensions.ts.
  const hashes = Object.fromEntries(
    readdirSync(ICONS_DIR)
      .filter((file) => file.endsWith('.svg'))
      .sort()
      .map((file) => [
        file.slice(0, -'.svg'.length).toLowerCase(),
        createHash('sha256').update(readFileSync(join(ICONS_DIR, file))).digest('hex').slice(0, 16),
      ])
  );
  writeFileSync(ICON_HASHES_FILE, `${JSON.stringify(hashes, null, 2)}\n`);
  return added;
}

function write(path: string, body: string) {
  const file = join(PUBLIC_DIR, path);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, body);
}

async function main() {
  const catalogData = await fetchSharedCatalog();

  const extensions = catalogData.extensions as ExtensionItem[] | undefined;
  if (!Array.isArray(extensions) || extensions.length === 0) {
    throw new Error('[ExtensionsAPI] catalog.json has no extensions; refusing to bake an empty store');
  }
  const seenIds = new Set<string>();
  for (const extension of extensions) {
    if (typeof extension?.id !== 'string' || !ID_PATTERN.test(extension.id) || extension.id.includes('..')) {
      throw new Error(`[ExtensionsAPI] catalog.json has an invalid extension id: ${JSON.stringify(extension?.id)}`);
    }
    const key = extension.id.toLowerCase();
    if (seenIds.has(key)) {
      throw new Error(`[ExtensionsAPI] catalog.json has a duplicate extension id: ${extension.id}`);
    }
    seenIds.add(key);
  }

  const addedIcons = await bakeMissingIcons(extensions.map((e) => e.id));

  // Imported only now: src/lib/extensions.ts reads the icon hash map at load time.
  const { mergeCatalog, parseFeaturedIds, CURATED_FEATURED_IDS } = await import('../src/lib/extensions');
  const { buildExtensionsPage } = await import('../src/lib/extensions-page');
  const { siteUrl } = await import('../src/lib/site');

  // Same rule as the runtime loader: missing or empty means the curated defaults.
  const parsedFeatured = parseFeaturedIds(catalogData.featured);
  const featuredIDs = parsedFeatured.length > 0 ? parsedFeatured : CURATED_FEATURED_IDS;
  const catalog = mergeCatalog(extensions);

  rmSync(join(PUBLIC_DIR, PREBUILT_API_DIR), { recursive: true, force: true });
  write(PREBUILT_CATALOG_PATH, JSON.stringify({ siteUrl, featuredIDs, catalog }));

  let files = 1;
  for (const limit of PREBUILT_LIMITS) {
    const first = buildExtensionsPage(catalog, featuredIDs, { q: '', filter: '', page: 1, limit }, siteUrl);
    for (let page = 1; page <= first.totalPages; page++) {
      const body = buildExtensionsPage(catalog, featuredIDs, { q: '', filter: '', page, limit }, siteUrl);
      write(prebuiltPagePath(limit, page), JSON.stringify(body));
      files++;
    }
    // Pages past the end: same body as the route returns, with page 0 as a placeholder.
    const outOfRange = JSON.stringify(
      buildExtensionsPage(catalog, featuredIDs, { q: '', filter: '', page: first.totalPages + 1, limit }, siteUrl)
    ).replace(`,"page":${first.totalPages + 1},"totalPages":`, OUT_OF_RANGE_PAGE_MARKER);
    if (!outOfRange.includes(OUT_OF_RANGE_PAGE_MARKER)) {
      throw new Error('[ExtensionsAPI] out-of-range template is missing its page marker');
    }
    write(prebuiltOutOfRangePath(limit), outOfRange);
    files++;
  }

  console.log(
    `[ExtensionsAPI] ✓ ${catalog.length} extensions, ${addedIcons} icons downloaded → ${files} files in public${PREBUILT_API_DIR}`
  );
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
