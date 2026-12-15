import { defineConfig } from 'vite';

// relative paths for builds, so the site works under /hangul-pals/ on GitHub Pages
export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
}));
