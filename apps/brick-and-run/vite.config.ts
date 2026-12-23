import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite-plus';
import { ldrawLibraryPlugin } from '@brick-workshop/render/ldraw-library';
import { splashPlugin } from '@brick-workshop/render/splash-plugin';

export default defineConfig(({ mode }) => {
  const workspaceRoot = fileURLToPath(new URL('../../', import.meta.url));
  const env = loadEnv(mode, workspaceRoot, ['LDRAW_']);
  return {
    envDir: workspaceRoot,
    server: { host: '127.0.0.1' },
    preview: { host: '127.0.0.1' },
    // The city is built in a worker that imports the engine as a module.
    worker: { format: 'es' as const },
    build: {
      // three.js and React rarely change, so they get their own chunk: a deploy then only
      // invalidates the small app chunk in returning visitors' caches. The chunks are still
      // all needed at startup, so the limit only quiets the size warning.
      chunkSizeWarningLimit: 1500,
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] },
        },
      },
    },
    plugins: [
      react(),
      splashPlugin({
        title: 'Brick & Run',
        message: 'Loading…',
        colors: {
          background: '#0b0514',
          ink: '#fff3d8',
          muted: '#ff8cc6',
          shadow: 'rgb(0 0 0 / 0.45)',
        },
        // The logo's: yellow into pink, then teal into blue.
        bricks: [
          ['#ffd23f', '#3b1405'],
          ['#ffa433', '#3b1405'],
          ['#ff6b5a', '#fff3d8'],
          ['#ff3f86', '#fff3d8'],
          ['#ff1f9c', '#fff3d8'],
          ['#fff3d8', '#ff1f9c'],
          ['#7dfbe6', '#06283a'],
          ['#14cfd6', '#06283a'],
          ['#1a8df0', '#f4fff2'],
        ],
      }),
      ldrawLibraryPlugin(resolve(workspaceRoot, env.LDRAW_LIBRARY_PATH || 'data/ldraw')),
    ],
  };
});
