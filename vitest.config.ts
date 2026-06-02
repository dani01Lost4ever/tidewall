import { defineConfig } from 'vitest/config';

// Core simulation tests run headlessly in Node — no jsdom, no canvas.
// This proves the core never touches the DOM or Phaser.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
