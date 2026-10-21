import meta from '@prancheta/data/seeds/meta.json';
import { Icone, type NomeIcone } from '../ui/icones';

const fmt = (n: number) => n.toLocaleString('pt-BR');

/** Marcos do calendário de 2026 (D6/D13 da SPEC). */
const CALENDARIO: { quando: string; oque: string; destaque?: boolean }[] = [
  { quando: 'jan', oque: 'Estaduais e Copinha abrem a temporada' },
  { quando: '1º fev', oque: 'Supercopa do Brasil' },
  { quando: 'fev–mar', oque: 'Copa do Brasil, Libertadores e Sul-Americana começam' },
  { quando: 'abr–dez', oque: 'Brasileirão: Séries A, B, C e D' },
  { quando: '11 jun–19 jul', oque: 'Copa do Mundo de 48 seleções', destaque: true },
  { quando: 'set–nov', oque: 'Datas FIFA: eliminatórias do ciclo 2030' },
  { quando: 'dez', oque: 'Finais, prêmios e Bola de Ouro' },
];

const RECURSOS: { icone: NomeIcone; titulo: string; texto: string }[] = [
  { icone: 'tatica', titulo: 'Partida 2D ao vivo', texto: 'Campo visto de cima, narração lance a lance, 1x/2x/4x, mudanças táticas e substituições durante o jogo.' },
  { icone: 'mercado', titulo: 'Mercado de verdade', texto: 'Propostas, contrapropostas, empréstimos, multas, luvas, olheiros e clubes do mundo todo negociando entre si.' },
  { icone: 'base', titulo: 'Base, CT e finanças', texto: 'Peneiras e promessas com potencial oculto, obras no CT, folha, bilheteria, sócios, SAF e torcida organizada.' },
  { icone: 'carreira', titulo: 'Sua carreira', texto: 'Metas da diretoria, risco de demissão, coletivas, propostas de outros clubes e convites de seleções pelo desempenho.' },
  { icone: 'tabelas', titulo: 'Prêmios e história', texto: 'Bola de Ouro, artilharia, Luva de Ouro, seleção do campeonato, hall da fama e artilheiros de todos os tempos.' },
  { icone: 'liga', titulo: 'Liga entre amigos', texto: 'Até 8 treinadores no mesmo mundo. A rodada avança quando a maioria fica pronta ou quando o admin força.' },
];

export function InicioInfo() {
  const c = meta.contagem;
  const numeros: [string, string][] = [
    [fmt(c.clubes), 'clubes'],
    [fmt(c.jogadores), 'jogadores reais'],
    ['40+', 'competições'],
    ['68', 'seleções'],
  ];
  const data = new Date(meta.coletadoEm + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  return (
    <div className="w-full space-y-6">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {numeros.map(([v, rot]) => (
          <div key={rot} className="cartao px-4 py-3 text-center">
            <div className="num text-3xl font-bold text-canario">{v}</div>
            <div className="text-xs uppercase tracking-wide text-giz-3">{rot}</div>
          </div>
        ))}
      </section>

      <section className="cartao p-5">
        <h2 className="titulo-placar titulo-cartao mb-4 text-xl">Temporada 2026</h2>
        <ol className="relative space-y-3 border-l border-linha pl-5">
          {CALENDARIO.map((m) => (
            <li key={m.quando} className="relative">
              <span className={`absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 ${m.destaque ? 'border-canario bg-canario' : 'border-linha bg-lousa-2'}`} />
              <span className="num mr-2 inline-block min-w-24 text-sm font-semibold uppercase text-giz-3">{m.quando}</span>
              <span className={`text-sm ${m.destaque ? 'font-semibold text-canario' : 'text-giz'}`}>{m.oque}</span>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="etiqueta mb-2 px-1">O que tem no jogo</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {RECURSOS.map((r) => (
            <div key={r.titulo} className="cartao flex gap-3 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lousa-3 text-canario">
                <Icone nome={r.icone} />
              </span>
              <div>
                <div className="font-semibold">{r.titulo}</div>
                <p className="mt-0.5 text-sm leading-relaxed text-giz-2">{r.texto}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="cartao p-5">
        <h2 className="titulo-placar titulo-cartao mb-3 text-xl">Como jogar com os amigos</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            ['1', 'Crie a liga', 'Em “Jogar com amigos”, crie sua conta, uma liga e escolha seu clube.'],
            ['2', 'Mande o convite', 'Na sala da liga, copie o link e envie no grupo. Cada um escolhe um clube livre.'],
            ['3', 'Marquem “Pronto”', 'Com mais da metade pronta, a rodada avança. O admin pode travar ou forçar.'],
          ].map(([n, t, d]) => (
            <li key={n} className="linha-lista p-3">
              <span className="num mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-canario font-bold text-[#1a1600]">{n}</span>
              <b>{t}</b>
              <p className="mt-1.5 text-sm text-giz-2">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-center text-xs text-giz-3">
        Elencos coletados em {data} da Wikipedia (CC BY-SA) e Wikidata (CC0); escudos e fotos servidos pelo Wikimedia. Contratos e valores são estimados. Uso privado, sem fins comerciais.
      </p>
    </div>
  );
}
