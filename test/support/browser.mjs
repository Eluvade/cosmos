// Runs an ES module inside a real headless browser and returns its result.
//
// No driver dependency: a local server hosts the module, the page POSTs the
// module's default export result back, and the browser is then closed.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

const CANDIDATES = [
  process.env.COSMOS_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.html': 'text/html' };

/** COSMOS_BROWSER picks the browser; COSMOS_BROWSER_FLAGS adds space-separated flags. */
export const findBrowser = () => CANDIDATES.find(path => path && existsSync(path));

const page = (modulePath, args) => `<!DOCTYPE html><script type="module">
  const post = body => fetch('/__result', { method: 'POST', body: JSON.stringify(body) });
  try {
    const { default: run } = await import(${JSON.stringify(modulePath)});
    await post({ value: await run(${JSON.stringify(args)}) });
  } catch (e) { await post({ error: String(e?.stack ?? e) }); }
</script>`;

/** Resolve a URL path inside `base`, refusing to climb out of it. */
function within(base, path) {
  const full = normalize(join(base, path));
  return full === base || full.startsWith(base + sep) ? full : null;
}

const readBody = async req => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
};

/**
 * @param modulePath Server path of the module to run, e.g. '/test/browser/render.mjs'.
 * @param args       JSON-serialisable argument for its default export.
 * @param mounts     Extra URL prefix -> directory mappings beside the repo root.
 */
export async function runInBrowser(modulePath, args = {}, { mounts = {}, timeoutMs = 90_000 } = {}) {
  const browser = findBrowser();
  if (!browser) throw new Error('No Chromium-family browser found; set COSMOS_BROWSER');

  let settle;
  const result = new Promise((res, rej) => { settle = { res, rej }; });

  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/__result') {
      const { value, error } = JSON.parse(await readBody(req));
      res.end();
      return error ? settle.rej(new Error(error)) : settle.res(value);
    }
    if (path === '/') {
      res.setHeader('content-type', 'text/html');
      return res.end(page(modulePath, args));
    }
    const mount = Object.keys(mounts).find(prefix => path.startsWith(prefix + '/'));
    const file = mount ? within(resolve(mounts[mount]), path.slice(mount.length)) : within(ROOT, path);
    try {
      const body = await readFile(file);
      res.setHeader('content-type', MIME[extname(file)] ?? 'application/octet-stream');
      res.end(body);
    } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));

  const userDataDir = await mkdtemp(join(tmpdir(), 'cosmos-browser-'));
  const child = spawn(browser, [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    ...(process.env.COSMOS_BROWSER_FLAGS?.split(' ') ?? []),
    '--enable-unsafe-swiftshader', '--force-color-profile=srgb', `--user-data-dir=${userDataDir}`,
    `http://127.0.0.1:${server.address().port}/`,
  ], { stdio: 'ignore' });
  const exited = new Promise(done => child.once('exit', done));
  child.once('error', settle.rej);
  const timer = setTimeout(() => settle.rej(new Error(`Browser run timed out: ${modulePath}`)), timeoutMs);

  try {
    return await result;
  } finally {
    clearTimeout(timer);
    child.kill();
    await exited;
    server.closeAllConnections();
    server.close();
    await rm(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  }
}
