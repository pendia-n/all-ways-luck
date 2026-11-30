import { cp, rm } from 'node:fs/promises';
import { build } from 'esbuild';

await rm('dist', { force: true, recursive: true });
await cp('game-public', 'dist', { recursive: true });
await build({
  bundle: true,
  entryPoints: ['client/main.js'],
  format: 'esm',
  minify: true,
  outfile: 'dist/duel.js',
  target: 'es2022',
});
