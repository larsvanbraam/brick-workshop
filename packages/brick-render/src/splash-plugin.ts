import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite-plus';

export interface SplashOptions {
  /** The app's name, shown over the bricks (or as the minimal splash's heading). */
  title: string;
  /** The first line under the bricks; the app changes it with `setSplashMessage`. */
  message: string;
  /**
   * Colours for the splash, so it matches the app's own background. `accent` is the minimal
   * splash's brick mark and moving bar; it defaults to the ink.
   */
  colors?: {
    background?: string;
    ink?: string;
    muted?: string;
    shadow?: string;
    accent?: string;
  };
  /** The letters' bricks, in turn, each with the ink on it. */
  bricks?: readonly (readonly [color: string, ink: string])[];
  /**
   * `bricks` (the default) drops the title in as lettered bricks, like Brick World's title
   * screen; `minimal` is a small brick mark, the title, a hairline bar and the status line.
   */
  variant?: 'bricks' | 'minimal';
  /** The minimal splash's font stack, such as a monospace one for a terminal look. */
  font?: string;
  /** Ends the minimal splash's title with a blinking block cursor, as on a terminal prompt. */
  cursor?: boolean;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** The logo's brick colours and the ink on each, the same run as Brick World's title logo. */
const LETTER_BRICKS = [
  ['#c91a09', '#fff6ec'],
  ['#0055bf', '#f2f6ff'],
  ['#f2cd37', '#3b2d07'],
  ['#237841', '#effaf1'],
  ['#fe8a18', '#3a1d02'],
  ['#f4f4f4', '#2a2a2a'],
] as const;

/** The title as words of tilted, coloured letter bricks, which drop in one by one. */
function logoMarkup(title: string, bricks: NonNullable<SplashOptions['bricks']>) {
  let at = 0;
  const words = title.split(' ').map((word) => {
    const letters = [...word]
      .map((letter) => {
        const index = at++;
        const [color, ink] = bricks[index % bricks.length]!;
        const tilt = (((index * 37) % 7) - 3) * 0.9;
        return `<span class="splash-letter" style="--c: ${color}; --ink: ${ink}; --i: ${index}; --tilt: ${tilt}deg">${escape(letter)}</span>`;
      })
      .join('');
    return `<span class="splash-word" aria-hidden="true">${letters}</span>`;
  });
  return `<h1 class="splash-logo" aria-label="${escape(title)}" style="--letters: ${at}">${words.join('')}</h1>`;
}

function bricksMarkup(
  title: string,
  message: string,
  bricks: NonNullable<SplashOptions['bricks']>,
) {
  return (
    logoMarkup(title, bricks) +
    `<div class="splash-studs" role="progressbar" aria-label="Loading ${escape(title)}">` +
    '<span></span>'.repeat(5) +
    `</div>` +
    `<p data-splash-message>${escape(message)}</p>`
  );
}

function minimalMarkup(title: string, message: string, cursor: boolean) {
  return (
    `<span class="splash-mark" aria-hidden="true"></span>` +
    `<h1 class="splash-title">${escape(title)}${cursor ? '<span class="splash-cursor" aria-hidden="true"></span>' : ''}</h1>` +
    `<div class="splash-bar" role="progressbar" aria-label="Loading ${escape(title)}"><span></span></div>` +
    `<p data-splash-message>${escape(message)}</p>`
  );
}

/**
 * Puts the boot splash into the app's index.html, so it shows before any script has loaded. The
 * app updates it with `setSplashMessage` and takes it away with `dismissSplash`
 * (`@brick-workshop/render/splash`). Other pages (the workshop's instructions) are left alone.
 */
export function splashPlugin({
  title,
  message,
  colors = {},
  bricks = LETTER_BRICKS,
  variant = 'bricks',
  font,
  cursor = false,
}: SplashOptions): Plugin {
  const css = readFileSync(
    new URL(variant === 'minimal' ? './splash-minimal.css' : './splash.css', import.meta.url),
    'utf8',
  );
  const vars = [
    ['--splash-bg', colors.background],
    ['--splash-ink', colors.ink],
    ['--splash-muted', colors.muted],
    ['--splash-shadow', colors.shadow],
    ['--splash-accent', colors.accent],
    ['--splash-font', font],
  ]
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}: ${escape(value!)}`)
    .join('; ');
  const markup =
    `<div id="app-splash" role="status" aria-live="polite"${vars ? ` style="${vars}"` : ''}>` +
    (variant === 'minimal'
      ? minimalMarkup(title, message, cursor)
      : bricksMarkup(title, message, bricks)) +
    `</div>`;
  return {
    name: 'brick-workshop:splash',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        if (!context.path.endsWith('/index.html')) return html;
        return html
          .replace('</head>', () => `<style>\n${css}</style>\n</head>`)
          .replace(/<body[^>]*>/, (body) => `${body}\n${markup}`);
      },
    },
  };
}
