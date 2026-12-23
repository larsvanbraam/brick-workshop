import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, GAME, HERE, WORK, launch, withGame } from './browser.mjs';
import { film } from './film.mjs';

/**
 * Makes the trailer: `node trailer/make.mjs` does all of it, `film [shots]`, `sound` or `cut` one part (`cut` puts
 * the film together), and `look 407 640` draws just those frames of the edit, to see how something comes out.
 */

const FPS = 60;
const PAGES = 4;
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
/** What cut.html asks for that is not beside it. */
const ELSEWHERE = {
  '/frames/': `${WORK}frames/`,
  '/look/': `${APP}src/look/art/`,
  '/fonts/': `${APP}node_modules/@fontsource/barlow-condensed/files/`,
};

async function sound() {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    // Any page of the game's server will do, to load its modules from.
    await page.goto(`${GAME}/src/look/sky.ts`);
    await page.addScriptTag({ content: readFileSync(`${HERE}sound.js`, 'utf8') });
    const folder = fileURLToPath(new URL('../../../packages/brick-audio/src', import.meta.url));
    const wav = await page.evaluate((at) => window.sound(at), `/@fs${folder}`);
    mkdirSync(WORK, { recursive: true });
    writeFileSync(`${WORK}sound.wav`, Buffer.from(wav, 'base64'));
    console.log('sound made');
  } finally {
    await browser.close();
  }
}

/** Draws frames of the edit, all of them if none are named, several pages at a time. */
async function draw(only) {
  const server = http
    .createServer((request, response) => {
      const path = decodeURIComponent(request.url.split('?')[0]);
      const base = Object.keys(ELSEWHERE).find((start) => path.startsWith(start));
      try {
        const body = readFileSync(
          base ? ELSEWHERE[base] + path.slice(base.length) : HERE + path.slice(1),
        );
        response.setHeader('content-type', MIME[extname(path)] ?? 'application/octet-stream');
        response.end(body);
      } catch {
        response.statusCode = 404;
        response.end();
      }
    })
    .listen(0, '127.0.0.1');
  await new Promise((resolve) => server.on('listening', resolve));
  const browser = await launch();
  const folder = only ? `${WORK}look` : `${WORK}cut`;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  try {
    const open = async () => {
      const page = await browser.newPage();
      page.on('pageerror', (error) => console.log('in the page:', error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/cut.html`);
      await page.waitForFunction('window.ready');
      return page;
    };
    const pages = await Promise.all(Array.from({ length: only ? 1 : PAGES }, open));
    const total = Math.round((await pages[0].evaluate('END')) * FPS);
    const frames = only ?? Array.from({ length: total }, (_, i) => i);
    // Each page has a stretch of its own, which keeps the pictures it has loaded of use.
    const share = Math.ceil(frames.length / pages.length);
    await Promise.all(
      pages.map(async (page, k) => {
        for (const frame of frames.slice(k * share, (k + 1) * share)) {
          const picture = await page.evaluate(async (at) => {
            await draw(at);
            return save();
          }, frame);
          const name = `${String(frame).padStart(4, '0')}.jpg`;
          writeFileSync(`${folder}/${name}`, Buffer.from(picture, 'base64'));
        }
      }),
    );
    console.log(`${frames.length} frames in ${folder}`);
  } finally {
    await browser.close();
    server.close();
  }
}

async function cut() {
  await draw();
  const to = process.env.OUT ?? `${APP}art/trailer.mp4`;
  const bt709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
  execFileSync(
    'ffmpeg',
    [
      ...['-loglevel', 'error', '-y', '-framerate', `${FPS}`, '-i', `${WORK}cut/%04d.jpg`],
      ...['-i', `${WORK}sound.wav`],
      ...['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'],
      ...['-af', 'volume=5dB,alimiter=limit=0.79:level=false,aresample=48000'],
      ...['-c:v', 'libx264', '-preset', 'slow', '-crf', '19', ...bt709],
      ...['-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', to],
    ],
    { stdio: 'inherit' },
  );
  console.log('made', to);
}

const [part, ...rest] = process.argv.slice(2);
switch (part) {
  case undefined:
    await withGame(async () => {
      await film([]);
      await sound();
    });
    await cut();
    break;
  case 'film':
    await withGame(() => film(rest));
    break;
  case 'sound':
    await withGame(sound);
    break;
  case 'cut':
    await cut();
    break;
  case 'look':
    await draw(rest.map(Number));
    break;
  default:
    throw new Error(`No such part: ${part}. There are film, sound, cut and look.`);
}
