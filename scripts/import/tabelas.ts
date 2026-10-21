/** Tabelas de referência do importador. */

/** Nome do país (como aparece em {{Fs player|nat=...}}) ou código → código FIFA. */
export const NAC: Record<string, string> = {
  Brazil: 'BRA', Argentina: 'ARG', Uruguay: 'URU', Paraguay: 'PAR', Chile: 'CHI', Colombia: 'COL', Ecuador: 'ECU', Peru: 'PER', Bolivia: 'BOL', Venezuela: 'VEN',
  Spain: 'ESP', Portugal: 'POR', France: 'FRA', Germany: 'GER', Italy: 'ITA', England: 'ENG', Scotland: 'SCO', Wales: 'WAL', 'Republic of Ireland': 'IRL', Ireland: 'IRL', 'Northern Ireland': 'NIR',
  Netherlands: 'NED', Belgium: 'BEL', Switzerland: 'SUI', Austria: 'AUT', Croatia: 'CRO', Serbia: 'SRB', 'Bosnia and Herzegovina': 'BIH', Slovenia: 'SVN', Slovakia: 'SVK', 'Czech Republic': 'CZE', Czechia: 'CZE',
  Poland: 'POL', Ukraine: 'UKR', Russia: 'RUS', Turkey: 'TUR', Türkiye: 'TUR', Greece: 'GRE', Hungary: 'HUN', Romania: 'ROU', Bulgaria: 'BUL', Denmark: 'DEN', Sweden: 'SWE', Norway: 'NOR', Finland: 'FIN', Iceland: 'ISL',
  Albania: 'ALB', Kosovo: 'KVX', 'North Macedonia': 'MKD', Montenegro: 'MNE', Georgia: 'GEO', Armenia: 'ARM', Israel: 'ISR', Cyprus: 'CYP', Luxembourg: 'LUX', Moldova: 'MDA', Belarus: 'BLR', Latvia: 'LVA', Lithuania: 'LTU', Estonia: 'EST', Malta: 'MLT',
  Morocco: 'MAR', Senegal: 'SEN', Egypt: 'EGY', Algeria: 'ALG', Tunisia: 'TUN', 'Ivory Coast': 'CIV', "Côte d'Ivoire": 'CIV', Ghana: 'GHA', 'South Africa': 'RSA', 'Cape Verde': 'CPV', 'DR Congo': 'COD', 'Democratic Republic of the Congo': 'COD', Congo: 'CGO',
  Nigeria: 'NGA', Cameroon: 'CMR', Mali: 'MLI', 'Burkina Faso': 'BFA', Guinea: 'GUI', 'Guinea-Bissau': 'GNB', Gabon: 'GAB', Angola: 'ANG', Mozambique: 'MOZ', Zambia: 'ZAM', Zimbabwe: 'ZIM', Kenya: 'KEN', Benin: 'BEN', Togo: 'TOG', Gambia: 'GAM', 'The Gambia': 'GAM', 'Equatorial Guinea': 'EQG', Libya: 'LBY', Sudan: 'SDN', Uganda: 'UGA', Tanzania: 'TAN', Madagascar: 'MAD', Comoros: 'COM', Mauritania: 'MTN', 'Sierra Leone': 'SLE', Liberia: 'LBR', 'Central African Republic': 'CTA', Burundi: 'BDI', Rwanda: 'RWA',
  Japan: 'JPN', 'South Korea': 'KOR', 'Korea Republic': 'KOR', Iran: 'IRN', Australia: 'AUS', Qatar: 'QAT', 'Saudi Arabia': 'KSA', Iraq: 'IRQ', Uzbekistan: 'UZB', Jordan: 'JOR', 'United Arab Emirates': 'UAE', China: 'CHN', 'China PR': 'CHN', Oman: 'OMA', Bahrain: 'BHR', Syria: 'SYR', Lebanon: 'LBN', Palestine: 'PLE', Kuwait: 'KUW', India: 'IND', Thailand: 'THA', Vietnam: 'VIE', Indonesia: 'IDN', Malaysia: 'MAS', Philippines: 'PHI', 'North Korea': 'PRK', Kyrgyzstan: 'KGZ', Tajikistan: 'TJK',
  'United States': 'USA', USA: 'USA', Mexico: 'MEX', Canada: 'CAN', Panama: 'PAN', Haiti: 'HAI', 'Curaçao': 'CUW', Curacao: 'CUW', 'Costa Rica': 'CRC', Jamaica: 'JAM', Honduras: 'HON', 'El Salvador': 'SLV', Guatemala: 'GUA', 'Trinidad and Tobago': 'TRI', Cuba: 'CUB', Suriname: 'SUR', Nicaragua: 'NCA', 'Dominican Republic': 'DOM', 'Guadeloupe': 'GLP', Martinique: 'MTQ', 'French Guiana': 'GYF', Guyana: 'GUY',
  'New Zealand': 'NZL', Fiji: 'FIJ', 'New Caledonia': 'NCL', Tahiti: 'TAH',
};

/** Códigos usados em {{Fs player|nat=XXX}} que diferem do código FIFA. */
const ALIAS: Record<string, string> = { GER: 'GER', DEU: 'GER', NLD: 'NED', CHE: 'SUI', PRT: 'POR', HRV: 'CRO', SRB: 'SRB', URY: 'URU', PRY: 'PAR', CHL: 'CHI', DZA: 'ALG', ZAF: 'RSA', CIV: 'CIV', SAU: 'KSA', IRN: 'IRN', KOR: 'KOR', GRC: 'GRE', DNK: 'DEN', AGO: 'ANG' };

export function codigoNac(nat: string | undefined): string | null {
  if (!nat) return null;
  const n = nat.replace(/\{\{|\}\}/g, '').replace(/^flagicon\|/i, '').trim();
  if (/^[A-Z]{3}$/.test(n)) return ALIAS[n] ?? n;
  return NAC[n] ?? null;
}

/** País (QID Wikidata) → código. */
export const PAIS_QID: Record<string, string> = {
  Q155: 'BRA', Q414: 'ARG', Q77: 'URU', Q733: 'PAR', Q298: 'CHI', Q739: 'COL', Q736: 'ECU', Q419: 'PER', Q750: 'BOL', Q717: 'VEN',
  Q29: 'ESP', Q45: 'POR', Q142: 'FRA', Q183: 'GER', Q38: 'ITA', Q21: 'ENG', Q145: 'ENG', Q22: 'SCO', Q25: 'WAL', Q27: 'IRL', Q55: 'NED', Q31: 'BEL', Q39: 'SUI', Q40: 'AUT',
  Q224: 'CRO', Q403: 'SRB', Q225: 'BIH', Q213: 'CZE', Q36: 'POL', Q212: 'UKR', Q159: 'RUS', Q43: 'TUR', Q41: 'GRE', Q28: 'HUN', Q218: 'ROU', Q35: 'DEN', Q34: 'SWE', Q20: 'NOR', Q214: 'SVK', Q215: 'SVN', Q219: 'BUL', Q801: 'ISR', Q229: 'CYP',
  Q1028: 'MAR', Q1041: 'SEN', Q79: 'EGY', Q262: 'ALG', Q948: 'TUN', Q1008: 'CIV', Q117: 'GHA', Q258: 'RSA', Q1011: 'CPV', Q974: 'COD', Q1033: 'NGA', Q1009: 'CMR', Q912: 'MLI',
  Q17: 'JPN', Q884: 'KOR', Q794: 'IRN', Q408: 'AUS', Q846: 'QAT', Q851: 'KSA', Q796: 'IRQ', Q265: 'UZB', Q810: 'JOR', Q878: 'UAE', Q148: 'CHN',
  Q30: 'USA', Q96: 'MEX', Q16: 'CAN', Q804: 'PAN', Q790: 'HAI', Q25279: 'CUW', Q800: 'CRC', Q766: 'JAM', Q783: 'HON', Q664: 'NZL', Q1006: 'GUI', Q843: 'PAK', Q668: 'IND', Q869: 'THA', Q227: 'AZE', Q232: 'KAZ', Q230: 'GEO', Q399: 'ARM', Q222: 'ALB', Q1246: 'KVX', Q221: 'MKD', Q236: 'MNE', Q211: 'LVA', Q37: 'LTU', Q191: 'EST', Q233: 'MLT', Q32: 'LUX', Q217: 'MDA', Q184: 'BLR', Q33: 'FIN', Q189: 'ISL', Q228: 'AND', Q238: 'SMR', Q347: 'LIE', Q235: 'MON',
  Q23427: 'ESP', Q1049: 'SDN', Q1036: 'UGA', Q114: 'KEN', Q1032: 'NIG', Q1014: 'LBR', Q1044: 'SLE', Q965: 'BFA', Q1005: 'GAM', Q916: 'ANG', Q1029: 'MOZ', Q953: 'ZAM', Q954: 'ZIM', Q962: 'BEN', Q945: 'TOG', Q1000: 'GAB', Q983: 'EQG', Q1016: 'LBY', Q1027: 'MRI', Q1025: 'MTN', Q971: 'CGO', Q1037: 'RWA', Q967: 'BDI', Q924: 'TAN', Q1019: 'MAD', Q970: 'COM',
  Q813: 'KGZ', Q863: 'TJK', Q874: 'TKM', Q889: 'AFG', Q858: 'SYR', Q822: 'LBN', Q817: 'KUW', Q842: 'OMA', Q398: 'BHR', Q805: 'YEM', Q881: 'VIE', Q252: 'IDN', Q833: 'MAS', Q928: 'PHI', Q334: 'SIN', Q865: 'TPE', Q423: 'PRK', Q8646: 'HKG',
  Q792: 'SLV', Q774: 'GUA', Q754: 'TRI', Q241: 'CUB', Q730: 'SUR', Q811: 'NCA', Q786: 'DOM', Q734: 'GUY', Q712: 'FIJ',
};

/** Seleções do mundo do jogo: 48 da Copa 2026 + CONMEBOL + extras para eliminatórias. */
export const SELECOES: { id: string; nome: string; confed: string; pontos: number; en: string; cores: [string, string] }[] = [
  { id: 'ARG', nome: 'Argentina', confed: 'CONMEBOL', pontos: 1873, en: 'Argentina national football team', cores: ['#74acdf', '#ffffff'] },
  { id: 'BRA', nome: 'Brasil', confed: 'CONMEBOL', pontos: 1760, en: 'Brazil national football team', cores: ['#ffdf00', '#009c3b'] },
  { id: 'URU', nome: 'Uruguai', confed: 'CONMEBOL', pontos: 1673, en: 'Uruguay national football team', cores: ['#7bafd4', '#000000'] },
  { id: 'COL', nome: 'Colômbia', confed: 'CONMEBOL', pontos: 1693, en: 'Colombia national football team', cores: ['#fcd116', '#003893'] },
  { id: 'ECU', nome: 'Equador', confed: 'CONMEBOL', pontos: 1591, en: 'Ecuador national football team', cores: ['#ffdd00', '#034ea2'] },
  { id: 'PAR', nome: 'Paraguai', confed: 'CONMEBOL', pontos: 1503, en: 'Paraguay national football team', cores: ['#d52b1e', '#ffffff'] },
  { id: 'BOL', nome: 'Bolívia', confed: 'CONMEBOL', pontos: 1302, en: 'Bolivia national football team', cores: ['#007934', '#ffffff'] },
  { id: 'VEN', nome: 'Venezuela', confed: 'CONMEBOL', pontos: 1465, en: 'Venezuela national football team', cores: ['#7b1e2e', '#ffffff'] },
  { id: 'PER', nome: 'Peru', confed: 'CONMEBOL', pontos: 1473, en: 'Peru national football team', cores: ['#ffffff', '#d91023'] },
  { id: 'CHI', nome: 'Chile', confed: 'CONMEBOL', pontos: 1452, en: 'Chile national football team', cores: ['#d52b1e', '#0039a6'] },
  { id: 'ESP', nome: 'Espanha', confed: 'UEFA', pontos: 1876, en: 'Spain national football team', cores: ['#c60b1e', '#ffc400'] },
  { id: 'FRA', nome: 'França', confed: 'UEFA', pontos: 1862, en: 'France national football team', cores: ['#002654', '#ffffff'] },
  { id: 'ENG', nome: 'Inglaterra', confed: 'UEFA', pontos: 1820, en: 'England national football team', cores: ['#ffffff', '#1d2b5c'] },
  { id: 'POR', nome: 'Portugal', confed: 'UEFA', pontos: 1772, en: 'Portugal national football team', cores: ['#c8102e', '#006600'] },
  { id: 'NED', nome: 'Holanda', confed: 'UEFA', pontos: 1752, en: 'Netherlands national football team', cores: ['#f36c21', '#ffffff'] },
  { id: 'BEL', nome: 'Bélgica', confed: 'UEFA', pontos: 1736, en: 'Belgium national football team', cores: ['#e30613', '#000000'] },
  { id: 'GER', nome: 'Alemanha', confed: 'UEFA', pontos: 1724, en: 'Germany national football team', cores: ['#ffffff', '#000000'] },
  { id: 'CRO', nome: 'Croácia', confed: 'UEFA', pontos: 1708, en: 'Croatia national football team', cores: ['#ff0000', '#ffffff'] },
  { id: 'SUI', nome: 'Suíça', confed: 'UEFA', pontos: 1650, en: 'Switzerland national football team', cores: ['#ff0000', '#ffffff'] },
  { id: 'AUT', nome: 'Áustria', confed: 'UEFA', pontos: 1585, en: 'Austria national football team', cores: ['#ed2939', '#ffffff'] },
  { id: 'NOR', nome: 'Noruega', confed: 'UEFA', pontos: 1553, en: 'Norway national football team', cores: ['#ba0c2f', '#00205b'] },
  { id: 'SWE', nome: 'Suécia', confed: 'UEFA', pontos: 1521, en: 'Sweden men\'s national football team', cores: ['#ffcd00', '#004b87'] },
  { id: 'SCO', nome: 'Escócia', confed: 'UEFA', pontos: 1503, en: 'Scotland national football team', cores: ['#002b7f', '#ffffff'] },
  { id: 'TUR', nome: 'Turquia', confed: 'UEFA', pontos: 1585, en: 'Turkey national football team', cores: ['#e30a17', '#ffffff'] },
  { id: 'CZE', nome: 'Tchéquia', confed: 'UEFA', pontos: 1500, en: 'Czech Republic national football team', cores: ['#d7141a', '#11457e'] },
  { id: 'BIH', nome: 'Bósnia e Herzegovina', confed: 'UEFA', pontos: 1400, en: 'Bosnia and Herzegovina national football team', cores: ['#002395', '#fecb00'] },
  { id: 'ITA', nome: 'Itália', confed: 'UEFA', pontos: 1718, en: 'Italy national football team', cores: ['#0066b3', '#ffffff'] },
  { id: 'DEN', nome: 'Dinamarca', confed: 'UEFA', pontos: 1630, en: 'Denmark national football team', cores: ['#c8102e', '#ffffff'] },
  { id: 'POL', nome: 'Polônia', confed: 'UEFA', pontos: 1520, en: 'Poland national football team', cores: ['#ffffff', '#dc143c'] },
  { id: 'UKR', nome: 'Ucrânia', confed: 'UEFA', pontos: 1550, en: 'Ukraine national football team', cores: ['#ffd700', '#0057b7'] },
  { id: 'SRB', nome: 'Sérvia', confed: 'UEFA', pontos: 1510, en: 'Serbia national football team', cores: ['#c6363c', '#0c4076'] },
  { id: 'WAL', nome: 'País de Gales', confed: 'UEFA', pontos: 1480, en: 'Wales national football team', cores: ['#c8102e', '#ffffff'] },
  { id: 'IRL', nome: 'Irlanda', confed: 'UEFA', pontos: 1440, en: 'Republic of Ireland national football team', cores: ['#169b62', '#ffffff'] },
  { id: 'GRE', nome: 'Grécia', confed: 'UEFA', pontos: 1462, en: 'Greece national football team', cores: ['#0d5eaf', '#ffffff'] },
  { id: 'HUN', nome: 'Hungria', confed: 'UEFA', pontos: 1490, en: 'Hungary national football team', cores: ['#cd2a3e', '#436f4d'] },
  { id: 'ROU', nome: 'Romênia', confed: 'UEFA', pontos: 1452, en: 'Romania national football team', cores: ['#fcd116', '#002b7f'] },
  { id: 'SVK', nome: 'Eslováquia', confed: 'UEFA', pontos: 1470, en: 'Slovakia national football team', cores: ['#ffffff', '#0b4ea2'] },
  { id: 'MAR', nome: 'Marrocos', confed: 'CAF', pontos: 1700, en: 'Morocco national football team', cores: ['#c1272d', '#006233'] },
  { id: 'SEN', nome: 'Senegal', confed: 'CAF', pontos: 1630, en: 'Senegal national football team', cores: ['#ffffff', '#00853f'] },
  { id: 'EGY', nome: 'Egito', confed: 'CAF', pontos: 1530, en: 'Egypt national football team', cores: ['#ce1126', '#ffffff'] },
  { id: 'ALG', nome: 'Argélia', confed: 'CAF', pontos: 1520, en: 'Algeria national football team', cores: ['#ffffff', '#006233'] },
  { id: 'TUN', nome: 'Tunísia', confed: 'CAF', pontos: 1490, en: 'Tunisia national football team', cores: ['#e70013', '#ffffff'] },
  { id: 'CIV', nome: 'Costa do Marfim', confed: 'CAF', pontos: 1520, en: 'Ivory Coast national football team', cores: ['#f77f00', '#009e60'] },
  { id: 'GHA', nome: 'Gana', confed: 'CAF', pontos: 1420, en: 'Ghana national football team', cores: ['#ffffff', '#006b3f'] },
  { id: 'RSA', nome: 'África do Sul', confed: 'CAF', pontos: 1420, en: 'South Africa national soccer team', cores: ['#ffb612', '#007a4d'] },
  { id: 'CPV', nome: 'Cabo Verde', confed: 'CAF', pontos: 1380, en: 'Cape Verde national football team', cores: ['#003893', '#ffffff'] },
  { id: 'COD', nome: 'RD Congo', confed: 'CAF', pontos: 1450, en: 'DR Congo national football team', cores: ['#007fff', '#f7d618'] },
  { id: 'NGA', nome: 'Nigéria', confed: 'CAF', pontos: 1480, en: 'Nigeria national football team', cores: ['#008751', '#ffffff'] },
  { id: 'CMR', nome: 'Camarões', confed: 'CAF', pontos: 1460, en: 'Cameroon national football team', cores: ['#007a5e', '#ce1126'] },
  { id: 'MLI', nome: 'Mali', confed: 'CAF', pontos: 1450, en: 'Mali national football team', cores: ['#14b53a', '#fcd116'] },
  { id: 'JPN', nome: 'Japão', confed: 'AFC', pontos: 1650, en: 'Japan national football team', cores: ['#000080', '#ffffff'] },
  { id: 'IRN', nome: 'Irã', confed: 'AFC', pontos: 1612, en: 'Iran national football team', cores: ['#ffffff', '#da0000'] },
  { id: 'KOR', nome: 'Coreia do Sul', confed: 'AFC', pontos: 1590, en: 'South Korea national football team', cores: ['#c60c30', '#003478'] },
  { id: 'AUS', nome: 'Austrália', confed: 'AFC', pontos: 1572, en: "Australia men's national soccer team", cores: ['#ffcd00', '#00843d'] },
  { id: 'QAT', nome: 'Catar', confed: 'AFC', pontos: 1450, en: 'Qatar national football team', cores: ['#8d1b3d', '#ffffff'] },
  { id: 'KSA', nome: 'Arábia Saudita', confed: 'AFC', pontos: 1420, en: 'Saudi Arabia national football team', cores: ['#ffffff', '#006c35'] },
  { id: 'IRQ', nome: 'Iraque', confed: 'AFC', pontos: 1430, en: 'Iraq national football team', cores: ['#ffffff', '#007a3d'] },
  { id: 'UZB', nome: 'Uzbequistão', confed: 'AFC', pontos: 1450, en: 'Uzbekistan national football team', cores: ['#ffffff', '#1eb53a'] },
  { id: 'JOR', nome: 'Jordânia', confed: 'AFC', pontos: 1390, en: 'Jordan national football team', cores: ['#ffffff', '#ce1126'] },
  { id: 'UAE', nome: 'Emirados Árabes', confed: 'AFC', pontos: 1380, en: 'United Arab Emirates national football team', cores: ['#ffffff', '#00732f'] },
  { id: 'CHN', nome: 'China', confed: 'AFC', pontos: 1340, en: 'China national football team', cores: ['#de2910', '#ffde00'] },
  { id: 'USA', nome: 'Estados Unidos', confed: 'CONCACAF', pontos: 1680, en: "United States men's national soccer team", cores: ['#ffffff', '#002868'] },
  { id: 'MEX', nome: 'México', confed: 'CONCACAF', pontos: 1675, en: 'Mexico national football team', cores: ['#006847', '#ffffff'] },
  { id: 'CAN', nome: 'Canadá', confed: 'CONCACAF', pontos: 1552, en: "Canada men's national soccer team", cores: ['#d80621', '#ffffff'] },
  { id: 'PAN', nome: 'Panamá', confed: 'CONCACAF', pontos: 1530, en: 'Panama national football team', cores: ['#da121a', '#005293'] },
  { id: 'HAI', nome: 'Haiti', confed: 'CONCACAF', pontos: 1290, en: 'Haiti national football team', cores: ['#00209f', '#d21034'] },
  { id: 'CUW', nome: 'Curaçao', confed: 'CONCACAF', pontos: 1300, en: 'Curaçao national football team', cores: ['#002b7f', '#f9e814'] },
  { id: 'CRC', nome: 'Costa Rica', confed: 'CONCACAF', pontos: 1470, en: 'Costa Rica national football team', cores: ['#ce1126', '#002b7f'] },
  { id: 'JAM', nome: 'Jamaica', confed: 'CONCACAF', pontos: 1430, en: 'Jamaica national football team', cores: ['#fed100', '#009b3a'] },
  { id: 'HON', nome: 'Honduras', confed: 'CONCACAF', pontos: 1380, en: 'Honduras national football team', cores: ['#ffffff', '#0073cf'] },
  { id: 'NZL', nome: 'Nova Zelândia', confed: 'OFC', pontos: 1300, en: "New Zealand men's national football team", cores: ['#ffffff', '#000000'] },
];

export const GRUPOS_COPA_2026: string[][] = [
  ['MEX', 'RSA', 'KOR', 'CZE'],
  ['CAN', 'SUI', 'BIH', 'QAT'],
  ['BRA', 'MAR', 'SCO', 'HAI'],
  ['USA', 'AUS', 'PAR', 'TUR'],
  ['GER', 'CIV', 'ECU', 'CUW'],
  ['NED', 'JPN', 'SWE', 'TUN'],
  ['BEL', 'EGY', 'IRN', 'NZL'],
  ['ESP', 'CPV', 'URU', 'KSA'],
  ['FRA', 'NOR', 'SEN', 'IRQ'],
  ['ARG', 'AUT', 'ALG', 'JOR'],
  ['COL', 'POR', 'COD', 'UZB'],
  ['ENG', 'CRO', 'GHA', 'PAN'],
];

/**
 * Torcidas estimadas (milhões) — aproximações arredondadas de pesquisas de opinião
 * (Datafolha 2023/2024, AtlasIntel 2024). Demais clubes: estimativa pelo porte.
 */
export const TORCIDAS_MI: Record<string, number> = {
  'Clube de Regatas do Flamengo': 42, 'Sport Club Corinthians Paulista': 28, 'São Paulo Futebol Clube': 14, 'Sociedade Esportiva Palmeiras': 14,
  'Club de Regatas Vasco da Gama': 8, 'Cruzeiro Esporte Clube': 7, 'Grêmio Foot-Ball Porto Alegrense': 7, 'Clube Atlético Mineiro': 6.5, 'Santos Futebol Clube': 6,
  'Sport Club Internacional': 6, 'Esporte Clube Bahia': 5, 'Botafogo de Futebol e Regatas': 4.5, 'Fluminense Football Club': 4, 'Sport Club do Recife': 3,
  'Fortaleza Esporte Clube': 2.6, 'Ceará Sporting Club': 2.6, 'Esporte Clube Vitória': 2.2, 'Clube do Remo': 2, 'Paysandu Sport Club': 2, 'Club Athletico Paranaense': 2,
  'Coritiba Foot Ball Club': 1.6, 'Goiás Esporte Clube': 1.2, 'Santa Cruz Futebol Clube': 1.4, 'Clube Náutico Capibaribe': 0.8, 'Associação Chapecoense de Futebol': 0.8,
  'Avaí Futebol Clube': 0.6, 'Figueirense Futebol Clube': 0.6, 'Clube de Regatas Brasil': 0.7, 'Centro Sportivo Alagoano': 0.6, 'ABC Futebol Clube': 0.7, 'América Futebol Clube (MG)': 0.8,
  'Atlético Clube Goianiense': 0.6, 'Vila Nova Futebol Clube': 0.5, 'Esporte Clube Juventude': 0.4, 'Red Bull Bragantino': 0.4, 'Associação Atlética Ponte Preta': 0.6, 'Guarani Futebol Clube': 0.6,
  'Botafogo Futebol Clube (PB)': 0.4, 'Treze Futebol Clube': 0.3, 'Sampaio Corrêa Futebol Clube': 0.5, 'Moto Club de São Luís': 0.3, 'Criciúma Esporte Clube': 0.4, 'Cuiabá Esporte Clube': 0.2,
  'Paraná Clube': 0.4, 'Associação Desportiva Confiança': 0.3, 'Mirassol Futebol Clube': 0.15,
};

/** Clássicos e rivalidades (nomes como aparecem no rótulo curto pt; resolvidos no build). */
export const RIVALIDADES: [string, string, string][] = [
  ['Flamengo', 'Fluminense', 'Fla-Flu'], ['Flamengo', 'Vasco da Gama', 'Clássico dos Milhões'], ['Flamengo', 'Botafogo', 'Clássico da Rivalidade'], ['Fluminense', 'Vasco da Gama', 'Clássico dos Gigantes'],
  ['Fluminense', 'Botafogo', 'Clássico Vovô'], ['Vasco da Gama', 'Botafogo', 'Clássico da Amizade'],
  ['Corinthians', 'Palmeiras', 'Derby Paulista'], ['Corinthians', 'São Paulo', 'Majestoso'], ['Corinthians', 'Santos', 'Clássico Alvinegro'], ['Palmeiras', 'São Paulo', 'Choque-Rei'],
  ['Palmeiras', 'Santos', 'Clássico da Saudade'], ['São Paulo', 'Santos', 'San-São'], ['Ponte Preta', 'Guarani', 'Dérbi Campineiro'],
  ['Grêmio', 'Internacional', 'Gre-Nal'], ['Atlético Mineiro', 'Cruzeiro', 'Clássico Mineiro'], ['América Mineiro', 'Atlético Mineiro', 'Clássico das Multidões'], ['América Mineiro', 'Cruzeiro', 'Clássico Mineiro'],
  ['Bahia', 'Vitória', 'Ba-Vi'], ['Sport', 'Santa Cruz', 'Clássico das Multidões'], ['Sport', 'Náutico', 'Clássico dos Clássicos'], ['Náutico', 'Santa Cruz', 'Clássico das Emoções'],
  ['Ceará', 'Fortaleza', 'Clássico-Rei'], ['Athletico Paranaense', 'Coritiba', 'Atletiba'], ['Remo', 'Paysandu', 'Re-Pa'], ['Goiás', 'Vila Nova', 'Clássico Goiano'], ['Goiás', 'Atlético Goianiense', 'Clássico Goiano'],
  ['Avaí', 'Figueirense', 'Clássico da Ilha'], ['CRB', 'CSA', 'Clássico das Multidões'], ['ABC', 'América de Natal', 'Clássico-Rei'], ['Botafogo-PB', 'Treze', 'Clássico Tradição'],
  ['Sampaio Corrêa', 'Moto Club', 'Clássico Sampaio x Moto'], ['Juventude', 'Caxias', 'Ca-Ju'], ['Confiança', 'Sergipe', 'Clássico Sergipano'], ['Criciúma', 'Figueirense', 'Clássico Catarinense'],
  ['Boca Juniors', 'River Plate', 'Superclásico'], ['Nacional', 'Peñarol', 'Clásico del fútbol uruguayo'], ['Racing', 'Independiente', 'Clásico de Avellaneda'], ['Olimpia', 'Cerro Porteño', 'Superclásico paraguaio'],
  ['Universidad de Chile', 'Colo-Colo', 'Superclásico chileno'], ['Atlético Nacional', 'Millonarios', 'Clássico colombiano'], ['Alianza Lima', 'Universitario', 'Clásico peruano'], ['Barcelona', 'Emelec', 'Clásico del Astillero'],
];

/** Clubes SAF/empresa conhecidos (2026, aproximado). */
export const SAFS = ['Botafogo de Futebol e Regatas', 'Cruzeiro Esporte Clube', 'Club de Regatas Vasco da Gama', 'Esporte Clube Bahia', 'Clube Atlético Mineiro', 'Red Bull Bragantino', 'Fortaleza Esporte Clube', 'Cuiabá Esporte Clube', 'América Futebol Clube (MG)', 'Coritiba Foot Ball Club', 'Associação Atlética Ponte Preta', 'Mirassol Futebol Clube'];

/** Clubes estrangeiros relevantes para o mercado (além dos que vêm das seleções). */
export const MERCADO_EXTRA = ['Real Madrid CF', 'FC Barcelona', 'Manchester City F.C.', 'Arsenal F.C.', 'Liverpool F.C.', 'Chelsea F.C.', 'Paris Saint-Germain F.C.', 'FC Bayern Munich', 'Juventus FC', 'Inter Milan', 'A.C. Milan', 'S.L. Benfica', 'FC Porto', 'Sporting CP', 'Al Hilal SFC', 'Al-Nassr FC', 'Inter Miami CF', 'Club América'];

/** Ligas estrangeiras cujos clubes entram TODOS como mercado, com elenco completo (temporada vigente em out/2026). */
export const LIGAS_MERCADO: { pais: string; paginas: string[]; segunda?: boolean }[] = [
  { pais: 'ENG', paginas: ['2026–27 Premier League', '2025–26 Premier League'] },
  { pais: 'ENG', paginas: ['2026–27 EFL Championship', '2025–26 EFL Championship'], segunda: true },
  { pais: 'ESP', paginas: ['2026–27 La Liga', '2025–26 La Liga'] },
  { pais: 'ITA', paginas: ['2026–27 Serie A', '2025–26 Serie A'] },
  { pais: 'GER', paginas: ['2026–27 Bundesliga', '2025–26 Bundesliga'] },
  { pais: 'FRA', paginas: ['2026–27 Ligue 1', '2025–26 Ligue 1'] },
  { pais: 'POR', paginas: ['2026–27 Primeira Liga', '2025–26 Primeira Liga'] },
  { pais: 'NED', paginas: ['2026–27 Eredivisie', '2025–26 Eredivisie'] },
  { pais: 'BEL', paginas: ['2026–27 Belgian Pro League', '2025–26 Belgian Pro League'] },
  { pais: 'TUR', paginas: ['2026–27 Süper Lig', '2025–26 Süper Lig'] },
  { pais: 'SCO', paginas: ['2026–27 Scottish Premiership', '2025–26 Scottish Premiership'] },
  { pais: 'KSA', paginas: ['2026–27 Saudi Pro League', '2025–26 Saudi Pro League'] },
  { pais: 'USA', paginas: ['2026 Major League Soccer season'] },
  { pais: 'MEX', paginas: ['2026–27 Liga MX season', '2025–26 Liga MX season'] },
  { pais: 'ARG', paginas: ['2026 AFA Liga Profesional de Fútbol', '2026 Argentine Primera División'] },
  { pais: 'URU', paginas: ['2026 Liga AUF Uruguaya', '2026 Uruguayan Primera División season'] },
  { pais: 'COL', paginas: ['2026 Categoría Primera A season', '2026 Categoría Primera A'] },
  { pais: 'CHI', paginas: ['2026 Liga de Primera', '2026 Chilean Primera División'] },
  { pais: 'PAR', paginas: ['2026 Copa de Primera', '2026 Paraguayan Primera División season'] },
  { pais: 'ECU', paginas: ['2026 Ecuadorian Serie A', '2026 LigaPro Serie A'] },
];

/** Força-base das ligas estrangeiras (nível médio dos clubes de mercado). */
export const LIGA_PAIS: Record<string, number> = {
  ENG: 72, ESP: 70, GER: 68, ITA: 68, FRA: 64, POR: 60, NED: 58, BEL: 55, TUR: 56, KSA: 58, USA: 52, MEX: 56, SCO: 50, RUS: 54, UKR: 50, GRE: 52, AUT: 52, SUI: 52, DEN: 52, SWE: 48, NOR: 48, CZE: 50, CRO: 50, SRB: 50, POL: 50,
  JPN: 52, KOR: 50, CHN: 48, QAT: 52, UAE: 52, ARG: 62, URU: 56, COL: 56, PAR: 54, CHI: 54, ECU: 55, PER: 52, BOL: 46, VEN: 46,
};

/** Cores tradicionais (camisa principal, detalhe) por nome curto — complementa a Wikidata. */
export const CORES_CLUBES: Record<string, [string, string]> = {
  Flamengo: ['#c8102e', '#111111'], Fluminense: ['#7a1f2b', '#00613c'], 'Vasco da Gama': ['#111111', '#ffffff'], Botafogo: ['#111111', '#ffffff'],
  Corinthians: ['#ffffff', '#111111'], Palmeiras: ['#006437', '#ffffff'], 'São Paulo': ['#ffffff', '#d50000'], Santos: ['#ffffff', '#111111'],
  'Red Bull Bragantino': ['#ffffff', '#d50032'], Mirassol: ['#ffd200', '#00843d'], Grêmio: ['#0d80bf', '#111111'], Internacional: ['#d50000', '#ffffff'],
  'Atlético Mineiro': ['#111111', '#ffffff'], Cruzeiro: ['#003da5', '#ffffff'], 'América Mineiro': ['#007a33', '#111111'], Bahia: ['#0033a0', '#d50000'],
  Vitória: ['#d50000', '#111111'], Fortaleza: ['#0033a0', '#d50000'], Ceará: ['#111111', '#ffffff'], Sport: ['#d50000', '#111111'], Náutico: ['#d50000', '#ffffff'],
  'Santa Cruz': ['#111111', '#d50000'], 'Athletico Paranaense': ['#c8102e', '#111111'], Coritiba: ['#00544e', '#ffffff'], Chapecoense: ['#00843d', '#ffffff'],
  Remo: ['#0b2a5b', '#ffffff'], Paysandu: ['#6cace4', '#ffffff'], Juventude: ['#00843d', '#ffffff'], Goiás: ['#00843d', '#ffffff'], 'Vila Nova': ['#d50000', '#ffffff'],
  'Atlético Goianiense': ['#d50000', '#111111'], Cuiabá: ['#ffd200', '#00843d'], Criciúma: ['#ffd200', '#111111'], Avaí: ['#0033a0', '#ffffff'], Figueirense: ['#111111', '#ffffff'],
  CRB: ['#d50000', '#ffffff'], CSA: ['#0033a0', '#ffffff'], 'Ponte Preta': ['#111111', '#ffffff'], Guarani: ['#00843d', '#ffffff'], Novorizontino: ['#ffd200', '#111111'],
  'Botafogo-SP': ['#d50000', '#ffffff'], 'Operário Ferroviário': ['#111111', '#ffffff'], Londrina: ['#6cace4', '#ffffff'], 'São Bernardo': ['#ffd200', '#111111'],
  'Athletic-MG': ['#111111', '#ffffff'], ABC: ['#111111', '#ffffff'], 'América de Natal': ['#d50000', '#ffffff'],
  'Botafogo-PB': ['#111111', '#ffffff'], Treze: ['#111111', '#ffffff'], Confiança: ['#0033a0', '#ffffff'], 'Sampaio Corrêa': ['#ffd200', '#d50000'], 'Moto Club': ['#d50000', '#111111'],
  Maranhão: ['#0033a0', '#d50000'], Paraná: ['#0033a0', '#d50000'], 'Volta Redonda': ['#ffd200', '#111111'], Ferroviária: ['#7a1f2b', '#ffffff'], Amazonas: ['#ffd200', '#111111'],
  Brusque: ['#d50000', '#ffd200'], Caxias: ['#7a1f2b', '#ffffff'], Ypiranga: ['#ffd200', '#00843d'], Ituano: ['#d50000', '#111111'], 'Inter de Limeira': ['#111111', '#ffffff'],
  Barra: ['#ffffff', '#0033a0'], Floresta: ['#00843d', '#ffffff'], Anápolis: ['#d50000', '#ffffff'], Itabaiana: ['#0033a0', '#ffffff'], Maringá: ['#111111', '#ffffff'],
  Bangu: ['#ffffff', '#d50000'], Madureira: ['#ffd200', '#0033a0'], Portuguesa: ['#d50000', '#00843d'], 'XV de Piracicaba': ['#111111', '#ffffff'], Joinville: ['#d50000', '#111111'],
  'Boca Juniors': ['#003da5', '#ffd200'], 'River Plate': ['#ffffff', '#d50000'], Racing: ['#6cace4', '#ffffff'], Independiente: ['#d50000', '#ffffff'], 'San Lorenzo': ['#0033a0', '#d50000'],
  Estudiantes: ['#d50000', '#ffffff'], Lanús: ['#7a1f2b', '#ffffff'], 'Rosario Central': ['#ffd200', '#003da5'], Peñarol: ['#ffd200', '#111111'], Nacional: ['#ffffff', '#0033a0'],
  Olimpia: ['#ffffff', '#111111'], 'Cerro Porteño': ['#0033a0', '#d50000'], 'Colo-Colo': ['#ffffff', '#111111'], 'Universidad de Chile': ['#003da5', '#d50000'], 'Universidad Católica': ['#ffffff', '#0033a0'],
  'Atlético Nacional': ['#00843d', '#ffffff'], Millonarios: ['#003da5', '#ffffff'], 'Independiente del Valle': ['#111111', '#003da5'], 'LDU Quito': ['#ffffff', '#003da5'], Barcelona: ['#ffd200', '#111111'],
  Universitario: ['#f5f0dc', '#7a1f2b'], 'Alianza Lima': ['#003da5', '#ffffff'], 'Sporting Cristal': ['#6cace4', '#ffffff'], Bolívar: ['#6cace4', '#ffffff'], 'The Strongest': ['#ffd200', '#111111'],
  'Real Madrid': ['#ffffff', '#ffd200'], 'Manchester United': ['#d50000', '#ffffff'], Liverpool: ['#c8102e', '#ffffff'], Arsenal: ['#d50000', '#ffffff'], Chelsea: ['#034694', '#ffffff'],
  'Manchester City': ['#6cabdd', '#ffffff'], 'Paris Saint-Germain': ['#004170', '#d50000'], Juventus: ['#ffffff', '#111111'], Milan: ['#d50000', '#111111'], Internazionale: ['#003da5', '#111111'],
  Benfica: ['#d50000', '#ffffff'], Porto: ['#003da5', '#ffffff'], Sporting: ['#00843d', '#ffffff'],
};

const PALETA: [string, string][] = [['#c8102e', '#ffffff'], ['#0033a0', '#ffffff'], ['#006437', '#ffffff'], ['#ffd200', '#003da5'], ['#111111', '#ffffff'], ['#7a1f2b', '#ffffff'], ['#6cace4', '#ffffff'], ['#f47920', '#111111'], ['#5b2c83', '#ffffff'], ['#00843d', '#ffd200']];

export function coresPadrao(chave: string): [string, string] {
  let h = 0;
  for (let i = 0; i < chave.length; i++) h = (h * 31 + chave.charCodeAt(i)) >>> 0;
  return PALETA[h % PALETA.length];
}
