(() => {
  'use strict';

  const VERSAO = '2.10.0';

  /*
   * Limites das sugestões automáticas, num lugar só (DECISOES.md, itens 13 e 14).
   * Mudou um número aqui, anote o motivo lá.
   */
  const POLITICA = Object.freeze({
    vaquinha: Object.freeze({
      gastoMin: 100,        // R$ mínimos do gasto
      minPessoas: 3,        // remetentes diferentes
      maxPorPessoa: 0.4,    // cada Pix até 40% do gasto
      somaMin: 0.3, somaMax: 1.2,
      diasAntes: 3, diasDepois: 7,
      diasCompletar: 30     // quem já mandou pode completar até 30 dias depois
    }),
    devolucao: Object.freeze({
      gastoMin: 20,
      diasMesmoValor: 10,   // mesmo nome e mesmo valor
      exatoMin: 50,         // reembolso exato (com centavos) a partir de R$ 50
      diasAntes: 3, diasDepois: 10,
      maxPix: 4
    })
  });
  const DB_NOME = 'bolso-db';
  const DB_VER = 2;

  // Regras embutidas. O texto casa no começo de uma palavra ("UBER" pega "DL*UBERRIDES");
  // com "=" no fim, só a palavra inteira ("MERCADO=" não pega "MERCADOPAGO").
  // As mais longas são testadas primeiro, então "MERCADO LIVRE" ganha de "MERCADO".
  // Não há lista pública de lojas brasileiras por categoria (as que existem são de códigos MCC, em inglês,
  // que não vêm no extrato). Base: nossa lista, conferida com extratos reais, mais as redes com presença no
  // Brasil do Name Suggestion Index do OpenStreetMap (BSD-3) e do Wikidata (CC0), sem nomes ambíguos.
  // Palavras curtas e comuns em nomes de pessoas (DAS, DIA, EXTRA, MAX...) ficam de fora de propósito.
  const REGRAS_POR_CAT = {
    // "-": intermediários de pagamento; o nome não diz o que foi comprado, então o vocabulário não chuta.
    '-': 'MERCADO PAGO|MERCADOPAGO|PIX MARKETPLACE|PAGSEGURO|PAG SEGURO|PICPAY|STONE PAGAMENTOS|CIELO=|GETNET|SUMUP|INFINITEPAY|VINDI=|ASAAS',
    'transporte:app': 'UBER|99APP|99 POP|99POP|99 RIDE|99 TAXI|99TAXI|99 APP|CABIFY|INDRIVE|TAXI=|TAXIS=',
    'transporte:combustivel': 'IPIRANGA|SHELL|POSTO=|POSTOS=|AUTO POSTO|AUTOPOSTO|PETROBRAS|COMBUST|RAIZEN|ALE COMBUSTIVEIS|ABASTEC|GNV=',
    'transporte:pedagio': 'SEM PARAR|SEMPARAR|VELOE|CONECTCAR|MOVE MAIS|TAGGY|ESTACIONAMENTO|ESTACIONAM|ESTAPAR|PARKING|ROTATIVO|ZUL DIGITAL|INDIGO ESTAC|MULTIPARK|PEDAGIO|ARTERIS|ECOVIAS|AUTOBAN|NOVADUTRA',
    'transporte:manutencao': 'OFICINA MEC|OFICINA DE=|OFICINA AUTO|AUTO OFICINA|OFICINA DO CARRO|OFICINA DA MOTO|OFICINA MOTO|BORRACHARIA|AUTO PECAS|AUTOPECAS|LAVA JATO|LAVAJATO|LAVA RAPIDO|PNEUS=|PNEU=|MECANICA|AUTO CENTER|AUTOCENTER|FUNILARIA|DPASCHOAL|AUTOZONE',
    'seguros:carro': 'SEGURO AUTO|PORTO SEGURO AUTO|YOUSE|AZUL SEGURO|AZUL SEGUROS|SEGURO VEICULO|TOKIO MARINE AUTO|HDI SEGUROS|ALLIANZ AUTO',
    'seguros:vida': 'SEGURO DE VIDA|SEGURO VIDA|PRUDENTIAL|METLIFE|MONGERAL|ICATU SEGUROS|MAPFRE VIDA|AZOS=',
    'seguros:residencial': 'SEGURO RESIDENCIAL|SEGURO RESID|SEGURO CASA|SEGURO FIANCA|SEGURO INCENDIO',
    'transporte': 'BILHETE UNICO|SPTRANS|BHBUS|OTIMO=|CPTM|METRO SP|METROSP|METRO RIO|METRORIO|SUPERVIA|RIOCARD|JAE=|TOP TRANSPORTE|TRANSFACIL|CBTU|ONIBUS|RECARGA TRANSPORTE|LOCALIZA|MOVIDA|UNIDAS|RENT A CAR',
    'alimentacao:delivery': 'IFOOD|IFD=|RAPPI|ZE DELIVERY|AIQFOME|UBER EATS|JAMES DELIVERY|DELIVERY MUCH|ANOTA AI|ANOTAAI|DELIVERY',
    'alimentacao:mercado': 'SUPERMERC|HIPERMERC|MERCADO=|MERCEARIA|MERCADINHO|MINIMERC|MINI MERC|SACOLAO|HORTIFRUTI|HORTI FRUTI|QUITANDA|VAREJAO|FEIRA=|FEIRAS=|ATACADAO|ATACADIS|ATACAREJO|ASSAI|CARREFOUR|PAO DE ACUCAR|MAKRO|SAMS CLUB|BIG BOMPRECO|BOMPRECO|ZONA SUL|PREZUNIC|SONDA=|ST MARCHE|ZAFFARI|ANGELONI|GIASSI|CONDOR=|BISTEK|COMPER=|SAVEGNAGO|NAGUMO|ROLDAO|TENDA ATACADO|FORT ATACAD|GBARBOSA|DAVO=|VERDEMAR|SUPER NOSSO|EPA=|MART MINAS|BAHAMAS|VILLEFORT|BH SUPER|DAKI=|OXXO|AMPM|MINI EXTRA|MERCANTIL ATACADO|MIX MATEUS|SUPERMARKET=|COVABRA|SAM S CLUB|MUNDO VERDE|BIO MUNDO|SWIFT=|CONVENIENCIA|DMA DISTRIBUIDORA|CARNE=|CARNES=|ACOUGUE|CASA DE CARNE|FRIGORIF|PEIXARIA|LATICINIO|GRANEL|EMPORIO|PANIFICADORA',
    'alimentacao:restaurante': 'PADARIA|RESTAUR|LANCHONETE|LANCHES|SORVETERIA|SORVETES|GELATO|ACAI=|ACAITERIA|MARMITARIA|MARMITEX|CAFE=|CAFES=|CAFETERIA|STARBUCKS|BAR=|BARES=|BOTECO|BOTEQUIM|CHOPP|CHOPERIA|CERVEJARIA|PUB=|PIZZA=|PIZZAS=|PIZZARIA|DOMINOS|HAMBURG|BURGER|BURGUER|MCDONALD|BOBS=|HABIBS|GIRAFFAS|SPOLETO|CHINA IN BOX|KFC=|POPEYES|OUTBACK|SUBWAY|COCO BAMBU|MADERO|CHURRASC|ESPETINHO|ESPETO=|GRILL=|COMIDA=|EMPADA|PASTELARIA|PASTEL=|SALGADOS|ESFIHA|TAPIOCA|CREPERIA|SUSHI|TEMAKERIA|JAPONES|CANTINA|BISTRO|GASTRONOMIA|BUFFET|SELF SERVICE|DOCERIA|CONFEITARIA|BOMBONIERE|CACAU SHOW|KOPENHAGEN|CHIQUINHO|BACIO DI LATTE|BISCOITO DE QUEIJO|CASA DO PAO DE QUEIJO|CHEIRIN BAO|GRAO ESPRESSO|REI DO MATE|THE COFFEE|MEGAMATTE|MILKY MOO|MR PRETZELS|TACO BELL|FREDDO|BENIHANA|MANA POKE|PATRONI|COSECHAS|HAVANNA|SODIE|BOLO DA MADRE|CASA DE BOLOS|BRASIL CACAU|BR MANIA|',
    'saude:farmacia': 'DROGASIL|DROGA RAIA|RAIA|DROGARIA|DROGA=|DROGAO|DROGAL=|FARMAC|ULTRAFARMA|DROGARIAS PACHECO|ARAUJO LOJA|DROGARIA ARAUJO|PAGUE MENOS|PANVEL|NISSEI|VENANCIO|AGAFARMA|EXTRAFARMA|FARMA CONDE|UAI FARMA|DROGASMIL|MANIPULACAO',
    'saude:plano': 'UNIMED|OMINT|AMIL=|HAPVIDA|NOTREDAME|NOTRE DAME|GNDI|PREVENT SENIOR|SULAMERICA SAUDE|BRADESCO SAUDE|PORTO SEGURO SAUDE|CASSI=|GEAP=|LABORATORIO|LABORAT|HERMES PARDINI|FLEURY|SABIN=|LAVOISIER|DELBONI|DIAGNOSTIC|CLINICA|POLICLINICA|CONSULTORIO|ODONTO|ORTODONT|ORAL UNIC|DENTISTA|DENTAL=|HOSPITAL|PRONTO SOCORRO|MEDICO|MEDICA=|MEDICINA|FISIOTERAP|PSICOLOG|PSIQUIATR|NUTRICION|FONOAUDIOL|DOCTORALIA|VACINA',
    'saude:academia': 'SMART FIT|SMARTFIT|PANOBIANCO|SKYFIT|FITACTIVE|BLUEFIT|SELFIT|BODYTECH|BIO RITMO|BIORITMO|ACADEMIA|GYMPASS|WELLHUB|TOTALPASS|PILATES|CROSSFIT|NATACAO|YOGA=|IOGA=',
    'saude': 'GROWTH SUPP|OTICA|OTICAS|MERCADAO DOS OCULOS|CHILLI BEANS',
    'assinaturas:streaming': 'NETFLIX|SPOTIFY|AMAZON PRIME|AMAZONPRIME|PRIME VIDEO|HBOMAX|HBO MAX|HELPHBOMAX|DISNEY|GLOBOPLAY|YOUTUBE|DEEZER|PARAMOUNT|STAR PLUS|CRUNCHYROLL|APPLE TV|TELECINE|PREMIERE=|DAZN|MUBI=|AUDIBLE|KINDLE UNLIMITED|TIDAL=',
    'assinaturas:software': 'APPLE COM|APPLE SERVICES|GOOGLE=|GOOGLE ONE|ICLOUD|MICROSOFT|CHATGPT|OPENAI|ANTHROPIC|CLAUDE AI|CANVA|ADOBE|DROPBOX|NOTION|ZOOM US|LINKEDIN|MCAFEE|NORTON',
    'assinaturas': 'TINDER|BUMBLE|ASSINATURA',
    'moradia:energia': 'CEMIG|ENEL=|CPFL|LIGHT=|LIGHT SESA|ENERGISA|EQUATORIAL|NEOENERGIA|COELBA|CELPE|COSERN|ELEKTRO|COPEL|CELESC|CEEE|EDP=|RGE=|AMAZONAS ENERGIA|ENERGIA ELETRICA',
    'moradia:agua': 'COPASA|SABESP|SANEPAR|CEDAE|EMBASA|CAESB|CAGECE|COMPESA|CASAN=|CORSAN|SANEAGO|SAAE=|DMAE=|AGUAS DE|GASMIG|COMGAS|NATURGY|ULTRAGAZ|LIQUIGAS|SUPERGASBRAS|COPAGAZ|NACIONAL GAS|DEPOSITO DE GAS',
    'moradia:internet': 'VIVO=|VIVO FIBRA|TELEFONICA|CLARO=|CLARO NET|TIM=|TIM S A|OI MOVEL|OI FIBRA|NET SERVICOS|ALGAR|SKY=|BRISANET|DESKTOP=|RECARGA CEL|RECARGA DE CELULAR',
    'moradia:aluguel': 'CONDOMINIO|COND EDIF|COND RESID|ALUGUEL|IMOBILIARIA|IMOVEIS|QUINTOANDAR|QUINTO ANDAR|LOFT=|LAVANDERIA|',
    'compras:online': 'MERCADO LIVRE|MERCADOLIVRE|AMAZON=|AMAZON COM|AMAZON MARKETPLACE|SHOPEE|SHPP|SHEIN|ALIEXPRESS|TEMU=|MAGALU|MAGAZINE LUIZA|MAGAZINELUIZA|AMERICANAS|SUBMARINO|SHOPTIME|ENJOEI|OLX=|ELO7|PAYPAL',
    'compras:vestuario': 'RENNER|RIACHUELO|C A MODAS|CEA=|ZARA=|HERING|MARISA=|PERNAMBUCANAS|YOUCOM|TORRA=|LOJAS AVENIDA|CAEDU|AREZZO|SCHUTZ|CENTAURO|NETSHOES|DAFITI|DECATHLON|NIKE=|ADIDAS|HAVAIANAS|MALWEE|FARM RIO|ANIMALE|LUPO=|PUKET|TRACK FIELD|OLYMPIKUS|VIVARA|PANDORA|ARAMIS|BROOKSFIELD|CAMISARIA COLOMBO|COLCCI|CRESCI E PERDI|PITICAS|TODOMODA|ZINZANE|CONSTANCE|SANTA LOLLA|USAFLEX|WORLD TENNIS|H STERN|CALCADOS|SAPATARIA|BOUTIQUE|MODAS=|CONFECC',
    'compras:casa': 'LEROY|TOK STOK|TOKSTOK|CASAS BAHIA|PONTO FRIO|PONTOFRIO|FAST SHOP|KABUM|MADEIRAMADEIRA|MOBLY|ETNA=|CAMICADO|TELHANORTE|HAVAN=|SODIMAC|POLISHOP|IBYTE|LASER ELETRO|MMARTAN|PRECOLANDIA|CASA DO CONSTRUTOR|RI HAPPY|MARABRAZ|QUERO QUERO|CYBELAR|LOJAS KOERICH|LOJAS COLOMBO|LOJAS BENOIT|COPPEL|ARMAZEM PARAIBA|DAISO|LE BISCUIT|IMAGINARIUM|CASA E VIDEO|ORTOBOM|COLCHOES|MATERIAL DE CONSTRUCAO|MAT CONSTR|MATERIAIS DE CONSTRUCAO|HOME CENTER|FERRAGENS|FERRAMENTAS|VIDRACARIA|TINTAS=|MARCENARIA|ARMARINHO|UTILIDADES|IPLACE',
    'lazer:passeios': 'CINEMA|CINEMARK|MOVIECOM|KINOPLEX|CINEPOLIS|CINESYSTEM|UCI=|INGRESSO|TICKETMASTER|TICKET360|BILHETERIA|SYMPLA|EVENTIM|TEATRO|MUSEU|PARQUE DE DIVERSOES|ZOOLOGICO|AQUARIO|BOLICHE|KARAOKE|SOCIO TORCEDOR',
    'lazer:viagens': 'BOOKING|AIRBNB|HOTEL|HOTEIS|HOSTEL|IBIS=|MERCURE|NOVOTEL|HOLIDAY INN|BEST WESTERN|BLUE TREE|DAYS INN|RESORT|POUSADA|DECOLAR|EXPEDIA|TRIVAGO|HURB=|CVC=|MAXMILHAS|123MILHAS|SMILES|LATAM|GOL LINHAS|VOEGOL|AZUL LINHAS|VOEAZUL|AEROPORTO|DUTY FREE|DUFRY|CLICKBUS|BUSER|RODOVIARIA|PASSAGEM|PASSAGENS',
    'lazer': 'ARENA=|QUADRA=|STEAM=|STEAMGAMES|PLAYSTATION|XBOX|NINTENDO|BETANO|BET365',
    'educacao': 'ESCOLA|COLEGIO|EDUCAC|ENSINO|FACULDADE|UNIVERSIDADE|CURSO|MENSALIDADE ESCOLAR|MATRICULA|CRECHE|BERCARIO|IDIOMAS|KUMON|CNA=|MAPLE BEAR|SCHOOL OF ROCK|WIZARD|CCAA|FISK=|CULTURA INGLESA|OPEN ENGLISH|UDEMY|ALURA|COURSERA|HOTMART|DUOLINGO|ESTACIO|ANHANGUERA|UNOPAR|LIVRARIA|SARAIVA|ESTANTE VIRTUAL|PAPELARIA|KALUNGA',
    'pets': 'PET SHOP|PETSHOP|PET=|PETS=|PETZ|COBASI|PETLOVE|PETLAND|VETERIN|CLINICA VET|AGROPET|RACAO|RACOES|BANHO E TOSA|DOGHERO',
    'tarifas': 'TARIFA|TAR PACOTE|PACOTE DE SERVICOS|CESTA DE SERVICOS|ANUIDADE|IOF=|JUROS=|ENCARGOS|MORA=|MULTA=|IPTU|IPVA|DARF|GRU=|SEFAZ|PREFEITURA|MUNICIPIO|RECEITA FEDERAL|RECEITA FED|CONSELHO REGIONAL|SIMPLES NACIONAL|DETRAN|LICENCIAMENTO|CARTORIO|EMOLUMENTOS|CUSTAS',
    'cuidados': 'SALAO|CABELEIR|BARBEARIA|BARBEIRO|MANICURE|ESMALTERIA|NAIL=|UNHAS|SOBRANCELHA|CILIOS|ESTETICA|DEPILACAO|ESPACO LASER|ESPACOLASER|DEPYL ACTION|FAST ESCOVA|NO VELLO|MAHOGANY|GRANADO|MASSAGEM|SPA=|BELEZA|COSMETIC|PERFUMARIA|BOTICARIO|EUDORA|NATURA=|AVON=|SEPHORA|QUEM DISSE BERENICE|TATUAGEM|TATTOO',
    'outros': 'SAQUE|DOACAO|VAKINHA|DIZIMO|IGREJA',
    'transf': 'PAGAMENTO DE FATURA|PAGAMENTO FATURA|PAGTO FATURA|PGTO FATURA|FATURA CARTAO|PAGAMENTO DE CARTAO|PAGAMENTO CARTAO|PAGAMENTO RECEBIDO|DEBITO AUTOMATICO CARTAO|OUROCARD|FATURA XP|BB RENDE FACIL|RENDE FACIL|RESGATE|APLICACAO|APLIC INVEST|RESG INVEST|TESOURO DIRETO|OPERACOES B3|COFRINHO|ITAU BLACK|ITAU UNICLASS|ITAU PERSONNALITE|ITAUCARD|FATURA PERSON|COR COMP|ITAUCOR|CAIXINHA|POUPANCA|RDB=|CDB=|LCI=|LCA=|CORRETORA|XP INVESTIMENTOS|NU INVEST|BRASILPREV|PGBL|VGBL',
    'rendimentos': 'RENDIMENTO|REND PAGO|JUROS SOBRE CAPITAL|DIVIDENDO|ESTORNO|DEVOLUCAO|DEVOLVIDO|PIX ENVIO DEVOLVIDO|PIX REJEITADO|CASHBACK|REEMBOLSO|DEV PIX|COR JURS|BRADESCO SAUDE|SULAMERICA SAUDE|PORTO SEGURO SAUDE|RESTITUICAO|NOTA FISCAL PAULISTA',
    'salario': 'SALARIO|PRO LABORE|PROVENTOS|FOLHA DE PAGAMENTO|REMUNERACAO|ORDENADO|ADIANTAMENTO SALARIAL|PLR=|APOSENTADORIA|BENEFICIO INSS'
  };
  const REGRAS_PADRAO = Object.entries(REGRAS_POR_CAT)
    .flatMap(([alvo, lista]) => lista.split('|').map(t => {
      const [catId, subId = ''] = alvo.split(':');
      const inteira = t.endsWith('=');
      return { texto: inteira ? t.slice(0, -1) : t, inteira, catId: catId === '-' ? '' : catId, subId };
    }))
    .sort((a, b) => b.texto.length - a.texto.length);
  // Testada depois de todas as outras: Pix enviado para uma pessoa vai para "Pix e transferências".
  // Para empresa (consultório, condomínio, loja) não vale: fica para a sugestão ✦ ou para ela escolher.
  const REGRAS_GENERICAS = ['PIX ENVIADO', 'PIX ENVIO', 'PIX TRANSF', 'TRANSFERENCIA ENVIADA PELO PIX', 'TRANSF PIX']
    .map(texto => ({ texto, inteira: false, catId: 'pix', subId: '', sinal: -1, pessoa: true }));
  const RE_EMPRESA = new RegExp(' (' + [
    'LTDA', 'S A', 'SA', 'ME', 'EPP', 'EIRELI', 'CIA', 'COM', 'COM BR', 'COMERCIO', 'COMERCIAL', 'SERVICOS?',
    'DISTRIBUI\\w*', 'AGENCIA', 'INSTITUICAO', 'INSTITUTO', 'ASSOCIACAO', 'CONDOMINIO', 'EMPREEND\\w*', 'INDUSTRIA',
    'CONSULTORIO', 'CLINICA', 'LOJAS?', 'PAGAMENTOS', 'TECNOLOGIA', 'BANCO', 'COOPERAT\\w*', 'FUNDACAO', 'SOLUCOES',
    'PARTICIPACOES', 'GRUPO', 'ATACADO', 'CENTRO', 'STUDIO', 'ESTUDIO', 'ACADEMIA', 'ESCOLA', 'COLEGIO', 'IGREJA',
    'PREFEITURA', 'SEGUROS', 'ADMINISTRADORA', 'ENERGIA', 'SANEAMENTO', 'TELECOM\\w*', 'INTERNET', 'CONSTRU\\w*',
    'IMOVEIS', 'EDITORA', 'FARMACIA', 'DROGARIA', 'RESTAURANTE', 'EDUCAC\\w*', 'SAUDE', 'DIGITAL', 'BRASIL',
    'EMPRESA', 'INFORMATICA', 'TECIDOS', 'MATERIA\\w*', 'VEICULOS', 'CONTAB\\w*', 'ADVOCACIA', 'ADVOGADOS', 'ENGENHARIA',
    'ARQUITETURA', 'TRANSPORTES?', 'TURISMO', 'EVENTOS', 'MODAS', 'CALCADOS', 'ALIMENTOS', 'BEBIDAS', 'PRODUTOS', 'ARTIGOS',
    'PRESENTES', 'PAPELARIA', 'ESPORTES?', 'MARKETPLACE', 'PAGTO', 'NEGOCIOS', 'COSMETICOS'
  ].join('|') + ') ');
  const RE_CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/\d{4}-?\d{2}\b/;

  const CATS_PADRAO = [
    {
      id: 'alimentacao', nome: 'Alimentação', tipo: 'gasto', cor: '#0f5257',
      subs: [
        { id: 'mercado', nome: 'Supermercado' },
        { id: 'restaurante', nome: 'Restaurante & Café' },
        { id: 'delivery', nome: 'Delivery' }
      ]
    },
    {
      id: 'moradia', nome: 'Moradia', tipo: 'gasto', cor: '#2a9d8f',
      subs: [
        { id: 'aluguel', nome: 'Aluguel & Condomínio' },
        { id: 'energia', nome: 'Energia' },
        { id: 'agua', nome: 'Água & Gás' },
        { id: 'internet', nome: 'Internet & Celular' }
      ]
    },
    {
      id: 'transporte', nome: 'Transporte', tipo: 'gasto', cor: '#3d7ea6',
      subs: [
        { id: 'combustivel', nome: 'Combustível' },
        { id: 'app', nome: 'Uber & Táxi' },
        { id: 'pedagio', nome: 'Pedágio & Estacionamento' },
        { id: 'manutencao', nome: 'Manutenção & Seguro' }
      ]
    },
    {
      id: 'saude', nome: 'Saúde & Bem-estar', tipo: 'gasto', cor: '#2e9e66',
      subs: [
        { id: 'farmacia', nome: 'Farmácia' },
        { id: 'plano', nome: 'Plano & Consultas' },
        { id: 'academia', nome: 'Academia & Esportes' }
      ]
    },
    {
      id: 'lazer', nome: 'Lazer & Viagens', tipo: 'gasto', cor: '#e08e45',
      subs: [
        { id: 'viagens', nome: 'Viagens' },
        { id: 'passeios', nome: 'Shows & Passeios' }
      ]
    },
    {
      id: 'compras', nome: 'Compras', tipo: 'gasto', cor: '#8e6c8a',
      subs: [
        { id: 'online', nome: 'Compras Online' },
        { id: 'vestuario', nome: 'Roupas & Calçados' },
        { id: 'casa', nome: 'Casa & Eletrônicos' }
      ]
    },
    {
      id: 'assinaturas', nome: 'Assinaturas', tipo: 'gasto', cor: '#5c768d',
      subs: [
        { id: 'streaming', nome: 'Streaming' },
        { id: 'software', nome: 'Apps & Nuvem' }
      ]
    },
    { id: 'educacao', nome: 'Educação', tipo: 'gasto', cor: '#4f6fb3', subs: [] },
    { id: 'cuidados', nome: 'Cuidados pessoais', tipo: 'gasto', cor: '#c46b8f', subs: [] },
    { id: 'pets', nome: 'Pets', tipo: 'gasto', cor: '#b08a4f', subs: [] },
    { id: 'tarifas', nome: 'Tarifas & impostos', tipo: 'gasto', cor: '#9a6b4f', subs: [] },
    { id: 'pix', nome: 'Pix e transferências', tipo: 'gasto', cor: '#6d8a96', subs: [] },
    {
      id: 'seguros', nome: 'Seguros', tipo: 'gasto', cor: '#6b7fa8',
      subs: [
        { id: 'vida', nome: 'Vida' },
        { id: 'residencial', nome: 'Residencial' },
        { id: 'carro', nome: 'Carro' }
      ]
    },
    { id: 'outros', nome: 'Outros gastos', tipo: 'gasto', cor: '#8b9999', subs: [] },
    { id: 'salario', nome: 'Salário & Receitas', tipo: 'receita', cor: '#1e824c', subs: [] },
    { id: 'rendimentos', nome: 'Rendimentos & Extras', tipo: 'receita', cor: '#3ca370', subs: [] },
    { id: 'pensao', nome: 'Pensão', tipo: 'receita', cor: '#2f9e8f', subs: [] },
    { id: 'transf', nome: 'Transferência / Fatura', tipo: 'mov', cor: '#7f8c8d', subs: [] }
  ];

  const state = {
    db: null,
    mes: mesAtualStr(),
    histOffset: 0,
    view: 'painel',
    exemplo: false,
    limiteLanc: 60,
    contas: [],
    categorias: [],
    regras: [],
    orcamentos: {},
    lancamentos: [],
    fixasOcultas: [],
    pessoas: [],
    fPessoas: [],
    ia: null,
    iaEx: [],
    csvFila: [],
    csvAtual: null,
    installPrompt: null
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmtBRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const fmtMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtMesCurto = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });

  function moed(v, zero = false) {
    const n = Number(v) || 0;
    return (zero ? fmtBRL0 : fmtBRL).format(n);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function mesAtualStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function hojeStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function addMes(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  function labelMes(ym) {
    const [y, m] = ym.split('-').map(Number);
    return fmtMes.format(new Date(Date.UTC(y, m - 1, 1))).replace(' de ', ' ');
  }

  function labelMesCurto(ym) {
    const [y, m] = ym.split('-').map(Number);
    return fmtMesCurto.format(new Date(Date.UTC(y, m - 1, 1))).replace('.', '');
  }

  function norm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9\s*]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Campos de valor são texto com teclado numérico (type="number" recusa a vírgula quando o celular está
  // em inglês). Mostram "1234,56" e são lidos por parseValor, que aceita vírgula ou ponto.
  const campoValor = v => (Number.isFinite(Number(v)) ? Number(v).toFixed(2).replace('.', ',') : '');

  function parseValor(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    let s = String(raw || '').trim().replace(/[R$\s]/g, '');
    if (!s) return NaN;
    const negParen = /^\(.*\)$/.test(s);
    if (negParen) s = s.slice(1, -1);
    const hasComma = s.includes(',');
    const hasDot = s.includes('.');
    if (hasComma && hasDot) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (hasComma) {
      s = s.replace(',', '.');
    }
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return NaN;
    return negParen ? -Math.abs(n) : n;
  }

  function parseData(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m = s.match(/^(\d{4})[-/]?(\d{2})[-/]?(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
    if (m) {
      const y = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    return null;
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  let toastTimer = null;
  /** Aviso rápido no rodapé; com acao ({ texto, fn }), mostra um botão (ex.: Desfazer) e fica mais tempo. */
  function toast(msg, acao = null) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    if (acao) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-bt';
      b.textContent = acao.texto;
      b.onclick = () => { el.hidden = true; clearTimeout(toastTimer); acao.fn(); };
      el.append(' ', b);
    }
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, acao ? 8000 : 3200);
  }

  /* ========================================================================
     IndexedDB
     ======================================================================== */
  function abrirDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NOME, DB_VER);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('lancamentos')) {
          const st = db.createObjectStore('lancamentos', { keyPath: 'id' });
          st.createIndex('data', 'data');
          st.createIndex('contaId', 'contaId');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function kvGet(key, fallback) {
    return new Promise(resolve => {
      const tx = state.db.transaction('kv', 'readonly');
      const req = tx.objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? req.result : fallback);
      req.onerror = () => resolve(fallback);
    });
  }

  function kvSet(key, val) {
    if (state.exemplo) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function dbGetAllLanc() {
    return new Promise(resolve => {
      const tx = state.db.transaction('lancamentos', 'readonly');
      const req = tx.objectStore('lancamentos').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  function dbPutLanc(items) {
    if (state.exemplo) return Promise.resolve();
    const list = Array.isArray(items) ? items : [items];
    if (!list.length) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction('lancamentos', 'readwrite');
      const st = tx.objectStore('lancamentos');
      list.forEach(item => st.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function dbDelLanc(id) {
    if (state.exemplo) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction('lancamentos', 'readwrite');
      tx.objectStore('lancamentos').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function dbDelLancPorConta(contaId) {
    if (state.exemplo) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction('lancamentos', 'readwrite');
      const store = tx.objectStore('lancamentos');
      const req = store.openCursor();
      req.onsuccess = e => {
        const cur = e.target.result;
        if (!cur) return;
        if (cur.value && cur.value.contaId === contaId) cur.delete();
        cur.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function carregarDadosReais() {
    const [contas, cats, regras, orc, fixasOcultas, lancs, pessoas] = await Promise.all([
      kvGet('contas', []),
      kvGet('categorias', null),
      kvGet('regras', []),
      kvGet('orcamentos', {}),
      kvGet('fixasOcultas', []),
      dbGetAllLanc(),
      kvGet('pessoas', [])
    ]);
    state.pessoas = pessoas || [];
    state.vaqNao = await kvGet('vaquinhas-nao', []);

    state.contas = contas || [];
    state.categorias = (cats && cats.length) ? cats : JSON.parse(JSON.stringify(CATS_PADRAO));
    if (!cats || !cats.length) await kvSet('categorias', state.categorias);
    state.regras = regras || [];
    state.orcamentos = orc || {};
    state.fixasOcultas = fixasOcultas || [];
    state.lancamentos = lancs || [];
    await migrar();
    await garantirPensao();
    await garantirSeguros();
    treinarIA();

    const mudados = new Set(conciliarTransferencias());
    // Pix para ela mesma: aprende o nome do titular pelas transferências entre as contas dela que o app
    // já casou e passa para "não conta" os Pix para esse nome (inclusive para conta que não está no app).
    if (aprenderTitular()) await kvSet('contas', state.contas);
    for (const tx of state.lancamentos) {
      // Pix que o banco devolveu (não efetuado) fica como está: já mostra "não efetuado" e conta zero
      if (tx.catOrigem === 'usuario' || tx.catOrigem === 'antigo' || tx.catId === 'transf' || tx.estornoPor) continue;
      if (tx.catId && tx.catId !== 'pix' && !(tx.valor > 0 && ['salario', 'rendimentos'].includes(tx.catId) && tx.catOrigem === 'regra')) continue;
      if (!pareceMesmaTitularidade(norm(tx.desc))) continue;
      Object.assign(tx, { catId: 'transf', subId: '', catOrigem: 'regra' });
      mudados.add(tx);
    }
    // Conserta o que uma regra classificou com categoria do sentido errado (entrada em categoria de gasto)
    for (const tx of state.lancamentos) {
      const c = tx.catOrigem === 'regra' && getCat(tx.catId);
      if (c && !tipoCombina(c, tx.valor)) {
        Object.assign(tx, { catId: '', subId: '', catOrigem: '' });
        mudados.add(tx);
      }
    }
    for (const tx of state.lancamentos) {
      // sem categoria por escolha dela (catOrigem 'usuario') fica assim: as regras não preenchem de novo
      if (tx.catId || tx.catOrigem === 'usuario') continue;
      const sug = classificarPorRegra(tx.descHash || tx.desc, tx.valor);
      if (sug) {
        Object.assign(tx, { catId: sug.catId, subId: sug.subId, catOrigem: 'regra' });
        if (sug.pessoas && sug.pessoas.length && !(tx.pessoas && tx.pessoas.length)) {
          tx.pessoas = [...sug.pessoas];
          if (sug.partes && Object.keys(sug.partes).length) tx.partes = { ...sug.partes };
        }
        mudados.add(tx);
      }
    }
    if (mudados.size) {
      await dbPutLanc([...mudados]);
      treinarIA();
    }

    let contasAtualizadas = false;
    for (const c of state.contas) {
      if (recalcularSaldoInicialPorExtrato(c)) contasAtualizadas = true;
    }
    if (contasAtualizadas) await kvSet('contas', state.contas);
  }

  /* ========================================================================
     Migração de dados de versões anteriores (roda uma vez por aparelho)
     ======================================================================== */
  const MIGRACAO = 2;

  // Arquivos que dizem ser windows-1252 mas vêm em UTF-8 (o OFX da XP) ficavam com "automÃ¡tico".
  const BYTE_1252 = (() => {
    const dec = new TextDecoder('windows-1252');
    const m = new Map();
    for (let b = 0; b < 256; b++) m.set(dec.decode(Uint8Array.of(b)), b);
    return m;
  })();
  function consertarAcentos(s) {
    if (!/[ÃÂ][\u0080-ÿ‘-›€ŒœŠšŸŽžƒˆ˜]/.test(s)) return s;
    try {
      const bytes = Uint8Array.from([...s].map(ch => {
        if (!BYTE_1252.has(ch)) throw new Error('fora do 1252');
        return BYTE_1252.get(ch);
      }));
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return s;
    }
  }

  async function migrar() {
    if (state.exemplo || (await kvGet('migracao', 0)) >= MIGRACAO) return;

    // Categorias que a versão 1.7 não tinha (Educação, Pets, Tarifas, Cuidados pessoais, Pix)
    for (const c of CATS_PADRAO) {
      if (getCat(c.id)) continue;
      const iOutros = state.categorias.findIndex(x => x.id === 'outros');
      state.categorias.splice(iOutros >= 0 ? iOutros : state.categorias.length, 0, JSON.parse(JSON.stringify(c)));
    }

    for (const tx of state.lancamentos) {
      tx.desc = limparDescricao(consertarAcentos(tx.desc));
      // Não dá para saber quais categorias ela escolheu e quais o app chutou: ela decide no aviso do painel.
      if (tx.catId && !tx.catOrigem) tx.catOrigem = 'antigo';
    }
    for (const c of state.contas) {
      if (typeof c.saldoExtrato === 'number' && c.saldoExtratoData) {
        c.saldos = { ...(c.saldos || {}), [c.saldoExtratoData]: c.saldoExtrato };
      }
    }

    await kvSet('categorias', state.categorias);
    await kvSet('contas', state.contas);
    await dbPutLanc(state.lancamentos);
    await kvSet('migracao', MIGRACAO);
  }

  /** Categoria "Seguros" (2.7.0): entra uma vez, antes de "Outros gastos"; se ela apagar, não volta. */
  async function garantirSeguros() {
    if (state.exemplo || (await kvGet('cat-seguros', false))) return;
    if (!getCat('seguros') && !state.categorias.some(c => /^SEGUROS?$/.test(norm(c.nome)))) {
      const c = JSON.parse(JSON.stringify(CATS_PADRAO.find(x => x.id === 'seguros')));
      const iOut = state.categorias.findIndex(x => x.id === 'outros');
      state.categorias.splice(iOut >= 0 ? iOut : state.categorias.length, 0, c);
      await kvSet('categorias', state.categorias);
    }
    await kvSet('cat-seguros', true);
  }

  /** Categoria de entrada "Pensão" (2.6.2): entra uma vez em quem já usa o app; se ela apagar, não volta. */
  async function garantirPensao() {
    if (state.exemplo || (await kvGet('cat-pensao', false))) return;
    const jaTem = getCat('pensao') || state.categorias.some(c => c.tipo === 'receita' && /PENS[AÃ]O/.test(norm(c.nome)));
    if (!jaTem) {
      const c = JSON.parse(JSON.stringify(CATS_PADRAO.find(x => x.id === 'pensao')));
      const iRend = state.categorias.findIndex(x => x.id === 'rendimentos');
      const iRec = state.categorias.map(x => x.tipo).lastIndexOf('receita');
      const i = iRend >= 0 ? iRend + 1 : iRec >= 0 ? iRec + 1 : state.categorias.length;
      state.categorias.splice(i, 0, c);
      await kvSet('categorias', state.categorias);
    }
    await kvSet('cat-pensao', true);
  }

  /** Apaga as categorias de origem desconhecida e reaplica só as regras. */
  async function refazerClassificacaoAntiga() {
    let comRegra = 0;
    let semCat = 0;
    for (const tx of state.lancamentos) {
      if (tx.catOrigem !== 'antigo') continue;
      const sug = classificarPorRegra(tx.descHash || tx.desc, tx.valor);
      tx.catId = sug ? sug.catId : '';
      tx.subId = sug ? sug.subId : '';
      tx.catOrigem = sug ? 'regra' : '';
      if (sug) comRegra++; else semCat++;
    }
    conciliarTransferencias();
    await dbPutLanc(state.lancamentos);
    treinarIA();
    toast(`${comRegra} classificados por regra · ${semCat} ficaram para você revisar`);
    render();
  }

  async function manterClassificacaoAntiga() {
    for (const tx of state.lancamentos) if (tx.catOrigem === 'antigo') tx.catOrigem = 'usuario';
    await dbPutLanc(state.lancamentos);
    treinarIA();
    render();
  }

  /* ========================================================================
     Inteligência Local (Regras + Titularidade + Naive Bayes)
     ======================================================================== */
  // O aprendizado (palavras, pistas, modelo) fica em classificador.js, para poder ser medido à parte.
  const tokenizar = desc => BolsoIA.tokens(desc);

  // Origem da categoria de um lançamento: 'usuario' (ela escolheu), 'regra' (regra dela ou embutida),
  // 'auto' (transferência conciliada pelo app) ou 'antigo' (veio de versão anterior, origem desconhecida).
  const ORIGENS_CONFIAVEIS = new Set(['usuario', 'regra']);

  /** Treina com o que ela classificou (ou veio de regra); as sugestões nunca treinam a si mesmas. */
  function treinarIA() {
    const exemplos = state.lancamentos
      .filter(tx => tx.catId && tx.catId !== 'transf' && ORIGENS_CONFIAVEIS.has(tx.catOrigem))
      .map(tx => ({
        desc: tx.desc, valor: tx.valor, cartao: ehCartao(tx.contaId),
        catId: tx.catId, key: tx.subId ? `${tx.catId}:${tx.subId}` : tx.catId
      }));
    state.iaEx = exemplos;
    state.ia = BolsoIA.treinar(exemplos);
  }

  /** Nome de quem recebeu ou mandou um Pix/TED, sem o "Pix recebido de" da frente (XP, Nubank). */
  const nomeDaTransf = desc => norm(limparPrefixos(desc).split(' · ')[0])
    .replace(/^(PIX|TED|DOC|TRANSF\w*)( (RECEBID[OA]|ENVIAD[OA]|EMITID[OA]|REALIZAD[OA]))?( (DE|PARA|P))? /, '')
    .replace(/ (PIX|TED|DOC|TRANSF\w*)( .*)?$/, '')
    .trim();
  /** Mesmo nome, aceitando o corte do banco: "MARIA CLARA S" é o começo de "MARIA CLARA SOUZA LIMA". */
  const mesmoNomeCortado = (a, b) => {
    if (!a || !b || a.split(' ').length < 2 || b.split(' ').length < 2) return false;
    const [curto, longo] = a.length <= b.length ? [a, b] : [b, a];
    return curto.length >= 8 && longo.startsWith(curto);
  };

  /**
   * Nome do titular, aprendido sozinho quando ela não escreveu: o nome de pessoa que aparece nos Pix/TED
   * entre as contas dela que o app já casou, saindo de uma e entrando em outra. Só esses pares contam,
   * então não pega amigos nem família. Ela pode corrigir em Ajustes > Contas (aí o dela manda).
   */
  function aprenderTitular() {
    const bancos = state.contas.filter(c => c.tipo !== 'cartao');
    if (!bancos.length || bancos.some(c => c.titular && !c.titularAuto)) return false;
    const lados = { saiu: [], entrou: [] };
    for (const tx of state.lancamentos) {
      if (tx.catId !== 'transf' || tx.catOrigem !== 'auto' || tx.estornoDe || tx.estornoPor) continue;
      const t = norm(tx.desc);
      if (!/(PIX|TED|TRANSF)/.test(t) || RE_ESTORNO.test(t)) continue;
      const nome = nomeDaTransf(tx.desc);
      if (nome.split(' ').length < 2 || RE_EMPRESA.test(` ${nome} `) || /\d/.test(nome) || RE_ESTORNO.test(nome)) continue;
      lados[tx.valor < 0 ? 'saiu' : 'entrou'].push(nome);
    }
    // o nome tem de aparecer saindo de uma conta e entrando em outra; fica a forma mais longa
    let melhor = '', n = 0;
    for (const a of lados.saiu) {
      const iguais = [...lados.saiu, ...lados.entrou].filter(b => mesmoNomeCortado(a, b));
      if (!lados.entrou.some(b => mesmoNomeCortado(a, b))) continue;
      const longo = iguais.reduce((x, y) => (y.length > x.length ? y : x), a);
      if (iguais.length > n) { n = iguais.length; melhor = longo; }
    }
    const titulo = melhor ? melhor.toLowerCase().replace(/(^|\s)\S/g, l => l.toUpperCase()) : '';
    let mudou = false;
    for (const c of bancos) {
      if ((c.titular || '') === titulo) continue;
      if (titulo) { c.titular = titulo; c.titularAuto = true; } else { delete c.titular; delete c.titularAuto; }
      mudou = true;
    }
    return mudou;
  }

  function pareceMesmaTitularidade(descNorm) {
    if (!/(PIX|TED|DOC|TRANSF|ENVIO|RECEB)/.test(descNorm)) return false;
    const nomeDesc = nomeDaTransf(descNorm);
    for (const c of state.contas) {
      if (!c.titular) continue;
      const tit = norm(c.titular);
      if (mesmoNomeCortado(nomeDesc, tit)) return true;
      const partes = tit.split(' ').filter(p => p.length >= 4);
      if (partes.length >= 2 && partes.slice(0, 2).every(p => descNorm.includes(p))) return true;
    }
    return false;
  }

  // Texto da descrição com espaços nas pontas, para casar regras no começo das palavras.
  // "PostoBomBomLtda" → "Posto Bom Bom Ltda" (algumas maquininhas juntam as palavras).
  // Se um classificador.js antigo vier do cache junto com este app.js, segue sem a limpeza em vez de travar.
  // Corta o que vem depois do CPF/CNPJ de quem recebeu ("- •••.864.096-•• - CECM MEDICOS ... Agência: ..."):
  // o banco dele não diz nada sobre a compra e fazia "MEDICOS" pegar uma quadra. A ordem do texto fica igual.
  const semBancoDestino = desc => String(desc || '')
    .replace(/\s-\s(?:•••|\d{2}\.?\d{3}\.?\d{3}\/\d{4}|\d{3}\.\d{3}\.\d{3}-\d{2}).*$/, '');
  const limparPrefixos = desc => {
    const d = semBancoDestino(desc);
    return BolsoIA.limparPrefixos ? BolsoIA.limparPrefixos(d) : d;
  };
  // O texto vai nas duas formas ("IFOOD" e, separado, "I FOOD"): separar só ajuda nomes colados como
  // "PostoBomBomLtda", e sozinho quebrava "iFood", "YouTube", "iCloud".
  const textoBusca = desc => {
    const limpo = limparPrefixos(desc);
    const so = t => norm(t).replace(/\*/g, ' ').replace(/\s+/g, ' ').trim();
    const inteiro = so(limpo);
    const separado = so(limpo.replace(/([a-zà-ÿ])([A-ZÀ-Þ])/g, '$1 $2'));
    return separado === inteiro ? ` ${inteiro} ` : ` ${inteiro} | ${separado} `;
  };
  function casaRegra(alvo, texto, inteira, daUsuaria = false, bruto = '') {
    const t = norm(texto).replace(/\*/g, ' ').replace(/\s+/g, ' ').trim();
    // Regra dela casa pelo começo da palavra ("MARCOS AZEV" pega "MARCOS AZEVEDO", que o banco corta),
    // mas regra de uma palavra só e curta (até 4 letras) tem de ser a palavra inteira: "PAO" não pega "PAOLO".
    const curta = x => daUsuaria && !x.includes(' ') && x.length <= 4;
    const casa = x => Boolean(x) && alvo.includes(` ${x}${inteira || curta(x) ? ' ' : ''}`);
    if (casa(t)) return true;
    if (!daUsuaria || !BolsoIA.semPrefixoRegra) return false;
    const sem = BolsoIA.semPrefixoRegra(t);
    if (sem === t) return false;
    const codigo = t.split(' ')[0];
    return new RegExp(`(^|[^A-Z0-9])${codigo}\\s*\\*`, 'i').test(String(bruto || '')) && casa(sem);
  }
  // Categoria de gasto não serve para dinheiro que entrou, e vice-versa.
  const tipoCombina = (cat, valor) => cat.tipo === 'mov' || (valor < 0 ? cat.tipo === 'gasto' : cat.tipo === 'receita');

  /** Regras dela, Pix para a própria titular e regras embutidas. Não chuta: devolve null se nada casar. */
  function classificarPorRegra(desc, valor, comGenericas = true) {
    const alvo = textoBusca(desc);
    for (const r of state.regras) {
      const c = getCat(r.catId);
      // regra feita num gasto não classifica dinheiro que entrou (e vice-versa)
      if (c && r.texto && tipoCombina(c, valor) && casaRegra(alvo, r.texto, false, true, desc)) {
        const pessoas = (r.pessoas || []).filter(getPessoa);
        return { catId: r.catId, subId: r.subId || '', origem: 'regra', pessoas, partes: partesDe(r, pessoas) };
      }
    }
    if (pareceMesmaTitularidade(norm(desc)) && getCat('transf')) return { catId: 'transf', subId: '', origem: 'regra' };
    // Para saber se quem recebe é empresa: sem o banco que o Nubank põe no fim ("... - NU PAGAMENTOS - IP").
    const quem = alvo;
    let intermediario = false;
    for (const r of comGenericas ? [...REGRAS_PADRAO, ...REGRAS_GENERICAS] : REGRAS_PADRAO) {
      if (r.sinal && Math.sign(valor) !== r.sinal) continue;
      if (r.pessoa && (intermediario || RE_EMPRESA.test(quem) || RE_CNPJ.test(desc))) continue;
      if (!casaRegra(alvo, r.texto, r.inteira)) continue;
      if (!r.catId) { intermediario = true; continue; }
      // depois de um intermediário ("RENDIMENTOS MERCADO PAGO"), só o que não depende da loja
      if (intermediario && !['transf', 'rendimentos', 'salario'].includes(r.catId)) continue;
      const rc = resolverCat(r.catId, r.subId || '');
      const c = rc && getCat(rc.catId);
      if (!c || !tipoCombina(c, valor)) continue;
      return { catId: rc.catId, subId: rc.subId, origem: 'regra' };
    }
    return null;
  }

  /**
   * Sugestão para a triagem: a regra, se houver; senão o palpite do aprendizado (nunca gravado sozinho).
   * A regra genérica ("Pix enviado" → Pix e transferências) fica por último: se ela já mandou Pix para
   * essa loja ou pessoa com outra categoria, o aprendizado sabe mais.
   */
  function classificar(desc, valor, contaId = '') {
    const porRegra = classificarPorRegra(desc, valor, false);
    if (porRegra) return porRegra;
    const p = BolsoIA.prever(state.ia, { desc: limparPrefixos(desc), valor, cartao: ehCartao(contaId) }, key => {
      const c = getCat(key.split(':')[0]);
      return Boolean(c) && tipoCombina(c, valor);
    });
    if (!p) return classificarPorRegra(desc, valor);
    const [catId, subId = ''] = p.key.split(':');
    return { catId, subId, origem: 'ia' };
  }

  /**
   * Onde está hoje uma categoria/subcategoria das regras embutidas, depois que ela mexeu na árvore:
   * subcategoria movida para outra categoria, que virou categoria, ou categoria que virou subcategoria.
   */
  function resolverCat(catId, subId = '') {
    const c = getCat(catId);
    if (c && (!subId || (c.subs || []).some(s => s.id === subId))) return { catId, subId };
    if (subId) {
      const dono = state.categorias.find(x => (x.subs || []).some(s => s.id === subId));
      if (dono) return { catId: dono.id, subId };
      if (getCat(subId)) return { catId: subId, subId: '' };
      if (c) return { catId, subId: '' };
    }
    const donoCat = state.categorias.find(x => (x.subs || []).some(s => s.id === catId));
    return donoCat ? { catId: donoCat.id, subId: catId } : null;
  }

  function getCat(catId) {
    return state.categorias.find(c => c.id === catId) || null;
  }

  function labelCat(catId, subId = '') {
    const c = getCat(catId);
    if (!c) return 'Sem categoria';
    if (subId && Array.isArray(c.subs)) {
      const s = c.subs.find(x => x.id === subId);
      if (s) return `${c.nome} · ${s.nome}`;
    }
    return c.nome;
  }

  function getConta(contaId) {
    return state.contas.find(c => c.id === contaId) || null;
  }

  /* ========================================================================
     Cálculos Financeiros, Rateio / Abate e Recorrências
     ======================================================================== */
  function valorLiquidoGasto(tx) {
    const bruto = Math.abs(Number(tx.valor) || 0);
    const abatido = Math.min(bruto, Math.max(0, Number(tx.abatido) || 0));
    return round2(Math.max(0, bruto - abatido));
  }

  function valorLiquidoEntrada(tx) {
    const bruto = Math.max(0, Number(tx.valor) || 0);
    const usado = Math.min(bruto, Math.max(0, Number(tx.usadoAbate) || 0));
    return round2(Math.max(0, bruto - usado));
  }

  function lancamentosDoMes(ym) {
    return state.lancamentos.filter(tx => (tx.data || '').startsWith(ym));
  }

  const ehCartao = contaId => getConta(contaId)?.tipo === 'cartao';
  const ehMov = tx => getCat(tx.catId)?.tipo === 'mov';
  /*
   * O que conta nos totais (DECISOES.md, item 5). Todas as telas usam estas funções:
   * gasto = saída que não é movimentação (transferência, fatura, aplicação); entrada = o mesmo para o lado de cá.
   * O valor que conta já desconta estorno, vaquinha e devolução (abatido / usadoAbate).
   */
  const ehGasto = tx => tx.valor < 0 && !ehMov(tx);
  const ehEntrada = tx => tx.valor > 0 && !ehMov(tx);
  const valorNoTotal = tx => ehGasto(tx) ? valorLiquidoGasto(tx) : ehEntrada(tx) ? valorLiquidoEntrada(tx) : 0;
  // Pagamento da fatura: inclui os cartões do Itaú, que no extrato aparecem só pelo nome ("ITAU BLACK 3110-3698")
  const RE_FATURA = /FATURA|OUROCARD|CARTAO DE CREDITO|PAGAMENTO (DE )?CARTAO|ITAU BLACK|ITAUCARD|ITAU UNICLASS|ITAU PERSONNALITE/;
  /** Pagamento da fatura do cartão saindo da conta: não é gasto novo, mas é dinheiro que saiu do banco. */
  const ehPagamentoFatura = tx =>
    tx.valor < 0 && ehMov(tx) && !ehCartao(tx.contaId) && (tx.ehFatura || RE_FATURA.test(norm(tx.desc)));

  /**
   * Dois olhares sobre o mês:
   * - Entrou / Saiu / Sobrou: o que passou nas contas bancárias, igual ao extrato. Transferências entre
   *   as próprias contas e aplicações/resgates ficam fora (movLiq); a fatura do cartão entra no Saiu
   *   no dia em que foi paga.
   * - porCat / gastos: para onde foi o dinheiro, com as compras do cartão na data da compra.
   */
  function resumoMes(ym, diaMax = 31) {
    const lista = lancamentosDoMes(ym).filter(tx => Number(tx.data.slice(8, 10)) <= diaMax);
    const r = {
      lista, entrou: 0, saiu: 0, qtdEntrou: 0, qtdSaiu: 0, rendimentos: 0, fatura: 0, movLiq: 0,
      compCartao: 0, gastos: 0, semCat: 0, porCat: {}, porSub: {}
    };

    for (const tx of lista) {
      const cat = getCat(tx.catId);
      const mov = ehMov(tx);
      const cartao = ehCartao(tx.contaId);

      if (!cartao) {
        if (tx.estornoDe) {
          r.saiu -= tx.valor;
        } else if (mov && !ehPagamentoFatura(tx)) {
          r.movLiq += tx.valor;
        } else if (tx.valor > 0) {
          r.entrou += tx.valor;
          // Rendimento automático diário (centavos) não é "uma entrada" para quem lê o painel.
          if (tx.catId === 'rendimentos' && /RENDIMENTO|REND PAGO/.test(norm(tx.desc))) r.rendimentos += tx.valor;
          else r.qtdEntrou++;
        } else {
          r.saiu -= tx.valor;
          r.qtdSaiu++;
          if (ehPagamentoFatura(tx)) r.fatura -= tx.valor;
        }
      } else if (ehGasto(tx)) {
        r.compCartao -= tx.valor;
      }

      if (ehGasto(tx)) {
        const liq = valorLiquidoGasto(tx);
        const cid = cat ? cat.id : '__sem';
        if (!cat) r.semCat++;
        r.gastos += liq;
        r.porCat[cid] = (r.porCat[cid] || 0) + liq;
        if (cat && tx.subId) r.porSub[`${cid}:${tx.subId}`] = (r.porSub[`${cid}:${tx.subId}`] || 0) + liq;
      }
    }

    for (const k of ['entrou', 'saiu', 'rendimentos', 'fatura', 'movLiq', 'compCartao', 'gastos']) r[k] = round2(r[k]);
    for (const k of Object.keys(r.porCat)) r.porCat[k] = round2(r.porCat[k]);
    for (const k of Object.keys(r.porSub)) r.porSub[k] = round2(r.porSub[k]);
    r.sobra = round2(r.entrou - r.saiu);
    return r;
  }

  function recalcularSaldoInicialPorExtrato(conta) {
    if (!conta || conta.tipo === 'cartao' || conta.saldoInicialManual) return false;
    if (typeof conta.saldoExtrato !== 'number' || !Number.isFinite(conta.saldoExtrato)) return false;
    const dtRef = conta.saldoExtratoData || '9999-12-31';
    const novoIni = round2(conta.saldoExtrato - somaConta(conta.id, dtRef));
    if (Math.abs((Number(conta.saldoInicial) || 0) - novoIni) >= 0.005) {
      conta.saldoInicial = novoIni;
      return true;
    }
    return false;
  }

  /** Soma dos lançamentos da conta até a data (inclusive). */
  function somaConta(contaId, ate = '9999-12-31') {
    return state.lancamentos
      .filter(tx => tx.contaId === contaId && tx.data <= ate)
      .reduce((acc, tx) => acc + (Number(tx.valor) || 0), 0);
  }

  const saldoEm = (conta, data) => round2((Number(conta.saldoInicial) || 0) + somaConta(conta.id, data));
  const calcularSaldoConta = conta => saldoEm(conta, '9999-12-31');
  const fimDoMes = ym => {
    const [y, m] = ym.split('-').map(Number);
    return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
  };
  const vespera = ym => fimDoMes(addMes(ym, -1));
  const somaDias = (data, n) => new Date(Date.parse(`${data}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  /** Dia do mês sem passar do último (parcela de 31/01 cai em 28/02, não em "31/02"). */
  const diaNoMes = (ym, dia) => `${ym}-${String(Math.min(Number(dia) || 1, Number(fimDoMes(ym).slice(8, 10)))).padStart(2, '0')}`;

  /** Saldo informado pelo banco (OFX) dentro do mês: o mais recente. */
  function saldoExtratoNoMes(conta, ym) {
    const datas = Object.keys(conta.saldos || {}).filter(d => d.startsWith(ym)).sort();
    const d = datas.pop();
    return d ? { data: d, valor: conta.saldos[d] } : null;
  }

  function parcelasFuturasNoMes(ym) {
    const jaNoMes = lancamentosDoMes(ym);
    const futuros = [];
    const hoje = hojeStr();

    for (const tx of jaNoMes) {
      if (tx.data > hoje && tx.valor < 0) {
        futuros.push({
          id: tx.id,
          data: tx.data,
          desc: tx.desc,
          valor: Math.abs(tx.valor),
          catId: tx.catId,
          parcela: tx.parcela || '',
          real: true
        });
      }
    }

    const [yAlvo, mAlvo] = ym.split('-').map(Number);
    const idxAlvo = yAlvo * 12 + (mAlvo - 1);

    for (const tx of state.lancamentos) {
      if (!tx.parcela || tx.valor >= 0) continue;
      const pm = String(tx.parcela).match(/^(\d+)\s*(?:\/|de)\s*(\d+)$/i);
      if (!pm) continue;
      const atual = Number(pm[1]);
      const total = Number(pm[2]);
      if (total <= 1 || atual >= total) continue;

      const [yt, mt] = (tx.data || '').split('-').map(Number);
      if (!yt || !mt) continue;
      const diffMeses = idxAlvo - (yt * 12 + (mt - 1));
      const parcAlvo = atual + diffMeses;
      if (diffMeses <= 0 || parcAlvo > total) continue;

      const chaveNorm = norm(tx.desc).slice(0, 20);
      const existe = jaNoMes.some(x =>
        Math.abs(Math.abs(x.valor) - Math.abs(tx.valor)) < 0.05 &&
        norm(x.desc).slice(0, 20) === chaveNorm
      );
      if (existe) continue;

      const dia = (tx.data || '2026-01-10').slice(8, 10);
      futuros.push({
        id: `proj_${tx.id}_${parcAlvo}`,
        data: diaNoMes(ym, dia),
        desc: tx.desc,
        valor: Math.abs(tx.valor),
        catId: tx.catId,
        parcela: `${parcAlvo}/${total}`,
        real: false
      });
    }

    return futuros.sort((a, b) => a.data.localeCompare(b.data));
  }

  const RE_TRANSF = /PIX|TED|DOC|TEV|TRANSF|FATURA|PAGAMENTO|RESGATE|APLIC/;
  const RE_ESTORNO = /ESTORN|DEVOLU|DEVOLVID|\bDEV PIX\b|REEMBOLS|CANCELAMENTO|CHARGEBACK|REJEITAD|NAO EFETUAD|INFORMADO ESTA INVALID|CHAVE INVALID|DADOS INVALID/;
  const PALAVRAS_ESTORNO = new Set(('ESTORNO ESTORNADO DEVOLUCAO DEVOLVIDO DEVOLVIDA REEMBOLSO CANCELAMENTO CHARGEBACK ' +
    'REJEITADO NAO EFETUADO ERRO ENVIO DEV PELO PELA VIA NUPAY ENVIADA RECEBIDA RECEBIDO ' +
    'CPF CNPJ INFORMADO ESTA INVALIDO INVALIDA CHAVE DADOS').split(' '));
  const nomeDoLancamento = tx => {
    const d = semBancoDestino(tx.descHash || tx.desc);
    const parte = d.includes(' · ') ? d.split(' · ')[0] : d;
    return new Set(BolsoIA.tokens(parte).filter(w => !PALAVRAS_ESTORNO.has(w)));
  };

  /**
   * Desfaz o abatimento automático de um estorno quando ela mudou a categoria do estorno ou excluiu
   * um dos dois lançamentos (senão a compra ficaria abatida para sempre). Devolve os alterados.
   */
  function desfazerEstornosSoltos() {
    const mudados = [];
    const porId = new Map(state.lancamentos.map(tx => [tx.id, tx]));
    for (const e of state.lancamentos) {
      if (!e.estornoDe) continue;
      const alvo = porId.get(e.estornoDe);
      const mudouCategoria = e.catOrigem === 'usuario' && e.catId !== 'transf';
      if (alvo && !mudouCategoria && !ehMov(alvo)) continue;
      if (alvo) {
        alvo.abatido = round2(Math.max(0, (Number(alvo.abatido) || 0) - (Number(e.usadoAbate) || 0)));
        delete alvo.estornoPor;
        mudados.push(alvo);
      }
      e.usadoAbate = 0;
      delete e.estornoDe;
      // sem a compra (ou ligado a transferência), o estorno não pode ficar como "Transferência" sem par
      if (!mudouCategoria && e.catOrigem === 'auto') Object.assign(e, { catId: '', subId: '', catOrigem: '' });
      mudados.push(e);
    }
    for (const g of state.lancamentos) {
      if (!g.estornoPor) continue;
      const e = porId.get(g.estornoPor);
      if (e && e.estornoDe === g.id) continue;
      g.abatido = 0;
      delete g.estornoPor;
      mudados.push(g);
    }
    return mudados;
  }

  /**
   * Liga cada estorno à compra que ele desfaz (nunca a uma aplicação ou transferência): mesmo valor, mesma
   * conta, antes do estorno e (a) com alguma palavra do nome em comum, até 60 dias antes; ou (b) quando um
   * dos dois não tem nome, até 3 dias antes
   * ("Pix não efetuado" logo depois do Pix). Fica a mais perto na data. Só valor inteiro: estorno
   * parcial fica para ela abater à mão. Não mexe em estorno que ela classificou (a compra pode ter sido
   * classificada por ela: só ganha o abatimento). Devolve os alterados.
   */
  function estornosAbatidos() {
    const mudados = [];
    const dia = tx => Date.parse(`${tx.data}T12:00:00Z`) / 86400000;
    const nome = nomeDoLancamento;
    const estornos = state.lancamentos.filter(e => e.valor > 0 && e.catOrigem !== 'usuario' && e.catOrigem !== 'antigo' && !(e.usadoAbate > 0)
      && RE_ESTORNO.test(norm(e.desc)));
    for (const e of estornos.sort((a, b) => a.data.localeCompare(b.data))) {
      const nomeE = nome(e);
      const alvo = state.lancamentos
        .filter(g => g.valor < 0 && g.contaId === e.contaId && Math.abs(g.valor + e.valor) <= 0.01
          && !(g.abatido > 0) && !ehMov(g) && dia(g) <= dia(e))
        .filter(g => {
          const dias = dia(e) - dia(g);
          const nomeG = nome(g);
          if ([...nomeG].some(w => nomeE.has(w))) return dias <= 60;
          // sem nome em comum: só se um dos dois não tiver nome ("Pix não efetuado"), e logo depois
          return (!nomeE.size || !nomeG.size) && dias <= 3;
        })
        .sort((a, b) => dia(b) - dia(a))[0];
      if (!alvo) continue;
      alvo.abatido = round2(Math.abs(alvo.valor));
      alvo.estornoPor = e.id;
      Object.assign(e, { usadoAbate: round2(e.valor), estornoDe: alvo.id, catId: 'transf', subId: '', catOrigem: 'auto' });
      mudados.push(alvo, e);
    }
    return mudados;
  }

  /**
   * Marca como "Transferência / Fatura" a saída de uma conta que entra em outra (mesmo valor, até 3 dias)
   * e o pagamento que bate com o total de compras do cartão no mês. Nunca mexe no que ela classificou.
   * Devolve os lançamentos alterados.
   */
  function conciliarTransferencias() {
    if (!getCat('transf')) return [];
    const livre = tx => tx.catOrigem !== 'usuario' && tx.catOrigem !== 'antigo' && !tx.estornoDe && !tx.estornoPor
      && RE_TRANSF.test(norm(tx.desc));
    const dia = tx => Date.parse(`${tx.data}T12:00:00Z`) / 86400000;
    const mudados = new Set();
    const marcar = (tx, fatura = false) => {
      if (tx.catId === 'transf' && (!fatura || tx.ehFatura)) return;
      Object.assign(tx, { catId: 'transf', subId: '', catOrigem: 'auto' });
      if (fatura) tx.ehFatura = true;
      mudados.add(tx);
    };

    // 0. Estorno, devolução ou Pix rejeitado abate a compra de mesmo valor na mesma conta (como o "Abater"
    //    feito à mão): a compra que voltou não conta como gasto, nem o dinheiro de volta como entrada.
    for (const tx of desfazerEstornosSoltos()) mudados.add(tx);
    for (const tx of estornosAbatidos()) mudados.add(tx);

    // 1. Saída numa conta com entrada de mesmo valor em outra. Só vale para Pix/TED sem categoria de loja
    //    (aplicação, quadra, mercado... já classificados por regra ficam de fora) e, quando os dois lados
    //    trazem nome, com um nome em comum ("Carlos Eduardo Lima Souza" no Nubank e "PIX TRANSF Carlos"
    //    no Itaú). Nos extratos de teste, só pelo valor e pela data, 13 de 31 pares eram de outras pessoas.
    const livreTransf = tx => livre(tx) && !tx.estornoDe && !tx.estornoPor && !(tx.usadoAbate > 0)
      && !(tx.catOrigem === 'regra' && tx.catId && tx.catId !== 'pix'
        && !(tx.catId === 'transf' && /\b(PIX|TED|DOC|TEV|TRANSF)/.test(norm(tx.desc)) && !/APLIC|RESGATE|FATURA/.test(norm(tx.desc))));
    const nomes = tx => {
      // "NOME · tipo" (Nubank limpo, BB) ou "Transferência enviada pelo Pix - NOME" (Nubank original)
      const d = semBancoDestino(tx.descHash || tx.desc);
      const parte = d.includes(' · ') ? d.split(' · ')[0] : d.split(' - ').pop();
      return BolsoIA.tokens(parte).filter(w => !/^(PELO|PELA|ENVIADA|RECEBIDA|QRS|TEF|CXE)$/.test(w));
    };
    const mesmoNome = (a, b) => {
      const na = nomes(a);
      const nb = nomes(b);
      const porRegra = [a, b].some(tx => tx.catOrigem === 'regra' && tx.catId === 'transf');
      if (!na.length || !nb.length) return !porRegra;
      return na.some(w => nb.includes(w));
    };
    // Pares que versões antigas fizeram só pelo valor e pela data (sem nome em comum): ao abrir, o par
    // automático que não tem mais um par válido volta a ficar sem categoria (as regras e o par certo o refazem).
    // Não mexe em fatura, cartão, estorno nem no que ela classificou.
    const autoPar = state.lancamentos.filter(tx => tx.catOrigem === 'auto' && tx.catId === 'transf' && !tx.ehFatura
      && !tx.estornoDe && !tx.estornoPor && !(tx.usadoAbate > 0) && !ehCartao(tx.contaId));
    for (const a of autoPar) {
      const temPar = autoPar.some(b => b !== a && b.contaId !== a.contaId && Math.abs(b.valor + a.valor) <= 0.02
        && Math.abs(dia(b) - dia(a)) <= 3 && mesmoNome(a, b));
      if (!temPar) {
        Object.assign(a, { catId: '', subId: '', catOrigem: '' });
        mudados.add(a);
      }
    }

    const entradas = state.lancamentos.filter(b => b.valor > 0 && livreTransf(b));
    const usadas = new Set();
    for (const a of state.lancamentos) {
      if (a.valor >= 0 || !livreTransf(a)) continue;
      const par = entradas
        .filter(b => !usadas.has(b.id) && b.contaId !== a.contaId &&
          Math.abs(b.valor + a.valor) <= 0.02 && Math.abs(dia(b) - dia(a)) <= 3 && mesmoNome(a, b))
        .sort((x, y) => Math.abs(dia(x) - dia(a)) - Math.abs(dia(y) - dia(a)))[0];
      if (!par) continue;
      usadas.add(par.id);
      marcar(a, ehCartao(par.contaId));
      marcar(par);
    }

    // 2. Pagamento na conta que bate com o total de compras do cartão no mês (ou no mês seguinte)
    for (const cc of state.contas.filter(c => c.tipo === 'cartao')) {
      const porMes = new Map();
      for (const tx of state.lancamentos) {
        if (tx.contaId !== cc.id || !(ehGasto(tx) || tx.estornoDe)) continue;
        const ym = tx.data.slice(0, 7);
        porMes.set(ym, round2((porMes.get(ym) || 0) - tx.valor));
      }
      for (const [ym, total] of porMes) {
        if (total < 10) continue;
        const pgto = state.lancamentos.find(tx =>
          tx.valor < 0 && !ehCartao(tx.contaId) && livre(tx) &&
          [ym, addMes(ym, 1)].includes(tx.data.slice(0, 7)) && Math.abs(total + tx.valor) <= 0.05);
        if (pgto) marcar(pgto, true);
      }
    }
    return [...mudados];
  }

  /* ========================================================================
     Renderização Geral e Navegação
     ======================================================================== */
  function irPara(view) {
    state.view = view;
    $$('.view').forEach(sec => {
      sec.hidden = sec.dataset.view !== view;
    });
    $$('.tabs button').forEach(btn => {
      btn.classList.toggle('on', btn.dataset.go === view);
    });
    const navMes = $('#mesNav');
    if (navMes) {
      navMes.style.visibility = (view === 'importar' || view === 'ajustes') ? 'hidden' : 'visible';
    }
    render();
  }

  function render() {
    const lbl = $('#mesLabel');
    if (lbl) lbl.textContent = labelMes(state.mes);

    const avisoEx = $('#avisoExemplo');
    if (avisoEx) avisoEx.hidden = !state.exemplo;

    if (state.view === 'painel') renderPainel();
    else if (state.view === 'lancamentos') renderLancamentos();
    else if (state.view === 'orcamento') renderOrcamento();
    else if (state.view === 'ajustes') renderAjustes();
    else if (state.view === 'importar') renderHistoricoImport();
  }

  /* ========================================================================
     Renderização: Painel do Mês
     ======================================================================== */
  function irParaLancamentos({ cat = '', conta = '', sem = false, tipo = '' } = {}) {
    state.fTipo = tipo;
    // monta as opções do filtro antes de escolher (sem isso, a primeira ida caía em "Todas as categorias")
    popularFiltrosLancamentos();
    $('#fCat').value = cat;
    $('#fConta').value = conta;
    $('#fSem').checked = sem;
    $('#busca').value = '';
    irPara('lancamentos');
  }

  function aviso(id, html, botoes) {
    const el = $(id);
    el.hidden = !html;
    if (!html) return;
    el.innerHTML = `<span>${html}</span><span class="row">${botoes.map((b, i) =>
      `<button type="button" class="${i ? 'lnk' : 'btn sm'}" data-i="${i}">${esc(b.txt)}</button>`).join('')}</span>`;
    $$('button[data-i]', el).forEach(btn => { btn.onclick = botoes[Number(btn.dataset.i)].acao; });
  }

  function renderPainel() {
    const vazio = $('#vazio');
    const painel = $('#painel');
    if (!state.exemplo && state.lancamentos.length === 0) {
      vazio.hidden = false;
      painel.hidden = true;
      return;
    }
    vazio.hidden = true;
    painel.hidden = false;

    const res = resumoMes(state.mes);

    const antigos = state.lancamentos.filter(tx => tx.catOrigem === 'antigo').length;
    aviso('#avisoRefazer', antigos
      ? `<b>A classificação automática melhorou.</b> ${antigos} lançamentos foram classificados pela versão anterior, que errava bastante (boletos da escola em Saúde, por exemplo). Refazer apaga essas categorias e reaplica só as regras; o que não tiver regra volta para você classificar.`
      : '', [
      { txt: 'Refazer agora', acao: refazerClassificacaoAntiga },
      { txt: 'Manter como está', acao: manterClassificacaoAntiga }
    ]);

    const ultBk = Number(localStorage.getItem('bolso-ultimo-backup') || 0);
    const diasSemBk = ultBk ? Math.floor((Date.now() - ultBk) / 86400000) : 999;
    aviso('#avisoBackup', !state.exemplo && state.lancamentos.length >= 25 && diasSemBk > 30
      ? (ultBk ? `Última cópia de segurança há ${diasSemBk} dias.` : 'Você ainda não salvou uma cópia de segurança dos seus dados.')
      : '', [{ txt: 'Salvar cópia', acao: exportarBackup }]);

    aviso('#avisoRevisar', res.semCat
      ? `<b>${res.semCat} ${res.semCat === 1 ? 'gasto' : 'gastos'}</b> sem categoria`
      : '', [
      { txt: 'Classificar um por um', acao: () => classificarUmPorUm() },
      { txt: 'Ver lista', acao: () => irParaLancamentos({ sem: true }) }
    ]);

    const meses = mesesDoPainel();
    const cores = coresCategorias(meses);
    renderSaldoCard(meses);
    renderEntrouSaiu(res);
    renderContasStrip();
    renderPrevisaoCard();
    renderPrecoCard();
    renderRateioCard();
    renderFuturoCard(parcelasFuturasNoMes(state.mes));
    renderHistoricoCard();
    renderPessoasCard();
    renderCategoriasCard(res, cores);
    renderOrcamentoCard(res, state.mes === mesAtualStr());
    renderMaioresCard();
  }

  /* ---------- Saldo das contas: o box do topo, as tabelas mês a mês e o gráfico usam as mesmas contas ---------- */
  const contasBanco = () => state.contas.filter(c => c.tipo !== 'cartao');
  const saldoTotalEm = data => round2(contasBanco().reduce((acc, c) => acc + saldoEm(c, data), 0));
  const ateNoMes = m => (m === mesAtualStr() ? hojeStr() : fimDoMes(m));
  const dataBR = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const semRS = v => moed(v).replace(/R\$\s?/, '');
  const apelido = c => /BRASIL/i.test(c.nome) ? 'BB'
    : c.nome.replace(/\s*\(.*\)$/, '').replace(/^Banco\s+/i, '').replace(/\s+S\.?A\.?$/i, '');
  const nomeCurto = c => c.nome.replace(/\s*\(.*\)$/, '').replace(/\s+S\.?A\.?$/i, '');

  /**
   * Uma linha da tabela: saldo no início, entradas, saídas e saldo no fim do mês.
   * Sem conta = soma das contas bancárias; as transferências entre elas se anulam e ficam de fora.
   */
  function linhaSaldo(m, conta = null) {
    if (conta) {
      const doM = lancamentosDoMes(m).filter(tx => tx.contaId === conta.id);
      const ext = saldoExtratoNoMes(conta, m);
      return {
        m,
        ini: saldoEm(conta, vespera(m)),
        ent: round2(doM.filter(tx => tx.valor > 0).reduce((acc, tx) => acc + tx.valor, 0)),
        sai: round2(doM.filter(tx => tx.valor < 0).reduce((acc, tx) => acc - tx.valor, 0)),
        fim: saldoEm(conta, ateNoMes(m)),
        ext,
        confere: Boolean(ext) && Math.abs(saldoEm(conta, ext.data) - ext.valor) < 0.01
      };
    }
    const r = resumoMes(m);
    return {
      m,
      ini: saldoTotalEm(vespera(m)),
      ent: round2(r.entrou + Math.max(r.movLiq, 0)),
      sai: round2(r.saiu + Math.max(-r.movLiq, 0)),
      fim: saldoTotalEm(ateNoMes(m))
    };
  }

  /** Até 6 meses com lançamento, terminando no mês aberto. */
  function mesesDoPainel() {
    // Começa no primeiro mês com extrato bancário (compras antigas do cartão sozinhas não abrem um mês).
    const bancos = new Set(contasBanco().map(c => c.id));
    const base = bancos.size ? state.lancamentos.filter(tx => bancos.has(tx.contaId)) : state.lancamentos;
    const primeiro = base.reduce((min, tx) => (tx.data < min ? tx.data : min), '9999').slice(0, 7);
    const lista = [];
    for (let i = 5; i >= 0; i--) {
      const m = addMes(state.mes, -i);
      if (m >= primeiro) lista.push(m);
    }
    return lista.length ? lista : [state.mes];
  }

  /**
   * Cor de cada categoria pelo peso nos meses do painel: a maior fica com a 1ª cor da paleta, e assim por diante.
   * Cores bem diferentes entre si e as mesmas no gráfico e na lista. Da 8ª em diante, cinza ("Outros").
   */
  const PALETA = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)'];
  function coresCategorias(meses) {
    const soma = {};
    for (const m of meses) {
      for (const [cid, v] of Object.entries(resumoMes(m).porCat)) if (cid !== '__sem') soma[cid] = (soma[cid] || 0) + v;
    }
    const mapa = { __sem: 'var(--c-sem)' };
    Object.entries(soma).sort((a, b) => b[1] - a[1]).forEach(([cid], i) => { mapa[cid] = PALETA[i] || 'var(--c-out)'; });
    return mapa;
  }
  const corDe = (cores, cid) => cores[cid] || 'var(--c-out)';
  /** Cor de uma categoria em qualquer tela: gastos com a paleta do painel, entradas em verde, movimentações em cinza. */
  function corCategoria(cores, cid) {
    const c = getCat(cid);
    if (!c) return 'var(--aviso-fg)';
    if (c.tipo === 'receita') return 'var(--pos)';
    if (c.tipo === 'mov') return 'var(--mut)';
    return corDe(cores, cid);
  }
  const mesNome = m => labelMes(m).split(' ')[0];
  const milhar = v => (v >= 0 ? '+' : '−') + (Math.abs(v) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mil';

  /** Bloco roxo do topo: quanto ela tem nas contas, quanto mudou no mês e o ritmo dos gastos do mês. */
  function renderSaldoCard(meses) {
    const el = $('#cardSaldo');
    const bancos = contasBanco();
    el.hidden = !bancos.length;
    if (!bancos.length) return;
    const l = linhaSaldo(state.mes);
    const dif = round2(l.fim - l.ini);
    // Embaixo do saldo, o ritmo dos gastos do mês comparado com a média dos meses anteriores.
    el.innerHTML = `
      <div class="cd-top"><span class="cd-lb">Dinheiro nas contas</span>${bancos.length > 1 ? `<span class="cd-lb">${bancos.map(apelido).join(' + ')}</span>` : ''}</div>
      <p class="saldo-big num">${moed(l.fim)}</p>
      <span class="pilula ${dif < 0 ? 'p-neg' : 'p-pos'} num">${dif < 0 ? '−' : '+'}${moed(Math.abs(dif))} ${state.mes === mesAtualStr() ? 'neste mês' : `em ${mesNome(state.mes).toLowerCase()}`}</span>
      ${graficoRitmo()}`;
  }

  function renderEntrouSaiu(res) {
    const el = $('#cardES');
    el.innerHTML = `
      <button type="button" class="cd cd-ent" data-tipo="ent"><span class="cd-lb">Entrou</span><span class="es-v num">${moed(res.entrou, true)}</span>
        <span class="cd-lb">${res.qtdEntrou} ${res.qtdEntrou === 1 ? 'entrada' : 'entradas'}${res.rendimentos > 0 ? ' + rendimentos' : ''}</span></button>
      <button type="button" class="cd cd-sai" data-tipo="sai"><span class="cd-lb">Saiu</span><span class="es-v num">${moed(res.saiu, true)}</span></button>`;
    $$('[data-tipo]', el).forEach(b => { b.onclick = () => irParaLancamentos({ tipo: b.dataset.tipo }); });
  }

  /**
   * Fatura do cartão, olhando a partir do mês aberto:
   * - aberta: o que ainda vai ser pago. Se a última fatura importada não foi paga, é ela; se já foi,
   *   são as compras feitas depois dela (a próxima fatura, que pode estar incompleta até ser importada).
   * - ultima: a última fatura importada e quando foi paga.
   * Sem faturas importadas por arquivo (nome com o vencimento), usa o ciclo pelo dia de fechamento.
   */
  function faturaDoCartao(c, ym) {
    const doCartao = state.lancamentos.filter(tx => tx.contaId === c.id && (!ehMov(tx) || tx.estornoDe));
    const total = lista => round2(lista.reduce((acc, tx) => acc - tx.valor, 0));
    const nomeMes = v => labelMes(v.slice(0, 7)).split(' ')[0].toLowerCase();
    const vencs = [...new Set(doCartao.map(tx => tx.fatura).filter(Boolean))].filter(v => v <= fimDoMes(addMes(ym, 1))).sort();

    if (vencs.length) {
      const venc = vencs.pop();
      const itens = doCartao.filter(tx => tx.fatura === venc);
      const valor = total(itens);
      const dia = d => Date.parse(`${d}T12:00:00Z`) / 86400000;
      const perto = tx => dia(tx.data) - dia(venc) <= 10 && dia(venc) - dia(tx.data) <= 25;
      const pgto = state.lancamentos.find(tx => perto(tx) && tx.data <= ateNoMes(ym) && (
        (ehPagamentoFatura(tx) && Math.abs(tx.valor + valor) <= 0.05) ||
        (tx.contaId === c.id && tx.valor > 0 && ehMov(tx) && Math.abs(tx.valor - valor) <= 0.05)));
      const ultima = { venc, valor, pgto, titulo: `fatura de ${nomeMes(venc)}` };
      if (!pgto) return { aberta: { valor, venc, completa: true, titulo: `Fatura de ${nomeMes(venc)} · vence ${dataBR(venc)}` }, ultima: null };

      const ultimaCompra = itens.map(tx => tx.data).sort().pop() || venc;
      const depois = doCartao.filter(tx => !tx.fatura && tx.data > ultimaCompra && tx.data <= ateNoMes(ym));
      const proxVenc = `${addMes(venc.slice(0, 7), 1)}-${venc.slice(8, 10)}`;
      return {
        aberta: { valor: total(depois), venc: proxVenc, completa: false, n: depois.length, desde: ultimaCompra,
          titulo: `Fatura de ${nomeMes(proxVenc)} · vence ${dataBR(proxVenc)}` },
        ultima
      };
    }

    const diaF = Math.min(Number(c.fechaDia) || 20, 28);
    const fecha = m => `${m}-${String(diaF).padStart(2, '0')}`;
    const ate = ym === mesAtualStr() && hojeStr() > fecha(ym) ? fecha(addMes(ym, 1)) : fecha(ym);
    const de = fecha(addMes(ate.slice(0, 7), -1));
    const itens = doCartao.filter(tx => tx.data > de && tx.data <= ate);
    return { aberta: { valor: total(itens), venc: '', completa: false, ciclo: true, titulo: `Fatura que fecha ${dataBR(ate)}` }, ultima: null };
  }

  /** Contas em linhas (nome à esquerda, valor à direita): bancos com o saldo e o cartão com a fatura em aberto. */
  function renderContasStrip() {
    const el = $('#contasStrip');
    el.hidden = !state.contas.length;
    if (!state.contas.length) return;
    const linhas = state.contas.map(c => {
      if (c.tipo === 'cartao') {
        const { aberta, ultima } = faturaDoCartao(c, state.mes);
        const sub = aberta.completa ? `a pagar até ${dataBR(aberta.venc)}`
          : ultima ? `fatura aberta · última paga em ${dataBR(ultima.pgto.data)}` : 'fatura aberta';
        return `<button type="button" class="cr" data-conta="${esc(c.id)}"><span>${esc(nomeCurto(c))}<small>${sub}</small></span><span class="cr-v num">${moed(aberta.valor)}</span></button>`;
      }
      const l = linhaSaldo(state.mes, c);
      const ok = l.ext ? (l.confere ? '<small class="ok">✓ igual ao extrato</small>' : '<small class="ng">diferente do extrato</small>') : '';
      return `<button type="button" class="cr" data-conta="${esc(c.id)}"><span>${esc(nomeCurto(c))}${ok}</span><span class="cr-v num ${l.fim < 0 ? 'neg' : ''}">${moed(l.fim)}</span></button>`;
    }).join('');
    el.innerHTML = `<span class="cd-lb">Contas</span>${linhas}`;
    $$('[data-conta]', el).forEach(b => { b.onclick = () => irParaLancamentos({ conta: b.dataset.conta }); });
  }

  function renderRateioCard() {
    const el = $('#cardRateio');
    const pendentes = state.lancamentos.filter(tx =>
      tx.valor < 0 && Number(tx.rateioEsperado) > (Number(tx.abatido) || 0) + 0.01
    );
    if (!pendentes.length) {
      el.hidden = true;
      return;
    }
    const totalFalta = pendentes.reduce((acc, tx) =>
      acc + (Number(tx.rateioEsperado) - (Number(tx.abatido) || 0)), 0
    );
    el.hidden = false;
    el.innerHTML = `
      <div class="card-h">
        <h2>Rateios a receber</h2>
        <span class="num pos" style="font-weight:700">${moed(totalFalta)}</span>
      </div>
      <p class="mut">Gastos divididos aguardando reembolso. Quando o Pix entrar, toque em <b>Rateio / Abater</b> na entrada para abater o valor.</p>
      <ul class="fixas-lista">
        ${pendentes.slice(0, 4).map(tx => {
          const falta = round2(Number(tx.rateioEsperado) - (Number(tx.abatido) || 0));
          return `
            <li data-id="${esc(tx.id)}" style="cursor:pointer">
              <span class="fn">${esc(tx.desc)}<small>${tx.data.slice(8, 10)}/${tx.data.slice(5, 7)} · ${esc(labelCat(tx.catId, tx.subId))}</small></span>
              <span class="fv num pos">+ ${moed(falta)}</span>
            </li>
          `;
        }).join('')}
      </ul>
    `;
    $$('li[data-id]', el).forEach(li => {
      li.onclick = () => {
        const tx = state.lancamentos.find(x => x.id === li.dataset.id);
        if (tx) abrirModalLancamento(tx);
      };
    });
  }

  function renderFuturoCard(futuros) {
    const el = $('#cardFuturo');
    if (!futuros.length) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    const tot = futuros.reduce((acc, f) => acc + f.valor, 0);
    el.innerHTML = `
      <div class="card-h">
        <h2>Próximos lançamentos e parcelas</h2>
        <span class="mut num">${moed(tot)}</span>
      </div>
      <ul class="fixas-lista">
        ${futuros.slice(0, 6).map(f => `
          <li>
            <span class="fn">
              <span>${esc(f.desc)} ${f.parcela ? `<span class="parc-tag">${esc(f.parcela)}</span>` : ''}</span>
              <small>Dia ${f.data.slice(8, 10)}/${f.data.slice(5, 7)} · ${f.real ? 'Agendado' : 'Parcela prevista'}</small>
            </span>
            <span class="fv num">${moed(f.valor)}</span>
          </li>
        `).join('')}
      </ul>
    `;
  }

  /* ---------- Previsão do saldo no fim do mês ---------- */
  const diaDe = d => Number(d.slice(8, 10));
  const mediana = arr => {
    const a = [...arr].sort((x, y) => x - y);
    const m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };
  const somaValores = lista => round2(lista.reduce((acc, tx) => acc + tx.valor, 0));

  /**
   * Quanto deve haver nas contas no fim do mês atual, se ele seguir como os anteriores:
   *   saldo de hoje
   * ± contas fixas que ainda não entraram ou saíram este mês (aluguel, escola, plano, salário fixo…)
   * − a fatura do cartão que vence até o fim do mês e ainda não foi paga
   * + o resto que costuma entrar e − o resto que costuma sair do dia seguinte até o fim do mês
   *   (a mediana dos meses anteriores, nos mesmos dias do mês: pega o jeito do mês, como renda que
   *   chega em vários Pix ou contas que se concentram no começo).
   * Conta fixa = mesmo nome (2 primeiras palavras), no máximo 2 vezes por mês, em pelo menos 2 dos 3
   * meses anteriores, com valor parecido (até 25% ou R$ 30 da mediana). Ela pode tirar uma da conta
   * (fica em fixasOcultas).
   */
  function previsaoDoMes(hoje = hojeStr()) {
    const ym = hoje.slice(0, 7);
    const bancos = contasBanco();
    if (state.exemplo || !bancos.length) return null;
    const ids = new Set(bancos.map(c => c.id));
    const fim = fimDoMes(ym);
    const diaHoje = diaDe(hoje);
    const diasRest = diaDe(fim) - diaHoje;
    // Sem cartão importado, o pagamento da fatura é só mais uma saída da conta (e costuma ser a maior do mês)
    const semCartao = !state.contas.some(c => c.tipo === 'cartao');
    const conta = tx => ids.has(tx.contaId) && tx.catId !== 'rendimentos' && (!ehMov(tx) || (semCartao && ehPagamentoFatura(tx)));
    const hist = [1, 2, 3].map(i => addMes(ym, -i))
      .filter(m => state.lancamentos.some(tx => ids.has(tx.contaId) && tx.data.startsWith(m)));
    if (!hist.length) return null;

    const chave = tx => `${tx.valor > 0 ? '+' : '-'}${BolsoIA.textoRegra(tx.desc, 2)}`;
    const grupos = new Map();
    for (const tx of state.lancamentos) {
      const m = (tx.data || '').slice(0, 7);
      if (!conta(tx) || tx.data > hoje || (m !== ym && !hist.includes(m))) continue;
      const k = chave(tx);
      if (!grupos.has(k)) grupos.set(k, new Map());
      const g = grupos.get(k);
      if (!g.has(m)) g.set(m, []);
      g.get(m).push(tx);
    }

    const fixas = [];
    const fixasChaves = new Set();
    if (hist.length >= 2) {
      for (const [k, g] of grupos) {
        const meses = hist.filter(m => g.has(m));
        if (meses.length < 2 || meses.some(m => g.get(m).length > 2)) continue;
        const totais = meses.map(m => somaValores(g.get(m)));
        const valor = round2(mediana(totais));
        if (Math.abs(valor) < 5) continue;
        if (totais.some(t => Math.abs(t - valor) > Math.max(30, Math.abs(valor) * 0.25))) continue;
        fixasChaves.add(k);
        const jaNoMes = somaValores(g.get(ym) || []);
        if (Math.abs(jaNoMes) >= Math.abs(valor) * 0.5) continue;
        const dia = Math.round(mediana(meses.flatMap(m => g.get(m).map(tx => diaDe(tx.data)))));
        if (dia < diaHoje - 5) continue; // passou bem do dia de sempre: este mês talvez não venha
        const ultimo = g.get(meses[0])[0];
        fixas.push({ chave: k, desc: ultimo.desc, catId: ultimo.catId, valor: round2(valor - jaNoMes), dia: Math.min(Math.max(dia, diaHoje), diaDe(fim)) });
      }
    }
    const ocultas = new Set(state.fixasOcultas || []);
    const contam = fixas.filter(f => !ocultas.has(f.chave)).sort((a, b) => a.dia - b.dia);

    // Fatura do cartão que vence até o fim do mês e ainda não foi paga (ou a parte já conhecida dela)
    const faturas = [];
    for (const c of state.contas.filter(x => x.tipo === 'cartao')) {
      const { aberta } = faturaDoCartao(c, ym);
      if (aberta.venc && aberta.venc <= fim && aberta.valor > 0) {
        faturas.push({ desc: nomeCurto(c), valor: aberta.valor, dia: Math.max(diaDe(aberta.venc), diaHoje), parcial: !aberta.completa });
      }
    }

    // O resto (fora contas fixas e fatura): quanto entrou e saiu depois deste dia em cada mês anterior.
    // Gastos se repetem bem (com os dados da usuária, erro médio de 10% no que ainda ia sair); entradas que
    // não são fixas variam demais (renda de autônoma), então ficam fora do número e viram uma faixa.
    const cenarios = hist.map(m => {
      const corte = diaDe(fimDoMes(m)) - diasRest;
      const l = state.lancamentos.filter(tx => conta(tx) && tx.data.startsWith(m) && diaDe(tx.data) > corte && !fixasChaves.has(chave(tx)));
      return {
        ent: round2(l.filter(tx => tx.valor > 0).reduce((a, tx) => a + tx.valor, 0)),
        sai: round2(l.filter(tx => tx.valor < 0).reduce((a, tx) => a + valorLiquidoGasto(tx), 0))
      };
    });
    const diaADia = round2(mediana(cenarios.map(c => c.sai)));
    const ents = cenarios.map(c => c.ent);

    const saldoHoje = saldoTotalEm(hoje);
    const entra = round2(contam.filter(f => f.valor > 0).reduce((a, f) => a + f.valor, 0));
    const sai = round2(-contam.filter(f => f.valor < 0).reduce((a, f) => a + f.valor, 0));
    const fatura = round2(faturas.reduce((a, f) => a + f.valor, 0));
    const previsto = round2(saldoHoje + entra - sai - fatura - diaADia);
    const comEntradas = { min: round2(previsto + Math.min(...ents)), max: round2(previsto + Math.max(...ents)) };

    // Menor saldo até o fim do mês (ex.: o aluguel sai antes de o dinheiro entrar), com o resto
    // espalhado igual pelos dias que faltam
    let s = saldoHoje;
    let menor = { valor: saldoHoje, data: hoje };
    const porDia = diasRest > 0 ? -diaADia / diasRest : 0;
    for (let d = diaHoje + 1; d <= diaDe(fim); d++) {
      s += porDia;
      for (const f of contam) if (f.dia === d) s += f.valor;
      for (const f of faturas) if (f.dia === d) s -= f.valor;
      if (s < menor.valor) menor = { valor: round2(s), data: `${ym}-${String(d).padStart(2, '0')}` };
    }
    return {
      // último dia com extrato nas contas: se ficou para trás, a previsão conta como futuro o que já passou
      ultimoExtrato: state.lancamentos.filter(tx => ids.has(tx.contaId) && (tx.fitid || tx.hashImport) && tx.data <= hoje).reduce((m, tx) => (tx.data > m ? tx.data : m), ''),
      fim, saldoHoje, previsto, comEntradas, entra, sai, fatura, diaADia, diasRest, meses: hist.length,
      desde: diaHoje + 1, fixas: contam, ocultas: fixas.filter(f => ocultas.has(f.chave)), faturas, menor
    };
  }

  function renderPrevisaoCard() {
    const el = $('#cardPrevisao');
    const p = state.mes === mesAtualStr() ? previsaoDoMes() : null;
    el.hidden = !p || p.diasRest <= 0;
    if (el.hidden) return;
    const linha = (rot, sub, v, extra = '') => `
      <div class="pv-l"><span>${rot}${sub ? `<small>${sub}</small>` : ''}</span><span class="pv-v num ${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${moed(Math.abs(v))}${extra}</span></div>`;
    const fixa = f => linha(esc(nomeDe(f.desc)), `dia ${String(f.dia).padStart(2, '0')} · ${esc(labelCat(f.catId))}`, f.valor,
      ` <button type="button" class="lnk pv-x" data-ocultar="${esc(f.chave)}" title="Não contar na previsão" aria-label="Não contar na previsão">✕</button>`);
    const comoAntes = `do dia ${String(p.desde).padStart(2, '0')} ao fim do mês, como nos ${p.meses === 1 ? 'último mês' : `${p.meses} meses anteriores`}`;
    const entradas = p.fixas.filter(f => f.valor > 0);
    const saidas = p.fixas.filter(f => f.valor < 0);
    // O número grande é o que ainda deve sair (previsível); o saldo e as entradas vêm como contexto.
    const aindaSai = round2(p.sai + p.fatura + p.diaADia);
    const fixasEnt = p.entra > 0 ? ` e ${moed(p.entra)} que entram todo mês` : '';
    const conta = p.previsto >= 0
      ? `Com ${moed(p.saldoHoje)} hoje${fixasEnt}, sobram <b class="num">${moed(p.previsto)}</b> mesmo sem novas entradas.`
      : `Com ${moed(p.saldoHoje)} hoje${fixasEnt}, para a conta não ficar negativa até o fim do mês ainda precisa entrar <b class="num">${moed(-p.previsto)}</b>.`;
    const ents = [p.comEntradas.min - p.previsto, p.comEntradas.max - p.previsto].map(v => round2(v));
    const entrou = ents[1] > 0
      ? `<p class="pv-faixa">Nos últimos meses, do dia ${String(p.desde).padStart(2, '0')} ao fim do mês entraram ${ents[1] - ents[0] < 1 ? moed(ents[1]) : `de ${moed(ents[0])} a ${moed(ents[1])}`}.</p>` : '';
    const velho = p.ultimoExtrato && (Date.parse(hojeStr()) - Date.parse(p.ultimoExtrato)) / 864e5 > 3
      ? `<p class="pv-faixa">Último extrato importado: ${dataBR(p.ultimoExtrato)}. Importe o mais recente para a previsão valer.</p>` : '';
    const aviso = p.previsto >= 0 && p.menor.valor < 0
      ? `<p class="pv-aviso">Atenção: antes disso, por volta de ${dataBR(p.menor.data)}, pode ficar negativo.</p>` : '';
    el.innerHTML = `
      <div class="cd-top"><span class="cd-lb">Até ${dataBR(p.fim)} ainda deve sair</span><span class="cd-lb">como nos meses anteriores</span></div>
      <p class="pv-big num">${moed(aindaSai)}</p>
      <p class="pv-conta">${conta}</p>
      ${velho}
      ${aviso}
      ${entrou}
      <details class="pv-det">
        <summary>De onde vem esse número</summary>
        ${entradas.map(fixa).join('')}
        ${saidas.map(fixa).join('')}
        ${p.faturas.map(f => linha(`Fatura ${esc(f.desc)}`, `vence dia ${String(f.dia).padStart(2, '0')}${f.parcial ? ' · só as compras já importadas' : ''}`, -f.valor)).join('')}
        ${linha('Gastos do dia a dia', comoAntes, -p.diaADia)}
        ${p.ocultas.length ? `<p class="mut pv-oc">Fora da conta: ${p.ocultas.map(f => `<button type="button" class="lnk" data-mostrar="${esc(f.chave)}">${esc(nomeDe(f.desc))}</button>`).join(', ')}</p>` : ''}
      </details>`;
    const salvar = async lista => {
      state.fixasOcultas = lista;
      await kvSet('fixasOcultas', lista);
      renderPrevisaoCard();
      $('.pv-det', el).open = true;
    };
    $$('[data-ocultar]', el).forEach(b => { b.onclick = () => salvar([...(state.fixasOcultas || []), b.dataset.ocultar]); });
    $$('[data-mostrar]', el).forEach(b => { b.onclick = () => salvar((state.fixasOcultas || []).filter(k => k !== b.dataset.mostrar)); });
  }
  const nomeDe = desc => String(desc || '').split(' · ')[0];

  /**
   * Conta fixa que mudou de preço: nos dois meses anteriores, uma cobrança por mês com o mesmo valor
   * (até 1 centavo de diferença); neste mês, uma cobrança diferente (mais de 2% e de R$ 1).
   * Conta que varia todo mês (luz, água) não dispara: precisa estar parada antes. Parcelas ficam de fora.
   */
  function mudancasDePreco(ym) {
    const meses = [ym, addMes(ym, -1), addMes(ym, -2)];
    const chave = tx => BolsoIA.textoRegra(tx.desc, 2);
    const g = new Map();
    for (const tx of state.lancamentos) {
      if (!ehGasto(tx) || tx.parcela) continue;
      const i = meses.indexOf((tx.data || '').slice(0, 7));
      if (i < 0) continue;
      const k = chave(tx);
      if (!k) continue;
      if (!g.has(k)) g.set(k, [[], [], []]);
      g.get(k)[i].push(tx);
    }
    const out = [];
    for (const [k, [a, b, c]] of g) {
      if (a.length !== 1 || b.length !== 1 || c.length !== 1) continue;
      const agora = -a[0].valor, antes = -b[0].valor, antes2 = -c[0].valor;
      if (Math.abs(antes - antes2) > 0.01 || antes < 20) continue;
      const dif = round2(agora - antes);
      if (Math.abs(dif) <= Math.max(1, antes * 0.02)) continue;
      out.push({ chave: `${k}|${Math.round(agora * 100)}`, tx: a[0], antes, agora, dif });
    }
    return out.sort((x, y) => Math.abs(y.dif) - Math.abs(x.dif));
  }

  function renderPrecoCard() {
    const el = $('#cardPreco');
    if (!el) return;
    let vistos = [];
    try { vistos = JSON.parse(localStorage.getItem('bolso-preco-visto') || '[]'); } catch (e) { /* sem armazenamento */ }
    const lista = mudancasDePreco(state.mes).filter(m => !vistos.includes(m.chave));
    el.hidden = !lista.length;
    if (el.hidden) return;
    el.innerHTML = `<div class="cd-top"><span class="cd-tt">${lista.length === 1 ? 'Uma conta mudou de preço' : `${lista.length} contas mudaram de preço`}</span></div>
      <span class="cd-lb">igual nos dois meses anteriores, diferente agora</span>
      ${lista.map(m => `<div class="pv-l"><span>${esc(nomeDe(m.tx.desc))}<small>${moed(m.antes)} → ${moed(m.agora)} · ${esc(labelCat(m.tx.catId))}</small></span>
        <span class="pv-v num ${m.dif > 0 ? 'neg' : 'pos'}">${m.dif > 0 ? '+' : '−'}${moed(Math.abs(m.dif))} <small>(${m.dif > 0 ? '+' : '−'}${Math.abs(Math.round(m.dif / m.antes * 1000) / 10).toLocaleString('pt-BR')}%)</small>
        <button type="button" class="lnk pv-x" data-preco-ok="${esc(m.chave)}" title="Já vi" aria-label="Já vi">✕</button></span></div>`).join('')}`;
    $$('[data-preco-ok]', el).forEach(b => {
      b.onclick = () => {
        try { localStorage.setItem('bolso-preco-visto', JSON.stringify([...vistos, b.dataset.precoOk].slice(-200))); } catch (e) { /* sem armazenamento */ }
        renderPrecoCard();
      };
    });
  }

  /**
   * Resumo do orçamento do mês: total usado, comparado com quanto do mês já passou, e o que importa
   * separado (quanto passou nas categorias estouradas e quanto ainda dá para gastar nas outras),
   * em vez de um "restam" líquido que esconde as categorias que estouraram.
   */
  function resumoOrcamentoHtml(res, comLink) {
    const lims = Object.entries(state.orcamentos).filter(([cid, v]) => Number(v) > 0 && getCat(cid));
    if (!lims.length) return '';
    const total = lims.reduce((a, [, v]) => a + Number(v), 0);
    const usado = lims.reduce((a, [cid]) => a + (res.porCat[cid] || 0), 0);
    const estouradas = lims.filter(([cid, v]) => (res.porCat[cid] || 0) > Number(v));
    const passou = estouradas.reduce((a, [cid, v]) => a + (res.porCat[cid] || 0) - Number(v), 0);
    const sobra = lims.reduce((a, [cid, v]) => a + Math.max(0, Number(v) - (res.porCat[cid] || 0)), 0);
    const pct = Math.round((usado / total) * 100);
    let pctMes = null;
    if (state.mes === mesAtualStr()) {
      const hoje = new Date();
      pctMes = Math.round((hoje.getDate() / new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate()) * 100);
    } else if (state.mes < mesAtualStr()) {
      pctMes = 100;
    }
    const cor = pct > 100 ? 'var(--estourou)' : pctMes !== null && pct > pctMes + 10 ? 'var(--c2)' : 'var(--pri)';
    const ritmo = pct > 100 ? 'passou do orçamento'
      : pctMes === null || pctMes >= 100 ? `${pct}% usado`
        : `${pct}% usado · ${pctMes}% do mês passou${pct > pctMes + 10 ? ' · gastando mais rápido que o mês' : ''}`;
    return `
      <div class="cd-top"><span class="cd-tt">Orçamento de ${esc(mesNome(state.mes).toLowerCase())}</span>${comLink ? '<button type="button" class="lnk" data-go="orcamento">Ajustar</button>' : ''}</div>
      <p class="orc-big num">${moed(usado, true)} <span>de ${moed(total, true)}</span></p>
      <div class="orc-trilho">
        <div class="trk"><i style="width:${Math.min(100, pct)}%;background:${cor}"></i></div>
        ${pctMes !== null && pctMes < 100 ? `<span class="orc-hoje2" style="left:${pctMes}%"><i></i><small>hoje</small></span>` : ''}
      </div>
      <p class="cd-lb">${ritmo}</p>
      <div class="orc-pills">
        ${estouradas.length ? `<span class="pl pl-s num">${estouradas.length} ${estouradas.length === 1 ? 'categoria passou' : 'categorias passaram'} do limite: +${moed(passou, true)}</span>` : ''}
        ${sobra > 0 ? `<span class="pl pl-e num">Ainda dá para gastar ${moed(sobra, true)} ${estouradas.length ? 'nas outras' : ''}</span>` : ''}
      </div>`;
  }

  function renderOrcamentoCard(res) {
    const el = $('#cardOrc');
    const html = resumoOrcamentoHtml(res, true);
    el.hidden = !html;
    el.innerHTML = html;
    const b = $('button[data-go="orcamento"]', el);
    if (b) b.onclick = () => irPara('orcamento');
  }

  /* ---------- Pessoas: o que entrou e o que saiu para cada uma no mês ---------- */
  const getPessoa = id => state.pessoas.find(p => p.id === id) || null;
  const nomesPessoas = ids => (ids || []).map(getPessoa).filter(Boolean).map(p => p.nome).join(', ');
  // Parte de cada pessoa num lançamento (ou regra): partes = { idDaPessoa: percentual }. Sem parte, é tudo dela.
  // Ex.: boleto da Unimed com a mensalidade da usuária e a do João → João 45%.
  const fmtPct = v => `${String(Math.round(v * 10) / 10).replace('.', ',')}%`;
  const fracaoPessoa = (tx, id) => { const p = tx.partes && tx.partes[id]; return Number.isFinite(p) ? p / 100 : 1; };
  const rotuloPessoa = (tx, id) => {
    const p = getPessoa(id);
    if (!p) return '';
    const pc = tx.partes && tx.partes[id];
    return Number.isFinite(pc) ? `${p.nome} ${fmtPct(pc)}` : p.nome;
  };
  const rotulosPessoas = tx => (tx.pessoas || []).map(id => rotuloPessoa(tx, id)).filter(Boolean).join(', ');
  function partesDe(obj, ids) {
    const o = {};
    for (const id of ids || []) if (obj.partes && Number.isFinite(obj.partes[id])) o[id] = obj.partes[id];
    return o;
  }

  function renderPessoasCard() {
    const el = $('#cardPessoas');
    const doMes = lancamentosDoMes(state.mes).filter(tx => !ehMov(tx) && (tx.pessoas || []).length);
    const blocos = state.pessoas.map(p => {
      const dela = doMes.filter(tx => tx.pessoas.includes(p.id));
      if (!dela.length) return '';
      const f = tx => fracaoPessoa(tx, p.id);
      const entrou = round2(dela.filter(tx => tx.valor > 0).reduce((a, tx) => a + valorLiquidoEntrada(tx) * f(tx), 0));
      const gastou = round2(dela.filter(tx => tx.valor < 0).reduce((a, tx) => a + valorLiquidoGasto(tx) * f(tx), 0));
      const porCat = {};
      for (const tx of dela) if (tx.valor < 0) porCat[tx.catId || ''] = (porCat[tx.catId || ''] || 0) + valorLiquidoGasto(tx) * f(tx);
      const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const max = cats.length ? cats[0][1] : 1;
      const dif = round2(entrou - gastou);
      return `
        <div class="pes-bloco">
          <div class="cd-top"><b class="pes-nome">${esc(p.nome)}</b><button type="button" class="lnk" data-ver-pes="${esc(p.id)}">Ver lançamentos</button></div>
          <div class="pes-nums">
            <div><span class="cd-lb">Entrou</span><span class="num pos">${moed(entrou)}</span></div>
            <div><span class="cd-lb">Saiu</span><span class="num">${moed(gastou)}</span></div>
          </div>
          ${entrou || gastou ? `<p class="mut pes-dif">Diferença no mês: <b class="num">${dif < 0 ? '−' : '+'}${moed(Math.abs(dif))}</b></p>` : ''}
          ${cats.map(([cid, v]) => `
            <div class="pes-cat"><span>${esc(cid ? labelCat(cid) : 'Sem categoria')}</span><span class="num">${moed(v)}</span></div>
            <div class="pes-barra"><i style="width:${Math.round(v / max * 100)}%"></i></div>`).join('')}
        </div>`;
    }).filter(Boolean);
    el.hidden = !blocos.length;
    if (!blocos.length) return;
    el.innerHTML = `<span class="cd-lb">Por pessoa · ${esc(labelMes(state.mes).split(' ')[0].toLowerCase())}</span>${blocos.join('')}`;
    $$('[data-ver-pes]', el).forEach(b => {
      b.onclick = () => { state.fPessoas = [b.dataset.verPes]; irParaLancamentos({}); };
    });
  }

  /* ---------- Maiores gastos do mês: lista no fim da tela, do maior para o menor ---------- */
  function renderMaioresCard() {
    const el = $('#cardMaiores');
    const gastos = lancamentosDoMes(state.mes)
      .filter(tx => ehGasto(tx) && valorLiquidoGasto(tx) > 0)
      .sort((a, b) => valorLiquidoGasto(b) - valorLiquidoGasto(a))
      .slice(0, 10);
    el.hidden = !gastos.length;
    if (!gastos.length) return;
    el.innerHTML = `
      <div class="cd-top"><p class="cd-tt">Maiores gastos do mês</p><button type="button" class="lnk" data-ver-gastos>Ver todos</button></div>
      <ol class="mg-lista">
        ${gastos.map(tx => {
          const dia = `${tx.data.slice(8, 10)}/${tx.data.slice(5, 7)}`;
          const nome = tx.desc.split(' · ')[0];
          return `<li data-mg="${esc(tx.id)}">
            <span class="mg-d"><span class="mg-n">${esc(nome)}</span>
              <small>${dia} · ${esc(tx.catId ? labelCat(tx.catId, tx.subId) : 'Sem categoria')}${(tx.pessoas || []).length ? ` · ${esc(rotulosPessoas(tx))}` : ''}</small></span>
            <span class="num">${moed(valorLiquidoGasto(tx))}</span>
          </li>`;
        }).join('')}
      </ol>`;
    $('[data-ver-gastos]', el).onclick = () => { state.fPessoas = []; irParaLancamentos({ tipo: 'sai' }); };
    $$('li[data-mg]', el).forEach(li => {
      li.onclick = () => {
        const tx = state.lancamentos.find(x => x.id === li.dataset.mg);
        if (tx) abrirModalLancamento(tx);
      };
    });
  }

  function renderCategoriasCard(res, cores) {
    const el = $('#cardCats');
    const itens = Object.entries(res.porCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    if (!itens.length) {
      el.innerHTML = `<p class="cd-tt">Para onde foi</p><p class="cd-lb">Nenhum gasto neste mês.</p>`;
      return;
    }
    const tot = itens.reduce((a, [, v]) => a + v, 0);
    const maior = itens[0][1];
    state.catsAbertas = state.catsAbertas || new Set();
    // Sem subcategorias, ao abrir mostra os maiores lançamentos do mês daquela categoria
    const gastosDoMes = lancamentosDoMes(state.mes).filter(tx => ehGasto(tx) && valorLiquidoGasto(tx) > 0);
    const daCat = cid => gastosDoMes.filter(tx => (cid === '__sem' ? !getCat(tx.catId) : tx.catId === cid))
      .sort((a, b) => valorLiquidoGasto(b) - valorLiquidoGasto(a));
    el.innerHTML = `
      <p class="cd-tt">Para onde foi</p>
      <p class="cd-lb num">${moed(tot)} em gastos em ${mesNome(state.mes).toLowerCase()}</p>
      <div class="barra-cats">${itens.map(([cid, v]) => `<span style="width:${(v / tot) * 100}%;background:${corDe(cores, cid)}"></span>`).join('')}</div>
      ${itens.map(([cid, v]) => {
        const cat = getCat(cid);
        const nome = cat ? cat.nome : 'Sem categoria';
        const subs = cat ? (cat.subs || []).map(sb => [sb.nome, res.porSub[`${cid}:${sb.id}`] || 0]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]) : [];
        const lim = Number(state.orcamentos[cid]) || 0;
        const aberto = state.catsAbertas.has(cid);
        // Com limite, a barra mostra quanto do limite foi usado (cheia e vermelha ao estourar);
        // sem limite, compara com a maior categoria do mês.
        const usoLim = lim ? v / lim : 0;
        const estado = !lim ? '' : usoLim > 1 ? 'estourou' : usoLim >= 0.85 ? 'quase' : '';
        const largura = lim ? Math.min(100, Math.round(usoLim * 100)) : Math.round((v / maior) * 100);
        const corBarra = estado === 'estourou' ? 'var(--estourou)' : corDe(cores, cid);
        const textoLim = !lim ? 'sem limite'
          : estado === 'estourou' ? `<b class="ngc">passou ${moed(v - lim, true)} (${Math.round(usoLim * 100)}%)</b>`
            : estado === 'quase' ? `<b class="quase">${Math.round(usoLim * 100)}% de ${moed(lim, true)}</b>`
              : `${Math.round(usoLim * 100)}% de ${moed(lim, true)}`;
        return `
          <div class="ct ${aberto ? 'open' : ''}" data-cid="${esc(cid)}" data-subs="${subs.length}">
            <div class="cth"><span><i class="bol" style="background:${corDe(cores, cid)}"></i><b>${esc(nome)}</b> <span class="seta-c">${aberto ? '▾' : '▸'}</span></span><b class="num ${estado === 'estourou' ? 'ngc' : ''}">${estado === 'estourou' ? '<i class="alerta" aria-label="passou do limite"></i>' : ''}${moed(v)}</b></div>
            <div class="trk"><i style="width:${largura}%;background:${corBarra}"></i></div>
            <div class="ctm"><span>${Math.round((v / tot) * 100)}% dos gastos</span><span>${textoLim}</span></div>
            ${aberto ? (() => {
              const lista = daCat(cid);
              const linhas = subs.length
                ? subs.map(([n, sv]) => `<div><span>${esc(n)}</span><span class="num">${moed(sv)}</span></div>`)
                : lista.slice(0, 5).map(tx => `<div><span>${tx.data.slice(8, 10)}/${tx.data.slice(5, 7)} · ${esc(limparPrefixos(tx.desc).split(' · ')[0])}</span><span class="num">${moed(valorLiquidoGasto(tx))}</span></div>`);
              const n = lista.length;
              return `<div class="subs" style="border-color:${corDe(cores, cid)}">${linhas.join('')}
                <button type="button" class="lnk ct-ver" data-ver-cat="${esc(cid)}">Ver ${n === 1 ? 'o lançamento' : `os ${n} lançamentos`} ›</button></div>`;
            })() : ''}
          </div>`;
      }).join('')}
      ${res.compCartao > 0 ? `<p class="cd-lb nota-cartao">Inclui ${moed(res.compCartao)} de compras no cartão, na data da compra.</p>` : ''}`;
    $$('.ct', el).forEach(ct => {
      ct.onclick = e => {
        const cid = ct.dataset.cid;
        // o link "Ver lançamentos" leva para a lista; tocar no resto abre e fecha
        if (e.target.closest('[data-ver-cat]')) return cid === '__sem' ? irParaLancamentos({ sem: true }) : irParaLancamentos({ cat: cid });
        if (state.catsAbertas.has(cid)) state.catsAbertas.delete(cid); else state.catsAbertas.add(cid);
        renderCategoriasCard(res, cores);
      };
    });
  }

  /**
   * Ritmo do mês: quanto já saiu em gastos até hoje, dia a dia, ao lado do que costumava ter saído
   * até o mesmo dia nos meses anteriores (média de até 3). Mesma conta do "Para onde foi".
   */
  function renderHistoricoCard() {
    // O gráfico do ritmo agora fica no bloco roxo do topo (renderSaldoCard).
    $('#histCard').hidden = true;
  }

  function graficoRitmo() {
    const ym = state.mes;
    const atual = ym === mesAtualStr();
    const diasDe = m => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
    const nDias = diasDe(ym);
    const hoje = atual ? Math.min(new Date().getDate(), nDias) : nDias;
    const gastosDe = m => lancamentosDoMes(m).filter(ehGasto)
      .map(tx => ({ dia: Number(tx.data.slice(8, 10)), v: valorLiquidoGasto(tx), cat: tx.catId || '' }));
    const acum = (gs, dia) => gs.reduce((a, g) => a + (g.dia <= dia ? g.v : 0), 0);
    const doMes = gastosDe(ym);
    const ant = [1, 2, 3].map(k => addMes(ym, -k)).map(m => ({ m, gs: gastosDe(m) })).filter(x => x.gs.length >= 5);
    // dia d de um mês mais curto conta até o último dia dele
    const media = d => ant.length ? ant.reduce((a, x) => a + acum(x.gs, Math.min(d, diasDe(x.m))), 0) / ant.length : 0;
    const cur = [];
    for (let dd = 1; dd <= hoje; dd++) cur.push(acum(doMes, dd));
    const med = [];
    if (ant.length) for (let dd = 1; dd <= nDias; dd++) med.push(media(dd));
    const curAte = cur[cur.length - 1] || 0;
    const medAte = ant.length ? med[hoje - 1] : 0;
    const max = Math.max(curAte, ...(med.length ? [med[med.length - 1]] : []), 1) * 1.1;
    const X = dd => 20 + (nDias > 1 ? (dd - 1) / (nDias - 1) : 0) * 300;
    const Y = v => 74 - (v / max) * 62;
    const linha = arr => arr.map((v, i) => `${i ? 'L' : 'M'}${X(i + 1).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
    const nomeMes = mesNome(ym).toLowerCase();
    const k = v => v >= 1000 ? `R$ ${String(Math.round(v / 100) / 10).replace('.', ',')} mil` : moed(v, true);

    let aviso = '';
    if (doMes.length && ant.length) {
      const dif = curAte - medAte;
      const pct = medAte ? dif / medAte : 0;
      // o que mais puxou: categoria com a maior diferença até o mesmo dia
      const porCat = (gs, dia) => { const o = {}; for (const g of gs) if (g.dia <= dia) o[g.cat] = (o[g.cat] || 0) + g.v; return o; };
      const cAt = porCat(doMes, hoje);
      const cMed = {};
      for (const x of ant) for (const [c, v] of Object.entries(porCat(x.gs, Math.min(hoje, diasDe(x.m))))) cMed[c] = (cMed[c] || 0) + v / ant.length;
      const puxou = Object.keys({ ...cAt, ...cMed }).filter(c => c)
        .map(c => [c, (cAt[c] || 0) - (cMed[c] || 0)]).sort((a, b) => (dif >= 0 ? b[1] - a[1] : a[1] - b[1]))[0];
      const nomeCat = puxou && Math.abs(puxou[1]) >= 50 ? getCat(puxou[0])?.nome : '';
      if (Math.abs(pct) < 0.08) aviso = `<p class="rt-aviso">Ritmo parecido com o de sempre.</p>`;
      else if (dif > 0) aviso = `<p class="rt-aviso acima">Ritmo acima do normal: ${moed(dif, true)} a mais que a média${atual ? ' até hoje' : ''}.${nomeCat ? ` O que mais puxou: ${esc(nomeCat)}.` : ''}</p>`;
      else aviso = `<p class="rt-aviso abaixo">Ritmo abaixo do normal: ${moed(-dif, true)} a menos que a média${atual ? ' até hoje' : ''}.${nomeCat ? ` A maior economia: ${esc(nomeCat)}.` : ''}</p>`;
    }

    if (!doMes.length) return '';
    return `
      <svg class="rt-graf" viewBox="0 0 340 92" role="img" aria-label="Gastos acumulados de ${esc(nomeMes)}${ant.length ? ' comparados com a média dos meses anteriores' : ''}">
        <line x1="20" y1="74" x2="320" y2="74" class="rt-eixo"/>
        ${med.length ? `<path d="${linha(med)}" class="rt-med"/>` : ''}
        <path d="${linha(cur)}" class="rt-cur"/>
        <circle cx="${X(hoje).toFixed(1)}" cy="${Y(curAte).toFixed(1)}" r="4.5" class="rt-pt"/>
        ${atual ? `<line x1="${X(hoje).toFixed(1)}" y1="${Y(curAte).toFixed(1)}" x2="${X(hoje).toFixed(1)}" y2="74" class="rt-hoje"/>` : ''}
        <text x="${Math.min(X(hoje) + 7, 268).toFixed(1)}" y="${Math.max(Y(curAte) - 6, 12).toFixed(1)}" class="rt-val">${k(curAte)}</text>
        <text x="20" y="88" class="rt-dia">1</text>
        ${atual && hoje > 3 && hoje < nDias - 3 ? `<text x="${X(hoje).toFixed(1)}" y="88" text-anchor="middle" class="rt-dia">hoje (${hoje})</text>` : ''}
        <text x="320" y="88" text-anchor="end" class="rt-dia">${nDias}</text>
      </svg>
      <div class="rt-leg"><span><i class="rt-l-cur"></i>gastos de ${esc(nomeMes)}</span>${ant.length ? `<span><i class="rt-l-med"></i>média de ${ant.length === 1 ? esc(mesNome(ant[0].m).toLowerCase()) : `${esc(labelMesCurto(ant[ant.length - 1].m))} a ${esc(labelMesCurto(ant[0].m))}`}</span>` : ''}</div>
      ${aviso}`;
  }

  /* ========================================================================
     Renderização: Lançamentos e Modo Triagem
     ======================================================================== */
  function popularFiltrosLancamentos() {
    const fCat = $('#fCat');
    const valCat = fCat.value;
    let optsCat = `<option value="">Todas as categorias</option>`;
    for (const c of state.categorias) {
      optsCat += `<option value="${esc(c.id)}">${esc(c.nome)}</option>`;
      for (const s of (c.subs || [])) {
        optsCat += `<option value="${esc(c.id)}:${esc(s.id)}">↳ ${esc(c.nome)} · ${esc(s.nome)}</option>`;
      }
    }
    fCat.innerHTML = optsCat;
    fCat.value = valCat;

    const fConta = $('#fConta');
    const valConta = fConta.value;
    fConta.innerHTML = `<option value="">Todas as contas</option>` +
      state.contas.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('');
    fConta.value = valConta;
  }

  /** Até 3 botões: a sugestão (✦) e as categorias mais usadas em lançamentos do mesmo tipo e valor. */
  function sugerirChipsTriagem(tx) {
    const chips = [];
    const add = (catId, subId, label, cls) => {
      if (!chips.some(c => c.catId === catId && c.subId === subId)) chips.push({ catId, subId, label, cls });
    };
    const sug = classificar(tx.descHash || tx.desc, tx.valor, tx.contaId);
    if (sug) add(sug.catId, sug.subId || '', `✦ ${labelCat(sug.catId, sug.subId)}`, 'qchip qchip-ia');
    const serve = cid => {
      const c = getCat(cid);
      return Boolean(c) && c.tipo !== 'mov' && tipoCombina(c, tx.valor) && (c.id !== 'pix' || / PIX /.test(textoBusca(tx.desc)));
    };
    const ordem = BolsoIA.botoes(state.iaEx || [], { desc: tx.desc, valor: tx.valor, cartao: ehCartao(tx.contaId) }, serve);
    // sem histórico ainda: as categorias na ordem da lista
    for (const c of state.categorias) if (!ordem.includes(c.id) && serve(c.id)) ordem.push(c.id);
    for (const cid of ordem) { if (chips.length >= 3) break; add(cid, '', getCat(cid).nome, 'qchip'); }
    return chips;
  }

  function renderLancamentos() {
    renderAvisoVaquinha();
    $$('#fTipo button').forEach(b => b.classList.toggle('on', b.dataset.v === (state.fTipo || '')));
    // Filtro por pessoa: dá para marcar mais de uma (mostra o que é de qualquer uma delas)
    state.fPessoas = state.fPessoas.filter(getPessoa);
    const fPes = $('#fPes');
    fPes.hidden = !state.pessoas.length;
    fPes.innerHTML = state.pessoas.map(p => {
      const on = state.fPessoas.includes(p.id);
      return `<button type="button" class="pes-chip ${on ? 'on' : ''}" data-fpes="${esc(p.id)}" aria-pressed="${on}">${esc(p.nome)}</button>`;
    }).join('');
    $$('button[data-fpes]', fPes).forEach(b => {
      b.onclick = () => {
        const id = b.dataset.fpes;
        state.fPessoas = state.fPessoas.includes(id) ? state.fPessoas.filter(x => x !== id) : [...state.fPessoas, id];
        state.limiteLanc = 60;
        renderLancamentos();
      };
    });
    popularFiltrosLancamentos();

    const busca = norm($('#busca').value);
    const buscaNum = parseValor($('#busca').value);
    const fCat = $('#fCat').value;
    const fConta = $('#fConta').value;
    const fSem = $('#fSem').checked;

    const filtrados = lancamentosDoMes(state.mes)
      .filter(tx => {
        if (fSem && tx.catId) return false;
        // Entradas e Saídas mostram só o que conta: transferências entre as próprias contas,
        // aplicações e pagamento de fatura ficam só em "Todos" (com a etiqueta cinza).
        if ((state.fTipo === 'ent' || state.fTipo === 'sai') && ehMov(tx)) return false;
        if (state.fTipo === 'ent' && tx.valor <= 0) return false;
        if (state.fTipo === 'sai' && tx.valor >= 0) return false;
        if (fConta && tx.contaId !== fConta) return false;
        if (state.fPessoas.length && !(tx.pessoas || []).some(id => state.fPessoas.includes(id))) return false;
        if (fCat) {
          if (fCat.includes(':')) {
            const [cid, sid] = fCat.split(':');
            if (tx.catId !== cid || tx.subId !== sid) return false;
          } else if (tx.catId !== fCat) {
            return false;
          }
        }
        if (busca) {
          const bateTexto = norm(tx.desc).includes(busca) || norm(labelCat(tx.catId, tx.subId)).includes(busca)
            || norm(nomesPessoas(tx.pessoas)).includes(busca);
          const bateValor = Number.isFinite(buscaNum) && Math.abs(Math.abs(tx.valor) - Math.abs(buscaNum)) < 0.05;
          if (!bateTexto && !bateValor) return false;
        }
        return true;
      })
      .sort((a, b) => (b.data || '').localeCompare(a.data || '') || String(b.id).localeCompare(String(a.id)));

    const totEnt = filtrados
      .filter(ehEntrada)
      .reduce((a, b) => a + valorNoTotal(b), 0);
    const totSai = filtrados
      .filter(ehGasto)
      .reduce((a, b) => a + valorNoTotal(b), 0);
    $('#lancResumo').innerHTML = `<span>${filtrados.length} ${filtrados.length === 1 ? 'lançamento' : 'lançamentos'}</span>
      <span class="pl pl-e num">+${moed(totEnt, true)}</span><span class="pl pl-s num">−${moed(totSai, true)}</span>`;

    const temSemCat = filtrados.some(x => !x.catId);

    const visiveis = filtrados.slice(0, state.limiteLanc);
    const maisBtn = $('#lancMais');
    maisBtn.hidden = filtrados.length <= state.limiteLanc;

    const ul = $('#lanc');
    if (!visiveis.length) {
      ul.innerHTML = `<li class="vazia">Nenhum lançamento encontrado neste mês com os filtros atuais.</li>`;
      return;
    }

    const hoje = hojeStr();
    const coresLanc = coresCategorias(mesesDoPainel());
    ul.innerHTML = visiveis.map(tx => {
      const dia = tx.data ? tx.data.slice(8, 10) : '--';
      const mesC = tx.data ? labelMesCurto(tx.data.slice(0, 7)) : '';
      const cat = getCat(tx.catId);
      const conta = getConta(tx.contaId);
      const tagCls = !cat ? 'tag sem' : cat.tipo === 'mov' ? 'tag mov' : 'tag';
      const tagTxt = cat ? labelCat(tx.catId, tx.subId) : 'Sem categoria';
      const ehFuturo = tx.data > hoje;

      let extraInfo = '';
      // Pix que o banco rejeitou e devolveu (o débito e a devolução aparecem no extrato): não foi gasto.
      const est = tx.estornoPor && state.lancamentos.find(x => x.id === tx.estornoPor);
      const rejeitado = est && /REJEITADO|NAO EFETUADO/.test(norm(est.desc)) && tx.abatido >= Math.abs(tx.valor) - 0.005;
      if (tx.vaquinha && tx.vaquinha.tipo === 'devolucao') {
        const rv = resumoVaquinha(tx);
        extraInfo += ` · devolvido (${rv.lista.map(p => p.nome).join(', ')}) · não conta`;
      } else if (tx.vaquinha) {
        const rv = resumoVaquinha(tx);
        extraInfo += ` · vaquinha: recebeu ${moed(rv.total)} de ${rv.lista.length} · sua parte ${moed(valorLiquidoGasto(tx))}`;
      } else if (tx.vaquinhaDe) {
        const g = state.lancamentos.find(x => x.id === tx.vaquinhaDe);
        extraInfo += !g ? '' : g.vaquinha && g.vaquinha.tipo === 'devolucao' ? ` · devolvido (${nomeCurtoLanc(g)}) · não conta` : ` · da vaquinha de ${nomeCurtoLanc(g)}`;
      } else if (rejeitado) extraInfo += ' · não efetuado, o banco devolveu';
      else if (tx.abatido > 0) extraInfo += ` · abatido ${moed(tx.abatido)}`;
      if (tx.usadoAbate > 0 && !tx.vaquinhaDe) extraInfo += ` · abateu ${moed(tx.usadoAbate)}`;
      if (tx.rateioEsperado > (tx.abatido || 0)) extraInfo += ` · rateio pend. ${moed(tx.rateioEsperado - (tx.abatido || 0))}`;

      let chipsHtml = '';
      if (!cat) {
        const chips = sugerirChipsTriagem(tx);
        chipsHtml = `
          <div class="qcats">
            ${chips.map(ch => `<button type="button" class="${ch.cls}" data-qcat="${esc(ch.catId)}" data-qsub="${esc(ch.subId)}">${esc(ch.label)}</button>`).join('')}
            <button type="button" class="qchip qchip-out" data-qmais="1">Outra…</button>
          </div>
        `;
      } else if (tx.valor >= 5 && cat.tipo !== 'mov' && (tx.usadoAbate || 0) === 0 && fSem) {
        chipsHtml = `
          <div class="qcats">
            <button type="button" class="qchip qchip-rateio" data-qrateio="1">Rateio / Abater</button>
          </div>
        `;
      }

      return `
        <li data-id="${esc(tx.id)}" class="${ehFuturo ? 'proj' : ''}">
          <div class="dia"><b>${dia}</b><span>${esc(mesC)}</span></div>
          <div class="desc">${esc(tx.desc)}</div>
          <div class="valor ${tx.valor > 0 ? 'pos' : ''}">${tx.valor > 0 ? '+ ' : ''}${moed(tx.valor)}</div>
          <div class="meta">
            <div class="meta-esq">
              <span class="${tagCls}" style="color:${corCategoria(coresLanc, tx.catId)}">${esc(tagTxt)}${esc(extraInfo)}</span>
              ${tx.parcela ? `<span class="parc-tag">${esc(tx.parcela)}</span>` : ''}
              ${(tx.pessoas || []).filter(getPessoa).map(id => `<span class="pes-tag">${esc(rotuloPessoa(tx, id))}</span>`).join('')}
            </div>
            <span class="ct">${esc(conta ? nomeCurto(conta) : '')}</span>
          </div>
          ${chipsHtml}
        </li>
      `;
    }).join('');

    $$('li[data-id]', ul).forEach(li => {
      const tx = state.lancamentos.find(x => x.id === li.dataset.id);
      if (!tx) return;

      li.onclick = e => {
        if (e.target.closest('button')) return;
        abrirModalLancamento(tx);
      };

      $$('button[data-qcat]', li).forEach(btn => {
        btn.onclick = async e => {
          e.stopPropagation();
          const antes = new Map([[tx.id, JSON.parse(JSON.stringify(tx))]]);
          const regrasAntes = JSON.parse(JSON.stringify(state.regras));
          tx.catId = btn.dataset.qcat;
          tx.subId = btn.dataset.qsub || '';
          tx.catOrigem = 'usuario';
          await dbPutLanc(tx);
          // Pix para uma pessoa: só este (para os parecidos, ela abre o lançamento e marca o tique)
          const outros = ehPixParaPessoa(tx) ? 0
            : await criarRegraEAplicar(sugerirTextoRegra(tx.desc, tx), tx.catId, tx.subId, tx, [], {}, antes);
          treinarIA();
          render();
          toast(`Classificado em ${labelCat(tx.catId, tx.subId)}${outros ? ` · e mais ${outros} parecido${outros === 1 ? '' : 's'}` : ''}`,
            { texto: 'Desfazer', fn: () => desfazerEdicao(antes, regrasAntes) });
        };
      });

      const btnRat = $('button[data-qrateio]', li);
      if (btnRat) {
        btnRat.onclick = e => {
          e.stopPropagation();
          abrirModalRateioEntrada(tx);
        };
      }

      const btnMais = $('button[data-qmais]', li);
      if (btnMais) {
        btnMais.onclick = e => {
          e.stopPropagation();
          abrirModalLancamento(tx);
        };
      }
    });
  }

  /* ========================================================================
     Importação OFX e CSV
     ======================================================================== */
  /** UTF-8 se o arquivo for UTF-8 válido; senão windows-1252 (não confia no CHARSET do cabeçalho). */
  async function lerArquivoTexto(file) {
    const buf = await file.arrayBuffer();
    let txt;
    try {
      txt = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      txt = new TextDecoder('windows-1252').decode(buf);
    }
    return txt.replace(/^﻿/, '');
  }

  // No OFX do BB, NAME é o tipo ("Compra com Cartão") e MEMO a loja ou pessoa, com data, hora e CPF/CNPJ na frente.
  const RE_TIPO_BANCO = /^(COMPRA COM CARTAO|COMPRA NO DEBITO|PIX ENVIADO|PIX RECEBIDO|PIX|PAGAMENTO DE BOLETO|PAGAMENTO|TED|DOC|TRANSFERENCIA|SAQUE|DEPOSITO)\b/;
  function limparContraparte(s) {
    return String(s || '')
      .replace(/^\s*\d{2}\/\d{2}(\/\d{2,4})?\s+\d{2}:\d{2}\s*/, '')
      .replace(/^\s*[\d.\/-]{8,}\s+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function limparDescOFX(name, memo) {
    const n = limparContraparte(name);
    const m = limparContraparte(memo);
    if (!n && !m) return 'Lançamento OFX';
    if (!n) return m;
    if (!m || norm(n) === norm(m)) return n;
    return RE_TIPO_BANCO.test(norm(n)) ? `${m} · ${n}` : `${n} · ${m}`;
  }

  /** Mesma limpeza para descrições salvas por versões anteriores ("Pix - Enviado · 04/09 00:14 50.085.213 NOME"). */
  function limparDescricao(desc) {
    const partes = String(desc || '').split(' · ');
    return partes.length === 2 ? limparDescOFX(partes[0], partes[1]) : (limparContraparte(desc) || desc);
  }

  function parseOFX(txt, fileName) {
    const tagVal = (block, tag) => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
      return m ? m[1].trim() : '';
    };

    const org = tagVal(txt, 'ORG') || fileName.replace(/\.ofx$/i, '');
    const bankId = tagVal(txt, 'BANKID');
    const acctId = tagVal(txt, 'ACCTID') || 'principal';
    const acctType = tagVal(txt, 'ACCTTYPE').toUpperCase();
    const isCard = acctType === 'CREDITCARD' || /CREDITCARDMSGSRSV1/i.test(txt);

    const ledgerBlock = (txt.match(/<LEDGERBAL>[\s\S]*?<\/LEDGERBAL>/i) || [txt])[0];
    const balAmtRaw = tagVal(ledgerBlock, 'BALAMT') || tagVal(txt, 'BALAMT');
    const dtAsofRaw = tagVal(ledgerBlock, 'DTASOF') || tagVal(txt, 'DTASOF');
    const balAmt = balAmtRaw ? parseValor(balAmtRaw) : NaN;
    const dtAsof = dtAsofRaw ? parseData(dtAsofRaw) : null;

    const chaveConta = `ofx:${bankId}:${acctId}:${isCard ? 'cc' : 'ck'}`;
    const nomeConta = isCard
      ? `Cartão ${org}${acctId !== 'principal' ? ` (${acctId.slice(-4)})` : ''}`
      : `${org}${acctId !== 'principal' ? ` (${acctId})` : ''}`;

    const blocos = txt.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || [];
    const itens = [];

    for (const b of blocos) {
      const dt = parseData(tagVal(b, 'DTPOSTED'));
      let val = parseValor(tagVal(b, 'TRNAMT'));
      if (!dt || !Number.isFinite(val) || val === 0) continue;
      val = round2(val);

      const fitid = tagVal(b, 'FITID');
      const name = tagVal(b, 'NAME');
      const memo = tagVal(b, 'MEMO');
      const bruta = limparDescOFX(name, memo);
      const desc = Number(bankId) === 260 && typeof BolsoPDF !== 'undefined' ? BolsoPDF.limparNubank(bruta) : bruta;

      itens.push({
        data: dt,
        desc,
        descHash: bruta,
        valor: val,
        fitid: fitid || '',
        parcela: ''
      });
    }

    return {
      chaveConta,
      nomeConta,
      codBanco: bankId,
      numeroConta: acctId === 'principal' ? '' : acctId,
      tipoConta: isCard ? 'cartao' : 'corrente',
      saldoExtrato: Number.isFinite(balAmt) ? round2(balAmt) : null,
      saldoExtratoData: dtAsof,
      itens
    };
  }

  function splitCSVLine(line, delim) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseCSVBruto(txt) {
    const linhas = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (linhas.length < 2) return null;

    const candDelims = [';', ',', '\t'];
    let delim = ';';
    let maxCols = 0;
    for (const d of candDelims) {
      const cols = splitCSVLine(linhas[0], d).length;
      if (cols > maxCols) {
        maxCols = cols;
        delim = d;
      }
    }
    if (maxCols < 2) return null;

    const rows = linhas.map(l => splitCSVLine(l, delim));
    const firstRow = rows[0];
    const hasHeader = firstRow.some(c => /data|date|desc|estab|hist|lanc|valor|amount|parcela/i.test(norm(c)));
    const headers = hasHeader ? firstRow : firstRow.map((_, idx) => `Coluna ${idx + 1}`);
    const dataRows = hasHeader ? rows.slice(1) : rows;

    return { headers, rows: dataRows };
  }

  function sugerirNomeContaCSV(fileName) {
    let base = fileName.replace(/\.(csv|txt)$/i, '');
    base = base.replace(/[-_ ]?\d{4}[-_]\d{2}(?:[-_]\d{2})?/g, '');
    base = base.replace(/[-_ ]?\d{2}[-_]\d{4}/g, '');
    base = base.replace(/[-_ ]+$/g, '').trim();
    if (!base || /^fatura$/i.test(base)) return 'Cartão de Crédito';
    return base.charAt(0).toUpperCase() + base.slice(1);
  }

  /**
   * A conta que já tem boa parte destes lançamentos (mesmo dia e valor): um CSV do mesmo período de uma
   * conta já importada por PDF ou OFX cai na conta certa em vez de criar outra (e duplicar tudo).
   */
  function contaComMesmosLancamentos(pares, aceita = () => true, comSinal = false) {
    // Primeiro com o sinal: um Pix entre as próprias contas aparece nas duas com o mesmo valor e sinais
    // trocados (o CSV do Nubank PJ caía na conta do Itaú). Sem sinal só como segunda tentativa, para
    // fatura em CSV com as compras positivas.
    if (!comSinal) return contaComMesmosLancamentos(pares, aceita, true) || contaComMesmosLancamentos(pares, aceita, 'abs');
    const cent = v => Math.round((comSinal === 'abs' ? Math.abs(v) : v) * 100);
    const chaves = new Set();
    for (const { data, valor } of pares) {
      if (data && Number.isFinite(valor)) chaves.add(`${data}|${cent(valor)}`);
    }
    if (chaves.size < 3) return null;
    let melhor = null;
    let max = 0;
    for (const c of state.contas) {
      if (!aceita(c)) continue;
      const daConta = new Set(state.lancamentos.filter(tx => tx.contaId === c.id)
        .map(tx => `${tx.data}|${cent(tx.valor)}`));
      let n = 0;
      for (const k of chaves) if (daConta.has(k)) n++;
      if (n > max) { max = n; melhor = c; }
    }
    // Sem sinal, só com quase tudo igual (fatura com compras positivas); contas que só trocam Pix entre si
    // coincidem num pedaço (o CSV do Nubank PJ batia 35% com o Itaú do mesmo dono).
    return max >= 3 && max >= chaves.size * (comSinal === 'abs' ? 0.6 : 0.3) ? melhor : null;
  }

  function abrirMapeamentoCSV(fileName, parsed) {
    const { headers, rows } = parsed;
    const hNorm = headers.map(norm);

    let idxData = hNorm.findIndex(h => /DATA|DATE|DT/.test(h));
    let idxDesc = hNorm.findIndex(h => /ESTABELECIMENTO|DESCRICAO|HISTORICO|TITULO|LANCAMENTO|MEMO|NAME/.test(h));
    let idxVal = hNorm.findIndex(h => /VALOR|AMOUNT|QUANTIA|CREDITO/.test(h));
    let idxDeb = hNorm.findIndex(h => /DEBITO|SAIDA/.test(h));
    let idxParc = hNorm.findIndex(h => /PARCELA/.test(h));

    if (idxData < 0) idxData = 0;
    if (idxDesc < 0) idxDesc = Math.min(1, headers.length - 1);
    if (idxVal < 0) idxVal = Math.min(2, headers.length - 1);

    const optsCols = headers.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join('');
    $('#mData').innerHTML = optsCols;
    $('#mDesc').innerHTML = optsCols;
    $('#mValor').innerHTML = optsCols;
    $('#mDeb').innerHTML = `<option value="-1">Não (mesma coluna)</option>` + optsCols;

    $('#mData').value = String(idxData);
    $('#mDesc').value = String(idxDesc);
    $('#mValor').value = String(idxVal);
    $('#mDeb').value = String(idxDeb >= 0 && idxDeb !== idxVal ? idxDeb : -1);

    const pareceFatura = /FATURA|CARTAO|CARD/i.test(norm(fileName)) || idxParc >= 0 || hNorm.some(h => /ESTABELECIMENTO|PORTADOR/.test(h));
    const sampleVals = rows.slice(0, 12).map(r => parseValor(r[idxVal])).filter(Number.isFinite);
    const maioriaPos = sampleVals.filter(v => v > 0).length > sampleVals.length / 2;
    $('#mInv').checked = pareceFatura && maioriaPos && idxDeb < 0;

    const mConta = $('#mConta');
    const contaCartaoExistente = contaComMesmosLancamentos(rows.map(r => ({ data: parseData(r[idxData]), valor: parseValor(r[idxVal]) })))
      || (pareceFatura ? state.contas.find(c => c.tipo === 'cartao') : null);
    mConta.innerHTML = `<option value="__nova__">+ Criar nova conta / cartão</option>` +
      state.contas.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('');

    if (contaCartaoExistente) {
      mConta.value = contaCartaoExistente.id;
      $('#mNomeL').hidden = true;
    } else {
      mConta.value = '__nova__';
      $('#mNomeL').hidden = false;
      $('#mNome').value = sugerirNomeContaCSV(fileName);
    }

    state.csvAtual = { fileName, parsed, idxParc, pareceFatura };
    $('#csvNome').textContent = `Arquivo: ${fileName} (${rows.length} linhas)`;
    $('#csvMap').hidden = false;
    atualizarPreviewCSV();
  }

  function extrairItensCSVAtual() {
    if (!state.csvAtual) return [];
    const { parsed, idxParc } = state.csvAtual;
    const iData = Number($('#mData').value);
    const iDesc = Number($('#mDesc').value);
    const iVal = Number($('#mValor').value);
    const iDeb = Number($('#mDeb').value);
    const inv = $('#mInv').checked;

    const itens = [];
    // Nubank: coluna "Identificador" (um código único por lançamento) e descrição longa com CPF e banco.
    const iId = parsed.headers.findIndex(h => /^IDENTIFICADOR$/.test(norm(h)));
    for (const r of parsed.rows) {
      const dt = parseData(r[iData]);
      const bruta = String(r[iDesc] || '').replace(/\s+/g, ' ').trim();
      const desc = iId >= 0 ? BolsoPDF.limparNubank(bruta) : bruta;
      if (!dt || !desc) continue;

      let val = NaN;
      if (iDeb >= 0) {
        const vCred = parseValor(r[iVal]);
        const vDeb = parseValor(r[iDeb]);
        if (Number.isFinite(vDeb) && vDeb !== 0) val = -Math.abs(vDeb);
        else if (Number.isFinite(vCred) && vCred !== 0) val = Math.abs(vCred);
      } else {
        val = parseValor(r[iVal]);
        if (Number.isFinite(val) && inv) val = -val;
      }

      if (!Number.isFinite(val) || val === 0) continue;
      val = round2(val);

      let parcela = '';
      if (idxParc >= 0 && r[idxParc]) {
        const rawP = String(r[idxParc]).trim();
        const m = rawP.match(/(\d+)\s*(?:\/|de)\s*(\d+)/i);
        if (m && Number(m[2]) > 1) parcela = `${Number(m[1])}/${Number(m[2])}`;
      }

      itens.push({ data: dt, desc, descHash: bruta, valor: val, fitid: iId >= 0 ? String(r[iId] || '').trim() : '', parcela });
    }
    return itens;
  }

  function atualizarPreviewCSV() {
    const itens = extrairItensCSVAtual().slice(0, 5);
    const prev = $('#csvPrev');
    if (!itens.length) {
      prev.innerHTML = `<p class="mut" style="color:var(--neg)">Nenhuma linha válida encontrada com essas colunas.</p>`;
      return;
    }
    prev.innerHTML = `
      <table>
        <thead><tr><th>Data</th><th>Descrição</th><th>Valor</th></tr></thead>
        <tbody>
          ${itens.map(x => `
            <tr>
              <td>${x.data.slice(8, 10)}/${x.data.slice(5, 7)}/${x.data.slice(0, 4)}</td>
              <td>${esc(x.desc)} ${x.parcela ? `(${esc(x.parcela)})` : ''}</td>
              <td class="num ${x.valor > 0 ? 'pos' : ''}">${x.valor > 0 ? '+ ' : ''}${moed(x.valor)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  /** "Fatura2026-11-20.csv" → "2026-11-20": nas faturas de cartão, a data do nome é o vencimento. */
  function vencimentoDoNome(nome) {
    const m = String(nome || '').match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/);
    return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[3]) >= 1 && Number(m[3]) <= 31 ? `${m[1]}-${m[2]}-${m[3]}` : '';
  }

  /**
   * A mesma conta, venha o extrato em OFX ou em PDF: primeiro pela chave do arquivo, depois pelo
   * código do banco + número da conta (só os dígitos, sem zeros à esquerda; com ou sem o dígito
   * verificador; o OFX do Itaú, por exemplo, pode trazer agência e conta juntas).
   */
  function digitosConta(s) {
    return String(s || '').replace(/\D/g, '').replace(/^0+/, '');
  }
  function mesmoNumeroConta(a, b) {
    a = digitosConta(a);
    b = digitosConta(b);
    const pares = [[a, b], [a.slice(0, -1), b], [a, b.slice(0, -1)]];
    return pares.some(([x, y]) => x.length >= 4 && y.length >= 4 && (x.endsWith(y) || y.endsWith(x)));
  }
  function bancoENumero(conta) {
    if (conta.codBanco || conta.numeroConta) return { banco: conta.codBanco, numero: conta.numeroConta };
    const m = /^(?:ofx|pdf):([^:]*):([^:]*):/.exec(conta.chaveOfx || ''); // contas criadas antes da 2.3
    return m ? { banco: m[1], numero: m[2] === 'principal' ? '' : m[2] } : { banco: '', numero: '' };
  }
  function acharOuCriarConta(lido) {
    const tipoBate = c => (c.tipo === 'cartao') === (lido.tipoConta === 'cartao');
    let conta = state.contas.find(c => c.chaveOfx === lido.chaveConta)
      || state.contas.find(c => {
        const { banco, numero } = bancoENumero(c);
        return tipoBate(c) && banco && lido.codBanco
          && Number(banco) === Number(lido.codBanco) && mesmoNumeroConta(numero, lido.numeroConta);
      })
      // conta criada por um CSV (que não diz banco nem número) com os mesmos lançamentos
      || contaComMesmosLancamentos(lido.itens || [], c => {
        const { banco, numero } = bancoENumero(c);
        return tipoBate(c) && !(banco && numero);
      });
    if (!conta) {
      conta = {
        id: uid('ct'),
        chaveOfx: lido.chaveConta,
        nome: lido.nomeConta,
        tipo: lido.tipoConta,
        saldoInicial: 0,
        fechaDia: lido.tipoConta === 'cartao' ? 20 : null
      };
      state.contas.push(conta);
    }
    if (!conta.codBanco && lido.codBanco) conta.codBanco = lido.codBanco;
    if (!conta.numeroConta && lido.numeroConta) conta.numeroConta = lido.numeroConta;
    return conta;
  }

  /** Formato de onde veio um lançamento importado (os antigos não guardavam: deduz pelo FITID). */
  const fonteDe = tx => tx.fonte || (tx.fitid ? 'ofx' : 'csv');

  async function importarItens({ conta, itens, saldoExtrato = null, saldoExtratoData = null, fatura = '', saldos = null, fonte = 'csv' }) {
    if (conta.tipo !== 'cartao') fatura = '';
    // Saldos de fim de dia que o extrato em PDF/planilha mostra (servem para conferir os meses). Onde já há
    // saldos de outro arquivo, valem os de antes: formatos diferentes podem datar o mesmo lançamento em dias
    // diferentes (o PDF do Itaú usa o dia do Pix; a planilha, o dia em que o banco lançou). Só entram os de
    // fora do período que já tinha saldo.
    const datasSaldo = Object.keys(conta.saldos || {}).sort();
    const primeiroSaldo = datasSaldo[0] || '';
    const ultimoSaldo = datasSaldo[datasSaldo.length - 1] || '';
    const saldosNovos = Object.fromEntries(Object.entries(saldos || {})
      .filter(([d]) => !datasSaldo.length || d > ultimoSaldo || d < primeiroSaldo));
    if (Object.keys(saldosNovos).length) conta.saldos = { ...(conta.saldos || {}), ...saldosNovos };
    if (typeof saldoExtrato === 'number' && Number.isFinite(saldoExtrato)) {
      const data = saldoExtratoData || hojeStr();
      if (data > ultimoSaldo || !(data in (conta.saldos || {}))) conta.saldos = { ...(conta.saldos || {}), [data]: saldoExtrato };
      if (!conta.saldoExtratoData || data >= conta.saldoExtratoData) {
        conta.saldoExtrato = saldoExtrato;
        conta.saldoExtratoData = data;
        conta.saldoInicialManual = false;
      }
    }

    // Chave de cada lançamento já importado nesta conta → o lançamento (para não duplicar).
    const existentes = new Map();
    for (const tx of state.lancamentos) {
      if (tx.contaId !== conta.id) continue;
      if (tx.fitid) existentes.set(`fit|${tx.fitid}|${tx.data}|${Math.round(tx.valor * 100)}`, tx);
      if (tx.hashImport) existentes.set(tx.hashImport, tx);
    }
    const marcados = [];
    // Lançamentos desta conta vindos de OUTRO formato (OFX × PDF × planilha × CSV), por valor: a descrição
    // muda de um formato para o outro e a data pode mudar uns dias (Pix no sábado, lançado na segunda).
    // O mesmo valor até 4 dias antes ou depois é o mesmo lançamento; vale o dia mais perto e, no empate, o mesmo nome.
    const deOutroFormato = new Map();
    // Período que cada outro formato já cobre nesta conta: só procura o "mesmo lançamento" se a data do novo
    // estiver dentro dele (um Pix de mesmo valor no fim do mês anterior, de outro arquivo, não é repetido).
    const faixa = {};
    for (const tx of state.lancamentos) {
      if (tx.contaId !== conta.id || !(tx.fitid || tx.hashImport) || fonteDe(tx) === fonte) continue;
      const f = faixa[fonteDe(tx)] || (faixa[fonteDe(tx)] = { ini: tx.data, fim: tx.data });
      if (tx.data < f.ini) f.ini = tx.data;
      if (tx.data > f.fim) f.fim = tx.data;
    }
    for (const tx of state.lancamentos) {
      if (tx.contaId !== conta.id || !(tx.fitid || tx.hashImport) || fonteDe(tx) === fonte) continue;
      const k = Math.round(tx.valor * 100);
      if (!deOutroFormato.has(k)) deOutroFormato.set(k, []);
      deOutroFormato.get(k).push(tx);
    }
    const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
    const mesmoNome = (a, b) => {
      const ta = new Set(BolsoIA.tokens(a));
      return BolsoIA.tokens(b).some(t => ta.has(t));
    };
    const acharDeOutroFormato = it => {
      const lista = deOutroFormato.get(Math.round(it.valor * 100)) || [];
      let melhor = -1;
      let nota = Infinity;
      lista.forEach((tx, i) => {
        const d = dias(tx.data, it.data);
        const f = faixa[fonteDe(tx)];
        if (d > 4 || !f || it.data < somaDias(f.ini, -2) || it.data > somaDias(f.fim, 2)) return;
        const n = d + (mesmoNome(tx.desc, it.desc) ? 0 : 2.5);
        if (n < nota) { nota = n; melhor = i; }
      });
      return melhor >= 0 ? lista.splice(melhor, 1)[0] : null;
    };

    const occNoArquivo = new Map();
    const novos = [];
    const lote = uid('imp'); // cada importação tem um número, para poder ser desfeita inteira
    let duplicados = 0;

    for (const it of itens) {
      const centavos = Math.round(it.valor * 100);
      const baseKey = `${conta.id}|${it.data}|${norm(it.descHash || it.desc)}|${centavos}`;
      const occ = (occNoArquivo.get(baseKey) || 0) + 1;
      occNoArquivo.set(baseKey, occ);
      const hashImport = `${baseKey}#${occ}`;
      // Alguns bancos repetem o FITID em lançamentos diferentes: compara junto com data e valor.
      const chave = it.fitid ? `fit|${it.fitid}|${it.data}|${centavos}` : hashImport;

      const jaTem = existentes.get(chave) || (it.fitid ? existentes.get(hashImport) : null);
      if (jaTem) {
        duplicados++;
        // Reimportar uma fatura antiga marca a qual fatura cada compra pertence.
        if (fatura && !jaTem.fatura) {
          jaTem.fatura = fatura;
          marcados.push(jaTem);
        }
        continue;
      }
      const outro = acharDeOutroFormato(it);
      if (outro) {
        duplicados++;
        // Guarda o FITID para a próxima importação em OFX reconhecer direto.
        if (it.fitid && !outro.fitid) { outro.fitid = it.fitid; marcados.push(outro); }
        continue;
      }
      existentes.set(chave, true);

      const sug = classificarPorRegra(it.descHash || it.desc, it.valor);
      novos.push({
        id: uid('tx'),
        contaId: conta.id,
        data: it.data,
        desc: it.desc,
        // descrição original do arquivo, quando foi limpa (Nubank): as regras ainda veem o CNPJ de quem recebeu
        ...(it.descHash && it.descHash !== it.desc ? { descHash: it.descHash } : {}),
        valor: it.valor,
        catId: sug ? sug.catId : '',
        subId: sug ? sug.subId : '',
        catOrigem: sug ? 'regra' : '',
        ...(sug && sug.pessoas && sug.pessoas.length ? { pessoas: [...sug.pessoas] } : {}),
        ...(sug && sug.partes && Object.keys(sug.partes).length ? { partes: { ...sug.partes } } : {}),
        parcela: it.parcela || '',
        fitid: it.fitid || '',
        fatura,
        fonte,
        hashImport,
        lote
      });
    }

    state.lancamentos.push(...novos);
    const conciliados = conciliarTransferencias();
    for (const c of state.contas) recalcularSaldoInicialPorExtrato(c);

    await kvSet('contas', state.contas);
    await dbPutLanc([...new Set([...novos, ...conciliados, ...marcados])]);
    treinarIA();

    if (novos.length) state.mes = novos.map(x => x.data).sort().pop().slice(0, 7);
    pedirArmazenamentoPersistente();

    return {
      novos: novos.length,
      duplicados,
      autoClassificados: novos.filter(x => x.catId).length,
      paresTransf: conciliados.length,
      contaNome: conta.nome,
      contaId: conta.id,
      lote: novos.length ? lote : ''
    };
  }

  function adicionarResultadoImport(fileName, res, erro = '', aguarde = '') {
    const box = $('#importRes');
    // Troca o "Lendo…" do mesmo arquivo pelo resultado.
    box.querySelectorAll('.res.lendo').forEach(el => { if (el.dataset.arq === fileName) el.remove(); });
    const div = document.createElement('div');
    if (aguarde) {
      div.className = 'res lendo';
      div.dataset.arq = fileName;
      div.innerHTML = `<b>${esc(fileName)}</b><br>${esc(aguarde)}`;
    } else if (erro) {
      div.className = 'res erro';
      div.innerHTML = `<b>${esc(fileName)}</b><br>${esc(erro)}`;
    } else {
      div.className = 'res';
      div.innerHTML = `
        <b>${esc(fileName)}</b> <span class="tag-n">${esc(res.contaNome)}</span><br>
        <b>${res.novos}</b> ${res.novos === 1 ? 'lançamento importado' : 'lançamentos importados'}
        ${res.duplicados ? ` · ${res.duplicados} repetidos ignorados` : ''}
        ${res.autoClassificados ? ` · ${res.autoClassificados} classificados sozinhos` : ''}
        ${res.paresTransf ? ` · ${res.paresTransf} transferências ou pagamentos de fatura reconhecidos` : ''}
        ${res.conferido ? `<br>${res.conferido}` : ''}
      `;
    }
    box.prepend(div);
    if (res && res.lote) registrarImportacao(fileName, res);
  }

  /* ---------- Histórico de importações (desfazer uma importação inteira) ---------- */

  async function registrarImportacao(arquivo, res) {
    const h = (await kvGet('importacoes', [])).filter(x => x.lote !== res.lote);
    h.unshift({ lote: res.lote, arquivo, conta: res.contaNome, contaId: res.contaId, n: res.novos, quando: new Date().toISOString() });
    await kvSet('importacoes', h.slice(0, 30));
    renderHistoricoImport();
  }

  async function renderHistoricoImport() {
    const el = $('#impHist');
    if (!el) return;
    const vivos = new Map();
    for (const tx of state.lancamentos) if (tx.lote) vivos.set(tx.lote, (vivos.get(tx.lote) || 0) + 1);
    const h = (await kvGet('importacoes', [])).filter(x => vivos.has(x.lote));
    el.hidden = state.exemplo || !h.length;
    if (el.hidden) return;
    el.innerHTML = `<h2>Importações anteriores</h2>
      <p class="mut">Importou o arquivo errado ou na conta errada? Desfazer apaga só os lançamentos que vieram daquele arquivo.</p>
      ${h.map(x => `<div class="imp-l"><span><b>${esc(x.arquivo)}</b><small>${esc(x.conta)} · ${vivos.get(x.lote)} ${vivos.get(x.lote) === 1 ? 'lançamento' : 'lançamentos'} · ${dataBR(x.quando.slice(0, 10))}</small></span>
        <button type="button" class="btn sm" data-desfazer-imp="${esc(x.lote)}">Desfazer</button></div>`).join('')}`;
    $$('[data-desfazer-imp]', el).forEach(b => { b.onclick = () => confirmarDesfazerImportacao(b.dataset.desfazerImp); });
  }

  function confirmarDesfazerImportacao(lote) {
    const sai = state.lancamentos.filter(tx => tx.lote === lote);
    const mexidos = sai.filter(tx => tx.catOrigem === 'usuario' || tx.vaquinha || tx.vaquinhaDe || (tx.pessoas || []).length).length;
    abrirModal({
      titulo: 'Desfazer importação',
      desc: `${sai.length} ${sai.length === 1 ? 'lançamento será apagado' : 'lançamentos serão apagados'}.`
        + (mexidos ? ` ${mexidos} ${mexidos === 1 ? 'deles já tinha' : 'deles já tinham'} categoria, pessoa ou vaquinha escolhida por você; isso também sai.` : '')
        + ' Os outros lançamentos não mudam. Para trazer de volta, é só importar o arquivo de novo.',
      html: '',
      okTexto: 'Desfazer importação',
      onOk: async () => { await desfazerImportacao(lote); return true; }
    });
  }

  async function desfazerImportacao(lote) {
    const sai = state.lancamentos.filter(tx => tx.lote === lote);
    if (!sai.length) return;
    const ids = new Set(sai.map(tx => tx.id));
    const mud = new Set();
    // vaquinhas e devoluções ligadas a esses lançamentos voltam ao normal antes
    for (const e of state.lancamentos) {
      if (ids.has(e.id) || !e.vaquinhaDe || !ids.has(e.vaquinhaDe)) continue;
      e.usadoAbate = round2(Math.max(0, (Number(e.usadoAbate) || 0) - (Number(e.vaqValor) || 0)));
      if (e.vaqAntes) Object.assign(e, e.vaqAntes);
      delete e.vaqAntes; delete e.vaqValor; delete e.vaquinhaDe;
      mud.add(e);
    }
    for (const e of sai) {
      const g = e.vaquinhaDe && state.lancamentos.find(x => x.id === e.vaquinhaDe && !ids.has(x.id));
      if (!g) continue;
      g.abatido = round2(Math.max(0, (Number(g.abatido) || 0) - (Number(e.vaqValor) || 0)));
      if (!state.lancamentos.some(x => x.vaquinhaDe === g.id && !ids.has(x.id))) delete g.vaquinha;
      mud.add(g);
    }
    state.lancamentos = state.lancamentos.filter(tx => !ids.has(tx.id));
    for (const id of ids) await dbDelLanc(id);
    for (const tx of desfazerEstornosSoltos()) mud.add(tx);
    // transferência que tinha o outro lado nesta importação volta a ficar sem par (ou acha outro)
    for (const tx of conciliarTransferencias()) mud.add(tx);
    if (mud.size) await dbPutLanc([...mud]);
    let contasMud = false;
    for (const c of state.contas) if (recalcularSaldoInicialPorExtrato(c)) contasMud = true;
    if (contasMud) await kvSet('contas', state.contas);
    treinarIA();
    render();
    renderHistoricoImport();
    toast(`Importação desfeita: ${ids.size} ${ids.size === 1 ? 'lançamento apagado' : 'lançamentos apagados'}`);
  }

  async function processarArquivosImport(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    for (const file of files) {
      try {
        if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf' || BolsoPDF.ehPlanilha(file)) {
          await importarPDF(file);
          continue;
        }
        const txt = await lerArquivoTexto(file);
        const ehOFX = /\.ofx$/i.test(file.name) || /<OFX>|<STMTTRN>/i.test(txt);

        if (ehOFX) {
          const parsed = parseOFX(txt, file.name);
          if (!parsed.itens.length) {
            adicionarResultadoImport(file.name, null, 'Nenhum lançamento encontrado neste arquivo OFX.');
            continue;
          }
          const conta = acharOuCriarConta(parsed);
          const res = await importarItens({
            conta,
            fonte: 'ofx',
            fatura: vencimentoDoNome(file.name),
            itens: parsed.itens,
            saldoExtrato: parsed.saldoExtrato,
            saldoExtratoData: parsed.saldoExtratoData
          });
          adicionarResultadoImport(file.name, res);
        } else {
          const parsed = parseCSVBruto(txt);
          if (!parsed) {
            adicionarResultadoImport(file.name, null, 'Não foi possível ler colunas válidas neste CSV.');
            continue;
          }
          state.csvFila.push({ fileName: file.name, parsed });
        }
      } catch (err) {
        adicionarResultadoImport(file.name, null, `Erro ao ler arquivo: ${err.message || err}`);
      }
    }

    avancarFilaCSV();
    render();
  }

  /**
   * Senha do PDF na janela do próprio app (window.prompt pode não aparecer no app instalado no iPhone).
   * Devolve a senha digitada ou null se ela cancelar. A senha só é usada para abrir o arquivo aqui.
   */
  function pedirSenhaPDF(nomeArquivo, errou) {
    return new Promise(resolve => {
      let respondeu = false;
      abrirModal({
        titulo: 'PDF com senha',
        desc: errou ? 'Senha incorreta. Tente de novo.' : `${nomeArquivo} tem senha (alguns bancos usam parte do CPF).`,
        html: '<label>Senha do PDF<input type="password" id="pdfSenha" autocomplete="off" autocapitalize="off" spellcheck="false"></label>',
        okTexto: 'Abrir',
        onOk: () => { respondeu = true; resolve($('#pdfSenha').value); },
        onCancel: () => { respondeu = true; resolve(null); },
        onOpen: () => $('#pdfSenha').focus()
      });
      $('#dlg').addEventListener('close', () => { if (!respondeu) resolve(null); }, { once: true });
    });
  }

  /** Extrato em PDF ou planilha (XLS): lido aqui mesmo (extrato-pdf.js), sem mandar o arquivo para lugar nenhum. */
  async function importarPDF(file) {
    const nome = file.name;
    const planilha = BolsoPDF.ehPlanilha(file);
    adicionarResultadoImport(nome, null, '', planilha ? 'Lendo a planilha…' : 'Lendo o PDF…');
    let lido;
    try {
      lido = await BolsoPDF.ler(file, errou => pedirSenhaPDF(nome, errou));
    } catch (err) {
      const senha = err && /Password/i.test(err.name || '');
      adicionarResultadoImport(nome, null, senha ? 'O PDF tem senha e não foi aberto.' : `Não foi possível abrir o arquivo: ${err.message || err}`);
      return;
    }
    if (!lido.itens.length) {
      adicionarResultadoImport(nome, null, lido.temTexto
        ? `Não encontrei lançamentos ${planilha ? 'nesta planilha' : 'neste PDF'}. Se o banco tiver, prefira o extrato em OFX ou CSV.`
        : 'Este PDF parece ser uma imagem (sem texto). Peça ao banco o extrato em OFX, CSV ou um PDF com texto.');
      return;
    }
    const conta = acharOuCriarConta(lido);
    const res = await importarItens({
      conta,
      fonte: planilha ? 'xls' : 'pdf',
      itens: lido.itens,
      saldos: lido.saldos,
      saldoExtrato: lido.saldoExtrato,
      saldoExtratoData: lido.saldoExtratoData
    });
    const { ok, erros } = lido.conferido;
    if (ok && !erros) res.conferido = `✓ Conferido com os saldos do extrato (${ok} ${ok === 1 ? 'dia' : 'dias'}).`;
    else if (erros) res.conferido = `⚠ Em ${erros} de ${ok + erros} dias a soma não bateu com o saldo do extrato. Confira os lançamentos desse período.`;
    adicionarResultadoImport(nome, res);
  }

  function avancarFilaCSV() {
    if (!state.csvAtual && state.csvFila.length > 0) {
      const prox = state.csvFila.shift();
      abrirMapeamentoCSV(prox.fileName, prox.parsed);
    }
  }

  /* ========================================================================
     Orçamento e Ajustes
     ======================================================================== */
  function media3MesesCat(catId) {
    const meses = [addMes(state.mes, -3), addMes(state.mes, -2), addMes(state.mes, -1)];
    let soma = 0;
    let qtd = 0;
    for (const m of meses) {
      const r = resumoMes(m);
      if (r.gastos > 0) {
        soma += r.porCat[catId] || 0;
        qtd++;
      }
    }
    if (!qtd) return 0;
    return Math.round((soma / qtd) / 10) * 10;
  }

  /** Limite por categoria: bolinha da cor, campo do limite, "usar média" ou a barra de quanto já gastou. */
  function renderOrcamento() {
    const cats = state.categorias.filter(c => c.tipo === 'gasto');
    const cores = coresCategorias(mesesDoPainel());
    const res = resumoMes(state.mes);
    const box = $('#orcLista');
    box.innerHTML = cats.map(c => {
      const lim = Number(state.orcamentos[c.id]) || 0;
      const sug = media3MesesCat(c.id);
      const gasto = res.porCat[c.id] || 0;
      const cor = corDe(cores, c.id);
      const extra = lim
        ? `<div class="orc-prog"><div class="trk"><i style="width:${Math.min(100, (gasto / lim) * 100)}%;background:${gasto > lim ? 'var(--neg)' : cor}"></i></div>
           <span class="cd-lb num">Gastou ${moed(gasto, true)} de ${moed(lim, true)}${gasto > lim ? ` · passou ${moed(gasto - lim, true)}` : ''}</span></div>`
        : sug > 0 ? `<button type="button" class="usar num" data-usar="${esc(c.id)}" data-v="${sug}">usar ${moed(sug, true)}</button>`
          : '<span class="cd-lb">sem histórico</span>';
      return `
        <div class="orc-l2">
          <span class="nm"><i class="bol" style="background:${cor}"></i>${esc(c.nome)}</span>
          <input type="text" inputmode="decimal" autocomplete="off" placeholder="Sem limite" data-orc="${esc(c.id)}" value="${lim ? String(lim).replace('.', ',') : ''}" aria-label="Limite de ${esc(c.nome)}">
          ${extra}
        </div>`;
    }).join('');

    renderOrcResumo(res);

    const salvar = async (cid, v) => {
      if (v > 0) state.orcamentos[cid] = v;
      else delete state.orcamentos[cid];
      await kvSet('orcamentos', state.orcamentos);
      renderOrcamento();
    };
    $$('input[data-orc]', box).forEach(inp => {
      inp.onchange = async () => { await salvar(inp.dataset.orc, Math.max(0, round2(parseValor(inp.value) || 0))); toast('Orçamento atualizado'); };
    });
    $$('button[data-usar]', box).forEach(b => {
      b.onclick = async () => { await salvar(b.dataset.usar, Number(b.dataset.v)); toast('Limite preenchido pela média'); };
    });
  }

  /** Topo do Orçamento: quanto do total já foi usado, comparado com quanto do mês já passou. */
  /** Topo da tela de Orçamento: o mesmo resumo do painel, ou um convite quando ainda não há limites. */
  function renderOrcResumo(res) {
    const el = $('#orcResumo');
    el.innerHTML = resumoOrcamentoHtml(res, false) || `
      <p class="cd-tt">Orçamento de ${esc(mesNome(state.mes).toLowerCase())}</p>
      <p class="cd-lb">Defina limites nas categorias abaixo (ou toque em "usar" para começar pela média) e o Bolso mostra aqui quanto já foi usado.</p>`;
  }

  function atualizarSelectSubRegra() {
    const rCat = $('#rCat');
    const rSub = $('#rSub');
    const c = getCat(rCat.value);
    if (c && Array.isArray(c.subs) && c.subs.length) {
      rSub.hidden = false;
      rSub.innerHTML = `<option value="">Qualquer subcategoria</option>` +
        c.subs.map(s => `<option value="${esc(s.id)}">${esc(s.nome)}</option>`).join('');
    } else {
      rSub.hidden = true;
      rSub.innerHTML = '';
    }
  }

  function renderAjustes() {
    $('#ver').textContent = VERSAO;

    const temaSalvo = localStorage.getItem('bolso-tema') || 'auto';
    $('#tema').value = temaSalvo;
    $('#contraste').value = localStorage.getItem('bolso-contraste') || 'auto';

    const ulContas = $('#contas');
    if (!state.contas.length) {
      ulContas.innerHTML = `<li style="cursor:default"><span class="mut">Nenhuma conta cadastrada ainda.</span></li>`;
    } else {
      ulContas.innerHTML = state.contas.map(c => {
        const tipoLbl = c.tipo === 'cartao' ? 'Cartão de crédito' : c.tipo === 'poupanca' ? 'Poupança' : 'Conta corrente';
        const info = c.tipo === 'cartao'
          ? `Fecha dia ${c.fechaDia || 20}`
          : `Saldo atual: ${moed(calcularSaldoConta(c))}`;
        return `
          <li data-conta-id="${esc(c.id)}">
            <div>
              <b>${esc(nomeCurto(c))}</b>
              <small>${tipoLbl} · ${info}</small>
            </div>
            <span class="seta">›</span>
          </li>
        `;
      }).join('');
      $$('li[data-conta-id]', ulContas).forEach(li => {
        li.onclick = () => {
          const c = getConta(li.dataset.contaId);
          if (c) abrirModalConta(c);
        };
      });
    }

    const ulRegras = $('#regras');
    if (!state.regras.length) {
      ulRegras.innerHTML = `<li><span class="mut">Nenhuma regra ainda. Elas aparecem aqui quando você classifica um lançamento.</span></li>`;
    } else {
      ulRegras.innerHTML = state.regras.map((r, idx) => `
        <li>
          <div>
            <b>${esc(r.texto)}</b>
            <small>→ ${esc(labelCat(r.catId, r.subId))}${(r.pessoas || []).filter(getPessoa).length ? ` · ${esc(rotulosPessoas(r))}` : ''}</small>
          </div>
          <button type="button" class="x" data-del-regra="${idx}" title="Remover regra">×</button>
        </li>
      `).join('');
      $$('button[data-del-regra]', ulRegras).forEach(btn => {
        btn.onclick = () => {
          const r = state.regras[Number(btn.dataset.delRegra)];
          if (!r) return;
          // Os que a regra classificou (não os que ela fez à mão)
          const marcados = state.lancamentos.filter(x => x.catOrigem === 'regra' && x.catId === r.catId
            && (x.subId || '') === (r.subId || '') && casaRegra(textoBusca(x.desc), r.texto, false, true, x.descHash || x.desc));
          const remover = async desfazer => {
            state.regras = state.regras.filter(x => x !== r);
            await kvSet('regras', state.regras);
            if (desfazer) {
              for (const x of marcados) {
                Object.assign(x, { catId: '', subId: '', catOrigem: '' });
                for (const id of r.pessoas || []) {
                  if (x.pessoas) x.pessoas = x.pessoas.filter(p => p !== id);
                  if (x.partes) delete x.partes[id];
                }
                if (x.pessoas && !x.pessoas.length) delete x.pessoas;
                if (x.partes && !Object.keys(x.partes).length) delete x.partes;
                // volta ao que o app sugeriria sozinho (ex.: Pix e transferências), ou fica sem categoria
                const sug = classificarPorRegra(x.descHash || x.desc, x.valor);
                if (sug) Object.assign(x, { catId: sug.catId, subId: sug.subId, catOrigem: 'regra' });
              }
              await dbPutLanc(marcados);
              treinarIA();
            }
            render();
            toast(desfazer ? `Regra removida · ${marcados.length} ${marcados.length === 1 ? 'lançamento voltou' : 'lançamentos voltaram'}` : 'Regra removida');
          };
          if (!marcados.length) { remover(false); return; }
          const nomes = nomesPessoas(r.pessoas);
          abrirModal({
            titulo: 'Remover regra?',
            desc: `"${r.texto}" → ${labelCat(r.catId, r.subId)}${nomes ? ` · ${nomes}` : ''}. Ela classificou ${marcados.length} ${marcados.length === 1 ? 'lançamento' : 'lançamentos'}.`,
            html: `<label class="chk"><input type="checkbox" id="rgDesfazer" checked> Desfazer também nesses ${marcados.length} (voltam para a classificação automática${nomes ? ` e sem ${esc(nomes)}` : ''}). Os que você classificou à mão não mudam.</label>`,
            okTexto: 'Remover',
            onOk: async () => { await remover($('#rgDesfazer').checked); }
          });
        };
      });
    }

    $('#rCat').innerHTML = state.categorias.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('');
    atualizarSelectSubRegra();

    $('#iaStatus').textContent = state.ia.total >= 3
      ? `Aprendizado ativo: ${state.ia.total} lançamentos analisados (${state.ia.tamanho} pistas).`
      : `Classifique pelo menos 3 lançamentos para ativar as sugestões inteligentes.`;

    $('#regrasPadraoT').textContent = `Ver ${REGRAS_PADRAO.length} regras automáticas embutidas`;
    $('#regrasPadrao').innerHTML = REGRAS_PADRAO.map(r => `
      <li>
        <span><b>${esc(r.texto)}</b></span>
        <span class="mut">${esc(labelCat(r.catId, r.subId))}</span>
      </li>
    `).join('');

    const ulPes = $('#pessoas-lista');
    ulPes.innerHTML = state.pessoas.length ? state.pessoas.map(p => {
      const n = state.lancamentos.filter(tx => (tx.pessoas || []).includes(p.id)).length;
      return `
        <li data-pes-edit="${esc(p.id)}">
          <div><b>${esc(p.nome)}</b><small>${n} ${n === 1 ? 'lançamento marcado' : 'lançamentos marcados'}</small></div>
          <span class="seta">›</span>
        </li>`;
    }).join('') : `<li style="cursor:default"><span class="mut">Nenhuma pessoa cadastrada.</span></li>`;
    $$('li[data-pes-edit]', ulPes).forEach(li => {
      li.onclick = () => { const p = getPessoa(li.dataset.pesEdit); if (p) abrirModalPessoa(p); };
    });

    renderArvoreCategorias();

    const ultBk = Number(localStorage.getItem('bolso-ultimo-backup') || 0);
    $('#bkInfo').textContent = ultBk
      ? `Última cópia salva em ${new Date(ultBk).toLocaleDateString('pt-BR')}.`
      : 'Nenhuma cópia salva neste navegador ainda.';
  }

  /* ========================================================================
     Modais (Lançamento, Rateio/Abate, Conta, Categoria)
     ======================================================================== */
  function abrirModal({ titulo, desc = '', html, okTexto = 'Salvar', extraTexto = '', onExtra = null, onOk, onOpen = null, onCancel = null }) {
    const dlg = $('#dlg');
    $('#dlgTitulo').textContent = titulo;
    $('#dlgDesc').textContent = desc;
    $('#dlgDesc').hidden = !desc;
    $('#dlgCorpo').innerHTML = html;
    $('#dlgOk').textContent = okTexto;

    const btnExtra = $('#dlgExtra');
    if (extraTexto) {
      btnExtra.hidden = false;
      btnExtra.textContent = extraTexto;
      btnExtra.onclick = async () => {
        if (onExtra) await onExtra();
        dlg.close();
      };
    } else {
      btnExtra.hidden = true;
      btnExtra.onclick = null;
    }

    // Cancelar (botão ou Esc) avisa direto: não dá para contar com o evento "close" em todo navegador.
    $('#dlgCancel').onclick = () => { if (onCancel) onCancel(); dlg.close(); };
    dlg.oncancel = () => { if (onCancel) onCancel(); };
    $('#dlgForm').onsubmit = async e => {
      e.preventDefault();
      const ok = await onOk();
      if (ok !== false) dlg.close();
    };

    dlg.showModal();
    if (onOpen) onOpen();
  }

  /** Texto sugerido para a regra: as duas primeiras palavras que dizem algo ("ASSOCIACAO VEREDAS"). */
  /** Pix ou TED que saiu para uma pessoa (a irmã, uma amiga): nem sempre é a mesma coisa, então não vira regra sozinho. */
  function ehPixParaPessoa(tx) {
    return tx.valor < 0 && /\bPIX\b|\bTED\b|TRANSF/.test(norm(tx.desc))
      && !RE_EMPRESA.test(textoBusca(tx.desc)) && !RE_CNPJ.test(tx.desc) && !pareceMesmaTitularidade(norm(tx.desc));
  }

  function sugerirTextoRegra(desc, tx) {
    let s = BolsoIA.textoRegra(desc, 2);
    // Se pulou palavras comuns do meio ("UNIMED BELO HORIZONTE COOPERAT" → "UNIMED COOPERAT"), o texto não
    // casaria nem com o próprio lançamento: usa então as palavras seguidas, do primeiro ao último termo.
    if (!casaRegra(textoBusca(desc), s, false, true, desc)) {
      const ws = norm(desc.split(' · ')[0]).replace(/\*/g, ' ').split(/\s+/).filter(Boolean);
      const ts = s.split(' ');
      const i = ws.indexOf(ts[0]);
      const j = i < 0 ? -1 : ws.indexOf(ts[ts.length - 1], i);
      if (i >= 0 && j >= i) {
        const junto = ws.slice(i, j + 1).join(' ');
        if (casaRegra(textoBusca(desc), junto, false, true, desc)) s = junto;
      }
    }
    // O banco às vezes corta o nome ("MARCOS AZEV" e "MARCOS AZEVEDO"): se já há no app a forma cortada,
    // sugere ela, que pega as duas. Só com o mesmo sentido, nome com 8+ letras e última palavra com 3+.
    const sinal = tx ? Math.sign(tx.valor) : 0;
    let melhor = s;
    for (const x of state.lancamentos) {
      if (sinal && Math.sign(x.valor) !== sinal) continue;
      const t = BolsoIA.textoRegra(x.desc, 2);
      const ult = t.split(' ').pop();
      if (t.length >= 8 && ult.length >= 3 && t.length < melhor.length && s.startsWith(t) && t.includes(' ')) melhor = t;
    }
    return melhor;
  }

  /** Lançamentos já no app que a regra pegaria (mesmo sentido; nunca os que ela classificou à mão). */
  function parecidosComRegra(texto, tx) {
    if (!norm(texto)) return [];
    const sinal = tx ? Math.sign(tx.valor) : -1;
    return state.lancamentos.filter(x => x !== tx && x.catOrigem !== 'usuario' &&
      Math.sign(x.valor) === sinal && casaRegra(textoBusca(x.desc), texto, false, true, x.descHash || x.desc));
  }

  /** Cria (ou troca) a regra e aplica a todos os lançamentos parecidos que ela não classificou à mão. */
  async function criarRegraEAplicar(texto, catId, subId, tx, pessoas = [], partes = {}, antes = null) {
    const chave = norm(texto);
    if (!chave || !getCat(catId)) return 0;
    const temPartes = Object.keys(partes).length > 0;
    state.regras = state.regras.filter(r => norm(r.texto) !== chave);
    state.regras.unshift({ texto: chave, catId, subId, ...(pessoas.length ? { pessoas: [...pessoas] } : {}),
      ...(temPartes ? { partes: { ...partes } } : {}) });
    await kvSet('regras', state.regras);
    const lista = parecidosComRegra(chave, tx);
    for (const x of lista) {
      if (antes && !antes.has(x.id)) antes.set(x.id, JSON.parse(JSON.stringify(x)));
      Object.assign(x, { catId, subId, catOrigem: 'regra' });
      if (pessoas.length) {
        x.pessoas = [...new Set([...(x.pessoas || []), ...pessoas])];
        for (const id of pessoas) {
          if (Number.isFinite(partes[id])) x.partes = { ...(x.partes || {}), [id]: partes[id] };
          else if (x.partes) delete x.partes[id];
        }
        if (x.partes && !Object.keys(x.partes).length) delete x.partes;
      }
    }
    await dbPutLanc(lista);
    return lista.length;
  }

  function abrirModalLancamento(tx = null, opts = {}) {
    const novo = !tx;
    // Lançamento que veio do extrato: data, valor, conta e sentido (entrou/saiu) são os do banco.
    const importado = Boolean(tx && (tx.fitid || tx.hashImport));
    const trava = importado ? 'disabled' : '';
    const tipos = !importado ? ['gasto', 'receita', 'mov'] : tx.valor > 0 ? ['receita', 'mov'] : ['gasto', 'mov'];
    const tipoIni = tx
      ? (getCat(tx.catId)?.tipo === 'mov' ? 'mov' : tx.valor > 0 ? 'receita' : 'gasto')
      : 'gasto';

    const contaOpts = state.contas.length
      ? state.contas.map(c => `<option value="${esc(c.id)}" ${tx && tx.contaId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')
      : `<option value="__padrao__">Carteira / Conta Principal</option>`;

    // Parte de cada pessoa marcada: em % ou em R$ (vira %). Em branco = o lançamento todo é dela.
    const valorDoDialogo = () => Math.abs(parseValor($('#dlValor').value)) || Math.abs(tx ? tx.valor : 0);
    const lerPartes = () => {
      const o = {};
      for (const inp of $$('#dlPartes input[data-parte]')) {
        const v = parseValor(inp.value);
        if (!Number.isFinite(v) || v <= 0) continue;
        const un = $(`#dlPartes select[data-parte-un="${inp.dataset.parte}"]`).value;
        const tot = valorDoDialogo();
        let pc = un === 'rs' ? (tot ? v / tot * 100 : 0) : v;
        pc = Math.round(Math.min(pc, 100) * 10000) / 10000;
        if (pc > 0 && pc < 99.995) o[inp.dataset.parte] = pc;
      }
      return o;
    };

    abrirModal({
      titulo: opts.titulo || (novo ? 'Novo lançamento' : 'Editar lançamento'),
      okTexto: opts.okTexto || 'Salvar',
      desc: [
        importado ? `Veio do extrato de ${getConta(tx.contaId)?.nome || 'uma conta'}: data, valor e conta são os do banco.` : '',
        tx && tx.abatido > 0 ? `Já possui ${moed(tx.abatido)} abatidos por reembolso.` : ''
      ].filter(Boolean).join(' '),
      extraTexto: novo ? '' : 'Excluir',
      onExtra: novo ? null : async () => {
        const ct = getConta(tx.contaId);
        state.lancamentos = state.lancamentos.filter(x => x.id !== tx.id);
        await dbDelLanc(tx.id);
        const soltos = desfazerEstornosSoltos();
        if (soltos.length) await dbPutLanc(soltos);
        if (ct && recalcularSaldoInicialPorExtrato(ct)) {
          await kvSet('contas', state.contas);
        }
        treinarIA();
        toast('Lançamento excluído');
        render();
      },
      html: `
        <div class="grid2">
          <label>Data<input type="date" id="dlData" required ${trava} value="${esc(tx ? tx.data : hojeStr())}"></label>
          <label>Valor (R$)<input type="text" id="dlValor" inputmode="decimal" autocomplete="off" placeholder="0,00" required ${trava} value="${tx ? campoValor(Math.abs(tx.valor)) : ''}"></label>
        </div>
        <label>Descrição<input id="dlDesc" maxlength="100" required placeholder="Ex.: Supermercado, Salário, Pix..." value="${esc(tx ? tx.desc : '')}"></label>
        <div class="grid2">
          <label>Tipo
            <select id="dlTipo">
              ${tipos.map(t => `<option value="${t}" ${tipoIni === t ? 'selected' : ''}>${{ gasto: 'Gasto (saída)', receita: 'Entrada (receita)', mov: 'Não conta (transf./fatura)' }[t]}</option>`).join('')}
            </select>
          </label>
          <label>Conta ou cartão<select id="dlConta" ${trava}>${contaOpts}</select></label>
        </div>
        <div class="grid2">
          <label>Categoria<select id="dlCat"></select></label>
          <label id="dlSubWrap">Subcategoria<select id="dlSub"></select></label>
        </div>
        ${novo ? `
          <label>Parcelas
            <select id="dlParc">
              <option value="1">À vista (1x)</option>
              ${Array.from({ length: 23 }, (_, i) => `<option value="${i + 2}">${i + 2}x</option>`).join('')}
            </select>
          </label>
        ` : ''}
        ${tx && tx.vaquinha ? (() => {
          const rv = resumoVaquinha(tx);
          return `<div class="sub-box vq-painel">
            <span class="sub-box-tit">${tx.vaquinha.tipo === 'devolucao' ? 'Devolução' : 'Vaquinha'}</span>
            <p class="vq-tot">Recebeu <b>${moed(rv.total)}</b> em ${rv.npix} Pix de ${rv.lista.length} ${rv.lista.length === 1 ? 'pessoa' : 'pessoas'} · sua parte <b>${moed(valorLiquidoGasto(tx))}</b></p>
            <div class="vq-barra"><i style="width:${Math.min(100, Math.round(rv.total / Math.abs(tx.valor) * 100))}%"></i></div>
            <p class="mut vq-dica">Quem mandou menos aparece primeiro.</p>
            <ul class="vq-quem">${rv.lista.map(p => `<li><span>${esc(p.nome)}</span><span class="num">${moed(p.v)}${p.n > 1 ? ` <small>(${p.n} Pix)</small>` : ''}</span></li>`).join('')}</ul>
            <button type="button" class="btn sm" id="dlVqDesfazer">${tx.vaquinha.tipo === 'devolucao' ? 'Desfazer devolução' : 'Desfazer vaquinha'}</button>
          </div>`;
        })() : ''}
        ${state.pessoas.length ? `
          <div class="pes-campo"><span class="pes-lbl">Para quem</span>
            <div class="pes" id="dlPes">${state.pessoas.map(p => {
              const on = tx && (tx.pessoas || []).includes(p.id);
              return `<button type="button" class="pes-chip ${on ? 'on' : ''}" data-pes="${esc(p.id)}" aria-pressed="${on}">${esc(p.nome)}</button>`;
            }).join('')}</div>
            <div id="dlPartes"></div>
          </div>` : ''}
        <label id="dlRatWrap">Valor a receber de rateio (opcional)
          <input type="text" id="dlRat" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${tx && tx.rateioEsperado ? campoValor(tx.rateioEsperado) : ''}">
        </label>
        <div class="sub-box" id="dlRegraBox" hidden>
          <label class="chk"><input type="checkbox" id="dlRegraOn"> <span id="dlRegraOnTxt">Fazer o mesmo com os parecidos (os que já estão no app e os próximos)</span></label>
          <div id="dlRegraCorpo">
            <label>Parecidos: descrição com o texto<input id="dlRegraTxt" maxlength="60"></label>
            <label class="chk" id="dlRegraPesWrap" hidden><input type="checkbox" id="dlRegraPes"> Marcar também <b id="dlRegraPesNomes"></b> nos parecidos</label>
            <p id="dlRegraN" style="margin:0"></p>
            <p class="mut" id="dlRegraEx" style="margin:0"></p>
          </div>
        </div>
      `,
      onOpen: () => {
        const dlTipo = $('#dlTipo');
        const dlCat = $('#dlCat');
        const dlSub = $('#dlSub');
        const dlSubWrap = $('#dlSubWrap');
        const dlRatWrap = $('#dlRatWrap');

        const syncSubs = () => {
          const c = getCat(dlCat.value);
          if (c && c.subs && c.subs.length) {
            dlSubWrap.hidden = false;
            dlSub.innerHTML = `<option value="">Geral</option>` +
              c.subs.map(s => `<option value="${esc(s.id)}" ${tx && tx.subId === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('');
          } else {
            dlSubWrap.hidden = true;
            dlSub.innerHTML = '';
          }
        };

        const syncCats = () => {
          const t = dlTipo.value;
          dlRatWrap.hidden = t !== 'gasto';
          const list = state.categorias.filter(c => c.tipo === t);
          // "Sem categoria" também é escolha: antes, abrir um lançamento sem categoria e salvar dava a ele a primeira da lista
          dlCat.innerHTML = `<option value="">Sem categoria</option>` +
            list.map(c => `<option value="${esc(c.id)}" ${tx && tx.catId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('');
          if (tx && tx.catId && list.some(c => c.id === tx.catId)) dlCat.value = tx.catId;
          else if (tx) dlCat.value = '';
          else if (list.length) dlCat.value = list[0].id;
          syncSubs();
        };

        dlTipo.onchange = syncCats;
        dlCat.onchange = syncSubs;
        syncCats();

        // Regra: texto sugerido (editável) e quantos lançamentos que já estão no app ela também pegaria.
        const txt = $('#dlRegraTxt');
        txt.value = sugerirTextoRegra($('#dlDesc').value, tx);
        const catIni = tx ? tx.catId : '';
        const subIni = tx ? (tx.subId || '') : '';
        // "Para quem": marca uma ou mais pessoas cadastradas
        const btVq = $('#dlVqDesfazer');
        if (btVq) btVq.onclick = () => { $('#dlg').close(); desfazerVaquinha(tx); };
        const pesSel = () => $$('#dlPes .pes-chip.on').map(b => b.dataset.pes);
        const chavePes = () => {
          const p = lerPartes();
          return pesSel().sort().map(id => `${id}${Number.isFinite(p[id]) ? '=' + p[id] : ''}`).join(',');
        };
        let marcouRegraPes = false;
        // Campo "Parte de <nome>" para cada pessoa marcada (guarda o que já foi digitado ao marcar outra)
        const digitado = {};
        if (tx && tx.partes) for (const [id, pc] of Object.entries(tx.partes)) digitado[id] = { v: String(Math.round(pc * 100) / 100).replace('.', ','), un: 'pct' };
        const eqParte = id => {
          const inp = $(`#dlPartes input[data-parte="${id}"]`);
          const un = $(`#dlPartes select[data-parte-un="${id}"]`).value;
          const v = parseValor(inp.value);
          const tot = valorDoDialogo();
          const eq = $(`#dlPartes [data-parte-eq="${id}"]`);
          if (!Number.isFinite(v) || v <= 0 || !tot) { eq.textContent = 'em branco = tudo'; return; }
          eq.textContent = un === 'rs' ? `= ${fmtPct(Math.min(v / tot * 100, 100))}` : `= ${moed(Math.min(v, 100) / 100 * tot)}`;
        };
        const renderPartes = () => {
          const box = $('#dlPartes');
          if (!box) return;
          for (const inp of $$('input[data-parte]', box)) {
            digitado[inp.dataset.parte] = { v: inp.value, un: $(`select[data-parte-un="${inp.dataset.parte}"]`, box).value };
          }
          box.innerHTML = pesSel().map(id => {
            const d = digitado[id] || { v: '', un: 'pct' };
            return `<div class="parte"><span>Parte de ${esc(getPessoa(id).nome)}</span>
              <span class="parte-in"><input type="text" inputmode="decimal" data-parte="${esc(id)}" value="${esc(d.v)}" placeholder="tudo" aria-label="Parte de ${esc(getPessoa(id).nome)}">
              <select data-parte-un="${esc(id)}" aria-label="Unidade"><option value="pct" ${d.un === 'pct' ? 'selected' : ''}>%</option><option value="rs" ${d.un === 'rs' ? 'selected' : ''}>R$</option></select></span>
              <small data-parte-eq="${esc(id)}"></small></div>`;
          }).join('');
          for (const inp of $$('input[data-parte]', box)) {
            const id = inp.dataset.parte;
            const sel = $(`select[data-parte-un="${id}"]`, box);
            inp.oninput = () => { eqParte(id); atualizar(); };
            sel.onchange = () => {
              // troca a unidade convertendo o que já estava escrito
              const v = parseValor(inp.value);
              const tot = valorDoDialogo();
              if (Number.isFinite(v) && v > 0 && tot) {
                const nv = sel.value === 'rs' ? Math.min(v, 100) / 100 * tot : v / tot * 100;
                inp.value = String(Math.round(nv * 100) / 100).replace('.', ',');
              }
              eqParte(id); atualizar();
            };
            eqParte(id);
          }
        };
        $$('#dlPes .pes-chip').forEach(b => {
          b.onclick = () => {
            b.classList.toggle('on');
            b.setAttribute('aria-pressed', b.classList.contains('on'));
            renderPartes();
            atualizar();
          };
        });
        $('#dlRegraPes').onchange = () => { marcouRegraPes = true; };
        const pixPessoa = !!tx && ehPixParaPessoa(tx);
        let marcouRegraOn = false;
        $('#dlRegraOn').onchange = () => { marcouRegraOn = true; atualizar(); };
        const atualizar = () => {
          // Só ao trocar a categoria de um lançamento que já existia (o manual é dela, não vira regra),
          // ou ao marcar pessoa numa entrada (Pix do genitor: os próximos já vêm marcados).
          const sel = pesSel();
          const mudouPes = chavePes() !== pesIni;
          $('#dlRegraBox').hidden = novo || !dlCat.value || ((dlCat.value === catIni && (dlSub.value || '') === subIni)
            && !(mudouPes && sel.length));
          // Só a pessoa mudou: o tique principal já é "marcar a pessoa nos parecidos".
          const soPes = dlCat.value === catIni && (dlSub.value || '') === subIni;
          $('#dlRegraOnTxt').textContent = soPes
            ? `Marcar também ${nomesPessoas(sel)} nos parecidos (os que já estão no app e os próximos)`
            : 'Fazer o mesmo com os parecidos (os que já estão no app e os próximos)';
          // Entrada (pensão do pai): sim. Gasto só da pessoa (farmácia) ou Pix para alguém: só se ela ticar.
          if (!marcouRegraOn) $('#dlRegraOn').checked = dlTipo.value === 'receita' || (!soPes && !pixPessoa);
          $('#dlRegraCorpo').hidden = !$('#dlRegraOn').checked;
          $('#dlRegraPesWrap').hidden = !sel.length || soPes;
          $('#dlRegraPesNomes').textContent = nomesPessoas(sel);
          if (!marcouRegraPes) $('#dlRegraPes').checked = dlTipo.value === 'receita';
          const lista = parecidosComRegra(txt.value, tx);
          $('#dlRegraN').textContent = lista.length
            ? `Vale também para ${lista.length} ${lista.length === 1 ? 'lançamento que já está' : 'lançamentos que já estão'} no app.`
            : 'Nenhum outro lançamento no app tem esse texto; vale para os próximos.';
          $('#dlRegraEx').textContent = lista.length
            ? `Ex.: ${lista.slice(0, 3).map(x => `${x.data.slice(8, 10)}/${x.data.slice(5, 7)} ${x.desc} (${moed(Math.abs(x.valor))})`).join('; ')}${lista.length > 3 ? '…' : ''}. Os que você classificou à mão não mudam.`
            : '';
        };
        dlTipo.onchange = () => { syncCats(); atualizar(); };
        dlCat.onchange = () => { syncSubs(); atualizar(); };
        dlSub.onchange = atualizar;
        txt.oninput = atualizar;
        renderPartes();
        const pesIni = chavePes();
        atualizar();
      },
      onOk: async () => {
        const data = $('#dlData').value;
        const absVal = Math.abs(parseValor($('#dlValor').value));
        const desc = $('#dlDesc').value.trim();
        const tipo = $('#dlTipo').value;
        const catId = $('#dlCat').value;
        const subId = $('#dlSub').value || '';
        const rat = Math.max(0, parseValor($('#dlRat').value) || 0);
        const pessoasSel = $$('#dlPes .pes-chip.on').map(b => b.dataset.pes);
        const partesSel = partesDe({ partes: lerPartes() }, pessoasSel);
        const temPartes = Object.keys(partesSel).length > 0;
        const soPessoa = !!tx && tx.catId === catId && (tx.subId || '') === subId;
        // Como estava antes de salvar (este lançamento e as regras), para o botão Desfazer
        const antes = new Map();
        if (tx) antes.set(tx.id, JSON.parse(JSON.stringify(tx)));
        const regrasAntes = JSON.parse(JSON.stringify(state.regras));
        if (!data || !Number.isFinite(absVal) || absVal <= 0 || !desc) return false;

        let contaId = $('#dlConta').value;
        if (contaId === '__padrao__') {
          const ct = { id: uid('ct'), nome: 'Conta Principal', tipo: 'corrente', saldoInicial: 0 };
          state.contas.push(ct);
          contaId = ct.id;
          await kvSet('contas', state.contas);
        }

        // "Não conta" mantém o sentido: um Pix recebido de você mesma continua sendo entrada.
        const sinal = importado ? Math.sign(tx.valor)
          : tipo === 'receita' ? 1 : tipo === 'gasto' ? -1 : (tx ? Math.sign(tx.valor) || -1 : -1);
        const valorFinal = importado ? tx.valor : round2(sinal * absVal);

        if (novo) {
          const nParc = Number($('#dlParc')?.value || 1);
          const criados = [];
          for (let p = 1; p <= nParc; p++) {
            const dtP = p === 1 ? data : diaNoMes(addMes(data.slice(0, 7), p - 1), data.slice(8, 10));
            criados.push({
              id: uid('tx'),
              contaId,
              data: dtP,
              desc,
              valor: valorFinal,
              catId,
              subId,
              catOrigem: 'usuario',
              ...(pessoasSel.length ? { pessoas: [...pessoasSel] } : {}),
              ...(temPartes ? { partes: { ...partesSel } } : {}),
              parcela: nParc > 1 ? `${p}/${nParc}` : '',
              rateioEsperado: p === 1 && rat > 0 ? round2(rat) : 0
            });
          }
          state.lancamentos.push(...criados);
          await dbPutLanc(criados);
          state.mes = data.slice(0, 7);
        } else {
          const contaAntigaId = tx.contaId;
          if ((tx.catId || '') !== catId || (tx.subId || '') !== subId) tx.catOrigem = 'usuario';
          if (!importado) {
            tx.data = data;
            tx.valor = valorFinal;
            tx.contaId = contaId;
          }
          tx.desc = desc;
          tx.catId = catId;
          tx.subId = subId;
          if (pessoasSel.length) tx.pessoas = pessoasSel; else delete tx.pessoas;
          if (temPartes) tx.partes = { ...partesSel }; else delete tx.partes;
          tx.rateioEsperado = tipo === 'gasto' ? round2(rat) : 0;
          await dbPutLanc(tx);

          let mudouConta = false;
          for (const cid of new Set([contaAntigaId, contaId])) {
            const ct = getConta(cid);
            if (ct && recalcularSaldoInicialPorExtrato(ct)) mudouConta = true;
          }
          if (mudouConta) await kvSet('contas', state.contas);
        }

        // Parecidos só com o tique; quando só a pessoa mudou, o tique já é marcar a pessoa.
        const comParecidos = !$('#dlRegraBox').hidden && $('#dlRegraOn').checked;
        const comPes = soPessoa || (!$('#dlRegraPesWrap').hidden && $('#dlRegraPes').checked);
        const aplicados = !comParecidos ? 0
          : await criarRegraEAplicar($('#dlRegraTxt').value, catId, subId, tx,
            comPes ? pessoasSel : [], comPes ? partesSel : {}, antes);
        const soltos = desfazerEstornosSoltos();
        if (soltos.length) await dbPutLanc(soltos);

        treinarIA();
        const msg = aplicados ? `Salvo · e mais ${aplicados} ${aplicados === 1 ? 'parecido' : 'parecidos'}`
          : novo ? 'Lançamento salvo' : 'Alterações salvas';
        render();
        if (novo) toast(msg);
        else toast(msg, { texto: 'Desfazer', fn: () => desfazerEdicao(antes, regrasAntes) });
        // "Salvar e próximo": abre o seguinte depois que este diálogo fechar
        if (opts.proximo) setTimeout(opts.proximo, 0);
      }
    });
  }

  /**
   * Classificar os gastos sem categoria do mês um atrás do outro, do maior para o menor.
   * Os que uma regra nova já resolveu no caminho são pulados.
   */
  function classificarUmPorUm(fila = null, i = 0) {
    const sem = id => { const t = state.lancamentos.find(x => x.id === id); return t && !getCat(t.catId) ? t : null; };
    const ids = fila || lancamentosDoMes(state.mes).filter(tx => ehGasto(tx) && !getCat(tx.catId))
      .sort((a, b) => valorLiquidoGasto(b) - valorLiquidoGasto(a)).map(tx => tx.id);
    let k = i;
    while (k < ids.length && !sem(ids[k])) k++;
    if (k >= ids.length) {
      if (fila) toast('Pronto: todos os gastos do mês têm categoria');
      return;
    }
    const resta = ids.slice(k + 1).filter(sem).length;
    abrirModalLancamento(sem(ids[k]), {
      titulo: resta ? `Sem categoria · faltam ${resta + 1}` : 'Sem categoria · último',
      okTexto: resta ? 'Salvar e próximo' : 'Salvar',
      proximo: resta ? () => classificarUmPorUm(ids, k + 1) : null
    });
  }

  /** Volta os lançamentos e as regras ao que eram antes de salvar (botão Desfazer do aviso). */
  async function desfazerEdicao(antes, regrasAntes) {
    const mud = [];
    const contas = new Set();
    for (const [id, velho] of antes) {
      const cur = state.lancamentos.find(x => x.id === id);
      if (!cur) continue;
      contas.add(cur.contaId);
      contas.add(velho.contaId);
      for (const k of Object.keys(cur)) delete cur[k];
      Object.assign(cur, velho);
      mud.push(cur);
    }
    state.regras = regrasAntes;
    await kvSet('regras', state.regras);
    if (mud.length) await dbPutLanc(mud);
    let mudouConta = false;
    for (const cid of contas) {
      const ct = getConta(cid);
      if (ct && recalcularSaldoInicialPorExtrato(ct)) mudouConta = true;
    }
    if (mudouConta) await kvSet('contas', state.contas);
    const soltos = desfazerEstornosSoltos();
    if (soltos.length) await dbPutLanc(soltos);
    treinarIA();
    render();
    toast(mud.length > 1 ? `Desfeito · ${mud.length} lançamentos voltaram` : 'Desfeito');
  }

  /* ---------- Vaquinha: muitos Pix pequenos que pagam de volta um gasto dela ---------- */
  // Ex.: ela pagou R$ 630 para a Arielle e 19 pessoas mandaram a parte delas. Esses Pix não são
  // "Entrou": abatem o gasto, que fica só com a parte dela.
  const diaNum = tx => Date.parse(`${tx.data}T12:00:00Z`) / 86400000;
  /** Quem mandou: 1ª palavra + 2 letras da 2ª (o banco corta: "CAROLINA SC" e "CAROLINA SCHUC" são a mesma pessoa). */
  function chaveRemetente(tx) {
    const nome = norm(limparPrefixos(tx.desc).split(' · ')[0]).replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean);
    return nome.length ? `${nome[0]} ${(nome[1] || '').slice(0, 2)}`.trim() : '';
  }
  /** Quem manda dinheiro em vários meses (salário, pensão, alguém da família) não entra em vaquinha. */
  function remetentesRecorrentes() {
    const meses = {};
    for (const e of state.lancamentos) {
      if (e.valor <= 0) continue;
      const k = chaveRemetente(e);
      if (!k) continue;
      (meses[k] = meses[k] || new Set()).add(e.data.slice(0, 7));
    }
    return new Set(Object.keys(meses).filter(k => meses[k].size >= 3));
  }
  /** Entrada que pode ser parte de vaquinha (de pessoa ou empresa), ainda não usada. */
  function entradaLivre(e, recorrentes) {
    if (e.valor <= 0 || e.vaquinhaDe || e.usadoAbate > 0 || e.estornoDe) return false;
    if (e.pessoas && e.pessoas.length) return false;
    if (['salario', 'pensao'].includes(e.catId)) return false; // pagamento de paciente, salário e pensão não são vaquinha
    if (ehMov(e) && e.catOrigem !== 'regra') return false;
    const t = norm(e.desc);
    // rendimento do banco e cashback não são de vaquinha (mas "Rendimentos > Divisão de gastos" pode ser)
    if (/RENDIMENTO|REND PAGO|JUROS|DIVIDENDO|CASHBACK|COR JURS/.test(t)) return false;
    if (RE_ESTORNO.test(t) || pareceMesmaTitularidade(t)) return false;
    return !recorrentes.has(chaveRemetente(e));
  }

  /**
   * Procura vaquinhas: gasto de R$ 100 ou mais e, de 3 dias antes a 7 depois, Pix recebidos de pelo
   * menos 3 remetentes diferentes, cada um até 40% do gasto, somando de 30% a 120% dele.
   * Também acha quem completa depois: Pix novo de quem já mandou para uma vaquinha, até 30 dias.
   */
  function sugestoesVaquinha() {
    const P = POLITICA.vaquinha;
    const nao = new Set(state.vaqNao || []);
    const recorrentes = remetentesRecorrentes();
    const livres = state.lancamentos.filter(e => entradaLivre(e, recorrentes));
    const usadas = new Set();
    const novas = [];
    const gastos = state.lancamentos.filter(g => g.valor <= -P.gastoMin && !ehMov(g) && !g.vaquinha && !nao.has(g.id)
      && !ehCartao(g.contaId) && valorLiquidoGasto(g) >= P.gastoMin);
    const cands = [];
    for (const g of gastos) {
      const v = Math.abs(g.valor);
      const dg = diaNum(g);
      const es = livres.filter(e => diaNum(e) >= dg - P.diasAntes && diaNum(e) <= dg + P.diasDepois && e.valor <= v * P.maxPorPessoa);
      const quem = new Set(es.map(chaveRemetente));
      const soma = es.reduce((a, e) => a + e.valor, 0);
      if (quem.size < P.minPessoas || soma < v * P.somaMin || soma > v * P.somaMax) continue;
      const mesmoDia = es.filter(e => e.data === g.data).length;
      cands.push({ g, es, soma: round2(soma), pessoas: quem.size, nota: mesmoDia * 10 - Math.abs(soma - v) / v });
    }
    for (const c of cands.sort((a, b) => b.nota - a.nota)) {
      const es = c.es.filter(e => !usadas.has(e.id));
      if (es.length < P.minPessoas) continue;
      es.forEach(e => usadas.add(e.id));
      novas.push({ tipo: 'nova', g: c.g, es, soma: round2(es.reduce((a, e) => a + e.valor, 0)), pessoas: new Set(es.map(chaveRemetente)).size });
    }
    // quem completa depois
    const atrasadas = [];
    for (const g of state.lancamentos.filter(x => x.vaquinha && x.vaquinha.tipo !== 'devolucao')) {
      const quem = new Set(state.lancamentos.filter(e => e.vaquinhaDe === g.id).map(chaveRemetente));
      const dg = diaNum(g);
      for (const e of livres) {
        if (usadas.has(e.id) || nao.has(`${g.id}:${e.id}`)) continue;
        if (diaNum(e) < dg - P.diasAntes || diaNum(e) > dg + P.diasCompletar || e.valor > Math.abs(g.valor) * P.maxPorPessoa) continue;
        if (!quem.has(chaveRemetente(e))) continue;
        usadas.add(e.id);
        atrasadas.push({ tipo: 'atrasada', g, es: [e], soma: e.valor, pessoas: 1 });
      }
    }
    return [...novas, ...atrasadas];
  }

  /** "JOSEFINA N" e "JOSEFINA NUNE" são a mesma pessoa (o banco corta o nome de jeitos diferentes). */
  const nomesBatem = (a, b) => {
    const x = a.split(' '), y = b.split(' ');
    return x.length >= 2 && y.length >= 2 && x[0] === y[0] && (x[1].startsWith(y[1]) || y[1].startsWith(x[1]));
  };
  /** Até 4 lançamentos que somam exatamente o valor (ou null). */
  function somaExata(es, alvo) {
    const n = Math.min(es.length, 10);
    for (let m = 1; m < (1 << n); m++) {
      let soma = 0, k = 0;
      const c = [];
      for (let i = 0; i < n; i++) if (m & (1 << i)) { soma += es[i].valor; c.push(es[i]); k++; }
      if (k <= POLITICA.devolucao.maxPix && Math.abs(soma - alvo) < 0.005) return c;
    }
    return null;
  }

  /**
   * Dinheiro que saiu e voltou, e não é dela: nem gasto, nem entrada.
   * 1) Mesmo nome e mesmo valor, nos dois sentidos, em até 10 dias: paciente pagou na conta errada e ela
   *    devolveu (entrou e saiu), ou ela mandou e a pessoa devolveu (saiu e entrou).
   * 2) Valor com centavos devolvido exato pela mesma pessoa, em até 4 Pix, de 3 dias antes a 10 depois
   *    (pagou R$ 1.923,19 pela irmã e a irmã mandou R$ 1.100 + R$ 823,19). Valor redondo fica de fora:
   *    R$ 500 que sai e R$ 500 que entra é coincidência demais.
   */
  function sugestoesDevolucao() {
    const P = POLITICA.devolucao;
    const nao = new Set(state.vaqNao || []);
    const livre = tx => !ehMov(tx) && !tx.vaquinha && !tx.vaquinhaDe && !(tx.abatido > 0) && !(tx.usadoAbate > 0)
      && !tx.estornoDe && !tx.estornoPor;
    const nome = tx => nomeDaTransf(tx.desc);
    const redondo = v => Math.abs(v - Math.round(v / 10) * 10) < 0.005;
    const ents = state.lancamentos.filter(e => e.valor > 0 && livre(e) && !(e.pessoas && e.pessoas.length)
      && !RE_ESTORNO.test(norm(e.desc)) && !pareceMesmaTitularidade(norm(e.desc)) && !/RENDIMENTO|JUROS|CASHBACK/.test(norm(e.desc)));
    const usados = new Set();
    const out = [];
    const gastos = state.lancamentos.filter(g => g.valor <= -P.gastoMin && livre(g) && !ehCartao(g.contaId) && !nao.has(`dev:${g.id}`))
      .sort((a, b) => a.data.localeCompare(b.data));
    for (const g of gastos) {
      const v = round2(-g.valor);
      const dg = diaNum(g);
      const ng = nome(g);
      const par = ents.find(e => !usados.has(e.id) && Math.abs(e.valor - v) < 0.005 && Math.abs(diaNum(e) - dg) <= P.diasMesmoValor && nomesBatem(nome(e), ng));
      if (par) {
        usados.add(par.id);
        out.push({ tipo: 'devolucao', g, es: [par], soma: v, mesmoNome: true, pessoas: 1 });
        continue;
      }
      if (v < P.exatoMin || redondo(v)) continue;
      const cand = ents.filter(e => !usados.has(e.id) && diaNum(e) >= dg - P.diasAntes && diaNum(e) <= dg + P.diasDepois && e.valor <= v + 0.005);
      const grupos = [];
      for (const e of cand) {
        const gr = grupos.find(x => nomesBatem(nome(x[0]), nome(e)));
        if (gr) gr.push(e); else grupos.push([e]);
      }
      for (const es of grupos) {
        const comb = somaExata(es, v);
        if (!comb) continue;
        comb.forEach(e => usados.add(e.id));
        out.push({ tipo: 'devolucao', g, es: comb, soma: v, mesmoNome: false, pessoas: 1 });
        break;
      }
    }
    return out;
  }

  /** Abate as entradas no gasto (guarda como estavam, para desfazer). */
  async function aplicarVaquinha(g, es, tipo = 'vaquinha') {
    let resta = round2(Math.abs(g.valor) - (Number(g.abatido) || 0));
    const mud = [g];
    let total = 0;
    for (const e of [...es].sort((a, b) => a.data.localeCompare(b.data))) {
      const v = round2(Math.min(valorLiquidoEntrada(e), resta));
      if (v <= 0) break;
      e.vaqAntes = { catId: e.catId || '', subId: e.subId || '', catOrigem: e.catOrigem || '' };
      e.vaqValor = v;
      e.usadoAbate = round2((Number(e.usadoAbate) || 0) + v);
      e.vaquinhaDe = g.id;
      // Não é dinheiro que entrou: fica como "não conta", ligado ao gasto
      Object.assign(e, { catId: 'transf', subId: '', catOrigem: 'usuario' });
      resta = round2(resta - v);
      total = round2(total + v);
      mud.push(e);
    }
    g.abatido = round2((Number(g.abatido) || 0) + total);
    g.vaquinha = { desde: g.vaquinha?.desde || new Date().toISOString().slice(0, 10), tipo: g.vaquinha?.tipo || tipo };
    await dbPutLanc(mud);
    return { n: mud.length - 1, total };
  }

  /** Desfaz só as entradas dadas (o Pix atrasado de um toque) ou, sem lista, a vaquinha inteira. */
  async function desfazerVaquinha(g, so = null) {
    const mud = [g];
    let total = 0;
    const ids = so ? new Set(so.map(e => e.id)) : null;
    for (const e of state.lancamentos.filter(x => x.vaquinhaDe === g.id && (!ids || ids.has(x.id)))) {
      const v = Number(e.vaqValor) || 0;
      e.usadoAbate = round2(Math.max(0, (Number(e.usadoAbate) || 0) - v));
      if (e.vaqAntes) Object.assign(e, e.vaqAntes);
      delete e.vaqAntes; delete e.vaqValor; delete e.vaquinhaDe;
      total = round2(total + v);
      mud.push(e);
    }
    g.abatido = round2(Math.max(0, (Number(g.abatido) || 0) - total));
    if (!state.lancamentos.some(x => x.vaquinhaDe === g.id)) delete g.vaquinha;
    await dbPutLanc(mud);
    treinarIA();
    render();
    toast(g.vaquinha ? 'Desfeito' : 'Desfeito: os lançamentos voltaram a contar');
  }

  /** Quem mandou e quanto, do menor para o maior (quem mandou menos aparece primeiro). */
  function resumoVaquinha(g) {
    const es = state.lancamentos.filter(e => e.vaquinhaDe === g.id);
    const por = {};
    for (const e of es) {
      // mesma pessoa mesmo com o nome cortado diferente ("JOSEFINA N" e "JOSEFINA NUNE")
      const nn = nomeDaTransf(e.desc);
      const k = Object.keys(por).find(x => x === chaveRemetente(e) || nomesBatem(norm(por[x].nome), nn)) || chaveRemetente(e);
      const p = por[k] = por[k] || { nome: limparPrefixos(e.desc).split(' · ')[0], v: 0, n: 0 };
      if (p.nome.length < limparPrefixos(e.desc).split(' · ')[0].length) p.nome = limparPrefixos(e.desc).split(' · ')[0];
      p.v = round2(p.v + (Number(e.vaqValor) || 0));
      p.n++;
    }
    const lista = Object.values(por).sort((a, b) => a.v - b.v);
    return { lista, total: round2(lista.reduce((a, p) => a + p.v, 0)), npix: es.length };
  }
  const nomeCurtoLanc = tx => limparPrefixos(tx.desc).split(' · ')[0];

  function renderAvisoVaquinha() {
    const el = $('#vqAviso');
    if (!el) return;
    const sug = [...sugestoesDevolucao(), ...sugestoesVaquinha()];
    el.hidden = !sug.length;
    if (!sug.length) return;
    const s = sug[0];
    const dd = `${s.g.data.slice(8, 10)}/${s.g.data.slice(5, 7)}`;
    const mais = sug.length > 1 ? `<small class="vq-mais">e mais ${sug.length - 1} ${sug.length === 2 ? 'sugestão' : 'sugestões'}</small>` : '';
    const bts = rot => `<div class="vq-bts"><button type="button" class="btn sm btn-pri" data-vq="sim">${rot}</button><button type="button" class="btn sm" data-vq="nao">Não é</button></div>${mais}`;
    const quando = tx => `${tx.data.slice(8, 10)}/${tx.data.slice(5, 7)}`;
    el.innerHTML = s.tipo === 'devolucao' ? (s.mesmoNome && s.es[0].data <= s.g.data ? `
      <b>Pagamento devolvido?</b>
      <p>${esc(nomeCurtoLanc(s.es[0]))} mandou ${moed(s.soma)} em ${quando(s.es[0])} e você devolveu o mesmo valor em ${dd}. Se foi pagamento na conta errada, os dois saem de Entrou e Saiu.</p>${bts('Sim, tirar os dois')}` : s.mesmoNome ? `
      <b>Devolveram para você?</b>
      <p>Você mandou ${moed(s.soma)} para ${esc(nomeCurtoLanc(s.g))} em ${dd} e recebeu o mesmo valor de volta em ${quando(s.es[0])}. Tirar os dois de Entrou e Saiu?</p>${bts('Sim, tirar os dois')}` : `
      <b>Reembolso?</b>
      <p>${esc(nomeCurtoLanc(s.es[0]))} devolveu exatamente ${moed(s.soma)} (${s.es.length} Pix) do que você pagou em ${esc(nomeCurtoLanc(s.g))} (${dd}). Abater? Os dois saem de Entrou e Saiu.</p>${bts('Sim, abater')}`)
      : s.tipo === 'nova' ? `
      <b>Parece uma vaquinha</b>
      <p>Em ${dd} você pagou ${moed(Math.abs(s.g.valor))} para ${esc(nomeCurtoLanc(s.g))} e recebeu ${s.es.length} Pix de ${s.pessoas} ${s.pessoas === 1 ? 'pessoa' : 'pessoas'} (${moed(s.soma)}). Abater do que você pagou?</p>
      <div class="vq-bts"><button type="button" class="btn sm btn-pri" data-vq="sim">Sim, abater</button><button type="button" class="btn sm" data-vq="ver">Ver os Pix</button><button type="button" class="btn sm" data-vq="nao">Não é</button></div>${mais}` : `
      <b>Mais um da vaquinha?</b>
      <p>${esc(nomeCurtoLanc(s.es[0]))} mandou ${moed(s.soma)} em ${s.es[0].data.slice(8, 10)}/${s.es[0].data.slice(5, 7)}. É da vaquinha de ${esc(nomeCurtoLanc(s.g))} (${dd})?</p>
      <div class="vq-bts"><button type="button" class="btn sm btn-pri" data-vq="sim">Sim</button><button type="button" class="btn sm" data-vq="nao">Não</button></div>${mais}`;
    const ok = async es => {
      const r = await aplicarVaquinha(s.g, es, s.tipo === 'devolucao' ? 'devolucao' : 'vaquinha');
      treinarIA();
      render();
      toast(s.tipo === 'devolucao' ? `Fora de Entrou e Saiu: ${moed(r.total)}` : `Abatido ${moed(r.total)} de ${r.n} Pix em ${nomeCurtoLanc(s.g)}`,
        { texto: 'Desfazer', fn: () => desfazerVaquinha(s.g, es) });
    };
    $('[data-vq="sim"]', el).onclick = () => ok(s.es);
    $('[data-vq="nao"]', el).onclick = async () => {
      state.vaqNao = [...(state.vaqNao || []), s.tipo === 'devolucao' ? `dev:${s.g.id}` : s.tipo === 'nova' ? s.g.id : `${s.g.id}:${s.es[0].id}`];
      await kvSet('vaquinhas-nao', state.vaqNao);
      renderAvisoVaquinha();
    };
    const ver = $('[data-vq="ver"]', el);
    if (ver) ver.onclick = () => {
      abrirModal({
        titulo: `Vaquinha de ${nomeCurtoLanc(s.g)}`,
        desc: `Você pagou ${moed(Math.abs(s.g.valor))} em ${dd}. Desmarque o que não faz parte.`,
        okTexto: 'Abater',
        html: `<ul class="vq-lista">${[...s.es].sort((a, b) => a.data.localeCompare(b.data) || nomeCurtoLanc(a).localeCompare(nomeCurtoLanc(b))).map(e => `
          <li><label class="chk"><input type="checkbox" data-vq-e="${esc(e.id)}" checked>
            <span>${esc(nomeCurtoLanc(e))}<small>${e.data.slice(8, 10)}/${e.data.slice(5, 7)}</small></span><b class="num">${moed(e.valor)}</b></label></li>`).join('')}</ul>
          <p class="mut" id="vqSoma"></p>`,
        onOpen: () => {
          const soma = () => {
            const sel = $$('[data-vq-e]:checked');
            const t = sel.reduce((a, i) => a + (state.lancamentos.find(x => x.id === i.dataset.vqE)?.valor || 0), 0);
            $('#vqSoma').textContent = `${sel.length} Pix · ${moed(round2(t))} · sua parte fica ${moed(Math.max(0, round2(Math.abs(s.g.valor) - t)))}`;
          };
          $$('[data-vq-e]').forEach(i => { i.onchange = soma; });
          soma();
        },
        onOk: async () => {
          const ids = new Set($$('[data-vq-e]:checked').map(i => i.dataset.vqE));
          const es = s.es.filter(e => ids.has(e.id));
          if (!es.length) return false;
          await ok(es);
        }
      });
    };
  }

  function abrirModalRateioEntrada(txEntrada) {
    const gastosCandidatos = state.lancamentos
      .filter(x => x.valor < 0 && valorLiquidoGasto(x) > 0.05)
      .sort((a, b) => {
        const aPend = (Number(a.rateioEsperado) > (Number(a.abatido) || 0)) ? 1 : 0;
        const bPend = (Number(b.rateioEsperado) > (Number(b.abatido) || 0)) ? 1 : 0;
        if (aPend !== bPend) return bPend - aPend;
        return (b.data || '').localeCompare(a.data || '');
      })
      .slice(0, 40);

    if (!gastosCandidatos.length) {
      toast('Nenhum gasto disponível para abater');
      return;
    }

    const dispEntrada = valorLiquidoEntrada(txEntrada);

    abrirModal({
      titulo: 'Rateio / Abater gasto',
      desc: `Entrada: ${txEntrada.desc} (${moed(dispEntrada)})`,
      html: `
        <label>Escolha o gasto que será abatido
          <select id="rtAlvo">
            ${gastosCandidatos.map(g => {
              const liq = valorLiquidoGasto(g);
              const pend = Number(g.rateioEsperado) > (Number(g.abatido) || 0) ? ' [Rateio pendente]' : '';
              return `<option value="${esc(g.id)}">${g.data.slice(8, 10)}/${g.data.slice(5, 7)} · ${esc(g.desc)} (${moed(liq)})${pend}</option>`;
            }).join('')}
          </select>
        </label>
        <label>Valor a abater (R$)
          <input type="text" id="rtValor" inputmode="decimal" autocomplete="off" value="${campoValor(dispEntrada)}">
        </label>
        <div class="split-preview" id="rtPrev"></div>
      `,
      onOpen: () => {
        const syncPrev = () => {
          const alvo = state.lancamentos.find(x => x.id === $('#rtAlvo').value);
          const v = Math.min(dispEntrada, Math.max(0, parseValor($('#rtValor').value) || 0));
          if (!alvo) return;
          const novoGasto = round2(Math.max(0, valorLiquidoGasto(alvo) - v));
          $('#rtPrev').innerHTML = `O gasto <b>${esc(alvo.desc)}</b> passará a contar como <b class="num">${moed(novoGasto)}</b> no orçamento e esta entrada não inflará suas receitas.`;
        };
        $('#rtAlvo').onchange = syncPrev;
        $('#rtValor').oninput = syncPrev;
        syncPrev();
      },
      onOk: async () => {
        const alvo = state.lancamentos.find(x => x.id === $('#rtAlvo').value);
        if (!alvo) return false;
        const maxAbate = Math.min(dispEntrada, valorLiquidoGasto(alvo));
        const v = round2(Math.min(maxAbate, Math.max(0, parseValor($('#rtValor').value) || 0)));
        if (v <= 0) return false;

        alvo.abatido = round2((Number(alvo.abatido) || 0) + v);
        txEntrada.usadoAbate = round2((Number(txEntrada.usadoAbate) || 0) + v);
        if (!txEntrada.catId) Object.assign(txEntrada, { catId: 'transf', subId: '', catOrigem: 'usuario' });

        await dbPutLanc([alvo, txEntrada]);
        toast(`Abatido ${moed(v)} em ${alvo.desc}`);
        render();
      }
    });
  }

  function abrirModalPessoa(p) {
    const n = state.lancamentos.filter(tx => (tx.pessoas || []).includes(p.id)).length;
    abrirModal({
      titulo: 'Editar pessoa',
      desc: n ? `${n} ${n === 1 ? 'lançamento marcado' : 'lançamentos marcados'}. Excluir só tira a marcação; os lançamentos continuam.` : '',
      html: `<label>Nome<input id="pesNome" maxlength="30" required value="${esc(p.nome)}"></label>`,
      extraTexto: 'Excluir',
      onExtra: async () => {
        state.pessoas = state.pessoas.filter(x => x.id !== p.id);
        state.fPessoas = state.fPessoas.filter(x => x !== p.id);
        const mudados = [];
        for (const tx of state.lancamentos) {
          if (!(tx.pessoas || []).includes(p.id)) continue;
          tx.pessoas = tx.pessoas.filter(x => x !== p.id);
          if (!tx.pessoas.length) delete tx.pessoas;
          if (tx.partes) { delete tx.partes[p.id]; if (!Object.keys(tx.partes).length) delete tx.partes; }
          mudados.push(tx);
        }
        for (const r of state.regras) {
          if (r.pessoas) { r.pessoas = r.pessoas.filter(x => x !== p.id); if (!r.pessoas.length) delete r.pessoas; }
          if (r.partes) { delete r.partes[p.id]; if (!Object.keys(r.partes).length) delete r.partes; }
        }
        await kvSet('pessoas', state.pessoas);
        await kvSet('regras', state.regras);
        if (mudados.length) await dbPutLanc(mudados);
        toast(`${p.nome} excluída da lista`);
        render();
      },
      onOk: async () => {
        const nome = $('#pesNome').value.trim();
        if (!nome) return false;
        p.nome = nome;
        await kvSet('pessoas', state.pessoas);
        render();
      }
    });
  }

  function abrirModalConta(conta) {
    const temExtrato = typeof conta.saldoExtrato === 'number' && Number.isFinite(conta.saldoExtrato);

    abrirModal({
      titulo: 'Editar conta ou cartão',
      desc: temExtrato && conta.tipo !== 'cartao'
        ? `Último extrato (${conta.saldoExtratoData || 'OFX'}): ${moed(conta.saldoExtrato)}`
        : '',
      extraTexto: 'Excluir conta',
      onExtra: async () => {
        state.contas = state.contas.filter(c => c.id !== conta.id);
        state.lancamentos = state.lancamentos.filter(tx => tx.contaId !== conta.id);
        await kvSet('contas', state.contas);
        await dbDelLancPorConta(conta.id);
        treinarIA();
        toast('Conta e lançamentos removidos');
        render();
      },
      html: `
        <label>Nome<input id="ctNome" maxlength="40" required value="${esc(conta.nome)}"></label>
        <label>Titular da conta (opcional, ajuda a detectar Pix entre suas contas)
          <input id="ctTitular" maxlength="60" placeholder="Ex.: Maria Clara" value="${esc(conta.titular || '')}">
        </label>
        <label>Tipo
          <select id="ctTipo">
            <option value="corrente" ${conta.tipo === 'corrente' ? 'selected' : ''}>Conta corrente</option>
            <option value="poupanca" ${conta.tipo === 'poupanca' ? 'selected' : ''}>Poupança / Investimento</option>
            <option value="cartao" ${conta.tipo === 'cartao' ? 'selected' : ''}>Cartão de crédito</option>
          </select>
        </label>
        <label id="ctSaldoWrap">Saldo inicial (R$)
          <input type="text" id="ctSaldo" inputmode="decimal" autocomplete="off" value="${campoValor(conta.saldoInicial || 0)}">
        </label>
        ${temExtrato ? `<label class="chk" id="ctAutoWrap"><input type="checkbox" id="ctAutoExtrato" ${!conta.saldoInicialManual ? 'checked' : ''}> Ajustar saldo inicial automaticamente pelo extrato OFX</label>` : ''}
        <label id="ctFechaWrap">Dia de fechamento da fatura
          <input type="number" id="ctFecha" min="1" max="31" value="${conta.fechaDia || 20}">
        </label>
      `,
      onOpen: () => {
        const sync = () => {
          const cc = $('#ctTipo').value === 'cartao';
          $('#ctSaldoWrap').hidden = cc;
          $('#ctFechaWrap').hidden = !cc;
          const autoWrap = $('#ctAutoWrap');
          if (autoWrap) autoWrap.hidden = cc;
        };
        $('#ctTipo').onchange = sync;
        sync();
      },
      onOk: async () => {
        const nome = $('#ctNome').value.trim();
        if (!nome) return false;
        conta.nome = nome;
        conta.titular = $('#ctTitular').value.trim();
        conta.tipo = $('#ctTipo').value;
        if (conta.tipo === 'cartao') {
          conta.fechaDia = Math.min(31, Math.max(1, Number($('#ctFecha').value) || 20));
        } else {
          const autoChk = $('#ctAutoExtrato');
          if (autoChk && autoChk.checked) {
            conta.saldoInicialManual = false;
            recalcularSaldoInicialPorExtrato(conta);
          } else {
            const novoSaldo = round2(parseValor($('#ctSaldo').value) || 0);
            if (Math.abs(novoSaldo - (Number(conta.saldoInicial) || 0)) >= 0.005) {
              conta.saldoInicialManual = true;
            }
            conta.saldoInicial = novoSaldo;
          }
        }
        if (conta.titular) {
          const mudados = state.lancamentos.filter(tx => !tx.catId && pareceMesmaTitularidade(norm(tx.desc)));
          for (const tx of mudados) Object.assign(tx, { catId: 'transf', subId: '', catOrigem: 'regra' });
          await dbPutLanc(mudados);
        }
        await kvSet('contas', state.contas);
        toast('Conta atualizada');
        render();
      }
    });
  }

  /* ---------- Categorias em árvore (Ajustes): renomear, cor, subcategorias, mover e excluir ---------- */
  // Categorias de que o app depende (transferências, Pix, rendimentos...): não viram subcategoria.
  const CATS_FIXAS = ['transf', 'pix', 'rendimentos', 'salario', 'outros'];
  const arv = { sel: '', modo: '' };

  function renderArvoreCategorias() {
    const el = $('#cats-arvore');
    if (!el) return;
    const cores = coresCategorias(mesesDoPainel());
    const nCat = {}, nSub = {};
    for (const tx of state.lancamentos) {
      if (!tx.catId) continue;
      nCat[tx.catId] = (nCat[tx.catId] || 0) + 1;
      if (tx.subId) nSub[`${tx.catId}:${tx.subId}`] = (nSub[`${tx.catId}:${tx.subId}`] || 0) + 1;
    }
    const chave = (c, s) => s ? `${c.id}:${s.id}` : c.id;
    const acoes = (c, s) => {
      const k = chave(c, s);
      if (arv.sel !== k) return '';
      const fixa = !s && CATS_FIXAS.includes(c.id);
      let h = `<div class="arv-acoes">
        <button type="button" class="btn sm" data-arv="ren">Renomear</button>
        ${s ? '' : `<label class="btn sm arv-cor">Cor<input type="color" data-arv-cor value="${esc(c.cor || '#0f5257')}"></label>`}
        ${s ? '' : '<button type="button" class="btn sm" data-arv="sub">+ Subcategoria</button>'}
        ${fixa ? '' : '<button type="button" class="btn sm" data-arv="mv">Mover para</button>'}
        ${s || fixa ? '' : '<button type="button" class="btn sm" data-arv="tipo">Tipo</button>'}
        ${fixa ? '' : '<button type="button" class="btn sm arv-del" data-arv="del">Excluir</button>'}
      </div>`;
      if (arv.modo === 'ren' || arv.modo === 'sub') {
        h += `<div class="arv-form"><input id="arvNome" maxlength="40" value="${arv.modo === 'ren' ? esc((s || c).nome) : ''}" placeholder="${arv.modo === 'sub' ? 'Nome da subcategoria' : ''}">
          <button type="button" class="btn sm" data-arv="${arv.modo === 'ren' ? 'okRen' : 'okSub'}">${arv.modo === 'ren' ? 'Salvar' : 'Criar'}</button></div>`;
      }
      if (arv.modo === 'mv') {
        const op = [];
        if (s) {
          op.push(`<option value="__cat">Virar categoria</option>`);
          for (const x of state.categorias) if (x !== c && x.tipo === c.tipo) op.push(`<option value="${esc(x.id)}">${esc(x.nome)}</option>`);
        } else if (!(c.subs || []).length) {
          for (const x of state.categorias) if (x !== c && x.tipo === c.tipo) op.push(`<option value="${esc(x.id)}">Virar subcategoria de ${esc(x.nome)}</option>`);
        }
        const n = s ? (nSub[k] || 0) : (nCat[c.id] || 0);
        h += op.length
          ? `<div class="arv-form"><select id="arvDest">${op.join('')}</select>
              <button type="button" class="btn sm" data-arv="okMv">Mover${n ? ` ${n} ${n === 1 ? 'lançamento' : 'lançamentos'}` : ''}</button></div>`
          : `<p class="mut arv-aviso">Para virar subcategoria, mova antes as subcategorias dela.</p>`;
      }
      return h;
    };
    const grupos = [['gasto', 'Gastos'], ['receita', 'Entradas'], ['mov', 'Não conta (transferências e fatura)']];
    el.innerHTML = grupos.map(([tipo, rot]) => {
      const cats = state.categorias.filter(c => c.tipo === tipo);
      if (!cats.length) return '';
      return `<div class="arv-ramo">${rot}</div>` + cats.map(c => `
        <div class="arv-cat">
          <button type="button" class="arv-no ${arv.sel === c.id ? 'sel' : ''}" data-arv-no="${esc(c.id)}">
            <i class="bol" style="background:${corCategoria(cores, c.id)}"></i><span>${esc(c.nome)}</span><small>${nCat[c.id] || ''}</small>
          </button>
          ${acoes(c, null)}
          ${(c.subs || []).length ? `<div class="arv-subs">${c.subs.map(s => `
            <div class="arv-sub">
              <button type="button" class="arv-no ${arv.sel === `${c.id}:${s.id}` ? 'sel' : ''}" data-arv-no="${esc(c.id)}:${esc(s.id)}">
                <span>${esc(s.nome)}</span><small>${nSub[`${c.id}:${s.id}`] || ''}</small>
              </button>
              ${acoes(c, s)}
            </div>`).join('')}</div>` : ''}
        </div>`).join('');
    }).join('');

    $$('[data-arv-no]', el).forEach(b => {
      b.onclick = () => { arv.sel = arv.sel === b.dataset.arvNo ? '' : b.dataset.arvNo; arv.modo = ''; renderArvoreCategorias(); };
    });
    const [cid, sid] = arv.sel.split(':');
    const c = getCat(cid);
    const s = c && sid ? (c.subs || []).find(x => x.id === sid) : null;
    if (!c) return;
    const cor = $('[data-arv-cor]', el);
    if (cor) cor.onchange = async () => { c.cor = cor.value; await kvSet('categorias', state.categorias); render(); };
    $$('[data-arv]', el).forEach(b => {
      b.onclick = async () => {
        const a = b.dataset.arv;
        if (['ren', 'sub', 'mv'].includes(a)) {
          arv.modo = arv.modo === a ? '' : a;
          renderArvoreCategorias();
          const i = $('#arvNome');
          if (i) { i.focus(); i.select(); }
          return;
        }
        if (a === 'tipo') { abrirModalCategoria(c); return; }
        if (a === 'okRen' || a === 'okSub') {
          const nome = $('#arvNome').value.trim();
          if (!nome) { $('#arvNome').focus(); return; }
          if (a === 'okRen') (s || c).nome = nome;
          else { c.subs = c.subs || []; c.subs.push({ id: uid('sub'), nome }); }
          await kvSet('categorias', state.categorias);
          arv.modo = '';
          render();
          toast(a === 'okRen' ? 'Nome salvo' : `Subcategoria criada em ${c.nome}`);
          return;
        }
        if (a === 'okMv') { await moverNaArvore(c, s, $('#arvDest').value); return; }
        if (a === 'del') excluirNaArvore(c, s, s ? (nSub[arv.sel] || 0) : (nCat[c.id] || 0));
      };
    });
  }

  /** Move subcategoria (para outra categoria ou virando categoria) ou categoria (virando subcategoria). */
  async function moverNaArvore(c, s, dest) {
    const mud = [];
    const trocar = (de, para) => {
      for (const tx of state.lancamentos) {
        if (tx.catId === de.catId && (de.subId === undefined || (tx.subId || '') === de.subId)) {
          tx.catId = para.catId;
          tx.subId = para.subId;
          mud.push(tx);
        }
      }
      for (const r of state.regras) {
        if (r.catId === de.catId && (de.subId === undefined || (r.subId || '') === de.subId)) {
          r.catId = para.catId;
          r.subId = para.subId;
        }
      }
    };
    let msg;
    if (s) {
      c.subs = c.subs.filter(x => x !== s);
      if (dest === '__cat') {
        const id = getCat(s.id) ? uid('cat') : s.id;
        const i = state.categorias.indexOf(c);
        state.categorias.splice(i + 1, 0, { id, nome: s.nome, tipo: c.tipo, cor: c.cor || '#0f5257', subs: [] });
        trocar({ catId: c.id, subId: s.id }, { catId: id, subId: '' });
        arv.sel = id;
        msg = `"${s.nome}" virou categoria`;
      } else {
        const b = getCat(dest);
        if (!b) return;
        b.subs = b.subs || [];
        const sid = b.subs.some(x => x.id === s.id) ? uid('sub') : s.id;
        b.subs.push({ ...s, id: sid });
        trocar({ catId: c.id, subId: s.id }, { catId: b.id, subId: sid });
        arv.sel = `${b.id}:${sid}`;
        msg = `"${s.nome}" foi para ${b.nome}`;
      }
    } else {
      const b = getCat(dest);
      if (!b || (c.subs || []).length || CATS_FIXAS.includes(c.id)) return;
      state.categorias = state.categorias.filter(x => x !== c);
      b.subs = b.subs || [];
      const sid = b.subs.some(x => x.id === c.id) ? uid('sub') : c.id;
      b.subs.push({ id: sid, nome: c.nome });
      trocar({ catId: c.id }, { catId: b.id, subId: sid });
      if (state.orcamentos[c.id]) {
        delete state.orcamentos[c.id];
        await kvSet('orcamentos', state.orcamentos);
      }
      arv.sel = `${b.id}:${sid}`;
      msg = `"${c.nome}" virou subcategoria de ${b.nome}`;
    }
    arv.modo = '';
    await kvSet('categorias', state.categorias);
    await kvSet('regras', state.regras);
    if (mud.length) await dbPutLanc(mud);
    treinarIA();
    render();
    toast(`${msg}${mud.length ? ` · ${mud.length} ${mud.length === 1 ? 'lançamento' : 'lançamentos'}` : ''}`);
  }

  function excluirNaArvore(c, s, n) {
    const alvo = s || c;
    const fim = async () => {
      const mud = [];
      if (s) {
        c.subs = c.subs.filter(x => x !== s);
        for (const tx of state.lancamentos) if (tx.catId === c.id && tx.subId === s.id) { tx.subId = ''; mud.push(tx); }
        for (const r of state.regras) if (r.catId === c.id && r.subId === s.id) r.subId = '';
      } else {
        state.categorias = state.categorias.filter(x => x !== c);
        for (const tx of state.lancamentos) if (tx.catId === c.id) { tx.catId = ''; tx.subId = ''; tx.catOrigem = ''; mud.push(tx); }
        state.regras = state.regras.filter(r => r.catId !== c.id);
        if (state.orcamentos[c.id]) { delete state.orcamentos[c.id]; await kvSet('orcamentos', state.orcamentos); }
      }
      arv.sel = '';
      arv.modo = '';
      await kvSet('categorias', state.categorias);
      await kvSet('regras', state.regras);
      if (mud.length) await dbPutLanc(mud);
      treinarIA();
      render();
      toast(`"${alvo.nome}" excluída`);
    };
    if (!s && CATS_FIXAS.includes(c.id)) { toast('Essa categoria o app usa sozinho; dá para renomear, não excluir'); return; }
    abrirModal({
      titulo: `Excluir "${alvo.nome}"?`,
      desc: n
        ? `${n} ${n === 1 ? 'lançamento está' : 'lançamentos estão'} nela. ${s ? `Eles ficam em ${c.nome}, sem subcategoria.` : 'Eles ficam sem categoria, e as regras dela são apagadas.'}`
        : 'Nenhum lançamento está nela.',
      html: '',
      okTexto: 'Excluir',
      onOk: fim
    });
  }

  function abrirModalCategoria(cat) {
    const ehPadrao = CATS_PADRAO.some(c => c.id === cat.id);
    if (!Array.isArray(cat.subs)) cat.subs = [];

    abrirModal({
      titulo: 'Editar categoria',
      extraTexto: ehPadrao ? '' : 'Excluir',
      onExtra: ehPadrao ? null : async () => {
        state.categorias = state.categorias.filter(c => c.id !== cat.id);
        for (const tx of state.lancamentos) {
          if (tx.catId === cat.id) {
            tx.catId = '';
            tx.subId = '';
          }
        }
        await kvSet('categorias', state.categorias);
        await dbPutLanc(state.lancamentos);
        toast('Categoria excluída');
        render();
      },
      html: `
        <label>Nome<input id="edCatNome" maxlength="40" required value="${esc(cat.nome)}"></label>
        <div class="grid2">
          <label>Tipo
            <select id="edCatTipo">
              <option value="gasto" ${cat.tipo === 'gasto' ? 'selected' : ''}>Gasto</option>
              <option value="receita" ${cat.tipo === 'receita' ? 'selected' : ''}>Entrada</option>
              <option value="mov" ${cat.tipo === 'mov' ? 'selected' : ''}>Não conta</option>
            </select>
          </label>
          <label>Cor<input type="color" id="edCatCor" value="${esc(cat.cor || '#0f5257')}" style="padding:4px;height:42px"></label>
        </div>
        <div class="sub-box">
          <span class="sub-box-tit">Subcategorias</span>
          <ul class="sub-lista" id="edSubLista"></ul>
          <div class="row">
            <input id="edNovaSub" placeholder="Nova subcategoria" maxlength="35">
            <button type="button" class="btn sm" id="edAddSub">Adicionar</button>
          </div>
        </div>
      `,
      onOpen: () => {
        const renderSubs = () => {
          const ul = $('#edSubLista');
          if (!cat.subs.length) {
            ul.innerHTML = `<li class="vazio-sub">Nenhuma subcategoria ainda.</li>`;
            return;
          }
          ul.innerHTML = cat.subs.map((s, idx) => `
            <li>
              <span>${esc(s.nome)}</span>
              <button type="button" class="x" data-del-sub="${idx}" title="Remover">×</button>
            </li>
          `).join('');
          $$('button[data-del-sub]', ul).forEach(b => {
            b.onclick = () => {
              cat.subs.splice(Number(b.dataset.delSub), 1);
              renderSubs();
            };
          });
        };
        renderSubs();

        $('#edAddSub').onclick = () => {
          const nomeSub = $('#edNovaSub').value.trim();
          if (!nomeSub) return;
          cat.subs.push({ id: uid('sub'), nome: nomeSub });
          $('#edNovaSub').value = '';
          renderSubs();
        };
      },
      onOk: async () => {
        const nome = $('#edCatNome').value.trim();
        if (!nome) return false;
        cat.nome = nome;
        cat.tipo = $('#edCatTipo').value;
        cat.cor = $('#edCatCor').value || '#0f5257';
        await kvSet('categorias', state.categorias);
        toast('Categoria salva');
        render();
      }
    });
  }

  /* ========================================================================
     Backup, Exportação CSV e Dados de Exemplo
     ======================================================================== */
  function baixar(nome, conteudo, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    a.download = nome;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function exportarBackup() {
    const payload = {
      app: 'Bolso',
      versao: VERSAO,
      exportadoEm: new Date().toISOString(),
      contas: state.contas,
      categorias: state.categorias,
      regras: state.regras,
      orcamentos: state.orcamentos,
      fixasOcultas: state.fixasOcultas,
      pessoas: state.pessoas,
      lancamentos: state.lancamentos
    };
    // Com a hora no nome: duas cópias no mesmo dia não viram "(1)" e "(2)" difíceis de distinguir no celular
    const agora = new Date();
    const hm = `${String(agora.getHours()).padStart(2, '0')}h${String(agora.getMinutes()).padStart(2, '0')}`;
    baixar(`bolso-backup-${hojeStr()}-${hm}.json`, JSON.stringify(payload), 'application/json');
    localStorage.setItem('bolso-ultimo-backup', String(Date.now()));
    toast('Cópia de segurança salva');
    render();
  }

  async function restaurarBackup(file) {
    try {
      const txt = await file.text();
      const data = JSON.parse(txt);
      if (!data || !Array.isArray(data.lancamentos) || !Array.isArray(data.categorias)) {
        toast('Arquivo de cópia inválido');
        return;
      }
      // Restaurar troca tudo o que está no app: confirma antes (escolher o arquivo errado apagaria os dados)
      const atuais = state.exemplo ? 0 : state.lancamentos.length;
      // De quando é a cópia e o que tem nela, para ela reconhecer o arquivo certo
      const quando = data.exportadoEm ? new Date(data.exportadoEm) : null;
      const quandoTxt = quando && !isNaN(quando)
        ? `${quando.toLocaleDateString('pt-BR')} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
        : 'data desconhecida';
      const nCats = data.categorias.length;
      const nSubs = data.categorias.reduce((a, c) => a + ((c.subs || []).length), 0);
      const resumo = `Cópia de ${quandoTxt}: ${data.lancamentos.length} lançamentos, ${nCats} categorias e ${nSubs} subcategorias.`;
      // Categorias e subcategorias que estão aqui e sumiriam com a cópia (sinal de cópia mais antiga)
      const nomesDe = cats => new Set(cats.flatMap(c => [norm(c.nome), ...(c.subs || []).map(x => `${norm(c.nome)} > ${norm(x.nome)}`)]));
      const naCopia = nomesDe(data.categorias);
      const somem = state.exemplo ? [] : state.categorias.flatMap(c => [
        ...(naCopia.has(norm(c.nome)) ? [] : [c.nome]),
        ...(c.subs || []).filter(x => !naCopia.has(`${norm(c.nome)} > ${norm(x.nome)}`) && naCopia.has(norm(c.nome))).map(x => `${c.nome} > ${x.nome}`)
      ]);
      const avisos = [];
      if (atuais > data.lancamentos.length) avisos.push(`O app tem ${atuais} lançamentos agora e a cópia tem ${data.lancamentos.length}: pode ser uma cópia mais antiga.`);
      if (somem.length) avisos.push(`Estas categorias estão aqui e não estão na cópia (vão sumir): ${somem.slice(0, 6).join(', ')}${somem.length > 6 ? '…' : ''}.`);
      if (atuais || somem.length) {
        const confirmou = await new Promise(resolve => {
          let respondeu = false;
          abrirModal({
            titulo: 'Restaurar cópia?',
            desc: `${resumo} Tudo o que está no app agora será trocado pela cópia "${file.name}". Isso não pode ser desfeito.`,
            html: avisos.length ? `<div class="bk-aviso">${avisos.map(a => `<p>${esc(a)}</p>`).join('')}</div>` : '',
            okTexto: 'Restaurar',
            onOk: () => { respondeu = true; resolve(true); },
            onCancel: () => { respondeu = true; resolve(false); }
          });
          $('#dlg').addEventListener('close', () => { if (!respondeu) resolve(false); }, { once: true });
        });
        if (!confirmou) return;
      }
      state.exemplo = false;
      state.contas = data.contas || [];
      state.categorias = data.categorias;
      state.regras = data.regras || [];
      state.orcamentos = data.orcamentos || {};
      state.fixasOcultas = data.fixasOcultas || [];
      state.pessoas = data.pessoas || [];
      state.fPessoas = [];
      state.lancamentos = data.lancamentos;

      // Cópia de versão antiga (categorias sem origem): mesma migração de quando o app atualiza.
      // Cópia recente não passa por ela (reescreveria descrições que ela pode ter editado).
      if (state.lancamentos.some(tx => tx.catId && !tx.catOrigem)) {
        await kvSet('migracao', 0);
        await migrar();
      }
      conciliarTransferencias();
      for (const c of state.contas) {
        recalcularSaldoInicialPorExtrato(c);
      }

      await Promise.all([
        kvSet('contas', state.contas),
        kvSet('categorias', state.categorias),
        kvSet('regras', state.regras),
        kvSet('orcamentos', state.orcamentos),
        kvSet('fixasOcultas', state.fixasOcultas),
        kvSet('pessoas', state.pessoas)
      ]);
      await new Promise((resolve, reject) => {
        const tx = state.db.transaction('lancamentos', 'readwrite');
        const st = tx.objectStore('lancamentos');
        st.clear();
        state.lancamentos.forEach(item => st.put(item));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      treinarIA();
      // Quem restaurou acabou de usar uma cópia: o aviso de "última cópia" não dispara logo em seguida
      // (a data fica no localStorage, que não vai junto na cópia).
      localStorage.setItem('bolso-ultimo-backup', String(Date.now()));
      toast(`Cópia de ${quandoTxt} restaurada: ${state.lancamentos.length} lançamentos e ${nCats} categorias`);
      irPara('painel');
    } catch {
      toast('Não foi possível ler o arquivo de cópia');
    }
  }

  function exportarCSV() {
    const linhas = ['Data;Descricao;Valor;Categoria;Subcategoria;Conta;Parcela;Pessoas'];
    for (const tx of state.lancamentos) {
      const c = getCat(tx.catId);
      const s = c && c.subs ? c.subs.find(x => x.id === tx.subId) : null;
      const ct = getConta(tx.contaId);
      linhas.push([
        tx.data,
        `"${String(tx.desc || '').replace(/"/g, '""')}"`,
        Number(tx.valor).toFixed(2).replace('.', ','),
        `"${c ? c.nome : ''}"`,
        `"${s ? s.nome : ''}"`,
        `"${ct ? ct.nome : ''}"`,
        tx.parcela || '',
        `"${rotulosPessoas(tx)}"`
      ].join(';'));
    }
    baixar(`bolso-lancamentos-${hojeStr()}.csv`, '\uFEFF' + linhas.join('\r\n'), 'text/csv;charset=utf-8');
    toast('CSV exportado');
  }

  function ativarExemplo() {
    state.exemplo = true;
    state.mes = mesAtualStr();
    state.contas = [
      { id: 'ex_cc', nome: 'Conta Principal', tipo: 'corrente', saldoInicial: 3420 },
      { id: 'ex_card', nome: 'Cartão Nubank', tipo: 'cartao', saldoInicial: 0, fechaDia: 20 }
    ];
    state.categorias = JSON.parse(JSON.stringify(CATS_PADRAO));
    state.orcamentos = {
      alimentacao: 1600,
      moradia: 2400,
      transporte: 600,
      saude: 450,
      lazer: 500,
      compras: 400
    };

    const lancs = [];
    for (let i = -3; i <= 0; i++) {
      const ym = addMes(state.mes, i);
      lancs.push(
        { id: uid('ex'), contaId: 'ex_cc', data: `${ym}-05`, desc: 'Salário Mensal', valor: 7800, catId: 'salario', subId: '' },
        { id: uid('ex'), contaId: 'ex_cc', data: `${ym}-10`, desc: 'Aluguel e Condomínio', valor: -1950, catId: 'moradia', subId: 'aluguel' },
        { id: uid('ex'), contaId: 'ex_cc', data: `${ym}-12`, desc: 'Cemig Energia', valor: -165.40, catId: 'moradia', subId: 'energia' },
        { id: uid('ex'), contaId: 'ex_cc', data: `${ym}-15`, desc: 'Vivo Fibra Internet', valor: -119.90, catId: 'moradia', subId: 'internet' },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-04`, desc: 'Supermercado Verdemar', valor: -542.80, catId: 'alimentacao', subId: 'mercado' },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-14`, desc: 'Sacolão e Padaria', valor: -238.50, catId: 'alimentacao', subId: 'mercado' },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-16`, desc: 'Restaurante Sabores', valor: -146.00, catId: 'alimentacao', subId: 'restaurante', rateioEsperado: i === 0 ? 73.00 : 0 },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-08`, desc: 'Uber Viagens', valor: -84.30, catId: 'transporte', subId: 'app' },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-11`, desc: 'Posto Ipiranga', valor: -210.00, catId: 'transporte', subId: 'combustivel' },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-07`, desc: 'Drogasil Farmácia', valor: -94.20, catId: 'saude', subId: 'farmacia' },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-09`, desc: 'Academia Smart Fit', valor: -139.90, catId: 'saude', subId: 'academia' },
        { id: uid('ex'), contaId: 'ex_card', data: `${ym}-13`, desc: 'Spotify & Streaming', valor: -44.80, catId: 'assinaturas', subId: 'streaming' }
      );
    }
    lancs.push({ id: uid('ex'), contaId: 'ex_cc', data: `${state.mes}-17`, desc: 'PIX ENVIADO CAFETERIA CENTRAL', valor: -32.50, catId: '', subId: '' });

    for (const tx of lancs) if (tx.catId) tx.catOrigem = 'usuario';
    state.lancamentos = lancs;
    treinarIA();
    render();
  }

  /* ========================================================================
     PWA / Instalação e Eventos Globais
     ======================================================================== */
  // A linha do saldo é desenhada na largura do bloco; ao mudar o tamanho da janela, redesenha.
  let timerResize = null;
  window.addEventListener('resize', () => {
    clearTimeout(timerResize);
    timerResize = setTimeout(() => { if (state.view === 'painel') renderPainel(); }, 150);
  });

  function configurarPWA() {
    if ('serviceWorker' in navigator) {
      let recarregando = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (recarregando) return;
        recarregando = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
        reg.update().catch(() => {});
      }).catch(() => {});
    }

    const oculto = localStorage.getItem('bolso-ocultar-instalar') === '1';
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      state.installPrompt = e;
      if (!oculto && !standalone) {
        $('#cardInstalar').hidden = false;
      }
    });

    if (isIOS && !standalone && !oculto) {
      $('#cardInstalar').hidden = false;
      $('#instalarTxt').innerHTML = 'No Safari, toque em <b>Compartilhar</b> (ícone de seta para cima) e depois em <b>Adicionar à Tela de Início</b>.';
      $('#btnInstalar').hidden = true;
    }

    $('#btnInstalar').onclick = async () => {
      if (!state.installPrompt) return;
      state.installPrompt.prompt();
      await state.installPrompt.userChoice;
      state.installPrompt = null;
      $('#cardInstalar').hidden = true;
    };

    $('#btnOcultarInstalar').onclick = () => {
      localStorage.setItem('bolso-ocultar-instalar', '1');
      $('#cardInstalar').hidden = true;
    };
  }

  /**
   * Linhas clicáveis que não são <button> (lançamentos, rateios, categorias do painel, contas e categorias
   * em Ajustes): recebem foco pelo teclado e abrem com Enter ou espaço, como um botão.
   */
  const CLICAVEIS = 'li[data-id], li[data-conta-id], li[data-cat-edit], li[data-pes-edit], li[data-mg], .ct[data-cid]';
  function marcarClicaveis(raiz = document) {
    const lista = raiz.matches && raiz.matches(CLICAVEIS) ? [raiz] : [];
    for (const el of lista.concat($$(CLICAVEIS, raiz))) {
      if (el.hasAttribute('tabindex')) continue;
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
    }
  }
  function ativarTeclado() {
    marcarClicaveis();
    new MutationObserver(mudancas => {
      for (const m of mudancas) for (const n of m.addedNodes) if (n.nodeType === 1) marcarClicaveis(n);
    }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches(CLICAVEIS)) {
        e.preventDefault();
        e.target.click();
      }
    });
  }

  function bindEventos() {
    ativarTeclado();
    $$('[data-go]').forEach(el => {
      el.onclick = () => irPara(el.dataset.go);
    });

    $('#mesAnt').onclick = () => { state.mes = addMes(state.mes, -1); state.limiteLanc = 60; render(); };
    $('#mesProx').onclick = () => { state.mes = addMes(state.mes, 1); state.limiteLanc = 60; render(); };

    $('#btnNovoTop').onclick = () => abrirModalLancamento(null);
    $('#btnNovo').onclick = () => abrirModalLancamento(null);

    if (localStorage.getItem('bolso-privado') === '1') {
      document.body.classList.add('privado');
    }
    $('#btnPriv').onclick = () => {
      const on = document.body.classList.toggle('privado');
      localStorage.setItem('bolso-privado', on ? '1' : '0');
    };

    $('#btnExemplo').onclick = ativarExemplo;
    $('#sairExemplo').onclick = async () => {
      state.exemplo = false;
      state.mes = mesAtualStr();
      await carregarDadosReais();
      render();
    };

    $('#busca').oninput = () => { state.limiteLanc = 60; renderLancamentos(); };
    $('#fCat').onchange = () => { state.limiteLanc = 60; renderLancamentos(); };
    $('#fConta').onchange = () => { state.limiteLanc = 60; renderLancamentos(); };
    $('#fSem').onchange = () => { state.limiteLanc = 60; renderLancamentos(); };
    $$('#fTipo button').forEach(b => {
      b.onclick = () => { state.fTipo = b.dataset.v; state.limiteLanc = 60; renderLancamentos(); };
    });
    $('#lancMais').onclick = () => { state.limiteLanc += 60; renderLancamentos(); };

    const drop = $('#drop');
    const arq = $('#arquivo');
    arq.onchange = () => {
      processarArquivosImport(arq.files);
      arq.value = '';
    };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('sobre'); };
    drop.ondragleave = () => drop.classList.remove('sobre');
    drop.ondrop = e => {
      e.preventDefault();
      drop.classList.remove('sobre');
      processarArquivosImport(e.dataTransfer.files);
    };

    ['#mData', '#mDesc', '#mValor', '#mDeb', '#mInv'].forEach(sel => {
      $(sel).onchange = atualizarPreviewCSV;
    });
    $('#mConta').onchange = () => {
      $('#mNomeL').hidden = $('#mConta').value !== '__nova__';
    };
    $('#csvCancel').onclick = () => {
      state.csvAtual = null;
      $('#csvMap').hidden = true;
      avancarFilaCSV();
    };
    $('#csvOk').onclick = async () => {
      if (!state.csvAtual) return;
      const itens = extrairItensCSVAtual();
      if (!itens.length) {
        toast('Nenhuma linha válida para importar');
        return;
      }
      let conta = null;
      if ($('#mConta').value === '__nova__') {
        const nome = $('#mNome').value.trim() || sugerirNomeContaCSV(state.csvAtual.fileName);
        conta = {
          id: uid('ct'),
          nome,
          tipo: state.csvAtual.pareceFatura ? 'cartao' : 'corrente',
          saldoInicial: 0,
          fechaDia: state.csvAtual.pareceFatura ? 20 : null
        };
        state.contas.push(conta);
      } else {
        conta = getConta($('#mConta').value);
      }

      const fileName = state.csvAtual.fileName;
      state.csvAtual = null;
      $('#csvMap').hidden = true;

      const res = await importarItens({ conta, itens, fatura: vencimentoDoNome(fileName) });
      adicionarResultadoImport(fileName, res);
      avancarFilaCSV();
      render();
    };

    $('#orcSugTudo').onclick = async () => {
      let preenchidos = 0;
      for (const c of state.categorias.filter(x => x.tipo === 'gasto')) {
        const sug = media3MesesCat(c.id);
        if (sug > 0) {
          state.orcamentos[c.id] = sug;
          preenchidos++;
        }
      }
      if (!preenchidos) {
        toast('Ainda não há histórico suficiente para calcular médias');
        return;
      }
      await kvSet('orcamentos', state.orcamentos);
      renderOrcamento();
      toast('Orçamento preenchido pela média');
    };

    $('#tema').onchange = () => {
      const v = $('#tema').value;
      localStorage.setItem('bolso-tema', v);
      if (v === 'claro') document.documentElement.dataset.theme = 'light';
      else if (v === 'escuro') document.documentElement.dataset.theme = 'dark';
      else delete document.documentElement.dataset.theme;
    };

    $('#contraste').onchange = () => {
      const v = $('#contraste').value;
      localStorage.setItem('bolso-contraste', v);
      const alto = v === 'alto' || (v === 'auto' && matchMedia('(prefers-contrast: more)').matches);
      if (alto) document.documentElement.dataset.contraste = 'alto';
      else delete document.documentElement.dataset.contraste;
    };

    $('#rCat').onchange = atualizarSelectSubRegra;
    $('#rAdd').onclick = async () => {
      const texto = $('#rTexto').value.trim();
      const catId = $('#rCat').value;
      const subId = $('#rSub').hidden ? '' : ($('#rSub').value || '');
      const cat = getCat(catId);
      if (!norm(texto) || !cat) return;
      state.regras = state.regras.filter(r => norm(r.texto) !== norm(texto));
      state.regras.unshift({ texto: norm(texto), catId, subId });
      await kvSet('regras', state.regras);
      // Vale também para o que já está no app (menos o que ela classificou à mão).
      const lista = state.lancamentos.filter(x => x.catOrigem !== 'usuario' && tipoCombina(cat, x.valor) &&
        casaRegra(textoBusca(x.desc), texto, false, true, x.descHash || x.desc));
      for (const x of lista) Object.assign(x, { catId, subId, catOrigem: 'regra' });
      await dbPutLanc(lista);
      treinarIA();
      $('#rTexto').value = '';
      renderAjustes();
      toast(lista.length ? `Regra criada · ${lista.length} ${lista.length === 1 ? 'lançamento atualizado' : 'lançamentos atualizados'}` : 'Regra criada');
    };

    $('#pAdd').onclick = async () => {
      const nome = $('#pNome').value.trim();
      if (!nome) return;
      state.pessoas.push({ id: uid('pes'), nome });
      await kvSet('pessoas', state.pessoas);
      $('#pNome').value = '';
      toast(`${nome} cadastrada: marque em "Para quem" nos lançamentos`);
      renderAjustes();
    };

    $('#cAdd').onclick = async () => {
      const nome = $('#cNome').value.trim();
      const tipo = $('#cTipo').value;
      if (!nome) return;
      state.categorias.push({
        id: uid('cat'),
        nome,
        tipo,
        cor: '#0f5257',
        subs: []
      });
      await kvSet('categorias', state.categorias);
      $('#cNome').value = '';
      renderAjustes();
      toast('Categoria criada');
    };

    $('#bkSalvar').onclick = exportarBackup;
    $('#bkRestaurar').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (f) restaurarBackup(f);
      e.target.value = '';
    };
    $('#csvExport').onclick = exportarCSV;

    $('#apagar').onclick = async () => {
      if ($('#apagarConf').value.trim().toUpperCase() !== 'APAGAR') {
        toast('Digite APAGAR para confirmar');
        return;
      }
      state.contas = [];
      state.categorias = JSON.parse(JSON.stringify(CATS_PADRAO));
      state.regras = [];
      state.orcamentos = {};
      state.fixasOcultas = [];
      state.pessoas = [];
      state.fPessoas = [];
      state.lancamentos = [];
      await Promise.all([
        kvSet('pessoas', []),
        kvSet('contas', []),
        kvSet('categorias', state.categorias),
        kvSet('regras', []),
        kvSet('orcamentos', {}),
        kvSet('fixasOcultas', [])
      ]);
      await new Promise(resolve => {
        const tx = state.db.transaction('lancamentos', 'readwrite');
        tx.objectStore('lancamentos').clear();
        tx.oncomplete = () => resolve();
      });
      $('#apagarConf').value = '';
      treinarIA();
      toast('Todos os dados foram apagados');
      irPara('painel');
    };
  }

  /**
   * Pede ao navegador para não apagar os dados do app sozinho (ele pode limpar sites para liberar espaço,
   * e o iPhone apaga dados de sites sem uso há dias). Só depois que há lançamentos, para não perguntar à toa.
   */
  async function pedirArmazenamentoPersistente() {
    try {
      if (state.exemplo || !state.lancamentos.length || !navigator.storage || !navigator.storage.persist) return;
      if (await navigator.storage.persisted()) return;
      await navigator.storage.persist();
    } catch (e) { /* sem suporte: segue com o aviso de cópia de segurança */ }
  }

  async function init() {
    state.db = await abrirDB();
    await carregarDadosReais();
    pedirArmazenamentoPersistente();
    bindEventos();
    configurarPWA();
    irPara('painel');
  }

  // Página de testes (testes/rodar.html): expõe as funções puras e não abre o banco de dados nem a tela.
  if (window.BOLSO_TESTE) {
    window.BolsoTeste = {
      state, CATS_PADRAO, POLITICA, parseValor, parseOFX, lerArquivoTexto, resumoMes, ehGasto, ehEntrada,
      valorNoTotal, classificarPorRegra, sugestoesVaquinha, sugestoesDevolucao, mudancasDePreco, nomesBatem,
      somaExata, nomeDaTransf, chaveRemetente
    };
    return;
  }
  init();
})();
