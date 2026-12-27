// Writes releases.json: release images of the Acurast node with their Docker Hub push times.
// Docker Hub sends no CORS headers, so the page cannot ask it directly; a scheduled GitHub Action runs this.
import { readFile, writeFile } from 'node:fs/promises';

const REPOS = { mainnet: 'acurast/node-mainnet', canary: 'acurast/node-canary' };
const KEEP = 8;
const FILE = new URL('../releases.json', import.meta.url);

const out = {};
for (const [net, repo] of Object.entries(REPOS)) {
  const r = await fetch(`https://hub.docker.com/v2/repositories/${repo}/tags?page_size=100&ordering=last_updated`);
  if (!r.ok) throw new Error(`${repo}: HTTP ${r.status}`);
  const list = (await r.json()).results
    .filter((t) => /^acurast-v\d+\.\d+\.\d+$/.test(t.name) && t.tag_last_pushed)
    .map((t) => ({ version: t.name.replace('acurast-v', ''), pushed: new Date(t.tag_last_pushed).toISOString().replace(/\.\d+Z$/, 'Z') }))
    .sort((a, b) => b.pushed.localeCompare(a.pushed))
    .slice(0, KEEP);
  if (!list.length) throw new Error(`${repo}: no release tags found`);
  out[net] = { image: repo, releases: list };
}
const text = JSON.stringify(out, null, 2) + '\n';
const old = await readFile(FILE, 'utf8').catch(() => '');
if (old === text) console.log('no change');
else { await writeFile(FILE, text); console.log('updated', Object.entries(out).map(([n, v]) => `${n} ${v.releases[0].version}`).join(', ')); }
