// Gera www/bundle.js. A chave do YouTube vem da variável de ambiente
// YOUTUBE_API_KEY (secret no GitHub) para não ficar no repositório.
import { build } from 'esbuild';

const apiKey = (process.env.YOUTUBE_API_KEY ?? '').trim();

await build({
  entryPoints: ['src/main.js'],
  outfile: 'www/bundle.js',
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  sourcemap: !apiKey, // o sourcemap não é necessário no APK com chave
  define: { __YOUTUBE_API_KEY__: JSON.stringify(apiKey) },
  logLevel: 'info'
});

console.log(apiKey
  ? 'Busca do YouTube: ativada.'
  : 'Busca do YouTube: SEM chave, o app usará o catálogo de demonstração.');
