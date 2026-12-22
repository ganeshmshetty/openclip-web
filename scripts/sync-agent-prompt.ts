import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const PROMPT_URL = 'https://raw.githubusercontent.com/ganeshmshetty/openclip-extensions/main/AGENTS.md';
const promptPath = join(__dirname, '../public/agent-prompt.txt');
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

const PROMPT_HEADER = `# Instructions for AI Agent: Authoring OpenClip Extensions

You are an expert developer assistant specialized in creating extensions for OpenClip.
OpenClip is a native macOS floating-popup utility (Swift 6, macOS 14+, AppKit + SwiftUI) that turns selected text into instant actions.

## Context & Objectives
When asked to author or modify an OpenClip extension, you will generate or update a complete extension package:
1. \`openclip.json\` (the extension manifest file specifying actions, options, triggers, and effects).
2. Accompanying executable scripts (\`run.js\`, \`script.sh\`, \`script.py\`, \`run.applescript\`, etc.) if needed.
3. Proper permissions, icons, and localized labels.

## Authoritative Specification
Adhere strictly to the OpenClip Extension Manifest Specification below. Do NOT hallucinate keys, enum values, or effect types.

---

`;

async function main() {
  try {
    const headers: HeadersInit = { 'User-Agent': 'OpenClip-Web-Build' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(PROMPT_URL, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
    const spec = await res.text();
    if (!spec.trim()) throw new Error('GitHub returned an empty extension spec');

    const next = `${PROMPT_HEADER}${spec.trimEnd()}\n`;
    if (existsSync(promptPath) && readFileSync(promptPath, 'utf-8') === next) {
      console.log('[Agent Prompt] ✓ public/agent-prompt.txt is already up to date');
      return;
    }

    writeFileSync(promptPath, next, 'utf-8');
    console.log('[Agent Prompt] ✓ Successfully synced public/agent-prompt.txt from GitHub');
  } catch (err) {
    if (existsSync(promptPath)) {
      console.warn(`[Agent Prompt] ⚠ ${(err as Error).message}; using existing public/agent-prompt.txt`);
    } else {
      console.warn(`[Agent Prompt] ⚠ ${(err as Error).message}; no local public/agent-prompt.txt found`);
    }
  }
}

main();
