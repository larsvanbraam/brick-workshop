import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type { Plugin, ViteDevServer } from 'vite-plus';
import { LDrawLoader } from 'three/addons/loaders/LDrawLoader.js';
import { LDrawConditionalLineMaterial } from 'three/addons/materials/LDrawConditionalLineMaterial.js';
import type { Group } from 'three';
import { collectLibrary } from './ldraw-library.ts';
import { encodeBakedParts } from './ldraw-baked.ts';
import { COLOR_CONFIG } from './ldraw-materials.ts';

/** Where the browser looks for the baked parts' index. */
export const BAKED_INDEX = '/ldraw/baked.json';

/** The made-up origin the parts are "fetched" from while baking. */
const ORIGIN = 'http://ldraw.bake/';

/**
 * Parses `partIds` with three's LDrawLoader in Node, exactly as the browser would, and packs the
 * result (see `ldraw-baked.ts`). The loader fetches subfiles; while it runs, requests to a
 * made-up origin are answered from the library on disk.
 */
export async function bakeLDrawParts(libraryPath: string, partIds: readonly string[]) {
  return encodeBakedParts(await parseLDrawParts(libraryPath, partIds));
}

/**
 * The baked parts as shipped: gzipped, which the browser undoes with `DecompressionStream`, with
 * the library's licence files (`CA*`), which its parts' attribution requires alongside them. The
 * library's general `Readme.txt` is about the library itself, not its licence, so it stays home.
 */
async function bakeShipped(libraryPath: string, partIds: readonly string[]) {
  const [bytes, { assets, manifest }] = await Promise.all([
    bakeLDrawParts(libraryPath, partIds),
    collectLibrary(libraryPath, partIds),
  ]);
  const licenses = manifest.licenses
    .filter((name) => name.startsWith('CA'))
    .map((name) => [name, assets.get(name)!] as const);
  return { bytes: gzipSync(bytes, { level: 9 }), licenses };
}

/** Parses parts with three's LDrawLoader in Node, answering its requests from the library. */
export async function parseLDrawParts(libraryPath: string, partIds: readonly string[]) {
  const ids = [...new Set(partIds)].sort();
  const { assets, manifest } = await collectLibrary(libraryPath, ids);
  if (!manifest.available) throw new Error(manifest.message ?? 'LDraw library is unavailable.');
  // three's FileLoader reports progress with ProgressEvent, which Node doesn't have.
  const scope = globalThis as unknown as Record<string, unknown>;
  scope.ProgressEvent ??= class extends Event {};
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(ORIGIN)) return realFetch(input, init);
    const text = assets.get(decodeURIComponent(url.slice(ORIGIN.length)));
    return text === undefined
      ? new Response('Not found', { status: 404 })
      : new Response(text, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }) as typeof fetch;
  try {
    const loader = new LDrawLoader();
    loader.setPartsLibraryPath(ORIGIN);
    loader.setFileMap(manifest.fileMap);
    loader.setConditionalLineMaterial(LDrawConditionalLineMaterial);
    await loader.preloadMaterials(
      `data:text/plain;charset=utf-8,${encodeURIComponent(COLOR_CONFIG)}`,
    );
    const models: Record<string, Group> = {};
    for (const id of ids) models[id] = await loader.loadAsync(`${ORIGIN}parts/${id}.dat`);
    return models;
  } finally {
    globalThis.fetch = realFetch;
  }
}

/**
 * Bakes the parts an app draws, so it loads them ready-made instead of parsing LDraw files in the
 * browser (see `useLDrawLibrary`'s `baked` option). The dev server bakes on first request and
 * keeps the result; a build emits the bundle under a content hash, with `ldraw/baked.json`
 * naming it, and the library's licence files. Put it before `ldrawLibraryPlugin`, whose middleware
 * answers the rest of `/ldraw/`; an app that bakes every part it draws needs that plugin only in
 * dev, as a fallback, and ships no library files of its own.
 */
export function ldrawBakePlugin(
  libraryPath: string,
  partIds: () => readonly string[] | Promise<readonly string[]>,
  {
    index = BAKED_INDEX,
    licenses: shipLicenses = true,
  }: {
    /**
     * Where the index goes, for a second bundle loaded later (say, parts only one view draws).
     * The bundle is named after it.
     */
    index?: string;
    /** Whether to ship the licence files; one bundle doing so is enough. */
    licenses?: boolean;
  } = {},
): Plugin {
  const name = index.slice(index.lastIndexOf('/') + 1).replace(/\.json$/, '');
  const folder = index.slice(1, index.lastIndexOf('/') + 1);
  let baked: ReturnType<typeof bakeShipped> | undefined;
  const bake = () =>
    (baked ??= Promise.resolve(partIds())
      .then((ids) => bakeShipped(libraryPath, ids))
      .catch((error: unknown) => {
        baked = undefined;
        throw error;
      }));
  const attach = (server: Pick<ViteDevServer, 'middlewares'>) => {
    server.middlewares.use(async (request, response, next) => {
      const path = request.url?.split('?')[0];
      if (path !== index && path !== `/${folder}${name}.bin`) return next();
      try {
        if (path === index) {
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({ file: `${name}.bin` }));
          return;
        }
        const { bytes } = await bake();
        response.setHeader('Content-Type', 'application/octet-stream');
        response.end(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
      } catch (error) {
        response.statusCode = 503;
        response.end(error instanceof Error ? error.message : 'Baking failed.');
      }
    });
  };
  return {
    name: `brick-workshop:ldraw-bake:${name}`,
    configureServer: attach,
    async generateBundle() {
      const { bytes, licenses } = await bake();
      const file = `${name}-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.bin`;
      this.emitFile({ type: 'asset', fileName: `${folder}${file}`, source: bytes });
      this.emitFile({
        type: 'asset',
        fileName: index.slice(1),
        source: JSON.stringify({ file }),
      });
      if (shipLicenses)
        for (const [license, text] of licenses)
          this.emitFile({ type: 'asset', fileName: `${folder}${license}`, source: text });
    },
  };
}
