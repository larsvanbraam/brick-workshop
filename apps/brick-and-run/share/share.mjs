import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAME, launch, withGame } from '../trailer/browser.mjs';

/**
 * Makes the share images, what a link to an app shows in a chat: `node share/share.mjs` makes all of them,
 * `node share/share.mjs brick-world` one. They go into each app's `public`, or into `OUT` if that is set.
 */

const wanted = process.argv.slice(2);
const HERE = fileURLToPath(new URL('.', import.meta.url));

await withGame(async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 }); // prettier-ignore
    page.on('pageerror', (error) => console.error('in the page:', error.message));
    // Any page of the game's server will do, to load its modules from.
    await page.goto(`${GAME}/src/look/sky.ts`);
    const names = await page.evaluate(async (at) => {
      const [{ CARDS }, { card }, { photograph }] = await Promise.all(
        ['cards.js', 'card.js', 'scene.js'].map((file) => import(at + file)),
      );
      document.head.innerHTML = '<style>body { margin: 0; overflow: hidden }</style>';
      window.make = async (name) => {
        const { shots, card: lay } = CARDS[name];
        const pictures = {};
        for (const [key, shot] of Object.entries(shots)) pictures[key] = await photograph(shot);
        document.body.innerHTML = card(lay(pictures));
        await Promise.all([...document.querySelectorAll('image')].map((image) => fetch(image.href.baseVal).then((r) => r.blob()).then(createImageBitmap))); // prettier-ignore
        return true;
      };
      /** What the page shows, at half the size it is drawn: smoother than drawn at that size. */
      window.shrink = async (png) => {
        const bitmap = await createImageBitmap(await (await fetch(png)).blob());
        const canvas = new OffscreenCanvas(1200, 630);
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, 1200, 630);
        const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
        return btoa(new Uint8Array(await jpeg.arrayBuffer()).reduce((s, b) => s + String.fromCharCode(b), '')); // prettier-ignore
      };
      return Object.keys(CARDS);
    }, `/@fs${HERE}`);
    const unknown = wanted.filter((name) => !names.includes(name));
    if (unknown.length) throw new Error(`No card for ${unknown.join(', ')}`);
    for (const name of wanted.length ? wanted : names) {
      await page.evaluate((each) => make(each), name);
      await page.waitForTimeout(500);
      const png = await page.screenshot({ type: 'png' });
      const jpeg = Buffer.from(await page.evaluate((data) => shrink(data), `data:image/png;base64,${png.toString('base64')}`), 'base64'); // prettier-ignore
      const file = process.env.OUT ? `${process.env.OUT}/${name}.jpg` : fileURLToPath(new URL(`../../${name}/public/og-image.jpg`, import.meta.url)); // prettier-ignore
      if (process.env.OUT) mkdirSync(process.env.OUT, { recursive: true });
      writeFileSync(file, jpeg);
      console.log(`${name}: ${file}, ${Math.round(jpeg.length / 1024)} KB`);
    }
  } finally {
    await browser.close();
  }
});
