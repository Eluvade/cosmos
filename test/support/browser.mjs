// Runs an ES module inside a real browser and returns its result.
//
// No driver dependency: a local server hosts the module, the page POSTs the
// module's default export result back, and the browser is then closed.
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const WINDOWS = process.platform === 'win32';

/** Keeps a fresh Firefox profile from opening pages of its own. */
const FIREFOX_PREFS = {
  'browser.aboutwelcome.enabled': false,
  'browser.shell.checkDefaultBrowser': false,
  'browser.startup.homepage_override.mstone': 'ignore',
  'datareporting.policy.dataSubmissionEnabled': false,
  'toolkit.telemetry.reportingpolicy.firstRun': false,
  'app.update.disabledForTesting': true,
};

/**
 * Browser engines the checks can run in. The environment variable names an
 * executable; only Chromium is also looked for where it is usually installed.
 */
const ENGINES = {
  chromium: {
    env: 'COSMOS_CHROMIUM',
    paths: [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ],
    args: profile => [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      '--enable-unsafe-swiftshader', '--force-color-profile=srgb', `--user-data-dir=${profile}`,
    ],
  },
  // Never looked up: starting an installed Firefox applies its pending updates,
  // and the restart that follows drops these flags. Use a standalone build.
  firefox: {
    env: 'COSMOS_FIREFOX',
    paths: [],
    setup: profile => writeFile(join(profile, 'user.js'), Object.entries(FIREFOX_PREFS)
      .map(([key, value]) => `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`).join('\n')),
    args: profile => ['-headless', '-no-remote', '-wait-for-browser', '-profile', profile],
  },
  // Safari's engine, as built by Playwright.
  webkit: {
    env: 'COSMOS_WEBKIT',
    paths: [],
    args: profile => ['--headless', `--user-data-dir=${profile}`],
  },
};

const executableOf = ({ env, paths }) => [process.env[env], ...paths].find(path => path && existsSync(path));

/** Names of the engines available on this machine. */
export const findEngines = () => Object.keys(ENGINES).filter(name => executableOf(ENGINES[name]));

/** Close a browser along with the helper processes it started. */
function killTree(child) {
  if (child.exitCode !== null) return;
  if (!WINDOWS) process.kill(-child.pid, 'SIGKILL');
  else try { execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
}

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
 * @param engine     One of `findEngines()`.
 * @param mounts     Extra URL prefix -> directory mappings beside the repo root.
 */
export async function runInBrowser(modulePath, args = {}, { engine = 'chromium', mounts = {}, timeoutMs = 90_000 } = {}) {
  const { env, setup, args: argsFor } = ENGINES[engine];
  const executable = executableOf(ENGINES[engine]);
  if (!executable) throw new Error(`No ${engine} browser found; set ${env}`);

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

  const profile = await mkdtemp(join(tmpdir(), 'cosmos-browser-'));
  await setup?.(profile);
  // COSMOS_BROWSER_FLAGS adds space-separated flags, e.g. to force software rendering.
  const extra = process.env.COSMOS_BROWSER_FLAGS?.split(' ') ?? [];
  const child = spawn(executable, [...argsFor(profile), ...extra, `http://127.0.0.1:${server.address().port}/`],
    { stdio: 'ignore', detached: !WINDOWS });
  const exited = new Promise(done => child.once('exit', done));
  child.once('error', settle.rej);
  const timer = setTimeout(() => settle.rej(new Error(`Browser run timed out in ${engine}: ${modulePath}`)), timeoutMs);

  try {
    return await result;
  } finally {
    clearTimeout(timer);
    killTree(child);
    await exited;
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  }
}
