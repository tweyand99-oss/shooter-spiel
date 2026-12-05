import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/shooter-spiel/',
  test: {
    include: ['tests/logic/**/*.test.ts'],
  },
});
