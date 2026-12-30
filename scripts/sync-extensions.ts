/**
 * Syncs the shared extension catalog published by openclip-extensions on GitHub
 * Pages into the website's build-time data:
 *
 * - Fetches catalog.json (listing fields, downloads, featured ids) and each
 *   extension's details/<id>.json (README, options, requirements, sub-actions).
 * - Writes src/docs/data/extensionsData.json in the same shape the store reads.
 * - Mirrors the published icons into public/icons/extensions so the site serves
 *   them from its own origin, pruning icons that are no longer in the catalog.
 *
 * Falls back to the committed extensionsData.json when the catalog is unreachable.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'fs';
import { join, resolve } from 'path';
import { createHash } from 'crypto';

const CATALOG_URL = 'https://ganeshmshetty.github.io/openclip-extensions/catalog.json';
const RAW_ICONS_URL =
  'https://raw.githubusercontent.com/ganeshmshetty/openclip-extensions/main/published/icons';
const SUPPORTED_SCHEMA_VERSION = 1;
const ATTEMPTS = 3;
const ICON_CONCURRENCY = 8;
const githubToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const TOKEN_HOSTS = new Set(['raw.githubusercontent.com', 'codeload.github.com', 'api.github.com', 'github.com']);
const ID_PATTERN = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i;

interface CatalogExtension {
  id: string;
  name?: string;
  description?: string;
  author?: string;
  version?: string;
  minOpenClipVersion?: string;
  icon?: string;
  iconURL?: string;
  downloadCount?: number;
  downloadURL?: string;
  sha256?: string;
  sizeBytes?: number;
  publishedAt?: string;
  addedAt?: string;
  keywords?: string[];
  details?: string;
}

interface CatalogPayload {
  schemaVersion?: number;
  generatedAt?: string;
  featured?: string[];
  extensions?: CatalogExtension[];
}

interface DetailsPayload {
  schemaVersion?: number;
  id?: string;
  name?: string;
  description?: string;
  author?: string;
  version?: string;
  minOpenClipVersion?: string;
  actionType?: string;
  sourceURL?: string;
  hasAuthoredReadme?: boolean;
  readmeMarkdown?: string;
  options?: SyncedOption[];
  requirements?: SyncedRequirements;
  subActions?: SyncedSubAction[];
}

interface SyncedOption {
  identifier: string;
  label?: string;
  type?: string;
  default?: unknown;
  values?: string[];
  description?: string;
}

interface SyncedSubAction {
  id?: string;
  title: string;
  type: string;
  icon?: string;
  description?: string;
}

interface SyncedRequirements {
  regex?: string;
  regexNegated?: boolean;
  minLength?: number;
  maxLength?: number;
  [key: string]: unknown;
}

interface SyncedExtensionData {
  id: string;
  pkgName: string;
  name: string;
  description: string;
  author: string;
  version: string;
  minOpenClipVersion: string;
  actionType: string;
  sourceURL: string;
  hasAuthoredReadme: boolean;
  readmeMarkdown: string;
  options: SyncedOption[];
  requirements?: SyncedRequirements;
  keywords: string[];
  subActions: SyncedSubAction[];
}

function requestHeaders(url: string): HeadersInit {
  const headers: HeadersInit = { 'User-Agent': 'OpenClip-Web-Build' };
  if (!githubToken) return headers;
  try {
    if (TOKEN_HOSTS.has(new URL(url).hostname.toLowerCase())) {
      headers.Authorization = `Bearer ${githubToken}`;
    }
  } catch {}
  return headers;
}

async function fetchWithRetry(url: string, label: string, timeoutMs = 30000): Promise<Response> {
  const headers = requestHeaders(url);

  let lastError: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return res;
      lastError = new Error(`HTTP ${res.status}`);
      if (res.status === 404) break;
    } catch (err) {
      lastError = err;
    }
    if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  throw new Error(`${label} fetch failed: ${(lastError as Error).message}`);
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

async function fetchCatalog(): Promise<CatalogExtension[]> {
  const payload = (await (await fetchWithRetry(CATALOG_URL, 'catalog.json')).json()) as CatalogPayload;
  if (payload?.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    throw new Error(
      `catalog.json has unsupported schemaVersion ${String(payload?.schemaVersion)} (expected ${SUPPORTED_SCHEMA_VERSION})`
    );
  }
  if (!Array.isArray(payload.extensions) || payload.extensions.length === 0) {
    throw new Error('catalog.json has no extensions');
  }
  const seen = new Set<string>();
  const extensions: CatalogExtension[] = [];
  for (const item of payload.extensions) {
    if (!item || typeof item.id !== 'string' || !ID_PATTERN.test(item.id) || item.id.includes('..')) {
      throw new Error(`catalog.json contains an invalid extension id: ${JSON.stringify(item?.id)}`);
    }
    const key = item.id.toLowerCase();
    if (seen.has(key)) throw new Error(`catalog.json contains duplicate extension id: ${item.id}`);
    seen.add(key);
    extensions.push(item);
  }
  return extensions;
}

function detailsURL(item: CatalogExtension): string {
  const rawPath = typeof item.details === 'string' && item.details.trim()
    ? item.details.trim()
    : `details/${item.id.toLowerCase()}.json`;
  const base = new URL(CATALOG_URL);
  const allowedPrefix = new URL('details/', CATALOG_URL).pathname;
  let resolved: URL;
  try {
    resolved = new URL(rawPath, base);
  } catch {
    throw new Error(`invalid details path for ${item.id}`);
  }
  if (
    resolved.origin !== base.origin ||
    !resolved.pathname.startsWith(allowedPrefix) ||
    !resolved.pathname.endsWith('.json')
  ) {
    throw new Error(`details path for ${item.id} must stay under ${allowedPrefix} on ${base.origin}`);
  }
  return resolved.toString();
}

async function fetchDetails(item: CatalogExtension): Promise<DetailsPayload> {
  const url = detailsURL(item);
  return (await (await fetchWithRetry(url, `details for ${item.id}`)).json()) as DetailsPayload;
}

function pkgNameFrom(item: CatalogExtension): string {
  if (item.downloadURL) {
    const match = item.downloadURL.match(/\/([^/]+)\.zip$/);
    if (match && match[1]) return decodeURIComponent(match[1]);
  }
  const suffix = item.id.split('.').pop() || item.id;
  return `${suffix}.openclipext`;
}

function synthesizeReadme(data: {
  name: string;
  description: string;
  author: string;
  version: string;
  minOpenClipVersion: string;
  actionType: string;
  options: SyncedOption[];
  requirements?: SyncedRequirements;
  subActions: SyncedSubAction[];
  keywords: string[];
}): string {
  const lines: string[] = [];

  lines.push(`# ${data.name}`);
  lines.push('');
  if (data.description) {
    lines.push(data.description);
    lines.push('');
  }

  lines.push('## Overview');
  lines.push('');
  lines.push(`- **Action Engine**: ${data.actionType}`);
  lines.push(`- **Author**: ${data.author}`);
  lines.push(`- **Version**: v${data.version}`);
  lines.push(`- **Minimum OpenClip Version**: v${data.minOpenClipVersion || '1.0.0'}`);
  lines.push('- **Platform Compatibility**: macOS 14+ (Sonoma & Sequoia)');
  lines.push('');

  if (data.subActions && data.subActions.length > 0) {
    lines.push('## Included Sub-Actions');
    lines.push('');
    lines.push('This action group includes multiple quick tools you can invoke individually:');
    lines.push('');
    for (const sub of data.subActions) {
      const typeLabel = sub.type ? ` (${sub.type})` : '';
      lines.push(`- **${sub.title}**${typeLabel}`);
    }
    lines.push('');
  }

  if (data.options && data.options.length > 0) {
    lines.push('## Configuration Options');
    lines.push('');
    lines.push('You can customize this extension in OpenClip Settings (⌘,) › Extensions:');
    lines.push('');
    lines.push('| Setting | Key | Type | Default | Choices / Details |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');

    for (const opt of data.options) {
      const label = opt.label || opt.identifier;
      const key = `\`${opt.identifier}\``;
      const optType = opt.type || 'string';
      const defaultVal = opt.default !== undefined ? `\`${String(opt.default)}\`` : '*(none)*';
      let details = opt.description || '';
      if (opt.values && Array.isArray(opt.values) && opt.values.length > 0) {
        if (opt.values.length <= 6) {
          details = opt.values.map((v) => `\`${v}\``).join(', ');
        } else {
          details = `${opt.values.slice(0, 5).map((v) => `\`${v}\``).join(', ')} (+${opt.values.length - 5} more)`;
        }
      }
      lines.push(`| **${label}** | ${key} | ${optType} | ${defaultVal} | ${details || '—'} |`);
    }
    lines.push('');
  }

  if (data.requirements) {
    const reqs: string[] = [];
    if (data.requirements.regex) {
      reqs.push(`- **Pattern Match**: Text must ${data.requirements.regexNegated ? 'not ' : ''}match regex: \`${data.requirements.regex}\``);
    }
    if (typeof data.requirements.minLength === 'number') {
      reqs.push(`- **Minimum Length**: ${data.requirements.minLength} characters`);
    }
    if (typeof data.requirements.maxLength === 'number') {
      reqs.push(`- **Maximum Length**: ${data.requirements.maxLength} characters`);
    }

    if (reqs.length > 0) {
      lines.push('## Activation Filters');
      lines.push('');
      lines.push('OpenClip only displays this action when the selected text satisfies these conditions:');
      lines.push('');
      lines.push(reqs.join('\n'));
      lines.push('');
    }
  }

  lines.push('## How to Use');
  lines.push('');
  lines.push(`1. Select text in any macOS application (Safari, Notes, Messages, Terminal, Xcode, etc.).`);
  lines.push(`2. Click the **${data.name}** button in the floating OpenClip popup bar, or press your global command palette shortcut (\`⌥⌘C\`).`);
  lines.push(`3. OpenClip executes the action instantly in the background with zero background memory bloat.`);
  lines.push('');

  return lines.join('\n');
}

function normalizeOptions(detail: DetailsPayload): SyncedOption[] {
  if (!Array.isArray(detail.options)) return [];
  return detail.options
    .filter((o) => o && typeof o.identifier === 'string')
    .map((o) => ({
      identifier: o.identifier,
      label: o.label || o.identifier,
      type: o.type || 'string',
      default: o.default,
      values: Array.isArray(o.values) ? o.values : undefined,
      description: o.description || '',
    }));
}

function normalizeSubActions(detail: DetailsPayload): SyncedSubAction[] {
  if (!Array.isArray(detail.subActions)) return [];
  return detail.subActions
    .filter((sa) => sa && typeof sa === 'object')
    .map((sa) => ({
      id: sa.id,
      title: sa.title || sa.id || 'Action',
      type: sa.type || 'action',
      icon: sa.icon,
      ...(sa.description ? { description: sa.description } : {}),
    }));
}

function buildExtension(item: CatalogExtension, detail: DetailsPayload): SyncedExtensionData {
  const id = item.id;
  const pkgName = pkgNameFrom(item);
  const name = detail.name || item.name || id.split('.').pop() || id;
  const description = detail.description ?? item.description ?? '';
  const author = detail.author || item.author || 'OpenClip Team';
  const version = detail.version || item.version || '1.0.0';
  const minOpenClipVersion = detail.minOpenClipVersion || item.minOpenClipVersion || '1.0.0';
  const actionType = detail.actionType || 'Native Action';
  const options = normalizeOptions(detail);
  const subActions = normalizeSubActions(detail);
  const requirements = detail.requirements;
  const keywords = Array.isArray(item.keywords)
    ? item.keywords
    : Array.isArray((detail as { keywords?: unknown }).keywords)
      ? ((detail as { keywords: string[] }).keywords)
      : [];

  const authored = typeof detail.readmeMarkdown === 'string' ? detail.readmeMarkdown.trim() : '';
  const hasAuthoredReadme = authored.length > 0 && detail.hasAuthoredReadme !== false;
  const readmeMarkdown =
    authored ||
    synthesizeReadme({
      name,
      description,
      author,
      version,
      minOpenClipVersion,
      actionType,
      options,
      requirements,
      subActions,
      keywords,
    });

  return {
    id,
    pkgName,
    name,
    description,
    author,
    version,
    minOpenClipVersion,
    actionType,
    sourceURL:
      detail.sourceURL ||
      `https://github.com/ganeshmshetty/openclip-extensions/tree/main/raw/${pkgName}`,
    hasAuthoredReadme,
    readmeMarkdown,
    options,
    requirements,
    keywords,
    subActions,
  };
}

async function fetchIcon(item: CatalogExtension): Promise<string | null> {
  const id = item.id.toLowerCase();
  const sources = [`${RAW_ICONS_URL}/${encodeURIComponent(id)}.svg`];
  if (typeof item.iconURL === 'string') {
    try {
      const parsed = new URL(item.iconURL);
      if (parsed.protocol === 'https:') sources.push(parsed.toString());
    } catch {}
  }

  for (const url of sources) {
    try {
      const svg = await (await fetchWithRetry(url, `icon ${id}`, 20000)).text();
      if (svg.trim().startsWith('<svg')) return svg;
    } catch {}
  }
  return null;
}

async function syncIcons(catalog: CatalogExtension[], webRoot: string): Promise<string[]> {
  const targetDir = join(webRoot, 'public/icons/extensions');
  mkdirSync(targetDir, { recursive: true });

  const root = resolve(targetDir);
  const catalogIds = new Set(catalog.map((item) => item.id.toLowerCase()));
  let pruned = 0;
  for (const file of readdirSync(targetDir)) {
    if (file.endsWith('.svg') && !catalogIds.has(file.slice(0, -4).toLowerCase())) {
      rmSync(join(targetDir, file), { force: true });
      pruned += 1;
    }
  }

  let downloaded = 0;
  let unchanged = 0;
  let keptExisting = 0;
  const failed: string[] = [];

  await mapLimit(catalog, ICON_CONCURRENCY, async (item) => {
    const id = item.id.toLowerCase();
    const file = resolve(targetDir, `${id}.svg`);
    if (!file.startsWith(`${root}/`) || !file.endsWith('.svg')) {
      failed.push(id);
      return;
    }
    const svg = await fetchIcon(item);
    if (!svg) {
      if (existsSync(file)) {
        keptExisting += 1;
      } else {
        failed.push(id);
      }
      return;
    }
    if (existsSync(file) && readFileSync(file, 'utf-8') === svg) {
      unchanged += 1;
      return;
    }
    writeFileSync(file, svg);
    downloaded += 1;
  });

  const icons = readdirSync(targetDir)
    .filter((file) => file.endsWith('.svg'))
    .map((file) => file.slice(0, -4).toLowerCase())
    .sort();

  console.log(
    `[Extensions Sync] ✓ ${icons.length} icons in public/icons/extensions` +
      ` (${downloaded} updated, ${unchanged} unchanged` +
      (keptExisting ? `, ${keptExisting} kept after download failure` : '') +
      (pruned ? `, ${pruned} pruned` : '') +
      ')'
  );
  if (failed.length > 0) {
    console.warn(
      `[Extensions Sync] ⚠ ${failed.length} icon(s) unavailable; retaining /api/v1/icon fallback: ${failed.slice(0, 5).join(', ')}${failed.length > 5 ? ', …' : ''}`
    );
  }
  return icons;
}

async function syncExtensions(): Promise<void> {
  const webRoot = resolve(__dirname, '../');
  const outputDir = join(webRoot, 'src/docs/data');
  const outputFile = join(outputDir, 'extensionsData.json');

  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const existingMap = new Map<string, SyncedExtensionData>();
  if (existsSync(outputFile)) {
    try {
      const existingData = JSON.parse(readFileSync(outputFile, 'utf-8'));
      if (existingData.extensions && typeof existingData.extensions === 'object') {
        for (const [key, val] of Object.entries(existingData.extensions)) {
          existingMap.set(key.toLowerCase(), val as SyncedExtensionData);
        }
      }
    } catch {}
  }

  let catalog: CatalogExtension[];
  try {
    catalog = await fetchCatalog();
  } catch (err) {
    console.warn(`[Extensions Sync] ⚠ ${(err as Error).message}; using cached data.`);
    if (existingMap.size > 0) return;
    throw new Error('No extension data available from GitHub Pages and no cached extensionsData.json', {
      cause: err,
    });
  }

  console.log(`[Extensions Sync] Fetched shared catalog with ${catalog.length} extensions`);
  const results: Record<string, SyncedExtensionData> = {};
  const missing: string[] = [];
  await mapLimit(catalog, ICON_CONCURRENCY, async (item) => {
    try {
      const detail = await fetchDetails(item);
      const data = buildExtension(item, detail);
      results[data.id.toLowerCase()] = data;
      results[data.id] = data;
    } catch (err) {
      const cached = existingMap.get(item.id.toLowerCase());
      if (cached) {
        console.warn(
          `[Extensions Sync] ⚠ ${item.id}: ${(err as Error).message}; keeping cached details.`
        );
        results[cached.id.toLowerCase()] = cached;
        results[cached.id] = cached;
      } else {
        missing.push(item.id);
        console.error(`[Extensions Sync] Error processing ${item.id}:`, err);
      }
    }
  });

  if (missing.length > 0) {
    throw new Error(
      `Could not fetch details for ${missing.length} extension(s) with no cached copy: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', …' : ''}. Leaving extensionsData.json unchanged.`
    );
  }

  const builtCount = Object.keys(results).length;
  if (builtCount === 0) {
    if (existingMap.size > 0) {
      console.warn('[Extensions Sync] ⚠ No extension details fetched; using cached data.');
      return;
    }
    throw new Error('No extension details could be fetched and no cached extensionsData.json');
  }

  const icons = await syncIcons(catalog, webRoot);
  const sortedResults = Object.fromEntries(
    Object.entries(results).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  );
  const uniqueCount = new Set(Object.keys(results).map((key) => key.toLowerCase())).size;
  const payload = {
    count: uniqueCount,
    icons,
    extensions: sortedResults,
  };

  writeFileSync(outputFile, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(
    `[Extensions Sync] ✓ Successfully synchronized ${uniqueCount} extensions to ${outputFile}`
  );
}

async function main() {
  await syncExtensions();
  const iconsDir = join(__dirname, '../public/icons/extensions');
  const iconHashes = Object.fromEntries(
    readdirSync(iconsDir).filter((file) => file.endsWith('.svg')).sort().map((file) => [
      file.slice(0, -4).toLowerCase(),
      createHash('sha256').update(readFileSync(join(iconsDir, file))).digest('hex').slice(0, 16),
    ])
  );
  writeFileSync(join(__dirname, '../src/lib/extension-icon-hashes.json'), `${JSON.stringify(iconHashes, null, 2)}\n`);
}

main().catch((err) => {
  console.error(`[Extensions Sync] ✗ ${(err as Error).message}`);
  process.exit(1);
});
