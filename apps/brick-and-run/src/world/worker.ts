import { serveChunks } from '@brick-workshop/game/world/serve.ts';
import { BRICKAMI_SOURCE } from './source.ts';

/** Builds Brickami's chunks off the main thread. */
serveChunks(BRICKAMI_SOURCE);
