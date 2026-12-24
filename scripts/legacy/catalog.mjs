// The ingredient catalog for the 27 legacy recipes, written by hand.
//
// Each entry is one thing that is bought as one product. `from` lists the
// legacy names that mean it, each with the note that keeps what the legacy
// name said beyond the product itself ("tocat", "pentru decor").
//
//   from: {
//     'Legacy name': null,                       same product, nothing to add
//     'Legacy name, chopped': 'tocat',           same product, note kept
//     'Legacy name': { unit: 'capatana' },       the legacy unit was wrong or vague
//     'Legacy name': { note: 'x', unit: 'y' },   both
//   }
//
// An entry with no `from` maps the legacy name equal to its own name.
//
// Judgement calls, to be confirmed by the owners:
//   - "Chimen măcinat" is treated as cumin (chimion), not caraway. The recipes
//     that use it are fajitas and burrito bowls.
//   - Plain "Paprika" and "Paprica" are treated as sweet paprika.
//   - Plain "Coriandru", "Mărar", "Pătrunjel", "Cimbru" and "Busuioc" are
//     treated as the fresh herb. The steps chop them or use them to garnish.
//   - "Pulpe mari de pui" (fried chicken sandwich) is treated as boneless.
//   - Lemon juice and zest are listed under "Lămâie", lime zest under "Lime":
//     the lemon is what gets bought.
//   - Every kind of salt is "Sare".

/** Store departments. Provisional: the real Carrefour Brăila order replaces this. */
export const sections = [
  'Legume și fructe',
  'Panificație',
  'Carne și pește',
  'Mezeluri și brânzeturi',
  'Lactate și ouă',
  'Băcănie',
  'Conserve și murături',
  'Sosuri, ulei și oțet',
  'Condimente',
  'Bucătărie internațională',
  'Băuturi',
  'Altele',
]

/** Legacy lines that name two products at once. */
export const splits = {
  'Sare și piper': ['Sare', 'Piper negru'],
}

const produce = 'Legume și fructe'
const bakery = 'Panificație'
const meat = 'Carne și pește'
const deli = 'Mezeluri și brânzeturi'
const dairy = 'Lactate și ouă'
const grocery = 'Băcănie'
const canned = 'Conserve și murături'
const sauces = 'Sosuri, ulei și oțet'
const spices = 'Condimente'
const world = 'Bucătărie internațională'
const drinks = 'Băuturi'
const other = 'Altele'

export const ingredients = [
  // Legume și fructe ---------------------------------------------------------
  { name: 'Ardei gras', base: 'buc', section: produce },
  {
    name: 'Ardei gras roșu',
    base: 'buc',
    section: produce,
    from: {
      'Ardei gras roșu': null,
      'Ardei roșu': null,
      'Ardei roșu (mărime mică), tăiat subțire': 'mărime mică, tăiat subțire',
    },
  },
  { name: 'Ardei gras verde', base: 'buc', section: produce },
  { name: 'Ardei iute', base: 'buc', section: produce },
  { name: 'Ardei jalapeño', base: 'buc', section: produce, from: { Jalapeno: null } },
  { name: 'Arpagic', base: 'g', section: produce },
  {
    name: 'Avocado',
    base: 'buc',
    section: produce,
    from: { Avocado: null, 'Avocado, pasat grosier': 'pasat grosier' },
  },
  {
    name: 'Pak choi',
    base: 'buc',
    section: produce,
    from: { 'Baby bok choy': 'baby', 'Pak choy': null },
  },
  { name: 'Broccoli', base: 'buc', section: produce },
  { name: 'Broccolini', base: 'legatura', section: produce },
  {
    name: 'Busuioc proaspăt',
    base: 'legatura',
    section: produce,
    from: {
      Busuioc: null,
      // The step says "un buchet mare de busuioc proaspăt".
      'Busuioc proaspăt': { note: 'buchet mare', unit: 'legatura' },
      'Frunze de busuioc': 'frunze',
      'Tulpini de busuioc': { unit: 'tulpina' },
    },
  },
  { name: 'Cartofi', base: 'g', section: produce, from: { 'Cartofi cu amidon ridicat': 'cu amidon ridicat' } },
  { name: 'Castravete', base: 'buc', section: produce, from: { 'Castravete libanez': 'libanez' } },
  { name: 'Ceapă', base: 'buc', section: produce },
  { name: 'Ceapă roșie', base: 'buc', section: produce },
  { name: 'Ceapă verde', base: 'fir', section: produce },
  { name: 'Cimbru proaspăt', base: 'g', section: produce, from: { Cimbru: null, 'Cimbru proaspăt': null } },
  { name: 'Ciuperci', base: 'g', section: produce, from: { 'Ciuperci Swiss Brown': 'Swiss Brown' } },
  { name: 'Conopidă', base: 'buc', section: produce, from: { 'Conopidă mare': 'mare' } },
  {
    name: 'Coriandru proaspăt',
    base: 'g',
    section: produce,
    from: {
      Coriandru: null,
      'Coriandru (cilantro) tocat': 'tocat',
      'Coriandru proaspăt, tocat grosier': 'tocat grosier',
    },
  },
  { name: 'Fasole verde', base: 'g', section: produce },
  {
    name: 'Ghimbir proaspăt',
    base: 'g',
    section: produce,
    from: { Ghimbir: null, 'Ghimbir curățat și mărunțit': 'curățat și mărunțit' },
  },
  {
    name: 'Ierburi proaspete',
    base: 'g',
    section: produce,
    from: { 'Ierburi proaspete tocate (pătrunjel, oregano, mărar)': 'tocate: pătrunjel, oregano, mărar' },
  },
  {
    name: 'Lime',
    base: 'buc',
    section: produce,
    from: { Lime: null, 'Lămâi verzi': null, 'Coaja de lime': 'coaja' },
  },
  {
    name: 'Lămâie',
    base: 'buc',
    section: produce,
    from: {
      Lămâie: null,
      'Coaja de lămâie': 'coaja',
      'Suc de lămâie': 'suc',
      'Suc de lămâie proaspăt stors': 'suc proaspăt stors',
    },
  },
  { name: 'Morcovi', base: 'buc', section: produce },
  {
    name: 'Mărar proaspăt',
    base: 'g',
    section: produce,
    from: { Mărar: null, 'Mărar pentru decor': 'pentru decor', 'Mărar proaspăt': null },
  },
  {
    name: 'Oregano proaspăt',
    base: 'g',
    section: produce,
    from: { 'Oregano proaspăt': null, 'Oregano proaspăt, tocat grosier': 'tocat grosier' },
  },
  {
    name: 'Pătrunjel proaspăt',
    base: 'g',
    section: produce,
    from: { Pătrunjel: null, 'Pătrunjel pentru decor': 'pentru decor' },
  },
  { name: 'Roșii', base: 'buc', section: produce },
  { name: 'Roșii cherry', base: 'g', section: produce },
  {
    name: 'Salată verde',
    base: 'buc',
    section: produce,
    from: {
      'Salată verde': null,
      'Salată Cos (Romaine), tocată și spălată': 'romaine, tocată și spălată',
      'Salată iceberg sau romaine': 'iceberg sau romaine',
    },
  },
  { name: 'Spanac proaspăt', base: 'g', section: produce },
  { name: 'Sparanghel', base: 'legatura', section: produce },
  {
    name: 'Usturoi',
    base: 'catel',
    section: produce,
    from: {
      Usturoi: null,
      'Usturoi mărunțit': 'mărunțit',
      'Usturoi tocat': 'tocat',
      'Bulb de usturoi': { unit: 'capatana' },
    },
  },
  { name: 'Varză albă', base: 'g', section: produce },
  { name: 'Varză roșie', base: 'g', section: produce },
  { name: 'Șalotă', base: 'buc', section: produce },
  {
    name: 'Țelină apio',
    base: 'tulpina',
    section: produce,
    from: { 'Tulpini de țelină': { unit: 'tulpina' }, Țelină: null },
  },

  // Panificație ---------------------------------------------------------------
  { name: 'Chifle brioche', base: 'buc', section: bakery, from: { 'Chifle Brioche, prăjite': 'prăjite' } },
  { name: 'Chifle ciabatta', base: 'buc', section: bakery },
  {
    name: 'Chifle de burger',
    base: 'buc',
    section: bakery,
    from: { 'Chifle de burger': null, 'Chifle pentru burgeri': null },
  },
  { name: 'Chifle englezești', base: 'buc', section: bakery },
  {
    name: 'Pâine',
    base: 'felie',
    section: bakery,
    from: {
      Pâine: null,
      'Pâine prăjită': 'prăjită',
      'Pâine brioche sau pâine la alegere, ușor prăjită': 'brioche sau la alegere, ușor prăjită',
    },
  },
  {
    name: 'Tortilla de făină',
    base: 'buc',
    section: bakery,
    from: { Tortillas: null, 'Tortillas de făină': null },
  },

  // Carne și pește ------------------------------------------------------------
  { name: 'Aripioare de pui', base: 'g', section: meat },
  {
    name: 'Carne de vită',
    base: 'g',
    section: meat,
    from: { 'Carne de vită (Bolar Blade sau Chuck)': 'Bolar Blade sau Chuck' },
  },
  {
    name: 'Carne tocată de vită',
    base: 'g',
    section: meat,
    from: {
      'Carne tocată de vită (10% grăsime)': '10% grăsime',
      'Carne tocată de vită (80% carne, 20% grăsime)': '80% carne, 20% grăsime',
      'Carne tocată de vită (90% slabă)': '90% slabă',
    },
  },
  { name: 'File de vită', base: 'g', section: meat },
  { name: 'File de somon', base: 'g', section: meat, from: { 'Fileuri de somon': null } },
  { name: 'Piept de pui', base: 'g', section: meat },
  { name: 'Pulpe de pui cu os', base: 'buc', section: meat },
  {
    name: 'Pulpe de pui dezosate',
    base: 'g',
    section: meat,
    from: { 'Pulpe de pui dezosate': null, 'Pulpe mari de pui': 'mari' },
  },
  { name: 'Somon afumat', base: 'g', section: meat },

  // Mezeluri și brânzeturi ----------------------------------------------------
  { name: 'Brânză felii', base: 'felie', section: deli, from: { Brânză: null } },
  { name: 'Brânză cu mucegai', base: 'g', section: deli },
  { name: 'Brânză rasă', base: 'g', section: deli },
  { name: 'Cheddar felii', base: 'felie', section: deli, from: { 'Felii de cheddar': { unit: 'felie' } } },
  { name: 'Chorizo', base: 'g', section: deli },
  { name: 'Mozzarella', base: 'g', section: deli },
  { name: 'Parmezan', base: 'g', section: deli, from: { Parmezan: null, 'Parmezan ras': 'ras' } },
  { name: 'Șuncă', base: 'felie', section: deli, from: { 'Șuncă sau bacon': 'sau bacon' } },

  // Lactate și ouă ------------------------------------------------------------
  { name: 'Cremă de brânză', base: 'g', section: dairy },
  { name: 'Iaurt grecesc', base: 'g', section: dairy, from: { 'Iaurt grecesc natural': 'natural' } },
  { name: 'Lapte', base: 'ml', section: dairy, from: { Lapte: null, 'Lapte integral': 'integral' } },
  { name: 'Lapte bătut', base: 'ml', section: dairy },
  { name: 'Ouă', base: 'buc', section: dairy, from: { Ouă: null, 'Gălbenușuri de ou': 'gălbenușuri' } },
  { name: 'Smântână', base: 'g', section: dairy },
  {
    name: 'Smântână pentru gătit',
    base: 'ml',
    section: dairy,
    from: { 'Smântână groasă (heavy cream)': 'grasă (heavy cream)' },
  },
  {
    name: 'Unt',
    base: 'g',
    section: dairy,
    from: {
      Unt: null,
      'Unt nesărat': 'nesărat',
      'Unt clarificat sau unt nesărat': 'clarificat sau nesărat',
      'Unt pentru uns': 'pentru uns',
    },
  },

  // Băcănie -------------------------------------------------------------------
  { name: 'Alune prăjite', base: 'g', section: grocery },
  { name: 'Amidon de porumb', base: 'g', section: grocery },
  { name: 'Cuscus', base: 'g', section: grocery },
  {
    name: 'Făină',
    base: 'g',
    section: grocery,
    from: { Făină: null, 'Făină simplă': 'simplă', 'Făină universală': 'universală' },
  },
  { name: 'Miere', base: 'g', section: grocery },
  { name: 'Orez basmati', base: 'g', section: grocery, from: { 'Orez Basmati': null } },
  { name: 'Orez brun', base: 'g', section: grocery },
  { name: 'Orez jasmin', base: 'g', section: grocery, from: { 'Orez jasmin': null, 'Orez Jasmine': null } },
  { name: 'Paste', base: 'g', section: grocery },
  { name: 'Praf de copt', base: 'g', section: grocery },
  { name: 'Praf de vanilie', base: 'g', section: grocery },
  { name: 'Semințe de pin', base: 'g', section: grocery },
  { name: 'Semințe de susan', base: 'g', section: grocery },
  {
    name: 'Zahăr',
    base: 'g',
    section: grocery,
    staple: true,
    from: { Zahăr: null, 'Zahăr alb': null, 'Zahăr granulat': null },
  },
  { name: 'Zahăr brun', base: 'g', section: grocery },

  // Conserve și murături ------------------------------------------------------
  { name: 'Castraveți murați', base: 'buc', section: canned },
  // The legacy data gives the can size: "1 conservă (400g)".
  { name: 'Fasole neagră (conservă)', base: 'g', section: canned, units: { conserva: 400 }, from: { 'Fasole neagră': null } },
  { name: 'Porumb boabe (conservă)', base: 'g', section: canned, units: { conserva: 400 }, from: { 'Boabe de porumb': null } },
  { name: 'Pastă de tomate', base: 'g', section: canned, from: { 'Pasta de tomate concentrată': 'concentrată' } },
  { name: 'Roșii uscate', base: 'g', section: canned, from: { 'Roșii uscate la soare': 'la soare' } },
  {
    name: 'Supă de pui',
    base: 'ml',
    section: canned,
    from: {
      'Supa de pui': null,
      'Supă de pui': null,
      'Supă de pui cu conținut scăzut de sodiu': 'cu conținut scăzut de sodiu',
      'Supă de pui sau de legume': 'sau de legume',
    },
  },
  { name: 'Supă de vită', base: 'ml', section: canned },

  // Sosuri, ulei și oțet ------------------------------------------------------
  { name: 'Ketchup', base: 'g', section: sauces },
  {
    name: 'Maioneză',
    base: 'g',
    section: sauces,
    from: { Maioneză: null, 'Maioneză sau sos la alegere': 'sau sos la alegere' },
  },
  { name: 'Muștar american', base: 'g', section: sauces },
  { name: 'Muștar Dijon', base: 'g', section: sauces },
  {
    name: 'Oțet alb',
    base: 'ml',
    section: sauces,
    from: { 'Oțet alb': null, 'Oțet alb sau suc de lămâie': 'sau suc de lămâie' },
  },
  {
    name: 'Oțet balsamic',
    base: 'ml',
    section: sauces,
    from: { 'Oțet balsamic sau oțet de mere': 'sau oțet de mere' },
  },
  { name: 'Oțet de mere', base: 'ml', section: sauces },
  {
    name: "Sos iute Frank's",
    base: 'ml',
    section: sauces,
    from: { "Frank's Hot Sauce": null, "Sos iute Frank's": null },
  },
  { name: 'Sos Worcestershire', base: 'ml', section: sauces },
  { name: 'Ulei de arahide', base: 'ml', section: sauces },
  { name: 'Ulei de chili', base: 'ml', section: sauces },
  { name: 'Ulei de măsline', base: 'ml', section: sauces, staple: true },
  { name: 'Ulei din sâmburi de struguri', base: 'ml', section: sauces, from: { 'Ulei de struguri': null } },
  { name: 'Ulei de susan', base: 'ml', section: sauces },
  {
    name: 'Ulei vegetal',
    base: 'ml',
    section: sauces,
    staple: true,
    from: { Ulei: null, 'Ulei neutru pentru prăjit': 'neutru, pentru prăjit', 'Ulei vegetal': null },
  },

  // Condimente ----------------------------------------------------------------
  { name: 'Arpagic uscat', base: 'g', section: spices },
  { name: 'Busuioc uscat', base: 'g', section: spices },
  {
    name: 'Chimion măcinat',
    base: 'g',
    section: spices,
    from: { 'Chimen măcinat': null, 'Cumin măcinat': null },
  },
  { name: 'Cimbru uscat', base: 'g', section: spices },
  { name: 'Condimente la alegere', base: 'g', section: spices, staple: true, from: { Condimente: null } },
  { name: 'Fulgi de chili', base: 'g', section: spices },
  { name: 'Ierburi italiene uscate', base: 'g', section: spices },
  { name: 'Mărar uscat', base: 'g', section: spices },
  { name: 'Oregano uscat', base: 'g', section: spices },
  { name: 'Paprika afumată', base: 'g', section: spices },
  {
    name: 'Paprika dulce',
    base: 'g',
    section: spices,
    from: { 'Paprika dulce': null, Paprika: null, Paprica: null },
  },
  { name: 'Piper alb', base: 'g', section: spices, from: { 'Piper alb măcinat': 'măcinat' } },
  { name: 'Piper cayenne', base: 'g', section: spices },
  {
    name: 'Piper negru',
    base: 'g',
    section: spices,
    staple: true,
    from: { Piper: null, 'Piper negru măcinat': 'măcinat', 'Piper negru proaspăt măcinat': 'proaspăt măcinat' },
  },
  { name: 'Piper Szechuan', base: 'g', section: spices, from: { 'Boabe de piper Szechuan': 'boabe' } },
  { name: 'Pudră de 5 condimente chinezești', base: 'g', section: spices },
  { name: 'Pudră de ceapă', base: 'g', section: spices },
  { name: 'Pudră de chili', base: 'g', section: spices },
  { name: 'Pudră de muștar', base: 'g', section: spices, from: { 'Pudră de muștar galben': 'galben' } },
  { name: 'Pudră de usturoi', base: 'g', section: spices },
  { name: 'Pătrunjel uscat', base: 'g', section: spices },
  {
    name: 'Sare',
    base: 'g',
    section: spices,
    staple: true,
    from: {
      Sare: null,
      'Sare de mare': 'de mare',
      'Sare kosher': 'kosher',
      'Fulgi de sare de mare': 'fulgi de sare de mare',
    },
  },

  // Bucătărie internațională --------------------------------------------------
  { name: 'Mirin', base: 'ml', section: world },
  { name: 'Pastă de ghimbir', base: 'g', section: world },
  { name: 'Pastă de miso alb', base: 'g', section: world },
  { name: 'Sake de gătit', base: 'ml', section: world },
  { name: 'Sambal oelek', base: 'g', section: world, from: { 'Sos Sambal Oelek (sau Sriracha)': 'sau Sriracha' } },
  { name: 'Sos de chili dulce', base: 'ml', section: world },
  {
    name: 'Sos de soia',
    base: 'ml',
    section: world,
    from: {
      'Sos de soia': null,
      'Sos de soia cu conținut redus de sodiu': 'cu conținut redus de sodiu',
      'Sos de soia cu conținut scăzut de sodiu': 'cu conținut scăzut de sodiu',
      'Sos de soia light': 'light',
    },
  },
  { name: 'Sos de stridii', base: 'g', section: world },
  { name: 'Sos hoisin', base: 'g', section: world },
  { name: 'Sos Sriracha', base: 'g', section: world, from: { 'Sos Sriracha': null, Sriracha: null } },
  { name: 'Tăiței Hokkien', base: 'g', section: world, from: { 'Tăiței Hokkien pre-gătiți': 'pre-gătiți' } },
  {
    name: 'Vin Shaoxing',
    base: 'ml',
    section: world,
    from: { 'Vin Shaoxing': null, 'Vin de gătit Shaoxing': null },
  },
  { name: 'Șalote prăjite', base: 'g', section: world },

  // Băuturi -------------------------------------------------------------------
  { name: 'Suc de ananas', base: 'ml', section: drinks },
  { name: 'Vin roșu', base: 'ml', section: drinks },

  // Altele --------------------------------------------------------------------
  {
    name: 'Apă',
    base: 'ml',
    section: other,
    staple: true,
    from: { Apă: null, 'Apă pentru fiert': 'pentru fiert', 'Apă rece': 'rece' },
  },
]
