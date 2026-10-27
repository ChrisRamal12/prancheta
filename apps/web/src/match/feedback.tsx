import type { LanceAtleta, MatchSim, MatchStats, TimedCommand } from '@prancheta/engine';

const AVALIACAO: Record<LanceAtleta['avaliacao'], { icone: string; texto: string; cor: string }> = {
  otima: { icone: '✅', texto: 'Ótima escolha', cor: 'border-grama/60 bg-grama/10 text-grama' },
  boa: { icone: '👍', texto: 'Boa escolha', cor: 'border-grama/40 bg-grama/5 text-grama' },
  arriscada: { icone: '⚠️', texto: 'Escolha arriscada', cor: 'border-canario/50 bg-canario/10 text-canario' },
  ruim: { icone: '❌', texto: 'Escolha ruim', cor: 'border-tijolo/60 bg-tijolo/10 text-tijolo' },
  neutra: { icone: '🎲', texto: 'Aposta', cor: 'border-ceu/50 bg-ceu/10 text-ceu' },
};

const EFEITO: Record<NonNullable<LanceAtleta['efeito']>, string> = {
  gol: '⚽',
  chance: '🥅',
  positivo: '➕',
  neutro: '➖',
  perda: '🔻',
};

export const NOME_OPCAO: Record<string, string> = {
  chutar: 'Chutar',
  passar: 'Passar',
  lancar: 'Lançar',
  driblar: 'Driblar',
  conduzir: 'Conduzir',
  cruzar: 'Cruzar',
  canto_esq: 'Canto esq.',
  meio: 'Meio',
  canto_dir: 'Canto dir.',
};

function delta(n?: number): string | null {
  if (n === undefined || Math.abs(n) < 0.05) return null;
  return `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(1).replace('.', ',')} na nota`;
}

/** Cartão que aparece logo após o desfecho de uma decisão do atleta. */
export function CartaoLance({ l, onFechar }: { l: LanceAtleta; onFechar?: () => void }) {
  const a = AVALIACAO[l.avaliacao];
  const d = delta(l.deltaNota);
  return (
    <div className={`cartao surgir border px-4 py-3 text-sm ${a.cor}`} role="status" aria-live="polite">
      <div className="flex items-start justify-between gap-2">
        <div className="font-semibold">
          {a.icone} {l.minuto}' · {NOME_OPCAO[l.acao] ?? l.acao}: {a.texto}
        </div>
        {onFechar && (
          <button className="text-giz-3 hover:text-giz" onClick={onFechar} aria-label="Fechar">
            ✕
          </button>
        )}
      </div>
      <p className="mt-0.5 text-giz-2">{l.motivo}</p>
      {l.resultado && (
        <p className="mt-1 font-semibold text-giz">
          {l.efeito ? EFEITO[l.efeito] : ''} {l.resultado}
          {d && <span className={`ml-2 text-xs ${l.deltaNota! > 0 ? 'text-grama' : 'text-tijolo'}`}>({d})</span>}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {l.opcoes.map((o) => (
          <span key={o.acao} className={`rounded-md px-2 py-0.5 text-xs ${o.acao === l.acao ? 'bg-giz/15 font-semibold text-giz' : 'bg-black/20 text-giz-3'} ${o.acao === l.melhor ? 'ring-1 ring-grama/60' : ''}`} title={o.acao === l.melhor ? 'Melhor opção' : undefined}>
            {NOME_OPCAO[o.acao]} {Math.round(o.chance * 100)}%{o.acao === l.melhor ? ' ★' : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Resumo das decisões da partida. */
export function ListaLances({ lances }: { lances: LanceAtleta[] }) {
  const boas = lances.filter((l) => l.avaliacao === 'otima' || l.avaliacao === 'boa').length;
  const avaliaveis = lances.filter((l) => l.avaliacao !== 'neutra').length;
  const gols = lances.filter((l) => l.efeito === 'gol').length;
  const perdas = lances.filter((l) => l.efeito === 'perda').length;
  const nota = lances.reduce((s, l) => s + (l.deltaNota ?? 0), 0);
  return (
    <div className="cartao p-3">
      <h3 className="titulo-placar mb-1 text-lg">Suas decisões</h3>
      <p className="mb-2 text-xs text-giz-3">
        {avaliaveis > 0 ? `${boas} de ${avaliaveis} boas escolhas` : 'Sem decisões avaliadas'} · {gols} terminaram em gol · {perdas} perderam a bola
        {Math.abs(nota) >= 0.05 ? ` · efeito somado na nota: ${nota > 0 ? '+' : '−'}${Math.abs(nota).toFixed(1).replace('.', ',')}` : ''}
      </p>
      <ul className="space-y-1.5 text-sm">
        {lances.map((l, i) => {
          const a = AVALIACAO[l.avaliacao];
          return (
            <li key={i} className="flex gap-2">
              <span className="num w-9 shrink-0 text-giz-3">{l.minuto}'</span>
              <span className="w-5 shrink-0" title={a.texto}>
                {a.icone}
              </span>
              <span className="min-w-0">
                <b>{NOME_OPCAO[l.acao] ?? l.acao}</b> <span className="text-giz-3">— {l.resultado ?? 'jogada em andamento no apito final'}</span>
                {l.avaliacao !== 'otima' && l.avaliacao !== 'neutra' && l.melhor && <span className="block text-xs text-giz-3">Melhor era: {NOME_OPCAO[l.melhor]}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface Mudanca {
  minuto: number;
  desc: string;
  stats: MatchStats;
  placar: [number, number];
  entrou?: string;
}

const NOMES_TATICA: Record<string, string> = {
  formacao: 'formação',
  mentalidade: 'mentalidade',
  pressao: 'pressão',
  linha: 'linha defensiva',
  ritmo: 'ritmo',
  largura: 'largura',
  passe: 'estilo de passe',
  contraAtaque: 'contra-ataque',
  marcacao: 'marcação',
  bolaParada: 'bola parada',
};

export function novaMudanca(sim: MatchSim | undefined, tm: 0 | 1 | null, c: TimedCommand): Mudanca {
  const lado = tm ?? 0;
  const nome = (id: string) => sim?.input[lado === 0 ? 'casa' : 'fora'].jogadores[id]?.nome ?? id;
  let desc = 'Ajuste';
  let entrou: string | undefined;
  if (c.cmd.tipo === 'sub') {
    desc = `Entrou ${nome(c.cmd.entra)}, saiu ${nome(c.cmd.sai)}`;
    entrou = c.cmd.entra;
  } else if (c.cmd.tipo === 'tatica') {
    const ks = Object.keys(c.cmd.tatica).filter((k) => k !== 'papeis' && k !== 'posicoes' && k !== 'semBola');
    desc = `Mudou ${ks.map((k) => NOMES_TATICA[k] ?? k).join(', ') || 'a tática'}`;
  } else if (c.cmd.tipo === 'troca_posicao') desc = `Trocou ${nome(c.cmd.a)} e ${nome(c.cmd.b)} de posição`;
  return {
    minuto: sim ? sim.minuto() : 0,
    desc,
    stats: structuredClone(sim?.stats ?? ({} as MatchStats)),
    placar: [...(sim?.placar ?? [0, 0])] as [number, number],
    entrou,
  };
}

/** Mostra, ao vivo, o que mudou no jogo desde cada ajuste do técnico. */
export function EfeitoMudancas({ sim, tm, mudancas }: { sim: MatchSim; tm: 0 | 1; mudancas: Mudanca[] }) {
  const op = (tm === 0 ? 1 : 0) as 0 | 1;
  const agora = sim.minuto();
  const s = sim.stats;
  const recentes = mudancas.slice(-3).reverse();
  return (
    <div className="cartao p-3 text-sm">
      <h3 className="titulo-placar mb-2 text-lg">Efeito das suas mudanças</h3>
      <ul className="space-y-2">
        {recentes.map((m, i) => {
          const min = Math.max(0, agora - m.minuto);
          const golsEu = sim.placar[tm] - m.placar[tm];
          const golsEles = sim.placar[op] - m.placar[op];
          const chutesEu = s.chutes[tm] - m.stats.chutes[tm];
          const chutesEles = s.chutes[op] - m.stats.chutes[op];
          const xgEu = s.xg[tm] - m.stats.xg[tm];
          const xgEles = s.xg[op] - m.stats.xg[op];
          const antes = m.minuto > 0 ? (m.stats.xg[tm] - m.stats.xg[op]) / m.minuto : 0;
          const depois = min > 0 ? (xgEu - xgEles) / min : 0;
          let veredito: string;
          if (min < 6) veredito = '⏳ Ainda é cedo para medir o efeito.';
          else if (depois - antes > 0.008) veredito = '📈 Funcionou: seu time passou a criar mais do que concede.';
          else if (depois - antes < -0.008) veredito = '📉 Piorou: o adversário ganhou espaço desde a mudança.';
          else veredito = '➡️ Sem efeito claro até agora.';
          const xg = (x: number) => x.toFixed(2).replace('.', ',');
          return (
            <li key={i} className={i > 0 ? 'border-t border-white/5 pt-2 text-giz-3' : ''}>
              <div className="font-semibold text-giz">
                {m.minuto}' · {m.desc}
              </div>
              <div className="text-xs text-giz-2">
                Desde então ({min} min): gols {golsEu}×{golsEles} · finalizações {chutesEu}×{chutesEles} · xG {xg(xgEu)}×{xg(xgEles)}
                {m.entrou ? ` · nota de quem entrou: ${sim.notaDe(tm, m.entrou).toFixed(1).replace('.', ',')}` : ''}
              </div>
              {i === 0 && <div className="mt-0.5">{veredito}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
