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
      splashPlugin({
        title: 'Brick Shift',
        message: 'Loading…',
        colors: {
          background: '#15181d',
          ink: '#f2f4f7',
          muted: '#b7c0cc',
          shadow: 'rgb(0 0 0 / 0.45)',
        },
      }),
      ldrawLibraryPlugin(resolve(workspaceRoot, env.LDRAW_LIBRARY_PATH || 'data/ldraw')),
    ],
  };
});
