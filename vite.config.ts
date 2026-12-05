import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/shooter-spiel/',
  build: { target: 'es2022' }, // top-level await für das Laden der Physik
  test: {
    include: ['tests/logic/**/*.test.ts'],
  },
});
