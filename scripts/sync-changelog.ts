import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const CHANGELOG_URL = 'https://raw.githubusercontent.com/ganeshmshetty/openclip/main/CHANGELOG.md';
const webChangelog = join(__dirname, '../CHANGELOG.md');
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

async function main() {
  try {
    const headers: HeadersInit = { 'User-Agent': 'OpenClip-Web-Build' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(CHANGELOG_URL, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
    const next = await res.text();
    if (!next.trim()) throw new Error('GitHub returned an empty CHANGELOG.md');

    if (existsSync(webChangelog) && readFileSync(webChangelog, 'utf-8') === next) {
      console.log('[Changelog] ✓ CHANGELOG.md is already up to date');
      return;
    }

    writeFileSync(webChangelog, next, 'utf-8');
    console.log('[Changelog] ✓ Successfully synced CHANGELOG.md from GitHub');
  } catch (err) {
    if (existsSync(webChangelog)) {
      console.warn(`[Changelog] ⚠ ${(err as Error).message}; using existing web/CHANGELOG.md`);
    } else {
      console.warn(`[Changelog] ⚠ ${(err as Error).message}; no local CHANGELOG.md found`);
    }
  }
}

main();
