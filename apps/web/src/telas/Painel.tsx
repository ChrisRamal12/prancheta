import { Link, useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { useView } from '../ui/hooks';
import { Barra, Cartao, Carregando, Vazio } from '../ui/comp';
import { Escudo, Bandeira } from '../ui/assets';
import { dinheiro } from '../ui/format';
import type { FixtureView, TimeRef } from '../engine/views';

export function TimeMini({ t, tamanho = 28, nome = true }: { t: TimeRef; tamanho?: number; nome?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {t.tipo === 'clube' ? <Escudo id={t.id} cores={t.cores} sigla={t.sigla} tamanho={tamanho} /> : <Bandeira id={t.id} cores={t.cores} tamanho={tamanho * 0.65} />}
      {nome && <span className={`truncate ${t.humano ? 'font-semibold text-canario' : ''}`}>{t.nome}</span>}
    </span>
  );
}

export function LinhaJogo({ f, onClick }: { f: FixtureView; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5">
      <span className="w-14 shrink-0 text-[11px] text-giz-3">{f.data.replace(/\/\d{4}$/, '')}</span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5 text-right">
        <span className="truncate">{f.casa.nome}</span>
        <TimeMini t={f.casa} tamanho={20} nome={false} />
      </span>
      <span className="num w-14 shrink-0 text-center text-base font-bold">
        {f.res ? (
          <>
            {f.res.gc}–{f.res.gf}
            {f.res.pc !== undefined && <span className="block text-[10px] font-normal text-giz-3">({f.res.pc}–{f.res.pf} pên.)</span>}
          </>
        ) : (
          <span className="text-giz-3">×</span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <TimeMini t={f.fora} tamanho={20} nome={false} />
        <span className="truncate">{f.fora.nome}</span>
      </span>
      <span className="hidden w-24 shrink-0 truncate text-right text-[11px] text-giz-3 sm:block">{f.compNome}</span>
    </button>
  );
}

function ProximoJogo() {
  const r = useJogo((s) => s.resumo);
  const nav = useNavigate();
  const p = r?.proximo;
  if (!p) return <Cartao titulo="Próximo jogo"><Vazio>Nenhum jogo agendado.</Vazio></Cartao>;
  const hoje = r?.jogoHoje === p.id;
  return (
    <Cartao titulo={hoje ? 'Jogo hoje!' : 'Próximo jogo'} acao={<span className="text-xs text-giz-3">{p.compNome} · {p.fase}{p.grupo ? ` · ${p.grupo}` : ''}</span>}>
      <div className="flex items-center justify-between gap-2 py-2">
        <div className="flex flex-1 flex-col items-center gap-1 text-center">
          <TimeMini t={p.casa} tamanho={56} nome={false} />
          <span className={`text-sm font-semibold ${p.casa.humano ? 'text-canario' : ''}`}>{p.casa.nome}</span>
        </div>
        <div className="text-center">
          <div className="titulo-placar text-3xl text-giz-3">×</div>
          <div className="text-xs text-giz-2">{p.data}</div>
          {p.classico && <div className="mt-1 rounded-full bg-tijolo/20 px-2 text-[11px] font-bold text-tijolo">CLÁSSICO</div>}
        </div>
        <div className="flex flex-1 flex-col items-center gap-1 text-center">
          <TimeMini t={p.fora} tamanho={56} nome={false} />
          <span className={`text-sm font-semibold ${p.fora.humano ? 'text-canario' : ''}`}>{p.fora.nome}</span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button className="btn btn-sec" onClick={() => nav(r?.selecao && (p.casa.id === r.selecao.id || p.fora.id === r.selecao.id) ? '/tatica-selecao' : '/tatica')}>
          Escalação e tática
        </button>
        {hoje && (
          <button className="btn btn-primario" onClick={() => nav(`/partida/${p.id}`)}>
            Ir para o jogo
          </button>
        )}
      </div>
    </Cartao>
  );
}

function Situacao() {
  const r = useJogo((s) => s.resumo);
  if (!r?.coach) return null;
  return (
    <Cartao titulo="Situação">
      <div className="space-y-2.5 text-sm">
        {r.clube && (
          <>
            <Linha rotulo="Diretoria" v={r.clube.confianca} />
            <Linha rotulo="Torcida" v={r.clube.humorTorcida} />
          </>
        )}
        <Linha rotulo="Elenco" v={r.coach.rel.elenco} />
        <Linha rotulo="Imprensa" v={r.coach.rel.imprensa} />
        {r.selecao && <Linha rotulo={`Federação (${r.selecao.nome})`} v={r.selecao.confianca} />}
        <div className="flex justify-between pt-1 text-giz-2">
          <span>Reputação</span>
          <b className="num text-lg text-canario">{r.coach.rep}</b>
        </div>
        {r.clube && (
          <div className="flex justify-between text-giz-2">
            <span>Caixa / dívida</span>
            <b>
              {dinheiro(r.clube.caixa)} / <span className="text-tijolo">{dinheiro(r.clube.divida)}</span>
            </b>
          </div>
        )}
      </div>
    </Cartao>
  );
}

function Linha({ rotulo, v }: { rotulo: string; v: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-giz-2">
        <span>{rotulo}</span>
        <span className="num">{Math.round(v)}%</span>
      </div>
      <Barra v={v} />
    </div>
  );
}

function CaixaEntrada() {
  const { dados } = useView('caixaEntrada');
  const comando = useJogo((s) => s.comando);
  const nav = useNavigate();
  if (!dados) return null;
  const entrevista = dados.entrevistas.find((e) => e.respondida === undefined);
  const empregos = dados.empregos.filter((e) => e.status === 'pendente');
  const recebidas = dados.ofertas.filter((o) => o.recebida && o.status === 'pendente');
  const negociando = dados.ofertas.filter((o) => !o.recebida && o.aguardaHumano === 'comprador');
  const vazio = !entrevista && !empregos.length && !recebidas.length && !negociando.length && !dados.saf;
  return (
    <Cartao titulo="Caixa de entrada">
      {vazio && <Vazio>Nada pendente. Bom trabalho, professor.</Vazio>}
      <div className="space-y-3">
        {entrevista && (
          <div className="rounded-xl bg-lousa-3/60 p-3">
            <div className="etiqueta mb-1">Coletiva de imprensa</div>
            <p className="mb-2 text-sm italic">“{entrevista.pergunta}”</p>
            <div className="flex flex-col gap-1.5">
              {entrevista.opcoes.map((o, i) => (
                <button key={i} className="btn btn-sec justify-start text-left text-sm" onClick={() => comando({ tipo: 'entrevista', id: entrevista.id, opcao: i })}>
                  {o.texto}
                </button>
              ))}
            </div>
          </div>
        )}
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
          <button className="flex w-full items-center justify-between rounded-xl bg-lousa-3/60 p-3 text-left text-sm" onClick={() => nav('/mercado?aba=negociacoes')}>
            <span>
              <b>{recebidas.length}</b> proposta(s) por jogadores seus
            </span>
            <span className="text-canario">Responder →</span>
          </button>
        )}
        {negociando.length > 0 && (
          <button className="flex w-full items-center justify-between rounded-xl bg-lousa-3/60 p-3 text-left text-sm" onClick={() => nav('/mercado?aba=negociacoes')}>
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

function Noticias() {
  const { dados } = useView('noticias', { limite: 8 });
  return (
    <Cartao titulo="Notícias" acao={<Link className="text-xs text-canario" to="/noticias">ver todas</Link>}>
      {!dados?.length && <Vazio>Sem notícias.</Vazio>}
      <ul className="space-y-2">
        {dados?.slice(0, 7).map((n) => (
          <li key={n.id} className="text-sm">
            <div className="flex gap-2">
              <span className="w-12 shrink-0 text-[11px] text-giz-3">{n.data}</span>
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
    <Cartao titulo="Meus jogos" acao={<Link className="text-xs text-canario" to="/calendario">calendário</Link>}>
      {futuros.map((f) => (
        <LinhaJogo key={f.id} f={f} />
      ))}
      {passados.length > 0 && <div className="etiqueta mt-2 px-2">Últimos resultados</div>}
      {passados.map((f) => (
        <LinhaJogo key={f.id} f={f} onClick={() => nav(`/partida/${f.id}`)} />
      ))}
    </Cartao>
  );
}

export default function Painel() {
  const r = useJogo((s) => s.resumo);
  if (!r) return <Carregando />;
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
    <div className="grid gap-3 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <ProximoJogo />
        <CaixaEntrada />
        <MeusJogos />
      </div>
      <div className="space-y-3">
        <Situacao />
        <Noticias />
      </div>
    </div>
  );
}
