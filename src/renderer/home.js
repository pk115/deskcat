const home = window.catHome;
const get = (id) => document.getElementById(id);
let catalog, filters;
function portrait(id, breed, color, age = 'kitten', scale = 0.76) {
  const canvas = get(id);
  const key = breed + '-' + color + '-' + age + '-' + scale.toFixed(3);
  if (canvas.dataset.key === key) return;
  canvas.dataset.key = key;
  const image = new Image();
  image.onload = () => {
    if (canvas.dataset.key !== key) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.filter = breed === 'tabby' ? filters[color] : ['none', 'grayscale(1)', 'sepia(.85) saturate(1.25)'][color];
    ctx.drawImage(image,0,0,112,112,canvas.width*(1-scale)/2,canvas.height*(1-scale),canvas.width*scale,canvas.height*scale);
  };
  image.src = '../../assets/life-art/' + breed + '-' + age + '.png';
}
function updateColors() {
  const breed = get('breed').value;
  get('color').replaceChildren(...catalog[breed].colors.map((name,i) => new Option(name,i)));
  portrait('preview',breed,0);
}
get('breed').onchange = updateColors;
get('color').onchange = () => portrait('preview',get('breed').value,Number(get('color').value));
let listKey;
let shopKey;
get('shop-filter').onchange = refresh;
const conversations = new Map();

async function refresh() {
  const data = await home.read();
  if (!data) return;
  if (!get('provider').options.length) {
    const select = get('provider');
    select.replaceChildren(...data.providers.map(p => new Option(p.label,p.id)));
    select.value = localStorage.getItem('chat-provider') || 'ollama';
    if (!select.value) select.value = 'ollama';
    select.onchange = () => {
      const p = data.providers.find(p => p.id === select.value);
      get('api-key').value = '';
      get('api-key').hidden = !p.env;
      get('api-key').placeholder = 'API key หรือใช้ ' + p.env;
      get('model').value = localStorage.getItem('chat-model-' + p.id) || '';
      get('reply').textContent = '';
      localStorage.setItem('chat-provider',p.id);
    };
    select.onchange();
  }
  const life = data.state.life?.genes ? data.state.life : null;
  const mood = data.state.mood;
  const decision = data.state.decision;
  get('decision').textContent = decision ? [decision.name, decision.phase, decision.reason].join(' · ') : 'รอการตัดสินใจ';
  get('scores').replaceChildren(...(decision?.rows ?? []).map(row => {
    const line = document.createElement('li');
    line.textContent = row.name + ' · ' + Math.round(row.score * 100) + '/100 · ' + row.reason;
    return line;
  }));
  get('name').textContent = data.name;
  if (!catalog) {
    catalog = data.breeds;
    filters = data.filters;
    get('breed').replaceChildren(...Object.entries(catalog).map(([key,b]) => new Option(b.name,key)));
    updateColors();
  }
  const breed = life?.genes.breed || 'tabby';
  const color = life?.genes.coat ?? 0;
  get('profile').textContent = [data.stage, catalog[breed].name, catalog[breed].colors[color]].join(' · ');
  const { months, days, mode, scale } = data.age;
  const age = [months >= 12 && Math.floor(months / 12) + ' ปี', months % 12 > 0 && months % 12 + ' เดือน'].filter(Boolean).join(' ');
  get('age').textContent = 'อายุ ' + age + ' · อยู่ด้วยกัน ' + (days ? days + ' วัน' : 'ไม่ถึง 1 วัน');
  get('growth-clock').textContent = { real:'เติบโตตามเวลาจริง', fast:'1 วันจริง = 1 เดือนแมว', legacy:'จังหวะเติบโตเดิม (เซฟก่อนอัปเดต)' }[mode];
  portrait('portrait', breed, color, data.stageKey, scale);  if (JSON.stringify(data.cats) !== listKey) {
    listKey = JSON.stringify(data.cats);
    get('cats').replaceChildren(...data.cats.map((cat) => new Option(cat.name, cat.id)));
  }
  get('cats').value = data.id;
  get('coins').textContent = life ? life.coins + ' เหรียญ' : 'รอสักครู่';
  get('traits').textContent = life
    ? `ขี้อ้อน ${life.genes.affection} · ซน ${life.genes.mischief} · สนิท ${Math.round(life.bond)}`
    : '';
  get('needs').textContent = mood && life
    ? `หิว ${Math.round(mood.hunger)}/100 · พลังงาน ${Math.round(mood.energy)}/100 · อาหาร ${life.food} มื้อ · ทราย ${life.litterDirt ? 'ควรตัก' : 'สะอาด'}`
    : '';
  if (life) {
    get('care').querySelector('[data-action="basicFood"]').hidden = life.food > 0;
    get('care').querySelector('[data-action="feed"]').disabled = life.food === 0;
    get('care').querySelector('[data-action="clean"]').disabled = life.litterDirt === 0;
  }
  get('room-tip').hidden = !data.catOnly;
  const inventoryOnly = get('shop-filter').value === 'owned';
  const nextShopKey = JSON.stringify([data.id, life?.coins, life?.items, life?.equipped, inventoryOnly]);
  if (shopKey !== nextShopKey) {
    shopKey = nextShopKey;
    const cards = [];
    for (const [id, product] of Object.entries(data.shop)) {
      const owned = !!life?.items[id];
      if (inventoryOnly && !owned) continue;
      const active = life?.equipped?.[product.group] === id;
      const card = document.createElement('article');
      if (product.theme) {
        const image = new Image();
        image.src = '../../assets/' + id + '.png';
        image.alt = '';
        card.append(image);
      }
      const title = document.createElement('strong');
      title.textContent = product.label;
      const detail = document.createElement('small');
      detail.textContent = [product.theme, active ? 'กำลังใช้' : owned ? 'อยู่ในคลัง' : null].filter(Boolean).join(' · ');
      const button = document.createElement('button');
      button.textContent = owned ? (active ? 'ถอด' : 'ใช้') : 'ซื้อ · ' + product.cost + ' เหรียญ';
      button.setAttribute('aria-label', product.label + ' ' + button.textContent);
      button.disabled = !life || (!owned && life.coins < product.cost);
      button.onclick = () => home.action(owned ? (active ? 'remove' : 'equip') : 'buy', id);
      card.append(title, detail, button);
      cards.push(card);
    }
    get('shop').replaceChildren(...(cards.length ? cards : ['ยังไม่มีของในคลัง']));
  }
  const notes = data.notes.length ? data.notes.slice(0, 6).map((note) => note.note) : ['ยังไม่มีกิจกรรม'];
  get('notes').replaceChildren(...notes.map((note) => {
    const item = document.createElement('li');
    item.textContent = note;
    return item;
  }));
}

get('cats').onchange = () => {
  get('reply').textContent = '';
  return home.action('select', get('cats').value).then(refresh);
};
get('adopt').onsubmit = async (event) => {
  event.preventDefault();
  await home.action('adopt', {name:get('cat-name').value, breed:get('breed').value, color:Number(get('color').value), growthMode:get('growth').value});
  get('reply').textContent = '';
  get('cat-name').value = '';
  await refresh();
};
get('care').onclick = (event) => {
  const { action } = event.target.dataset;
  if (action) home.action(action);
};
get('chat').onsubmit = async (event) => {
  event.preventDefault();
  const button = event.target.querySelector('button');
  button.disabled = true;
  get('reply').textContent = 'รอแมวตอบ…';
  const catId = get('cats').value;
  const model = get('model').value.trim();
  const question = get('message').value.trim();
  const provider = get('provider').value;
  localStorage.setItem('chat-model-' + provider,model);
  const key = catId + '/' + provider + '/' + model;
  const history = conversations.get(key) ?? [];
  try {
    const answer = await home.chat(model, question, history, provider, get('api-key').value, get('companion-mode').value);
    conversations.set(key, [...history, { question, answer }].slice(-4));
    if (get('cats').value === catId && get('provider').value === provider) {
      get('reply').textContent = answer;
      get('message').value = '';
    }
  } catch (err) {
    get('reply').textContent = String(err.message).split('Error: ').pop();
  } finally {
    button.disabled = false;
  }
};
refresh();
setInterval(refresh, 1500);





