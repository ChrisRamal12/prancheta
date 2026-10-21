/** Constrói o mundo a partir dos seeds reais e mostra um resumo (validação rápida). */
import { createWorld, toISO, simularDias, ratingAt } from '../packages/engine/src/index';
import { construirMundo } from '../packages/data/src/build';
import { lerOverrides, lerSeeds } from './seeds';

const dias = Number(process.argv[2] ?? 0);
const seeds = lerSeeds();
const t0 = performance.now();
const input = construirMundo(seeds, { seed: 2026, overrides: lerOverrides() });
const w = createWorld(input);
console.log(`mundo criado em ${((performance.now() - t0) / 1000).toFixed(1)}s — clubes ${Object.keys(w.clubs).length}, jogadores ${Object.keys(w.players).length}, competições ${Object.keys(w.comps).length}, jogos ${Object.keys(w.fixtures).length}`);
const top = Object.values(w.players)
  .filter((p) => !p.gerado)
  .sort((a, b) => ratingAt(b.a, b.pos) - ratingAt(a.a, a.pos))
  .slice(0, 15)
  .map((p) => `${p.apelido} (${p.clube ? w.clubs[p.clube]?.curto : 'livre'}) ${ratingAt(p.a, p.pos).toFixed(0)}`);
console.log('top:', top.join(' | '));
for (const id of ['flamengo', 'palmeiras', 'corinthians', 'remo', 'mirassol']) {
  const c = w.clubs[id];
  if (!c) continue;
  const el = c.elenco.map((x) => w.players[x]).sort((a, b) => ratingAt(b.a, b.pos) - ratingAt(a.a, a.pos));
  console.log(`${c.curto} rep ${c.rep} torcida ${c.torcida}k elenco ${el.length} (gerados ${el.filter((p) => p.gerado).length}) top11 ${(el.slice(0, 11).reduce((s, p) => s + ratingAt(p.a, p.pos), 0) / 11).toFixed(1)} — ${el.slice(0, 5).map((p) => p.apelido).join(', ')}`);
}
if (dias > 0) {
  const t1 = performance.now();
  simularDias(w, dias);
  console.log(`simulados ${dias} dias em ${((performance.now() - t1) / 1000).toFixed(1)}s — data ${toISO(w.dia)}`);
  for (const c of Object.values(w.comps).filter((x) => x.encerrada && x.campeao).slice(0, 60)) console.log(`  ${c.nome}: ${w.clubs[c.campeao!]?.curto ?? w.nations[c.campeao!]?.nome}`);
}
if (dias > 0) {
  const nomeDe = (id: string) => w.clubs[id]?.curto ?? w.nations[id]?.nome ?? id;
  for (const t of w.historico.temporadas) {
    console.log(`Temporada ${t.ano}:`);
    for (const c of t.campeoes.filter((x) => !x.comp.startsWith('EST_'))) console.log(`  ${c.nome}: ${nomeDe(c.campeao)}${c.vice ? ` (vice ${nomeDe(c.vice)})` : ''}`);
    console.log('  Estaduais:', t.campeoes.filter((x) => x.comp.startsWith('EST_')).map((c) => `${c.comp.slice(4)} ${nomeDe(c.campeao)}`).join(', '));
    console.log('  Artilheiros:', t.artilheiros.filter((a) => ['BRA_A', 'LIB', 'WC'].includes(a.comp)).map((a) => `${a.comp} ${a.nome} ${a.gols}`).join(' | '));
    console.log('  Craque:', t.bolaDeOuro?.nome);
  }
  console.log('Série A 2027:', w.participantes.serieA.map(nomeDe).join(', '));
}
