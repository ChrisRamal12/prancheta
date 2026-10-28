import type React from 'react';
import { lazy, Suspense, useState } from 'react';
import { SairCarreira } from '../ui/SairCarreira';
import { Link, useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { useView } from '../ui/hooks';
import { Barra, Cartao, Carregando, Vazio } from '../ui/comp';
import { Escudo, Bandeira } from '../ui/assets';
import { dinheiro } from '../ui/format';
import type { FixtureView, TimeRef, ViewData } from '../engine/views';
import { DiaDeJogo } from './DiaDeJogo';
import { CartaoDoDia } from './CartaoDoDia';
import { AvisoNovidade } from './Novidades';
import { AvisoNavegadorDeApp } from '../ui/Salvamento';
import { ConviteComunidade } from '../ui/social';

export function TimeMini({ t, tamanho = 28, nome = true }: { t: TimeRef; tamanho?: number; nome?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {t.tipo === 'clube' ? <Escudo id={t.id} cores={t.cores} sigla={t.sigla} tamanho={tamanho} /> : <Bandeira id={t.id} cores={t.cores} tamanho={tamanho * 0.65} />}
      {nome && <span className={`truncate ${t.humano ? 'font-semibold text-canario' : ''}`}>{t.nome}</span>}
    </span>
  );
}

export function LinhaJogo({ f, onClick }: { f: FixtureView; onClick?: () => void }) {
  // f.data vem como "dom, 11/jan/2026" (ou "11/jan/2026")
  const [semana, resto] = f.data.includes(',') ? f.data.split(/,\s*/) : ['', f.data];
  const [dia, mes] = resto.split('/');
  return (
    <button onClick={onClick} className="linha-lista flex w-full min-w-0 items-center gap-2 px-2.5 py-2.5 text-left text-sm transition hover:bg-lousa-4 sm:gap-3 sm:px-3">
      <span className="flex h-11 w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[10px] bg-fundo-inset leading-none" title={f.data}>
        <span className="text-[10px] font-semibold uppercase text-giz-3">{semana || mes}</span>
        <span className="num text-lg font-bold text-giz">{dia}</span>
      </span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
        <span className={`truncate font-medium ${f.casa.humano ? 'text-canario' : ''}`}>
          <span className="sm:hidden">{f.casa.sigla}</span>
          <span className="hidden sm:inline">{f.casa.nome}</span>
        </span>
        <TimeMini t={f.casa} tamanho={24} nome={false} />
      </span>
      <span className="num w-14 shrink-0 text-center text-lg font-bold">
        {f.res ? (
          <>
            {f.res.gc}–{f.res.gf}
            {f.res.pc !== undefined && <span className="block text-[10px] font-normal text-giz-3">({f.res.pc}–{f.res.pf} pên.)</span>}
          </>
        ) : (
          <span className="text-sm text-giz-3">×</span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <TimeMini t={f.fora} tamanho={24} nome={false} />
        <span className={`truncate font-medium ${f.fora.humano ? 'text-canario' : ''}`}>
          <span className="sm:hidden">{f.fora.sigla}</span>
          <span className="hidden sm:inline">{f.fora.nome}</span>
        </span>
      </span>
      <span className="hidden w-28 shrink-0 truncate text-right text-xs text-giz-3 sm:block">{f.compNome}</span>
    </button>
  );
}

function ProximoJogo() {
  const r = useJogo((s) => s.resumo);
  const ocupado = useJogo((s) => s.ocupado);
  const modo = useJogo((s) => s.modo);
  const nav = useNavigate();
  const p = r?.proximo;
  const hoje = !!p && r?.jogoHoje === p.id;
  // no dia do jogo, a central vira o card de decisão: formação, mentalidade e jogar/simular/prévia
  const meuLado = !p ? null : [r?.clube?.id, r?.selecao?.id].includes(p.casa.id) ? 0 : [r?.clube?.id, r?.selecao?.id].includes(p.fora.id) ? 1 : null;
  if (p && hoje && meuLado !== null) {
    const alvo = r?.selecao && (p.casa.id === r.selecao.id || p.fora.id === r.selecao.id) ? 'selecao' : 'clube';
    return (
      <DiaDeJogo
        f={p}
        meuLado={meuLado}
        alvo={alvo}
        ocupado={!!ocupado}
        onAoVivo={() => nav(`/partida/${p.id}?iniciar=aovivo`)}
        onAmigo={modo === 'liga' ? () => nav(`/partida/${p.id}?iniciar=amigo`) : undefined}
        onSimular={() => nav(`/partida/${p.id}?iniciar=simular`)}
        onTatica={() => nav(alvo === 'selecao' ? '/tatica-selecao' : '/tatica')}
      />
    );
  }
  // nos outros dias: o cartão do dia (jogo de ontem, treino, manchete, dias até a próxima partida)
  return <CartaoDoDia />;
}

/** Indicador do painel: é um atalho para a tela do assunto (ex.: Caixa → finanças). */
function Indicador({ rotulo, valor, sub, cor = 'text-giz', para }: { rotulo: string; valor: React.ReactNode; sub?: React.ReactNode; cor?: string; para: string }) {
  return (
    <Link to={para} className="cartao group block px-4 py-3.5 transition sm:px-5 sm:py-4 [@media(hover:hover)]:hover:border-linha" aria-label={`${rotulo}: abrir`}>
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-giz-3">
        {rotulo}
        <span className="text-giz-3 transition group-hover:translate-x-0.5 group-hover:text-canario">›</span>
      </div>
      <div className={`num mt-1 text-[28px] font-bold leading-tight sm:text-4xl ${cor}`}>{valor}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-giz-2">{sub}</div>}
    </Link>
  );
}

function Indicadores() {
  const r = useJogo((s) => s.resumo);
  if (!r?.coach) return null;
  const forma = r.forma ?? [];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Indicador
        para="/calendario"
        rotulo="Forma recente"
        valor={
          forma.length ? (
            <span className="flex gap-1">
              {forma.map((x, i) => (
                <span key={i} className={`inline-flex h-8 w-7 items-center justify-center rounded-md text-base ${x === 'V' ? 'bg-grama-suave text-grama' : x === 'E' ? 'bg-lousa-4 text-giz-2' : 'bg-tijolo-suave text-tijolo'}`}>
                  {x}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-giz-3">—</span>
          )
        }
        sub={forma.length ? 'últimos jogos' : 'temporada começando'}
      />
      {r.clube ? (
        <Indicador para="/elenco" rotulo="Moral do elenco" valor={`${r.clube.moral}%`} sub={r.clube.moral >= 70 ? 'grupo confiante' : r.clube.moral >= 50 ? 'clima normal' : 'ambiente pesado'} cor={r.clube.moral >= 70 ? 'text-grama' : r.clube.moral >= 50 ? 'text-giz' : 'text-tijolo'} />
      ) : (
        <Indicador para="/selecao" rotulo="Ranking FIFA" valor={`${r.selecao?.ranking ?? '—'}º`} sub={r.selecao?.nome} />
      )}
      {r.clube ? <Indicador para="/clube" rotulo="Caixa" valor={dinheiro(r.clube.caixa)} sub={<>dívida <span className="text-tijolo">{dinheiro(r.clube.divida)}</span></>} /> : <Indicador para="/selecao" rotulo="Federação" valor={`${r.selecao?.confianca ?? 0}%`} sub="confiança" />}
      <Indicador para="/carreira" rotulo="Reputação" valor={r.coach.rep} sub={r.coach.rep >= 80 ? 'treinador de elite' : r.coach.rep >= 60 ? 'treinador nacional' : 'em ascensão'} cor="text-canario" />
    </div>
  );
}

function Situacao() {
  const r = useJogo((s) => s.resumo);
  if (!r?.coach) return null;
  return (
    <Cartao titulo="Situação" recolhivel="painel-situacao">
      <div className="space-y-3.5 text-sm">
        {r.clube && (
          <>
            <Linha para="/clube" rotulo="Diretoria" v={r.clube.confianca} />
            <Linha para="/clube" rotulo="Torcida" v={r.clube.humorTorcida} />
          </>
        )}
        <Linha para="/elenco" rotulo="Elenco" v={r.coach.rel.elenco} />
        <Linha para="/carreira" rotulo="Imprensa" v={r.coach.rel.imprensa} />
        {r.selecao && <Linha para="/selecao" rotulo={`Federação (${r.selecao.nome})`} v={r.selecao.confianca} />}
        <Link to="/carreira" className="-mx-2 flex justify-between rounded-lg px-2 pt-1 text-giz-2 [@media(hover:hover)]:hover:bg-lousa-3">
          <span>Reputação ›</span>
          <b className="num text-lg text-canario">{r.coach.rep}</b>
        </Link>
        {r.clube && (
          <Link to="/clube" className="-mx-2 flex justify-between rounded-lg px-2 py-1 text-giz-2 [@media(hover:hover)]:hover:bg-lousa-3">
            <span>Caixa / dívida ›</span>
            <b>
              {dinheiro(r.clube.caixa)} / <span className="text-tijolo">{dinheiro(r.clube.divida)}</span>
            </b>
          </Link>
        )}
      </div>
    </Cartao>
  );
}

function Linha({ rotulo, v, para }: { rotulo: string; v: number; para: string }) {
  return (
    <Link to={para} className="-mx-2 block rounded-lg px-2 py-1 transition [@media(hover:hover)]:hover:bg-lousa-3">
      <div className="mb-1.5 flex justify-between text-[13px] text-giz-2">
        <span>{rotulo} ›</span>
        <span className="num text-[15px] font-bold text-giz">{Math.round(v)}%</span>
      </div>
      <Barra v={v} />
    </Link>
  );
}

const TEMAS: Record<string, string> = {
  goleada: 'Goleada',
  classico: 'Clássico',
  vitoria: 'Vitória',
  derrota: 'Derrota',
  empate: 'Empate',
  destaque: 'Destaque do jogo',
  pior: 'Atuação ruim',
  expulsao: 'Expulsão',
  sequencia_ruim: 'Fase ruim',
  sequencia_boa: 'Boa fase',
  diretoria: 'Diretoria',
  torcida: 'Torcida',
  mercado: 'Mercado',
  rival: 'Rival',
};

type EfeitoEnt = { elenco: number; torcida: number; diretoria: number; imprensa: number; rep: number };

/** Impacto de uma resposta: setas para elenco, torcida, diretoria, imprensa, reputação e o jogador citado. */
export function ImpactoResposta({ efeito, jogador, nomeJogador }: { efeito: EfeitoEnt; jogador?: number; nomeJogador?: string | null }) {
  const itens: [string, number, string][] = [
    ['Elenco', efeito.elenco, ''],
    ['Torcida', efeito.torcida, ''],
    ['Diretoria', efeito.diretoria, ''],
    ['Imprensa', efeito.imprensa, ''],
    ['Reputação', Math.round(efeito.rep * 10) / 10, ''],
    ...(jogador && nomeJogador ? ([[nomeJogador, jogador, 'moral']] as [string, number, string][]) : []),
  ];
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Impacto da resposta">
      {itens
        .filter(([, v]) => v !== 0)
        .map(([nome, v, suf]) => (
          <li key={nome} className={`num rounded-full px-2.5 py-0.5 text-xs font-bold ${v > 0 ? 'bg-grama-suave text-grama' : 'bg-tijolo-suave text-tijolo'}`}>
            {v > 0 ? '▲' : '▼'} {nome}
            {suf ? ` (${suf})` : ''} {v > 0 ? '+' : ''}
            {String(v).replace('.', ',')}
          </li>
        ))}
    </ul>
  );
}

/** Coletiva: uma pergunta por vez; depois de cada resposta aparecem a reação e o impacto. */
function Coletiva({ entrevistas }: { entrevistas: ViewData<'caixaEntrada'>['entrevistas'] }) {
  const comando = useJogo((s) => s.comando);
  const [ultima, setUltima] = useState<{ reacao: string; efeito: EfeitoEnt; jogador?: number; nomeJogador?: string | null } | null>(null);
  const [historico, setHistorico] = useState(false);
  // a lista vem do mais novo para o mais velho: a próxima pergunta é a não respondida mais antiga
  const pendente = [...entrevistas].reverse().find((e) => e.respondida === undefined);
  const respondidas = entrevistas.filter((e) => e.respondida !== undefined);
  if (!pendente && !ultima && !respondidas.length) return null;
  return (
    <div className="linha-lista space-y-2.5 p-3.5" aria-label="Coletiva de imprensa">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="etiqueta">🎙 Coletiva de imprensa{pendente?.ordem ? ` · pergunta ${pendente.ordem[0]} de ${pendente.ordem[1]}` : ''}</span>
        {pendente?.tema && <span className="rounded-full bg-neon-suave px-2 py-0.5 text-[11px] font-bold uppercase text-brilho">{TEMAS[pendente.tema] ?? pendente.tema}</span>}
      </div>
      {ultima && (
        <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
          <p className="mb-1.5 text-sm">{ultima.reacao}</p>
          <ImpactoResposta efeito={ultima.efeito} jogador={ultima.jogador} nomeJogador={ultima.nomeJogador} />
        </div>
      )}
      {pendente && (
        <>
          <p className="text-sm italic">“{pendente.pergunta}”</p>
          <div className="flex flex-col gap-1.5">
            {pendente.opcoes.map((o, i) => (
              <button
                key={i}
                className="btn btn-sec h-auto justify-start whitespace-normal py-2 text-left font-sans text-sm normal-case tracking-normal"
                onClick={async () => {
                  const r = await comando({ tipo: 'entrevista', id: pendente.id, opcao: i }, { silencioso: true });
                  if (r.ok) setUltima({ reacao: r.msg, efeito: o.efeito, jogador: o.jogador, nomeJogador: pendente.jogadorNome });
                }}
              >
                {o.texto}
              </button>
            ))}
          </div>
        </>
      )}
      {!pendente && ultima && <p className="text-xs text-giz-3">Coletiva encerrada. As manchetes saem no jornal.</p>}
      {respondidas.length > 0 && (
        <div>
          <button className="text-xs text-giz-3 underline" onClick={() => setHistorico((x) => !x)} aria-expanded={historico}>
            {historico ? 'Esconder' : 'Ver'} respostas anteriores
          </button>
          {historico && (
            <ul className="mt-2 space-y-2">
              {respondidas.slice(0, 8).map((e) => {
                const o = e.opcoes[e.respondida!];
                return (
                  <li key={e.id} className="rounded-lg bg-black/20 p-2 text-xs">
                    <div className="text-giz-3">
                      {e.data} · {TEMAS[e.tema ?? ''] ?? 'Coletiva'}
                    </div>
                    <div className="italic text-giz-2">“{e.pergunta}”</div>
                    <div className="mb-1 font-semibold">→ {o.texto}</div>
                    <ImpactoResposta efeito={o.efeito} jogador={o.jogador} nomeJogador={e.jogadorNome} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function CaixaEntrada() {
  const { dados } = useView('caixaEntrada');
  const comando = useJogo((s) => s.comando);
  const nav = useNavigate();
  if (!dados) return null;
  const entrevista = dados.entrevistas.find((e) => e.respondida === undefined);
  const temColetiva = dados.entrevistas.length > 0;
  const empregos = dados.empregos.filter((e) => e.status === 'pendente');
  const recebidas = dados.ofertas.filter((o) => o.recebida && o.status === 'pendente');
  const negociando = dados.ofertas.filter((o) => !o.recebida && o.aguardaHumano === 'comprador');
  const vazio = !entrevista && !empregos.length && !recebidas.length && !negociando.length && !dados.saf;
  return (
    <Cartao titulo="Caixa de entrada">
      {vazio && <Vazio>Nada pendente. Bom trabalho, professor.</Vazio>}
      <div className="space-y-3">
        {temColetiva && <Coletiva entrevistas={dados.entrevistas} />}
        {empregos.map((e) => (
          <div key={e.id} className="rounded-xl bg-canario/10 p-3">
            <div className="etiqueta mb-1 text-canario">Proposta de trabalho</div>
            <p className="mb-2 text-sm">
              {e.tipo === 'clube' ? 'Clube' : 'Seleção'}: <b>{e.timeNome}</b> (reputação {Math.round(e.rep)}) · prazo de resposta curto
            </p>
            <div className="flex gap-2">
              <button className="btn btn-primario" onClick={() => comando({ tipo: 'emprego', id: e.id, aceitar: true })}>
                Aceitar
              </button>
              <button className="btn btn-sec" onClick={() => comando({ tipo: 'emprego', id: e.id, aceitar: false })}>
                Recusar
              </button>
            </div>
          </div>
        ))}
        {dados.saf && (
          <div className="rounded-xl bg-ceu/10 p-3">
            <div className="etiqueta mb-1 text-ceu">Proposta de SAF</div>
            <p className="mb-2 text-sm">Investidores querem comprar o futebol do clube por {dinheiro(dados.saf.valor)}. Mais dinheiro, mas a cobrança por resultados aumenta.</p>
            <div className="flex gap-2">
              <button className="btn btn-primario" onClick={() => comando({ tipo: 'saf', aceitar: true })}>
                Aceitar
              </button>
              <button className="btn btn-sec" onClick={() => comando({ tipo: 'saf', aceitar: false })}>
                Recusar
              </button>
            </div>
          </div>
        )}
        {recebidas.length > 0 && (
          <button className="flex w-full items-center justify-between linha-lista p-3.5 text-left text-sm" onClick={() => nav('/mercado?aba=negociacoes')}>
            <span>
              <b>{recebidas.length}</b> proposta(s) por jogadores seus
            </span>
            <span className="text-canario">Responder →</span>
          </button>
        )}
        {negociando.length > 0 && (
          <button className="flex w-full items-center justify-between linha-lista p-3.5 text-left text-sm" onClick={() => nav('/mercado?aba=negociacoes')}>
            <span>
              <b>{negociando.length}</b> negociação(ões) aguardando você
            </span>
            <span className="text-canario">Abrir →</span>
          </button>
        )}
      </div>
    </Cartao>
  );
}

export function NoticiasPainel() {
  const { dados } = useView('noticias', { limite: 8 });
  return (
    <Cartao titulo="Notícias" recolhivel="painel-noticias" acao={<Link className="-my-2 inline-flex min-h-10 items-center px-1 text-xs font-semibold text-canario hover:underline" to="/noticias">ver todas →</Link>}>
      {!dados?.length && <Vazio>Sem notícias.</Vazio>}
      <ul className="space-y-3">
        {dados?.slice(0, 7).map((n) => (
          <li key={n.id} className="text-sm">
            <div className="flex gap-2">
              <span className="num w-12 shrink-0 pt-0.5 text-sm font-semibold uppercase text-giz-3">{n.data}</span>
              <div className="min-w-0">
                <div className={`font-semibold ${n.minha ? 'text-giz' : 'text-giz-2'}`}>{n.titulo}</div>
                <div className="line-clamp-2 text-xs text-giz-3">{n.texto}</div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

function MeusJogos() {
  const { dados } = useView('calendario');
  const r = useJogo((s) => s.resumo);
  const nav = useNavigate();
  if (!dados) return null;
  const passados = dados.filter((f) => f.res).slice(-5).reverse();
  const futuros = dados.filter((f) => !f.res && f.dia >= (r?.dia ?? 0)).slice(0, 4);
  return (
    <Cartao titulo="Meus jogos" recolhivel="painel-jogos" acao={<Link className="-my-2 inline-flex min-h-10 items-center px-1 text-xs font-semibold text-canario hover:underline" to="/calendario">calendário →</Link>}>
      <div className="space-y-2">
        {futuros.map((f) => (
          <LinhaJogo key={f.id} f={f} onClick={() => nav(`/partida/${f.id}`)} />
        ))}
      </div>
      {passados.length > 0 && <div className="etiqueta mb-2 mt-4 px-1">Últimos resultados</div>}
      <div className="space-y-2">
        {passados.map((f) => (
          <LinhaJogo key={f.id} f={f} onClick={() => nav(`/partida/${f.id}`)} />
        ))}
      </div>
    </Cartao>
  );
}

// carreira de jogador (beta): painel próprio, carregado só por quem joga nesse modo
const PainelAtleta = lazy(() => import('./PainelAtleta'));

export default function Painel() {
  const r = useJogo((s) => s.resumo);
  if (!r) return <Carregando />;
  if (r.atleta)
    return (
      <Suspense fallback={<Carregando />}>
        <PainelAtleta />
      </Suspense>
    );
  if (!r.coach) {
    return (
      <Cartao titulo="Sem emprego">
        <p className="text-sm text-giz-2">Você está sem time. Aguarde propostas na caixa de entrada ou avance o calendário.</p>
        <div className="mt-3">
          <CaixaEntrada />
        </div>
      </Cartao>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-sm text-giz-3">Bom trabalho, {r.coach.nome.split(' ')[0]}</div>
          <h1 className="titulo-placar text-4xl text-giz">Painel</h1>
        </div>
        <SairCarreira className="btn btn-sec text-sm" rotulo="⏻ Sair" />
      </div>
      <AvisoNavegadorDeApp />
      <AvisoNovidade />
      <ConviteComunidade />
      <ProximoJogo />
      <Indicadores />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <CaixaEntrada />
          <MeusJogos />
        </div>
        <div className="min-w-0 space-y-4">
          <Situacao />
          <NoticiasPainel />
        </div>
      </div>
    </div>
  );
}
