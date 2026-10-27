import type { Competition, Confed, WorldState } from '../types';
import { generateStage, tryGenerate } from '../competition/progress';
import {
  brasileiroSub20,
  copaCentroOeste,
  copaDoBrasil,
  copaNordeste,
  copaNorte,
  copaSulSudeste,
  copaVerde,
  copinha,
  estadual,
  libertadores,
  ligaEstrangeira,
  recopa,
  serieA,
  serieB,
  serieC,
  serieD,
  sulamericana,
  supercopa,
} from './templates';
import { datasFifa, dy, isContinentalYear, isWorldCupYear, janelas, periodoTorneioSelecoes } from './calendar';
import { amistosos, CONTINENTAIS, copaDoMundo, eliminatorias, sedesCopa, torneioContinental, VAGAS_COPA } from '../nations/comps';

export function addMarco(w: WorldState, dia: number, marco: string): void {
  (w.marcos['d' + dia] ??= []).push(marco);
}

function addComp(w: WorldState, c: Competition | null): void {
  if (!c) return;
  w.comps[c.id] = c;
}

/** Completa uma lista até n com candidatos ainda não usados. */
function padTo(lista: string[], n: number, candidatos: string[], usados: Set<string>): string[] {
  // sem repetidos e sem quem já entrou numa lista anterior (o mesmo clube em duas fases deixava uma vaga vazia nos grupos)
  const out = [...new Set(lista)].filter((x) => !usados.has(x));
  for (const x of out) usados.add(x);
  for (const c of candidatos) {
    if (out.length >= n) break;
    if (!usados.has(c)) {
      out.push(c);
      usados.add(c);
    }
  }
  return out.slice(0, n);
}

/** Cria todas as competições e marcos da temporada `ano` a partir de `w.participantes`. */
export function startSeason(w: WorldState, ano: number): void {
  const P = w.participantes;
  w.ano = ano;
  // divisões
  for (const c of Object.values(w.clubs)) if (c.pais === 'BRA') c.divisao = null;
  for (const id of P.serieA) if (w.clubs[id]) w.clubs[id].divisao = 'A';
  for (const id of P.serieB) if (w.clubs[id]) w.clubs[id].divisao = 'B';
  for (const id of P.serieC) if (w.clubs[id]) w.clubs[id].divisao = 'C';
  for (const id of P.serieD) if (w.clubs[id]) w.clubs[id].divisao = 'D';

  addComp(w, serieA(ano, P.serieA));
  addComp(w, serieB(ano, P.serieB));
  addComp(w, serieC(ano, P.serieC));
  if (P.serieD.length >= 12) addComp(w, serieD(ano, P.serieD));

  // Copa do Brasil: ajusta tamanhos (r1 par; r2 tal que (r1/2 + r2) seja potência coerente)
  const cdb = P.cdb;
  const r1 = cdb.r1.slice(0, cdb.r1.length - (cdb.r1.length % 2));
  const n2alvo = 88;
  const r2 = cdb.r2.slice(0, Math.max(0, n2alvo - r1.length / 2));
  const r3 = cdb.r3.slice(0, 4);
  while (r3.length < 4 && r2.length > 0) r3.push(r2.pop()!);
  const n3 = (r1.length / 2 + r2.length) / 2 + r3.length;
  if (Number.isInteger(n3) && n3 % 4 === 0 && P.cdb.r5.length + n3 / 4 === 32) {
    addComp(w, copaDoBrasil(ano, r1, r2, r3, P.cdb.r5));
  } else {
    // fallback: tamanhos não padrão → completa com reputação
    const todos = [...cdb.r1, ...cdb.r2, ...cdb.r3].filter((t) => !P.cdb.r5.includes(t));
    const ord = [...new Set(todos)].sort((a, b) => (w.clubs[a]?.rep ?? 0) - (w.clubs[b]?.rep ?? 0));
    while (ord.length < 106) {
      const extra = Object.values(w.clubs).find((c) => c.pais === 'BRA' && !ord.includes(c.id) && !P.cdb.r5.includes(c.id));
      if (!extra) break;
      ord.unshift(extra.id);
    }
    addComp(w, copaDoBrasil(ano, ord.slice(0, 28), ord.slice(28, 102), ord.slice(102, 106), P.cdb.r5));
  }

  // CONMEBOL
  const usados = new Set<string>();
  const estrangeiros = Object.values(w.clubs)
    .filter((c) => c.continental)
    .sort((a, b) => b.rep - a.rep)
    .map((c) => c.id);
  const brasil = [...P.serieA, ...P.serieB];
  const libG = padTo(P.lib.grupos, 28, [...estrangeiros, ...brasil], usados);
  const libE2 = padTo(P.lib.e2, 13, [...estrangeiros, ...brasil], usados);
  const libE1 = padTo(P.lib.e1, 6, [...estrangeiros, ...brasil], usados);
  addComp(w, libertadores(ano, libE1, libE2, libG));
  const sulG = padTo(P.sul.grupos, 12, [...brasil, ...estrangeiros], usados);
  const sulP = padTo(P.sul.primeira, 32, [...estrangeiros, ...brasil], usados);
  addComp(w, sulamericana(ano, sulP, sulG));
  if (P.recopa) addComp(w, recopa(ano, P.recopa[0], P.recopa[1]));
  if (P.supercopa) addComp(w, supercopa(ano, P.supercopa[0], P.supercopa[1]));

  // regionais
  if (P.ne.length >= 8) addComp(w, copaNordeste(ano, P.ne));
  if (P.sulse.length >= 4) addComp(w, copaSulSudeste(ano, P.sulse));
  if (P.norte.length >= 8) addComp(w, copaNorte(ano, P.norte));
  if (P.co.length >= 8) addComp(w, copaCentroOeste(ano, P.co));
  if (P.norte.length >= 8 || P.co.length >= 8) addComp(w, copaVerde(ano));

  // base
  if (P.copinha.length >= 16) addComp(w, copinha(ano, P.copinha));
  if (P.sub20.length >= 8) addComp(w, brasileiroSub20(ano, P.sub20));

  // estaduais
  for (const e of w.estaduais) {
    if (e.times.length < 4) continue;
    addComp(w, estadual(ano, e.uf, e.nome, e.times, e.formato, e.premio));
  }

  // ligas estrangeiras jogáveis
  for (const c of Object.values(w.clubs)) if (c.pais !== 'BRA') c.liga = undefined;
  for (const l of w.ligas ?? []) {
    const times = l.times.filter((t) => w.clubs[t]);
    if (times.length < 4) continue;
    for (const t of times) w.clubs[t].liga = l.id;
    addComp(w, ligaEstrangeira(ano, { ...l, times }));
  }

  // seleções
  startNationsSeason(w, ano);

  for (const c of Object.values(w.comps)) if (c.ano === ano || c.id.startsWith('ELI_')) tryGenerate(w, c);

  // marcos
  for (const j of janelas(ano)) {
    addMarco(w, j.inicio, 'janela_abre');
    addMarco(w, j.fim, 'janela_fecha');
  }
  datasFifa(ano).forEach((j, i) => {
    addMarco(w, j.inicio - 4, `convocacao:${i}`);
    addMarco(w, j.inicio, `fifa_inicio:${i}`);
    addMarco(w, j.fim, 'fifa_fim');
  });
  const torneio = periodoTorneioSelecoes(ano);
  if (torneio) {
    addMarco(w, torneio.inicio - 12, 'convocacao:torneio');
    addMarco(w, torneio.inicio - 10, 'torneio_inicio');
    addMarco(w, torneio.fim + 1, 'torneio_fim');
  }
  addMarco(w, dy(ano, 12, 20), 'fim_temporada');
  addMarco(w, dy(ano, 7, 1), 'meio_temporada');
}

export function nacoesPorConfed(w: WorldState): Record<Confed, string[]> {
  const out: Record<Confed, string[]> = { CONMEBOL: [], UEFA: [], CAF: [], AFC: [], CONCACAF: [], OFC: [] };
  for (const n of Object.values(w.nations)) out[n.confed].push(n.id);
  for (const k of Object.keys(out) as Confed[]) out[k].sort((a, b) => w.nations[b].pontos - w.nations[a].pontos);
  return out;
}

function startNationsSeason(w: WorldState, ano: number): void {
  addComp(w, amistosos(ano));
  if (isWorldCupYear(ano)) {
    const grupos = ano === 2026 && w.copa2026 ? w.copa2026 : null;
    const classificados = grupos ? grupos.flat() : w.historico.classificadosCopa[String(ano)] ?? [];
    let times = classificados.filter((t) => w.nations[t]);
    if (!grupos) {
      const ranking = Object.values(w.nations).sort((a, b) => b.pontos - a.pontos).map((n) => n.id);
      for (const id of [...sedesCopa(w, ano), ...ranking]) {
        if (times.length >= 48) break;
        if (w.nations[id] && !times.includes(id)) times.push(id);
      }
      times = times.slice(0, 48);
    }
    addComp(w, copaDoMundo(ano, grupos, times, sedesCopa(w, ano)));
  }
  if (isContinentalYear(ano)) {
    const porConfed = nacoesPorConfed(w);
    for (const [confed, def] of Object.entries(CONTINENTAIS) as [Confed, (typeof CONTINENTAIS)[Confed]][]) {
      let times = porConfed[confed].slice(0, def.max);
      if (confed === 'CONMEBOL') times = [...times, ...porConfed.CONCACAF.slice(0, 6)].slice(0, 16);
      addComp(w, torneioContinental(def.id, def.nome, def.curto, ano, times));
    }
  }
  if (isWorldCupYear(ano - 1)) {
    // começa o ciclo de eliminatórias para a próxima Copa
    const anoCopa = ano + 3;
    const sedes = sedesCopa(w, anoCopa);
    const porConfed = nacoesPorConfed(w);
    for (const confed of Object.keys(porConfed) as Confed[]) {
      const times = porConfed[confed].filter((t) => !sedes.includes(t));
      const vagasSede = sedes.filter((s) => w.nations[s]?.confed === confed).length;
      const vagas = Math.max(0, VAGAS_COPA[confed] - vagasSede);
      addComp(w, eliminatorias(anoCopa, confed, times, vagas));
    }
  }
}


export { generateStage };
