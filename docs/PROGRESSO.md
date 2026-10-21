# Prancheta — Registro de progresso

Atualizado em 21/10/2026. Estado: **F0, F1, F2, F3 concluídas (funcionando no navegador); F4 com código pronto, falta backend Supabase; F5 parcial.**

## Resumo por fase

| Fase | Status | Observação |
|------|--------|------------|
| F0 Planejamento | ✅ | SPEC.md (decisões D1–D15) e docs/ARQUITETURA.md; fontes de dados testadas |
| F1 Motor | ✅ | 23 testes Vitest passando; lint/tsc OK |
| F2 Dados | ✅ | Importador Wikipedia/Wikidata rodou; 1.131 clubes, 15.891 jogadores reais |
| F3 UI single-player | ✅ | Fluxo testado no navegador (Playwright + capturas) |
| F4 Multiplayer | 🟡 | Migration SQL, Edge Function, cliente/sync e telas escritos; **backend não criado** |
| F5 Polimento | 🟡 | Calibração em andamento; faltam sim de 20 temporadas com dados reais, E2E formais, README, deploy |

## F0 — Planejamento
- Leitura do SPEC e pesquisa das regras reais de 2026 (Séries A–D, Copa do Brasil de 126 clubes, Libertadores/Sul-Americana, regionais, Copa do Mundo de 48 seleções, datas FIFA).
- Decisão central: **lockstep determinístico** — todo cliente roda o mesmo motor; o servidor guarda só turnos, comandos ordenados, prontos/trava/forçar, chat e snapshots (Edge Functions free não aguentam simular o mundo).
- Viabilidade de dados: Wikipedia (CC BY-SA) + Wikidata (CC0); Wikidata sozinha não serve para elencos atuais; contratos/salários/valores são estimados (sem fonte livre).

## F1 — Motor (`packages/engine`)
- **Núcleo determinístico:** RNG xoshiro128**, datas inteiras, exp/log/pow próprios, hash canônico de estado; ESLint proíbe `Math.random`, `Date`, `Math.exp/log/pow/sin/cos`.
- **Partida:** simulador passo a passo por cadeia de posse com coordenadas; passes, dribles, desarmes, faltas, cartões, pênaltis, escanteios, impedimento, lesões, fadiga, substituições, mudança de tática ao vivo (comandos reproduzíveis por passo), prorrogação e disputa de pênaltis; ~2,7 ms/jogo.
- **Competições genéricas:** pontos corridos, grupos (inclusive cruzados), mata-mata ida/volta e jogo único, fontes entre fases e entre competições, melhores terceiros, desempates CBF.
- **Formatos 2026:** Séries A/B (playoff)/C/D (96 clubes, 16 grupos), Copa do Brasil (126), Libertadores e Sul-Americana (fases reais e transferências), Copa do Nordeste, Sul-Sudeste, Norte, Centro-Oeste → Copa Verde, Supercopa, Recopa, Copinha, Sub-20, 27 estaduais (formato configurável), Copa do Mundo 2026 (12 grupos + 16 avos), torneios continentais e eliminatórias.
- **Calendário:** datas FIFA com pausa dos clubes, janelas de transferência, conflitos de data com adiamento por prioridade.
- **Sistemas:** IA de escalação/tática, evolução por idade/potencial/CT/treino, lesões, finanças mensais (TV, patrocínio, sócios, bilheteria, folha, dívida, SAF, torcida organizada), obras de CT/estrutura, mercado completo (propostas, contrapropostas, empréstimo com opção, troca, multa, luvas, revenda, livres, renovações, recusa do jogador, IA × IA, clubes estrangeiros), scouting, base (peneiras, promoção), seleções (convocação de 26, liberação obrigatória, ranking FIFA), carreira (metas, demissão, propostas, imprensa), notícias, histórico, hall da fama, conquistas.
- **Turnos e comandos:** turno para no dia da partida humana (máx. 7 dias); comandos pré/pós-partida; todos validados no motor.
- **Testes (23):** RNG, datas, tabelas, desempates, determinismo da partida, comandos ao vivo reproduzíveis, restauração por snapshot JSON, regra de um humano por clube.

## F2 — Dados (`packages/data`, `scripts/`)
- Importador (`npm run import:data`): participantes de 2026 das páginas das competições, elencos (`Fs player`), seleções (`nat fs g player`), nascimento/posição/altura/pé/jogos pela seleção via Wikidata, cache HTTP local.
- **Saída validada com zod:** 1.131 clubes (230 brasileiros, 77 continentais, 824 de mercado), 15.891 jogadores, 23 estaduais, 40 rivalidades, 68 seleções, `meta.json` com fonte, licença e data de coleta.
- **Calibração:** overall por nível do clube × fama (sitelinks) × jogos pela seleção × idade; resultado coerente (craques ~86–88; Flamengo top-11 ~76, Mirassol ~59).
- Construtor do mundo (`construirMundo`): complementa elencos com jogadores `gerado`, salários/contratos estimados, folha calibrada à receita; suporta `overrides.json` do editor.
- **Assets:** escudo e rosto SVG procedurais por id; `npm run assets:local` baixa imagens reais para pasta ignorada pelo git.
- **Pendências conhecidas:** estaduais de AC, AP, DF, MT, MS, PI, RN, SE, TO sem fonte automática (completados com clubes do estado); Série D com 95/96 clubes.

## F3 — UI (`apps/web`, React + Vite + Tailwind + Zustand)
- Motor roda em **Web Worker**; saves comprimidos em IndexedDB (backup/importação de arquivo).
- Telas: início, novo jogo (clube + seleção, modo exclusivo), painel, elenco, ficha do jogador, tática (campo interativo, papéis, cobradores), **partida 2D em Canvas** (22 jogadores e bola coreografados, 1x/2x/4x, pausa, melhores momentos, narração pt-BR, substituições e tática ao vivo), pós-jogo (estatísticas, mapa de calor, mapa de passes, notas), replay, competições/tabelas/chaves, calendário, mercado (busca, shortlist, negociações, olheiros), base, clube/CT/finanças, seleção (convocação), carreira, notícias, história, editor de elencos, ajustes.
- Identidade "lousa tática" (verde-escuro, giz, amarelo-canário), mobile-first com barra inferior, 100% pt-BR.
- **Testado no navegador:** novo jogo → painel → avanço → jogo ao vivo → relatório, sem erros de console (capturas em `e2e/capturas`, ignoradas pelo git).

## F4 — Multiplayer (escrito, não implantado)
- `supabase/migrations/0001_prancheta.sql`: tabelas, RLS, RPCs (criar/entrar liga, enviar comando, marcar pronto com **maioria > 50% e trava**, forçar avanço, expulsar, modo, hashes de sincronização, restauração), realtime, bucket de snapshots.
- `supabase/functions/cadastro`: cria conta já confirmada.
- Cliente (`apps/web/src/liga`): sync com realtime, processamento de turnos oficiais, hash por turno e alerta de divergência, snapshots, chat, backup; telas de login, ligas, convite por link e sala (prontos, chat, admin).
- **Bloqueio:** a criação do projeto Supabase falhou — a conta atingiu o limite de **2 projetos gratuitos ativos**. Preciso que você pause/exclua um dos projetos inativos ("LOUVOR", "casamento" ou "TESTE CURSOR") ou autorize outro caminho.

## F5 — Em andamento
- Simulação de uma temporada real: tabelas plausíveis (Flamengo 74, Corinthians 71… rebaixados com ~31–33 pts), ~2,5 gols/jogo na Série A, artilheiro com 38 gols.
- Ajuste em curso: motor ainda favorece demais o time forte (Flamengo × Vasco ≈ 84% vitórias); calibração das táticas da IA.
- Build de produção do web gera (chunks lazy; JSON de jogadores só no worker).

## Falta fazer
1. Criar o backend Supabase (depende do limite de projetos) e aplicar migration + função; testar 2 usuários no navegador.
2. Fechar calibração do motor; rodar **20 temporadas** só com IA com dados reais e verificar economia (`npm run sim:20`).
3. README (setup, importação, editor, imagens reais), SPEC atualizado.
4. Testes E2E Playwright formais e testes dos dados.
5. Deploy na Vercel; checagens de acessibilidade/performance no celular.
6. Commit das fases F2–F5 (último commit: F1; todo o resto está sem commit).

## Comandos úteis
- `npm run import:data` · `npx tsx scripts/build-world.ts [dias]` · `npm run sim:20` · `npm run dev` · `npm test` · `npm run lint`
