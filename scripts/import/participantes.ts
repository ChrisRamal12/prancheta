import { links, secao, todasSecoes, wikitext, type Lang } from './wiki';
import { buscar } from './search';
import { qidsDeTitulos } from './wikidata';

export interface Candidato {
  lang: Lang;
  titulo: string;
  rotulo: string;
}

/** Linhas estruturadas (tabelas, mapas, listas) de uma seção — ignora prosa. */
function linhasEstruturadas(text: string): string {
  return text
    .split('\n')
    .filter((l) => /^\s*(\||!|\{\{\s*location map|\{\{\s*Location map|\*|#|\{\{\s*(fb|Fb|team|Team|flagicon|bandeira|Bandeira)|\{\|)/.test(l) || /\{\{\s*location map~/i.test(l))
    .join('\n');
}

const RE_SECAO_EN = /^(Teams|Participating teams|Participants|Clubs|Qualified teams|Teams and venues|Stadiums and locations|Personnel and kits|Format|Group stage|Groups?\b|Draw)/i;
const RE_SECAO_PT = /^(Participantes|Equipes participantes|Clubes participantes|Times participantes|Clubes|Equipes|Participantes de 2026|Fórmula de disputa|Primeira fase|Fase de grupos|Grupo)/i;

/** Candidatos (links) de uma página de competição. */
export async function candidatosDaPagina(lang: Lang, titulo: string, re?: RegExp, estrito = true): Promise<Candidato[]> {
  const p = await wikitext(lang, titulo);
  if (!p) return [];
  const rex = re ?? (lang === 'en' ? RE_SECAO_EN : RE_SECAO_PT);
  const secs = todasSecoes(p.text, rex);
  const txt = secs.length ? secs.join('\n') : (secao(p.text, rex) ?? '');
  const alvo = estrito ? linhasEstruturadas(txt) : txt;
  return links(alvo).map((l) => ({ lang, titulo: l.alvo, rotulo: l.rotulo }));
}

/** Busca e retorna o primeiro título existente para o estadual. */
export async function paginaEstadual(uf: string, nome: string, en: string[], pt: string[]): Promise<{ lang: Lang; titulo: string }[]> {
  const out: { lang: Lang; titulo: string }[] = [];
  for (const t of en) if (await wikitext('en', t)) out.push({ lang: 'en', titulo: t });
  const achadosPt = await buscar('pt', `${nome} 2026`);
  const pref = achadosPt.filter((t) => t.includes('2026') && t.includes(nome.replace('Campeonato ', '')) && !/Segunda|Série B|Série A2|Módulo II|Feminino|Série C|B1|B2/.test(t));
  for (const t of [...pt, ...pref]) if (!out.some((o) => o.titulo === t) && (await wikitext('pt', t))) out.push({ lang: 'pt', titulo: t });
  if (!out.length) {
    // artigo geral do campeonato
    const geral = (await buscar('pt', `${nome} de Futebol Masculino`)).filter((t) => t.startsWith(nome) && !/Segunda|Feminino/.test(t));
    for (const t of geral.slice(0, 1)) out.push({ lang: 'pt', titulo: t });
    const geralEn = (await buscar('en', nome)).filter((t) => t === nome);
    for (const t of geralEn) out.push({ lang: 'en', titulo: t });
  }
  void uf;
  return out;
}

/** Resolve candidatos para QIDs. */
export async function resolverQids(cands: Candidato[]): Promise<{ qid: string; c: Candidato }[]> {
  const out: { qid: string; c: Candidato }[] = [];
  for (const lang of ['en', 'pt'] as Lang[]) {
    const cs = cands.filter((c) => c.lang === lang);
    if (!cs.length) continue;
    const m = await qidsDeTitulos(lang, cs.map((c) => c.titulo));
    for (const c of cs) {
      const r = m.get(c.titulo);
      if (r) out.push({ qid: r.qid, c });
    }
  }
  return out;
}
