import { useEffect, useRef, useState } from 'react';
import { motor } from '../engine/client';
import type { NomeView, ViewData } from '../engine/views';
import { useJogo } from '../store';

/** Busca uma view do motor e re-busca quando o estado muda (versão) ou os args mudam. */
export function useView<N extends NomeView>(nome: N, args?: unknown, ativo = true): { dados: ViewData<N> | undefined; carregando: boolean; recarregar: () => void } {
  const versao = useJogo((s) => s.versao);
  const [dados, setDados] = useState<ViewData<N>>();
  const [carregando, setCarregando] = useState(true);
  const [tick, setTick] = useState(0);
  const chave = JSON.stringify(args ?? null);
  const atual = useRef(0);
  useEffect(() => {
    if (!ativo) return;
    const meu = ++atual.current;
    setCarregando(true);
    motor
      .view(nome, args)
      .then((d) => {
        if (meu === atual.current) {
          setDados(d);
          setCarregando(false);
        }
      })
      .catch(() => meu === atual.current && setCarregando(false));
  }, [nome, chave, versao, tick, ativo]);
  return { dados, carregando, recarregar: () => setTick((t) => t + 1) };
}
