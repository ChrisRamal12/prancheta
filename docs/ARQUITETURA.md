# Arquitetura — Prancheta

> Nome de trabalho do jogo: **Prancheta** (a prancheta tática do treinador).

## Visão geral

```
carreira/
├─ packages/engine   motor puro em TS (sem DOM, sem I/O): mundo, calendário, competições,
│                    partida, IA, mercado, base, finanças, seleções, carreira, notícias
├─ packages/data     schemas zod, JSONs de seed versionados, construtor do mundo inicial,
│                    gerador de jogadores, assets procedurais (escudo SVG / rosto)
├─ apps/web          React + Vite + Tailwind + Zustand; motor roda num Web Worker
├─ scripts/          importação (Wikipedia/Wikidata), download local de imagens,
│                    simulação de 20 temporadas
├─ supabase/         migrations SQL (tabelas, RLS, RPCs das regras de avanço)
└─ e2e/              Playwright
```

## Decisão central: simulação determinística em lockstep

O plano gratuito do Supabase limita Edge Functions a ~2 s de CPU por chamada — insuficiente para simular um dia inteiro do mundo (centenas de partidas, ~15 mil jogadores). Por isso:

1. **O estado do mundo nunca é calculado no servidor.** Ele é função pura de
   `(seed inicial, dados do seed, log ordenado de comandos humanos)`.
2. Todo cliente roda o mesmo motor determinístico e chega ao mesmo estado.
3. **O servidor (Postgres + RLS + RPCs) é a autoridade sobre:** quem está na liga,
   qual turno está aberto, quais comandos entraram em cada turno (ordem por `id`),
   prontos/maioria/trava/forçar do admin, unicidade de clube/seleção por humano, chat.
4. Comandos inválidos (ex.: proposta sem dinheiro) são rejeitados **pelo motor**, de forma
   idêntica em todos os clientes.
5. **Snapshots** comprimidos (gzip) vão para o Storage (rotação de 3 + 1 por temporada) para que
   clientes atrasados não precisem reprocessar tudo; cache local em IndexedDB.
6. Cada cliente publica o hash do estado após cada turno; divergência gera alerta de
   dessincronização e opção de ressincronizar a partir do snapshot.

### Regras de determinismo no motor (verificadas por lint)
- Proibido `Math.random`, `Date.now`, `new Date`, `Math.exp/log/pow/sin/cos/tan/atan2`
  (variam entre engines JS). Só aritmética IEEE básica, `Math.sqrt`, `floor`, `round`, `min`, `max`, `abs`.
- RNG próprio (xoshiro128**), com sub-streams derivados por chave (`rng.fork("match:123")`).
- Chaves de objetos sempre com prefixo não numérico (`p123`, `c_flamengo`) para preservar ordem.
- Sem `NaN`/`-0` no estado; datas são inteiros (dias desde 01/01/2026).

## Turnos (rodadas)

- O mundo avança em **turnos**. Um turno vai do "dia de parada" atual até o próximo dia de parada.
  Dia de parada = dia em que algum clube/seleção humano joga, ou marco de decisão
  (abertura/fechamento de janela, convocação, fim de temporada), com no máximo 7 dias por turno.
- Durante o turno aberto, cada humano pode: gerenciar (escalação, tática, mercado, base, CT,
  finanças, convocação) e **jogar ao vivo** a sua partida do dia (o motor é um *stepper*
  determinístico; pausas, mudanças táticas e substituições viram comandos com o minuto).
- Partidas humano × humano são resolvidas no avanço com as táticas e instruções pré-definidas
  (substituições automáticas da IA-assistente) e ficam disponíveis como replay.
- Quem não jogou ao vivo tem a partida simulada no avanço.
- **Avanço:** admin força a qualquer momento; automático quando prontos > 50% dos humanos ativos,
  exceto se o admin travou o avanço automático. Validado em RPC no Postgres.
- Ordem de processamento do dia: partidas → comandos de gestão do turno → eventos diários
  (lesões, treinos, finanças, mercado da IA, notícias).

Single-player usa exatamente o mesmo fluxo, com log de comandos local (IndexedDB).

## Motor de partida

Modelo de **cadeia de posse** com coordenadas: a cada ação (passe curto/longo, condução, drible,
cruzamento, finalização, desarme, falta, escanteio, etc.), o portador decide pela zona do campo,
atributos e instruções táticas; o desfecho sai da disputa atacante × defensor mais próximo.
Gera eventos `{t, tipo, time, jogador, x, y, alvo}` que o visualizador 2D (Canvas) usa para
coreografar 22 jogadores (âncoras da formação deslocadas pela fase/bola) e a bola.
O mesmo código serve para partidas rápidas da IA (sem guardar eventos) e para clubes e seleções.

## Dados

- Fonte principal: **Wikipedia em inglês** (seções *Current squad*, templates `{{Fs player}}`,
  `{{nat fs g player}}`; licença CC BY-SA, com atribuição) + **Wikidata** (CC0) para data de
  nascimento, pé preferido, altura e "fama" (número de sitelinks).
- Wikidata **não** serve para elencos atuais (vínculos sem data de término) — testado na F0.
- Valores de mercado, salários e contratos **não** têm fonte gratuita com termos que permitam uso;
  são estimados de forma determinística (idade, nível, fama, clube) e marcados `estimado: true`.
- Cada arquivo de seed registra `fonte`, `licenca` e `coletadoEm`.
- Clubes sem fonte de elenco recebem jogadores gerados (`gerado: true`).

## Assets

Todo clube/seleção/jogador tem `assetId`. O web tenta `/assets-local/{tipo}/{assetId}.(png|svg)`
(pasta ignorada pelo git, preenchida pelo script local opcional) e cai no gerador procedural
(escudo SVG e rosto por seed).

## Multiplayer (Supabase)

Tabelas: `profiles`, `leagues`, `league_members`, `turn_commands`, `turn_hashes`, `chat_messages`,
`snapshots` (metadados; blobs no Storage). RPCs `security definer`: `create_league`,
`join_league`, `claim_team`, `set_ready`, `admin_force_advance`, `admin_set_lock`, `admin_kick`,
`submit_command`, `post_hash`. Realtime em `leagues`, `league_members`, `chat_messages`.

## Visual

Identidade "prancheta tática": fundo lousa verde-escuro, traços de giz, acento amarelo-canário,
tipografia condensada para números/placares. Mobile-first, 100% pt-BR.
