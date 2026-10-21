/** Páginas da Wikipedia usadas como fonte dos participantes da temporada 2026. */

export interface FonteEstadual {
  uf: string;
  nome: string;
  en: string[];
  pt: string[];
}

export const ESTADUAIS: FonteEstadual[] = [
  { uf: 'SP', nome: 'Campeonato Paulista', en: ['2026 Campeonato Paulista'], pt: ['Campeonato Paulista de Futebol de 2026'] },
  { uf: 'RJ', nome: 'Campeonato Carioca', en: ['2026 Campeonato Carioca'], pt: ['Campeonato Carioca de Futebol de 2026'] },
  { uf: 'MG', nome: 'Campeonato Mineiro', en: ['2026 Campeonato Mineiro'], pt: ['Campeonato Mineiro de Futebol de 2026'] },
  { uf: 'RS', nome: 'Campeonato Gaúcho', en: ['2026 Campeonato Gaúcho'], pt: ['Campeonato Gaúcho de Futebol de 2026'] },
  { uf: 'PR', nome: 'Campeonato Paranaense', en: ['2026 Campeonato Paranaense'], pt: ['Campeonato Paranaense de Futebol de 2026'] },
  { uf: 'SC', nome: 'Campeonato Catarinense', en: ['2026 Campeonato Catarinense'], pt: ['Campeonato Catarinense de Futebol de 2026'] },
  { uf: 'BA', nome: 'Campeonato Baiano', en: ['2026 Campeonato Baiano'], pt: ['Campeonato Baiano de Futebol de 2026'] },
  { uf: 'PE', nome: 'Campeonato Pernambucano', en: ['2026 Campeonato Pernambucano'], pt: ['Campeonato Pernambucano de Futebol de 2026'] },
  { uf: 'CE', nome: 'Campeonato Cearense', en: ['2026 Campeonato Cearense'], pt: ['Campeonato Cearense de Futebol de 2026'] },
  { uf: 'GO', nome: 'Campeonato Goiano', en: ['2026 Campeonato Goiano'], pt: ['Campeonato Goiano de Futebol de 2026'] },
  { uf: 'PA', nome: 'Campeonato Paraense', en: ['2026 Campeonato Paraense'], pt: ['Campeonato Paraense de Futebol de 2026'] },
  { uf: 'AM', nome: 'Campeonato Amazonense', en: ['2026 Campeonato Amazonense'], pt: ['Campeonato Amazonense de Futebol de 2026'] },
  { uf: 'MA', nome: 'Campeonato Maranhense', en: ['2026 Campeonato Maranhense'], pt: ['Campeonato Maranhense de Futebol de 2026'] },
  { uf: 'PB', nome: 'Campeonato Paraibano', en: ['2026 Campeonato Paraibano'], pt: ['Campeonato Paraibano de Futebol de 2026'] },
  { uf: 'RN', nome: 'Campeonato Potiguar', en: ['2026 Campeonato Potiguar'], pt: ['Campeonato Potiguar de Futebol de 2026'] },
  { uf: 'AL', nome: 'Campeonato Alagoano', en: ['2026 Campeonato Alagoano'], pt: ['Campeonato Alagoano de Futebol de 2026'] },
  { uf: 'SE', nome: 'Campeonato Sergipano', en: ['2026 Campeonato Sergipano'], pt: ['Campeonato Sergipano de Futebol de 2026'] },
  { uf: 'PI', nome: 'Campeonato Piauiense', en: ['2026 Campeonato Piauiense'], pt: ['Campeonato Piauiense de Futebol de 2026'] },
  { uf: 'MT', nome: 'Campeonato Mato-Grossense', en: ['2026 Campeonato Mato-Grossense'], pt: ['Campeonato Mato-Grossense de Futebol de 2026'] },
  { uf: 'MS', nome: 'Campeonato Sul-Mato-Grossense', en: ['2026 Campeonato Sul-Mato-Grossense'], pt: ['Campeonato Sul-Mato-Grossense de Futebol de 2026'] },
  { uf: 'DF', nome: 'Campeonato Brasiliense', en: ['2026 Campeonato Brasiliense'], pt: ['Campeonato Brasiliense de Futebol de 2026'] },
  { uf: 'ES', nome: 'Campeonato Capixaba', en: ['2026 Campeonato Capixaba'], pt: ['Campeonato Capixaba de Futebol de 2026'] },
  { uf: 'TO', nome: 'Campeonato Tocantinense', en: ['2026 Campeonato Tocantinense'], pt: ['Campeonato Tocantinense de Futebol de 2026'] },
  { uf: 'RO', nome: 'Campeonato Rondoniense', en: ['2026 Campeonato Rondoniense'], pt: ['Campeonato Rondoniense de Futebol de 2026'] },
  { uf: 'AC', nome: 'Campeonato Acreano', en: ['2026 Campeonato Acreano'], pt: ['Campeonato Acriano de Futebol de 2026', 'Campeonato Acreano de Futebol de 2026'] },
  { uf: 'AP', nome: 'Campeonato Amapaense', en: ['2026 Campeonato Amapaense'], pt: ['Campeonato Amapaense de Futebol de 2026'] },
  { uf: 'RR', nome: 'Campeonato Roraimense', en: ['2026 Campeonato Roraimense'], pt: ['Campeonato Roraimense de Futebol de 2026'] },
];

export const NACIONAIS = {
  serieA: '2026 Campeonato Brasileiro Série A',
  serieB: '2026 Campeonato Brasileiro Série B',
  serieC: '2026 Campeonato Brasileiro Série C',
  serieD: '2026 Campeonato Brasileiro Série D',
  cdb: '2026 Copa do Brasil',
  lib: '2026 Copa Libertadores',
  sul: '2026 Copa Sudamericana',
  ne: '2026 Copa do Nordeste',
  sulse: '2026 Copa Sul-Sudeste',
  norte: '2026 Copa Norte',
  co: '2026 Copa Centro-Oeste',
  copinha: '2026 Copa São Paulo de Futebol Júnior',
};
