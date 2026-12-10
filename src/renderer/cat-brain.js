const labels = { eat: 'กิน', nap: 'งีบ', litter: 'ใช้กระบะ', explore: 'สำรวจ', hunt: 'ล่าแมลง', groom: 'เลียขน', play: 'เล่น' };

class CatBrain {
  decide(mood, life, meal, resting, night, time, sense = {}) {
    const fatigue = 1 - mood.energy / 100;
    const rows = [
      ['eat', life.food ? (meal ? 1 : (mood.hunger / 100) ** 2) : 0, !life.food ? 'ชามว่าง' : meal ? 'เจ้าของเรียกกิน' : 'ความหิว ' + Math.round(mood.hunger)],
      ['nap', resting && mood.energy < 65 ? 0.69 : fatigue ** 3 + (night ? 0.05 : 0), 'พลังงาน ' + Math.round(mood.energy) + (resting ? ' · พักต่อเนื่อง' : '')],
      ['litter', (life.bladder / 100) ** 2 * (life.litterDirt ? 0.94 : 1), 'ปวดขับถ่าย ' + Math.round(life.bladder)],
      ['explore', 0.12 + mood.energy / 450 + life.genes.mischief / 850, 'พลังงานและความซุกซน ' + life.genes.mischief],
      ['hunt', sense.insect ? mood.energy / 100 * (0.18 + 0.0082 * life.genes.mischief) : 0,
        sense.insect ? 'เห็นแมลง · ซน ' + life.genes.mischief + ' · พลังงาน ' + Math.round(mood.energy) : 'ไม่มีแมลงในระยะสายตา'],
      ['groom', Math.min(1, (life.grooming || 0) / 100) * (1 - 0.002 * life.genes.mischief),
        'อยากทำความสะอาด ' + Math.round(life.grooming || 0) + ' · ซน ' + life.genes.mischief],
      ['play', sense.invited ? 1 : sense.toy && !sense.cooldown ? mood.energy / 100 * (0.35 + 0.0048 * life.genes.mischief) : 0,
        sense.invited ? 'เจ้าของชวนเล่น' : !sense.toy ? 'ไม่เห็นลูกบอลใกล้ตัว' : sense.cooldown ? 'เพิ่งเล่นเสร็จ' : 'เห็นลูกบอล · ซน ' + life.genes.mischief],
    ].map(([id, score, reason]) => ({ id, name: labels[id], score: Math.min(1, score), reason }));
    for (const row of rows) {
      if (row.id === 'nap' && life.equipped?.house && life.genes.mischief < 50) {
        row.score += fatigue * 0.06;
        row.reason += ' · ชอบพักในบ้านมีหลังคา';
      }
      if (row.id === 'play' && sense.toy && !sense.cooldown && life.genes.mischief >= 50 && life.equipped?.toy) {
        row.score += mood.energy / 100 * 0.05;
        row.reason += ' · ชอบลูกบอลที่กลิ้งได้';
      }
      row.score = Math.min(1, row.score);
    }
    if (sense.rally && sense.toy && !meal && !sense.heard) {
      const play = rows.find(row => row.id === 'play');
      const hits = sense.rallyHits || 0;
      if (hits === 0) {
        play.score = Math.max(play.score, 0.85);
        play.reason += ' · กำลังเข้าหาลูกบอล';
      } else {
        const interest = Math.max(0, 1 / (1 + hits * (0.06 + (1 - life.genes.mischief / 100) * 1.1)));
        play.score *= interest;
        play.reason += ' · ตีแล้ว ' + hits + ' ครั้ง · ความสนใจคงเหลือ ' + Math.round(interest * 100) + '%';
      }
    }
    if (sense.heard) {
      const attention = 0.35 + (life.genes.affection || 0) / 300 + (life.bond || 0) / 400;
      const call = ['come','name'].includes(sense.heard);
      if (call) rows.push({ id:'approach', name:'เดินมาหา', score:attention * mood.energy / 100, reason:'ได้ยินเจ้าของเรียก · ความสนิท ' + Math.round(life.bond || 0) });
      else {
        const row = rows.find(item => item.id === sense.heard);
        if (row && ((row.id === 'eat' && life.food) || row.id === 'play')) {
          row.score = Math.min(1,row.score + attention * (row.id === 'play' ? mood.energy : mood.hunger) / 100);
          row.reason += ' · ได้ยินเจ้าของชวน';
        }
      }
    }
    const urgentMeal = mood.hunger >= 90 && life.food > 0;
    const best = urgentMeal ? rows[0] : rows.reduce((a, b) => a.score >= b.score ? a : b);
    const current = rows.find(row => row.id === this.action);
    const keep = current && current.score > 0 && !urgentMeal && !meal && !sense.invited &&
      (time < this.until || current.score + 0.06 >= best.score);
    const choice = keep ? current : best;
    if (choice.id !== this.action) {
      this.action = choice.id;
      this.until = time + 1200;
      this.phase = 'เดินไปเป้าหมาย';
    }
    this.trace = { name: choice.name, rows, reason: urgentMeal ? 'หิวมาก · ไปกินก่อน' : keep && choice !== best ? 'ทำกิจกรรมเดิมต่อเพื่อไม่ให้เปลี่ยนใจถี่' : choice.reason };
    return choice.id;
  }
  arrive() { this.phase = 'ถึงเป้าหมายและทำกิจกรรม'; }
  finish() { this.action = null; }
}
module.exports = { CatBrain };


