import type { Categoria, Pe, Player, Pos } from '../types';
import type { Rng } from '../core/rng';
import { clamp } from '../core/math';
import type { Day } from '../core/date';
import { ageAt } from '../core/date';
import { calcValor, gerarAtributos, posicoesSecundarias, salarioJusto } from './attributes';
import { gerarNome } from './names';

export interface GenPlayerOpts {
  id: string;
  nac: string;
  pos: Pos;
  ovr: number;
  pot?: number;
  idade: number;
  dia: Day;
  clube: string | null;
  repClube: number;
  agente: string;
  base?: Categoria;
  nome?: string;
  apelido?: string;
}

export function categoriaPorIdade(idade: number): Categoria | undefined {
  if (idade <= 16) return 'S15';
  if (idade <= 18) return 'S17';
  if (idade <= 20) return 'S20';
  return undefined;
}

export function gerarPe(rng: Rng, pos: Pos): Pe {
  if (pos === 'LE' || pos === 'PD') return rng.chance(0.75) ? 'E' : rng.chance(0.85) ? 'D' : 'A';
  return rng.chance(0.78) ? 'D' : rng.chance(0.8) ? 'E' : 'A';
}

export function gerarPersonalidade(rng: Rng) {
  const t = () => clamp(Math.round(rng.gauss(11, 4)), 1, 20);
  return { prof: t(), amb: t(), leal: t(), temp: t(), pres: t() };
}

export function potencialPorIdade(rng: Rng, ovr: number, idade: number, bonus = 0): number {
  let ganho: number;
  if (idade <= 17) ganho = rng.range(6, 26);
  else if (idade <= 20) ganho = rng.range(3, 20);
  else if (idade <= 23) ganho = rng.range(1, 12);
  else if (idade <= 26) ganho = rng.range(0, 5);
  else ganho = 0;
  return Math.round(clamp(ovr + ganho + bonus, ovr, 97));
}

export function gerarJogador(rng: Rng, o: GenPlayerOpts): Player {
  const nm = o.nome ? { nome: o.nome, apelido: o.apelido ?? o.nome } : gerarNome(rng, o.nac);
  const a = gerarAtributos(rng, o.pos, o.ovr);
  const birthOffset = rng.int(0, 364);
  const nasc = o.dia - o.idade * 365 - birthOffset - Math.floor(o.idade / 4);
  const pot = o.pot ?? potencialPorIdade(rng, o.ovr, o.idade);
  const p: Player = {
    id: o.id,
    nome: nm.nome,
    apelido: nm.apelido,
    nasc,
    nac: o.nac,
    pos: o.pos,
    posSec: posicoesSecundarias(a, o.pos),
    pe: gerarPe(rng, o.pos),
    alt: Math.round(clamp(rng.gauss(o.pos === 'GOL' ? 189 : o.pos === 'ZAG' ? 186 : 178, 6), 160, 205)),
    a,
    pot,
    pers: gerarPersonalidade(rng),
    moral: 65,
    forma: 50,
    cond: 100,
    ritmo: 60,
    susp: {},
    cart: {},
    clube: o.clube,
    contrato: { salario: 0, fim: o.dia + 365 * rng.int(1, 4), multa: 0, est: true },
    valor: 0,
    temp: {},
    car: { j: 0, g: 0, a: 0, titulos: 0 },
    sel: { j: 0, g: 0 },
    hist: [],
    agente: o.agente,
    gerado: true,
    asset: o.id,
  };
  if (o.base) p.base = o.base;
  const idade = ageAt(nasc, o.dia);
  p.contrato.salario = o.clube ? salarioJusto(p, o.dia, o.repClube) : 0;
  if (!o.clube) p.contrato.fim = o.dia;
  p.valor = calcValor(p, o.dia);
  p.contrato.multa = multaPadrao(p.valor, idade);
  return p;
}

export function multaPadrao(valor: number, idade: number): number {
  const fator = idade <= 23 ? 4 : idade <= 28 ? 3 : 2;
  return Math.max(500_000, Math.round((valor * fator) / 100_000) * 100_000);
}
