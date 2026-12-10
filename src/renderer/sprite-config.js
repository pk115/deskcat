// The tabby atlas has four 112 px cells per row, all grounded on the same baseline.
const clip = (row, fps) => ({ row, frames: 3, fps, loop: true });
const SPRITES = {
  src: '../../assets/tabby/sprites.png',
  cell: 112,
  props: { bowl: 0, bed: 1, heart: 2, sleep: 3 },
};
const CLIPS = {
  idle: clip(0, 3),
  sit: clip(0, 2),
  walk: clip(1, 8),
  run: clip(5, 10),
  lick: clip(2, 5),
  hunt: clip(6, 8),
  groom: clip(7, 4),
  litter: clip(8, 3),
  sleep: clip(3, 2),
  paw: clip(4, 5),
  yarn: clip(4, 6),
};

module.exports = { SPRITES, CLIPS };

