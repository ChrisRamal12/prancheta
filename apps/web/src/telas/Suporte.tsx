import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { atualizarResumo, emailDaConta, enviarMensagem, marcarLidas, MAX_MENSAGEM, minhasMensagens, suporteDisponivel, type Mensagem } from '../liga/suporte';
import { sessaoAtual } from '../liga/ranking';
import { ModalConta } from '../ui/RankingTecnicos';
import { LinkComunidade } from '../ui/social';
import { Avisos } from './Layout';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Fale com a gente: conversa de suporte com o admin do jogo (precisa de conta). */
export default function Suporte() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [sessao, setSessao] = useState<{ id: string; nome: string } | null | undefined>(undefined);
  const [email, setEmail] = useState<string | null>(null);
  const [conta, setConta] = useState(false);
  const [msgs, setMsgs] = useState<Mensagem[] | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const prefixado = useRef(false);

  const carregar = useCallback(async () => {
    try {
      const m = await minhasMensagens();
      setMsgs(m);
      // o que o admin respondeu e o jogador está vendo agora conta como lido
      if (m.some((x) => x.de === 'admin' && !x.lida)) await marcarLidas();
      else await atualizarResumo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const entrou = useCallback(() => {
    void sessaoAtual().then(async (s) => {
      setSessao(s);
      if (s) {
        setEmail(await emailDaConta());
        await carregar();
      }
    });
  }, [carregar]);
  useEffect(entrou, [entrou]);

  // conversa aberta: busca respostas novas a cada 10 s (com a aba visível)
  useEffect(() => {
    if (!sessao) return;
    const t = setInterval(() => document.visibilityState === 'visible' && void carregar(), 10_000);
    return () => clearInterval(t);
  }, [sessao, carregar]);

  // a lista desce até a última mensagem
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  const ASSUNTOS: { id: string; nome: string; texto: string }[] = [
    { id: 'apoio', nome: '💜 Fiz um apoio (Pix)', texto: `Fiz um Pix de R$ ___ hoje para apoiar o jogo. O e-mail da minha conta é ${email ?? '___'}.` },
    { id: 'problema', nome: '🐞 Encontrei um problema', texto: 'Encontrei um problema: ' },
    { id: 'sugestao', nome: '💡 Tenho uma sugestão', texto: 'Minha sugestão: ' },
  ];

  // veio da página Apoie ("enviar comprovante"): já começa com o texto do apoio
  useEffect(() => {
    if (prefixado.current || !email || params.get('assunto') !== 'apoio') return;
    prefixado.current = true;
    setTexto(ASSUNTOS[0].texto);
  }, [email, params]);

  async function enviar() {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      const m = await enviarMensagem(t);
      setMsgs((x) => [...(x ?? []), m]);
      setTexto('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <button className="btn btn-fantasma" onClick={() => (window.history.state?.idx ? nav(-1) : nav('/'))}>
        ← Voltar
      </button>
      <header>
        <p className="pilula">
          <span className="h-2 w-2 rounded-full bg-canario" /> Suporte
        </p>
        <h1 className="titulo-hero mb-1 mt-2 text-5xl">
          Fale com a <span className="text-neon-claro">gente</span>
        </h1>
        <p className="text-sm text-giz-2">Dúvida, problema, sugestão ou comprovante de apoio: escreva aqui e a resposta chega nesta mesma conversa, com um aviso 💬 no menu e na tela inicial. Respondemos em até 1 dia.</p>
      </header>

      {!suporteDisponivel ? (
        <p className="cartao p-4 text-sm text-giz-2">O chat precisa do servidor do jogo, que não está configurado nesta versão.</p>
      ) : sessao === undefined ? (
        <p className="cartao p-4 text-sm text-giz-3">Carregando…</p>
      ) : !sessao ? (
        <section className="cartao space-y-3 p-5">
          <p className="text-sm text-giz-2">Para conversar é preciso ter uma conta grátis: é por ela que a gente sabe quem você é e consegue responder (e liberar o apoio, se for o caso).</p>
          <button className="btn btn-primario btn-grande w-full" onClick={() => setConta(true)}>
            Entrar ou criar conta
          </button>
          <LinkComunidade className="btn btn-sec w-full" />
        </section>
      ) : (
        <section className="cartao flex flex-col overflow-hidden p-0" aria-label="Conversa com o suporte">
          <div ref={lista} className="rolagem-fina flex max-h-[55vh] min-h-48 flex-col gap-2 overflow-y-auto p-3 sm:p-4" aria-live="polite">
            {msgs === null ? (
              <p className="m-auto text-sm text-giz-3">Carregando…</p>
            ) : !msgs.length ? (
              <p className="m-auto max-w-xs text-center text-sm text-giz-3">Nenhuma mensagem ainda. Escolha um assunto abaixo ou escreva do seu jeito.</p>
            ) : (
              msgs.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.de === 'usuario' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm ${m.de === 'usuario' ? 'rounded-br-md bg-neon-escuro text-white' : 'rounded-bl-md border border-white/10 bg-white/10'}`}>
                    {m.de === 'admin' && <span className="mb-0.5 block text-[11px] font-bold uppercase tracking-wider text-canario">Prancheta</span>}
                    {m.texto}
                  </div>
                  <span className="mt-0.5 px-1 text-[10px] text-giz-3">{quando(m.criado)}</span>
                </div>
              ))
            )}
          </div>
          <div className="space-y-2 border-t border-white/10 bg-black/20 p-3">
            {erro && <p className="rounded-lg bg-tijolo/20 p-2 text-sm text-tijolo">{erro}</p>}
            {!texto && (
              <div className="flex flex-wrap gap-1.5">
                {ASSUNTOS.map((a) => (
                  <button key={a.id} className="chip text-xs hover:border-neon-claro" onClick={() => setTexto(a.texto)}>
                    {a.nome}
                  </button>
                ))}
              </div>
            )}
            <textarea className="campo-input min-h-24 resize-y" value={texto} onChange={(e) => setTexto(e.target.value.slice(0, MAX_MENSAGEM))} placeholder="Escreva sua mensagem…" aria-label="Mensagem" />
            <div className="flex items-center justify-between gap-2">
              <span className="num text-xs text-giz-3">
                {texto.length}/{MAX_MENSAGEM}
              </span>
              <button className="btn btn-primario" disabled={!texto.trim() || enviando} onClick={() => void enviar()}>
                {enviando ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
          </div>
        </section>
      )}
      <ModalConta aberto={conta} onFechar={() => setConta(false)} onPronto={entrou} />
      <Avisos />
    </div>
  );
}
