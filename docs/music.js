// Original 30-second clock music, synthesised in the browser.
//
// 128 beats per minute for 64 beats is exactly 30 seconds, so the final hit
// lands as the clock reaches zero. The piece is in E minor and adds a layer
// every four bars. It was written for this project and is not based on the
// television programme's theme.

export const ClockMusic = (() => {
  const ROUND_SECONDS = 30;
  const TAIL_SECONDS = 2.5;
  const SAMPLE_RATE = 44100;
  const BEAT = 60 / 128;
  const BAR = BEAT * 4;

  // One chord per bar, as MIDI notes: bass first, then three upper notes.
  const CHORDS = [
    [40, 64, 67, 71], // Em
    [40, 64, 67, 71],
    [36, 64, 67, 72], // C
    [38, 62, 66, 69], // D
    [40, 64, 67, 71],
    [43, 62, 67, 71], // G
    [45, 64, 69, 72], // Am
    [35, 63, 66, 69], // B7
    [40, 64, 67, 71],
    [36, 64, 67, 72],
    [45, 64, 69, 72],
    [35, 63, 66, 69],
    [36, 64, 67, 72], // Climbing bass into the finish
    [38, 62, 66, 69],
    [39, 63, 66, 69],
    [35, 63, 69, 71],
  ];

  // Lead line for bars 9 to 16 as [beat within the section, note, beats].
  const LEAD = [
    [0, 83, 1.5], [1.5, 81, 0.5], [2, 79, 1], [3, 76, 1],
    [4, 79, 1.5], [5.5, 76, 0.5], [6, 72, 2],
    [8, 81, 1.5], [9.5, 79, 0.5], [10, 76, 1], [11, 72, 1],
    [12, 75, 1], [13, 78, 1], [14, 81, 2],
    [16, 84, 1], [17, 79, 1], [18, 84, 1], [19, 88, 1],
    [20, 86, 1], [21, 81, 1], [22, 86, 1], [23, 90, 1],
    [24, 87, 1], [25, 84, 1], [26, 81, 1], [27, 78, 1],
    [28, 83, 0.5], [29, 83, 0.5], [30, 87, 0.5], [30.5, 90, 0.5], [31, 93, 1],
  ];

  const frequency = (note) => 440 * 2 ** ((note - 69) / 12);

  function compose(ctx) {
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -14;
    master.ratio.value = 5;
    const output = ctx.createGain();
    output.gain.value = 1;
    master.connect(output).connect(ctx.destination);

    const noise = ctx.createBuffer(1, SAMPLE_RATE, SAMPLE_RATE);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

    // A note with a quick attack and an exponential fade.
    function pluck(time, note, length, level, type, pan = 0, cutoff = 6000) {
      const oscillator = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      oscillator.type = type;
      oscillator.frequency.value = frequency(note);
      filter.frequency.value = cutoff;
      panner.pan.value = pan;
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(level, time + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + length);
      oscillator.connect(filter).connect(gain).connect(panner).connect(master);
      oscillator.start(time);
      oscillator.stop(time + length + 0.02);
    }

    function hiss(time, length, level, cutoff) {
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = noise;
      filter.type = "highpass";
      filter.frequency.value = cutoff;
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + length);
      source.connect(filter).connect(gain).connect(master);
      source.start(time, 0, length + 0.02);
    }

    function thump(time, level) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.frequency.setValueAtTime(130, time);
      oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.14);
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.28);
      oscillator.connect(gain).connect(master);
      oscillator.start(time);
      oscillator.stop(time + 0.3);
    }

    CHORDS.forEach(([bass, ...upper], bar) => {
      const start = bar * BAR;

      for (let beat = 0; beat < 4; beat += 1) {
        const time = start + beat * BEAT;
        // Tick, tock.
        pluck(time, beat % 2 ? 91 : 96, 0.06, 0.32, "sine", beat % 2 ? 0.25 : -0.25);
        if (bar >= 4 && beat % 2 === 0) thump(time, 0.26);
        if (bar >= 12) thump(time, 0.26);
      }

      // Bouncing bass.
      [[0, 0], [1.5, 0], [2, 12], [3, 7], [3.5, 0]].forEach(([beat, step]) => {
        pluck(start + beat * BEAT, bass + step, 0.42, 0.42, "sawtooth", 0, 700);
      });

      // Marimba-like pattern: off-beats, then eighths, then sixteenths.
      const spacing = bar < 4 ? 1 : bar < 12 ? 0.5 : 0.25;
      const offset = bar < 4 ? 0.5 : 0;
      for (let beat = offset, step = 0; beat < 4; beat += spacing, step += 1) {
        const note = upper[[0, 1, 2, 1][step % 4]];
        const pan = step % 2 ? 0.45 : -0.45;
        pluck(start + beat * BEAT, note, 0.26, 0.2, "triangle", pan);
        pluck(start + beat * BEAT, note + 12, 0.1, 0.06, "sine", pan);
      }

      if (bar >= 8) {
        for (let beat = 0.5; beat < 4; beat += 1) {
          hiss(start + beat * BEAT, 0.05, 0.13, 7000);
        }
      }
    });

    LEAD.forEach(([beat, note, length]) => {
      const time = 8 * BAR + beat * BEAT;
      pluck(time, note, length * BEAT + 0.12, 0.17, "square", 0.1, 2400);
      pluck(time, note - 12, length * BEAT + 0.12, 0.12, "triangle", -0.1);
    });

    // Rising noise through the last two bars.
    const riser = ctx.createBufferSource();
    const riserFilter = ctx.createBiquadFilter();
    const riserGain = ctx.createGain();
    const riserStart = 14 * BAR;
    riser.buffer = noise;
    riser.loop = true;
    riserFilter.type = "bandpass";
    riserFilter.frequency.setValueAtTime(400, riserStart);
    riserFilter.frequency.exponentialRampToValueAtTime(6000, ROUND_SECONDS);
    riserGain.gain.setValueAtTime(0.001, riserStart);
    riserGain.gain.exponentialRampToValueAtTime(0.16, ROUND_SECONDS);
    riser.connect(riserFilter).connect(riserGain).connect(master);
    riser.start(riserStart);
    riser.stop(ROUND_SECONDS);

    // Final hit at exactly 30 seconds.
    thump(ROUND_SECONDS, 0.4);
    hiss(ROUND_SECONDS, 0.9, 0.1, 3500);
    [28, 40, 52].forEach((note) => pluck(ROUND_SECONDS, note, 2.2, 0.2, "sawtooth", 0, 900));
    [64, 67, 71, 76].forEach((note, i) => {
      pluck(ROUND_SECONDS, note, 2.2, 0.12, "triangle", (i - 1.5) * 0.3);
    });
  }

  // Scale the track so its loudest moment sits just below the maximum.
  function normalise(buffer) {
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
    let peak = 0;
    for (const data of channels) {
      for (const sample of data) peak = Math.max(peak, Math.abs(sample));
    }
    for (const data of channels) {
      for (let i = 0; i < data.length; i += 1) data[i] *= 0.9 / peak;
    }
    return buffer;
  }

  let track = null;

  // Render once and keep the result, so playback is a single audio buffer.
  function render() {
    track ??= (async () => {
      const length = Math.ceil((ROUND_SECONDS + TAIL_SECONDS) * SAMPLE_RATE);
      const offline = new OfflineAudioContext(2, length, SAMPLE_RATE);
      compose(offline);
      return normalise(await offline.startRendering());
    })();
    return track;
  }

  let ctx = null;
  let volume = null;
  let source = null;
  let muted = false;

  // Browsers only allow sound after a click, so call this from a click handler.
  function unlock() {
    if (!ctx) {
      ctx = new AudioContext();
      volume = ctx.createGain();
      volume.gain.value = muted ? 0 : 1;
      volume.connect(ctx.destination);
    }
    ctx.resume();
  }

  async function play(isStillWanted, secondsIn = 0) {
    const buffer = await render();
    if (!ctx || !isStillWanted()) return;
    stop();
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(volume);
    source.start(0, secondsIn);
  }

  function stop() {
    if (source) source.stop();
    source = null;
  }

  function setMuted(value) {
    muted = value;
    if (volume) volume.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
  }

  return { ROUND_SECONDS, render, unlock, play, stop, setMuted };
})();
