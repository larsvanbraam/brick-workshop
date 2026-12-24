/**
 * Measures how long the games' frames take: node tooling/bench/bench.mjs <game> [options]
 *
 *   <game>            run, world, island or shift
 *   --scenes=a,b      only these (see scenes.mjs)
 *   --port=5301       where a dev or preview server of the game listens; one is started if none does
 *   --built           measures a production build (made with `--mode bench`) instead of the dev server
 *   --gpu             asks for the GPU's own times too, which holds up the script: read `cpu` without it
 *   --size=480x270    the window, 1728x1000 when left out; a tiny one leaves the GPU little to do, so what is
 *                     left is the script's own time
 *   --paced           at a display's pace (60 Hz in a headless browser) instead of as fast as it goes
 *   --governor        lets the games lower their resolution to keep up, which is held still otherwise;
 *                     with --paced, as without it there is no display to keep up with
 *   --seconds=8       how long each scene is measured
 *   --query=a=1&b     more for the page's address
 *   --eval=code       runs this in the page once the scene has started, to try something
 *   --shots=dir       saves a picture of every scene there
 *   --profile=dir     saves a CPU profile of every scene there (open in DevTools)
 *   --json=file       saves the figures
 *
 * One runs at a time on a machine: two would share the GPU and both read slow, so the rest wait.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { GAMES } from './scenes.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = createRequire(`${ROOT}apps/brick-and-run/package.json`)('playwright-core');

const options = {};
const names = [];
for (const arg of process.argv.slice(2)) {
  const [, key, , value] = /^--([^=]+)(=(.*))?$/s.exec(arg) ?? [];
  if (key) options[key] = value ?? true;
  else names.push(arg);
}
const game = GAMES[names[0]];
if (!game) throw new Error(`Which game? ${Object.keys(GAMES).join(', ')}`);
const port = Number(options.port ?? game.port);
const url = `http://127.0.0.1:${port}`;
const seconds = Number(options.seconds ?? 8);
const [width, height] = (options.size ?? '1728x1000').split('x').map(Number);

const LOCK = `${tmpdir()}/brick-bench.lock`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function lock() {
  for (let said = false; ;) {
    try {
      mkdirSync(LOCK);
      writeFileSync(`${LOCK}/pid`, String(process.pid));
      return;
    } catch {
      let holder = 0;
      try {
        holder = Number(readFileSync(`${LOCK}/pid`, 'utf8'));
        process.kill(holder, 0);
      } catch {
        // Left behind by one that was killed, unless it is only just being made.
        const old = (() => {
          try {
            return Date.now() - statSync(LOCK).mtimeMs > 3000;
          } catch {
            return false;
          }
        })();
        if (old) rmSync(LOCK, { recursive: true, force: true });
      }
      if (!said) console.error(`waiting for another measurement (${holder})`);
      said = true;
      await sleep(1000);
    }
  }
}
const unlock = () => rmSync(LOCK, { recursive: true, force: true });

const answers = () => fetch(url).then(({ ok }) => ok, () => false); // prettier-ignore
async function serve() {
  if (await answers()) return () => {};
  const cwd = `${ROOT}apps/${game.app}`;
  if (options.built)
    await new Promise((resolve, reject) =>
      spawn('npx', ['vp', 'build', '--mode', 'bench'], { cwd, stdio: 'ignore' }).on(
        'exit',
        (code) => (code ? reject(new Error('The build failed')) : resolve()),
      ),
    );
  const server = spawn(
    'npx',
    ['vp', options.built ? 'preview' : 'dev', '--port', String(port), '--strictPort'],
    { cwd, detached: true, stdio: 'ignore' },
  );
  for (let tries = 0; !(await answers()); tries++) {
    if (tries > 120) throw new Error('The server did not start');
    await sleep(500);
  }
  return () => process.kill(-server.pid);
}

function browserPath() {
  const root = `${homedir()}/Library/Caches/ms-playwright/`;
  const newest = readdirSync(root)
    .filter((name) => name.startsWith('chromium_headless_shell-'))
    .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]))
    .at(-1);
  const folder = readdirSync(root + newest).find((name) => name.startsWith('chrome'));
  return `${root}${newest}/${folder}/chrome-headless-shell`;
}

const FLAGS = [
  '--use-angle=metal',
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--enable-precise-memory-info',
  '--js-flags=--expose-gc',
  '--mute-audio',
  ...(options.paced ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync']),
];

const pct = (sorted, share) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
function sum(values) {
  if (!values.length) return { mean: NaN, p50: NaN, p95: NaN, p99: NaN, max: NaN };
  const sorted = [...values].sort((a, b) => a - b);
  return {
    mean: values.reduce((total, value) => total + value, 0) / values.length,
    p50: pct(sorted, 0.5),
    p95: pct(sorted, 0.95),
    p99: pct(sorted, 0.99),
    max: sorted.at(-1),
  };
}
const ms = (value) => (Number.isNaN(value) ? '–' : value.toFixed(1)).padStart(6);

await lock();
process.on('exit', unlock);
process.on('SIGINT', () => process.exit(1));
process.on('SIGTERM', () => process.exit(1));
const stop = await serve();
const browser = await chromium.launch({ executablePath: browserPath(), args: FLAGS });
const results = {};
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: options.size ? 1 : 2,
  });
  page.on('pageerror', (error) => console.error('in the page:', error.message));
  await page.addInitScript(`window.GPU_TIMES = ${Boolean(options.gpu)}`);
  await page.addInitScript(`window.GOVERNED = ${Boolean(options.governor)}`);
  await page.addInitScript({ path: fileURLToPath(new URL('./probe.js', import.meta.url)) });
  const wanted = options.scenes?.split(',') ?? Object.keys(game.scenes);
  const extra = options.query ? `&${options.query}` : '';
  await game.open(page, url, extra);
  console.log(
    `${names[0]}${options.built ? ' (built)' : ''}: ms a frame; “late” is past 8.33 ms\n` +
      'scene            fps  frame   p50   p95   p99   max   late |   cpu   p95   p99 |   gpu   p95 | draws  Mtris  pixels',
  );
  for (const name of wanted) {
    const scene = game.scenes[name];
    if (!scene) throw new Error(`No scene ${name}: ${Object.keys(game.scenes).join(', ')}`);
    await scene.start(page, url, extra);
    if (options.eval) await page.evaluate(options.eval);
    await page.waitForTimeout(scene.settle ?? 6000);
    const session = options.profile ? await page.context().newCDPSession(page) : null;
    if (session) {
      await session.send('Profiler.enable');
      await session.send('Profiler.setSamplingInterval', { interval: 200 });
      await session.send('Profiler.start');
    }
    await page.evaluate(() => bench.begin());
    await scene.during?.(page, seconds);
    if (!scene.during) await page.waitForTimeout(seconds * 1000);
    const raw = await page.evaluate(() => bench.end());
    if (session) {
      const { profile } = await session.send('Profiler.stop');
      mkdirSync(options.profile, { recursive: true });
      writeFileSync(`${options.profile}/${names[0]}-${name}.cpuprofile`, JSON.stringify(profile));
      await session.detach();
    }
    if (options.shots) {
      mkdirSync(options.shots, { recursive: true });
      await page.screenshot({ path: `${options.shots}/${names[0]}-${name}.jpg`, quality: 92, type: 'jpeg', timeout: 120_000 }); // prettier-ignore
    }
    const [frame, cpu, gpu] = [sum(raw.frames), sum(raw.cpu), sum(raw.gpu)];
    const late = raw.frames.filter((value) => value > 1000 / 120).length / raw.frames.length;
    results[name] = { frame, cpu, gpu, late, draws: raw.draws, triangles: raw.triangles, pixels: raw.pixels, worst: raw.worst }; // prettier-ignore
    console.log(
      `${name.padEnd(14)} ${(1000 / frame.mean).toFixed(0).padStart(5)} ${[frame.mean, frame.p50, frame.p95, frame.p99, frame.max].map(ms).join('')} ${(late * 100).toFixed(1).padStart(5)}% |${[cpu.mean, cpu.p95, cpu.p99].map(ms).join('')} |${[gpu.mean, gpu.p95].map(ms).join('')} | ${String(raw.draws).padStart(5)} ${(raw.triangles / 1e6).toFixed(2).padStart(6)}  ${raw.pixels}`,
    );
    await scene.stop?.(page);
  }
  if (options.json) writeFileSync(options.json, JSON.stringify(results, null, 1));
} finally {
  await browser.close();
  stop();
}
