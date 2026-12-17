/* Query matching shared by the listings. Numbers, weights and grades stay exact. */
const fishCitySearch = (() => {
  'use strict';
  const aliases = new Map();
  const forms = [
    'рак рака раку раком раке раки раков ракам раками раках raki rak crawfish crayfish',
    'рыба рыбу рыбы рыбой рыбе рыб рыбка ryba fish',
    'икра икру икре икры икрой икрою ikra caviar',
    'краб краба крабу крабом крабы крабов крабах крабами крабовое krab crab',
    'креветка креветку креветке креветкой креветки креветок креветкам креветками креветках krevetki shrimp shrimps',
    'мидии мидия мидию мидий мидиями midii',
    'устрица устрицу устрицы устриц устрицами ustricy',
    'кальмар кальмары кальмара кальмаром кальмаров кальмарами kalmar',
    'осьминог осьминоги осьминога осьминогов осьминогом',
    'гребешок гребешки гребешков гребешка гребешками',
    'морепродукты морепродукт морепродуктов морепродуктами seafood',
    'клемы клем вонголе вонголи','лангустины лангустин лангустинов',
    'форель форели форелью форелей forel', 'лосось лосося лососем salmon',
    'семга семги семгу семгой semga','осетр осетра осетром осетры осетров osetr',
    'сибас сибаса сибасс лаврак', 'дорадо дорада dorado',
    'судак судака', 'тунец тунца тунцом', 'минтай минтая','треска трески треску',
    'скумбрия скумбрию скумбрии','щука щуку щуки','кета кеты кетовая кету',
    'нерка нерки нерку','горбуша горбуши горбушу','тилапия тилапии тилапию',
    'стейк стейки стейков стейка стейками','филе филея file','рулет рулеты рулетов',
    'набор наборы набора наборов', 'подарок подарки подарка подарков подарочный подарочные подарочная подарочную подарочного',
    'бокс боксы бокса боксов коробка коробке коробки коробку коробочках', 'специи специй приправы приправа',
    'морской морская морские морских морского','стригун стригуна стригуны',
    'потрошеная потрошенная потрошеную потрошенную потрошеный потрошенный',
    'клешни клешня клешней клешню конечности конечность',
    'панцирь панцире панциря', 'панировка панировке','раковина раковине раковинах раковины раковин',
    'слабосоленый слабосоленая слабосоленое слабосоленую слабосоленые малосольная слабосол',
    'копченый копчения копченые копченая копченое подкопченное копченую копчение',
    'охлажденный охлажд охлажден охлажденная охлажденную охлажденные охлажденное охлажденного',
    'замороженный замороженная замороженное замороженную замороженные замороженных морож мороженый мороженая мороженые мороженое заморозка',
    'очищенный очищ очищенные очищенная очищенное очищенных очищенную чищенные чищеные',
    'вареный варен варенный вареные варенные вареное вареная вареных варенных вареного вареную вареным вареными',
    'живой живая живое живые живых живого живую живым живыми',
    'тигровый тигровая тигровые тигровых','целый целая целую целиком целые',
    'камчатский камчатского камчатским камчатские','черная черную черный черное черной черные',
    'красная красную красной красный красные красное', 'свежая свежие свежий свежую свежих',
    'ваннамей ванамей ваннамеи ваннамэи','адмирал admiral','хуссо husso','премиум premium',
    'штука штуки штук шт','килограмм кг','упаковка упаковки пачка пачки упак',
    'маленькие мелкий мелкие маленький мелких мелкого мелкая мелкую',
    'средний средние средних среднего средняя среднюю','крупный крупные крупного крупных большая большие большой больших',
    'отборный отборные отборных отборного','королевский королевские королевских королевского королевская',
    'северные северная северных', 'радужная радужной радужную', 'аргентинские аргентинских аргентинская',
    'лососевая лососевой лососевую лососевые','охотоморье охотоморя'
  ];
  for (const row of forms) {
    const words = row.split(' ');
    for (const word of words) aliases.set(word, words[0]);
  }
  const noise = new Set('в во из и с со на для по от к мне пожалуйста хочу купить заказать ищу нужен нужна нужны надо можно есть доставкой доставка минск минске цену цена показать'.split(' '));
  function words(value) {
    return value.toLowerCase().normalize('NFKC').replace(/ё/g,'е')
      .replace(/без\s+панциря/g,'очищенные')
      .replace(/(\d)\+\s*г(?![а-я])/g,'$1г')
      .replace(/(\d+(?:[.,]\d+)?)\s*(килограмм(?:а|ов)?|кг|kg|грамм(?:а|ов)?|гр|г|gr|g)(?![а-яa-z])/gu,
        (_,n,u)=>' '+Math.round(Number(n.replace(',','.')) * (/^(к|kg)/.test(u)?1000:1))+'г ')
      .replace(/(\d+)\s*шт(ук[аи]?)?(?![а-я])/g,' $1 шт ')
      .split(/[^a-zа-я0-9]+/u).filter(w=>w&&!noise.has(w));
  }
  const normal = word => aliases.get(word)||word;
  function index(p, info, group) {
    const roll=p.title.startsWith('Рулет');
    const main = [info.name,roll?p.title.split(',')[0]:p.title,info.variant,p.format];
    if (p.preparation) main.push(p.preparation==='boiled'?'вареные':'живые');
    if (group==='gifts') main.push('набор подарок');
    if (group==='fish') {
      main.push('рыба');
      if (/форель|форели|лосось/i.test(info.name)) main.push('красная');
    }
    if (group==='seafood'||group==='shrimp') main.push('морепродукты');
    if (group==='roe'&&/горбуш|кеты|нерки|лососев/i.test(p.title)) main.push('красная лососевая');
    if (p.category==='holodnoe-kopchenie') main.push('копченая');
    if (['zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba'].includes(p.category)) main.push('целая');
    if(p.id==='p140'||p.preparation==='live'||['zhivaya-ryba','ohlazhdennaya-ryba'].includes(p.category))main.push('свежие');
    const details = [info.hint,...p.details.replace(/без головы, панциря/gi,'без головы, очищенные').split(';').filter(x=>!/импортер|производитель|количество в 1 килограмме/i.test(x)).map(x=>x.split(':').pop())];
    const primary = new Set(words(main.join(' ')).map(normal));
    const tokens = new Set([...primary,...words(details.join(' ')).map(normal)]);
    // Allow a bare gram count such as “икра 130”, without substring hits for 13.
    for (const t of tokens) if (/^\d+г$/.test(t)) tokens.add(t.slice(0,-1));
    return {primary,tokens};
  }
  function near(a,b) {
    if (Math.abs(a.length-b.length)>1) return false;
    if (a.length>b.length) return near(b,a);
    let i=0;
    while (i<a.length && a[i]===b[i]) i++;
    if (a.length!==b.length) return a.slice(i)===b.slice(i+1);
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function compile(items) {
    const vocabulary = new Set(items.flatMap(p=>[...p.searchIndex.tokens]));
    const corrections = [...new Set([...aliases.keys(),...vocabulary])].filter(t=>/^[а-я]{4,}$/.test(t)&&vocabulary.has(normal(t)));
    const keys = 'qwertyuiop[]asdfghjkl;'+String.fromCharCode(39)+'zxcvbnm,.';
    const letters = 'йцукенгшщзхъфывапролджэячсмитьбю';
    function fix(w) {
      if (vocabulary.has(normal(w))) return w;
      if (/^[a-z]{3,}$/.test(w)) {
        const ru=Array.from(w,c=>letters[keys.indexOf(c)]).join('');
        if (vocabulary.has(normal(ru))) return ru;
      }
      if (!/^[а-я]{4,}$/.test(w)||[...vocabulary].some(t=>t.startsWith(w))) return w;
      const options=corrections.filter(t=>near(w,t));
      return new Set(options.map(normal)).size===1 ? options[0] : w;
    }
    function matchesWeight(p,term) {
      if (p.unit!=='кг'||!/^\d+г$/.test(term))return false;
      const kg=Number(term.slice(0,-1))/1000;
      if(p.fish){
        const [low,high]=p.fish;
        return low!==null&&kg>=low&&(high===null||kg<=high);
      }
      return kg>=0.5&&kg<=999&&Number.isInteger(kg*2);
    }
    function points(p,terms) {
      const {primary,tokens}=p.searchIndex;
      let score=0;
      for (const t of terms) {
        if (primary.has(t)) score+=8;
        else if (tokens.has(t)) score+=4;
        else if (/^[а-яa-z]{3,}$/.test(t)&&!aliases.has(t)&&!vocabulary.has(t)&&[...tokens].some(s=>s.startsWith(t))) score+=2;
        else if (terms.length>1&&matchesWeight(p,t)) score+=1;
        else return 0;
      }
      if (terms.includes('набор')&&p.category==='podarochnye-nabory') score+=6;
      if (p.id==='p16'&&terms.includes('набор')&&!terms.includes('специи')&&!terms.includes('сухой'))return 0;
      if (terms.includes('рак')&&p.preparation) score+=5;
      if (terms.includes('икра')&&p.category==='ikra') score+=5;
      if (terms.includes('краб')&&p.category==='kraby') score+=5;
      return score;
    }
    return raw=>{
      // Party size is distinct from a product grade or a quantity in kg.
      let guests=0;
      const quantity=/\b([1-9]\d{0,2})\s*(?:человек(?:а)?|чел\.?|гост(?:ь|я|ей)|персон(?:ы|у)?)(?![а-я])/iu;
      if (words(raw).some(t=>normal(fix(t))==='рак') && !/(?:набор|бокс|специй|специи)/iu.test(raw)) {
        raw=raw.replace(quantity,(_,n)=>{guests=Number(n);return ' ';});
      }
      const original=words(raw), changed=original.map(fix);
      const terms=[...new Set(changed.map(normal))];
      const correction=changed.some((s,i)=>s!==original[i])?changed.join(' '):'';
      const scores=new Map();
      if (terms.length) for (const p of items) {
        if (guests && !p.preparation) continue;
        const score=points(p,terms);
        if (score) scores.set(p.id,score);
      }
      const onlyIngredients=scores.size>0 && items.every(p=>!scores.has(p.id)||
        (p.title.startsWith('Рулет')&&terms.some(t=>!p.searchIndex.primary.has(t)&&p.searchIndex.tokens.has(t))));
      const weights=words(raw.replace(/\d+(?:[.,]\d+)?\s*[–—-]\s*\d+(?:[.,]\d+)?\s*(?:кг|г|kg|g)?/giu,' ')).filter(t=>/^\d+г$/.test(t));
      const kg=weights.length===1 ? Number(weights[0].slice(0,-1))/1000 : 0;
      const weight=terms.length>1&&kg>=.5&&kg<=999&&Number.isInteger(kg*2)?kg:null;
      return {scores,correction,terms,onlyIngredients,guests,weight};
    };
  }
  return {index,compile};
})();
if (typeof module!=='undefined') module.exports=fishCitySearch;
