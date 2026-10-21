import type { Rng } from '../core/rng';

type Estilo = 'br' | 'es' | 'pt' | 'en' | 'fr' | 'de' | 'it' | 'ar' | 'af' | 'jp' | 'kr' | 'nl' | 'sc' | 'tr' | 'sl' | 'ir' | 'uz';

const L: Record<Estilo, { nomes: string[]; sobrenomes: string[] }> = {
  br: {
    nomes: 'Gabriel Lucas Matheus Pedro Guilherme Rafael Felipe Bruno Gustavo João Vitor Thiago Leonardo Diego Rodrigo Caio Henrique Igor Arthur Davi Enzo Kauã Ryan Wesley Wellington Everton Anderson Alisson Lucão Marcos Daniel Fabrício Renan Luan Luiz Murilo Nathan Otávio Pablo Raul Samuel Thalles Vinícius Yuri Hugo Jefferson Juninho Kaio Léo Maicon Nícolas Patrick Rian Ruan Talles Wallace Erick Jhonatan Breno Cauã Douglas Emerson Fernando Giovanni Heitor Iago Jean Kevin Lázaro Marlon Natan Paulo Robert Sávio Ezequiel Jorge Alan Allan Adriel Estêvão Endrick Kaiky'.split(' '),
    sobrenomes: 'Silva Santos Oliveira Souza Rodrigues Ferreira Alves Pereira Lima Gomes Costa Ribeiro Martins Carvalho Almeida Lopes Soares Fernandes Vieira Barbosa Rocha Dias Nascimento Andrade Moreira Nunes Marques Machado Mendes Freitas Cardoso Ramos Gonçalves Santana Teixeira Araújo Campos Moura Batista Correia Cunha Pinto Reis Monteiro Miranda Brito Farias Bezerra Cavalcanti Siqueira Pacheco Tavares Medeiros Sampaio Assis Macedo Queiroz'.split(' '),
  },
  es: {
    nomes: 'Juan Carlos José Luis Miguel Diego Santiago Matías Nicolás Sebastián Facundo Agustín Joaquín Franco Lautaro Tomás Emiliano Gonzalo Martín Federico Rodrigo Ignacio Bruno Maximiliano Alejandro Andrés Fernando Cristian Brian Kevin Jhon Wilmer Yeferson Brayan Óscar Héctor Rubén Pablo Mauricio Esteban Gustavo Ángel'.split(' '),
    sobrenomes: 'González Rodríguez Gómez Fernández López Díaz Martínez Pérez García Sánchez Romero Sosa Torres Álvarez Ruiz Ramírez Flores Acosta Benítez Medina Herrera Suárez Aguirre Giménez Molina Castro Ortiz Silva Núñez Rojas Vargas Morales Mendoza Cabrera Paredes Valencia Quintero Cardona Castillo Espinoza Villalba Ramos'.split(' '),
  },
  pt: {
    nomes: 'João Diogo Tiago Rúben Gonçalo Bernardo Rafael Pedro André Nuno Rui Bruno Francisco Tomás Duarte Miguel Ricardo Vitinha Fábio Hugo Jota Leandro Renato Gustavo Afonso Martim Simão Vasco'.split(' '),
    sobrenomes: 'Silva Santos Ferreira Pereira Oliveira Costa Rodrigues Martins Sousa Fernandes Gonçalves Gomes Lopes Marques Alves Almeida Ribeiro Pinto Carvalho Teixeira Moreira Correia Mendes Nunes Soares Vieira Monteiro Cardoso Rocha Neves'.split(' '),
  },
  en: {
    nomes: 'James Jack Harry Oliver George Charlie Thomas Daniel Joshua William Ryan Kyle Jordan Connor Callum Luke Mason Tyler Brandon Jamal Marcus Aaron Liam Noah Ethan Owen Reece Declan Jude Bukayo Cole Josh Tim Christian Weston Gio Zack Alex'.split(' '),
    sobrenomes: 'Smith Jones Williams Taylor Brown Davies Evans Wilson Thomas Johnson Roberts Walker Wright Robinson Thompson White Hughes Edwards Green Hall Wood Harris Lewis Martin Jackson Clarke Turner Hill Scott Cooper Ward Morris King Baker Adams Mitchell Parker Reyna Pulisic McKennie'.split(' '),
  },
  fr: {
    nomes: 'Lucas Hugo Théo Nathan Mathis Enzo Louis Raphaël Antoine Kylian Ousmane Aurélien Eduardo Jules Benjamin Théo Dayot Adrien Mattéo Randal Marcus Warren Rayan Bradley Désiré Malo Moussa Ibrahima'.split(' '),
    sobrenomes: 'Martin Bernard Dubois Thomas Robert Richard Petit Durand Leroy Moreau Simon Laurent Lefebvre Michel Garcia David Bertrand Roux Vincent Fournier Girard Bonnet Dupont Lambert Fontaine Rousseau Mercier Blanc Guerin Kanté Diaby Camara'.split(' '),
  },
  de: {
    nomes: 'Lukas Leon Jonas Finn Niklas Felix Maximilian Paul Elias Tim Julian Kai Leroy Florian Jamal Joshua Marc Manuel Thomas Serge Robin Nico David Antonio Aleksandar Deniz Karim'.split(' '),
    sobrenomes: 'Müller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Koch Richter Klein Wolf Schröder Neumann Schwarz Zimmermann Braun Krüger Hartmann Werner Krause Lehmann Kimmich Wirtz Havertz'.split(' '),
  },
  it: {
    nomes: 'Lorenzo Federico Nicolò Alessandro Matteo Andrea Davide Gianluigi Giacomo Sandro Marco Riccardo Francesco Leonardo Simone Manuel Mattia Gianluca Ciro Domenico Bryan Destiny Moise'.split(' '),
    sobrenomes: 'Rossi Russo Ferrari Esposito Bianchi Romano Colombo Ricci Marino Greco Bruno Gallo Conti De Luca Mancini Costa Giordano Rizzo Lombardi Moretti Barella Chiesa Bastoni Tonali Locatelli'.split(' '),
  },
  ar: {
    nomes: 'Mohamed Ahmed Ali Omar Youssef Hassan Hussein Khalid Abdullah Salem Faisal Nasser Hamza Karim Achraf Hakim Sofiane Riyad Ismael Bilal Amine Yassine Walid Mahmoud Mostafa Saud Fahad Salman Akram Musa Ayman'.split(' '),
    sobrenomes: 'Al-Dawsari Al-Shehri Salah Hassan Ali El-Shenawy Ziyech Hakimi Amrabat Mahrez Bennacer Belaïli Aouar Msakni Khazri Al-Faraj Al-Owais Afif Al-Haydos Boudiaf Abdelhamid Trezeguet Marmoush Elneny Mohsen Hamdi Saad Kamal Fathi'.split(' '),
  },
  af: {
    nomes: 'Kwame Kofi Yaw Mohammed Thomas Jordan André Inaki Antoine Kalidou Sadio Idrissa Pape Ismaïla Cheikhou Nicolas Franck Wilfried Serge Sébastien Simon Percy Teboho Themba Lyle Thapelo Cédric Chancel Yoane Arthur Meschack Ryan'.split(' '),
    sobrenomes: 'Mensah Asamoah Partey Ayew Kudus Williams Semenyo Koulibaly Mané Gueye Sarr Diallo Ndiaye Mendy Kessié Zaha Haller Pépé Adingra Fofana Tau Mokoena Foster Zwane Mbemba Wissa Bakambu Masuaku Moutoussamy Kayembe'.split(' '),
  },
  jp: {
    nomes: 'Takumi Kaoru Wataru Daichi Ritsu Takefusa Junya Ko Hidemasa Yuto Shogo Ayase Kyogo Daizen Takehiro Hiroki Zion Keito Yukinari Reo Koki Kento'.split(' '),
    sobrenomes: 'Minamino Mitoma Endo Kamada Doan Kubo Ito Itakura Morita Nagatomo Taniguchi Ueda Furuhashi Maeda Tomiyasu Sakai Suzuki Nakamura Sugawara Hatate Machida Tanaka'.split(' '),
  },
  kr: {
    nomes: 'Heung-min Min-jae Kang-in In-beom Hee-chan Jae-sung Gue-sung Woo-yeong Seung-ho Young-gwon Jin-su Hyeon-woo Tae-hwan Ji-sung Seol Jun-ho'.split(' '),
    sobrenomes: 'Son Kim Lee Hwang Cho Jeong Park Paik Oh Seol Bae Jung Yang Kwon Hong Um'.split(' '),
  },
  nl: {
    nomes: 'Virgil Frenkie Memphis Cody Denzel Matthijs Tijjani Xavi Jeremie Teun Joshua Donyell Ryan Micky Bart Jurriën Lutsharel Quinten Brian Wout Stefan'.split(' '),
    sobrenomes: 'de Jong van Dijk Depay Gakpo Dumfries de Ligt Reijnders Simons Frimpong Koopmeiners Zirkzee Malen Gravenberch van de Ven Verbruggen Timber Geertruida Weghorst de Vrij Bergwijn Aké'.split(' '),
  },
  sc: {
    nomes: 'Erling Martin Alexander Sander Oscar Antonio Viktor Dejan Mattias Emil Jens Rasmus Kristoffer Leo Jonas Isak Lukas Andreas'.split(' '),
    sobrenomes: 'Haaland Ødegaard Sørloth Berge Bobb Nusa Gyökeres Kulusevski Isak Forsberg Lindelöf Holm Ajer Larsen Østigård Elanga Svanberg Karlsson Johansson Hansen'.split(' '),
  },
  tr: {
    nomes: 'Arda Hakan Kenan Ferdi Orkun Kerem Barış Mert Zeki Abdülkerim Çağlar İsmail Salih Yunus Kaan Semih Oğuz Cengiz'.split(' '),
    sobrenomes: 'Güler Çalhanoğlu Yıldız Kadıoğlu Kökçü Aktürkoğlu Yılmaz Günok Çelik Bardakcı Söyüncü Yüksek Özcan Akgün Ayhan Kılıçsoy Aydın Ünder'.split(' '),
  },
  sl: {
    nomes: 'Luka Ivan Mateo Joško Andrej Dominik Marko Josip Mario Patrik Tomáš Adam Ladislav Edin Ermedin Amar Sead Vladimír Lukáš Antonín David Michal'.split(' '),
    sobrenomes: 'Modrić Kovačić Gvardiol Kramarić Perišić Livaković Sučić Brozović Schick Souček Krejčí Barák Hložek Džeko Demirović Kolašinac Hadžiahmetović Coufal Provod Chorý Černý Staněk'.split(' '),
  },
  ir: {
    nomes: 'Mehdi Sardar Alireza Saman Ehsan Ali Milad Saeid Majid Hossein Ramin Shoja Mohammad Aria Morteza'.split(' '),
    sobrenomes: 'Taremi Azmoun Jahanbakhsh Ghoddos Hajsafi Gholizadeh Karimi Mohammadi Ezatolahi Kanaanizadegan Rezaeian Khalilzadeh Beiranvand Pouraliganji Nourollahi'.split(' '),
  },
  uz: {
    nomes: 'Eldor Abbosbek Jaloliddin Otabek Abdukodir Rustam Oston Khojimat Jamshid Utkir Dostonbek Sherzod Azizbek'.split(' '),
    sobrenomes: 'Shomurodov Fayzullaev Masharipov Shukurov Khusanov Ashurmatov Urunov Erkinov Iskanderov Yusupov Khamrobekov Nasrullaev Turgunboev'.split(' '),
  },
};

const ESTILO_NAC: Record<string, Estilo> = {
  BRA: 'br', ARG: 'es', URU: 'es', PAR: 'es', CHI: 'es', COL: 'es', ECU: 'es', PER: 'es', BOL: 'es', VEN: 'es',
  MEX: 'es', PAN: 'es', CRC: 'es', HON: 'es', ESP: 'es', POR: 'pt', CPV: 'pt', ANG: 'pt', MOZ: 'pt',
  ENG: 'en', SCO: 'en', WAL: 'en', IRL: 'en', USA: 'en', CAN: 'en', AUS: 'en', NZL: 'en', JAM: 'en', HAI: 'fr', CUW: 'nl',
  FRA: 'fr', BEL: 'fr', SUI: 'de', GER: 'de', AUT: 'de', ITA: 'it', NED: 'nl', NOR: 'sc', SWE: 'sc', DEN: 'sc',
  MAR: 'ar', TUN: 'ar', ALG: 'ar', EGY: 'ar', KSA: 'ar', QAT: 'ar', JOR: 'ar', IRQ: 'ar', UAE: 'ar',
  SEN: 'af', CIV: 'af', GHA: 'af', COD: 'af', RSA: 'af', NGA: 'af', CMR: 'af', MLI: 'af',
  JPN: 'jp', KOR: 'kr', CHN: 'kr', TUR: 'tr', CRO: 'sl', CZE: 'sl', BIH: 'sl', SRB: 'sl', POL: 'sl', UKR: 'sl', SVK: 'sl', SVN: 'sl', HUN: 'sl', ROU: 'sl', GRE: 'it',
  IRN: 'ir', UZB: 'uz',
};

export function estiloDaNacao(nac: string): Estilo {
  return ESTILO_NAC[nac] ?? 'en';
}

/** Gera nome completo e apelido de exibição. */
export function gerarNome(rng: Rng, nac: string): { nome: string; apelido: string } {
  const est = estiloDaNacao(nac);
  const l = L[est];
  const n = rng.pick(l.nomes);
  const s1 = rng.pick(l.sobrenomes);
  if (est === 'br') {
    const s2 = rng.pick(l.sobrenomes);
    const nome = s1 === s2 ? `${n} ${s1}` : `${n} ${s2} ${s1}`;
    // brasileiros: muitas vezes conhecidos só pelo prenome ou prenome + sobrenome
    const r = rng.next();
    const apelido = r < 0.45 ? n : r < 0.85 ? `${n} ${s1}` : `${n}${rng.pick(['inho', 'ão', ''])} ${s1}`.replace('  ', ' ');
    return { nome, apelido };
  }
  if (est === 'kr' || est === 'jp' || est === 'uz' || est === 'ir') return { nome: `${n} ${s1}`, apelido: `${n} ${s1}` };
  return { nome: `${n} ${s1}`, apelido: `${n.charAt(0)}. ${s1}` };
}

export function gerarNomeTreinador(rng: Rng, nac: string): string {
  const { nome } = gerarNome(rng, nac);
  return nome;
}
