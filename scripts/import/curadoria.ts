/**
 * Curadoria editorial de overall/posição para a elite mundial e os destaques do futebol brasileiro.
 * Fontes automáticas (sitelinks, visualizações) não separam bem um craque de um jogador apenas famoso
 * (ex.: Rashford × Vini Jr), então o topo é fixado aqui, numa escala tipo "FC" (referência: out/2026).
 * Ajuste à vontade: rode `npm run import:enriquecer` depois (ou use o editor de elencos no jogo).
 *
 * Formato: [nome (apelido ou nome completo), overall, posição?, clube (id, para desambiguar)?]
 */
import type { JogadorSeed } from '../../packages/data/src/schema';

type Pos = JogadorSeed['pos'];
type Item = [string, number, Pos?, string?];

export const CURADORIA: Item[] = [
  // ── elite mundial ──
  ['Kylian Mbappé', 91, 'ATA'], ['Erling Haaland', 91, 'ATA'], ['Lamine Yamal', 90, 'PD'], ['Ousmane Dembélé', 90, 'PD'],
  ['Vinícius Júnior', 89, 'PE'], ['Mohamed Salah', 89, 'PD'], ['Harry Kane', 89, 'ATA'], ['Jude Bellingham', 89, 'MEI'],
  ['Rodri', 89, 'VOL'], ['Pedri', 89, 'MC'], ['Alisson Becker', 89, 'GOL'], ['Thibaut Courtois', 89, 'GOL'],
  ['Raphinha', 88, 'PE'], ['Bukayo Saka', 88, 'PD'], ['Jamal Musiala', 88, 'MEI'], ['Florian Wirtz', 88, 'MEI'],
  ['Federico Valverde', 88, 'MC'], ['Vitinha', 88, 'MC'], ['Achraf Hakimi', 88, 'LD'], ['Virgil van Dijk', 88, 'ZAG'],
  ['Lautaro Martínez', 88, 'ATA'], ['Gianluigi Donnarumma', 88, 'GOL'], ['Martin Ødegaard', 87, 'MEI'], ['Declan Rice', 87, 'VOL'],
  ['Moisés Caicedo', 87, 'VOL'], ['William Saliba', 87, 'ZAG', 'arsenal'], ['Gabriel Magalhães', 87, 'ZAG'], ['Alessandro Bastoni', 87, 'ZAG'],
  ['Joshua Kimmich', 87, 'VOL'], ['Cole Palmer', 87, 'MEI'], ['Khvicha Kvaratskhelia', 87, 'PE'], ['Michael Olise', 87, 'PD'],
  ['Alexander Isak', 87, 'ATA'], ['Julián Alvarez', 87, 'ATA'], ['David Raya', 87, 'GOL'], ['Jan Oblak', 87, 'GOL'],
  ['Rúben Dias', 87, 'ZAG'], ['Nuno Mendes', 86, 'LE'], ['João Neves', 86, 'MC'], ['Bruno Guimarães', 86, 'MC'],
  ['Bruno Fernandes', 86, 'MEI'], ['Kevin De Bruyne', 86, 'MEI'], ['Antonio Rüdiger', 86, 'ZAG'], ['Marquinhos', 86, 'ZAG'],
  ['Nico Williams', 86, 'PE'], ['Robert Lewandowski', 86, 'ATA'], ['Viktor Gyökeres', 86, 'ATA'], ['Ederson', 86, 'GOL'],
  ['Joško Gvardiol', 86, 'ZAG'], ['Alexis Mac Allister', 86, 'MC'], ['Victor Osimhen', 86, 'ATA'], ['Trent Alexander-Arnold', 85, 'LD'],
  ['Enzo Fernández', 85, 'MC'], ['Frenkie de Jong', 85, 'MC'], ['Jules Koundé', 85, 'LD'], ['Aurélien Tchouaméni', 85, 'VOL'],
  ['Éder Militão', 85, 'ZAG'], ['Rodrygo', 85, 'PD'], ['Rafael Leão', 85, 'PE'], ['Son Heung-min', 85, 'PE'],
  ['Antoine Griezmann', 85, 'ATA'], ['Marc-André ter Stegen', 85, 'GOL'], ['Désiré Doué', 85, 'PD'], ['Mike Maignan', 86, 'GOL'],
  ['Pau Cubarsí', 84, 'ZAG'], ['Ronald Araújo', 84, 'ZAG'], ['Eduardo Camavinga', 84, 'MC'], ['Dani Olmo', 84, 'MEI'],
  ['Bradley Barcola', 84, 'PE'], ['Gabriel Martinelli', 84, 'PE'], ['Dani Carvajal', 84, 'LD'], ['Hakan Çalhanoğlu', 85, 'VOL'],
  ['Nicolò Barella', 86, 'MC'], ['Bernardo Silva', 85, 'MC'], ['Phil Foden', 85, 'MEI'], ['Kai Havertz', 83, 'ATA'],
  ['Marcus Thuram', 84, 'ATA'], ['Ollie Watkins', 83, 'ATA'], ['Morgan Gibbs-White', 82, 'MEI'], ['Douglas Luiz', 80, 'VOL'],
  ['Marcus Rashford', 81, 'PE'], ['Mason Mount', 79, 'MEI'], ['Luke Shaw', 78, 'LE'], ['Harry Maguire', 78, 'ZAG'],
  ['Lisandro Martínez', 82, 'ZAG'], ['Danny Welbeck', 76, 'ATA'], ['Ainsley Maitland-Niles', 72, 'LD'], ['Ross Barkley', 75, 'MC'],
  ['Jack Grealish', 80, 'PE'], ['Harvey Elliott', 78, 'MEI'], ['Ben Chilwell', 76, 'LE'],
  ['Joe Gomez', 79, 'ZAG'], ['Gabriel Jesus', 80, 'ATA'], ['Richarlison', 79, 'ATA'], ['Endrick', 79, 'ATA'],
  ['João Pedro', 83, 'ATA'], ['Matheus Cunha', 84, 'ATA'], ['Lucas Paquetá', 83, 'MEI'],
  ['Casemiro', 80, 'VOL'], ['Estêvão', 82, 'PD'], ['Gabriel Martinelli', 84, 'PE'], ['Andrey Santos', 80, 'MC'],
  ['Neymar', 80, 'MEI', 'santos'], ['Bento', 80, 'GOL'], ['Igor Jesus', 79, 'ATA'], ['Wesley', 79, 'LD'],
  ['Leonardo Balerdi', 81, 'ZAG'], ['Ángel Di María', 78, 'PD'], ['Paulo Dybala', 82, 'MEI'],
  ['Luis Díaz', 86, 'PE'], ['James Rodríguez', 78, 'MEI'], ['Darwin Núñez', 81, 'ATA'], ['Ronald Araújo', 84, 'ZAG'],
  ['Luis Suárez', 78, 'ATA'], ['Emiliano Martínez', 86, 'GOL'], ['Rodrigo De Paul', 83, 'MC'],
  // ── Brasileirão (destaques) ──
  ['Giorgian de Arrascaeta', 83, 'MEI', 'flamengo'], ['Pedro', 81, 'ATA', 'flamengo'], ['Bruno Henrique', 77, 'PE', 'flamengo'],
  ['Saúl Ñíguez', 79, 'MC', 'flamengo'], ['Jorginho', 79, 'VOL', 'flamengo'], ['Danilo', 78, 'ZAG', 'flamengo'], ['Agustín Rossi', 79, 'GOL', 'flamengo'],
  ['Erick Pulgar', 77, 'VOL', 'flamengo'], ['Gonzalo Plata', 78, 'PD', 'flamengo'], ['Samuel Lino', 78, 'PE', 'flamengo'], ['Jorge Carrascal', 78, 'MEI', 'flamengo'],
  ['Nicolás de la Cruz', 79, 'MC', 'flamengo'], ['Alex Sandro', 77, 'LE', 'flamengo'], ['Ayrton Lucas', 76, 'LE', 'flamengo'], ['Emerson Royal', 76, 'LD', 'flamengo'],
  ['Guillermo Varela', 76, 'LD', 'flamengo'], ['Léo Ortiz', 78, 'ZAG', 'flamengo'], ['Léo Pereira', 78, 'ZAG', 'flamengo'], ['Luiz Araújo', 76, 'PD', 'flamengo'],
  ['Vitor Roque', 79, 'ATA', 'palmeiras'], ['José Manuel López', 78, 'ATA', 'palmeiras'], ['Andreas Pereira', 79, 'MC', 'palmeiras'], ['Raphael Veiga', 78, 'MEI'],
  ['Gustavo Gómez', 79, 'ZAG', 'palmeiras'], ['Weverton', 78, 'GOL', 'gremio'], ['Carlos Miguel', 77, 'GOL', 'palmeiras'], ['Joaquín Piquerez', 79, 'LE', 'palmeiras'],
  ['Facundo Torres', 78, 'PD'], ['Jhon Arias', 81, 'PD', 'palmeiras'], ['Mauricio', 77, 'MEI', 'palmeiras'], ['Ramón Sosa', 76, 'PE', 'palmeiras'],
  ['Felipe Anderson', 76, 'PD', 'palmeiras'], ['Agustín Giay', 76, 'LD', 'palmeiras'], ['Bruno Fuchs', 76, 'ZAG', 'palmeiras'], ['Marlon Freitas', 77, 'VOL', 'palmeiras'],
  ['Memphis Depay', 80, 'ATA', 'corinthians'], ['Rodrigo Garro', 79, 'MEI', 'corinthians'], ['Yuri Alberto', 77, 'ATA', 'corinthians'], ['Hugo Souza', 77, 'GOL', 'corinthians'],
  ['Matheuzinho', 76, 'LD', 'corinthians'], ['Gustavo Henrique', 75, 'ZAG', 'corinthians'], ['Jesse Lingard', 75, 'MEI', 'corinthians'],
  ['Jonathan Calleri', 77, 'ATA', 'sao-paulo'], ['Lucas Moura', 77, 'PD', 'sao-paulo'], ['Rafael', 77, 'GOL', 'sao-paulo'], ['Luciano', 75, 'ATA', 'sao-paulo'],
  ['Kaio Jorge', 78, 'ATA', 'cruzeiro'], ['Matheus Pereira', 79, 'MEI', 'cruzeiro'], ['Cássio', 76, 'GOL', 'cruzeiro'], ['Gabriel Barbosa', 75, 'ATA'],
  ['Hulk', 77, 'ATA', 'fluminense'], ['Everson', 77, 'GOL', 'atletico-mineiro'], ['Gustavo Scarpa', 77, 'MEI', 'atletico-mineiro'],
  ['Alan Patrick', 77, 'MEI', 'internacional'], ['Rafael Santos Borré', 77, 'ATA'], ['Sergio Rochet', 77, 'GOL', 'internacional'],
  ['Germán Cano', 75, 'ATA', 'fluminense'], ['Thiago Silva', 76, 'ZAG', 'fluminense'], ['Fábio', 74, 'GOL', 'fluminense'], ['Ganso', 74, 'MEI', 'fluminense'],
  ['Philippe Coutinho', 76, 'MEI', 'santos'], ['Pablo Vegetti', 75, 'ATA'], ['Léo Jardim', 76, 'GOL', 'vasco-da-gama'],
  ['Alex Telles', 76, 'LE', 'botafogo'], ['Allan', 75, 'VOL', 'botafogo'],
  ['Everton Ribeiro', 75, 'MEI', 'bahia'], ['Cauly', 75, 'MEI', 'sao-paulo'],
  ['Martin Braithwaite', 76, 'ATA', 'gremio'], ['Arthur', 75, 'MC', 'santos'],
];

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Aplica a curadoria (overall/posição; o potencial acompanha). Retorna nomes não encontrados. */
export function aplicarCuradoria(jogadores: JogadorSeed[]): { aplicados: number; naoEncontrados: string[] } {
  const porNome = new Map<string, JogadorSeed[]>();
  for (const j of jogadores) {
    if (j.base) continue;
    for (const n of new Set([norm(j.apelido), norm(j.nome)])) (porNome.get(n) ?? porNome.set(n, []).get(n)!).push(j);
  }
  // teto para quem não está na lista: quem merece mais de 84 precisa estar na curadoria
  for (const j of jogadores) if (j.ovr > 84) {
    const gap = Math.max(0, j.pot - j.ovr);
    j.ovr = Math.round((84 - Math.min(3, (j.ovr - 84) * 0.2)) * 10) / 10;
    j.pot = Math.min(95, Math.round((j.ovr + gap) * 10) / 10);
  }
  let aplicados = 0;
  const naoEncontrados: string[] = [];
  const vistos = new Set<string>();
  for (const [nome, ovr, pos, clube] of CURADORIA) {
    if (vistos.has(nome + clube)) continue;
    vistos.add(nome + clube);
    let cands = porNome.get(norm(nome)) ?? [];
    if (clube) cands = cands.filter((j) => j.clube === clube);
    // homônimos: fica com o mais famoso
    const j = [...cands].sort((a, b) => (b.visitas ?? 0) + b.fama * 1000 - ((a.visitas ?? 0) + a.fama * 1000))[0];
    // proteção contra homônimos: nota de elite sem clube indicado só vale para jogador realmente conhecido
    if (j && !clube && ovr >= 84 && (j.visitas ?? 0) < 20_000 && j.fama < 40) {
      naoEncontrados.push(`${nome} (só homônimo pouco conhecido)`);
      continue;
    }
    if (!j) {
      naoEncontrados.push(nome);
      continue;
    }
    const gap = Math.max(0, j.pot - j.ovr);
    j.ovr = ovr;
    j.pot = Math.min(95, Math.round((ovr + gap) * 10) / 10);
    if (pos) j.pos = pos;
    aplicados++;
  }
  return { aplicados, naoEncontrados };
}
