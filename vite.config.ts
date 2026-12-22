import { defineConfig } from 'vite-plus';

export default defineConfig({
  defaultPackage: './apps/brick-studio',
  test: {
    include: [
      'packages/**/*.test.ts',
      'apps/brick-studio/tooling/**/*.test.ts',
      'packages/brick-game/src/**/*.test.ts',
      'apps/brick-island/src/**/*.test.ts',
      'apps/brick-and-run/src/**/*.test.ts',
      'apps/brick-shift/src/**/*.test.ts',
      'apps/portfolio/src/**/*.test.ts',
    ],
    setupFiles: ['./packages/brick-engine/src/highs.test-setup.ts'],
  },
  lint: {
    plugins: ['typescript', 'react'],
    // react-three-fiber code mutates three.js objects and refs inside useFrame by design.
    rules: { 'react/immutability': 'off' },
  },
  fmt: { singleQuote: true, semi: true },
});
