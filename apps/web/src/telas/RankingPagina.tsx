import { useNavigate } from 'react-router-dom';
import { RankingTecnicos } from '../ui/RankingTecnicos';

const PONTOS: [string, string][] = [
  ['Vitória', '3 pontos'],
  ['Empate', '1 ponto'],
  ['Derrota', '0 ponto'],
  ['Zebra: vencer um time de reputação maior', '+1 a +3 (um ponto a cada 8 de diferença na reputação)'],
  ['Empate com um time mais forte', '+1 ou +2'],
  ['Goleada (vitória por 3 gols ou mais)', '+1'],
  ['Vitória na Libertadores, Sul-Americana ou Recopa', '+1'],
  ['Título', 'Série A 12 · Libertadores 14 · Copa do Brasil 9 · Sul-Americana 7 · estadual 2'],
];

const NAO_APARECE: [string, string][] = [
  ['Precisa estar com a conta', 'Só técnicos com conta aparecem com o nome. Se você jogou antes de entrar, as carreiras deste navegador passam para a conta quando você faz login.'],
  ['Os pontos chegam ao salvar', 'O jogo envia os resultados a cada salvamento (a cada dia avançado ou partida jogada). A lista atualiza em até 1 minuto: recarregue a página para ver.'],
  ['Só carreira de técnico', 'Carreira de jogador não pontua. Derrotas valem 0, então é preciso pelo menos um empate ou uma vitória.'],
  ['Carreira apagada sai do ranking', 'Os pontos de uma carreira apagada deixam de contar.'],
];

/** Página do ranking: a lista completa (semana, temporada e carreira) e como se pontua. */
export default function RankingPagina() {
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <button className="btn btn-fantasma" onClick={() => (window.history.state?.idx ? nav(-1) : nav('/'))}>
        ← Voltar
      </button>
      <header>
        <p className="pilula">
          <span className="h-2 w-2 rounded-full bg-canario" /> Os melhores técnicos da Prancheta
        </p>
        <h1 className="titulo-hero mt-2 text-5xl sm:text-6xl">
          Ranking de <span className="text-neon-claro">técnicos</span>
        </h1>
        <p className="mt-2 max-w-2xl text-white/85">Cada jogo do seu clube vale pontos. Veja quem foi melhor na semana, na temporada e na carreira.</p>
      </header>

      <RankingTecnicos completo />

      <section className="cartao p-5" aria-labelledby="titulo-pontua">
        <h2 id="titulo-pontua" className="titulo-placar text-2xl">
          Como pontua
        </h2>
        <ul className="mt-3 divide-y divide-white/5 text-sm">
          {PONTOS.map(([quando, valor]) => (
            <li key={quando} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
              <span className="text-giz-2">{quando}</span>
              <b className="num text-canario">{valor}</b>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-giz-3">Semana: últimos 7 dias, somando todas as suas carreiras. Temporada: a temporada atual da sua melhor carreira. Carreira: o total da sua melhor carreira.</p>
      </section>

      <section className="cartao p-5" aria-labelledby="titulo-nao-aparece">
        <h2 id="titulo-nao-aparece" className="titulo-placar text-2xl">
          Minha carreira não aparece
        </h2>
        <ul className="mt-3 space-y-3 text-sm">
          {NAO_APARECE.map(([t, d]) => (
            <li key={t}>
              <b className="block text-giz">{t}</b>
              <span className="text-giz-2">{d}</span>
            </li>
          ))}
        </ul>
        <button className="btn btn-sec mt-4" onClick={() => nav('/suporte')}>
          💬 Ainda não apareceu? Fale com a gente
        </button>
      </section>
    </div>
  );
}
