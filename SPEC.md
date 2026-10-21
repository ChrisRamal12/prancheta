# SPEC — Jogo web de carreira de treinador (futebol brasileiro)

## 1. Objetivo
Jogo web multiplayer assíncrono de "modo carreira treinador" do futebol brasileiro: a agilidade do Brasfoot com a profundidade do Football Manager. Uso PRIVADO entre amigos (até ~8 humanos). Cada humano comanda um clube e, opcionalmente, uma seleção, no mesmo mundo, contra a IA. Sem monetização.

## 2. Stack (pode propor ajuste justificado)
- TypeScript, React + Vite, Tailwind, Zustand.
- Supabase free tier (Postgres, Auth, Realtime, Edge Functions).
- Motor de simulação em pacote TS puro, determinístico por seed, testável com Vitest.
- Partida 2D em Canvas/PixiJS.
- E2E com Playwright.
- Deploy na Vercel (hobby). Tudo dentro de limites de plano gratuito.

## 3. Ponto de partida
O mundo começa em JANEIRO DE 2026, com o calendário completo de 2026 rodando do zero (estaduais em janeiro, Copa do Mundo em junho/julho etc.), mas usando elencos, contratos, idades e valores ATUAIS (buscados na internet na hora da importação, com a data da coleta registrada no JSON). Divisões, clubes e participantes de copas conforme a temporada 2026.

## 4. Mundo e competições
- Séries A, B, C e D (acesso/rebaixamento), os 27 Estaduais (formato configurável por federação), Copa do Brasil, Libertadores, Sul-Americana, Copa do Nordeste, Copa Verde, Supercopa, Recopa, Copinha e Brasileiro Sub-20.
- Calendário realista com datas, rodadas, janelas de transferência e conflito de datas.
- Clubes reais com escudo, estádio, torcida, reputação, finanças, rivalidades e clássicos (peso extra em moral, público e receita).
- Ligas estrangeiras SÓ como mercado: pool global de jogadores gringos (América do Sul, Portugal, Europa etc.), com simulação simplificada de evolução e contratos, sem jogar partidas dessas ligas.

## 5. Seleções
- Seleções masculinas principais: as 48 da Copa do Mundo 2026 e todas as da CONMEBOL, com ranking FIFA dinâmico. Nações sem dados suficientes: completar com jogadores gerados, marcados como tal.
- Competições: Copa do Mundo 2026 (jun/jul, dentro do calendário do mundo), datas FIFA com amistosos e eliminatórias do ciclo seguinte, torneios continentais em formato simplificado.
- Cada técnico humano pode assumir UMA seleção (cada seleção só pode ter um humano; as demais ficam com a IA). Por padrão acumula com o clube; o admin pode configurar modo exclusivo (clube OU seleção).
- Convocação: lista de 26, liberação obrigatória dos clubes (inclusive de clubes de outros humanos) nas datas FIFA, cortes, lesões, fadiga, minutos jogados, moral e entrosamento. O calendário de clubes pausa nas datas FIFA.
- Carreira: convites de seleções por reputação, metas da federação, risco de demissão.

## 6. Multiplayer
- Cada humano escolhe um clube (e opcionalmente uma seleção); a IA controla o resto.
- Avanço de rodada: o admin da liga pode forçar o avanço; também avança automaticamente quando a MAIORIA dos humanos clicar em "pronto"; o admin pode travar o avanço automático. Regras validadas no servidor.
- Convite por link, chat da liga, aviso de "dia de rodada", ranking de treinadores, troféus e conquistas, histórico do mundo.
- Painel de admin: criar/gerenciar mundo, modo clube+seleção ou exclusivo, expulsar jogadores, backup/restauração, editor de elencos e clubes.

## 7. Carreira do treinador
Reputação, histórico, propostas de outros clubes e seleções, metas da diretoria, risco de demissão, imprensa e entrevistas, relacionamento com elenco/diretoria/torcida, notícias dinâmicas, hall da fama e artilheiros de todos os tempos.

## 8. Elenco e tática
- Jogadores: atributos por posição, pé, personalidade, moral, forma, fadiga, lesões, cartões/suspensões, contrato, potencial oculto, evolução por idade/treino. Treinos coletivos e individuais.
- Táticas: formações, mentalidade, linha de defesa, pressão, ritmo, largura, bola parada, papéis e instruções individuais, cobradores, capitão. Mudanças e substituições ao vivo.

## 9. Partida
Motor de eventos determinístico + visualização 2D bem trabalhada: campo visto de cima, 22 jogadores e bola em movimento coreografado pelos eventos, velocidades 1x/2x/4x, pausa para alterar tática, modo melhores momentos, narração lance a lance. Pós-jogo: estatísticas, mapa de calor, mapa de passes, notas dos jogadores. Mesmo motor para clubes e seleções.

## 10. Mercado
Janelas, propostas e contrapropostas, empréstimo com opção de compra, troca, multa rescisória, luvas, salário, percentual de venda, jogador livre, empresários, recusa do jogador, renovações, inscrição em competições continentais, scouting (rede de olheiros, shortlist, relatórios). A IA negocia entre si.

## 11. Base, CT e finanças
- Base: Sub-15/17/20, peneiras, promessas com potencial oculto, promoção ao profissional, venda de base.
- CT/estrutura: níveis de CT, departamento médico, scouting, base e estádio, com custo e efeito mensurável na simulação.
- Finanças: folha, bilheteria, sócio-torcedor, TV, premiações, vendas, dívidas, fair-play simples, modo SAF/clube-empresa, influência de torcida organizada.

## 12. Dados e assets
- Jogadores e clubes reais (nomes reais mantidos), em JSON versionado com validação de schema (zod), gerados por scripts de importação a partir de fontes/APIs gratuitas, buscando dados atualizados.
- Séries A/B com elencos reais; C/D com elenco real onde houver fonte, complementado por jogadores gerados e marcados como tal; editor de elencos no jogo para correção manual.
- Atributos calibrados de forma coerente com a reputação real.
- Pipeline de assets desacoplado: clubes, seleções e jogadores referenciam assets por ID. Fallback procedural (escudo SVG e avatar de rosto gerados por seed). Script LOCAL opcional para baixar escudos e fotos reais para uma pasta ignorada pelo git; as imagens reais NÃO entram no repositório.
- Respeitar os termos de uso de cada fonte de dados; registrar a fonte e a data de cada importação.

## 13. Extras desejados
Rivalidades e clássicos com peso especial, notícias dinâmicas, hall da fama, ranking de treinadores entre amigos com troféus e conquistas, convite por link, notificação de "dia de rodada", modo SAF, torcida organizada.

## 14. Fases (validar cada uma antes da próxima)
- F0 Planejamento: arquitetura, modelo de dados, teste de viabilidade das fontes de dados, perguntas em aberto. SEM código do jogo.
- F1 Motor: calendário (clubes + datas FIFA), competições, simulação, evolução, lesões, finanças, com testes.
- F2 Dados: seeds BR + gringos + seleções, pipeline de assets, editor de elencos.
- F3 UI single-player: escolha de clube/seleção, elenco, tática, partida 2D, tabelas, mercado, base, CT, finanças, convocação.
- F4 Multiplayer: auth, mundos compartilhados, regras de avanço, liberação de convocados entre humanos, realtime, chat, admin.
- F5 Polimento: balanceamento (simular 20 temporadas só com IA, verificando economia e estabilidade), performance, mobile, acessibilidade, deploy.

## 15. Condição de conclusão do projeto
Deploy funcional no qual 2+ usuários criam contas, entram na mesma liga, assumem clubes (e seleções) diferentes e jogam uma temporada completa a partir de janeiro de 2026 (estadual, Brasileiro, copas e Copa do Mundo) com mercado, base, CT, finanças, convocações e partidas 2D funcionando, e as regras de avanço (admin e maioria) operando. Simulação de 20 temporadas só com IA roda sem erros e com economia estável. Build, lint e testes passam. README explica setup, importação de dados, editor de elencos e como plugar escudos e fotos reais.

---

## 16. Decisões tomadas na F0 (registro)

Detalhes técnicos em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

| # | Tema | Decisão | Motivo |
|---|------|---------|--------|
| D1 | Onde roda a simulação | Lockstep determinístico no cliente (Web Worker); servidor guarda turnos, comandos, regras e snapshots | Edge Functions free (~2 s CPU) não simulam um dia do mundo |
| D2 | Renderização da partida | Canvas 2D puro (sem PixiJS) | 23 sprites não justificam ~400 KB de bundle; Canvas está previsto na stack |
| D3 | Fonte de elencos | Wikipedia EN (CC BY-SA) + Wikidata (CC0) | Únicas fontes gratuitas com termos que permitem reuso; Wikidata sozinha tem vínculos desatualizados |
| D4 | Contratos/salários/valores | Estimados deterministicamente e marcados `estimado` | Sem fonte gratuita licenciada (Transfermarkt proíbe raspagem) |
| D5 | Calibração de atributos | Nível do clube/liga + fama (sitelinks Wikidata) + jogos pela seleção + idade/posição | Proxy objetivo e reproduzível da reputação real |
| D6 | Temporada 2026 | Formatos reais 2026: A (20, 4 caem), B (20; 1º-2º sobem, playoff 3×6/4×5), C (20; 4 sobem, 2 caem; 24 clubes a partir de 2027), D (96; 16 grupos de 6; 6 sobem), Copa do Brasil (126, 1ª–4ª fase jogo único, final única), Libertadores/Sul-Americana com fases reais, Copa do Nordeste (20), Copa Sul-Sudeste (12), Copa Norte + Copa Centro-Oeste → Copa Verde (final), Supercopa (1/fev), Recopa, Copinha (128), Brasileiro Sub-20 | Fidelidade ao calendário 2026 |
| D7 | Temporadas seguintes | Mesmos formatos, com tamanhos estáveis (C com 24 a partir de 2027) e participantes por classificação esportiva | Previsibilidade e estabilidade |
| D8 | Estaduais | 27 estaduais com formato configurável por federação em JSON (tipos: pontos corridos + mata-mata, grupos + mata-mata) dentro de 11 datas (11/jan–8/mar) | Regra CBF 2026 |
| D9 | Seleções | 48 da Copa 2026 + resto da CONMEBOL + ~20 seleções relevantes extras (para eliminatórias com sentido) | Eliminatórias de 2030 precisam de eliminados |
| D10 | Mata-mata da Copa 2026 | 32-avos com 12 1º, 12 2º e 8 melhores 3º; alocação dos 3º por regra determinística simplificada (evita mesmo grupo) | A tabela oficial tem 495 combinações |
| D11 | Copinha/Sub-20 | Disputadas com as equipes sub-20 (base) dos clubes; participantes reais de 2026 quando o clube existe no mundo, completados por reputação | Muitos participantes da Copinha não existem em nenhuma outra competição |
| D12 | Clubes estrangeiros | Clubes da Libertadores/Sul-Americana 2026 são jogáveis só nessas copas; demais clubes estrangeiros só como mercado | "Ligas estrangeiras só como mercado" |
| D13 | Datas FIFA 2026 | 23–31/mar, 1–9/jun, 21–29/set, 5–13/out, 9–17/nov; Copa 11/jun–19/jul. Calendário de clubes pausa nesses períodos | Spec §5 |
| D14 | Avanço | Turno = até o próximo dia com partida humana ou marco (máx. 7 dias); maioria estrita (> 50%) dos humanos ativos | Spec §6 |
| D16 | Snapshots | A cada 5 turnos, rotação de 3 arquivos no Storage | Estado comprimido tem alguns MB; poupa banda/armazenamento gratuitos |
| D15 | Nome/identidade | "Prancheta", visual de lousa tática, verde-escuro + giz + amarelo-canário | Identidade própria |

## 17. Plano de execução por fases (detalhado)

- **F0** ✅ arquitetura, decisões, viabilidade das fontes (Wikipedia/Wikidata testadas).
- **F1 Motor** ✅ (`packages/engine`): datas/RNG/hash; tipos do mundo; calendário 2026 + gerador de anos seguintes; competições (pontos corridos, grupos, mata-mata ida/volta, jogo único, pênaltis, playoffs, cruzamento entre grupos); motor de partida stepper; IA de escalação/tática/substituição; evolução/treino/lesões/cartões; finanças mensais; mercado (propostas, contrapropostas, empréstimos, multa, livres, renovações, IA × IA); base/peneiras; CT; seleções (convocação 26, liberação, ranking FIFA, Copa, eliminatórias, continentais); carreira do treinador; notícias; histórico/hall da fama; comandos humanos; turnos. Testes Vitest.
- **F2 Dados** ✅ (`packages/data`, `scripts/`): schemas zod; importador Wikipedia/Wikidata; seeds de clubes BR, estrangeiros, seleções; geração de jogadores faltantes; construtor do mundo; escudos/rostos procedurais; script local de imagens reais.
- **F3 UI single-player** ✅ (`apps/web`): todas as telas, partida 2D, editor de elencos, saves locais.
- **F4 Multiplayer** ✅: Supabase (migrations/RLS/RPCs), auth, ligas, convite por link, prontos/maioria/trava/forçar, chat, realtime, admin, backup/restauração.
- **F5 Polimento** ✅: simulação de 20 temporadas (economia estável), performance, mobile, acessibilidade, E2E Playwright, deploy Vercel + Supabase.
