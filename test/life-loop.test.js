const fs = require('fs');
const path = require('path');
const vm = require('vm');

const renderer = path.join(__dirname, '../src/renderer');
const source = fs.readFileSync(path.join(renderer, 'loop.js'), 'utf8');

function start(saved = {}, random = Math.random) {
  const handlers = {};
  let nextFrame;
  let onClose;
  let snapshot;
  let notes;
  let time = 0;
  const context = {
    clearRect() {}, fillText() {}, fillRect() {},
  };
  const canvas = { getContext: () => context, addEventListener() {} };
  const debug = {};
  vm.runInNewContext(source, {
    require(name) {
      if (name === './browser-audio.js') return { makeBrowserAudio: () => ({ play() {} }) };
      if (name === './input-handler.js') return { createInputHandler() {} };
      if (name !== 'electron') return require(path.join(renderer, name));
      return { ipcRenderer: {
        on(channel, handler) { handlers[channel] = handler; },
        sendSync(channel, life, events) {
          if (channel === 'cat:load-life') return saved;
          snapshot = life;
          notes = [...events];
        },
      } };
    },
    document: { getElementById: (id) => id === 'stage' ? canvas : debug },
    window: {
      innerWidth: 800, innerHeight: 600,
      addEventListener(event, listener) { if (event === 'beforeunload') onClose = listener; },
      setInterval() {},
    },
    Image: class {},
    Math: Object.assign(Object.create(Math), { random }),
    performance: { now: () => time },
    requestAnimationFrame: (callback) => { nextFrame = callback; },
  });
  return {
    action(id, value) { handlers['cat:action'](null, id, value); },
    advance(seconds) {
      const end = time + seconds * 1000;
      while (time < end) nextFrame(time += 50);
      return debug.textContent;
    },
    close() { onClose(); return snapshot; },
    notes() { return notes; },
  };
}

test('walks to the bowl, then sleeps in its corner and resumes after closing', () => {
  const cat = start({
    mood: { hunger: 85, energy: 15 }, x: 564, y: 488,
    life: { genes: { coat: 0, build: 1, affection: 50, mischief: 50 } },
  });
  expect(cat.advance(1)).toMatch(/^WANDER \| H85/);
  expect(cat.advance(2)).toMatch(/^EAT \| H0/);
  expect(cat.advance(12)).toMatch(/^SLEEP/);
  const saved = cat.close();
  expect(saved).toMatchObject({ x: 664, y: 488, resting: true });
  expect(saved.mood.energy).toBeGreaterThan(15);
  const reopened = start(saved);
  expect(reopened.advance(1)).toMatch(/^SLEEP/);
  expect(reopened.close().mood.energy).toBeGreaterThan(saved.mood.energy);
});

test('a mischievous cat chases an insect and records the catch', () => {
  const cat = start({
    mood: { hunger: 10, energy: 85 },
    life: { genes: { coat: 0, build: 1, affection: 50, mischief: 100 } },
  }, () => 0);
  expect(cat.advance(0.5)).toMatch(/^HUNT/);
  expect(cat.advance(2.5)).toMatch(/^PLAY/);
  expect(cat.close().life.coins).toBe(23);
  expect(cat.notes()).toEqual(['ไล่จับแมลงสำเร็จ +3 เหรียญ']);
});

test.each(['sleep', 'play'])('%s grants the same completed activity reward once across reopen', action => {
  const cat = start({ x: 664, y: 488, mood: { energy: 50, hunger: 5 } }, () => 0.9);
  cat.action(action);
  cat.advance(1);
  expect(cat.close().life.coins).toBe(20);
  cat.advance(1.2);
  const save = cat.close();
  expect(save.life.coins).toBe(26);
  const reopened = start(save, () => 0.9);
  reopened.action(action);
  reopened.advance(2.2);
  expect(reopened.close().life.coins).toBe(26);
});

test('basic food can be claimed only when the bowl is empty', () => {
  const cat = start({life:{food:0, coins:0}, mood:{energy:80, hunger:5}});
  cat.action('basicFood');
  cat.action('basicFood');
  cat.advance(0.15);
  expect(cat.close().life).toMatchObject({food:1, coins:0});
});
