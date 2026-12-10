/* Compare sequences of normalized spectral bands with dynamic time warping. */
function voiceDistance(a, b) {
  if (!a.length || !b.length || Math.max(a.length, b.length) > 2 * Math.min(a.length, b.length)) return 1;
  let previous = Array(b.length + 1).fill(Infinity);
  previous[0] = 0;
  for (const frame of a) {
    const current = [Infinity];
    for (let j = 0; j < b.length; j++) {
      const similarity = frame.reduce((sum, v, i) => sum + v * b[j][i], 0);
      current.push(1 - Math.min(1, similarity) + Math.min(previous[j + 1], previous[j], current[j]));
    }
    previous = current;
  }
  return previous[b.length] / Math.max(a.length, b.length);
}

function matchVoice(frames, templates) {
  const ranked = Object.entries(templates).map(([key, samples]) => ({
    key, cost: Math.min(...samples.map(sample => voiceDistance(frames, sample))),
  })).sort((a, b) => a.cost - b.cost);
  const best = ranked[0];
  if (!best || best.cost > 0.12 || (ranked[1] && ranked[1].cost - best.cost < 0.012)) return null;
  return best.key;
}
if (typeof module !== 'undefined') module.exports = { voiceDistance, matchVoice };
