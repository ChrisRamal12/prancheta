/**
 * Changelog do jogo (tela "Novidades"). A primeira entrada é a mais recente: ao publicar uma atualização,
 * acrescente uma entrada no topo com um `id` novo — quem ainda não viu recebe o aviso uma vez.
 */
export interface Atualizacao {
  id: string;
  data: string;
  titulo: string;
  itens: { area: string; texto: string }[];
}

export const NOVIDADES: Atualizacao[] = [
  {
    id: '2026-11-12a',
    data: '12/11/2026',
    titulo: 'Leilão: escolha a formação e mais estabilidade',
    itens: [
      { area: 'Formação', texto: 'Durante o leilão, escolha a formação do seu time acima do campinho: ela muda quantos goleiros, defensores, meias e atacantes você precisa (no 3-5-2 são 5 na defesa e 2 no ataque, no 4-4-2 são 4 no ataque). Só aparecem as formações em que cabem os jogadores que você já comprou, e o time já sai escalado nela.' },
      { area: 'Leilão online', texto: 'Corrigidas as travadas com vários amigos na sala: o aviso de "muita gente mexendo", os lances que não entravam e o jogador que passava sozinho em todos os lotes. A tela também ficou mais leve no celular.' },
    ],
  },
  {
    id: '2026-11-11a',
    data: '11/11/2026',
    titulo: 'Leilão com som e relógio novo',
    itens: [
      { area: 'Relógio', texto: 'Cada lote tem 10 segundos e o relógio não para quando alguém dá lance. Só um lance nos 3 últimos segundos dá mais 3 segundos, para quem chegou em cima da hora.' },
      { area: 'Sons', texto: 'O leilão agora tem som: o tique do relógio (mais agudo nos 3 últimos segundos), um alerta quando outro técnico dá lance, o seu lance e o martelo do vendido. O botão 🔊 ao lado do saldo liga e desliga.' },
      { area: 'Fotos', texto: 'Mais fotos reais de jogadores brasileiros.' },
    ],
  },
  {
    id: '2026-11-10a',
    data: '10/11/2026',
    titulo: 'Novo modo: Leilão, com até 16 técnicos',
    itens: [
      { area: 'Leilão', texto: 'Cada técnico começa com R$ 100 e os jogadores vão a leilão um de cada vez. Cada lance dá mais 10 segundos e quem der o maior lance leva. Cada um fecha um time de 11 (1 goleiro, 4 defensores, 3 meias e 3 atacantes), e o que sobrar não vale nada.' },
      { area: 'Modos', texto: 'Brasileirão, só com jogadores das Séries A e B, ou Mundo, com os melhores jogadores do planeta.' },
      { area: 'Salas', texto: 'Ao criar a sala, escolha: pública (aparece na lista de salas abertas, e qualquer um entra) ou só com o link. Dá para compartilhar pelo celular ou pelo WhatsApp, e o dono pode mudar isso na sala de espera.' },
      { area: 'Tela inicial', texto: 'A tela inicial agora destaca o Leilão, com um exemplo ao vivo, e agrupa os modos de jogo: com a galera, ao vivo, ou sozinho.' },
      { area: 'Sala', texto: 'Crie a sala, mande o link no grupo e jogue com até 16 técnicos, cada um no seu aparelho. Faltou gente? Complete com bots ou treine sozinho, sem internet.' },
      { area: 'Campeonato', texto: 'Com os elencos fechados, a sala disputa mata-mata, pontos corridos ou os dois. Antes de cada rodada dá para mudar a formação e a postura, e dá para assistir ao seu jogo ao vivo.' },
      { area: 'Rostos', texto: 'Mais jogadores do futebol brasileiro ganharam foto.' },
    ],
  },
  {
    id: '2026-10-30c',
    data: '30/10/2026',
    titulo: 'Leilão de livres, jogador que vira técnico e mais decisões em campo',
    itens: [
      { area: 'Mercado', texto: 'Leilão de jogadores livres: quando dois técnicos da liga correm atrás do mesmo livre, o acordo fica aberto até o dia seguinte e leva quem fizer o maior pacote (salário do contrato inteiro mais luvas). Quem perde é avisado.' },
      { area: 'Jogador', texto: 'Depois de se aposentar, seu jogador pode virar técnico: com a fama e o auge da carreira você escolhe um clube do seu nível e segue na carreira de treinador, com elenco, mercado, vestiário e coletivas.' },
      { area: 'Jogador', texto: 'Novo controle "Decisões em campo" (Normal, Ativo ou Intenso): no Intenso a bola chega em você e o jogo pede até 26 decisões de lance por partida, em vez de 9.' },
    ],
  },
  {
    id: '2026-10-30b',
    data: '30/10/2026',
    titulo: 'Liga entre amigos mais divertida e mais dilemas para o jogador',
    itens: [
      { area: 'Liga', texto: 'Novo botão "📲 Convidar amigos": abre o compartilhamento do celular (ou o WhatsApp) com o link da liga e o código.' },
      { area: 'Liga', texto: 'Confronto direto entre amigos: quando dois treinadores da liga se enfrentam, o retrospecto de vitórias, empates e gols fica na sala da liga, junto com os jogos recentes dos clubes de vocês.' },
      { area: 'Jogador', texto: 'Oito dilemas novos na carreira de jogador: capa de revista, mentoria a um garoto da base, polêmica com o árbitro, rumor do exterior, torcida na saída do CT, comercial de TV, pênaltis e apoio a um colega lesionado. Cada escolha muda moral, fama e a confiança do técnico.' },
    ],
  },
  {
    id: '2026-10-30a',
    data: '30/10/2026',
    titulo: 'Jornal com imagens, menu arrastável e jogo com som de estádio',
    itens: [
      { area: 'Jornal', texto: 'As notícias agora têm imagem: foto do jogador e escudo do clube na manchete e nos cartões, com uma ilustração por editoria quando não há foto.' },
      { area: 'Menu', texto: 'No celular, o menu de baixo se arrasta com o dedo e mostra todas as telas (Base, Jornal, Calendário…), não só as cinco primeiras.' },
      { area: 'Partida', texto: 'Narração enxuta, no estilo melhores momentos: só gols, chances claras, cartões, pênaltis, trocas e os apitos. Chega de falta comum e passe de lado.' },
      { area: 'Som', texto: 'O narrador grita o gol (🎙 liga e desliga), a torcida puxa o "olê, olê" depois do gol e cada clube tem a sua marcha na saída de bola.' },
    ],
  },
  {
    id: '2026-10-29b',
    data: '29/10/2026',
    titulo: 'Ranking e apoio em destaque, e duas correções',
    itens: [
      { area: 'Ranking', texto: 'O ranking ganhou pódio para os 3 primeiros, uma página própria (🏆 Ranking, no topo da tela inicial e no menu do jogo) e a explicação de como se pontua e do que fazer se a sua carreira não aparecer.' },
      { area: 'Pontos', texto: 'Corrigido: os jogos da carreira só chegavam ao ranking depois de uns 5 minutos de jogo. Agora entram a cada salvamento (a cada dia avançado ou partida jogada).' },
      { area: 'Nuvem', texto: 'Corrigido o erro "mime type application/octet-stream is not supported" ao salvar a carreira na conta (☁).' },
      { area: 'Apoie', texto: 'O convite para apoiar ficou maior e logo abaixo do destaque da tela inicial, já com os valores, e o menu do jogo destaca o botão "Apoie o jogo".' },
    ],
  },
  {
    id: '2026-10-29a',
    data: '29/10/2026',
    titulo: 'Fale com a gente e valores do apoio',
    itens: [
      { area: 'Chat', texto: 'Agora dá para falar direto com a gente: dúvida, problema, sugestão ou comprovante de apoio. É só abrir "Fale com a gente" no menu ou na tela inicial (precisa de conta grátis). A resposta chega na mesma conversa, com um aviso 💬 quando houver novidade.' },
      { area: 'Apoio', texto: 'A página "Apoie o jogo" mostra os valores logo no topo: R$ 10 por 1 mês, R$ 25 por 3 meses e R$ 80 por 12 meses. Pix abaixo de R$ 10 conta como doação, mas não libera o modo Apoiador.' },
      { area: 'Passo a passo', texto: 'Ao pagar, escreva o e-mail da sua conta na mensagem do Pix e mande o comprovante pelo chat: a conversa já vai com o seu e-mail e o apoio é liberado em até 24 horas.' },
    ],
  },
  {
    id: '2026-10-28c',
    data: '28/10/2026',
    titulo: 'Coletivas de verdade e o Jornal da Prancheta',
    itens: [
      { area: 'Coletiva', texto: 'Depois dos jogos, a coletiva tem 2 ou 3 perguntas sobre o que aconteceu: goleada, clássico, o destaque e o pior em campo, expulsão, fase boa ou ruim, diretoria, organizada, mercado e até provocação do rival. São 3 ou 4 respostas, do discurso de manual à resposta que vira meme.' },
      { area: 'Impacto', texto: 'Cada resposta mostra na hora a reação da sala e o que mudou: elenco, torcida, diretoria, imprensa, reputação e a moral do jogador citado. Dá para rever as respostas anteriores com o impacto de cada uma.' },
      { area: 'Manchetes', texto: 'As respostas mais fortes viram manchete no jornal.' },
      { area: 'Jornal', texto: 'As notícias viraram o Jornal da Prancheta: manchete do dia, editorias e a aba "Resenha e polêmicas", com as fofocas dos jogadores e técnicos (GPS que leva ao CT do rival, chuteira cor-de-rosa, diretoria que garante o técnico "até o próximo jogo", pedido de música no Fantástico…). É tudo ficção e sempre no tom de resenha.' },
    ],
  },
  {
    id: '2026-10-28b',
    data: '28/10/2026',
    titulo: 'Vestiário, apoiadores e mais rostos',
    itens: [
      { area: 'Preleção', texto: 'No dia do jogo você fala com o elenco antes de a bola rolar: motivar, tranquilizar ou cobrar. O efeito depende do momento (favorito ou azarão, jogo grande, elenco abalado, último resultado) e mexe na moral, que pesa no rendimento em campo.' },
      { area: 'Conversas', texto: 'Na ficha de cada jogador do seu elenco há o cartão "Conversar": elogiar, cobrar ou prometer mais minutos. A promessa acalma o insatisfeito, mas ele espera jogar 3 vezes em 35 dias; se não cumprir, ele se diz enganado e o vestiário sente.' },
      { area: 'Apoie o jogo', texto: 'A Prancheta é independente e roda em servidores pagos. No modo grátis a carreira vai até 3 temporadas e cabe 1 carreira por aparelho; apoiadores ajudam a pagar a infraestrutura e jogam sem limites. Veja em "Apoie o jogo".' },
      { area: 'Rostos', texto: 'Mais 600 jogadores ganharam foto.' },
    ],
  },
  {
    id: '2026-10-28a',
    data: '28/10/2026',
    titulo: 'X1 Draft: contra o computador, mais rápido e com ajuste final',
    itens: [
      { area: 'Contra a IA', texto: 'Agora dá para fazer o draft sozinho contra o computador, em três níveis (Fácil, Normal e Difícil), sem precisar de amigo nem de internet. O computador escolhe as cartas dele e comanda o time na partida.' },
      { area: 'Mais rápido', texto: 'O draft tem 11 titulares e 2 reservas, com 15 segundos por escolha. A animação completa do pacote fica para o primeiro pacote e para os pacotes especiais (com Lenda); nos outros as cartas aparecem na hora.' },
      { area: 'Ajuste final', texto: 'Com os times fechados, cada técnico tem 45 segundos para trocar titulares e reservas de lugar antes do apito. O número de cada jogador mostra quanto ele rende naquela vaga, e quem está fora de posição aparece marcado.' },
    ],
  },
  {
    id: '2026-10-27c',
    data: '27/10/2026',
    titulo: 'X1 online, ranking por jogo e carreira na sua conta',
    itens: [
      { area: 'X1 online', texto: 'Novo modo na página inicial: crie uma sala, mande o código para um amigo e enfrentem-se ao vivo, cada um no seu aparelho. Escolham entre Clube (cada um com um clube real) ou Draft Mundial e Draft Brasileirão: vocês abrem pacotes de figurinhas e escolhem um jogador de cada vez até fechar 11 titulares e 3 reservas. Durante o jogo dá para mexer no time; empate vai para os pênaltis.' },
      { area: 'Ranking', texto: 'Agora cada jogo do seu clube vale pontos: vitória 3, empate 1, com bônus por vencer time mais forte, goleada, jogo de Libertadores/Sul-Americana e títulos. O ranking tem as abas Semana, Temporada e Carreira.' },
      { area: 'Conta', texto: 'Com uma conta, sua carreira fica salva nela (toque em ☁ no save) e continua em qualquer aparelho: no outro celular ou computador, é só entrar e tocar em "Baixar e continuar".' },
      { area: 'Verba', texto: 'Contratações saem da verba que a diretoria libera, não do caixa inteiro. Ela é definida no começo da temporada, cresce com a confiança da diretoria em você e com metade do que você vende. Aparece no topo da tela e em Clube → Finanças.' },
      { area: 'Rendimento', texto: 'O elenco ganhou a coluna "Rend.": quanto cada jogador rende hoje, descontando cansaço, moral e forma. Na tática, o número em cada jogador já é o rendimento dele naquela posição.' },
      { area: 'Novo jogo', texto: 'Ao escolher o clube, aparece o elenco dele antes de você assumir: destaques, média do time titular, idade média, folha e promessas.' },
      { area: 'Visual', texto: 'O jogo ganhou cara nova: noite roxa, neon e verde-limão.' },
    ],
  },
  {
    id: '2026-10-27b',
    data: '27/10/2026',
    titulo: 'Ranking de técnicos',
    itens: [
      { area: 'Ranking', texto: 'A página inicial agora tem o ranking dos técnicos: a melhor carreira de cada um, pela reputação (títulos e aproveitamento desempatam). Mostra o top 10 e abre até o top 50.' },
      { area: 'Conta', texto: 'Para aparecer com o seu nome, crie uma conta grátis (é a mesma das ligas com amigos). Sem conta, o ranking mostra em que lugar a sua carreira ficaria. Suas carreiras neste navegador passam a contar assim que você entra.' },
    ],
  },
  {
    id: '2026-10-27a',
    data: '27/10/2026',
    titulo: 'Ligas estrangeiras jogáveis e retorno das suas decisões',
    itens: [
      { area: 'Exterior', texto: '19 ligas de fora agora têm calendário completo: Premier League, Championship, LaLiga, Serie A, Bundesliga, Ligue 1, Liga Portugal, Eredivisie, Argentina, Uruguai, Colômbia, México, Arábia Saudita e outras. Na aba "Exterior" do novo jogo você pode treinar qualquer um desses clubes.' },
      { area: 'Carreira de jogador', texto: 'Quem se transfere para o exterior passa a jogar a liga do novo clube de verdade, com rodadas e tabela, e não fica mais parado sem jogos.' },
      { area: 'Acesso e descenso', texto: 'Na Inglaterra, os 3 últimos da Premier League caem para a Championship e os 3 primeiros da Championship sobem, no fim de cada temporada.' },
      { area: 'Libertadores', texto: 'As vagas dos clubes sul-americanos de fora do Brasil saem da classificação da liga deles.' },
      { area: 'Ao vivo', texto: 'Cada decisão do seu jogador em campo ganha um cartão: se foi a melhor opção, boa, arriscada ou ruim, por quê, e no que deu (gol, chance, perda da bola). No fim do jogo aparece a lista "Suas decisões".' },
      { area: 'Mudanças táticas', texto: 'Depois de uma substituição ou mudança de tática, o painel mostra o efeito dela: gols, finalizações e xG desde a mudança e a nota de quem entrou.' },
    ],
  },
  {
    id: '2026-10-24g',
    data: '24/10/2026',
    titulo: 'Carreira de jogador: pênaltis, metas e evolução',
    itens: [
      { area: 'Pênalti', texto: 'Se o seu jogador for o cobrador, o jogo ao vivo para e você escolhe o canto: esquerdo, meio ou direito. O goleiro também escolhe; acertar o lado dele é sofrer, deslocar é gol quase certo.' },
      { area: 'Ao vivo', texto: 'Durante a partida aparece a sua nota em tempo real, seus gols e assistências.' },
      { area: 'Pós-jogo', texto: 'Depois de cada jogo, o painel mostra a sua nota, os minutos, quanto a confiança do técnico mudou e o que ele achou da sua atuação.' },
      { area: 'Metas', texto: 'No começo de cada temporada o técnico passa 3 metas (jogos, gols/assistências ou jogos sem sofrer gol, nota média). Cada meta cumprida paga bônus do clube e aumenta a confiança dele.' },
      { area: 'Evolução', texto: 'A ficha do jogador ganhou o gráfico do overall mês a mês.' },
      { area: 'Começo', texto: 'Todo mundo começa com overall 58, em qualquer clube (no modo raiz, 49). E o potencial não aparece mais: até onde o seu jogador chega, só jogando para descobrir.' },
    ],
  },
  {
    id: '2026-10-24f',
    data: '24/10/2026',
    titulo: 'Comunidade no WhatsApp',
    itens: [
      { area: 'Comunidade', texto: 'O Prancheta agora tem comunidade oficial no WhatsApp: ache gente para a sua liga, troque dicas de tática, mostre seus títulos e mande sugestões direto para quem faz o jogo. O botão verde está na tela inicial, no menu e no painel.' },
    ],
  },
  {
    id: '2026-10-24e',
    data: '24/10/2026',
    titulo: 'Atacar e defender de verdade',
    itens: [
      { area: 'Tática', texto: 'Com a bola = atacando, sem a bola = defendendo. Quem fica no campo de ataque na hora de defender deixa o time mais aberto: com 4 atacantes lá na frente você faz mais gols, mas sofre bem mais. Se mandar eles recuarem para defender, o time se protege, mas eles cansam muito mais (correm o campo todo) e chegam atrasados no contra-ataque.' },
      { area: 'Mando de campo', texto: 'O fator casa foi calibrado pelo Brasileirão real: o mandante vence perto de metade dos jogos.' },
    ],
  },
  {
    id: '2026-10-24d',
    data: '24/10/2026',
    titulo: 'Disputa mais justa e cansaço de verdade',
    itens: [
      { area: 'Placar', texto: 'Menos goleadas absurdas: quem abre dois gols de vantagem passa a administrar o jogo, o goleiro fraco não vira peneira e a forma do dia oscila menos. No Brasileirão simulado ficam ~2,3 gols por jogo e cerca de 1 em cada 4 termina empatado, como na vida real.' },
      { area: 'Tática', texto: 'Empilhar atacantes não é mais fórmula mágica: com 5 atacantes, menos de 3 defensores ou jogadores amontoados no mesmo lugar, o time abre buracos atrás e a área fica congestionada. Ninguém mais fica plantado na pequena área: as posições livres vão até a altura do centroavante e quem se adianta demais cai no impedimento.' },
      { area: 'Cansaço', texto: 'Os jogadores cansam de verdade: 90 minutos deixam o atleta em ~74% e ele volta a ~93% em 3 dias. A idade pesa: depois dos 30 o fôlego acaba antes e a recuperação é mais lenta; até os 23 sobra gás. A Tática mostra a energia de cada titular no campinho e avisa quem está cansado: hora de rodar o elenco.' },
    ],
  },
  {
    id: '2026-10-24c',
    data: '24/10/2026',
    titulo: 'Tática de arrastar e jogadores mais vivos',
    itens: [
      { area: 'Tática', texto: 'Arraste cada jogador para onde quiser no campinho, como no Football Manager, em dois desenhos: com a bola (a função muda pela zona: lateral que sobe vira ponta, volante adiantado vira meia) e sem a bola (onde cada um se posiciona para defender). Quem está fora de posição fica marcado em laranja, com o overall que perde. Dá para voltar ao desenho da formação com um toque.' },
      { area: 'Partida', texto: 'Os jogadores se mexem de verdade: quem marca sai para pressionar a bola, atacantes e pontas atacam o espaço, laterais apoiam e o time desliza para o lado da bola. Em 2x e 4x eles também correm mais rápido.' },
      { area: 'Narração', texto: 'Menos linhas por minuto: o chute e o desfecho saem numa frase só ("bate cruzado… pra fora!") e os lances menores aparecem no máximo uma vez por minuto.' },
    ],
  },
  {
    id: '2026-10-24b',
    data: '24/10/2026',
    titulo: 'Partida com cara de estádio',
    itens: [
      { area: 'Gol', texto: 'Câmera lenta no chute que vira gol, letreiro com o autor, o minuto e como saiu (de cabeça, de falta, de pênalti, golaço de fora da área), confete nas cores do time, rede balançando e o time inteiro comemorando na bandeirinha.' },
      { area: 'Narração', texto: 'O narrador agora acompanha o jogo: abre o placar, empata, vira, amplia, hat-trick, acréscimos, defesaças, chances perdidas e comentários sobre o momento da partida.' },
      { area: 'Campo', texto: 'Gramado novo com faixas de corte, meia-lua, marca do pênalti, escanteios e redes, jogadores com sombra e faixa da camisa, e rastro da bola nos chutes e cruzamentos.' },
      { area: 'Som', texto: 'Torcida, explosão no gol, "uuuh" nas chances e apito do árbitro. Botão 🔊 para ligar ou desligar.' },
    ],
  },
  {
    id: '2026-10-24a',
    data: '24/10/2026',
    titulo: 'Carreira de jogador: decisões em campo e vida fora dele',
    itens: [
      { area: 'Em campo', texto: 'Assistindo ao vivo, quando a bola chega em você num lance importante o jogo para: chutar, passar, driblar, lançar ou cruzar. Quem decide bem joga com mais concentração naquele lance.' },
      { area: 'Modo raiz', texto: 'Comece num clube sorteado da Série D com overall 49 e suba do jeito mais difícil.' },
      { area: 'Biotipo', texto: 'A altura muda os atributos: alto cabeceia e protege melhor (zagueiro, centroavante, goleiro); baixo é mais ágil e driblador (pontas e meias). A criação mostra as melhores posições para você.' },
      { area: 'Rosto', texto: 'Monte o rosto do seu jogador: pele, cabelo, cor, barba e expressão.' },
      { area: 'Vida', texto: 'Salário líquido todo mês, extrato, compras (carro, apartamento, mansão, academia em casa) e equipe pessoal com efeito real: personal, nutricionista, fisioterapeuta, psicólogo, assessor e empresário.' },
      { area: 'Escolhas', texto: 'Festa na véspera, repórter perguntando do banco, treino extra, família, investimento, patrocínio… cada escolha mexe na moral, na confiança do técnico, na fama ou no bolso.' },
    ],
  },
  {
    id: '2026-10-23e',
    data: '23/10/2026',
    titulo: 'Carreira de jogador (beta)',
    itens: [
      { area: 'Novo modo', texto: 'Crie seu jogador de 16 a 19 anos (posição, pé, altura, ponto forte) e escolha o clube onde assina o primeiro contrato. Está na tela inicial, em "Carreira de jogador".' },
      { area: 'Técnico', texto: 'Quem escala é o técnico da IA: jogar bem aumenta a confiança dele e vale a vaga de titular. Dá para conversar com ele: pedir chances, perguntar o que melhorar, pedir empréstimo ou para ser negociado.' },
      { area: 'Evolução', texto: 'Escolha o foco e a intensidade do treino. A evolução sai todo mês e cresce mais rápido com minutos e boas notas.' },
      { area: 'Mercado', texto: 'Clubes fazem propostas de compra e de empréstimo na janela; a decisão final é sua. O clube também propõe renovação, e você aceita, pede mais ou recusa.' },
      { area: 'Partidas', texto: 'Assista aos jogos com o seu jogador marcado em campo e destacado na narração. Estreia, primeiro gol, convocação e títulos viram conquistas.' },
    ],
  },
  {
    id: '2026-10-23d',
    data: '23/10/2026',
    titulo: 'Seu progresso sempre salvo',
    itens: [
      { area: 'Salvamento', texto: 'O jogo já salvava sozinho a cada dia e a cada partida. Agora o topo da tela mostra "💾 Salvo" (toque para salvar na hora) e avisa se o navegador não deixar salvar.' },
      { area: 'Início', texto: 'Botão "Continuar carreira" em destaque no topo da tela inicial, com o time e a data do seu último jogo.' },
      { area: 'Dica', texto: 'Se abriu pelo Instagram, toque em ⋯ e "Abrir no navegador": o navegador do Instagram pode apagar o jogo salvo ao fechar.' },
    ],
  },
  {
    id: '2026-10-23c',
    data: '23/10/2026',
    titulo: 'Prancheta no Instagram',
    itens: [
      { area: 'Comunidade', texto: 'Siga @fcprancheta no Instagram para novidades, dicas e os bastidores do jogo. O link fica na tela inicial e no menu.' },
    ],
  },
  {
    id: '2026-10-23b',
    data: '23/10/2026',
    titulo: 'Site mais rápido',
    itens: [
      { area: 'Desempenho', texto: 'A tela de abertura aparece na hora e o site baixa metade do código para abrir.' },
      { area: 'Desempenho', texto: 'Enquanto você está na tela inicial, o jogo já prepara o mundo de 2026: "Novo jogo solo" abre bem mais rápido, principalmente no celular.' },
      { area: 'Desempenho', texto: 'Os dados dos jogadores ficaram mais leves de baixar e de abrir.' },
    ],
  },
  {
    id: '2026-10-23a',
    data: '23/10/2026',
    titulo: 'Olheiros e potencial',
    itens: [
      { area: 'Olheiros', texto: 'Jogadores do seu país aparecem com atributos aproximados (faixa curta); de fora, quase nada. Na ficha do jogador, "Pedir observação": o relatório chega em 3 dias (mesmo país) ou 7 (de fora).' },
      { area: 'Olheiros', texto: 'O que a observação revela depende das estrelas do departamento de scouting (CT): com 3 estrelas uma faixa estreita, com 5 estrelas tudo exato.' },
      { area: 'Potencial', texto: 'Todo jogador de até 23 anos mostra o potencial (faixa mais precisa quanto mais você conhece). O filtro e a ordem por potencial ficaram corretos.' },
      { area: 'Partida', texto: 'Na partida ao vivo, mudar pressão, linha, ritmo e mentalidade aparece marcado na hora.' },
    ],
  },
  {
    id: '2026-10-22c',
    data: '22/10/2026',
    titulo: 'Logo nova',
    itens: [
      { area: 'Visual', texto: 'O Prancheta ganhou logo: uma prancheta de técnico com o pregador amarelo, o meio-campo e uma jogada desenhada. Aparece no início, no menu, na aba do navegador e no ícone do app no celular.' },
      { area: 'Dica', texto: 'Se você instalou o jogo na tela do celular e o ícone antigo continuar, remova e adicione de novo.' },
    ],
  },
  {
    id: '2026-10-22b',
    data: '22/10/2026',
    titulo: 'Calendário, súmula e notas',
    itens: [
      { area: 'Calendário', texto: 'Nenhum time joga com menos de 3 dias de intervalo. Quando dois jogos ficam perto demais, o menos importante é adiado (o estadual cede para a Libertadores). Só se não couber antes do fim da temporada aceita 2 dias — nunca em dias seguidos.' },
      { area: 'Súmula', texto: 'Gols (com assistência), cartões e lesões aparecem embaixo do time de cada jogador, na partida e no resultado do "Simular rápido".' },
      { area: 'Notas', texto: 'Notas no estilo Sofascore: gols, assistências, chutes no alvo, passes certos e errados, divididas, bloqueios, defesas, cartões e o resultado do jogo. Quem perde dificilmente vira o craque do jogo.' },
      { area: 'Notas', texto: 'As notas aparecem separadas por time, com os números de cada jogador.' },
      { area: 'Ligas', texto: 'O carregamento agora diz "Passando os dias…".' },
    ],
  },
  {
    id: '2026-10-22a',
    data: '22/10/2026',
    titulo: 'Cartão do dia e partida ao vivo',
    itens: [
      { area: 'Painel', texto: 'Cartão do dia: o jogo de ontem com o placar, o treino do dia ou a manchete, e quantos dias faltam para a próxima partida. As setas ‹ agora › folheiam a agenda.' },
      { area: 'Avanço', texto: '"+1 dia" e "Próxima partida": os dias passam no próprio cartão até o jogo, com botão para parar. Para sozinho na janela de transferências, em convites de emprego e propostas de SAF. Depois de cada partida o jogo para no dia seguinte.' },
      { area: 'Partida', texto: 'Intervalo: o jogo ao vivo para no fim do 1º tempo, com placar e estatísticas, para mexer no time.' },
      { area: 'Partida', texto: 'Substituições: a troca aparece na hora (sai ▼ / entra ▲), dá para desfazer cada uma ou desistir de todas antes de confirmar.' },
      { area: 'Jogadores', texto: 'Comparar jogadores: na ficha de qualquer jogador, "⇆ Comparar" mostra até 4 lado a lado (overall na posição, atributos, valor, contrato e temporada).' },
      { area: 'Tática', texto: 'O campinho mostra o time "com a bola" e "sem a bola": lateral de apoio sobe, ponta invertido fecha, falso 9 recua, e mentalidade, linha e largura também mexem nas posições.' },
      { area: 'Tática', texto: 'Ao tocar numa posição, as opções vêm do elenco inteiro (os titulares também — tocar troca os dois de lugar).' },
    ],
  },
  {
    id: '2026-10-21',
    data: '21/10/2026',
    titulo: 'Ligas abertas, admin e mais fotos',
    itens: [
      { area: 'Ligas', texto: 'Lobby com as ligas públicas; ligas podem ter senha e limite de vagas.' },
      { area: 'Ligas', texto: 'Avanço automático pelo admin: a cada 30 min, 1 h, 2 h… ou em horários fixos (ex.: 13:00 e 14:00), mesmo com todo mundo offline.' },
      { area: 'Ligas', texto: 'O admin da liga pode apagar a própria liga.' },
      { area: 'Fotos', texto: 'Mais fotos reais de jogadores, principalmente nas Séries C e D.' },
      { area: 'Carreira', texto: 'A diretoria não demite mais treinador que está ganhando; quem vai mal continua correndo risco.' },
      { area: 'Competições', texto: 'Os 27 estaduais e a Recopa; correção na Libertadores que às vezes deixava a fase de grupos sem um time.' },
    ],
  },
];

const CHAVE = 'prancheta:novidades-vistas';

export function ultimaVista(): string | null {
  try {
    return localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

export function marcarVistas(): void {
  try {
    localStorage.setItem(CHAVE, NOVIDADES[0].id);
  } catch {
    /* armazenamento indisponível */
  }
}

/** Há atualização que este navegador ainda não viu? */
export function temNovidade(): boolean {
  return ultimaVista() !== NOVIDADES[0].id;
}
