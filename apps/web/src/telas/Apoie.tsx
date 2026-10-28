import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { carregarApoio, LINK_APOIO, PIX_APOIO, PLANOS, SAVES_GRATIS, TEMPORADAS_GRATIS, useApoio, VALOR_MINIMO } from '../liga/apoio';
import { emailDaConta } from '../liga/suporte';
import { sessaoAtual } from '../liga/ranking';
import { ModalConta } from '../ui/RankingTecnicos';
import { LinkComunidade } from '../ui/social';
import { Avisos } from './Layout';

/** Para onde vai o dinheiro (valores aproximados dos planos pagos, por mês). */
const CUSTOS: { item: string; para: string; valor: string }[] = [
  { item: 'Hospedagem do site', para: 'O site no ar o tempo todo, rápido no celular e no computador (plano profissional da Vercel).', valor: '~US$ 20' },
  { item: 'Banco de dados e contas', para: 'Contas, ligas com amigos, X1 ao vivo, ranking e as carreiras salvas na nuvem (plano profissional do Supabase).', valor: '~US$ 25' },
  { item: 'Dados de futebol', para: 'Escudos, fotos dos jogadores e atualização dos elencos (plano pago da API-Football).', valor: '~US$ 19' },
  { item: 'Domínio e o resto', para: 'Endereço do site, e-mails da conta e ferramentas de desenvolvimento.', valor: 'variável' },
];

const VANTAGENS: [string, string][] = [
  ['♾', 'Temporadas sem limite: siga a carreira por quantos anos quiser.'],
  ['💾', 'Carreiras sem limite neste aparelho: técnico, jogador, um clube em cada divisão…'],
  ['💜', 'Seu apoio paga os servidores e o tempo de desenvolvimento: novas ligas, modos e correções saem mais rápido.'],
];

const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR')}`;

/** Os valores do apoio, bem à vista: plano, preço, equivalente por mês e o que vale abaixo do mínimo. */
function Planos() {
  return (
    <section className="cartao cartao-neon p-5" aria-labelledby="titulo-planos">
      <h2 id="titulo-planos" className="titulo-placar text-3xl">
        Quanto apoiar
      </h2>
      <p className="mt-1 text-sm text-giz-2">O modo Apoiador é por tempo: escolha quantos meses quer e faça o Pix do valor correspondente.</p>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {PLANOS.map((p) => (
          <li key={p.meses} className="rounded-2xl border border-white/10 bg-white/[.05] p-4 text-center">
            <p className="etiqueta">{p.nome} de apoio</p>
            <p className="num mt-1 text-4xl font-black text-canario">{reais(p.valor)}</p>
            <p className="text-xs text-giz-3">{p.meses > 1 ? `${reais(Math.round((p.valor / p.meses) * 100) / 100)} por mês` : 'por mês'}</p>
            {p.nota && <p className="mt-2 inline-block rounded-full bg-canario-suave px-2.5 py-0.5 text-xs font-bold text-canario">{p.nota}</p>}
          </li>
        ))}
      </ul>
      <div className="mt-4 space-y-1.5 rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-giz-2">
        <p>
          <b className="text-giz">Outro valor?</b> Cada {reais(VALOR_MINIMO)} vale 1 mês de apoio.
        </p>
        <p>
          <b className="text-giz">Menos de {reais(VALOR_MINIMO)}?</b> Qualquer Pix ajuda e a gente agradece de coração 💜, mas valores abaixo de {reais(VALOR_MINIMO)} (como R$ 0,01) contam como doação e <b className="text-giz">não liberam</b> o modo Apoiador.
        </p>
      </div>
    </section>
  );
}

function Passo({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neon-escuro text-sm font-black text-white">{n}</span>
      <div className="min-w-0 flex-1 text-sm text-giz-2">{children}</div>
    </li>
  );
}

/** Passo a passo do apoio (só aparece com a conta ligada): Pix com o e-mail na mensagem e o comprovante pelo chat. */
function BlocoComoApoiar({ email }: { email: string | null }) {
  const [copiado, setCopiado] = useState(false);
  const nav = useNavigate();
  return (
    <ol className="space-y-4">
      <Passo n={1}>
        <p>
          <b className="text-giz">Escolha o plano e faça o Pix.</b> No campo de mensagem do Pix, escreva o e-mail da sua conta{email ? ':' : '.'}
        </p>
        {email && <p className="mt-1 break-all rounded-lg bg-white/[.06] px-2.5 py-1.5 font-semibold text-canario">{email}</p>}
        {LINK_APOIO && (
          <a className="btn btn-primario mt-2 w-full" href={LINK_APOIO} target="_blank" rel="noopener">
            Pagar pelo link
          </a>
        )}
        {PIX_APOIO && (
          <div className="mt-2 rounded-xl border border-white/10 bg-white/[.04] p-3">
            <p className="etiqueta mb-1">Chave Pix</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="num min-w-0 flex-1 break-all text-lg text-canario">{PIX_APOIO}</code>
              <button
                className="btn btn-sec"
                onClick={() =>
                  void navigator.clipboard?.writeText(PIX_APOIO ?? '').then(
                    () => setCopiado(true),
                    () => {},
                  )
                }
              >
                {copiado ? 'Copiado!' : 'Copiar chave'}
              </button>
            </div>
          </div>
        )}
        {!LINK_APOIO && !PIX_APOIO && <p className="mt-1 text-giz-3">A forma de pagamento ainda não foi cadastrada. Fale com a gente pelo chat abaixo.</p>}
      </Passo>
      <Passo n={2}>
        <p>
          <b className="text-giz">Mande o comprovante pelo chat.</b> A conversa já vai com o e-mail da sua conta, e é por ela que a gente responde.
        </p>
        <button className="btn btn-claro mt-2 w-full" onClick={() => nav('/suporte?assunto=apoio')}>
          💬 Enviar comprovante pelo chat
        </button>
      </Passo>
      <Passo n={3}>
        <p>
          <b className="text-giz">Pronto!</b> A gente libera em até 24 horas e o 💜 Apoiador aparece no topo do jogo, em qualquer aparelho em que você entrar.
        </p>
      </Passo>
    </ol>
  );
}

/** Página "Apoie o jogo": valores, para que serve o apoio, para onde vai o dinheiro e como apoiar. */
export default function Apoie() {
  const nav = useNavigate();
  const { apoiador, ate } = useApoio();
  const [sessao, setSessao] = useState<{ id: string; nome: string } | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [conta, setConta] = useState(false);
  const recarregar = () => {
    void carregarApoio();
    void sessaoAtual().then(async (s) => {
      setSessao(s);
      setEmail(s ? await emailDaConta() : null);
    });
  };
  useEffect(recarregar, []);
  // quem tem apoio com validade também pode renovar
  const mostraComoApoiar = !apoiador || !!ate;
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <button className="btn btn-fantasma" onClick={() => (window.history.state?.idx ? nav(-1) : nav('/'))}>
        ← Voltar
      </button>
      <section className="relative overflow-hidden rounded-3xl border-2 border-white/10 bg-lousa-2 p-6 sm:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(70%_90%_at_85%_15%,rgb(168_85_247/0.45),transparent_60%)]" aria-hidden />
        <div className="relative max-w-2xl">
          <p className="pilula">
            <span className="h-2 w-2 rounded-full bg-canario" /> Jogo independente e brasileiro
          </p>
          <h1 className="titulo-hero mt-3 text-5xl sm:text-6xl">
            Apoie a <span className="text-neon-claro">Prancheta</span>
          </h1>
          <p className="mt-3 text-white/85">
            A Prancheta é feita por uma pessoa, sem investidor e sem empresa grande por trás. Cada carreira, liga, X1 e foto de jogador roda em servidores pagos todo mês. <b className="text-white">O apoio existe para pagar essa infraestrutura</b> e manter o jogo no ar, rápido e crescendo.
          </p>
          {apoiador && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-canario px-4 py-2 font-placar text-lg font-extrabold uppercase text-lousa">
              💜 Você é apoiador{ate ? ` até ${new Date(ate).toLocaleDateString('pt-BR')}` : ''}. Obrigado!
            </p>
          )}
        </div>
      </section>

      <Planos />

      {mostraComoApoiar && (
        <section className="cartao p-5" aria-labelledby="titulo-como">
          <h2 id="titulo-como" className="titulo-placar mb-3 text-2xl">
            {apoiador ? 'Como renovar' : 'Como apoiar'}
          </h2>
          {sessao ? (
            <>
              <p className="mb-4 text-sm text-giz-2">
                O apoio fica na conta <b className="text-giz">{sessao.nome || 'conectada'}</b>. Já apoiou e a gente liberou?{' '}
                <button className="text-canario underline" onClick={recarregar}>
                  Atualizar
                </button>
              </p>
              <BlocoComoApoiar email={email} />
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-giz-2">O apoio fica guardado na sua conta (a mesma das ligas e do ranking), para valer em qualquer aparelho, e é por ela que a gente sabe quem apoiou. Entre ou crie uma conta grátis primeiro; depois a chave Pix aparece aqui.</p>
              <button className="btn btn-primario btn-grande w-full" onClick={() => setConta(true)}>
                Entrar ou criar conta
              </button>
            </div>
          )}
          <p className="mt-4 text-xs text-giz-3">Prefere falar antes de apoiar? Use o chat do jogo ou a comunidade.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn btn-sec" onClick={() => nav('/suporte')}>
              💬 Fale com a gente
            </button>
            <LinkComunidade className="btn btn-sec" />
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="titulo-placar text-2xl">Grátis</h2>
          <ul className="mt-3 space-y-2 text-sm text-giz-2">
            <li>✔ Carreira de técnico e de jogador por {TEMPORADAS_GRATIS} temporadas (2026 a 2028)</li>
            <li>✔ {SAVES_GRATIS} carreira guardada neste aparelho</li>
            <li>✔ Ligas com amigos, X1 online e contra o computador, ranking</li>
          </ul>
        </section>
        <section className="cartao cartao-neon p-5">
          <h2 className="titulo-placar text-2xl text-canario">Apoiador</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {VANTAGENS.map(([i, t]) => (
              <li key={t} className="flex gap-2">
                <span aria-hidden>{i}</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="cartao p-5">
        <h2 className="titulo-placar text-2xl">Para onde vai o dinheiro</h2>
        <p className="mt-1 text-sm text-giz-2">Custos mensais aproximados dos serviços que mantêm o jogo funcionando (cobrados em dólar):</p>
        <ul className="mt-3 divide-y divide-white/5">
          {CUSTOS.map((c) => (
            <li key={c.item} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{c.item}</div>
                <div className="text-sm text-giz-3">{c.para}</div>
              </div>
              <span className="num shrink-0 font-bold text-canario">{c.valor}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-giz-3">Hoje parte disso roda em planos gratuitos, que têm limites e não podem ser usados em projetos que recebem dinheiro. O apoio permite passar para os planos pagos sem colocar anúncios no meio do jogo.</p>
      </section>

      <ModalConta aberto={conta} onFechar={() => setConta(false)} onPronto={recarregar} />
      <Avisos />
    </div>
  );
}
