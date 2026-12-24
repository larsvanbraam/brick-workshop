import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { GAME, HERE, WORK, launch } from './browser.mjs';

/** Films the shots in the game itself, a frame at a time, into `.cache/frames`. */

/**
 * Every shot: how many frames, 60 to a second, and the milliseconds the world gets to be drawn first. In this
 * order: from s4a on the hero is at the wheel of the red car, and only a fresh page gets him out.
 */
const SHOTS = {
  s1: { frames: 133 },
  s2: { frames: 134, keys: ['w'] },
  s3a: { frames: 67 },
  s3b: { frames: 66 },
  s6a: { frames: 133 },
  s4a: { frames: 90, keys: ['w'] },
  // The showroom's glass takes a while to go.
  s4b: { frames: 66, wait: 9000 },
  s5a: { frames: 67 },
  s5b: { frames: 67 },
  s6b: { frames: 100 },
  s6c: { frames: 67 },
  s6d: { frames: 40 },
  s7: { frames: 134 },
  s8: { frames: 34 },
};
const DRIVEN = ['s4b', 's5a', 's5b', 's7', 's8'];

/** What the film needs of the game's code, changed on its way to the browser; the files stay as they are. */
const CHANGES = {
  // Four pixels for one, with nothing given up to be quicker.
  'brick-render/src/governor-view.tsx': [
    [/MAX_PIXELS = (2_000_000|2e6|2000000)/, 'MAX_PIXELS = 9e6'],
    [/if \(timing\.held\) return/, 'return'],
  ],
  'GameScene.tsx': [
    // Nobody in the way.
    [/\.\.\.residentsOf\(terrain, x, z\)/, '...[]'],
    [/if \(people\) specs\.push/, 'if (false) specs.push'],
  ],
  // Its focus is on the player, who is mostly behind the camera.
  'brick-game/src/tilt-shift.ts': [
    [/DEFAULT_TILT_SHIFT = (["'])depth\1/, "DEFAULT_TILT_SHIFT = 'off'"],
  ],
  'wardrobe/outfits.ts': [
    [/outfitById\(wears\)\?\.look/, '(window.LOOK ?? outfitById(wears)?.look)'],
  ],
  'core/useConsole.ts': [
    [/brickAndRun: \{/, '$& rubble: run.rubble, fireworks: run.fireworks, blasts: run.blasts,'],
  ],
};

async function openGame(browser) {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
  });
  page.on('pageerror', (error) => console.log('in the page:', error.message));
  await page.addInitScript({ path: `${HERE}clock.js` });
  const missed = new Set(Object.keys(CHANGES));
  for (const [file, changes] of Object.entries(CHANGES))
    await page.route(
      (url) => url.pathname.endsWith(file),
      async (route) => {
        const response = await route.fetch();
        let body = await response.text();
        for (const [from, to] of changes) {
          if (!from.test(body)) throw new Error(`${file} has changed: nothing like ${from} in it`);
          body = body.replace(from, to);
        }
        missed.delete(file);
        await route.fulfill({ response, body });
      },
    );
  await page.goto(`${GAME}/?nointro`);
  await page.waitForSelector('.title-play', { timeout: 60_000 });
  await page.waitForTimeout(2000);
  for (let tries = 0; tries < 12 && (await page.locator('.title-screen').count()); tries++) {
    await page.evaluate(() =>
      document.querySelector('.title-screen:not(.leaving) .title-play')?.click(),
    );
    await page.waitForTimeout(600);
  }
  if (missed.size) throw new Error(`Never loaded: ${[...missed].join(', ')}`);
  await run(page, 'stage.js');
  // Seen from outside.
  await page.keyboard.press('v');
  return page;
}

/** Runs one of the files here in the page. */
const run = (page, file) =>
  page.evaluate(`(async () => {${readFileSync(HERE + file, 'utf8')}\n})()`);

async function filmShot(page, name) {
  const { frames, wait = 3500, keys = [] } = SHOTS[name];
  const folder = `${WORK}frames/${name}`;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  await page.evaluate(() => reset());
  await run(page, `shots/${name}.js`);
  await page.waitForTimeout(wait);
  await page.evaluate(() => {
    window.go?.();
    window.go = null;
  });
  for (const key of keys) await page.keyboard.down(key);
  // The first pictures after a change of pace come out black.
  for (let i = 0; i < 3; i++) await page.evaluate(() => frame(1e-5));
  for (let i = 0; i < frames; i++) {
    const picture = await page.evaluate(() => frame((window.PACE?.(T) ?? 1) / 60));
    writeFileSync(`${folder}/${String(i).padStart(4, '0')}.jpg`, Buffer.from(picture, 'base64'));
  }
  for (const key of keys) await page.keyboard.up(key);
}

/** Films the shots named, or all of them. */
export async function film(names) {
  const unknown = names.filter((name) => !(name in SHOTS));
  if (unknown.length) throw new Error(`No such shot: ${unknown.join(', ')}`);
  const wanted = new Set(names.length ? names : Object.keys(SHOTS));
  if (DRIVEN.some((name) => wanted.has(name))) wanted.add('s4a');
  const browser = await launch();
  try {
    const page = await openGame(browser);
    for (const name of Object.keys(SHOTS))
      if (wanted.has(name)) {
        await filmShot(page, name);
        console.log('filmed', name);
      }
  } finally {
    await browser.close();
  }
}
