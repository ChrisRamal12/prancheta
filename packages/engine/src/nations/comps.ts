import type { Competition, Confed, Stage, WorldState } from '../types';
import type { Day } from '../core/date';
import { mkComp, mkStage } from '../season/templates';
import { datasFifa, dy } from '../season/calendar';

const M = 1_000_000;

function mataSel(nome: string, esperados: number, datas: Day[], o: Partial<Stage> = {}): Stage {
  return mkStage({ nome, tipo: 'mata', esperados, datas, idaVolta: false, prorrogacao: true, neutro: true, pareamento: 'chave', ...o });
}

/** Copa do Mundo com 48 seleções (12 grupos de 4). */
export function copaDoMundo(ano: number, grupos: string[][] | null, times: string[], sede: string[]): Competition {
  const d = (m: number, dd: number) => dy(ano, m, dd);
  const datasPorGrupo: Day[][] = [];
  for (let g = 0; g < 12; g++) {
    const md1 = d(6, 11) + Math.floor((g * 6) / 12);
    datasPorGrupo.push([md1, md1 + 6, d(6, 24) + Math.floor(g / 3)]);
  }
  const participantes = grupos ? grupos.flat() : times;
  const fases: Stage[] = [
    mkStage({
      nome: 'Fase de grupos',
      tipo: 'grupos',
      turnos: 1,
      nGrupos: 12,
      datas: datasPorGrupo[0],
      datasPorGrupo,
      esperados: 48,
      participantes,
      distribuicao: grupos ? 'fixa' : 'potes',
      classificam: 2,
      melhoresTerceiros: 8,
      neutro: true,
    }),
    mataSel('16 avos de final', 32, [d(7, 1)], { pareamento: 'ranking' }),
    mataSel('Oitavas de final', 16, [d(7, 5)]),
    mataSel('Quartas de final', 8, [d(7, 10)]),
    mataSel('Semifinal', 4, [d(7, 14)]),
    mataSel('Disputa do 3º lugar', 2, [d(7, 18)], { fontes: [{ fase: 4, tipo: 'perdedores' }], pareamento: 'fixo' }),
    mataSel('Final', 2, [d(7, 19)], { fontes: [{ fase: 4, tipo: 'vencedores' }], pareamento: 'fixo' }),
  ];
  return mkComp(`WC-${ano}`, 'WC', `Copa do Mundo ${ano}`, 'Copa do Mundo', ano, fases, {
    selecoes: true,
    prioridade: 100,
    importancia: 5,
    meta: { sede },
    premio: { participacao: 0, porFase: [], campeao: 0, vice: 0 },
  });
}

/** Torneio continental de seleções em formato simplificado (grupos + mata-mata). */
export function torneioContinental(id: string, nome: string, curto: string, ano: number, times: string[]): Competition | null {
  const n = times.length;
  if (n < 4) return null;
  const d = (m: number, dd: number) => dy(ano, m, dd);
  const gDatas = [d(6, 15), d(6, 19), d(6, 23)];
  const fases: Stage[] = [];
  let nG: number;
  let classificam: number;
  let terceiros = 0;
  let ko: number;
  if (n >= 20) {
    nG = 6;
    classificam = 2;
    terceiros = 4;
    ko = 16;
  } else if (n >= 14) {
    nG = 4;
    classificam = 2;
    ko = 8;
  } else if (n >= 10) {
    nG = 3;
    classificam = 2;
    terceiros = 2;
    ko = 8;
  } else if (n >= 6) {
    nG = 2;
    classificam = 2;
    ko = 4;
  } else {
    nG = 1;
    classificam = 2;
    ko = 2;
  }
  const usados = Math.min(n, nG * 4 + (nG === 1 ? 1 : 0) + (nG === 3 ? 3 : 0));
  const parts = times.slice(0, usados);
  fases.push(
    mkStage({
      nome: nG === 1 ? 'Fase única' : 'Fase de grupos',
      tipo: 'grupos',
      turnos: 1,
      nGrupos: nG,
      datas: nG === 1 ? [d(6, 15), d(6, 18), d(6, 21), d(6, 24), d(6, 27)] : gDatas,
      esperados: parts.length,
      participantes: parts,
      distribuicao: 'potes',
      classificam,
      melhoresTerceiros: terceiros || undefined,
      neutro: true,
    }),
  );
  const koDatas: Record<number, Day> = { 16: d(6, 28), 8: d(7, 2), 4: d(7, 7), 2: d(7, 12) };
  let k = ko;
  let first = true;
  while (k >= 2) {
    const nomeFase = k === 16 ? 'Oitavas de final' : k === 8 ? 'Quartas de final' : k === 4 ? 'Semifinal' : 'Final';
    fases.push(mataSel(nomeFase, k, [koDatas[k]], { pareamento: first ? (nG === 2 && classificam === 2 ? 'cruzado' : 'ranking') : 'chave', fontes: first && nG === 2 ? [{ fase: 0, tipo: 'posicao', pos: [1, 2] }] : undefined }));
    first = false;
    k /= 2;
  }
  return mkComp(`${id}-${ano}`, id, nome, curto, ano, fases, { selecoes: true, prioridade: 95, importancia: 4, premio: { participacao: 0, porFase: [], campeao: 0, vice: 0 } });
}

export const CONTINENTAIS: Record<Confed, { id: string; nome: string; curto: string; max: number }> = {
  CONMEBOL: { id: 'COPA_AMERICA', nome: 'Copa América', curto: 'Copa América', max: 16 },
  UEFA: { id: 'EURO', nome: 'Eurocopa', curto: 'Euro', max: 24 },
  CAF: { id: 'CAN', nome: 'Copa Africana de Nações', curto: 'CAN', max: 24 },
  AFC: { id: 'COPA_ASIA', nome: 'Copa da Ásia', curto: 'Copa da Ásia', max: 24 },
  CONCACAF: { id: 'GOLD_CUP', nome: 'Copa Ouro', curto: 'Copa Ouro', max: 16 },
  OFC: { id: 'OFC_CUP', nome: 'Copa das Nações da OFC', curto: 'OFC', max: 8 },
};

/** Datas dos jogos de eliminatórias (2 por data FIFA) ao longo do ciclo. */
export function datasEliminatorias(anoCopa: number): Day[] {
  const out: Day[] = [];
  const anos = [anoCopa - 3, anoCopa - 2, anoCopa - 1];
  for (const a of anos) {
    const janelas = datasFifa(a);
    janelas.forEach((j, i) => {
      if (a === anoCopa - 3 && i < 2) return; // ano pós-Copa: começa em setembro
      if (a === anoCopa - 2 && i === 1) return; // junho do ano continental
      out.push(j.inicio + 2, j.inicio + 6);
    });
  }
  return out;
}

/** Vagas por confederação na Copa (48). */
export const VAGAS_COPA: Record<Confed, number> = { UEFA: 17, CONMEBOL: 6, CAF: 9, AFC: 9, CONCACAF: 6, OFC: 1 };

export function eliminatorias(anoCopa: number, confed: Confed, times: string[], vagas: number): Competition | null {
  if (times.length <= vagas || times.length < 2) return null;
  const datas = datasEliminatorias(anoCopa);
  const n = times.length;
  let stage: Stage;
  if (n <= 10) {
    const rodadas = 2 * (n - 1);
    stage = mkStage({ nome: 'Tabela única', tipo: 'pontos', turnos: 2, nGrupos: 1, datas: datas.slice(0, rodadas), esperados: n, participantes: [...times], classificam: vagas });
  } else {
    const nG = Math.max(2, Math.round(n / 5));
    const porGrupo = Math.max(1, Math.floor(vagas / nG));
    const extra = vagas - porGrupo * nG;
    const tam = Math.ceil(n / nG);
    stage = mkStage({
      nome: 'Fase de grupos',
      tipo: 'grupos',
      turnos: 2,
      nGrupos: nG,
      datas: datas.slice(0, 2 * (tam - 1)),
      esperados: n,
      participantes: [...times],
      distribuicao: 'potes',
      classificam: porGrupo,
      melhoresTerceiros: extra > 0 ? extra : undefined,
    });
  }
  return mkComp(`ELI_${confed}-${anoCopa}`, `ELI_${confed}`, `Eliminatórias ${confed} ${anoCopa}`, `Eliminatórias`, anoCopa - 3, [stage], {
    selecoes: true,
    prioridade: 90,
    importancia: 4,
    meta: { anoCopa, confed, vagas },
    premio: { participacao: 0, porFase: [], campeao: 0, vice: 0 },
  });
}

export function amistosos(ano: number): Competition {
  const c = mkComp(`AMI-${ano}`, 'AMI', `Amistosos internacionais ${ano}`, 'Amistoso', ano, [
    mkStage({ nome: 'Amistosos', tipo: 'mata', esperados: 0, datas: [], gerada: true }),
  ], { selecoes: true, prioridade: 80, importancia: 1, premio: { participacao: 0, porFase: [], campeao: 0, vice: 0 } });
  return c;
}

/** Sedes das próximas Copas. */
export function sedesCopa(w: WorldState, ano: number): string[] {
  if (ano === 2026) return ['USA', 'MEX', 'CAN'];
  if (ano === 2030) return ['ESP', 'POR', 'MAR', 'ARG', 'URU', 'PAR'];
  if (ano === 2034) return ['KSA'];
  const rot: Confed[] = ['UEFA', 'CONCACAF', 'AFC', 'CAF', 'CONMEBOL'];
  const confed = rot[((ano - 2038) / 4) % rot.length];
  const cands = Object.values(w.nations)
    .filter((n) => n.confed === confed)
    .sort((a, b) => b.pontos - a.pontos);
  return cands.slice(0, 1).map((n) => n.id);
}

export { M };
