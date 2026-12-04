// Gera www/bundle.js (JavaScript do app em um arquivo só).
import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.js'],
  outfile: 'www/bundle.js',
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  sourcemap: true,
  define: { __JAMENDO_CLIENT_ID__: JSON.stringify((process.env.JAMENDO_CLIENT_ID ?? '').trim()) },
  logLevel: 'info'
});
