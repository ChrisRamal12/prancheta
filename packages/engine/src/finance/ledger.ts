import type { Club, WorldState } from '../types';
import { toCivil } from '../core/date';

export type CatReceita = 'bilheteria' | 'tv' | 'socios' | 'patrocinio' | 'premios' | 'vendas' | 'investidor' | 'outros';
export type CatDespesa = 'salarios' | 'compras' | 'estrutura' | 'obras' | 'base' | 'juros' | 'luvas' | 'comissoes' | 'operacional' | 'olheiros' | 'bichos' | 'outros';

export const NOMES_RECEITA: Record<CatReceita, string> = {
  bilheteria: 'Bilheteria',
  tv: 'Direitos de TV',
  socios: 'Sócio-torcedor',
  patrocinio: 'Patrocínio',
  premios: 'Premiações',
  vendas: 'Venda de jogadores',
  investidor: 'Aporte do investidor',
  outros: 'Outras receitas',
};

export const NOMES_DESPESA: Record<CatDespesa, string> = {
  salarios: 'Folha salarial',
  compras: 'Compra de jogadores',
  estrutura: 'Manutenção da estrutura',
  obras: 'Obras',
  base: 'Categorias de base',
  juros: 'Juros da dívida',
  luvas: 'Luvas',
  comissoes: 'Comissões de empresários',
  operacional: 'Custos operacionais',
  olheiros: 'Rede de olheiros',
  bichos: 'Bichos e premiações ao elenco',
  outros: 'Outras despesas',
};

export function mesChave(dia: number): string {
  const { y, m } = toCivil(dia);
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function receita(w: WorldState, club: Club, cat: CatReceita, valor: number): void {
  if (!(valor > 0)) return;
  const v = Math.round(valor);
  club.fin.caixa += v;
  const m = club.fin.mes;
  m.rec[cat] = (m.rec[cat] ?? 0) + v;
  void w;
}

export function despesa(w: WorldState, club: Club, cat: CatDespesa, valor: number): void {
  if (!(valor > 0)) return;
  const v = Math.round(valor);
  club.fin.caixa -= v;
  const m = club.fin.mes;
  m.desp[cat] = (m.desp[cat] ?? 0) + v;
  void w;
}

/** Fecha o mês: arquiva lançamentos (mantém 24 meses). */
export function fecharMes(club: Club, novoMes: string): void {
  club.fin.hist.push(club.fin.mes);
  if (club.fin.hist.length > 24) club.fin.hist.splice(0, club.fin.hist.length - 24);
  club.fin.mes = { mes: novoMes, rec: {}, desp: {} };
}

export function folhaMensal(w: WorldState, club: Club): number {
  let s = 0;
  for (const id of club.elenco) {
    const p = w.players[id];
    if (!p || p.clube !== club.id) continue;
    s += p.contrato.salario * (p.emp && p.emp.de !== club.id ? 1 - p.emp.salarioPctOrigem / 100 : 1);
  }
  for (const id of club.baseIds) {
    const p = w.players[id];
    if (p && p.clube === club.id) s += p.contrato.salario;
  }
  // jogadores emprestados por este clube que ele ainda paga em parte
  return Math.round(s);
}
