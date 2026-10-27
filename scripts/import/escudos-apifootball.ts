/**
 * Escudos pela API-Football (api-sports.io): `/teams?country=` traz o logo de cada time (media.api-sports.io),
 * todos no mesmo padrão (PNG com fundo transparente). Só o ID do time entra no repositório (`e:<id>`);
 * a imagem é carregada pelo navegador. O escudo do Wikimedia, quando existe, fica como alternativa.
 *
 * Chave e cache: veja scripts/import/apifootball.ts.
 *
 *   npx tsx scripts/import/escudos-apifootball.ts     → atualiza packages/data/seeds/assets-remotos.json
 *
 * Casamento: nome parecido E (mesmo ano de fundação OU mesma cidade OU nome idêntico sem ambiguidade).
 * Escudo errado é pior que escudo procedural, então na dúvida o clube fica como está.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClubeSeed } from '../../packages/data/src/schema';
import { api, LimiteAtingido, requisicoesUsadas } from './apifootball';

const SEEDS = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');

interface TimeApi {
  team: { id: number; name: string; code: string | null; country: string; founded: number | null; national: boolean; logo: string };
  venue: { city: string | null } | null;
}

/** Nome do país na API a partir do código do nosso seed. */
const PAIS_API: Record<string, string> = {
  BRA: 'Brazil', ARG: 'Argentina', URU: 'Uruguay', PAR: 'Paraguay', CHI: 'Chile', COL: 'Colombia', ECU: 'Ecuador', PER: 'Peru', BOL: 'Bolivia', VEN: 'Venezuela',
  ENG: 'England', ESP: 'Spain', ITA: 'Italy', GER: 'Germany', FRA: 'France', MON: 'France', POR: 'Portugal', NED: 'Netherlands', BEL: 'Belgium', TUR: 'Turkey', SCO: 'Scotland',
  KSA: 'Saudi-Arabia', USA: 'USA', CAN: 'Canada', MEX: 'Mexico', GRE: 'Greece', RUS: 'Russia', UKR: 'Ukraine', AUT: 'Austria', SUI: 'Switzerland', DEN: 'Denmark', SWE: 'Sweden',
  NOR: 'Norway', FIN: 'Finland', CZE: 'Czech-Republic', SVK: 'Slovakia', CRO: 'Croatia', SRB: 'Serbia', SVN: 'Slovenia', BIH: 'Bosnia', ALB: 'Albania', POL: 'Poland',
  HUN: 'Hungary', ROU: 'Romania', BUL: 'Bulgaria', CYP: 'Cyprus', ISR: 'Israel', IRL: 'Ireland', LVA: 'Latvia', BLR: 'Belarus', MDA: 'Moldova', AZE: 'Azerbaijan', KAZ: 'Kazakhstan',
  JPN: 'Japan', KOR: 'South-Korea', CHN: 'China', QAT: 'Qatar', UAE: 'United-Arab-Emirates', BHR: 'Bahrain', JOR: 'Jordan', IRQ: 'Iraq', IRN: 'Iran', UZB: 'Uzbekistan',
  AUS: 'Australia', NZL: 'New-Zealand', THA: 'Thailand', MAS: 'Malaysia', VIE: 'Vietnam', IDN: 'Indonesia',
  EGY: 'Egypt', MAR: 'Morocco', ALG: 'Algeria', TUN: 'Tunisia', LBY: 'Libya', SDN: 'Sudan', RSA: 'South-Africa', NGA: 'Nigeria', GHA: 'Ghana', MLI: 'Mali', CMR: 'Cameroon',
  TAN: 'Tanzania', RWA: 'Rwanda', ZIM: 'Zimbabwe', ANG: 'Angola', COD: 'Congo-DR',
  CRC: 'Costa-Rica', HON: 'Honduras', PAN: 'Panama', JAM: 'Jamaica', SLV: 'El-Salvador',
};

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ec|ac|afc|club|clube|de|da|do|del|la|futebol|football|futbol|esporte|sport|sporting|associacao|sociedade|cd|ca|se|cr)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const tokens = (s: string) => new Set(norm(s).split(' ').filter((t) => t.length > 1));
function semelhanca(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / Math.min(A.size, B.size);
}
/** Proporção de palavras em comum sobre o total (desempata "Austin" × "Austin Bold"). */
function jaccard(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return A.size + B.size ? inter / (A.size + B.size - inter) : 0;
}
/** Times que não são o principal do clube (feminino, base, B). */
const SECUNDARIO = /(\bW$|\bU-?\d{2}\b|\bII$|\bIII$|\sB$|\bRes\.?$|\bWomen\b|\bFem(inino)?\b|\bSub-?\d{2}\b|\bReserves?\b|\bYouth\b)/i;
/** A API grava a cidade como "Cidade, Estado" no Brasil. */
const ESTADO: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão',
  MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};
/** Correções manuais (id do clube → id do time na API) para casos que as regras não resolvem. */
const FIXOS: Record<string, number> = {
  'austin-fc': 16489, // a API registra a fundação como 2021; o Austin Bold (2018) roubava o casamento
};
const simples =(s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

const clubes = JSON.parse(readFileSync(join(SEEDS, 'clubes.json'), 'utf8')) as ClubeSeed[];
const arqAssets = join(SEEDS, 'assets-remotos.json');
const assets = JSON.parse(readFileSync(arqAssets, 'utf8')) as { formato?: string; clubes: Record<string, string>; jogadores: Record<string, string> };

// países com mais clubes primeiro (se o limite diário acabar, o que mais aparece no jogo já foi feito)
const contagem = new Map<string, number>();
for (const c of clubes) if (PAIS_API[c.pais]) contagem.set(PAIS_API[c.pais], (contagem.get(PAIS_API[c.pais]) ?? 0) + 1);
const paises = [...contagem.keys()].sort((a, b) => contagem.get(b)! - contagem.get(a)!);

/** Pontuação do par clube × time da API; 0 = não serve. */
function pontuar(c: ClubeSeed, t: TimeApi): number {
  if (t.team.national || SECUNDARIO.test(t.team.name)) return 0;
  const nome = Math.max(semelhanca(c.nome, t.team.name), semelhanca(c.curto, t.team.name));
  if (nome < 0.6) return 0;
  const [cidadeApi, estadoApi] = (t.venue?.city ?? '').split(',').map((s) => s.trim());
  // homônimo de outro estado (Rio Branco-ES × Rio Branco-PR)
  if (c.pais === 'BRA' && c.uf && ESTADO[c.uf] && estadoApi && simples(estadoApi) !== simples(ESTADO[c.uf])) return 0;
  const temCidades = !!c.cidade && !!cidadeApi;
  const mesmaCidade = temCidades && simples(c.cidade!) === simples(cidadeApi);
  const temFundacao = !!c.fundacao && !!t.team.founded;
  const dif = temFundacao ? Math.abs(c.fundacao! - t.team.founded!) : 99;
  // cidade diferente só passa com a mesma fundação; fundação bem diferente só passa na mesma cidade
  if (temCidades && !mesmaCidade && dif !== 0) return 0;
  if (temFundacao && dif > 1 && !mesmaCidade) return 0;
  const jac = Math.max(jaccard(c.nome, t.team.name), jaccard(c.curto, t.team.name));
  const identico = norm(c.curto) === norm(t.team.name) || norm(c.nome) === norm(t.team.name);
  const confirmado = dif === 0 || mesmaCidade || (dif <= 1 && jac === 1);
  // sem confirmação (fundação/cidade), só aceita nome idêntico
  if (!confirmado && !identico) return 0;
  let extra = 0.3 * jac;
  if (dif === 0) extra += 0.4;
  else if (dif <= 1) extra += 0.2;
  if (mesmaCidade) extra += 0.25;
  if (t.team.code && t.team.code === c.sigla) extra += 0.1;
  return nome + extra;
}

let casados = 0;
let novos = 0;
let pulados = 0;
try {
  for (const pais of paises) {
    let times: TimeApi[];
    try {
      times = (await api<{ response: TimeApi[] }>(`/teams?country=${pais}`)).response ?? [];
    } catch (e) {
      if (e instanceof LimiteAtingido) throw e;
      console.log(`  ${pais}: ${(e as Error).message}`);
      continue;
    }
    const doPais = clubes.filter((c) => PAIS_API[c.pais] === pais);
    // refaz o país do zero: casamentos antigos que não passam mais nas regras saem
    for (const c of doPais) {
      const resto = (assets.clubes[c.id] ?? '').split('|').filter((x) => x && !x.startsWith('e:'));
      if (resto.length) assets.clubes[c.id] = resto.join('|');
      else delete assets.clubes[c.id];
    }
    // cada time da API vai para um clube só: o par de maior pontuação ganha
    const pares: { c: ClubeSeed; t: TimeApi; s: number; seg: number }[] = [];
    for (const c of doPais) {
      const fixo = FIXOS[c.id] && times.find((t) => t.team.id === FIXOS[c.id]);
      if (fixo) {
        pares.push({ c, t: fixo, s: 99, seg: 0 });
        continue;
      }
      const ord = times.map((t) => ({ t, s: pontuar(c, t) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
      if (!ord.length) continue;
      const seg = ord[1]?.s ?? 0;
      // dois candidatos empatados = ambíguo
      if (ord[0].s - seg < 0.1) {
        pulados++;
        continue;
      }
      pares.push({ c, t: ord[0].t, s: ord[0].s, seg });
    }
    pares.sort((a, b) => b.s - a.s);
    const usados = new Set<number>();
    let n = 0;
    for (const p of pares) {
      if (usados.has(p.t.team.id)) continue;
      usados.add(p.t.team.id);
      const anteriores = (assets.clubes[p.c.id] ?? '').split('|').filter((x) => x && !x.startsWith('e:'));
      if (!anteriores.length) novos++;
      assets.clubes[p.c.id] = ['e:' + p.t.team.id, ...anteriores].join('|');
      casados++;
      n++;
    }
    console.log(`  ${pais}: ${n}/${doPais.length}`);
  }
} catch (e) {
  if (!(e instanceof LimiteAtingido)) throw e;
  console.log('Limite diário da API atingido — rode de novo amanhã para continuar (o cache guarda o que já veio).');
}
writeFileSync(arqAssets, JSON.stringify(assets));
console.log(`escudos da API-Football: ${casados} (${novos} clubes que não tinham escudo) · ambíguos pulados: ${pulados} · requisições usadas agora: ${requisicoesUsadas()}`);
