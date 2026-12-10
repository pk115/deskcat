(() => {
  const button = id => document.getElementById(id);
  const status = text => { button('voice-status').textContent = text; };
  const labels = { name: 'ชื่อแมว', come: 'มานี่', eat: 'กินข้าว', play: 'เล่นไหม' };
  let generation = 0, stream, context, timer;
  function stop() {
    generation++;
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    context?.close().catch(() => {});
    stream = context = null;
    status('ปิดไมค์แล้ว');
  }
  async function start(training) {
    stop();
    const token = generation;
    const cat = button('cats').value;
    if (!cat) return status('กรุณาเลือกแมวก่อน');
    const key = 'catVoice.v1.' + cat;
    const command = button('voice-word').value;
    try {
      const templates = JSON.parse(localStorage.getItem(key) || '{}');
      if (!training && !Object.keys(templates).length) return status('บันทึกตัวอย่างคำก่อนเปิดฟัง');
      const mic = await navigator.mediaDevices.getUserMedia({audio: { echoCancellation: true, noiseSuppression: true }});
      if (generation !== token) { mic.getTracks().forEach(track => track.stop()); return; }
      stream = mic;
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(mic).connect(analyser);
      await context.resume();
      if (generation !== token) return;
      const wave = new Float32Array(analyser.fftSize);
      const freq = new Float32Array(analyser.frequencyBinCount);
      const hz = context.sampleRate / analyser.fftSize;
      let frames = [], silence = 0, clipping = false;
      status(training ? 'พูดคำว่า ' + (command === 'name' ? button('name').textContent : labels[command]) + ' หนึ่งครั้ง แล้วเว้นจังหวะ' : 'กำลังฟัง · ย่อหน้าบ้านแมวได้');
      timer = setInterval(async () => {
        if (cat !== button('cats').value) return stop();
        analyser.getFloatTimeDomainData(wave);
        const rms = Math.sqrt(wave.reduce((s,v) => s+v*v,0)/wave.length);
        if (rms > 0.012) {
          silence = 0;
          if (clipping) return;
          analyser.getFloatFrequencyData(freq);
          const bands = [];
          for (let i=0; i<16; i++) {
            const lo = Math.ceil(150 * 1.25 ** i / hz);
            const hi = Math.max(lo + 1, Math.ceil(150 * 1.25 ** (i+1) / hz));
            let peak = -90;
            for (let j=lo; j<Math.min(freq.length,hi);j++) peak = Math.max(peak,freq[j]);
            bands.push(peak);
          }
          const mean = bands.reduce((s,v)=>s+v,0)/bands.length;
          const norm = Math.hypot(...bands.map(v=>v-mean)) || 1;
          frames.push(bands.map(v=>(v-mean)/norm));
          if (frames.length > 95) { clipping = true; frames=[]; }
          return;
        }
        if (++silence < 8) return;
        clipping = false;
        const sample = frames;
        frames = [];
        if (sample.length < 6) return;
        if (training) {
          stop();
          templates[command] = [...(templates[command] || []),sample].slice(-3);
          try { localStorage.setItem(key,JSON.stringify(templates)); status('จำตัวอย่าง ' + labels[command] + ' แล้ว'); }
          catch { status('บันทึกตัวอย่างเสียงไม่สำเร็จ'); }
        } else {
          const heard = matchVoice(sample,templates);
          if (!heard) return status('กำลังฟัง · ยังจับคำไม่ได้');
          status('ได้ยิน ' + labels[heard]);
          await window.catHome.action('heard',{cat:Number(cat),command:heard}).catch(()=>status('ส่งคำให้แมวไม่ได้'));
        }
      },25);
    } catch {
      if (generation === token) { stop(); status('เปิดไมค์ไม่ได้ ตรวจไมโครโฟนและสิทธิ์ใน Windows'); }
    }
  }
  button('voice-train').onclick = () => start(true);
  button('voice-start').onclick = () => start(false);
  button('voice-stop').onclick = stop;
  window.addEventListener('pagehide',stop);
})();
