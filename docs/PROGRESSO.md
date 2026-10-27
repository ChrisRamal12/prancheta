# Prancheta — Registro de progresso

Atualizado em 21/10/2026. Estado: **todas as fases concluídas — jogo no ar em https://pranchetafc.vercel.app (Vercel + Supabase).**

## Resumo por fase

| Fase | Status | Observação |
|------|--------|------------|
| F0 Planejamento | ✅ | SPEC.md (decisões D1–D15) e docs/ARQUITETURA.md; fontes de dados testadas |
| F1 Motor | ✅ | 27 testes Vitest (motor + dados) passando; lint/tsc OK |
| F2 Dados | ✅ | Importador Wikipedia/Wikidata rodou; 1.131 clubes, 15.891 jogadores reais |
| F3 UI single-player | ✅ | Fluxo testado no navegador (Playwright + capturas) |
| F4 Multiplayer | ✅ | Supabase `prancheta` (sa-east-1) com 5 migrations (a última trava o editor nas ligas) + função `cadastro`; E2E com 2 contas reais passa em produção |
| F5 Polimento | ✅ | Motor calibrado, 20 temporadas estáveis, E2E (solo, mobile, multiplayer), README, deploy |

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

## F4 — Multiplayer (no ar)
- Projeto Supabase **prancheta** (sa-east-1): `0001` tabelas/RLS/RPCs/realtime/bucket de snapshots; `0002` RPCs só para usuários autenticados (aviso do linter de segurança); `0003` código de convite com `gen_random_uuid` (no Supabase o pgcrypto fica no schema `extensions` e o `criar_liga` original falhava); `0004` `restaurar_liga` (comandos + membros do backup).
- Edge Function `cadastro` (conta já confirmada; o SMTP grátis tem limite baixo).
- Web: restauração de backup na tela de ligas; snapshots a cada 5 turnos (rotação de 3); correções de corrida ao sair da liga com upload em andamento; correção do chat (no Chromium recente `scrollIntoView` devolve Promise e o efeito do React quebrava a tela).
- E2E `e2e/multiplayer.spec.ts`: 2 contas, convite, clubes e seleções diferentes, 1/2 pronto não avança, 2/2 avança, trava, forçar avanço, chat, sem divergência de hash, backup → restauração. Passa local e em produção.

## F5 — Polimento
- **Motor de partida:** mando de campo reduzido (era ~+9 pontos de atributo efetivo) e custo defensivo real para mentalidade/linha/pressão altas (espaço nas costas, dribles e finalizações mais fáceis para o adversário). Flamengo × Vasco: 85% → 56% de vitórias em casa; ~2,3–2,4 gols/jogo no 1º ano.
- **Economia:** custos de estrutura/operação proporcionais à divisão; IA investe o excedente em obras e folha (orçamento usa a sobra de caixa em 2 anos); endividados apertam a folha; juros 0,4%/mês; recuperação judicial quando a dívida passa de 3× a receita; bichos/premiações ao elenco quando o caixa passa de 80% da receita anual.
- **Evolução:** realimentação suave (se a média do top-300 sobe acima da referência inicial, o crescimento dos jovens desacelera) — nível estável por décadas.
- **Simulação de 20 temporadas** (`npm run sim:20`, dados reais, ~13 min): sem erros e sem competições presas; ~30 mil jogadores estáveis; top-100 87–88; folha/receita da Série A 0,5–0,8; dívida média ~1 M.
- **Testes:** temporada completa 2026 com 2 humanos (clube + seleção) em lockstep; seeds (zod, consistência entre arquivos, calibração); E2E solo, mobile 390 px (sem rolagem horizontal, botões com nome acessível) e multiplayer.
- README com setup, importação, editor de elencos, imagens reais, Supabase e deploy. O `overrides.json` versionado do editor agora vale também nos mundos web.

## Rodada de melhorias (21/10/2026, tarde)
- **Visual "estádio à noite"** desenhado no Figma (arquivo "Prancheta — Redesign": variáveis de cor, componentes de botão/navegação/selo OVR/cartão, telas Painel desktop/mobile e Início) e aplicado no web.
- **Escudos e fotos reais** carregados do Wikimedia (só URLs no repositório).
- **Overall e posição**: posição do infobox, caps da seleção principal corrigidos (a Wikidata somava jogos de clube), popularidade por visualizações, curadoria do topo (Haaland/Mbappé 91, Yamal/Dembélé 90, Vini 89, Rashford 81…).
- **Seleção por convite**: ninguém escolhe seleção no início; federações convidam pelo desempenho no clube (aproveitamento, títulos, reputação), seleções fortes exigem mais.
- **Prêmios individuais**: Bola de Ouro, craque, artilheiro, rei das assistências, Luva de Ouro, revelação e seleção do campeonato (Brasileirão, Série B, Copa do Brasil, Libertadores, Sul-Americana, Copa do Mundo); aparecem na competição, na História e na ficha do jogador.
- **Estatísticas** por competição: artilharia, assistências, goleiros menos vazados, melhores notas.
- **Tabelas** abrem com a prévia de todas as minhas competições (posição e trecho da tabela, ou o confronto do mata-mata).
- **Tática**: ao clicar num jogador aparecem os melhores substitutos da mesma posição; formações salvas; recomendação da formação que mais rende com o elenco (a IA também passou a escolher assim).
- **Substituições ao vivo**: alerta de cansado/pendurado/mal no jogo, troca sugerida em um toque, reservas ordenados pela posição de quem sai.
- **Deploy**: deploy automático pela integração GitHub→Vercel a cada push na `main`. Os commits deste repositório usam o e-mail noreply do GitHub (`173162391+ChrisRamal12@users.noreply.github.com`, configurado só neste repositório); com o e-mail pessoal a Vercel bloqueava o deploy por não reconhecer o autor.

## Rodada de melhorias (21/10/2026, noite)
- **Mais clubes e jogadores estrangeiros**: o importador agora traz todos os clubes de 21 ligas (Premier League, Championship, La Liga, Serie A, Bundesliga, Ligue 1, Portugal, Holanda, Bélgica, Turquia, Escócia, Arábia Saudita, MLS, México, Argentina, Uruguai, Colômbia, Chile, Paraguai, Equador) com elenco completo — 1.196 clubes, 21.035 jogadores reais (eram 15.891), 472 clubes estrangeiros com 20+ jogadores reais.
- **Página inicial** com números do mundo, linha do tempo da temporada 2026, recursos e passo a passo da liga.
- **Recarregar a página** retoma o save/liga aberto na mesma tela.
- **Mensagem de avanço** correta ("Avançando N dias até o jogo" / "Avançando a semana").
- **Seções recolhíveis** (atributos, posições, personalidade, papéis, cobradores, finanças etc.), lembradas no navegador.
- **20 temporadas só com IA com a base ampliada** (`npm run sim:20`, ~19 min): sem erros e sem competições presas; ~31,6 mil jogadores ativos estáveis; top-100 86–88; caixa mediano da Série A entre R$ 162 mi e R$ 298 mi, dívida média ~R$ 1 mi, folha/receita da Série A 0,32–0,59; 2,3–2,7 gols por jogo; campeões variados.
- **Mercado** em lista com rosto, bandeira, selos (suspenso/emprestado/livre/à venda), interesse do jogador em vir para o seu clube, valor e overall; filtros extras num painel recolhível. Craques jovens de clubes de ponta no exterior recusam o futebol brasileiro.

## Fotos pela API-Football (21/10/2026)
- `npm run import:fotos` (chave em `scripts/.env`, ignorado pelo git): 89 times casados e 2.104 fotos no 1º dia (limite grátis de 100 requisições/dia). Cobertura de fotos: Série A 40% → 82%, Série B 18% → 63%, clubes continentais 16% → 51%; total 7.808 jogadores com foto. Rodar de novo nos próximos dias continua pelas Séries C/D e estrangeiros (o cache evita gastar a cota com o que já veio).
- **Cobertura em 22/10/2026** (jogadores do elenco com foto real, contando todos os inscritos): Série A 66% (613/924), Série B 56%, Série C 32%, Série D 17%, mercado estrangeiro 39%. Os 40%/82% acima contavam só os jogadores dos times já casados com a API. O restante depende da cota diária da API-Football (100 requisições/dia por conta; contas extras do mesmo computador foram suspensas pela API) — sem foto, o jogo desenha o rosto.
- Fotos com várias fontes (API-Football e Wikimedia): se uma não carregar na rede do jogador, o jogo tenta a outra e, por fim, o rosto gerado.
- Negociações com réguas de valor (sem digitar) e painel com atalhos clicáveis.

## Fluxo de jogo (21/10/2026)
- **Passando os dias**: ao avançar, uma tela mostra dia a dia o que aconteceu (meus jogos com placar, jogos no mundo, notícias e transferências), com barra de progresso e "pular".
- **Dia de jogo**: "Hoje tem jogo" com os dois times e a posição na tabela, formação e mentalidade escolhidas ali mesmo, e as opções *Jogar e assistir* (2D ao vivo), *Simular rápido* (popup com placar, gols e craque do jogo) e *Ver prévia* (força dos titulares, formação, forma recente, destaque e tabela).
- **Voltar** no cabeçalho de todas as telas do jogo e **Sair da carreira** no Painel, na barra lateral e no menu "Mais" (salva e volta ao início).
- Janelas (modais e a tela de dias) renderizadas no `body`, para não ficarem presas ao cabeçalho com desfoque.

## Overall da Série A pelo desempenho de 2026 (21/10/2026)
- `npm run import:desempenho` (`scripts/import/desempenho.ts`) reavalia os jogadores da Série A: papel no time (jogos como titular), gols e assistências, aproveitamento de defesas dos goleiros e posição do clube, com estatísticas da ESPN (temporada atual); nota média de 2024 da API-Football como histórico (`scripts/import/desempenho-apifootball.ts`; o plano gratuito só libera 2022–2024).
- Pesquisa editorial (convocação de set/2026, artilharia, notas Sofascore, melhores por posição) fixa o overall dos destaques; as fontes ficam no script.
- Piso de titular de Série A (63–66): os elencos dos clubes menores vinham subestimados (titulares com 48–60).
- O resultado fica em `packages/data/seeds/desempenho.json` e é reaplicado pelo enriquecimento; o relatório por clube (antes, depois e motivo) está em `docs/DESEMPENHO.md`.

## Temporada completa com 2 humanos (21/10/2026)
- `npm run temporada:humanos`: 2 treinadores (Flamengo + Brasil, Palmeiras + Argentina) jogam 2026 inteiro pelo caminho do multiplayer (`processarTurno` com os comandos de cada um: obra, peneira, ingresso, propostas, contrapropostas, contratos, recusas de venda). Resultado: as 45 competições de 2026 encerradas (27 estaduais, Séries, Copa do Brasil, Libertadores, Recopa, Copa do Mundo), 220 jogos dos times humanos, contratações concluídas, ninguém preso.
- **Bug corrigido** (achado por esse teste): a confiança da diretoria esperava ~100% de vitórias de um time grande contra um pequeno, então até o campeão brasileiro chegava a 0% e era demitido. Agora o esperado fica entre 15% e 82% e a confiança volta devagar ao neutro; os grandes bem-sucedidos ficam, quem vai mal ainda cai (~6–8 trocas de técnico por ano na Série A). O mesmo vale para as seleções.
- **Bug corrigido** (achado nas 20 temporadas com outra seed, `SEED=7 npm run sim:20`): um clube classificado para duas fases da Libertadores ficava nas duas listas; ao passar da fase prévia, sobrava uma vaga vazia nos grupos (31/32) e a competição só terminava encerrada à força na virada do ano. Agora cada clube entra numa só fase e a vaga é completada. O `sim:20` passou a acusar como "presa" qualquer competição ainda aberta em 31/12.
- **20 temporadas depois das correções** (seed padrão e seed 7): nenhuma competição presa, Libertadores com campeão todos os anos; ~32 mil jogadores ativos, top-100 86–88, caixa mediano da Série A R$ 197–407 mi, dívida média ~R$ 1 mi, folha/receita 0,25–0,66, 2,3–2,6 gols por jogo; campeões brasileiros variados (8–10 clubes diferentes em 20 anos).

- **Temporada completa no site publicado** (`URL=https://pranchetafc.vercel.app TEMPORADA=1 npx playwright test e2e/temporada-liga.spec.ts`): 2 contas novas criadas pelo cadastro, mesma liga por código de convite, Flamengo e Palmeiras, os dois marcando "Pronto" a cada turno. 100 turnos (8,6 min) de 01/01/2026 a 03/01/2027, os dois navegadores sempre no mesmo dia, sem alerta de divergência, e a temporada 2026 registrada igual na História dos dois.

## Lobby, senha e avanço automático (21/10/2026)
- **Lobby** na tela "Jogar com amigos": lista as ligas públicas (nome, admin, vagas, turno, data do jogo, agenda de avanço), busca, cadeado nas com senha. Senha errada é recusada no servidor; quem tem o código de convite entra sem senha.
- **Criar liga**: pública ou privada, senha opcional e número de vagas (2–12).
- **Painel do admin**: muda visibilidade, senha (trocar/remover) e vagas; **avanço automático** desligado, a cada 30 min / 1 h / 2 h / 3 h / 6 h / 12 h / 1 dia, ou em horários fixos (ex.: 13:00 e 14:00, horário de Brasília). Roda no servidor (`pg_cron`, a cada minuto), então avança mesmo com todo mundo offline; os navegadores alcançam os turnos quando abrem. Qualquer avanço (maioria, admin ou agenda) reinicia a contagem.
- Servidor: migração `0006_lobby_auto_avanco.sql` (`listar_lobby`, `entrar_liga_publica`, `configurar_liga`, `auto_avancar`); a senha fica só como hash bcrypt numa tabela sem leitura para ninguém.
- E2E `e2e/lobby.spec.ts`; o avanço agendado foi conferido no banco (turno 0 → 1 pelo agendador e próximo horário marcado).

- **20 temporadas no código final** (com lobby, proteção de cargo por aproveitamento e correção da Libertadores): nenhuma competição presa; ~32 mil jogadores; caixa mediano da Série A R$ 164–476 mi; dívida média ~R$ 1 mi; folha/receita 0,27–0,62; 2,3–2,7 gols por jogo; 11 campeões brasileiros diferentes em 20 anos.

## Admin geral (22/10/2026)
- Tela `/#/admin-geral` (botão "Admin geral" na tela de ligas, só para contas da tabela `super_admins`; a conta do dono já está lá).
- **Visão geral:** online agora (navegadores com a aba aberta nos últimos 2 min, com e sem conta), acessos por dia nos últimos 30 dias, contas, ligas online/offline (online = alguém com a liga aberta nos últimos 5 min).
- **Usuários:** nome, e-mail, IP, último acesso, quantas ligas; a ficha mostra as ligas (clube, seleção, data do mundo, turno, se é admin), os acessos recentes com IP e os aparelhos. **Redefinir senha** gera uma senha temporária para repassar.
- **Ligas:** todas, com filtro online/offline e busca; admin, convite, pública/senha, agenda de avanço, data do mundo, membros com clube/seleção e quem está online. **Apagar** qualquer liga (inclui os snapshots no Storage). Botão para apagar as contas criadas pelos testes automáticos.
- **Cada admin de liga apaga a própria liga** (painel da sala ou "Minhas ligas").
- Servidor: migração `0007_admin_geral.sql` (`ping` de presença a cada minuto, tabelas `presenca`/`acessos` sem leitura pública, RPCs `admin_*` que conferem o admin geral; presença com mais de 30 dias e acessos com mais de 180 dias são apagados todo dia) e função `admin` (apagar liga, senha temporária, limpar contas de teste) com a chave de serviço.
- **Carreiras solo:** ao salvar (no máximo a cada 5 min), o jogo manda um resumo pequeno — técnico, clube, divisão, seleção, data do mundo, reputação, jogos, aproveitamento, títulos, caixa — e o painel lista todas (com e-mail se a pessoa estiver logada, IP e se está jogando agora). O save continua só no aparelho. Migração `0008_carreiras_solo.sql`.
- E2E `e2e/admin.spec.ts` (a parte do admin geral roda com `ADMIN_EMAIL`/`ADMIN_SENHA` no ambiente).

## Partida, avanço, comparação e campinho (22/10/2026)
- **Substituições ao vivo:** escolher quem sai e quem entra marca a troca na hora ("▼ sai → ▲ entra"), com o contador de trocas restantes já descontado; cada troca pode ser desfeita, e "Desistir das trocas" / "Confirmar" decidem tudo de uma vez.
- **Intervalo:** a partida ao vivo para no fim do 1º tempo com placar e estatísticas; dá para mexer em trocas/tática e "Começar o 2º tempo".
- **Avanço no solo:** depois da partida (ao vivo ou simulada) o jogo para no dia seguinte; o cabeçalho tem "+1 dia" e "Próxima partida" (emenda semanas até o jogo, parando antes em janelas, convocações etc.). Nas ligas o avanço continua o combinado pela liga.
- **Comparar jogadores** (ficha de qualquer jogador → "⇆ Comparar"): até 4 lado a lado, overall na posição escolhida, atributos com o melhor de cada linha destacado, valor, salário, contrato, potencial e temporada; jogadores de outros clubes aparecem como os olheiros os enxergam (faixas). Já abre com os melhores do meu elenco na posição.
- **Campinho da tática** mostra o desenho "com a bola" / "sem a bola": lateral de apoio sobe ao meio, ponta invertido fecha, falso 9 recua, box-to-box/meia atacante avançam; mentalidade, linha e largura também movem o time (com animação). Na partida 2D os papéis agora mudam o posicionamento com a bola (a IA usa o papel padrão, então a calibração ficou idêntica).

- **Cartão do dia** no painel (lugar do "próximo jogo" quando não é dia de jogo): data grande, e conforme o dia — o jogo de ontem com placar e vitória/empate/derrota (rever partida, tabela), a manchete do dia (sua ou uma grande transferência) ou o treino do dia (pelo treino coletivo do clube; recuperação depois de jogo) — e "Próximo jogo em N dias". Setas ‹ agora › folheiam a agenda (dias passados e futuros) e o contador mostra jogos disputados/total da temporada.
- **Passar os dias no próprio cartão:** "Próxima partida" anda um dia por vez até o jogo (com "Parar"), parando antes na abertura/fechamento da janela, convite de emprego ou proposta de SAF; "+1 dia" anda um. A janela "Passando os dias" saiu.

- **Descanso mínimo de 3 dias** entre jogos do mesmo time (clubes e seleções): quando dois jogos ficam perto demais, cede o de menor prioridade e vai para a primeira data em que os dois times estão livres; o mais importante tira os menores do caminho (antes a Copa do Brasil escorregava até o Natal). Só se um jogo não couber antes do fim da temporada aceita 2 dias — nunca em dias seguidos. Conferido numa temporada com dados reais: 0 de 6.667 intervalos abaixo de 3 dias e todas as competições encerradas.
- **Súmula** (pós-jogo e popup do "simular rápido"): gols (com assistência), cartões e lesões embaixo do time de cada um.
- **Notas no estilo Sofascore:** o motor conta, por jogador, gols, assistências, chutes e chutes no alvo, passes certos/errados/longos, divididas ganhas/perdidas, bolas recuperadas, bloqueios, afastamentos, defesas (e xG defendido), pênaltis, faltas, cartões e gols sofridos; a nota (3–10, base 6,4) sai desses números com retorno decrescente e o resultado pesa. Em 300 jogos: mediana 6,5, 90% até 7,6, notas 9+ em menos de 1%, craque nunca do time derrotado. A tela de notas separa mandante e visitante e mostra os números de cada jogador. Calibração dos jogos inalterada (3,27 gols/jogo).
- Ligas: o carregamento diz "Passando os dias…" (com "x de y" quando há vários turnos para alcançar).

- **Novidades no jogo:** tela de changelog (início e menu do jogo) com as atualizações de 21 e 22/10; quem ainda não viu a última recebe uma faixa "Atualização: …" no início e no painel.

- **Olheiros (23/10/2026):** conhecimento base 55% para jogadores do mesmo país (62% na mesma divisão) e 10% para os de fora; "Pedir observação" (comando `observar`) entrega o relatório em 3 dias (mesmo país) ou 7 (de fora) e revela 62/72/82/92/100% conforme as estrelas do departamento (nível do CT ÷ 2); até 2 + 2×estrelas observações ao mesmo tempo; notícia quando chega. Sem relatório, atributos e overall aparecem como "?"; o centro da estimativa também erra (o meio da faixa não entrega o valor real) e "Por posição" usa a estimativa.
- **Potencial:** sempre visível até 23 anos; filtro e ordenação usam o meio da faixa estimada.
- **Tática ao vivo:** a escolha (pressão, linha, ritmo, mentalidade, formação) aparece marcada na hora.

- **Desempenho (23/10/2026)**, medido no site publicado simulando celular intermediário (CPU 4× mais lenta, 4G) com `PERF=1 LENTO=1 URL=… npx playwright test e2e/desempenho.spec.ts`:
  - pacote inicial 158 → 84 KB (brotli): supabase-js e zod saíram dele (telemetria carrega o supabase depois da tela; escudos/rostos importam só `@prancheta/data/assets`), menu do jogo e novo jogo sob demanda;
  - primeiro desenho 1,9 → 0,9 s: tela de abertura no HTML e fontes do Google sem bloquear;
  - "Novo jogo solo" 6,7 → 3,5 s: a tela inicial monta o mundo de 2026 em segundo plano (`preaquecer` no worker); com mais tempo na tela inicial fica quase instantâneo;
  - jogadores.json no navegador em colunas: 4,2 → 2,6 MB descompactado (603 → 538 KB brotli), mundo idêntico (hash conferido).

## Conferência com a SPEC (§2–§15)

| Seção | Situação |
|---|---|
| §2 Stack | TS, React + Vite, Tailwind, Zustand; Supabase (Postgres, Auth, Realtime, Edge Function `cadastro`); motor TS determinístico (Vitest); partida 2D em Canvas; Playwright; Vercel. |
| §3 Início | Mundo em 01/01/2026, calendário 2026 completo, elencos atuais com data de coleta no JSON. |
| §4 Competições | Séries A–D, **27 estaduais** (AP, MS, RN e TO completados por `scripts/import/estaduais-complemento.ts`, elencos gerados e marcados), Copa do Brasil, Libertadores, Sul-Americana, Nordeste, Verde, Supercopa, **Recopa** (Flamengo × Lanús), Copinha, Sub-20. **19 ligas estrangeiras jogáveis** (358 clubes, `seeds/ligas.json`): calendário fora das datas FIFA, técnico pode assumir clube de fora, atleta transferido joga a liga, acesso/rebaixamento Premier League ↔ Championship, vagas CONMEBOL pela tabela da liga. |
| §5 Seleções | 48 da Copa + CONMEBOL, ranking dinâmico, Copa 2026, datas FIFA, convocação de 26 com liberação. **Desvio pedido pelo usuário:** o técnico não escolhe seleção no início; recebe convite pelo desempenho. |
| §6 Multiplayer | Convite por link, maioria, trava, forçar avanço, expulsar, backup/restauração, chat, ranking (E2E com 2 treinadores passando). **Desvio pedido pelo usuário:** editor de elencos travado nas ligas (também no servidor, migração 0005). |
| §7–§11 | Carreira, imprensa, notícias, hall da fama, prêmios individuais; elenco/tática completos; partida 2D com velocidades, pausa e pós-jogo; mercado completo com IA negociando; base, CT e finanças (SAF, organizada). |
| §12 Dados | 21 mil jogadores reais (Wikipedia/Wikidata) validados por zod; C/D completadas com gerados; imagens só por URL/pasta local ignorada. |
| §15 Conclusão | Deploy no ar (Vercel + Supabase), temporada 2026 completa com 2 contas reais no site publicado (`e2e/temporada-liga.spec.ts`) e com 2 humanos no motor (`npm run temporada:humanos`), 20 temporadas só com IA sem erros e economia estável, build, lint, Vitest e E2E (solo + multiplayer) passando, README atualizado. |

## 27/10/2026
- **Partida:** cada decisão do atleta ao vivo ganha avaliação (ótima/boa/arriscada/ruim, chance de cada opção, desfecho e efeito na nota) e a lista "Suas decisões" no fim; mudanças táticas mostram gols/finalizações/xG desde a mudança.
- **Ligas estrangeiras jogáveis** (ver §4 acima); validado no navegador com o Liverpool e numa simulação até 2027.
- **Escudos da API-Football** (`npm run import:escudos`): 927 clubes com logo padronizado, Wikimedia como reserva; o componente tenta API → Wikimedia → procedural. As imagens da API passam pelo próprio domínio (`/img/af`, rewrite do `vercel.json`), então carregam mesmo onde o DNS não resolve `media.api-sports.io`. `scripts/import/placeholders-apifootball.ts` tirou 3 escudos e 616 fotos que eram o aviso genérico "image not available".
- **Atleta no exterior:** teste do motor (`packages/data/test/atleta-exterior.test.ts`) e E2E no navegador (`e2e/atleta-exterior.spec.ts`, save gerado por `scripts/save-atleta-exterior.ts`): vendido ao General Caballero, joga a liga paraguaia e o jogo entra na ficha. Passa local e em produção, junto com `solo.spec.ts` e `atleta.spec.ts`.
- Vitest: 41/41 sem erros (testes longos devolvem o controle ao runner). Tela inicial explica que o save fica no navegador e como levar com backup.
- Publicado em https://pranchetafc.vercel.app (deploy automático pelo push na `main`).

## 27/10/2026 (noite) — jogabilidade no estilo dos jogos de técnico no navegador
- **Visual "noite neon"** (roxo-noite, violeta neon, verde-limão, Barlow Condensed): tokens em `index.css`, tela inicial com hero, menu em caixa alta, logo e ícones recoloridos (`npm run icones`).
- **Rendimento do dia** (`fatorRendimento`/`rendimentoAt`, mesmos pesos da partida): coluna "Rend." no elenco e rendimento na posição no campinho da tática.
- **Verba de contratação** (`verbaTransferencias`): base separada no planejamento da temporada (maior entre o orçamento e metade do caixa) × confiança da diretoria (60% = 1×, 100% = 1,4×) + metade das vendas − gasto; nunca acima do caixa; só para o técnico humano.
- **Prévia do elenco** ao escolher o clube (novo jogo e liga).
- **Ranking por jogo** (`career/ranking.ts` + migração `0010`): vitória 3, empate 1, zebra, goleada, continental, títulos; recortes semana/temporada/carreira; a tela cai no ranking por reputação sem a migração.
- **Save na conta** (`liga/nuvem.ts` + migração `0011`): uma carreira por conta no bucket privado `saves`; sincroniza no máximo a cada 15 min e ao sair da aba; outro aparelho baixa e continua.
- **X1 online** (`match/x1.ts`, `liga/x1.ts`, `telas/X1.tsx`): sala por código, broadcast do Supabase Realtime (nada gravado no banco), lockstep por trechos de 30 passos com 1 trecho de atraso nos comandos; teste do motor com canal que perde/duplica/embaralha mensagens e E2E com dois navegadores.
- Validação do SQL das migrações 0010/0011 com PGlite (Postgres em WASM), incluindo RLS.

## Como jogar com os amigos
1. Acesse https://pranchetafc.vercel.app → **Jogar com amigos** → crie a conta.
2. **Nova liga** → escolha o clube → na sala, copie o link de convite e mande aos amigos (seleções chegam por convite durante o jogo).
3. Cada um entra pelo link, cria a conta e escolhe um clube livre. Marquem **Pronto**: com mais da metade pronta o turno avança; o admin pode travar/forçar.

## Comandos úteis
- `npm run import:data` · `npx tsx scripts/build-world.ts [dias]` · `npm run sim:20` · `npx tsx scripts/calib-jogo.ts` · `npx tsx scripts/econ.ts` · `npm run dev` · `npm test` · `npm run test:e2e` · `npm run lint`
