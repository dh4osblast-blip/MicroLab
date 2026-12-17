// Banco de exatamente 2.048 palavras distintas (4 a 8 letras, sem acentos, cedilha, hífen ou espaço)
// para códigos públicos de consulta de status da OS (ex.: lima-parafuso-nuvem).

export const STATUS_WORDS: readonly string[] = [
  "abacate", "abajur", "abano", "abelha", "abrigo", "acervo", "adega", "adesivo",
  "adubo", "agave", "agenda", "agulha", "alameda", "albedo", "albergue", "mochila",
  "alcateia", "alecrim", "alegria", "alento", "alface", "alfafa", "alfazema", "alfinete",
  "alforje", "aliado", "alicate", "alicerce", "alimento", "alinho", "aljava", "almofada",
  "alpaca", "alpendre", "alpino", "alpiste", "alqueire", "altar", "alteza", "altura",
  "aluguel", "alvorada", "amapola", "amarelo", "ambiente", "ameixa", "amendoim", "amido",
  "amizade", "amostra", "amparo", "ampola", "amuleto", "anchova", "andaime", "andor",
  "anexo", "angra", "anilina", "animado", "animal", "antena", "anzol", "apito",
  "apogeu", "apoio", "aprendiz", "aqueduto", "arado", "aragem", "arame", "aranha",
  "arara", "arauto", "arbusto", "arcada", "arcano", "areia", "aresta", "argila",
  "armador", "armeiro", "arnica", "aroma", "arqueiro", "arquivo", "arraia", "arraial",
  "arranco", "arrasto", "arreio", "arremate", "montanha", "arroba", "arrocho", "arrojo",
  "arroz", "arruda", "arrumo", "arsenal", "artigo", "artista", "asfalto", "aspargo",
  "assento", "assoalho", "astral", "astro", "atalaia", "atalho", "aterro", "atestado",
  "atleta", "auditor", "aumento", "aurora", "ausente", "autor", "avenca", "avenida",
  "avental", "aventura", "avestruz", "axila", "axioma", "azaleia", "azeite", "azeitona",
  "azenha", "azeviche", "azimute", "azulejo", "bacia", "bacon", "bacuri", "badalo",
  "badejo", "bafagem", "bagre", "bailado", "baile", "bainha", "bairro", "baixada",
  "baixela", "balada", "balde", "baleia", "balido", "baliza", "balote", "balsa",
  "baluarte", "bambo", "bambuzal", "banana", "bananal", "banca", "bancada", "bandeira",
  "bandeja", "bando", "bandolim", "banheiro", "banqueta", "baralho", "barba", "barbante",
  "barbeiro", "barbeta", "barco", "barraca", "barrado", "barragem", "barranco", "barreira",
  "barrete", "barril", "basalto", "batata", "batel", "batente", "bateria", "batina",
  "batismo", "batom", "baunilha", "bazar", "bebida", "beijinho", "beijo", "beira",
  "beirada", "beiral", "beldade", "beleza", "beliche", "belisco", "beluga", "bemol",
  "bengala", "berimbau", "berlinda", "berma", "besouro", "betume", "bezerro", "bicada",
  "biela", "bifana", "bigode", "bigorna", "bilha", "bilhete", "bilro", "bingo",
  "biombo", "biplano", "biscoito", "bisel", "bisonte", "bispo", "bisteca", "bisturi",
  "bitola", "bloco", "blusa", "bobina", "bocado", "bocal", "bochecha", "boiada",
  "boina", "bolacha", "bolero", "bolota", "bolso", "bombacha", "bombom", "bonanca",
  "bondade", "bonde", "boneca", "bonete", "boquilha", "borda", "bordado", "bordejo",
  "bornal", "borne", "borracha", "borrego", "borrifo", "bosque", "bossa", "botelho",
  "botica", "bovino", "bramido", "brandura", "brasa", "braveza", "bravura", "brecha",
  "bredo", "brilho", "brinco", "brinde", "brioche", "brita", "broca", "brocado",
  "broche", "bronze", "broto", "bruma", "bucle", "bugia", "bulbo", "bulicio",
  "buque", "buraco", "buril", "buriti", "busto", "butano", "cabana", "cabedal",
  "cabelo", "cabide", "caboclo", "cabra", "cabrita", "cacau", "cacho", "cachorro",
  "cacique", "cadastro", "cadeado", "cadeia", "cadeira", "caderno", "cadete", "cadinho",
  "cafeina", "caibro", "caixa", "caixilho", "caixote", "calafate", "calce", "calda",
  "caldeira", "calhau", "calibre", "calor", "caloria", "calota", "camada", "camarim",
  "camarote", "cambada", "cambota", "cambraia", "camera", "camisa", "camiseta", "camomila",
  "campa", "campana", "canal", "canape", "canastra", "canavial", "cancela", "cancha",
  "candente", "candura", "caneca", "canga", "canguru", "canino", "canivete", "canjica",
  "canopla", "cantada", "cantaria", "canteiro", "cantiga", "cantil", "canto", "cantor",
  "canudo", "capacete", "capacho", "capataz", "capela", "capim", "capital", "capivara",
  "capote", "capricho", "capuz", "caqui", "carapau", "caravela", "carbono", "cardeal",
  "cardume", "cargo", "caridade", "carimbo", "carisma", "cariz", "foguete", "carne",
  "carneiro", "carona", "carretel", "carreto", "carrinho", "carta", "cartaz", "carteira",
  "cartel", "cartilha", "cartola", "cartucho", "caruru", "casaca", "casba", "cascalho",
  "casco", "casebre", "caseiro", "caserna", "casinha", "cassete", "castanha", "castelo",
  "casula", "catador", "cateto", "catraca", "caudal", "caule", "causa", "cavala",
  "caviar", "cavilha", "lago", "cebola", "cedro", "celeiro", "celular", "cenoura",
  "centauro", "centeio", "centelha", "centena", "central", "centro", "cerca", "cercado",
  "cereal", "cereja", "cerol", "certame", "certeza", "cerveja", "cervo", "cesto",
  "cetim", "cevada", "chafariz", "chaleira", "chama", "chamada", "chamego", "chance",
  "chancela", "chanfro", "chapado", "chapinha", "charme", "charmoso", "charrua", "charuto",
  "chassi", "chave", "chaveiro", "chefe", "chefia", "cheiro", "chiado", "chiclete",
  "chinela", "chita", "chocalho", "choco", "chope", "choupana", "chuchu", "chupeta",
  "chuteira", "chuva", "chuvoso", "ciclista", "ciclo", "ciclone", "cidade", "cidra",
  "cigana", "cigarra", "cilindro", "cimeira", "cimento", "cinco", "cineasta", "cinema",
  "cinta", "cintura", "cinzeiro", "cinzel", "cipoal", "cipreste", "ciranda", "circuito",
  "circular", "cisne", "cisterna", "clamor", "clara", "clareira", "clareza", "clarim",
  "classe", "cliente", "clima", "clipe", "clique", "cloro", "clube", "coador",
  "coalho", "cobaia", "cobalto", "cobertor", "cobrador", "cobre", "coche", "cocheira",
  "cochilo", "codorna", "coentro", "cogumelo", "coifa", "colcha", "colchete", "colega",
  "coleira", "colete", "coletivo", "coletor", "colheita", "colibri", "colina", "colmeia",
  "colmo", "colono", "colosso", "comadre", "comando", "comarca", "combo", "comboio",
  "cometa", "comida", "comitiva", "compadre", "compasso", "compota", "compra", "comuna",
  "conceito", "concurso", "condado", "conector", "conforto", "conjunto", "conselho", "conserva",
  "console", "consul", "consulta", "consumo", "contato", "contexto", "contorno", "contrato",
  "controle", "convento", "conversa", "convite", "copeiro", "coque", "coqueiro", "coquetel",
  "coragem", "coral", "corante", "corcel", "cordeiro", "coreto", "coringa", "corisco",
  "corneta", "coroa", "coroado", "corola", "coronel", "coronha", "corpete", "corpo",
  "corredor", "correia", "corrente", "corrida", "cortador", "corte", "cortejo", "cortesia",
  "cortina", "coruja", "cosmos", "costado", "costela", "costume", "costura", "cotia",
  "cotovelo", "coturno", "couve", "coxim", "cozido", "cozinha", "craque", "crase",
  "cratera", "cravelho", "cravina", "cravo", "creche", "credor", "creme", "crina",
  "cripta", "crisma", "crisol", "cristal", "cromo", "croqui", "crosta", "cruzeiro",
  "cubismo", "cuidado", "cultor", "cultura", "cumbuca", "cumeeira", "cunha", "cunhado",
  "cupom", "curador", "curativo", "curral", "curso", "curtume", "curva", "cuscuz",
  "custeio", "cutelo", "damasco", "debate", "decalque", "decano", "declive", "decoro",
  "decote", "decreto", "dedal", "defesa", "degelo", "degrau", "deitado", "deleite",
  "delta", "demanda", "dengo", "denodo", "dentada", "dente", "dentista", "derredor",
  "desafio", "descanso", "descida", "desconto", "desenho", "desfile", "detalhe", "dezena",
  "diadema", "diagonal", "diagrama", "dialeto", "diamante", "diante", "difuso", "diluente",
  "dinheiro", "diocese", "diodo", "diploma", "dique", "diretor", "disco", "discurso",
  "dispensa", "disperso", "distrito", "ditado", "ditongo", "divan", "divisa", "divisor",
  "dobra", "dobrado", "doceira", "docente", "domador", "ilha", "donativo", "doninha",
  "donzela", "dorsal", "dosagem", "dossel", "doutor", "doutrina", "draga", "drenagem",
  "dreno", "drible", "ducado", "ducha", "duende", "dueto", "durante", "dureza",
  "eclipse", "ecologia", "economia", "economo", "editor", "editora", "edredom", "efeito",
  "ejetor", "elefante", "eleitor", "elemento", "elenco", "eletrodo", "elevador", "elipse",
  "elite", "elogio", "embalo", "embarque", "emblema", "embolso", "emenda", "eminente",
  "emirado", "emissor", "empada", "empatia", "empenho", "emplasto", "emporio", "emprego",
  "empresa", "encanto", "encargo", "enchente", "enclave", "encosto", "endosso", "enduro",
  "energia", "enfeite", "enfoque", "engaste", "engate", "engenho", "mesa", "engomado",
  "enlevo", "enredo", "ensaio", "enseada", "ensejo", "ensino", "entalhe", "enteado",
  "entrada", "entranha", "entrave", "entrega", "enzima", "equador", "equipe", "erario",
  "eremita", "ermida", "ervado", "ervilha", "escadote", "escala", "escalada", "escaleno",
  "escalpo", "escambo", "escamoso", "escape", "escarola", "escarpa", "escavado", "escoador",
  "escolha", "escopo", "escora", "escorte", "escrita", "escritor", "escudo", "escultor",
  "escusa", "esfiha", "esfinge", "esguicho", "esguio", "esmalte", "esmeril", "esmero",
  "espadim", "espalda", "esparso", "espata", "espelho", "espeque", "espera", "espia",
  "espiga", "espiral", "espirro", "espoleta", "esponja", "esporo", "esposa", "espresso",
  "espuma", "espumoso", "esquadro", "esquema", "esquerda", "esqui", "esquilo", "esquina",
  "estaca", "estadia", "estado", "estame", "estampa", "estanca", "estancia", "estande",
  "estatura", "esteio", "esteira", "estepe", "esterno", "esteta", "estiagem", "estilete",
  "estilo", "estima", "estio", "estofo", "estopa", "estopim", "estoque", "estrado",
  "estreia", "estribo", "estrofe", "etapa", "etiqueta", "etnia", "eufonia", "evento",
  "excerto", "excurso", "exemplo", "extra", "extrato", "faceta", "fachada", "fadiga",
  "fagulha", "falange", "falsete", "fantasia", "fantoche", "farda", "farelo", "faringe",
  "farinha", "farol", "farolete", "fartura", "fatia", "fatiador", "fator", "mapa",
  "faxina", "fazenda", "feijoada", "feirante", "feitio", "feito", "feitor", "feitura",
  "feixe", "felpa", "felpudo", "feltro", "fenol", "feriado", "fermento", "ferra",
  "ferragem", "ferreiro", "ferrovia", "fervor", "fervura", "festa", "festejo", "festival",
  "feudo", "fiador", "fiapo", "fibra", "ficha", "fieira", "figueira", "figura",
  "figurino", "fileira", "filete", "filho", "filhote", "filme", "fineza", "firma",
  "firmeza", "fisga", "fivela", "flama", "flamingo", "flanco", "flanela", "flange",
  "flauta", "flautim", "flecha", "fleuma", "flora", "florada", "floreio", "florete",
  "florista", "fluxo", "fofura", "fogoso", "foice", "folga", "folguedo", "folhagem",
  "folheto", "fomento", "fonema", "fonte", "forja", "formado", "formiga", "fornalha",
  "forro", "fortuna", "fosfato", "fosso", "fragata", "fragor", "fralda", "frango",
  "franja", "franzino", "freio", "freixo", "fremito", "frente", "fresa", "frescor",
  "frete", "friagem", "friso", "fritada", "frota", "fruto", "fulgor", "fumeiro",
  "fundador", "fundo", "fundura", "funil", "furna", "fusca", "futebol", "gabarito",
  "gabinete", "gaiola", "gaita", "gaiteiro", "gaivota", "galera", "galeria", "galeto",
  "galgo", "galhofa", "galinha", "galocha", "galope", "gamela", "gancho", "gandula",
  "gangorra", "ganho", "ganido", "garagem", "garapa", "garatuja", "garbo", "gargalo",
  "garganta", "garimpo", "garoa", "garota", "garrafa", "gasolina", "gatilho", "gaveta",
  "geada", "gelatina", "geleia", "geleira", "gemada", "gemido", "genciana", "gengibre",
  "gengiva", "genoma", "genro", "geodo", "gerador", "geral", "gerente", "gestante",
  "gestor", "gigante", "ginasta", "ginete", "ginga", "girafa", "girassol", "glauco",
  "gleba", "glote", "gnomo", "goiaba", "goiabada", "golada", "goleada", "goleiro",
  "golfe", "golfinho", "gongo", "gorjeio", "gorjeta", "gosto", "goteira", "governo",
  "gracejo", "grade", "gradil", "grafia", "grafite", "grama", "gramado", "grampo",
  "granada", "grandeza", "granito", "grano", "granola", "granulo", "gravador", "gravata",
  "graveto", "gravidez", "grelha", "greta", "grifo", "groselha", "grossura", "grumete",
  "grupo", "guaiaca", "guarda", "guarita", "guisa", "guisado", "guitarra", "guizo",
  "guria", "habitat", "hangar", "harpa", "haste", "hectare", "herdeiro", "hiato",
  "hidrante", "hidro", "higiene", "holofote", "homem", "honra", "horta", "hosana",
  "hospital", "hotel", "hulha", "humor", "idade", "idioma", "igreja", "iguana",
  "iguaria", "ilhota", "imagem", "impacto", "implante", "impulso", "influxo", "inspetor",
  "instante", "insumo", "intento", "intuito", "inverno", "iogurte", "isolador", "isopor",
  "isqueiro", "istmo", "jacinto", "jaleco", "jamanta", "jambu", "janela", "jangada",
  "janota", "jaqueta", "jararaca", "jardim", "jarra", "jasmim", "javali", "jazida",
  "jazigo", "jenipapo", "jerimum", "jiboia", "joaninha", "joelho", "jogada", "jogador",
  "jornada", "jovem", "jubileu", "juizado", "junco", "junta", "jurado", "jurema",
  "jurista", "justeza", "labareda", "labor", "labuta", "lacre", "ladrilho", "lagarta",
  "lagoa", "lagosta", "lajeado", "lajota", "lambari", "lampejo", "lance", "lanceta",
  "lanche", "langor", "lanterna", "lanugem", "laranja", "lareira", "largueza", "largura",
  "lasanha", "lastro", "latido", "latitude", "lauda", "lavabo", "lavanda", "lavoura",
  "lavra", "lavrador", "lazer", "lealdade", "lebre", "legado", "legenda", "legume",
  "leite", "leiteiro", "leitora", "leiva", "lenha", "lenhador", "lentilha", "leonino",
  "leopardo", "leque", "letra", "levante", "leveza", "liame", "licor", "ligadura",
  "limbo", "limoeiro", "limonada", "limpeza", "lindeza", "lingote", "linguado", "linhagem",
  "linho", "lista", "listra", "liteira", "litoral", "litro", "livreiro", "livrete",
  "lobato", "locutor", "lojista", "lomba", "lombada", "lontra", "lorde", "losango",
  "loteria", "lousa", "louvor", "lucro", "lufada", "lugar", "lugarejo", "luneta",
  "lustre", "lutador", "macaco", "macela", "macete", "machado", "maciez", "macro",
  "madama", "madeiro", "madeixa", "madona", "madre", "madrigal", "madrinha", "maestro",
  "magma", "magnata", "magneto", "magreza", "maionese", "maioral", "maioria", "major",
  "maleta", "malga", "malte", "mamute", "manada", "mancal", "maneira", "manejo",
  "manequim", "mangaba", "mangue", "mangusto", "manilha", "maninho", "manivela", "manobra",
  "manta", "manteiga", "maquete", "maquia", "marca", "maresia", "marfim", "margem",
  "marimba", "marisco", "marmita", "marreco", "marreta", "martelo", "marujo", "mascate",
  "massa", "mastim", "matagal", "matiz", "matriz", "matrona", "meandro", "mecha",
  "medalha", "mediana", "medida", "medidor", "medula", "melado", "melena", "melro",
  "membro", "copo", "menina", "mento", "mentor", "merenda", "mesada", "mescla",
  "mestre", "mestria", "metade", "metal", "meteoro", "ramo", "miado", "micra",
  "milagre", "mimese", "mimica", "mimosa", "mineral", "minhoca", "minoria", "minuta",
  "miolo", "mirante", "mirim", "mirtilo", "missal", "missiva", "mistura", "miudeza",
  "moagem", "modelo", "modismo", "moeda", "moenda", "mogno", "moinho", "moita",
  "molde", "moldura", "molejo", "moleza", "molho", "molusco", "monarca", "monitor",
  "monja", "moqueca", "morada", "moradia", "morador", "morango", "morcego", "mordomo",
  "moreia", "morsa", "mostra", "mouro", "mugido", "mulato", "mulher", "mural",
  "muralha", "museu", "musgo", "nadador", "naipe", "namoro", "narciso", "narina",
  "natal", "natura", "nauta", "navalha", "navio", "neblina", "nelore", "nesga",
  "nevasca", "nhoque", "nicho", "ninfa", "ninhada", "nitrato", "nobreza", "nodal",
  "noitada", "noiva", "noivado", "nonato", "norma", "novela", "noventa", "novilho",
  "nuance", "nuvem", "objeto", "obreiro", "ocarina", "ocaso", "oceano", "ocelote",
  "ocular", "oeste", "oferta", "oficial", "oficina", "oficio", "ogiva", "oitava",
  "oitenta", "olaria", "oleado", "oleiro", "olhada", "olival", "olvido", "ombro",
  "omelete", "opala", "opereta", "orador", "ordem", "ordenha", "orgulho", "oriente",
  "origem", "ornato", "ortiga", "orvalho", "osmose", "ossudo", "ostra", "ousadia",
  "outono", "outorga", "ouvidor", "ouvinte", "ovelha", "pacote", "pacto", "padaria",
  "pagador", "pagode", "painel", "paiol", "paisano", "paladar", "palavra", "palco",
  "palha", "palheta", "palito", "palmada", "palmito", "palpite", "panda", "pantera",
  "pantufa", "papaia", "papel", "papila", "papiro", "papoula", "papudo", "parada",
  "parcela", "pardal", "pardo", "parede", "parelha", "parente", "parque", "parte",
  "partida", "passada", "passe", "passeio", "pasta", "pastel", "pastor", "pataca",
  "patim", "patroa", "patrono", "pedido", "pedra", "pegada", "pelagem", "pelame",
  "pelego", "pelica", "pelota", "penacho", "pendor", "penedo", "peneira", "penso",
  "penugem", "pepino", "pepita", "pequi", "peralta", "perdiz", "perfil", "perfume",
  "perito", "perna", "pernada", "alfabeto", "perto", "peruca", "pesca", "pescada",
  "peseta", "pessoa", "pessoal", "pestana", "peteca", "petisco", "petiz", "piano",
  "picado", "picador", "picanha", "picota", "pijama", "pilar", "piloto", "pimenta",
  "pincel", "pinguim", "pinha", "pintor", "pipoca", "piquete", "pires", "piroga",
  "pirueta", "pisada", "piscina", "pitanga", "pixel", "pizza", "placa", "plaina",
  "planeta", "planta", "plantel", "plantio", "plasma", "plateia", "platina", "pleito",
  "pletora", "plexo", "pluma", "poderio", "poema", "poente", "poesia", "polaina",
  "polca", "polenta", "polidez", "polpudo", "pomada", "pomar", "pombal", "pomelo",
  "pompa", "pomposo", "poncho", "ponta", "pontada", "pontal", "pontual", "porfia",
  "portela", "poste", "postigo", "potro", "pousada", "pouso", "povoado", "praia",
  "prancha", "prato", "praxe", "prazer", "prefixo", "prego", "prelado", "prenda",
  "preparo", "presto", "prima", "primata", "primaz", "primor", "prior", "procura",
  "produto", "proeza", "profeta", "projeto", "propina", "prosa", "prumo", "pudim",
  "pulso", "pupilo", "puxado", "puxador", "quadra", "quantia", "quarta", "quartzo",
  "quatro", "queijo", "quesito", "quiabo", "quilate", "quilha", "quimera", "quina",
  "quintal", "quinto", "quinze", "quite", "quota", "rabada", "rabeca", "rabisco",
  "racimo", "radar", "rafeiro", "ralado", "ralador", "ramagem", "ramal", "ramaria",
  "rapaz", "raposa", "raspa", "rateio", "realce", "realejo", "reator", "rebanho",
  "rebento", "rebite", "reboco", "recado", "recanto", "receita", "recibo", "recife",
  "recital", "recobro", "recorte", "recreio", "recurso", "redator", "redoma", "redor",
  "refino", "reflexo", "reforma", "regador", "regalia", "regalo", "regata", "regente",
  "regime", "regra", "reinado", "reino", "relance", "relato", "relevo", "relha",
  "remanso", "remate", "remendo", "remessa", "remigio", "renal", "renda", "renome",
  "renova", "repasto", "repique", "repolho", "repouso", "represa", "resenha", "reserva",
  "resgate", "resina", "respiro", "resumo", "retalho", "retiro", "retoque", "retorno",
  "retrato", "revenda", "revista", "revoada", "riacho", "ribalta", "ribeira", "rifle",
  "rigor", "riqueza", "risca", "riscado", "ritmo", "ritual", "rival", "robalo",
  "rocha", "rochedo", "rodada", "rodagem", "rodape", "rodeio", "rodela", "rodovia",
  "roldana", "roleta", "romance", "romeiro", "ronco", "roseira", "rotina", "rotor",
  "rotunda", "rublo", "rubor", "ruela", "ruiva", "sabre", "sabugo", "sacada",
  "sacador", "sacaria", "sacola", "muro", "safena", "safira", "sagui", "salame",
  "saldo", "saleiro", "salina", "salva", "salvia", "samba", "sanfona", "sapato",
  "sapeca", "sarado", "saraiva", "sarau", "sarja", "saudade", "saudoso", "sauna",
  "savana", "seara", "secagem", "secreta", "secura", "sedan", "segunda", "seixo",
  "selador", "selim", "semana", "semente", "senado", "senhor", "senhora", "sentido",
  "seresta", "seriema", "seringa", "serrote", "serva", "setenta", "setor", "sigilo",
  "sigla", "signo", "silvo", "sineta", "sinopse", "sirene", "sisal", "sistema",
  "soberba", "sogra", "solado", "solar", "solda", "solista", "sonata", "soneto",
  "sonho", "sopro", "soquete", "sorgo", "sorriso", "sorteio", "sorvete", "sossego",
  "sotaque", "subida", "subsolo", "sudeste", "sufixo", "sulco", "sulfato", "sunga",
  "suporte", "surfe", "suspiro", "sutura", "tabaco", "tabela", "taberna", "tablado",
  "tabuada", "taipa", "talento", "talhada", "talhe", "talher", "talude", "tamanco",
  "tambor", "tampo", "tango", "tanque", "tapera", "tapete", "tapioca", "tapume",
  "taquara", "tarde", "tarefa", "tarugo", "tasca", "tatame", "teatro", "tecido",
  "tecla", "teclado", "telhado", "tempero", "templo", "tenente", "tenor", "teorema",
  "teoria", "terapia", "terno", "ternura", "terrado", "terreno", "terrina", "tesoura",
  "testada", "texto", "textura", "tiara", "tigela", "tigre", "tijolo", "timbre",
  "tinido", "tirada", "tirador", "tisana", "toada", "toalha", "toante", "tocador",
  "tocaia", "tojal", "toldo", "tomate", "tomilho", "tonel", "toranja", "torcida",
  "torneio", "torpedo", "torrada", "torre", "torso", "totem", "touca", "traje",
  "trajeto", "tratado", "trator", "trecho", "treino", "trema", "trevo", "treze",
  "tribuna", "tributo", "trigo", "trilha", "trinta", "tripe", "triunfo", "troco",
  "trofeu", "tromba", "tronco", "tropa", "tropel", "trufa", "trunfo", "tucano",
  "tulipa", "turbina", "turbo", "turfa", "turismo", "tutela", "ufania", "ulmeiro",
  "umbral", "umidade", "usina", "utopia", "vacina", "vagem", "vaivem", "valia",
  "valise", "vapor", "varal", "varanda", "varejo", "vareta", "vassalo", "vedete",
  "veludo", "ventosa", "ventura", "verba", "verbete", "verdade", "verdor", "verdura",
  "vereda", "verniz", "verso", "vespa", "vestal", "vestido", "viaduto", "videira",
  "vidrado", "vigia", "vinagre", "vinda", "vindima", "vinhedo", "vinil", "vinte",
  "viola", "violeta", "violino", "virado", "virtude", "visita", "visor", "vitela",
  "vitral", "vitrine", "vitrola", "viveiro", "vivenda", "vivente", "vizinho", "vogal",
  "volante", "voleio", "volta", "volteio", "volume", "voluta", "xadrez", "xampu",
  "xarope", "xaxim", "xisto", "zagaia", "zebra", "zimbro", "zumbido", "zunido",
] as const;

export const STATUS_CODE_REGEX = /^[a-z]{4,8}(-[a-z]{4,8}){2}$/;
export const STATUS_HASH_KEY_REGEX = /^[a-f0-9]{64}$/;

/**
 * Normalização comum (Landing Page e MicroLab OS):
 * 1) trim das pontas
 * 2) remoção de acentos (NFD) e conversão para minúsculas
 * 3) substituição de espaços/hífens repetidos por um único hífen (-)
 */
export function normalizeStatusCode(raw: string): string {
  return String(raw || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isValidStatusCode(raw: string): boolean {
  const normalized = normalizeStatusCode(raw);
  return STATUS_CODE_REGEX.test(normalized);
}

/**
 * Sorteia 3 palavras distintas usando crypto.getRandomValues com zero viés de módulo (2048 === 2^11).
 */
export function generateRandomStatusCode(): string {
  if (STATUS_WORDS.length !== 2048) {
    throw new Error("Banco de palavras inválido: esperado exatamente 2.048 palavras.");
  }
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== "function") {
    throw new Error("Web Crypto API indisponível para sorteio seguro.");
  }

  const pickedIndices = new Set<number>();
  const buf = new Uint32Array(6);
  while (pickedIndices.size < 3) {
    cryptoObj.getRandomValues(buf);
    for (let i = 0; i < buf.length && pickedIndices.size < 3; i++) {
      const idx = buf[i] & 2047; // 0..2047 sem modulo bias
      pickedIndices.add(idx);
    }
  }

  const [a, b, c] = Array.from(pickedIndices);
  return `${STATUS_WORDS[a]}-${STATUS_WORDS[b]}-${STATUS_WORDS[c]}`;
}

/**
 * Calcula SHA-256 hex (64 caracteres) do código normalizado.
 */
export async function hashStatusCodeSha256(rawCode: string): Promise<string> {
  const normalized = normalizeStatusCode(rawCode);
  if (!STATUS_CODE_REGEX.test(normalized)) {
    throw new Error("Código de consulta inválido para hash.");
  }
  const bytes = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
