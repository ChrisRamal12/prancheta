// Gera supabase/functions/leilao/motor.js: as regras da sala do leilão (packages/engine) num arquivo só,
// para a função do Supabase (Deno) e o servidor local de teste usarem o mesmo código do jogo.
//   npm run build:funcao-leilao
import { build } from 'esbuild';

await build({
  entryPoints: ['packages/engine/src/match/leilaoSala.ts'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  outfile: 'supabase/functions/leilao/motor.js',
  banner: { js: '// Gerado por scripts/funcao-leilao.mjs a partir de packages/engine. Não edite à mão.' },
  logLevel: 'info',
});
