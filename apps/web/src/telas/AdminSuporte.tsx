import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApagarConversa, adminConversa, adminConversas, adminIniciar, adminResponder, MAX_MENSAGEM, type ConversaAberta, type ConversaResumo } from '../liga/suporte';
import { liberarApoiador } from '../liga/admin';
import { PLANOS, VALOR_MINIMO } from '../liga/apoio';
import { Carregando, Confirmar, Vazio } from '../ui/comp';
import { useJogo } from '../store';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const aviso = (e: unknown) => useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');

/** Respostas prontas (um toque preenche a caixa; dá para editar antes de enviar). */
const PRONTAS: { nome: string; texto: string }[] = [
  { nome: 'Apoio liberado', texto: 'Recebi o seu apoio e já liberei o modo Apoiador na sua conta! Se o 💜 ainda não aparecer no topo do jogo, abra "Apoie o jogo" e toque em Atualizar. Muito obrigado por ajudar a manter a Prancheta no ar!' },
  { nome: 'Pix de valor pequeno', texto: `Seu Pix chegou, muito obrigado pelo carinho! 💜 Só um aviso: para liberar o modo Apoiador o valor é a partir de R$ ${VALOR_MINIMO} (1 mês). Se quiser, é só completar o valor e me avisar por aqui.` },
  { nome: 'Qual o e-mail?', texto: 'Oi! Para liberar o seu apoio, preciso saber o e-mail da conta que você usa na Prancheta. Pode me mandar por aqui?' },
  { nome: 'Vou olhar', texto: 'Obrigado por avisar! Vou olhar isso e te respondo por aqui assim que tiver novidade.' },
];

/** Conversa aberta: mensagens, resposta, respostas prontas e liberação do apoio. */
function Conversa({ id, onVoltar, onMudou }: { id: string; onVoltar: () => void; onMudou: () => void }) {
  const [c, setC] = useState<ConversaAberta | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [apagar, setApagar] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  const carregar = useCallback(() => void adminConversa(id).then(setC, aviso), [id]);
  useEffect(() => {
    setC(null);
    carregar();
    const t = setInterval(() => document.visibilityState === 'visible' && carregar(), 10_000);
    return () => clearInterval(t);
  }, [id, carregar]);
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [c?.mensagens.length]);
  if (!c) return <Carregando />;
  async function enviar() {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    try {
      const m = await adminResponder(id, texto.trim());
      setC((x) => (x ? { ...x, mensagens: [...x.mensagens, m] } : x));
      setTexto('');
      onMudou();
    } catch (e) {
      aviso(e);
    } finally {
      setEnviando(false);
    }
  }
  async function liberar(meses: number | null, rotulo: string) {
    try {
      await liberarApoiador(c!.email, meses, 'liberado pelo chat');
      useJogo.getState().avisar(`Apoio (${rotulo}) liberado para ${c!.email}.`, 'ok');
      setC((x) => (x ? { ...x, apoiador: true } : x));
      setTexto(PRONTAS[0].texto);
      onMudou();
    } catch (e) {
      aviso(e);
    }
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <button className="btn btn-fantasma self-start px-2 py-1 text-sm lg:hidden" onClick={onVoltar}>
        ← Conversas
      </button>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-40">
          <b className="block break-words">{c.nome ?? 'Sem nome'}</b>
          <span className="block break-all text-xs text-giz-3">{c.email}</span>
        </div>
        {c.apoiador && <span className="chip shrink-0 border-neon-claro/50 text-xs text-brilho">💜 apoiador</span>}
      </div>
      <div className="rounded-xl border border-white/10 bg-white/[.04] p-2.5">
        <p className="etiqueta mb-1.5">Liberar apoio (depois de conferir o Pix)</p>
        <div className="flex flex-wrap gap-1.5">
          {PLANOS.map((p) => (
            <button key={p.meses} className="btn btn-sec px-2.5 py-1 text-xs" onClick={() => void liberar(p.meses, p.nome)}>
              {p.nome} · R$ {p.valor}
            </button>
          ))}
          <button className="btn btn-sec px-2.5 py-1 text-xs" onClick={() => void liberar(null, 'sem validade')}>
            Sem validade
          </button>
        </div>
      </div>
      <div ref={lista} className="rolagem-fina flex max-h-[45vh] min-h-40 flex-col gap-2 overflow-y-auto rounded-xl bg-black/20 p-3" aria-label="Mensagens da conversa" aria-live="polite">
        {c.mensagens.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.de === 'admin' ? 'items-end' : 'items-start'}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm ${m.de === 'admin' ? 'rounded-br-md bg-neon-escuro text-white' : 'rounded-bl-md border border-white/10 bg-white/10'}`}>{m.texto}</div>
            <span className="mt-0.5 px-1 text-[10px] text-giz-3">
              {m.de === 'admin' ? 'você' : (c.nome ?? 'jogador')} · {quando(m.criado)}
              {m.de === 'admin' && (m.lida ? ' · lida' : '')}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRONTAS.map((p) => (
          <button key={p.nome} className="chip text-xs hover:border-neon-claro" onClick={() => setTexto(p.texto)}>
            {p.nome}
          </button>
        ))}
      </div>
      <textarea className="campo-input min-h-24 resize-y" value={texto} onChange={(e) => setTexto(e.target.value.slice(0, MAX_MENSAGEM))} placeholder="Escreva a resposta…" aria-label="Resposta" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn btn-fantasma px-2 py-1 text-xs text-tijolo" onClick={() => setApagar(true)}>
          Apagar conversa
        </button>
        <button className="btn btn-primario" disabled={!texto.trim() || enviando} onClick={() => void enviar()}>
          {enviando ? 'Enviando…' : 'Responder'}
        </button>
      </div>
      <Confirmar
        aberto={apagar}
        perigo
        texto="Apagar esta conversa inteira? O jogador deixa de ver as mensagens."
        onNao={() => setApagar(false)}
        onSim={async () => {
          setApagar(false);
          try {
            await adminApagarConversa(id);
            onMudou();
            onVoltar();
          } catch (e) {
            aviso(e);
          }
        }}
      />
    </div>
  );
}

/** Aba "Mensagens" do admin geral: conversas de suporte com os jogadores. */
export function Mensagens({ onAtualizou }: { onAtualizou?: () => void }) {
  const [conversas, setConversas] = useState<ConversaResumo[] | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [novoEmail, setNovoEmail] = useState('');
  const [novoTexto, setNovoTexto] = useState('');
  const [iniciando, setIniciando] = useState(false);
  const carregar = useCallback(() => void adminConversas().then((c) => (setConversas(c), onAtualizou?.()), aviso), [onAtualizou]);
  useEffect(() => {
    carregar();
    const t = setInterval(() => document.visibilityState === 'visible' && carregar(), 15_000);
    return () => clearInterval(t);
  }, [carregar]);
  async function iniciar() {
    setIniciando(true);
    try {
      const id = await adminIniciar(novoEmail.trim(), novoTexto.trim());
      setNovoEmail('');
      setNovoTexto('');
      carregar();
      setAberta(id);
    } catch (e) {
      aviso(e);
    } finally {
      setIniciando(false);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
      <section className={`cartao space-y-3 p-4 ${aberta ? 'max-lg:hidden' : ''}`} aria-label="Conversas">
        <h2 className="titulo-placar text-xl">Mensagens</h2>
        <details className="rounded-xl border border-white/10 bg-white/[.04] p-2.5">
          <summary className="cursor-pointer text-sm font-semibold">Nova conversa pelo e-mail</summary>
          <div className="mt-2 space-y-2">
            <input className="campo-input" type="email" value={novoEmail} onChange={(e) => setNovoEmail(e.target.value)} placeholder="e-mail da conta" aria-label="E-mail da conta" />
            <textarea className="campo-input min-h-20" value={novoTexto} onChange={(e) => setNovoTexto(e.target.value.slice(0, MAX_MENSAGEM))} placeholder="Mensagem" aria-label="Primeira mensagem" />
            <button className="btn btn-primario w-full" disabled={iniciando || !novoEmail.includes('@') || !novoTexto.trim()} onClick={() => void iniciar()}>
              Enviar
            </button>
          </div>
        </details>
        {!conversas ? (
          <Carregando />
        ) : !conversas.length ? (
          <Vazio>Nenhuma conversa ainda. As mensagens dos jogadores aparecem aqui.</Vazio>
        ) : (
          <ul className="divide-y divide-white/5">
            {conversas.map((c) => (
              <li key={c.user_id}>
                <button className={`flex w-full items-start gap-2 py-2.5 text-left text-sm hover:bg-white/5 ${aberta === c.user_id ? 'bg-white/5' : ''}`} onClick={() => setAberta(c.user_id)}>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <b className="min-w-0 truncate">{c.nome ?? c.email}</b>
                      {c.apoiador && <span aria-label="apoiador">💜</span>}
                    </span>
                    <span className="block break-all text-[11px] text-giz-3">{c.email}</span>
                    <span className={`block truncate text-xs ${c.nao_lidas ? 'font-semibold text-giz' : 'text-giz-3'}`}>
                      {c.ultima_de === 'admin' ? 'Você: ' : ''}
                      {c.ultima}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[10px] text-giz-3">{quando(c.ultima_em)}</span>
                    {c.nao_lidas > 0 && <span className="num rounded-full bg-canario px-1.5 text-[11px] font-bold text-lousa">{c.nao_lidas}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={`cartao min-w-0 p-4 ${aberta ? '' : 'max-lg:hidden'}`} aria-label="Conversa aberta">
        {aberta ? (
          <Conversa
            id={aberta}
            onVoltar={() => {
              setAberta(null);
              carregar();
            }}
            onMudou={carregar}
          />
        ) : (
          <p className="py-10 text-center text-sm text-giz-3">Escolha uma conversa para ler e responder.</p>
        )}
      </section>
    </div>
  );
}
