const { CatBrain } = require('../src/renderer/cat-brain');
const life = { food: 2, bladder: 5, genes: { mischief: 50 } };
test.each([
  [95, 90, 5, 2, 'eat'],
  [10, 5, 5, 2, 'nap'],
  [10, 80, 98, 2, 'litter'],
  [95, 90, 5, 0, 'explore'],
])('selects a feasible goal at hunger %i energy %i bladder %i stock %i', (hunger, energy, bladder, food, goal) => {
  const brain = new CatBrain();
  expect(brain.decide({hunger, energy}, {...life, bladder, food}, false, false, false, 0)).toBe(goal);
  expect(brain.trace.rows).toHaveLength(7);
});
test('commits to a trip, but immediately drops an empty bowl', () => {
  const brain = new CatBrain();
  const decide = (stock, bladder, time) => brain.decide({hunger: 85, energy: 70},
    {...life, food: stock, bladder}, false, false, false, time);
  expect(decide(1, 5, 0)).toBe('eat');
  expect(decide(1, 87, 500)).toBe('eat');
  expect(decide(0, 87, 550)).toBe('litter');
});

test.each([[100, 55, true, true, 'hunt'], [5, 55, true, true, 'groom'], [90, 5, false, true, 'play'], [90, 5, false, false, 'explore']])('traits and perception select %s %s %s %s', (mischief,grooming,insect,toy,goal) => {
  expect(new CatBrain().decide({energy:85,hunger:12}, {...life,genes:{mischief},grooming},false,false,false,0,{insect,toy})).toBe(goal);
});

test('furniture preference is explained and yields to urgent hunger', () => {
  const brain = new CatBrain();
  const cat = {...life, equipped:{house:'spaceHouse'}, genes:{mischief:5}};
  expect(brain.decide({energy:5,hunger:5}, cat,false,false,false,0)).toBe('nap');
  expect(brain.trace.reason).toContain('บ้านมีหลังคา');
  expect(brain.decide({energy:5,hunger:98}, cat,false,false,false,5)).toBe('eat');
  expect(brain.trace.reason).toContain('หิวมาก');
});

test.each([[5,'explore'], [95,'play']])('mischief %i changes the next choice after a swat', (mischief,expected) => {
  const brain = new CatBrain();
  const cat = {...life, equipped:{toy:'toy'}, genes:{mischief}};
  expect(brain.decide({energy:95,hunger:5}, cat,false,false,false,0,{toy:true,rally:true,rallyHits:1})).toBe(expected);
});
