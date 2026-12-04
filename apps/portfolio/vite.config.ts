import react from '@vitejs/plugin-react';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite-plus';
import type { Plugin } from 'vite-plus';
import { ldrawBakePlugin } from '@brick-workshop/render/ldraw-bake-plugin';
import { ldrawLibraryPlugin } from '@brick-workshop/render/ldraw-library';
import { splashPlugin } from '@brick-workshop/render/splash-plugin';

/** The page's part list; imported by path so this config doesn't typecheck the app's code. */
const PARTS_MODULE = new URL('./src/desk/parts.ts', import.meta.url).href;
/** What the site says, for the sets' own pages. */
const CONTENT_MODULE = new URL('./src/content.ts', import.meta.url).href;

interface SetPage {
  id: string;
  title: string;
  tagline: string;
  confidential?: boolean;
  shot?: { src: string };
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Sets a `<meta>` tag's content, adding the tag before `</head>` when the page has none. */
function setMeta(html: string, attribute: 'name' | 'property', key: string, value: string) {
  const tag = `<meta ${attribute}="${key}" content="${escape(value)}" />`;
  const existing = new RegExp(`<meta\\s+${attribute}="${key}"[^>]*>`, 's');
  return existing.test(html)
    ? html.replace(existing, tag)
    : html.replace('</head>', `    ${tag}\n  </head>`);
}

/**
 * Gives each set a page of its own, `sets/<id>/index.html`: the same app, with the set's title,
 * tagline and picture in the tags link previews read. The app opens the set's booklet from the
 * path. `site` makes the picture's address absolute, which most previews want.
 */
function setPagesPlugin(site: string): Plugin {
  const absolute = (path: string) => (site ? new URL(path, site).href : path);
  const tag = (html: string, title: string, description: string, image: string, path: string) => {
    let page = html.replace(/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`);
    page = setMeta(page, 'name', 'description', description);
    page = setMeta(page, 'property', 'og:title', title);
    page = setMeta(page, 'property', 'og:description', description);
    page = setMeta(page, 'property', 'og:image', absolute(image));
    if (site) page = setMeta(page, 'property', 'og:url', absolute(path));
    page = setMeta(page, 'name', 'twitter:card', 'summary_large_image');
    return page;
  };
  return {
    name: 'portfolio-set-pages',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (!index || index.type !== 'asset') return;
      const html = String(index.source);
      const { PROJECTS, PERSON } = (await import(/* @vite-ignore */ CONTENT_MODULE)) as {
        PROJECTS: readonly SetPage[];
        PERSON: { name: string };
      };
      index.source = tag(
        html,
        html.match(/<title>([^<]*)<\/title>/)?.[1] ?? PERSON.name,
        html.match(/property="og:description"\s+content="([^"]*)"/s)?.[1] ?? '',
        '/og.jpg',
        '/',
      );
      for (const project of PROJECTS)
        this.emitFile({
          type: 'asset',
          fileName: `sets/${project.id}/index.html`,
          source: tag(
            html,
            `${project.title} · ${PERSON.name}`,
            project.tagline,
            (!project.confidential && project.shot?.src) || '/og.jpg',
            `/sets/${project.id}`,
          ),
        });
    },
  };
}

/** The desk as the engine builds it; see `deskBakePlugin`. */
const DESK_DATA = fileURLToPath(new URL('./src/desk/desk-data.ts', import.meta.url));

/**
 * Builds the desk once, here, and ships the result: `desk-data.ts` is replaced by its own output
 * (the bricks, the anchors and the intro's steps as plain data). Run in the browser it would bring
 * the engine's whole example registry along, and build and check 2,000 bricks before the first
 * frame.
 */
function deskBakePlugin(): Plugin {
  return {
    name: 'portfolio-desk-bake',
    apply: 'build',
    enforce: 'pre',
    async load(id) {
      if (id.split('?')[0] !== DESK_DATA) return null;
      const desk = (await import(/* @vite-ignore */ pathToFileURL(DESK_DATA).href)) as {
        BOARD: number;
        ANCHORS: unknown;
        DESK_ASSEMBLY: unknown;
        planDeskSteps: () => unknown;
      };
      const data = (value: unknown) => `JSON.parse(${JSON.stringify(JSON.stringify(value))})`;
      return [
        `export const BOARD = ${desk.BOARD};`,
        `export const ANCHORS = ${data(desk.ANCHORS)};`,
        `export const DESK_ASSEMBLY = ${data(desk.DESK_ASSEMBLY)};`,
        `const STEPS = ${data(desk.planDeskSteps())};`,
        `export function planDeskSteps() { return STEPS; }`,
      ].join('\n');
    },
  };
}

/**
 * Puts the page's stylesheet into the page itself. It is small, and as a file it held up the
 * first paint (the splash) for a round trip on a slow connection.
 */
function inlineCssPlugin(): Plugin {
  return {
    name: 'portfolio-inline-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (!index || index.type !== 'asset') return;
      index.source = String(index.source).replace(
        /<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g,
        (link, file: string) => {
          const css = bundle[file];
          return css?.type === 'asset' ? `<style>${String(css.source)}</style>` : link;
        },
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const workspaceRoot = fileURLToPath(new URL('../../', import.meta.url));
  const env = loadEnv(mode, workspaceRoot, ['LDRAW_']);
  const libraryPath = resolve(workspaceRoot, env.LDRAW_LIBRARY_PATH || 'data/ldraw');
  // The site's address, for link previews: SITE_URL, or the production domain Vercel builds for.
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const site = process.env.SITE_URL || (production ? `https://${production}` : '');
  return {
    envDir: workspaceRoot,
    server: { host: '127.0.0.1' },
    preview: { host: '127.0.0.1' },
    build: {
      // three.js and React get their own chunk, as in the other games.
      chunkSizeWarningLimit: 1500,
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] },
        },
      },
    },
    plugins: [
      react(),
      deskBakePlugin(),
      // Before the set pages, which copy the page as it stands.
      inlineCssPlugin(),
      setPagesPlugin(site),
      splashPlugin({
        title: 'lars@desk:~$',
        variant: 'minimal',
        message: 'booting brick os',
        cursor: true,
        font: "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace",
        colors: { background: '#0b0f17', ink: '#ffb000', muted: '#a06a00', accent: '#ffb000' },
      }),
      // The page's parts, parsed once here instead of in every visitor's browser.
      ldrawBakePlugin(
        libraryPath,
        async () => (await import(/* @vite-ignore */ PARTS_MODULE)).PARTS,
      ),
      // The occasions' own parts, loaded only on their days.
      ldrawBakePlugin(
        libraryPath,
        async () => (await import(/* @vite-ignore */ PARTS_MODULE)).OCCASION_PARTS,
        { index: '/ldraw/occasions.json', licenses: false },
      ),
      // Every part the page draws is baked, so the build ships no library files: the plugin
      // only serves the dev server, in case a part is missing from the bake.
      {
        ...ldrawLibraryPlugin(libraryPath),
        apply: (_, { command, isPreview }) => command === 'serve' && !isPreview,
      },
    ],
  };
});
