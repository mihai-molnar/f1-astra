// Keep the sources running through the lap. Envelopes follow the same fixed-step
// cues as the visuals, including the silent gap in a double scrape.
export function raceSound(audio, wetness = 0) {
  const output = audio.createGain()
  output.gain.value = 0
  output.connect(audio.destination)

  function layer(source, type, frequency, volume, q = 0) {
    const filter = audio.createBiquadFilter()
    filter.type = type
    filter.frequency.value = frequency
    filter.Q.value = q
    const level = audio.createGain()
    level.gain.value = volume
    source.connect(filter).connect(level).connect(output)
    return { level: level.gain, frequency: filter.frequency }
  }

  const engine = audio.createOscillator()
  engine.type = 'sawtooth'
  layer(engine, 'lowpass', 790, 0.046, 1)
  engine.start()

  const noise = audio.createBufferSource()
  noise.buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
  const samples = noise.buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  noise.loop = true
  const wind = layer(noise, 'lowpass', 500, 0)
  const spray = wetness && layer(noise, 'bandpass', 2400, 0, 0.55)
  const scrape = layer(noise, 'bandpass', 3200, 0, 2.8)
  const ring = layer(noise, 'bandpass', 5800, 0, 16)
  const impact = layer(noise, 'lowpass', 480, 0, 4)
  const gravel = layer(noise, 'bandpass', 1450, 0, 1.8)
  const tyres = layer(noise, 'bandpass', 980, 0, 18)
  noise.start()

  // A low buzz chopped into pulses at the rate of the painted kerb pairs.
  const buzz = audio.createOscillator()
  buzz.type = 'sawtooth'
  const gate = audio.createGain()
  gate.gain.value = 0.5
  const pulse = audio.createOscillator()
  const depth = audio.createGain()
  depth.gain.value = 0.45
  pulse.connect(depth).connect(gate.gain)
  buzz.connect(gate)
  const kerb = layer(gate, 'lowpass', 490, 0)
  pulse.start()
  buzz.start()

  function update(speed, rpm, { scrape: contact, rumble, skid, impact: hit, gravel: stones }) {
    const now = audio.currentTime
    const air = speed / 324
    engine.frequency.setTargetAtTime(130 + rpm * 160 + speed * 0.28, now, 0.04)
    wind.frequency.setTargetAtTime(350 + 1350 * air, now, 0.1)
    wind.level.setTargetAtTime(0.115 * air ** 2, now, 0.08)
    if (spray) spray.level.setTargetAtTime(wetness * (0.025 + 0.09 * air), now, 0.1)
    impact.level.setTargetAtTime(0.75 * hit ** 2, now, 0.004)
    gravel.level.setTargetAtTime(0.25 * stones, now, 0.012)
    tyres.frequency.setTargetAtTime(720 + 620 * skid + 220 * air, now, 0.035)
    tyres.level.setTargetAtTime(0.33 * skid, now, 0.022)
    scrape.frequency.setTargetAtTime(1900 + 1800 * air, now, 0.025)
    scrape.level.setTargetAtTime(0.105 * contact, now, 0.009)
    ring.level.setTargetAtTime(0.064 * contact, now, 0.018)
    buzz.frequency.setTargetAtTime(46 + 90 * air, now, 0.025)
    pulse.frequency.setTargetAtTime(speed / 3.6 / 4, now, 0.025)
    kerb.level.setTargetAtTime(0.095 * rumble, now, 0.012)
    output.gain.setTargetAtTime(1, now, 0.02)
  }
  function silence() {
    output.gain.setTargetAtTime(0, audio.currentTime, 0.01)
  }
  return { update, silence, resume: () => audio.resume() }
}
