/* Sound: all effects and the background music are synthesised with WebAudio (no audio files needed) */
window.CK = window.CK || {};

CK.sound = (() => {
  'use strict';
  const S = CK.settings;
  const Snd = { ctx: null, master: null, sfx: null, music: null, noiseBuf: null, timer: null, nextT: 0, step: 0 };

  // Am - F - C - G
  const CH = [
    { b: 110, p: [220, 261.63, 329.63], a: [220, 261.63, 329.63, 440] },
    { b: 87.31, p: [174.61, 220, 261.63], a: [174.61, 220, 261.63, 349.23] },
    { b: 130.81, p: [196, 261.63, 329.63], a: [261.63, 329.63, 392, 523.25] },
    { b: 98, p: [196, 246.94, 293.66], a: [196, 246.94, 293.66, 392] }
  ];
  const ARP = [0, 1, 2, 3, 2, 1, 2, 1], EIGHTH = 0.36;

  Snd.init = function () {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        const c = this.ctx = new AC();
        this.master = c.createGain(); this.master.connect(c.destination);
        this.sfx = c.createGain(); this.sfx.connect(this.master);
        this.music = c.createGain(); this.music.connect(this.master);
        const dly = c.createDelay(); dly.delayTime.value = .54;
        const fb = c.createGain(); fb.gain.value = .3;
        this.music.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(this.master);
        const n = c.sampleRate * .3, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        this.apply();
      } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  };

  Snd.apply = function () {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(S.sfx ? S.sfxVol / 100 : 0, t, .02);
    this.music.gain.setTargetAtTime(S.music ? S.musicVol / 100 * .55 : 0, t, .05);
    if (S.music) this.startMusic(); else this.stopMusic();
  };

  Snd.suspend = function () { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); };
  Snd.resume = function () { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); };

  /* ----- helpers ----- */
  Snd.toneAt = function (dest, f, t, dur, type, vol, attack = .008, to = null) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .05);
  };
  Snd.tone = function (f, dur, type = 'sine', vol = .3, when = 0, to = null) {
    this.toneAt(this.sfx, f, this.ctx.currentTime + when, dur, type, vol, .008, to);
  };
  Snd.noise = function (dur, vol, freq, when = 0, q = 1.2, type = 'bandpass') {
    const c = this.ctx, t = c.currentTime + when, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t); s.stop(t + dur + .02);
  };

  /* ----- effects ----- */
  Snd.play = function (n) {
    if (!S.sfx) return;
    this.init(); if (!this.ctx) return;
    switch (n) {
      case 'click': this.tone(700, .05, 'sine', .14); this.tone(1050, .05, 'sine', .08, .025); break;
      case 'select': this.tone(900, .05, 'sine', .12); this.tone(1350, .04, 'sine', .06, .02); break;
      case 'move': this.noise(.05, .7, 1700); this.tone(190, .11, 'sine', .45, 0, 80); break;
      case 'capture': this.noise(.05, .8, 2200); this.tone(210, .1, 'sine', .45, 0, 85);
        this.noise(.07, .6, 3000, .09, .8, 'highpass'); this.tone(480, .16, 'triangle', .22, .09, 200); break;
      case 'king': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .28, 'triangle', .22, i * .08)); break;
      case 'illegal': this.tone(140, .16, 'square', .1, 0, 90); break;
      case 'start': for (let i = 0; i < 8; i++) { this.noise(.04, .35, 1200 + Math.random() * 1200, i * .06); this.tone(170 + Math.random() * 60, .06, 'sine', .18, i * .06, 90); } break;
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, .32, 'triangle', .26, i * .11)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => this.tone(f, .42, 'sawtooth', .1, i * .2, f * .97)); break;
      case 'draw': this.tone(440, .3, 'sine', .2); this.tone(440, .35, 'sine', .2, .25); break;
    }
  };

  /* ----- background music (soft generative loop) ----- */
  Snd.startMusic = function () {
    if (!this.ctx || this.timer) return;
    this.nextT = this.ctx.currentTime + .15; this.step = 0;
    this.timer = setInterval(() => this.schedule(), 120);
  };
  Snd.stopMusic = function () { if (this.timer) { clearInterval(this.timer); this.timer = null; } };
  Snd.schedule = function () {
    if (!this.ctx) return;
    while (this.nextT < this.ctx.currentTime + .5) { this.playStep(this.step, this.nextT); this.nextT += EIGHTH; this.step++; }
  };
  Snd.playStep = function (s, t) {
    const ch = CH[(s >> 3) % 4], i = s % 8, m = this.music;
    if (i === 0) {
      this.toneAt(m, ch.b, t, 2.6, 'sine', .5, .02);
      ch.p.forEach(f => this.toneAt(m, f, t, 3, 'sine', .07, .5));
    }
    this.toneAt(m, ch.a[ARP[i]], t, .55, 'triangle', i % 2 ? .1 : .16);
    if (i === 4 && Math.random() < .5) this.toneAt(m, ch.a[3] * 2, t + EIGHTH, .8, 'sine', .07);
  };

  return Snd;
})();
