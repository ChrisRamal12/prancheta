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
  return (
    <div className="w-full space-y-5 sm:space-y-6">
      {/* Números do jogo */}
      <section className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4" aria-label="Números da base de dados">
        {numeros.map(([v, rot]) => (
          <div key={rot} className="cartao px-3 py-3 sm:px-4 text-center">
            <div className="num text-2xl sm:text-3xl font-black text-canario leading-none">{v}</div>
            <div className="mt-1 text-[11px] sm:text-xs uppercase tracking-wider text-giz-3">{rot}</div>
          </div>
        ))}
      </section>

      {/* Temporada 2026 */}
      <section className="cartao p-4 sm:p-5">
        <h2 className="titulo-placar mb-3 text-xl sm:text-2xl text-white">Temporada 2026</h2>
        <ol className="relative space-y-2.5 sm:space-y-3 border-l border-linha pl-4 sm:pl-5 ml-2 sm:ml-3">
          {CALENDARIO.map((m) => (
            <li key={m.quando} className="relative text-xs sm:text-sm">
              <span className={`absolute -left-[21px] sm:-left-[25px] top-1 h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full border-2 ${m.destaque ? 'border-canario bg-canario ring-4 ring-canario/20' : 'border-linha bg-lousa-2'}`} />
              <span className="num mr-2 inline-block min-w-20 sm:min-w-24 font-bold uppercase text-giz-3">{m.quando}</span>
              <span className={m.destaque ? 'font-semibold text-canario' : 'text-giz'}>{m.oque}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* O que tem no jogo */}
      <section>
        <h2 className="titulo-placar mb-3 px-1 text-xl sm:text-2xl text-white">O que tem no jogo</h2>
        <div className="grid gap-2.5 sm:gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {RECURSOS.map((r) => (
            <div key={r.titulo} className="cartao flex items-start gap-3 p-3.5 sm:p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lousa-3 text-canario shadow-inner">
                <Icone nome={r.icone} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-white text-sm sm:text-base">{r.titulo}</div>
                <p className="mt-0.5 text-xs sm:text-sm leading-relaxed text-giz-2">{r.texto}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Como jogar com os amigos */}
      <section className="cartao p-4 sm:p-5">
        <h2 className="titulo-placar mb-3 text-xl sm:text-2xl text-white">Como jogar com os amigos</h2>
        <ol className="grid gap-2.5 sm:gap-3 sm:grid-cols-3">
          {[
            ['1', 'Crie a liga', 'Em “Jogar com amigos”, crie sua conta, uma liga e escolha seu clube.'],
            ['2', 'Mande o convite', 'Na sala da liga, copie o link e envie no grupo. Cada um escolhe um clube livre.'],
            ['3', 'Marquem “Pronto”', 'Com mais da metade pronta, a rodada avança. O admin pode travar ou forçar.'],
          ].map(([n, t, d]) => (
            <li key={n} className="rounded-2xl border border-white/5 bg-white/[.03] p-3 sm:p-3.5 flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="num inline-flex h-6 w-6 items-center justify-center rounded-full bg-canario font-black text-xs text-[#1a1600]">{n}</span>
                <b className="text-white text-sm sm:text-base">{t}</b>
              </div>
              <p className="text-xs sm:text-sm text-giz-2 leading-relaxed">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
