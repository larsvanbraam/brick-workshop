import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

/** What the parts of the trailer's making share: where things are, a browser and the game's server. */

export const HERE = fileURLToPath(new URL('.', import.meta.url));
export const APP = fileURLToPath(new URL('../', import.meta.url));
/** Frames, sound and logs: big, made again by every run, and ignored by git. */
export const WORK = `${HERE}.cache/`;
export const GAME = 'http://127.0.0.1:5240';

/** The newest headless Chromium that Playwright has put on this machine, drawing with its GPU. */
export function launch() {
  const root = `${homedir()}/Library/Caches/ms-playwright/`;
  const newest = existsSync(root)
    ? readdirSync(root)
        .filter((name) => name.startsWith('chromium_headless_shell-'))
        .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]))
        .at(-1)
    : undefined;
  if (!newest)
    throw new Error('No headless Chromium: run `npx playwright install chromium-headless-shell`');
  const folder = readdirSync(root + newest).find((name) => name.startsWith('chrome'));
  return chromium.launch({
    executablePath: `${root}${newest}/${folder}/chrome-headless-shell`,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
}

/** Runs the game's own dev server while `work` goes on. */
export async function withGame(work) {
  const server = spawn('npx', ['vp', 'dev', '--port', '5240', '--strictPort'], {
    cwd: APP,
    detached: true,
    stdio: 'ignore',
  });
  let gone = false;
  server.on('exit', () => (gone = true));
  try {
    for (let tries = 0; ; tries++) {
      if (gone || tries > 60)
        throw new Error('The game’s server did not start: is port 5240 free?');
      if (await fetch(GAME).then(({ ok }) => ok, () => false)) break; // prettier-ignore
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (gone) throw new Error('Port 5240 is somebody else’s');
    return await work();
  } finally {
    if (!gone) process.kill(-server.pid);
  }
}
