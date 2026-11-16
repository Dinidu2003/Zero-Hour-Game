/*
 * Sound effects, generated in code with the Web Audio API (no audio files).
 * Browsers only allow audio after a click or key press, so the audio
 * context is created on the first one.
 * Written with Claude assistance; reviewed by me.
 */

const Sound = (() => {
  let ctx = null;
  let master = null;
  let enabled = true;

  try {
    enabled = localStorage.getItem("zh.sound") !== "off";
  } catch (e) {
    // storage unavailable: keep sound on
  }

  function ensure() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.3; // quiet by default
    master.connect(ctx.destination);
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === "suspended") ctx.resume();
  }
  document.addEventListener("pointerdown", unlock, { passive: true });
  document.addEventListener("keydown", unlock, { passive: true });

  // One short beep. "to" slides the pitch, "delay" schedules it.
  function tone({ freq, to = null, dur = 0.12, type = "sine", vol = 0.15, delay = 0 }) {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const sounds = {
    // The detector: pitch rises as the robot gets closer.
    ping: (signal = 0) =>
      tone({ freq: 500 + 700 * signal, dur: 0.07, type: "square", vol: 0.06 }),
    click: () => tone({ freq: 900, dur: 0.04, type: "square", vol: 0.06 }),
    cut: () => tone({ freq: 1500, to: 300, dur: 0.12, type: "sawtooth", vol: 0.1 }),
    defused: () => {
      [523, 659, 784].forEach((freq, i) =>
        tone({ freq, dur: 0.14, type: "triangle", vol: 0.16, delay: i * 0.09 })
      );
    },
    wrong: () => tone({ freq: 180, to: 70, dur: 0.4, type: "sawtooth", vol: 0.14 }),
    alarm: () => {
      for (let i = 0; i < 4; i++) {
        tone({ freq: i % 2 ? 330 : 440, dur: 0.22, type: "square", vol: 0.09, delay: i * 0.24 });
      }
    },
    win: () => {
      [523, 659, 784, 1047].forEach((freq, i) =>
        tone({ freq, dur: 0.22, type: "triangle", vol: 0.18, delay: i * 0.12 })
      );
    },
    urgent: () => tone({ freq: 1000, dur: 0.05, type: "sine", vol: 0.08 })
  };

  function play(name, arg) {
    if (!enabled || !ctx || ctx.state !== "running") return;
    const fn = sounds[name];
    if (fn) fn(arg);
  }

  function setEnabled(value) {
    enabled = value;
    try {
      localStorage.setItem("zh.sound", value ? "on" : "off");
    } catch (e) {
      // ignore
    }
  }

  return { play, setEnabled, isEnabled: () => enabled };
})();