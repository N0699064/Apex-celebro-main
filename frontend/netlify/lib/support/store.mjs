// Storage for the support portal.
//
// Production: Netlify Blobs (free, built into Netlify, no extra account or credentials:
// a Netlify function gets access to its own site's blob stores automatically).
// Local dev: JSON files on disk (SUPPORT_STORE=file, SUPPORT_STORE_DIR=...).
// Tests: in-memory.
//
// Every store exposes the same small async API:
//   getJSON(key) -> object | null        setJSON(key, value)
//   getBinary(key) -> {data: Buffer, metadata} | null
//   setBinary(key, buffer, metadata)     del(key)
//   listKeys(prefix) -> string[] (sorted)
import fs from 'node:fs/promises';
import path from 'node:path';

export const STORE_NAME = 'apex-support';

export function createMemoryStore() {
  const json = new Map();
  const bin = new Map();
  return {
    kind: 'memory',
    async getJSON(key) { return json.has(key) ? structuredClone(json.get(key)) : null; },
    async setJSON(key, value) { json.set(key, structuredClone(value)); },
    async getBinary(key) { return bin.get(key) || null; },
    async setBinary(key, data, metadata = {}) { bin.set(key, { data: Buffer.from(data), metadata }); },
    async del(key) { json.delete(key); bin.delete(key); },
    async listKeys(prefix = '') {
      return [...new Set([...json.keys(), ...bin.keys()])].filter((k) => k.startsWith(prefix)).sort();
    },
  };
}

// Keys can contain "/" and other characters; encode each key into one safe file name.
const enc = (key) => Buffer.from(key).toString('base64url');
const dec = (name) => Buffer.from(name, 'base64url').toString();

export function createFileStore(dir) {
  const ready = fs.mkdir(dir, { recursive: true });
  const file = (key) => path.join(dir, enc(key));
  return {
    kind: 'file',
    async getJSON(key) {
      await ready;
      try { return JSON.parse(await fs.readFile(`${file(key)}.json`, 'utf8')); } catch { return null; }
    },
    async setJSON(key, value) {
      await ready;
      const tmp = `${file(key)}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(value));
      await fs.rename(tmp, `${file(key)}.json`);
    },
    async getBinary(key) {
      await ready;
      try {
        const data = await fs.readFile(`${file(key)}.bin`);
        const metadata = JSON.parse(await fs.readFile(`${file(key)}.meta`, 'utf8'));
        return { data, metadata };
      } catch { return null; }
    },
    async setBinary(key, data, metadata = {}) {
      await ready;
      await fs.writeFile(`${file(key)}.bin`, data);
      await fs.writeFile(`${file(key)}.meta`, JSON.stringify(metadata));
    },
    async del(key) {
      await ready;
      await Promise.all(['.json', '.bin', '.meta'].map((ext) => fs.rm(`${file(key)}${ext}`, { force: true })));
    },
    async listKeys(prefix = '') {
      await ready;
      const names = await fs.readdir(dir);
      const keys = new Set();
      for (const n of names) {
        const m = n.match(/^(.+)\.(json|bin)$/);
        if (m) keys.add(dec(m[1]));
      }
      return [...keys].filter((k) => k.startsWith(prefix)).sort();
    },
  };
}

// Netlify Blobs site stores are shared by every deploy of a site, previews included. To keep
// test data and test accounts out of production, only the production context uses
// "apex-support"; other contexts use "apex-support-<context>" (for example
// "apex-support-deploy-preview"). SUPPORT_STORE_NAME overrides this.
export function supportStoreName(env = process.env) {
  if (env.SUPPORT_STORE_NAME) return env.SUPPORT_STORE_NAME;
  const context = env.CONTEXT || '';
  if (!context || context === 'production') return STORE_NAME;
  return `${STORE_NAME}-${context.replace(/[^a-z0-9-]/gi, '-')}`;
}

export async function createNetlifyStore(options = {}, env = process.env) {
  const { getStore } = await import('@netlify/blobs');
  const store = getStore({ name: supportStoreName(env), consistency: 'strong', ...options });
  return {
    kind: 'netlify',
    async getJSON(key) { return (await store.get(key, { type: 'json' })) ?? null; },
    async setJSON(key, value) { await store.setJSON(key, value); },
    async getBinary(key) {
      const r = await store.getWithMetadata(key, { type: 'arrayBuffer' });
      return r ? { data: Buffer.from(r.data), metadata: r.metadata || {} } : null;
    },
    async setBinary(key, data, metadata = {}) { await store.set(key, data, { metadata }); },
    async del(key) { await store.delete(key); },
    async listKeys(prefix = '') {
      const { blobs } = await store.list({ prefix });
      return blobs.map((b) => b.key).sort();
    },
  };
}

let cached;
// Picks the store from the environment. SUPPORT_STORE=file|memory|netlify (default netlify).
export async function getSupportStore(env = process.env) {
  if (cached) return cached;
  const kind = env.SUPPORT_STORE || 'netlify';
  if (kind === 'memory') cached = createMemoryStore();
  else if (kind === 'file') cached = createFileStore(env.SUPPORT_STORE_DIR || path.resolve('.support-data'));
  else {
    const opts = env.NETLIFY_SITE_ID && env.NETLIFY_AUTH_TOKEN && !env.NETLIFY_BLOBS_CONTEXT
      ? { siteID: env.NETLIFY_SITE_ID, token: env.NETLIFY_AUTH_TOKEN }
      : {};
    cached = await createNetlifyStore(opts, env);
  }
  return cached;
}
