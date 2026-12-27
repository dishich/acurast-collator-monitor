// Reads the node list of one chain from the public Substrate telemetry feed.
// No dependencies; runs in the browser and in Node 22+ (global WebSocket).

export const CHAINS = {
  mainnet: { name: 'Mainnet', genesis: '0x4b5f95eefedf0d0fb514339edc24d2d411310520f687b4146145bcedb99885b9' },
  canary: { name: 'Canary', genesis: '0xce7681fb12aa8f7265d229a9074be0ea1d5e99b53eedcec2deade43857901808' },
};
const FEED = 'wss://feed.telemetry.polkadot.io/feed';
const ADDED = 3;
const REMOVED = 4;
const LOCATED = 5;

// '0.27.4-cd303b17a37' -> [0, 27, 4]; null when it is not a semver-like string.
export function parseVersion(v) {
  const m = /^(?:acurast-)?v?(\d+)\.(\d+)\.(\d+)/.exec(String(v ?? ''));
  return m ? m.slice(1, 4).map(Number) : null;
}
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

export function applyMessages(nodes, list) {
  for (let i = 0; i + 1 < list.length; i += 2) {
    const p = list[i + 1];
    if (list[i] === ADDED) {
      const started = Number(p[7]);
      nodes.set(p[0], {
        id: p[0], name: String(p[1][0]), version: String(p[1][2]),
        city: p[6]?.[2] || null, started: Number.isFinite(started) && started > 0 ? started : null,
      });
    } else if (list[i] === REMOVED) nodes.delete(p);
    else if (list[i] === LOCATED && nodes.has(p[0])) nodes.get(p[0]).city = p[3] || null;
  }
  return nodes;
}

// Resolves once the feed has been quiet for `settle` ms after the first nodes arrived.
export function readNodes(genesis, { settle = 1500, timeout = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const nodes = new Map();
    const ws = new WebSocket(FEED);
    ws.binaryType = 'arraybuffer';
    let quiet = null, done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      clearTimeout(quiet); clearTimeout(limit);
      try { ws.close(); } catch { /* already closed */ }
      if (err && !nodes.size) reject(err); else resolve([...nodes.values()]);
    };
    const limit = setTimeout(() => finish(new Error('telemetry did not answer in time')), timeout);
    ws.onopen = () => ws.send('subscribe:' + genesis);
    ws.onerror = () => finish(new Error('telemetry connection failed'));
    ws.onclose = () => finish(new Error('telemetry closed the connection'));
    ws.onmessage = (e) => {
      const list = JSON.parse(typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data));
      const before = nodes.size;
      applyMessages(nodes, list);
      if (nodes.size && (nodes.size !== before || !quiet)) {
        clearTimeout(quiet);
        quiet = setTimeout(() => finish(), settle);
      }
    };
  });
}

// Where a node stands against a release: { state, late, by }.
// Telemetry has no upgrade time, only the start of the current run, so a node that is on the
// release but started after the deadline is "current" with an unknown upgrade moment.
export function standing(node, release, now, windowMs) {
  const c = compareVersions(node.version, release.version);
  const deadline = release.pushed + windowMs;
  if (c > 0) return { state: 'ahead' };
  if (c === 0) {
    if (node.started && node.started <= deadline) return { state: 'intime', after: Math.max(0, node.started - release.pushed) };
    return { state: 'current' };
  }
  return now <= deadline ? { state: 'due', left: deadline - now } : { state: 'overdue', over: now - deadline };
}
