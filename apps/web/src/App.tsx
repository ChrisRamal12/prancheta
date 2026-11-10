import { lazy, Suspense, useEffect, useState } from 'react';
import { Carregamento } from './ui/Carregamento';
import { Navigate, Route, Routes } from 'react-router-dom';
import { gravarSessao, lerSessao, useJogo } from './store';
import { carregarSaveNoMotor } from './persist';
import { Inicio } from './telas/Inicio';
import { Carregando } from './ui/comp';
import { usePresenca } from './liga/telemetria';
import { carregarApoio } from './liga/apoio';
import { useResumoSuporte } from './liga/suporte';
import { JanelaApoio } from './ui/JanelaApoio';

// estrutura do jogo e tela de novo jogo sob demanda: a tela inicial abre só com o essencial
const Layout = lazy(() => import('./telas/Layout').then((m) => ({ default: m.Layout })));
const NovoJogo = lazy(() => import('./telas/NovoJogo').then((m) => ({ default: m.NovoJogo })));
const NovoAtleta = lazy(() => import('./telas/NovoAtleta').then((m) => ({ default: m.NovoAtleta })));
const FichaAtleta = lazy(() => import('./telas/FichaAtleta'));
const VidaAtleta = lazy(() => import('./telas/VidaAtleta'));
const Painel = lazy(() => import('./telas/Painel'));
const Elenco = lazy(() => import('./telas/Elenco'));
const Jogador = lazy(() => import('./telas/Jogador'));
const Tatica = lazy(() => import('./telas/Tatica'));
const PartidaTela = lazy(() => import('./telas/PartidaTela'));
const Competicoes = lazy(() => import('./telas/Competicoes'));
const Competicao = lazy(() => import('./telas/Competicao'));
const Calendario = lazy(() => import('./telas/Calendario'));
const Mercado = lazy(() => import('./telas/Mercado'));
const Base = lazy(() => import('./telas/Base'));
const Clube = lazy(() => import('./telas/Clube'));
const Selecao = lazy(() => import('./telas/Selecao'));
const Carreira = lazy(() => import('./telas/Carreira'));
const Noticias = lazy(() => import('./telas/Noticias'));
const Historico = lazy(() => import('./telas/Historico'));
const Editor = lazy(() => import('./telas/Editor'));
const Ligas = lazy(() => import('./telas/Ligas'));
const LigaSala = lazy(() => import('./telas/LigaSala'));
const Ajustes = lazy(() => import('./telas/Ajustes'));
const AdminGeral = lazy(() => import('./telas/AdminGeral'));
const X1 = lazy(() => import('./telas/X1'));
const Leilao = lazy(() => import('./telas/Leilao'));
const Apoie = lazy(() => import('./telas/Apoie'));
const Suporte = lazy(() => import('./telas/Suporte'));
const RankingPagina = lazy(() => import('./telas/RankingPagina'));
// leve e já usada pelo início e pelo painel (aviso de atualização): sem divisão de pacote
import Novidades from './telas/Novidades';

/** Ao recarregar a página, reabre o save solo ou a liga que estava aberta (na mesma rota). */
function useRetomarSessao(): boolean {
  const carregado = useJogo((s) => s.carregado);
  const [retomando, setRetomando] = useState(() => !carregado && !!lerSessao());
  useEffect(() => {
    if (!retomando) return;
    const s = lerSessao();
    void (async () => {
      try {
        if (s?.modo === 'solo' && s.slot) {
          if (!(await carregarSaveNoMotor(s.slot))) throw new Error('save não encontrado');
          await useJogo.getState().setCarregado('solo', s.slot);
        } else if (s?.modo === 'liga' && s.ligaId) {
          const { abrirLiga } = await import('./liga/sync');
          await abrirLiga(s.ligaId);
        }
      } catch {
        gravarSessao(null);
      } finally {
        setRetomando(false);
      }
    })();
  }, [retomando]);
  return retomando;
}

export function App() {
  const carregado = useJogo((s) => s.carregado);
  const retomando = useRetomarSessao();
  usePresenca();
  // respostas novas do suporte (aviso 💬 no menu e na tela inicial)
  useResumoSuporte();
  // status de apoiador da conta (os limites do modo grátis dependem dele)
  useEffect(() => void carregarApoio(), []);
  if (retomando) return <Carregando texto="Retomando seu jogo…" />;
  return (
    <Suspense fallback={<Carregando />}>
      <JanelaApoio />
      <Carregamento />
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/novo" element={<NovoJogo />} />
        <Route path="/novo-atleta" element={<NovoAtleta />} />
        <Route path="/ligas" element={<Ligas />} />
        <Route path="/apoie" element={<Apoie />} />
        <Route path="/suporte" element={<Suporte />} />
        <Route path="/ranking" element={<RankingPagina />} />
        {/* uma rota só: ao criar a sala o endereço ganha o código sem desmontar a tela */}
        <Route path="/x1/:codigo?" element={<X1 />} />
        <Route path="/leilao/:codigo?" element={<Leilao />} />
        <Route path="/convite/:codigo" element={<Ligas />} />
        <Route path="/admin-geral" element={<AdminGeral />} />
        <Route path="/novidades" element={<Novidades />} />
        {carregado ? (
          <Route element={<Layout />}>
            <Route path="/jogo" element={<Painel />} />
            <Route path="/elenco" element={<Elenco />} />
            <Route path="/elenco/:clube" element={<Elenco />} />
            <Route path="/jogador/:id" element={<Jogador />} />
            <Route path="/atleta" element={<FichaAtleta />} />
            <Route path="/vida" element={<VidaAtleta />} />
            <Route path="/tatica" element={<Tatica alvo="clube" />} />
            <Route path="/tatica-selecao" element={<Tatica alvo="selecao" />} />
            <Route path="/partida/:id" element={<PartidaTela />} />
            <Route path="/competicoes" element={<Competicoes />} />
            <Route path="/competicao/:id" element={<Competicao />} />
            <Route path="/calendario" element={<Calendario />} />
            <Route path="/mercado" element={<Mercado />} />
            <Route path="/base" element={<Base />} />
            <Route path="/clube" element={<Clube />} />
            <Route path="/selecao" element={<Selecao />} />
            <Route path="/carreira" element={<Carreira />} />
            <Route path="/noticias" element={<Noticias />} />
            <Route path="/historico" element={<Historico />} />
            <Route path="/editor" element={<Editor />} />
            <Route path="/liga" element={<LigaSala />} />
            <Route path="/ajustes" element={<Ajustes />} />
          </Route>
        ) : (
          <Route path="*" element={<Navigate to="/" replace />} />
        )}
        <Route path="*" element={<Navigate to={carregado ? '/jogo' : '/'} replace />} />
      </Routes>
    </Suspense>
  );
}
