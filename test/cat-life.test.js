const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ageStage, createCatLife, buy, wear } = require('../src/renderer/cat-life');
const { openMemory } = require('../src/main/cat-memory');

test('growth follows adoption time and upgrades can only be purchased once', () => {
  const day = 86400000;
  expect([0, 2, 7, 30].map((days) => ageStage({adoptedAt:0}, day * days).name))
    .toEqual(['ลูกแมว', 'แมววัยรุ่น', 'แมวโตวัยหนุ่มสาว', 'แมวสูงวัย']);
  const life = createCatLife({}, () => 0.5);
  expect(buy(life, 'toy')).toBe(true);
  expect(buy(life, 'toy')).toBe(false);
  expect(buy(life, 'bed')).toBe(false);
  expect(buy(life, 'food')).toBe(true);
  expect(life).toMatchObject({ food: 16, coins: 4, items: { toy: true } });
});

test('SQLite migrates the old save and retains memories separately for each cat', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'deskcat-test-'));
  try {
    const db = path.join(directory, 'cats.sqlite');
    const first = await openMemory(db, { x: 70 });
    expect(first.load(1).state.x).toBe(70);
    const second = first.adopt('ถั่ว');
    first.save(second, { x: 100 }, ['กินอาหารที่ชาม']);

    const reopened = await openMemory(db, { x: -1 });
    expect(reopened.cats()).toHaveLength(2);
    expect(reopened.load(1).state.x).toBe(70);
    expect(reopened.recent(1)).toEqual([]);
    expect(reopened.load(second).state.x).toBe(100);
    expect(reopened.recent(second)[0].note).toBe('กินอาหารที่ชาม');
  } finally {
    await fs.unlink(path.join(directory, 'cats.sqlite')).catch(() => {});
    await fs.rmdir(directory);
  }
});

test('legacy items remain usable and unequipping survives reopening', () => {
  const life = createCatLife({ items: { house: true, rug: true }, coins: 20 });
  expect(life.equipped).toEqual({ house: 'house', rug: 'rug' });
  expect(buy(life, 'spaceHouse')).toBe(true);
  expect(buy(life, 'spaceHouse')).toBe(false);
  expect(wear(life, 'japanHouse', false)).toBe(false);
  expect(wear(life, 'house', true)).toBe(false);
  expect(wear(life, 'house', false)).toBe(true);
  expect(wear(life, 'house', true)).toBe(true);
  expect(createCatLife(life)).toMatchObject({
    coins: 2, items: { house: true, spaceHouse: true, rug: true }, equipped: { rug: 'rug' },
  });
  expect(createCatLife(life).equipped.house).toBeUndefined();
});

test('calendar and accelerated clocks grow smoothly and use elapsed wall time on reopening', () => {
  const start = Date.UTC(2024,0,31);
  const life = {adoptedAt:start,growthMode:'real'};
  expect(ageStage(life,Date.UTC(2024,1,28)).months).toBe(3);
  expect(ageStage(life,Date.UTC(2024,1,29)).months).toBe(4);
  const fast = createCatLife({...life,growthMode:'fast'});
  const day=86400000;
  expect(ageStage(fast,start+day/2).scale).toBeGreaterThan(ageStage(fast,start).scale);
  expect(ageStage(createCatLife(fast),start+9*day)).toMatchObject({key:'adult',days:9,months:12,scale:1});
  expect(ageStage(life,start+9*day)).toMatchObject({key:'kitten',days:9,months:3});
});
