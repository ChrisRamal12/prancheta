/**
 * Complemento dos estaduais sem fonte suficiente (SPEC §4: os 27 estaduais).
 * Em AP, MS, RN e TO as fontes livres só trazem 2–3 clubes; aqui entram os clubes tradicionais que faltam
 * (lista editorial), com elenco GERADO pelo construtor do mundo (marcado como gerado).
 *
 *   npx tsx scripts/import/estaduais-complemento.ts   (idempotente; também roda no fim de `npm run import:data`)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClubeSeed, EstadualSeed } from '../../packages/data/src/schema';

const DIR = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');

/** [nome, curto, sigla, cidade, cor principal, cor secundária] */
type Novo = [string, string, string, string, string, string];
const COMPLEMENTO: Record<string, { nome: string; clubes: Novo[] }> = {
  AP: {
    nome: 'Campeonato Amapaense',
    clubes: [
      ['Santana Esporte Clube', 'Santana', 'SAN', 'Santana', '#d4202c', '#ffffff'],
      ['Ypiranga Clube', 'Ypiranga-AP', 'YPI', 'Macapá', '#f2c200', '#0a5c2c'],
      ['Santos Futebol Clube (AP)', 'Santos-AP', 'SAP', 'Macapá', '#111111', '#ffffff'],
      ['Oratório Recreativo Clube', 'Oratório', 'ORA', 'Macapá', '#1b4fa0', '#ffffff'],
      ['Esporte Clube Macapá', 'Macapá', 'MAC', 'Macapá', '#0a5c2c', '#ffffff'],
      ['São Paulo Futebol Clube (AP)', 'São Paulo-AP', 'SPA', 'Macapá', '#d4202c', '#111111'],
    ],
  },
  MS: {
    nome: 'Campeonato Sul-Mato-Grossense',
    clubes: [
      ['Costa Rica Esporte Clube', 'Costa Rica-MS', 'CRE', 'Costa Rica', '#1b4fa0', '#ffffff'],
      ['Corumbaense Futebol Clube', 'Corumbaense', 'COR', 'Corumbá', '#111111', '#ffffff'],
      ['Dourados Atlético Clube', 'Dourados', 'DOU', 'Dourados', '#d4202c', '#ffffff'],
      ['Clube Esportivo Aquidauanense', 'Aquidauanense', 'AQU', 'Aquidauana', '#0a5c2c', '#ffffff'],
      ['Novo Esporte Clube', 'Novo', 'NOV', 'Campo Grande', '#f28c00', '#111111'],
    ],
  },
  RN: {
    nome: 'Campeonato Potiguar',
    clubes: [
      ['Associação Cultural Esporte Clube Baraúnas', 'Baraúnas', 'BAR', 'Mossoró', '#1b4fa0', '#ffffff'],
      ['Associação Desportiva Potiguar', 'Potiguar', 'POT', 'Mossoró', '#d4202c', '#ffffff'],
      ['Santa Cruz Esporte Clube (RN)', 'Santa Cruz-RN', 'SCR', 'Santa Cruz', '#d4202c', '#111111'],
      ['Força e Luz Futebol e Cultura', 'Força e Luz', 'FEL', 'Natal', '#f2c200', '#111111'],
      ['Globo Futebol Clube', 'Globo', 'GLO', 'Ceará-Mirim', '#1b4fa0', '#f2c200'],
    ],
  },
  TO: {
    nome: 'Campeonato Tocantinense',
    clubes: [
      ['Interporto Futebol Clube', 'Interporto', 'INT', 'Porto Nacional', '#d4202c', '#ffffff'],
      ['União Atlético Clube', 'União-TO', 'UNI', 'Araguaína', '#1b4fa0', '#ffffff'],
      ['Gurupi Esporte Clube', 'Gurupi', 'GUR', 'Gurupi', '#0a5c2c', '#f2c200'],
      ['Palmas Futebol e Regatas', 'Palmas', 'PAL', 'Palmas', '#0a5c2c', '#ffffff'],
      ['Tocantins Esporte Clube', 'Tocantins', 'TOC', 'Miracema do Tocantins', '#f28c00', '#1b4fa0'],
    ],
  },
};

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const clubes = JSON.parse(readFileSync(join(DIR, 'clubes.json'), 'utf8')) as ClubeSeed[];
const estaduais = JSON.parse(readFileSync(join(DIR, 'estaduais.json'), 'utf8')) as EstadualSeed[];
let novosClubes = 0;
let novosEstaduais = 0;
for (const [uf, comp] of Object.entries(COMPLEMENTO)) {
  for (const [nome, curto, sigla, cidade, c1, c2] of comp.clubes) {
    const id = slug(curto);
    if (clubes.some((c) => c.id === id || (c.uf === uf && c.curto === curto))) continue;
    clubes.push({ id, nome, curto, sigla, pais: 'BRA', uf, cidade, cores: [c1, c2], estadio: { nome: `Estádio de ${cidade}`, cap: 4000 }, torcida: 8, rep: 14, divisao: null, tipo: 'brasileiro', sitelinks: 0 });
    novosClubes++;
  }
  if (estaduais.some((e) => e.uf === uf)) continue;
  // participantes: clubes do estado nas competições nacionais primeiro, depois os tradicionais do complemento
  const times = clubes
    .filter((c) => c.uf === uf && c.tipo === 'brasileiro')
    .sort((a, b) => Number(!!b.divisao) - Number(!!a.divisao) || b.rep - a.rep)
    .slice(0, 8)
    .map((c) => c.id);
  estaduais.push({
    uf,
    nome: comp.nome,
    formato: { tipo: 'liga', classificam: 4, mata: [{ nome: 'Semifinal', idaVolta: false }, { nome: 'Final', idaVolta: true }] },
    times,
    premio: 250_000,
    vagasCdb: 1,
    vagasD: 1,
    fonte: 'clubes do estado nas competições nacionais + lista editorial de clubes tradicionais (elencos gerados)',
  } as EstadualSeed);
  novosEstaduais++;
}
writeFileSync(join(DIR, 'clubes.json'), JSON.stringify(clubes, null, 1));
writeFileSync(join(DIR, 'estaduais.json'), JSON.stringify(estaduais, null, 1));
console.log(`complemento: +${novosClubes} clubes, +${novosEstaduais} estaduais → ${estaduais.length} estaduais`);
