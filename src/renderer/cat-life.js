const DAY = 86_400_000;
const COATS = [
  { name: 'ส้มลายเสือ', filter: 'none' },
  { name: 'เทาลายเสือ', filter: 'grayscale(1)' },
  { name: 'น้ำตาลเข้ม', filter: 'saturate(.65) brightness(.74)' },
  { name: 'ครีม', filter: 'saturate(.55) brightness(1.2)' },
];
const SHOP = {
  house: { group: 'house', theme: 'กระท่อมอบอุ่น', label: 'บ้านแมวไม้', cost: 18 },
  toy: { group: 'toy', theme: 'กระท่อมอบอุ่น', label: 'ลูกไหมพรม', cost: 10 },
  litter: { group: 'litter', theme: 'กระท่อมอบอุ่น', label: 'กระบะมิ้นต์ใบใหญ่', cost: 10 },
  japanHouse: { group: 'house', theme: 'ห้องญี่ปุ่น', label: 'บ้านไม้ม่านคราม', cost: 18 },
  japanToy: { group: 'toy', theme: 'ห้องญี่ปุ่น', label: 'ลูกบอลเทมาริ', cost: 10 },
  japanLitter: { group: 'litter', theme: 'ห้องญี่ปุ่น', label: 'กระบะไม้ญี่ปุ่น', cost: 12 },
  spaceHouse: { group: 'house', theme: 'นักสำรวจอวกาศ', label: 'บ้านแคปซูล', cost: 18 },
  spaceToy: { group: 'toy', theme: 'นักสำรวจอวกาศ', label: 'ลูกบอลดาวเสาร์', cost: 10 },
  spaceLitter: { group: 'litter', theme: 'นักสำรวจอวกาศ', label: 'กระบะยานลงจอด', cost: 12 },
  food: { label: 'อาหาร 8 มื้อ', cost: 6 },
  bed: { group: 'bed', label: 'เบาะสีเขียว', cost: 12 },
  rug: { group: 'rug', label: 'พรมลายทาง', cost: 8 },
};

// Anchor anniversaries to the adoption day; clamp January 31 to February's last day.
function calendarMonths(start, end) {
  const date = new Date(start);
  const current = new Date(end);
  let months = (current.getUTCFullYear() - date.getUTCFullYear()) * 12 + current.getUTCMonth() - date.getUTCMonth();
  function anniversary(n) {
    const result = new Date(start);
    result.setUTCDate(1);
    result.setUTCMonth(result.getUTCMonth() + n + 1, 0);
    result.setUTCDate(Math.min(date.getUTCDate(), result.getUTCDate()));
    return result.getTime();
  }
  if (anniversary(months) > end) months--;
  const previous = anniversary(months);
  return months + (end - previous) / (anniversary(months + 1) - previous);
}

function ageStage(life, now = Date.now()) {
  const start = life?.adoptedAt ?? now;
  const elapsed = Math.max(0, now - start);
  const days = elapsed / DAY;
  const mode = life?.growthMode ?? (life?.adoptedAt != null ? 'legacy' : 'real');
  let months = 3;
  if (mode === 'legacy') {
    // Preserve the old save's stage transitions at days 2, 7 and 30.
    if (days < 2) months += 1.5 * days;
    else if (days < 7) months = 6 + (days - 2) * 6 / 5;
    else if (days < 30) months = 12 + (days - 7) * 108 / 23;
    else months = 120 + (days - 30);
  } else months += mode === 'fast' ? days : calendarMonths(start, start + elapsed);
  const key = months < 6 ? 'kitten' : months < 12 ? 'teen' : months < 120 ? 'adult' : 'senior';
  const names = {kitten:'ลูกแมว', teen:'แมววัยรุ่น', adult:months < 84 ? 'แมวโตวัยหนุ่มสาว' : 'แมวโตเต็มวัย', senior:'แมวสูงวัย'};
  const progress = Math.min(1, (months - 3) / 9);
  const scale = 0.76 + 0.24 * progress * (2 - progress);
  return { key, name:names[key], scale, months:Math.floor(months), days:Math.floor(days), mode };
}

function createCatLife(saved = {}, random = Math.random) {
  const value = () => Math.round(random() * 100);
  return {
    growthMode: saved.growthMode ?? (saved.adoptedAt != null ? 'legacy' : 'real'),
    adoptedAt: saved.adoptedAt ?? Date.now(),
    genes: saved.genes ?? {
      coat: Math.floor(random() * COATS.length),
      build: 0.88 + random() * 0.24,
      affection: value(),
      mischief: value(),
    },
    bond: saved.bond ?? 0,
    bladder: saved.bladder ?? 0,
    grooming: saved.grooming ?? 0,
    coins: saved.coins ?? 20,
    food: saved.food ?? 8,
    litterDirt: saved.litterDirt ?? 0,
    items: { ...saved.items },
    equipped: { ...(saved.equipped ?? Object.fromEntries(
      Object.keys(saved.items ?? {}).filter(id => saved.items[id] && SHOP[id]?.group)
        .map(id => [SHOP[id].group, id])
    )) },
    nextActivityReward: saved.nextActivityReward ?? 0,
  };
}

function buy(life, item) {
  const product = SHOP[item];
  if (!Object.hasOwn(SHOP, item) || life.coins < product.cost || (item !== 'food' && life.items[item])) {
    return false;
  }
  life.coins -= product.cost;
  if (item === 'food') life.food += 8;
  else {
    life.items[item] = true;
    life.equipped[product.group] = item;
  }
  return true;
}

function wear(life, item, remove) {
  const group = SHOP[item]?.group;
  if (!group || !life.items[item]) return false;
  if (remove && life.equipped[group] !== item) return false;
  if (remove) delete life.equipped[group];
  else life.equipped[group] = item;
  return true;
}

module.exports = { ageStage, createCatLife, COATS, SHOP, buy, wear };

