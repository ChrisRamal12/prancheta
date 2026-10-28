import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { TreinoIndividual } from '@prancheta/engine';
import { useJogo } from '../store';
import { useView } from '../ui/hooks';
import { Barra, Cartao, Carregando, Confirmar, Ovr, PosBadge, Vazio } from '../ui/comp';
import { Escudo, Rosto } from '../ui/assets';
import { dinheiro, NOME_DIV } from '../ui/format';
import type { AtletaView, SituacaoJogo } from '../engine/views-atleta';
import { CartaoDoDia } from './CartaoDoDia';
import { NoticiasPainel, TimeMini } from './Painel';
import { AvisoNovidade } from './Novidades';
import { AvisoNavegadorDeApp } from '../ui/Salvamento';
import { ConviteComunidade } from '../ui/social';
import { SairCarreira } from '../ui/SairCarreira';

export function SeloBeta() {
  return <span className="rounded-md bg-grama px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-black">Beta</span>;
}

export function corNota(n: number): string {
  return n >= 8 ? 'bg-grama text-black' : n >= 7 ? 'bg-grama-suave text-grama' : n >= 6 ? 'bg-lousa-4 text-giz' : 'bg-tijolo-suave text-tijolo';
}

const SITUACAO: Record<SituacaoJogo['tipo'], { rotulo: string; cor: string }> = {
  titular: { rotulo: 'Titular', cor: 'bg-grama text-black' },
  reserva: { rotulo: 'No banco', cor: 'bg-canario text-[#1a1600]' },
  fora: { rotulo: 'Fora', cor: 'bg-tijolo text-white' },
};

function Situacao({ s }: { s: SituacaoJogo }) {
  const c = SITUACAO[s.tipo];
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold uppercase ${c.cor}`}>
      {c.rotulo}
      {s.motivo && <span className="font-medium normal-case">· {s.motivo}</span>}
    </span>
  );
}

function Cabecalho({ a }: { a: AtletaView }) {
  const evol = a.ovr - a.ovrInicial;
  return (
    <section className="cartao flex flex-wrap items-center gap-4 p-4 sm:p-5">
      <Rosto id={a.asset} cores={a.clube?.cores} nac={a.linha.nac} tamanho={64} />
      <div className="min-w-0 flex-1 basis-40">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="titulo-placar truncate text-3xl text-giz sm:text-4xl">{a.linha.apelido}</h1>
          <PosBadge pos={a.linha.pos} />
          <SeloBeta />
          {a.raiz && <span className="rounded-md bg-lousa-4 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-grama">🌱 Raiz</span>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-giz-2">
          <span>{a.idade} anos</span>
          {a.clube ? (
            <Link to={`/elenco/${a.clube.id}`} className="inline-flex items-center gap-1.5 hover:text-giz">
              <Escudo id={a.clube.asset} cores={a.clube.cores} sigla={a.clube.sigla} tamanho={20} />
              {a.clube.nome}
              {a.clube.divisao && <span className="text-giz-3">· {NOME_DIV[a.clube.divisao]}</span>}
            </Link>
          ) : (
            <span className="text-tijolo">sem clube</span>
          )}
          {a.emprestimo && <span className="text-giz-3">(emprestado pelo {a.emprestimo.de} até {a.emprestimo.fim})</span>}
          {a.convocado && <span className="rounded bg-ceu-suave px-1.5 text-xs font-semibold text-ceu">convocado: {a.convocado}</span>}
        </div>
        <Link to="/vida" className="mt-1.5 inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-giz-2 hover:text-giz">
          <span>
            💰 <b className={`num ${a.vida.saldo < 0 ? 'text-tijolo' : 'text-giz'}`}>{dinheiro(a.vida.saldo)}</b>
          </span>
          <span>
            ⭐ fama <b className="num text-giz">{a.fama}</b>
          </span>
          <span className="text-xs text-canario">vida fora de campo ›</span>
        </Link>
      </div>
      <div className="flex w-full items-center gap-4 border-t border-borda pt-3 sm:w-auto sm:border-0 sm:pt-0">
        <div className="text-center">
          <Ovr v={a.ovr} grande />
          <div className={`num mt-1 text-xs font-semibold ${evol > 0 ? 'text-grama' : evol < 0 ? 'text-tijolo' : 'text-giz-3'}`}>{evol > 0 ? `+${evol}` : evol} desde o início</div>
        </div>
      </div>
    </section>
  );
}

function HojeTemJogo({ a }: { a: AtletaView }) {
  const nav = useNavigate();
  const ocupado = useJogo((s) => s.ocupado);
  const p = a.proximo!;
  const f = p.jogo;
  const s = p.situacao;
  return (
    <section className="cartao p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="titulo-placar text-3xl">Hoje tem jogo</h2>
        <Situacao s={s} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-giz-2">
        <span className="rounded-md bg-canario px-2 py-0.5 text-xs font-bold uppercase text-[#1a1600]">{f.compNome}</span>
        <span>
          {f.fase}
          {f.grupo ? ` · ${f.grupo}` : ''} · {f.data}
        </span>
      </div>
      <div className="flex items-center justify-center gap-4">
        <TimeMini t={f.casa} tamanho={60} />
        <span className="titulo-placar text-3xl text-giz-3">×</span>
        <TimeMini t={f.fora} tamanho={60} />
      </div>
      <p className="mt-3 text-center text-sm text-giz-2">
        {s.tipo === 'titular' ? 'O técnico confirmou: você começa jogando. Hora de mostrar serviço!' : s.tipo === 'reserva' ? 'Você está no banco. Se entrar, cada minuto conta para ganhar a vaga.' : `Você não joga hoje (${s.motivo}). Dá para assistir o time.`}
      </p>
      <button className="btn btn-primario mt-4 w-full py-4 text-lg" disabled={!!ocupado} onClick={() => nav(`/partida/${f.id}?iniciar=aovivo`)}>
        ▶ Assistir ao jogo
      </button>
      <button className="btn btn-sec mt-2 w-full py-3" disabled={!!ocupado} onClick={() => nav(`/partida/${f.id}?iniciar=simular`)}>
        Simular rápido
      </button>
    </section>
  );
}

function ProximoAtleta({ a }: { a: AtletaView }) {
  if (a.proximo?.hoje) return <HojeTemJogo a={a} />;
  return (
    <div className="space-y-2">
      <CartaoDoDia />
      {a.proximo && (
        <Link to={`/partida/${a.proximo.jogo.id}`} className="cartao flex flex-wrap items-center gap-2 px-4 py-3 text-sm [@media(hover:hover)]:hover:border-linha">
          <span className="text-giz-2">Próximo jogo em {a.proximo.emDias} dia{a.proximo.emDias === 1 ? '' : 's'}:</span>
          <b className="truncate">
            {a.proximo.jogo.casa.sigla} × {a.proximo.jogo.fora.sigla}
          </b>
          <span className="text-giz-3">· hoje você seria</span>
          <Situacao s={a.proximo.situacao} />
        </Link>
      )}
    </div>
  );
}

function Medidor({ rotulo, v, dica }: { rotulo: string; v: number; dica: string }) {
  return (
    <div className="cartao px-4 py-3" title={dica}>
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-giz-3">
        {rotulo}
        <span className="num text-lg text-giz">{v}</span>
      </div>
      <Barra v={v} alto />
      <div className="mt-1 truncate text-xs text-giz-3">{dica}</div>
    </div>
  );
}

function Indicadores({ a }: { a: AtletaView }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Medidor rotulo="Confiança do técnico" v={a.confTec} dica={a.confTec >= 70 ? 'peça importante do time' : a.confTec >= 50 ? 'conta com você' : a.confTec >= 35 ? 'precisa mostrar mais' : 'fora dos planos'} />
      <Medidor rotulo="Forma" v={a.forma} dica={a.forma >= 65 ? 'em grande fase' : a.forma >= 45 ? 'regular' : 'fase ruim'} />
      <Medidor rotulo="Moral" v={a.moral} dica={a.moral >= 70 ? 'confiante' : a.moral >= 45 ? 'tranquilo' : 'abalado'} />
      <Medidor rotulo="Condição física" v={a.cond} dica={a.lesao ? `lesionado: ${a.lesao.tipo} (${a.lesao.dias} dias)` : a.cond >= 85 ? 'inteiro' : a.cond >= 65 ? 'um pouco cansado' : 'precisa descansar'} />
    </div>
  );
}

/** Propostas de clubes e renovação: as decisões do atleta. */
function Decisoes({ a }: { a: AtletaView }) {
  const comando = useJogo((s) => s.comando);
  if (!a.propostas.length && !a.renovacao && !a.sondagens.length) return null;
  return (
    <Cartao titulo="Propostas e contrato">
      <div className="space-y-3">
        {a.propostas.map((o) => (
          <div key={o.id} className="rounded-xl border border-canario/40 bg-canario/10 p-3">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <TimeMini t={o.clube} tamanho={26} />
              <span className="text-xs text-giz-3">
                {o.divisao ? NOME_DIV[o.divisao] : o.pais} · reputação {o.rep}
              </span>
              <span className="ml-auto text-xs text-giz-3">responda em {o.prazo} dia{o.prazo === 1 ? '' : 's'}</span>
            </div>
            <p className="mb-2 text-sm">
              {o.tipo === 'emprestimo' ? (
                <>
                  <b>Empréstimo</b> de {o.meses} meses, mantendo seu salário.
                </>
              ) : (
                <>
                  <b>Transferência</b>
                  {o.valor > 0 ? ` por ${dinheiro(o.valor)}` : ' (você está livre)'}: salário de <b>{dinheiro(o.salario)}</b>/mês, {o.anos} anos, luvas de {dinheiro(o.luvas)}.
                  {o.salario > a.contrato.salario && <span className="text-grama"> (+{Math.round((o.salario / Math.max(1, a.contrato.salario) - 1) * 100)}% de salário)</span>}
                </>
              )}
            </p>
            <div className="flex gap-2">
              <button className="btn btn-primario" onClick={() => comando({ tipo: 'atleta_proposta', oferta: o.id, aceitar: true })}>
                Aceitar
              </button>
              <button className="btn btn-sec" onClick={() => comando({ tipo: 'atleta_proposta', oferta: o.id, aceitar: false })}>
                Recusar
              </button>
            </div>
          </div>
        ))}
        {a.renovacao && (
          <div className="rounded-xl border border-ceu/40 bg-ceu/10 p-3">
            <div className="etiqueta mb-1 text-ceu">Renovação com o {a.renovacao.clubeNome}</div>
            <p className="mb-2 text-sm">
              {dinheiro(a.renovacao.salario)}/mês por {a.renovacao.anos} anos e {dinheiro(a.renovacao.luvas)} de luvas (hoje: {dinheiro(a.contrato.salario)}/mês). Responda em {a.renovacao.prazo} dias.
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primario" onClick={() => comando({ tipo: 'atleta_renovacao', acao: 'aceitar' })}>
                Renovar
              </button>
              {!a.renovacao.pediuMais && (
                <button className="btn btn-sec" onClick={() => comando({ tipo: 'atleta_renovacao', acao: 'pedir_mais' })}>
                  Pedir mais
                </button>
              )}
              <button className="btn btn-fantasma" onClick={() => comando({ tipo: 'atleta_renovacao', acao: 'recusar' })}>
                Recusar
              </button>
            </div>
          </div>
        )}
        {a.sondagens.length > 0 && (
          <ul className="space-y-1 text-sm text-giz-2">
            {a.sondagens.map((s) => (
              <li key={s.id}>
                • {s.clube} {s.status === 'agendada' ? 'acertou com você: transferência na abertura da janela' : `negocia com o seu clube (${s.tipo === 'emprestimo' ? 'empréstimo' : 'compra'})`}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Cartao>
  );
}

/** Escolha do dia a dia (festa, imprensa, família, patrocínio…): o efeito aparece na hora. */
function Escolha({ a }: { a: AtletaView }) {
  const comando = useJogo((s) => s.comando);
  const e = a.evento;
  if (!e) return null;
  return (
    <section className="cartao border-canario/60 p-4" aria-label="Escolha">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="etiqueta text-canario">⚖️ Sua escolha</span>
        <span className="text-xs text-giz-3">responda em {e.prazo} dia{e.prazo === 1 ? '' : 's'}</span>
      </div>
      <h2 className="titulo-placar text-2xl">{e.titulo}</h2>
      <p className="mb-3 text-sm text-giz-2">{e.texto}</p>
      <div className="flex flex-col gap-1.5">
        {e.opcoes.map((o, i) => (
          <button key={i} className="btn btn-sec flex-col items-start text-left" onClick={() => comando({ tipo: 'atleta_escolha', opcao: i })}>
            <span className="font-semibold">{o.texto}</span>
            {o.dica && <span className="text-xs font-normal text-giz-3">{o.dica}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Resumo do jogo de ontem: nota, números e o que o técnico achou. */
function UltimoJogo({ a }: { a: AtletaView }) {
  const j = a.ultimoJogo;
  if (!j) return null;
  return (
    <section className="cartao flex flex-wrap items-center gap-4 p-4" aria-label="Seu último jogo">
      <div className="text-center">
        {j.nota !== undefined ? <div className={`num rounded-xl px-3 py-2 text-3xl font-extrabold ${corNota(j.nota)}`}>{j.nota.toFixed(1)}</div> : <div className="rounded-xl bg-lousa-4 px-3 py-2 text-sm text-giz-3">banco</div>}
        <div className="mt-1 text-[11px] text-giz-3">sua nota</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="etiqueta">
          Último jogo · {j.comp} · {j.data}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold">
          <span className={`num inline-flex h-6 w-6 items-center justify-center rounded text-xs ${j.resultado === 'V' ? 'bg-grama-suave text-grama' : j.resultado === 'E' ? 'bg-lousa-4 text-giz-2' : 'bg-tijolo-suave text-tijolo'}`}>{j.resultado}</span>
          {j.placar} contra o {j.adv.nome}
          {j.mvp && <span title="Craque do jogo">⭐ craque do jogo</span>}
        </div>
        <div className="text-sm text-giz-2">
          {j.min ? `${j.min} min${j.titular ? ' (titular)' : ' (entrou)'}` : 'não entrou'}
          {j.g ? ` · ⚽ ${j.g}` : ''}
          {j.a ? ` · 🅰️ ${j.a}` : ''}
          {j.conf !== undefined && j.conf !== 0 && <span className={j.conf > 0 ? 'text-grama' : 'text-tijolo'}> · confiança do técnico {j.conf > 0 ? '+' : ''}{j.conf.toFixed(0)}</span>}
        </div>
        <p className="mt-1 text-sm italic text-giz-2">{j.comentario}</p>
      </div>
    </section>
  );
}

/** Metas da temporada passadas pelo técnico (cumpridas valem bônus e confiança). */
function Metas({ a }: { a: AtletaView }) {
  if (!a.metas.length) return null;
  return (
    <Cartao titulo="Metas da temporada" recolhivel="atleta-metas">
      <ul className="space-y-3">
        {a.metas.map((m) => {
          const pct = m.tipo === 'nota' ? (m.atual ? Math.min(100, (m.atual / m.alvo) * 100) : 0) : Math.min(100, (m.atual / m.alvo) * 100);
          return (
            <li key={m.tipo}>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className={m.cumprida ? 'font-semibold text-grama' : ''}>
                  {m.cumprida ? '✅ ' : ''}
                  {m.nome}
                </span>
                <span className="num shrink-0 text-xs text-giz-3">
                  {m.tipo === 'nota' ? (m.atual ? m.atual.toFixed(2) : '—') : `${m.atual}/${m.alvo}`} · bônus {dinheiro(m.premio)}
                </span>
              </div>
              <Barra v={pct} cor={m.cumprida ? '#2bd576' : undefined} />
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-giz-3">Cada meta cumprida aumenta a confiança do técnico e a moral, e o clube paga o bônus.</p>
    </Cartao>
  );
}

function Temporada({ a }: { a: AtletaView }) {
  const t = a.temporada;
  return (
    <Cartao titulo="Temporada" acao={<Link className="-my-2 inline-flex min-h-10 items-center px-1 text-xs font-semibold text-canario hover:underline" to="/atleta">ficha completa →</Link>}>
      <div className="grid grid-cols-5 gap-2 text-center">
        {[
          ['Jogos', t.j],
          ['Gols', t.g],
          ['Assist.', t.a],
          ['Minutos', t.min],
          ['Nota', t.media ? t.media.toFixed(2) : '—'],
        ].map(([r, v]) => (
          <div key={r} className="rounded-xl bg-lousa-3/60 px-1 py-2">
            <div className="num text-xl font-bold text-giz">{v}</div>
            <div className="text-[11px] text-giz-3">{r}</div>
          </div>
        ))}
      </div>
      {a.ultimasNotas.length > 0 && (
        <div className="mt-3 flex items-center gap-1.5 text-xs text-giz-3">
          últimas notas:
          {a.ultimasNotas.map((n, i) => (
            <b key={i} className={`num rounded px-1.5 py-0.5 text-sm ${corNota(n)}`}>
              {n.toFixed(1)}
            </b>
          ))}
        </div>
      )}
    </Cartao>
  );
}

const FOCOS: TreinoIndividual[] = ['finalizacao', 'tecnica', 'passe', 'defesa', 'fisico', 'mental', 'goleiro'];

function Treino({ a }: { a: AtletaView }) {
  const comando = useJogo((s) => s.comando);
  const focos = FOCOS.filter((f) => (a.linha.pos === 'GOL' ? f !== 'finalizacao' && f !== 'defesa' && f !== 'tecnica' : f !== 'goleiro'));
  return (
    <Cartao titulo="Treino" recolhivel="atleta-treino">
      <div className="etiqueta mb-1.5">Foco individual</div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {focos.map((f) => (
          <button key={f} className={`rounded-lg px-2.5 py-1.5 text-sm font-semibold ${a.treino.foco === f ? 'bg-canario text-black' : 'bg-lousa-3 text-giz-2 hover:bg-lousa-4'}`} aria-pressed={a.treino.foco === f} onClick={() => comando({ tipo: 'atleta_treino', foco: f }, { silencioso: true })}>
            {a.nomesFoco[f]}
          </button>
        ))}
      </div>
      <div className="etiqueta mb-1.5">Intensidade</div>
      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            [1, 'Leve', 'recupera mais, evolui menos'],
            [2, 'Normal', 'equilíbrio'],
            [3, 'Forte', 'evolui mais, cansa e machuca mais'],
          ] as const
        ).map(([v, n, d]) => (
          <button key={v} className={`rounded-xl px-2 py-2 text-left ${a.treino.intensidade === v ? 'bg-canario text-black' : 'bg-lousa-3 text-giz-2 hover:bg-lousa-4'}`} aria-pressed={a.treino.intensidade === v} onClick={() => comando({ tipo: 'atleta_treino', intensidade: v }, { silencioso: true })}>
            <span className="block text-sm font-bold">{n}</span>
            <span className="block text-[11px] leading-tight opacity-80">{d}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-giz-3">A evolução sai todo mês: jogar bem e ter minutos aceleram o crescimento. Até onde você chega? Só jogando para saber.</p>
    </Cartao>
  );
}

function Tecnico({ a }: { a: AtletaView }) {
  const comando = useJogo((s) => s.comando);
  const bloqueado = a.proximaConversa > 0 || !a.clube;
  const opcoes: { id: 'minutos' | 'melhorar' | 'negociar' | 'emprestimo' | 'ficar'; texto: string; mostrar: boolean }[] = [
    { id: 'minutos', texto: 'Pedir mais oportunidades', mostrar: true },
    { id: 'melhorar', texto: 'Perguntar o que melhorar', mostrar: true },
    { id: 'emprestimo', texto: 'Pedir para ser emprestado', mostrar: !a.emprestimo && a.listado !== 'emprestimo' },
    { id: 'negociar', texto: 'Pedir para ser negociado', mostrar: a.listado !== 'venda' },
    { id: 'ficar', texto: 'Dizer que quer ficar', mostrar: !!a.listado },
  ];
  return (
    <Cartao titulo="Conversar com o técnico" recolhivel="atleta-tecnico">
      {a.listado && <p className="mb-2 rounded-lg bg-canario/10 px-3 py-2 text-sm text-canario">O clube está ouvindo propostas de {a.listado === 'venda' ? 'venda' : 'empréstimo'} por você.</p>}
      <div className="flex flex-col gap-1.5">
        {opcoes
          .filter((o) => o.mostrar)
          .map((o) => (
            <button key={o.id} className="btn btn-sec justify-start text-left text-sm" disabled={o.id !== 'ficar' && bloqueado} onClick={() => comando({ tipo: 'atleta_conversa', opcao: o.id })}>
              {o.texto}
            </button>
          ))}
      </div>
      <p className="mt-2 text-xs text-giz-3">{a.proximaConversa > 0 ? `Nova conversa em ${a.proximaConversa} dia${a.proximaConversa === 1 ? '' : 's'}.` : 'Cobrar demais irrita o técnico; jogar bem é o melhor argumento.'}</p>
    </Cartao>
  );
}

function Disputa({ a }: { a: AtletaView }) {
  if (!a.disputa.length) return null;
  return (
    <Cartao titulo="Disputa por posição" recolhivel="atleta-disputa">
      <ul className="space-y-1.5">
        {a.disputa.map((x, i) => (
          <li key={x.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${x.eu ? 'bg-canario-suave font-semibold text-canario' : ''}`}>
            <span className="num w-5 text-giz-3">{i + 1}º</span>
            <PosBadge pos={x.pos} />
            <Link to={`/jogador/${x.id}`} className="min-w-0 flex-1 truncate hover:underline">
              {x.apelido} {x.lesao && <span title="Lesionado">🩹</span>}
            </Link>
            <span className="text-xs text-giz-3">{x.idade}a</span>
            <Ovr v={x.ovr} />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-giz-3">Overall de cada um na sua posição. A escalação também pesa forma, condição física e a confiança do técnico.</p>
    </Cartao>
  );
}

function UltimosJogos({ a }: { a: AtletaView }) {
  const nav = useNavigate();
  return (
    <Cartao titulo="Seus jogos" recolhivel="atleta-jogos" acao={<Link className="-my-2 inline-flex min-h-10 items-center px-1 text-xs font-semibold text-canario hover:underline" to="/calendario">calendário →</Link>}>
      {!a.jogos.length && <Vazio>Nenhum jogo ainda. Treine e espere sua chance.</Vazio>}
      <ul className="space-y-1">
        {a.jogos.map((j) => (
          <li key={j.f}>
            <button className="linha-lista flex w-full items-center gap-2 px-2.5 py-2 text-left text-sm" onClick={() => nav(`/partida/${j.f}`)}>
              <span className="num w-12 shrink-0 text-xs text-giz-3">{j.data}</span>
              <span className={`num inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-xs font-bold ${j.resultado === 'V' ? 'bg-grama-suave text-grama' : j.resultado === 'E' ? 'bg-lousa-4 text-giz-2' : 'bg-tijolo-suave text-tijolo'}`}>{j.resultado}</span>
              <span className="min-w-0 flex-1 truncate">
                {j.placar} × {j.adv.nome} <span className="text-xs text-giz-3">· {j.comp}</span>
              </span>
              <span className="shrink-0 text-xs text-giz-3">{j.min ? `${j.min}'` : 'banco'}</span>
              {j.g > 0 && <span className="shrink-0">⚽{j.g > 1 ? j.g : ''}</span>}
              {j.a > 0 && <span className="shrink-0 text-xs">🅰️{j.a > 1 ? j.a : ''}</span>}
              {j.mvp && <span title="Craque do jogo">⭐</span>}
              {j.nota !== undefined ? <b className={`num shrink-0 rounded px-1.5 py-0.5 text-sm ${corNota(j.nota)}`}>{j.nota.toFixed(1)}</b> : <span className="w-9" />}
            </button>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

function Aposentado({ a }: { a: AtletaView }) {
  return (
    <Cartao titulo="Carreira encerrada">
      <p className="text-sm text-giz-2">
        {a.linha.apelido} pendurou as chuteiras: {a.carreira.j} jogos, {a.carreira.g} gols, {a.carreira.a} assistências e {a.carreira.titulos} títulos. Pela seleção, {a.carreira.selecao.j} jogos e {a.carreira.selecao.g} gols.
      </p>
      <div className="mt-3 flex gap-2">
        <Link to="/atleta" className="btn btn-primario">
          Ver a carreira
        </Link>
        <SairCarreira className="btn btn-sec" rotulo="Voltar ao início" />
      </div>
      {a.tecnico && <VirarTecnico a={a} />}
    </Cartao>
  );
}

/** Depois da aposentadoria: virar técnico de um clube do tamanho que o nome e a carreira permitem. */
function VirarTecnico({ a }: { a: AtletaView }) {
  const comando = useJogo((s) => s.comando);
  const [clube, setClube] = useState('');
  const [busca, setBusca] = useState('');
  const t = a.tecnico!;
  const lista = t.clubes.filter((c) => !busca.trim() || c.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const escolhido = t.clubes.find((c) => c.id === clube);
  return (
    <section className="mt-4 rounded-2xl border border-neon-claro/40 bg-neon-suave p-4" aria-label="Virar técnico">
      <h3 className="titulo-placar text-2xl">Nova carreira: técnico</h3>
      <p className="mt-1 text-sm text-giz-2">
        {a.linha.apelido} pode continuar no futebol à beira do campo. Com a fama e o auge da sua carreira, você começa como técnico de clubes de até <b className="text-canario">{t.limite}</b> de reputação. A partir daí, o jogo segue como a carreira de treinador: elenco, mercado, vestiário, coletivas e jornal.
      </p>
      <input className="campo-input mt-3" placeholder="Buscar clube…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar clube" />
      <ul className="rolagem-fina mt-2 grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2" role="listbox" aria-label="Clubes que contratam você">
        {lista.map((c) => (
          <li key={c.id}>
            <button className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm ${clube === c.id ? 'border-canario bg-canario-suave' : 'border-white/10 bg-white/[.04]'}`} role="option" aria-selected={clube === c.id} onClick={() => setClube(c.id)}>
              <TimeMini t={c.ref} tamanho={26} nome={false} />
              <span className="min-w-0 flex-1 truncate font-semibold">{c.nome}</span>
              <span className="num text-xs text-giz-3">rep. {c.rep}</span>
            </button>
          </li>
        ))}
        {!lista.length && <li className="text-sm text-giz-3">Nenhum clube encontrado.</li>}
      </ul>
      <button className="btn btn-primario mt-3 w-full" disabled={!clube} onClick={() => void comando({ tipo: 'atleta_virar_tecnico', clube })}>
        {escolhido ? `Assumir o ${escolhido.nome} como técnico` : 'Escolha um clube'}
      </button>
    </section>
  );
}

export default function PainelAtleta() {
  const { dados: a } = useView('atleta');
  if (a === undefined) return <Carregando />;
  if (!a) return <Vazio>Carreira não encontrada.</Vazio>;
  if (a.aposentado)
    return (
      <div className="space-y-4">
        <Cabecalho a={a} />
        <Aposentado a={a} />
      </div>
    );
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div className="text-sm text-giz-3">Carreira de jogador</div>
        <SairCarreira className="btn btn-sec text-sm" rotulo="⏻ Sair" />
      </div>
      <AvisoNavegadorDeApp />
      <AvisoNovidade />
      <ConviteComunidade texto="Troque ideia com quem também está na carreira de jogador, mostre seus gols e diga o que melhorar no modo beta." />
      <Cabecalho a={a} />
      <Escolha a={a} />
      <UltimoJogo a={a} />
      <ProximoAtleta a={a} />
      <Indicadores a={a} />
      <Decisoes a={a} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Temporada a={a} />
          <Metas a={a} />
          <UltimosJogos a={a} />
          <Disputa a={a} />
        </div>
        <div className="min-w-0 space-y-4">
          <Treino a={a} />
          <Tecnico a={a} />
          <NoticiasPainel />
        </div>
      </div>
    </div>
  );
}

/** Aposentadoria (na ficha do atleta). */
export function BotaoAposentar() {
  const comando = useJogo((s) => s.comando);
  const [conf, setConf] = useState(false);
  return (
    <>
      <button className="btn btn-fantasma text-sm text-tijolo" onClick={() => setConf(true)}>
        Pendurar as chuteiras
      </button>
      <Confirmar aberto={conf} perigo texto="Encerrar a carreira agora? O save continua, mas seu jogador não volta mais a campo." onNao={() => setConf(false)} onSim={() => (setConf(false), void comando({ tipo: 'atleta_aposentar' }))} />
    </>
  );
}
