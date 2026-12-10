const { CatBrain } = require('./cat-brain');
const brain = new CatBrain();
const { AnimationPlayer } = require('./animation-player.js');
const { MoodModel } = require('./mood-model.js');
const { BehaviorController, STATES } = require('./behavior-controller.js');
const { Mover } = require('./mover.js');
const { AudioManager } = require('./audio-manager.js');
const { createInputHandler } = require('./input-handler.js');
const { SPRITES, CLIPS } = require('./sprite-config.js');
const { makeBrowserAudio } = require('./browser-audio.js');
const { ageStage, createCatLife, COATS, SHOP, buy, wear } = require('./cat-life.js');
const { ipcRenderer } = require('electron');

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const debug = document.getElementById('debug');
// Canvas resize resets the texture filtering used by the downscaled sprites.
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  ctx.imageSmoothingEnabled = true;
}
resize(); window.addEventListener('resize', resize);

const furniture = {};
for (const [key, product] of Object.entries(SHOP)) {
  if (!product.theme) continue;
  const image = new Image();
  image.src = '../../assets/' + key + '.png';
  furniture[key] = image;
}

function drawFurniture(key, center, floor, width) {
  const image = furniture[key];
  if (!image.complete || !image.naturalWidth) return;
  const height = width * image.naturalHeight / image.naturalWidth;
  ctx.drawImage(image, center - width / 2, floor - height, width, height);
}

const atlas = new Image();
atlas.src = SPRITES.src;

const bounds = { w: window.innerWidth, h: window.innerHeight };
const footprint = { w: 96, h: 96 };
const saved = ipcRenderer.sendSync('cat:load-life') || {};
const life = createCatLife(saved.life);
const notes = [];
const record = (note) => notes.push(note);
const breed = life.genes.breed || 'tabby';
let stage = ageStage(life);
const catAtlas = new Image();
function loadCatArt() {
  catAtlas.src = '../../assets/life-art/' + breed + '-' + stage.key + '.png';
}
loadCatArt();
const tint = breed === 'tabby' ? COATS[life.genes.coat].filter :
  ['none', 'grayscale(1)', 'sepia(.85) saturate(1.25)'][life.genes.coat];
const states = {
  groom: { name: 'GROOM', anim: 'groom', moodState: 'resting' },
  litter: { name: 'LITTER', anim: 'litter', moodState: 'resting' },
  hunt: { name: 'HUNT', anim: 'hunt', moodState: 'active' },
  run: { name: 'RUN', anim: 'run', moodState: 'active' },
};
const mood = new MoodModel(saved.mood ?? { hunger: 78, energy: 24 });
const behavior = new BehaviorController({ rng: Math.random });
const player = new AnimationPlayer(CLIPS);
const maxX = Math.max(0, bounds.w - footprint.w);
const maxY = Math.max(0, bounds.h - footprint.h);
const corner = { x: Math.max(0, maxX - 40), y: Math.max(0, maxY - 16) };
// Door openings are traced in each original house sprite, including its curtain or hatch.
const houseDoors = {
  house: { dx: 8, dy: -19, opening: 'M114 208 C114 164 148 135 183 135 C219 135 244 164 244 205 C244 240 219 264 177 264 C138 264 114 246 114 208Z' },
  japanHouse: { dx: -8, dy: -31, opening: 'M62 182 L130 186 L136 166 L138 188 L212 192 L212 243 L62 233Z' },
  spaceHouse: { dx: -5, dy: -40, opening: 'M98 162 C101 129 124 110 155 112 C191 112 216 143 216 179 C216 217 194 245 158 245 C130 245 110 235 98 214Z' },
};
function sleepSpot() {
  const door = houseDoors[life.equipped.house];
  return door ? { x: Math.max(0, corner.x + door.dx), y: Math.max(0, corner.y + door.dy) } : corner;
}
let enteringHouse = null;

function clipDoor(key) {
  const image = furniture[key];
  const scale = 144 / image.naturalWidth;
  const transform = ctx.getTransform();
  ctx.translate(corner.x + 45 - 72, corner.y + 85 - image.naturalHeight * scale);
  ctx.scale(scale, scale);
  ctx.clip(new Path2D(houseDoors[key].opening));
  ctx.setTransform(transform);
}

const bowl = { x: Math.max(0, corner.x - 240), y: corner.y };
const litter = { x: Math.max(0, bowl.x - 140), y: corner.y };
const mover = new Mover({
  x: Math.max(0, Math.min(maxX, saved.x ?? corner.x - 100)),
  y: Math.max(0, Math.min(maxY, saved.y ?? corner.y)),
  speed: 70, bounds, footprint,
});
const audio = new AudioManager({ player: makeBrowserAudio(0.7), cooldownMs: 5000 });
audio.setMuted(saved.muted === true);
let catOnly = saved.catOnly !== false;
ipcRenderer.on('cat:display-only', (_event, enabled) => { catOnly = enabled; });

let resting = saved.resting === true;
let mealRequested = saved.mealRequested === true;
let dragging = false;
let voiceCue = null;
let insect = null;
let insectCheck = 0;
let insectExpiry = 0;
let playAgain = 0;
const toy = { x: Math.min(maxX, bowl.x + 82), y: bowl.y };
const visible = point => point && Math.hypot(point.x - mover.x, point.y - mover.y) <= 260; let exploring = false;
let rally = null;
let ballSpeed = 0;
let ballAngle = 0;
const ballRadius = 16;

function rollBall(dt) {
  const step = ballSpeed * dt;
  toy.x = Math.max(0, Math.min(maxX, toy.x + step));
  ballAngle = (ballAngle + step / ballRadius) % (2 * Math.PI);
  if ((toy.x === 0 && ballSpeed < 0) || (toy.x === maxX && ballSpeed > 0)) ballSpeed *= -0.65;
  ballSpeed = Math.sign(ballSpeed) * Math.max(0, Math.abs(ballSpeed) - 210 * dt);
}

let lastState = STATES.SIT;
player.play(lastState.anim);

function saveLife() {
  const { hunger, energy, happiness } = mood;
  const result = ipcRenderer.sendSync('cat:save-life', {
    mood: { hunger, energy, happiness }, x: mover.x, y: mover.y, resting, mealRequested, life, decision: brain.trace,
  }, notes);
  if (result !== false) notes.length = 0;
}
window.addEventListener('beforeunload', saveLife);
window.setInterval(saveLife, 2000);

// Input
const inputQueue = [];
const getCatRect = () => ({ x: mover.x, y: mover.y, w: footprint.w, h: footprint.h });
createInputHandler(
  canvas,
  getCatRect,
  (ev) => inputQueue.push(ev),
  (over) => ipcRenderer.send('cat:hover', over)
);

// Tray actions + mute from the main process
ipcRenderer.on('cat:action', (_e, action, value) => inputQueue.push({ type: action, value }));
ipcRenderer.on('cat:mute', (_e, m) => audio.setMuted(m));

const particles = [];
let zzzTimer = 0;
let decisionTimer = 0;
let activity = null;
let activitySeconds = 0;
let prev = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  const clock = new Date();
  rollBall(dt);

  // drain one input per frame (priority over autonomous decisions)
  const input = inputQueue.shift() || null;
  if (input) {
    if (input.type === 'heard') {
      voiceCue = { ...input.value, expires: now + 6000 };
      mover.facing = input.value.x < mover.x ? -1 : 1;
      record('ได้ยินเจ้าของ' + ({name:'เรียกชื่อ',come:'เรียกมาหา',eat:'ชวนกินข้าว',play:'ชวนเล่น'})[input.value.command]);
    }
    if (input.type === 'drag-start') dragging = true;
    if (input.type === 'drag-end') dragging = false;
    if (input.type === 'drag-move') { mover.x = input.x - footprint.w / 2; mover.y = input.y - footprint.h / 2; }
    if (input.type === 'pet') {
      mood.pet();
      life.bond = Math.min(100, life.bond + 1 + life.genes.affection / 25);
      record('เจ้าของลูบหัว');
      spawnHearts();
    }
    if (input.type === 'feed') mealRequested = life.food > 0;
    if (input.type === 'play') {
      mood.play();
      life.bond = Math.min(100, life.bond + 2);
      record('เล่นกับเจ้าของ');
    }
    if (input.type === 'clean' && life.litterDirt > 0) {
      life.litterDirt = 0;
      life.coins += 2;
      record('เจ้าของตักกระบะทราย +2 เหรียญ');
      saveLife();
    }
    if (input.type === 'basicFood' && life.food === 0) {
      life.food = 1;
      saveLife();
    }
    if (['equip', 'remove'].includes(input.type) && wear(life, input.value, input.type === 'remove')) saveLife();
    if (input.type === 'buy' && buy(life, input.value)) {
      record('ได้รับ' + SHOP[input.value].label);
      saveLife();
    }
    if (input.type === 'meow') audio.cue('meow');
    if (input.type === 'sleep') { mood.energy = Math.min(mood.energy, 15); resting = true; }
  }

  // Decide behavior ~ every 2.5s, or immediately on a forcing input
  decisionTimer -= dt;
  const forcing = !!input && ['heard', 'drag-start', 'drag-end', 'feed', 'play', 'pet', 'sleep'].includes(input.type);
  if (forcing || decisionTimer <= 0) {
    const nextStage = ageStage(life, clock.getTime());
    const previousStage = stage;
    stage = nextStage;
    if (previousStage.key !== stage.key) loadCatArt();
    if (previousStage.name !== stage.name) {
      record('เติบโตเป็น' + stage.name);
    }
    const m = mood.dominantMood(clock);
    if (resting && mood.energy >= 65) resting = false;
    if (now >= insectExpiry) insect = null;
    if (now >= insectCheck) {
      insectCheck = now + 12000;
      if (!insect && Math.random() < 0.35) {
        insect = { x: Math.min(maxX, Math.max(0, mover.x + (mover.x < maxX / 2 ? 175 : -175))), y: Math.max(0, mover.y - 70) };
        insectExpiry = now + 10000;
      }
    }
    const invited = input?.type === 'play';
    if (rally && rally.item !== life.equipped.toy) rally = null;
    const intent = brain.decide(mood, life, mealRequested, resting, mood.isNight(clock), now, { insect: visible(insect), toy: life.equipped.toy && visible(toy), rally: !!rally, rallyHits: rally?.hits, cooldown: now < playAgain, heard: voiceCue && now < voiceCue.expires ? voiceCue.command : null, invited });

    if (rally?.hits && intent !== 'play') {
      playAgain = now + 16000;
      const play = brain.trace.rows.find(row => row.id === 'play');
      const next = brain.trace.rows.find(row => row.id === intent);
      record('หยุดเล่นหลังตี ' + rally.hits + ' ครั้ง · เล่น ' + Math.round(play.score * 100) +
        ' · ' + next.name + ' ' + Math.round(next.score * 100) + ' · ' + play.reason);
    }
    if (intent !== 'play' || dragging || input?.type === 'pet') rally = null;
    if (intent !== 'nap' || dragging || input?.type === 'pet') enteringHouse = null;
    if (intent !== 'explore' || forcing) exploring = false;
    let travelling = false;
    if (dragging) {
      insect = null;
      lastState = STATES.DRAGGED;
    } else if (input?.type === 'pet') {
      lastState = behavior.update(m, input, dt);
    } else if (intent === 'approach') {
      mover.setTarget(Math.max(0,Math.min(maxX,voiceCue.x-footprint.w/2)), Math.max(0,Math.min(maxY,voiceCue.y-footprint.h/2)));
      travelling = !mover.arrived();
      lastState = travelling ? STATES.WANDER : STATES.SIT;
      if (!travelling) { voiceCue = null; brain.arrive(); brain.finish(); }
    } else if (intent === 'eat') {
      mover.setTarget(bowl.x, bowl.y);
      lastState = STATES.WANDER;
      travelling = true;
      if (mover.arrived()) {
        mover.update(0.05);
        brain.arrive(); brain.finish();
        mover.facing = -1;
        if (voiceCue?.command === 'eat') voiceCue = null;
        const wasHungry = mood.hunger >= 35;
        mood.feed();
        life.food--;
        if (wasHungry) life.coins++;
        life.bladder = Math.min(100, life.bladder + 25);
        record(wasHungry ? 'กินอาหารที่ชาม +1 เหรียญ' : 'กินอาหารที่ชาม');
        mealRequested = false;
        lastState = STATES.EAT;
        saveLife();
      }
    } else if (intent === 'litter') {
      mover.setTarget(litter.x, litter.y);
      lastState = STATES.WANDER;
      travelling = true;
      if (mover.arrived()) {
        mover.update(0.05);
        brain.arrive(); brain.finish();
        life.bladder = 0;
        life.litterDirt++;
        life.grooming += 22;
        record('ใช้กระบะทราย');
        lastState = states.litter;
      }
    } else if (intent === 'nap') {
      resting = true;
      const key = life.equipped.house;
      const spot = sleepSpot();
      if (key && enteringHouse !== key) {
        const thresholdY = Math.min(maxY, corner.y + 8);
        const atDoor = Math.hypot(mover.x - spot.x, mover.y - thresholdY) < 1;
        const inside = Math.hypot(mover.x - spot.x, mover.y - spot.y) < 1;
        if (atDoor || inside) enteringHouse = key;
        else mover.setTarget(spot.x, thresholdY);
      }
      if (!key || enteringHouse === key) mover.setTarget(spot.x, spot.y);
      travelling = !mover.arrived();
      if (!travelling) {
        mover.update(0.05);
        if (lastState !== STATES.SLEEP) record(key ? 'นอนใน' + SHOP[key].label : 'นอนที่เบาะโปรด');
      }
      lastState = travelling ? STATES.WANDER : STATES.SLEEP;
    } else if (intent === 'groom') {
      life.grooming = 0;
      record('เลียขนทำความสะอาด');
      lastState = states.groom;
    } else if (intent === 'hunt') {
      mover.setTarget(insect.x, insect.y);
      lastState = states.hunt;
      travelling = !mover.arrived();
      if (!travelling) {
        insect = null;
        life.coins += 3;
        record('ไล่จับแมลงสำเร็จ +3 เหรียญ');
        lastState = STATES.PLAY;
      }
    } else {
      if (intent === 'play') {
        if (life.equipped.toy) {
          if (!rally) rally = { item: life.equipped.toy, hits: 0, swingAt: null };
          const side = toy.x >= mover.x ? 1 : -1;
          const reach = 27 * stage.scale * life.genes.build;
          const target = Math.max(0, Math.min(maxX, toy.x - side * reach));
          const inReach = Math.abs(toy.x - mover.x) <= reach + 4 && Math.abs(toy.y - mover.y) < 3;
          if (rally.swingAt === null && inReach) rally.swingAt = now;
          if (rally.swingAt !== null) {
            mover.facing = side;
            lastState = STATES.PLAY;
            if (now - rally.swingAt >= 180) {
              ballSpeed = side * 255;
              rally.hits++;
              mood.energy = Math.max(0, mood.energy - 3);
              brain.finish();
              rally.swingAt = null;
              brain.phase = 'ตีลูกบอลครั้งที่ ' + rally.hits;

            }
          } else {
            mover.setTarget(target, toy.y);
            lastState = states.run;
            brain.phase = 'วิ่งตามลูกบอล';
          }
          if (voiceCue?.command === 'play') voiceCue = null;
        } else {
          lastState = STATES.PLAY;
          playAgain = now + 16000;
          brain.finish();
          if (voiceCue?.command === 'play') voiceCue = null;
        }
      } else {
        lastState = STATES.WANDER;
        if (!exploring || mover.arrived()) {
          const p = mover.randomWanderPoint();
          mover.setTarget(p.x, p.y);
          exploring = true;
        }
      }
    }
    if (intent === 'nap' && lastState === STATES.SLEEP) brain.arrive();
    if (lastState === STATES.WANDER) brain.phase = 'เดินไปเป้าหมาย';
    brain.trace.phase = [STATES.EAT, STATES.SLEEP, states.litter, STATES.WANDER].includes(lastState) ? brain.phase : lastState.name;
    if (player.name !== lastState.anim) player.play(lastState.anim);
    audio.cue(lastState.sound);
    // Occasional ambient meow when calm — NOT on every walk. ~4% per decision
    // (a decision is ~every 2.5s) averages a meow roughly once a minute; the
    // AudioManager cooldown still prevents any bunching.
    if (!forcing && (lastState.name === 'WANDER' || lastState.name === 'SIT') && Math.random() < 0.04) {
      audio.cue('meow');
    }
    decisionTimer = rally ? 0.035 : travelling && lastState !== STATES.EAT && lastState !== states.litter ? 0.1 : 2.5;
  }

  const currentActivity = lastState === STATES.SLEEP ? 'พักผ่อนที่มุมนอน' :
    (rally || lastState === STATES.PLAY) && brain.trace?.name === 'เล่น' ? 'เล่นลูกบอลหรือเล่นกับเจ้าของ' : null;
  if (currentActivity !== activity) {
    activity = currentActivity;
    activitySeconds = 0;
  }
  if (activity && activitySeconds < 2) {
    activitySeconds += dt;
    if (activitySeconds >= 2 && clock.getTime() >= life.nextActivityReward) {
      life.coins += 6;
      life.nextActivityReward = clock.getTime() + 60000;
      record(activity + 'ครบหนึ่งรอบ +6 เหรียญ');
      saveLife();
    }
  }

  // Advance mood with the behavior's activity state
  mood.tick(dt, clock, lastState.moodState);
  life.bladder = Math.min(100, life.bladder + dt * 0.16);
  life.grooming = Math.min(100, life.grooming + dt * 0.22);

  // Movement only while wandering
  if ([STATES.WANDER, states.hunt, states.run].includes(lastState)) {
    mover.speed = (lastState === STATES.WANDER ? 70 : 150) * stage.scale / life.genes.build;
    mover.update(dt);
  }
  player.update(dt);

  // Floating Zzz while asleep (every ~1.4s)
  if (lastState.name === 'SLEEP') {
    zzzTimer -= dt;
    if (zzzTimer <= 0) { spawnZzz(); zzzTimer = 1.4; }
  } else {
    zzzTimer = 0;
  }

  render(dt);
  debug.textContent = `${lastState.name} | H${mood.hunger | 0} E${mood.energy | 0} J${mood.happiness | 0}`;
  requestAnimationFrame(frame);
}

function spawnParticle(sprite, o = {}) {
  particles.push({
    x: mover.x + (o.dx ?? footprint.w / 2),
    y: mover.y + (o.dy ?? 0),
    sprite,
    vx: o.vx ?? 0,
    vy: o.vy ?? -30,
    size: o.size ?? 20,
    life: o.life ?? 1,
    maxLife: o.life ?? 1,
  });
}
function spawnHearts() {
  for (let i = 0; i < 2; i++) {
    spawnParticle('heart', { dx: footprint.w / 2 + (Math.random() * 20 - 10), vy: -35, life: 1, size: 28 });
  }
}
function spawnZzz() {
  spawnParticle('sleep', { dx: footprint.w * 0.62, dy: 14, vx: 10, vy: -18, life: 1.6, size: 32 });
}

function drawTile(col, row, x, y, size, sheet = atlas) {
  const cell = SPRITES.cell;
  ctx.drawImage(sheet, col * cell, row * cell, cell, cell, x, y, size, size);
}

// Trace the inside edge of each front wall in the source sprite's pixel coordinates.
const litterFront = {
  litter: [[0,84],[23,93],[35,104],[54,113],[83,114],[97,119],[108,135],[118,139],[218,133],[227,126],[235,112],[246,105],[272,101],[288,96],[300,85],[320,81]],
  japanLitter: [[0,78],[19,80],[66,87],[164,97],[228,103],[240,100],[306,28],[320,23]],
  spaceLitter: [[0,184],[58,184],[68,201],[76,205],[181,209],[191,202],[201,190],[205,129],[213,126],[320,126]],
};

function drawLitter(frontOnly = false) {
  const key = life.equipped.litter || 'litter';
  const image = furniture[key];
  if (!image.complete || !image.naturalWidth) return;
  const width = life.equipped.litter ? 91 : 72;
  const scale = width / image.naturalWidth;
  ctx.save();
  ctx.translate(litter.x + 46 - width / 2, litter.y + 98 - image.naturalHeight * scale);
  ctx.scale(scale, scale);
  if (frontOnly) {
    ctx.beginPath();
    const edge = litterFront[key];
    ctx.moveTo(...edge[0]);
    for (const point of edge.slice(1)) ctx.lineTo(...point);
    ctx.lineTo(image.naturalWidth, image.naturalHeight);
    ctx.lineTo(0, image.naturalHeight);
    ctx.closePath();
    ctx.clip();
  }
  if (life.litterDirt) ctx.filter = 'sepia(.5) brightness(.8)';
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

function drawRoom() {
  if (life.equipped.rug) {
    ctx.fillStyle = '#dbaf86';
    ctx.fillRect(corner.x - 18, corner.y + 72, 130, 39);
    ctx.fillStyle = '#a66350';
    for (let x = corner.x - 9; x < corner.x + 110; x += 14) ctx.fillRect(x, corner.y + 72, 3, 39);
  }
  const house = life.equipped.house;
  if (house) drawFurniture(house, corner.x + 45, corner.y + 85, 144);
  if (!house || (life.equipped.bed && furniture[house].naturalWidth)) {
    ctx.save();
    if (house) clipDoor(house);
    if (life.equipped.bed) ctx.filter = 'hue-rotate(105deg) saturate(.72)';
    const spot = sleepSpot();
    drawTile(SPRITES.props.bed, 5, spot.x - 12, spot.y, 120);
    ctx.restore();
  }
  drawLitter();
  if (life.equipped.toy) {
    ctx.save();
    ctx.translate(toy.x + 44, toy.y + 82);
    ctx.rotate(ballAngle);
    drawFurniture(life.equipped.toy, 0, 16, 35);
    ctx.restore();
  }
  if (insect) {
    ctx.fillStyle = '#4c4138';
    ctx.beginPath();
    ctx.arc(insect.x + 44, insect.y + 58, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function render(dt) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!atlas.complete || !atlas.naturalWidth || !catAtlas.complete || !catAtlas.naturalWidth) return;
  if (!catOnly) drawRoom();
  ctx.save();
  if (!catOnly && enteringHouse && enteringHouse === life.equipped.house && furniture[enteringHouse].naturalWidth) {
    clipDoor(enteringHouse);
  }
  if (!catOnly && lastState === states.litter) {
    // The cat stands in the tray, above the transparent gap under its feet.
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, litter.y + 82);
    ctx.clip();
  }
  ctx.translate(mover.x, mover.y);
  if (mover.facing === 1) {
    ctx.translate(footprint.w, 0);
    ctx.scale(-1, 1);
  }
  ctx.filter = tint;
  const height = footprint.h * stage.scale;
  const width = height * life.genes.build;
  ctx.translate((footprint.w - width) / 2, footprint.h - height);
  ctx.scale(width / height, 1);
  drawTile(player.currentFrame(), CLIPS[lastState.anim].row, 0, 0, height, catAtlas);
  ctx.restore();
  if (catOnly) {
    particles.length = 0;
    return;
  }
  if (lastState === states.litter) drawLitter(true);
  if (!life.food) ctx.globalAlpha = 0.5;
  drawTile(SPRITES.props.bowl, 5, bowl.x - 16, bowl.y + 44, 60);
  ctx.globalAlpha = 1;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    drawTile(SPRITES.props[p.sprite], 5, p.x, p.y, p.size);
    ctx.globalAlpha = 1;
  }
}

requestAnimationFrame(frame);
