import type { Competition, Fixture, Stage, StandingRow, Tie, WorldState } from '../types';
import { Rng, rngFor } from '../core/rng';
import { crossRounds, roundRobin } from './schedule';
import { compareCampaign, computeStandings } from './standings';

// ───────────── ganchos (preenchidos pelo módulo do mundo) ─────────────

export const hooks: {
  faseGerada?: (w: WorldState, comp: Competition, idx: number) => void;
  compEncerrada?: (w: WorldState, comp: Competition) => void;
} = {};

// ───────────── utilidades ─────────────

export function nextId(w: WorldState, prefix: string): string {
  const n = (w.seq[prefix] ?? 0) + 1;
  w.seq[prefix] = n;
  return `${prefix}${n}`;
}

export function addFixture(w: WorldState, f: Fixture): void {
  w.fixtures[f.id] = f;
  const k = 'd' + f.dia;
  (w.agenda[k] ??= []).push(f.id);
}

export function moveFixture(w: WorldState, f: Fixture, novoDia: number): void {
  const k = 'd' + f.dia;
  const arr = w.agenda[k];
  if (arr) {
    const i = arr.indexOf(f.id);
    if (i >= 0) arr.splice(i, 1);
    if (!arr.length) delete w.agenda[k];
  }
  f.dia = novoDia;
  (w.agenda['d' + novoDia] ??= []).push(f.id);
}

/** Força de um time (para potes, sorteios e chaves). */
export function forcaTime(w: WorldState, id: string): number {
  const c = w.clubs[id];
  if (c) return c.rep;
  const n = w.nations[id];
  if (n) return n.pontos / 20;
  return 0;
}

export function paisDoTime(w: WorldState, id: string): string {
  return w.clubs[id]?.pais ?? id;
}

export function isClassico(w: WorldState, a: string, b: string): boolean {
  const ca = w.clubs[a];
  return !!ca && ca.rivais.includes(b);
}

export function stageFixtures(w: WorldState, s: Stage): Fixture[] {
  return s.jogos.map((id) => w.fixtures[id]).filter(Boolean);
}

export function groupStandings(w: WorldState, comp: Competition, faseIdx: number, g: number): StandingRow[] {
  const s = comp.fases[faseIdx];
  const grp = s.grupos[g];
  if (!grp) return [];
  const fx = stageFixtures(w, s).filter((f) => f.grupo === g || (s.cruzado && f.grupo === (g ^ 1)));
  if (s.cruzado) {
    // grupos cruzados: classificação só com os times do grupo, considerando jogos contra o grupo par
    const rel = stageFixtures(w, s).filter((f) => grp.times.includes(f.casa) || grp.times.includes(f.fora));
    return computeStandings(grp.times, rel, comp.id).filter((r) => grp.times.includes(r.time));
  }
  return computeStandings(grp.times, fx, comp.id);
}

// ───────────── geração de fases ─────────────

function distribuirGrupos(w: WorldState, comp: Competition, s: Stage, rng: Rng): void {
  const n = s.nGrupos ?? 1;
  const parts = [...s.participantes];
  const grupos: string[][] = Array.from({ length: n }, () => []);
  const dist = s.distribuicao ?? (n === 1 ? 'fixa' : 'potes');
  if (n === 1) {
    grupos[0] = parts;
  } else if (dist === 'fixa' || dist === 'regional') {
    const size = Math.ceil(parts.length / n);
    parts.forEach((t, i) => grupos[Math.floor(i / size)].push(t));
  } else if (dist === 'serpentina') {
    parts.forEach((t, i) => {
      const r = Math.floor(i / n);
      const k = i % n;
      grupos[r % 2 === 0 ? k : n - 1 - k].push(t);
    });
  } else if (dist === 'sorteio') {
    rng.shuffle(parts);
    parts.forEach((t, i) => grupos[i % n].push(t));
  } else {
    // potes por força, evitando mesmo país quando possível
    const ord = [...parts].sort((a, b) => forcaTime(w, b) - forcaTime(w, a) || (a < b ? -1 : 1));
    const potes: string[][] = [];
    for (let i = 0; i < ord.length; i += n) potes.push(ord.slice(i, i + n));
    for (const pote of potes) {
      const sh = rng.shuffle([...pote]);
      const livres = new Set(grupos.map((_, i) => i).filter((i) => grupos[i].length < Math.ceil(parts.length / n)));
      for (const t of sh) {
        const pais = paisDoTime(w, t);
        const cands = [...livres].filter((g) => !comp.continental || !grupos[g].some((x) => paisDoTime(w, x) === pais));
        const escolha = cands.length ? cands[0] : [...livres][0];
        if (escolha === undefined) throw new Error(`distribuirGrupos: sem grupo livre em ${comp.id} fase ${s.nome} (${parts.length} times, ${n} grupos)`);
        grupos[escolha].push(t);
        livres.delete(escolha);
      }
    }
  }
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  s.grupos = grupos.map((times, i) => ({ nome: n === 1 ? 'Único' : `Grupo ${n > 26 ? i + 1 : letras[i]}`, times }));
}

function dataRodada(s: Stage, r: number, g = 0): number {
  const dg = s.datasPorGrupo?.[g];
  if (dg && r < dg.length) return dg[r];
  if (r < s.datas.length) return s.datas[r];
  const last = s.datas[s.datas.length - 1] ?? 0;
  return last + 3 * (r - s.datas.length + 1);
}

function gerarPontos(w: WorldState, comp: Competition, idx: number, rng: Rng): void {
  const s = comp.fases[idx];
  if (!s.grupos.length || s.grupos.every((g) => !g.times.length)) distribuirGrupos(w, comp, s, rng);
  const rodadasPorGrupo: { g: number; rounds: [string, string][][] }[] = [];
  if (s.cruzado) {
    for (let g = 0; g + 1 < s.grupos.length; g += 2) {
      rodadasPorGrupo.push({ g, rounds: crossRounds(rng.shuffle([...s.grupos[g].times]), rng.shuffle([...s.grupos[g + 1].times])) });
    }
  } else {
    s.grupos.forEach((grp, g) => rodadasPorGrupo.push({ g, rounds: roundRobin(rng.shuffle([...grp.times]), s.turnos) }));
  }
  for (const { g, rounds } of rodadasPorGrupo) {
    const lim = s.rodadas ? Math.min(s.rodadas, rounds.length) : rounds.length;
    for (let r = 0; r < lim; r++) {
      for (const [casa, fora] of rounds[r]) {
        const f: Fixture = {
          id: nextId(w, 'f'),
          comp: comp.id,
          fase: idx,
          grupo: g,
          rodada: r + 1,
          dia: dataRodada(s, r, g),
          casa,
          fora,
          neutro: s.neutro || undefined,
          classico: isClassico(w, casa, fora) || undefined,
        };
        addFixture(w, f);
        s.jogos.push(f.id);
      }
    }
  }
  s.gerada = true;
}

function parear(w: WorldState, comp: Competition, s: Stage, rng: Rng): [string, string][] {
  const p = [...s.participantes];
  const pares: [string, string][] = [];
  const grupoDe = grupoDosParticipantes(comp, s);
  switch (s.pareamento) {
    case 'fixo':
    case 'chave':
      for (let i = 0; i + 1 < p.length; i += 2) {
        const a = p[i];
        const b = p[i + 1];
        // na chave, o melhor (por força) decide em casa
        if (s.pareamento === 'chave' && forcaTime(w, b) > forcaTime(w, a) + 3) pares.push([b, a]);
        else pares.push([a, b]);
      }
      break;
    case 'ranking': {
      for (let i = 0; i < p.length / 2; i++) pares.push([p[i], p[p.length - 1 - i]]);
      break;
    }
    case 'cruzado': {
      // 1º do grupo A × 2º do B, 1º do B × 2º do A (grupos da fase de origem)
      const srcIdx = s.fontes?.[0]?.fase ?? comp.fases.indexOf(s) - 1;
      const src = comp.fases[srcIdx];
      if (src && src.grupos.length >= 2) {
        const tabs = src.grupos.map((_, g) => groupStandings(w, comp, srcIdx, g));
        for (let g = 0; g + 1 < tabs.length; g += 2) {
          const [a1, a2] = [tabs[g][0]?.time, tabs[g][1]?.time];
          const [b1, b2] = [tabs[g + 1][0]?.time, tabs[g + 1][1]?.time];
          if (a1 && b2) pares.push([a1, b2]);
          if (b1 && a2) pares.push([b1, a2]);
        }
      } else {
        for (let i = 0; i < p.length / 2; i++) pares.push([p[i], p[p.length - 1 - i]]);
      }
      break;
    }
    case 'potes': {
      if (s.potesPorForca) p.sort((a, b) => forcaTime(w, b) - forcaTime(w, a) || (a < b ? -1 : 1));
      const half = p.length / 2;
      const pote1 = p.slice(0, half);
      const pote2 = rng.shuffle(p.slice(half));
      for (let i = 0; i < half; i++) pares.push([pote1[i], pote2[i]]);
      break;
    }
    default: {
      const sh = rng.shuffle(p);
      for (let i = 0; i + 1 < sh.length; i += 2) {
        const a = sh[i];
        const b = sh[i + 1];
        pares.push(forcaTime(w, a) >= forcaTime(w, b) ? [a, b] : [b, a]);
      }
    }
  }
  // evita confronto de times do mesmo grupo de origem (troca com o par seguinte)
  if (grupoDe && s.pareamento !== 'chave' && s.pareamento !== 'fixo') {
    for (let i = 0; i < pares.length; i++) {
      if (grupoDe[pares[i][0]] !== undefined && grupoDe[pares[i][0]] === grupoDe[pares[i][1]]) {
        for (let j = 0; j < pares.length; j++) {
          if (j === i) continue;
          const gi = grupoDe[pares[i][0]];
          const gj = grupoDe[pares[j][0]];
          if (grupoDe[pares[j][1]] !== gi && grupoDe[pares[i][1]] !== gj) {
            const tmp = pares[i][1];
            pares[i][1] = pares[j][1];
            pares[j][1] = tmp;
            break;
          }
        }
      }
    }
  }
  return pares;
}

function grupoDosParticipantes(comp: Competition, s: Stage): Record<string, number> | null {
  const fontes = s.fontes ?? [];
  for (const f of fontes) {
    const src = comp.fases[f.fase];
    if (src && src.tipo === 'grupos' && src.grupos.length > 1) {
      const m: Record<string, number> = {};
      src.grupos.forEach((g, i) => g.times.forEach((t) => (m[t] = i)));
      return m;
    }
  }
  return null;
}

function gerarMata(w: WorldState, comp: Competition, idx: number, rng: Rng): void {
  const s = comp.fases[idx];
  const pares = parear(w, comp, s, rng);
  s.ties = [];
  pares.forEach(([a, b], i) => {
    const tie: Tie = { id: `${comp.id}:${idx}:${i}`, a, b, jogos: [] };
    if (s.idaVolta) {
      const f1: Fixture = { id: nextId(w, 'f'), comp: comp.id, fase: idx, rodada: 1, dia: s.datas[0], casa: b, fora: a, tie: tie.id, jogo: 1, classico: isClassico(w, a, b) || undefined };
      const f2: Fixture = { id: nextId(w, 'f'), comp: comp.id, fase: idx, rodada: 2, dia: s.datas[1] ?? s.datas[0] + 7, casa: a, fora: b, tie: tie.id, jogo: 2, decisivo: !s.vantagemMelhor, classico: isClassico(w, a, b) || undefined };
      addFixture(w, f1);
      addFixture(w, f2);
      tie.jogos.push(f1.id, f2.id);
      s.jogos.push(f1.id, f2.id);
    } else {
      const casaPior = s.mandoUnico === 'pior' && !s.neutro;
      const f: Fixture = {
        id: nextId(w, 'f'),
        comp: comp.id,
        fase: idx,
        rodada: 1,
        dia: s.datas[0],
        casa: casaPior ? b : a,
        fora: casaPior ? a : b,
        neutro: s.neutro || undefined,
        tie: tie.id,
        decisivo: true,
        classico: isClassico(w, a, b) || undefined,
      };
      addFixture(w, f);
      tie.jogos.push(f.id);
      s.jogos.push(f.id);
    }
    s.ties.push(tie);
  });
  s.gerada = true;
}

export function generateStage(w: WorldState, comp: Competition, idx: number): void {
  const s = comp.fases[idx];
  if (s.gerada) return;
  const rng = rngFor(w.seed, comp.id, idx, 'gerar');
  if (s.participantes.length < 2) {
    // fase sem participantes suficientes: conclui direto repassando quem houver
    s.gerada = true;
    s.concluida = true;
    s.saida = [...s.participantes];
    propagate(w, comp, idx);
    return;
  }
  // datas que já passaram (atrasos por adiamentos): empurra a fase para frente
  const minDia = w.dia + 1;
  if (s.datas.length && s.datas[0] < minDia) {
    const d = minDia - s.datas[0] + 1;
    s.datas = s.datas.map((x) => x + d);
    if (s.datasPorGrupo) s.datasPorGrupo = s.datasPorGrupo.map((g) => g.map((x) => x + d));
  }
  if (s.tipo === 'mata') gerarMata(w, comp, idx, rng);
  else gerarPontos(w, comp, idx, rng);
  hooks.faseGerada?.(w, comp, idx);
}

/** Tenta gerar fases cujas vagas já foram preenchidas. */
export function tryGenerate(w: WorldState, comp: Competition): void {
  comp.fases.forEach((s, i) => {
    if (!s.gerada && s.participantes.length >= s.esperados) generateStage(w, comp, i);
  });
}

// ───────────── resultados e conclusão ─────────────

export function tieWinner(w: WorldState, tie: Tie, vantagemMelhor = false): { vencedor: string; perdedor: string } | null {
  const fx = tie.jogos.map((id) => w.fixtures[id]);
  if (fx.some((f) => !f.res)) return null;
  let ga = 0;
  let gb = 0;
  for (const f of fx) {
    const r = f.res!;
    if (f.casa === tie.a) {
      ga += r.gc;
      gb += r.gf;
    } else {
      ga += r.gf;
      gb += r.gc;
    }
  }
  if (ga === gb) {
    if (vantagemMelhor) return { vencedor: tie.a, perdedor: tie.b };
    const last = fx[fx.length - 1];
    const r = last.res!;
    const pa = last.casa === tie.a ? (r.pc ?? 0) : (r.pf ?? 0);
    const pb = last.casa === tie.a ? (r.pf ?? 0) : (r.pc ?? 0);
    if (pa === pb) return { vencedor: tie.a, perdedor: tie.b }; // fallback determinístico
    return pa > pb ? { vencedor: tie.a, perdedor: tie.b } : { vencedor: tie.b, perdedor: tie.a };
  }
  return ga > gb ? { vencedor: tie.a, perdedor: tie.b } : { vencedor: tie.b, perdedor: tie.a };
}

/** Agregado do jogo de ida para o jogo de volta, na perspectiva do mandante da volta. */
export function agregadoPara(w: WorldState, f: Fixture): [number, number] | undefined {
  if (!f.tie || f.jogo !== 2) return undefined;
  const comp = w.comps[f.comp];
  const s = comp.fases[f.fase];
  const tie = s.ties.find((t) => t.id === f.tie);
  if (!tie) return undefined;
  const ida = w.fixtures[tie.jogos[0]];
  if (!ida?.res) return undefined;
  // ida: casa = b, fora = a; volta: casa = a
  return f.casa === ida.fora ? [ida.res.gf, ida.res.gc] : [ida.res.gc, ida.res.gf];
}

export function onFixturePlayed(w: WorldState, f: Fixture): void {
  const comp = w.comps[f.comp];
  if (!comp) return;
  const s = comp.fases[f.fase];
  if (f.tie) {
    const tie = s.ties.find((t) => t.id === f.tie);
    if (tie && !tie.vencedor) {
      const r = tieWinner(w, tie, !!s.vantagemMelhor);
      if (r) {
        tie.vencedor = r.vencedor;
        tie.perdedor = r.perdedor;
      }
    }
  }
  checkStageComplete(w, comp, f.fase);
}

export function checkStageComplete(w: WorldState, comp: Competition, idx: number): void {
  const s = comp.fases[idx];
  if (s.concluida || !s.gerada) return;
  if (s.tipo === 'mata') {
    if (s.ties.some((t) => !t.vencedor)) return;
    s.saida = s.ties.map((t) => t.vencedor!);
  } else {
    if (stageFixtures(w, s).some((f) => !f.res)) return;
    s.saida = classificadosPontos(w, comp, idx);
  }
  s.concluida = true;
  propagate(w, comp, idx);
}

/** Classificados de uma fase de pontos/grupos na ordem de campanha. */
export function classificadosPontos(w: WorldState, comp: Competition, idx: number): string[] {
  const s = comp.fases[idx];
  const tabelas = s.grupos.map((_, g) => groupStandings(w, comp, idx, g));
  if (s.faixa) {
    const [de, ate] = s.faixa;
    return tabelas[0].slice(de - 1, ate).map((r) => r.time);
  }
  const k = s.classificam ?? 0;
  const porPosicao: StandingRow[][] = [];
  for (let pos = 0; pos < k; pos++) {
    const linha = tabelas.map((t) => t[pos]).filter(Boolean);
    linha.sort(compareCampaign);
    porPosicao.push(linha);
  }
  const out = porPosicao.flat().map((r) => r.time);
  if (s.melhoresTerceiros) {
    const terceiros = tabelas.map((t) => t[k]).filter(Boolean);
    terceiros.sort(compareCampaign);
    out.push(...terceiros.slice(0, s.melhoresTerceiros).map((r) => r.time));
  }
  return out;
}

function saidaPorFonte(w: WorldState, comp: Competition, src: number, tipo: string, pos?: number[]): string[] {
  const s = comp.fases[src];
  if (tipo === 'classificados') return s.saida ?? [];
  if (tipo === 'vencedores') return s.ties.map((t) => t.vencedor!).filter(Boolean);
  if (tipo === 'perdedores') return s.ties.map((t) => t.perdedor!).filter(Boolean);
  // posicao
  const tabelas = s.grupos.map((_, g) => groupStandings(w, comp, src, g));
  const out: StandingRow[] = [];
  for (const p of pos ?? []) {
    const linha = tabelas.map((t) => t[p - 1]).filter(Boolean);
    linha.sort(compareCampaign);
    out.push(...linha);
  }
  return out.map((r) => r.time);
}

/** Repassa classificados para fases seguintes e outras competições. */
export function propagate(w: WorldState, comp: Competition, idx: number): void {
  comp.fases.forEach((dst, j) => {
    if (j <= idx) return;
    const fontes = dst.fontes ?? [{ fase: j - 1, tipo: 'classificados' as const }];
    for (const fo of fontes) {
      if (fo.fase !== idx) continue;
      for (const t of saidaPorFonte(w, comp, idx, fo.tipo, fo.pos)) if (!dst.participantes.includes(t)) dst.participantes.push(t);
    }
  });
  for (const d of comp.destinos ?? []) {
    if (d.fase !== idx) continue;
    const alvo = w.comps[d.comp];
    if (!alvo) continue;
    const lista = d.tipo === 'posicao' ? saidaPorFonte(w, comp, idx, 'posicao', [d.pos ?? 3]) : saidaPorFonte(w, comp, idx, d.tipo);
    const st = alvo.fases[d.faseDestino];
    for (const t of lista) if (!st.participantes.includes(t)) st.participantes.push(t);
    tryGenerate(w, alvo);
  }
  // encerramento
  if (comp.fases.every((s) => s.concluida)) finalizeComp(w, comp);
  else tryGenerate(w, comp);
}

export function finalizeComp(w: WorldState, comp: Competition): void {
  if (comp.encerrada) return;
  comp.encerrada = true;
  const last = comp.fases[comp.fases.length - 1];
  if (last.tipo === 'mata') {
    const final = last.ties[0];
    comp.campeao = final?.vencedor;
    comp.vice = final?.perdedor;
  } else {
    const tab = groupStandings(w, comp, comp.fases.length - 1, 0);
    comp.campeao = tab[0]?.time;
    comp.vice = tab[1]?.time;
  }
  comp.classificacaoFinal = classificacaoGeral(w, comp);
  hooks.compEncerrada?.(w, comp);
}

/** Classificação geral: campeão, vice, depois por fase alcançada e campanha. */
export function classificacaoGeral(w: WorldState, comp: Competition): string[] {
  const alcance: Record<string, number> = {};
  const rows: Record<string, StandingRow> = {};
  comp.fases.forEach((s, i) => {
    for (const t of s.participantes) alcance[t] = Math.max(alcance[t] ?? -1, i);
    for (const f of stageFixtures(w, s)) {
      if (!f.res) continue;
      for (const [t, gp, gc] of [
        [f.casa, f.res.gc, f.res.gf],
        [f.fora, f.res.gf, f.res.gc],
      ] as [string, number, number][]) {
        const r = (rows[t] ??= { time: t, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0, cv: 0, ca: 0 });
        r.j++;
        r.gp += gp;
        r.gc += gc;
        if (gp > gc) {
          r.v++;
          r.pts += 3;
        } else if (gp === gc) {
          r.e++;
          r.pts++;
        } else r.d++;
      }
    }
  });
  const only = comp.fases.length === 1 && comp.fases[0].tipo !== 'mata';
  if (only) return groupStandings(w, comp, 0, 0).map((r) => r.time);
  const times = Object.keys(alcance);
  times.sort((a, b) => {
    if (a === comp.campeao) return -1;
    if (b === comp.campeao) return 1;
    if (a === comp.vice) return -1;
    if (b === comp.vice) return 1;
    if (alcance[b] !== alcance[a]) return alcance[b] - alcance[a];
    const ra = rows[a];
    const rb = rows[b];
    if (!ra || !rb) return ra ? -1 : rb ? 1 : 0;
    return compareCampaign(ra, rb);
  });
  return times;
}

/** Fase alcançada por um time numa competição (índice) ou -1. */
export function faseAlcancada(comp: Competition, time: string): number {
  let r = -1;
  comp.fases.forEach((s, i) => {
    if (s.participantes.includes(time)) r = i;
  });
  return r;
}

/** Times eliminados/ativos. */
export function timeAtivo(comp: Competition, time: string): boolean {
  if (comp.encerrada) return false;
  const i = faseAlcancada(comp, time);
  if (i < 0) return false;
  const s = comp.fases[i];
  if (!s.concluida) return true;
  if (s.tipo === 'mata') return s.ties.some((t) => t.vencedor === time) && i < comp.fases.length - 1;
  return (s.saida ?? []).includes(time);
}
