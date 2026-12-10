const DAY = 86_400_000;
const STAGES = [
  { key: 'kitten', name: 'ลูกแมว', scale: 0.76 },
  { key: 'teen', name: 'แมววัยรุ่น', scale: 0.89 },
  { key: 'adult', name: 'แมวโต', scale: 1 },
  { key: 'senior', name: 'แมวสูงวัย', scale: 0.96 },
];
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

function ageStage(adoptedAt, now = Date.now()) {
  const days = (now - adoptedAt) / DAY;
  return STAGES[days >= 30 ? 3 : days >= 7 ? 2 : days >= 2 ? 1 : 0];
}

function createCatLife(saved = {}, random = Math.random) {
  const value = () => Math.round(random() * 100);
  return {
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

