import { getSettings } from '../stores/settings'

// Moves and captures play recorded sounds from public/sounds; check and game end are synthesized with Web Audio.
export type SoundName = 'move' | 'capture' | 'check' | 'end' | 'talk'

let ctx: AudioContext | null = null

type Clip = 'move' | 'capture'
// Measured from the files: the capture clip has 0.2 s of silence first and peaks at a fifth of the move clip's volume.
const clipSettings: Record<Clip, { start: number; gain: number }> = { move: { start: 0, gain: 0.8 }, capture: { start: 0.2, gain: 3.5 } }
const clips: Partial<Record<Clip, Promise<AudioBuffer>>> = {}

function load(c: AudioContext, name: Clip) {
  return (clips[name] ??= fetch(`${import.meta.env.BASE_URL}sounds/${name}.mp3`)
    .then((r) => r.arrayBuffer())
    .then((b) => c.decodeAudioData(b))
    .catch((e) => {
      delete clips[name] // try again next time
      throw e
    }))
}

function playClip(c: AudioContext, name: Clip) {
  load(c, name === 'move' ? 'capture' : 'move').catch(() => {}) // fetch the other one early too
  load(c, name)
    .then((buffer) => {
      const src = c.createBufferSource()
      const gain = c.createGain()
      src.buffer = buffer
      gain.gain.value = clipSettings[name].gain
      src.connect(gain).connect(c.destination)
      src.start(0, clipSettings[name].start)
    })
    .catch(() => {})
}

function tone(at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const osc = ctx!.createOscillator()
  const g = ctx!.createGain()
  osc.type = type
  osc.frequency.value = freq
  g.gain.setValueAtTime(gain, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  osc.connect(g).connect(ctx!.destination)
  osc.start(at)
  osc.stop(at + dur)
}

/** `pitch` (Hz) sets the voice for 'talk'; each blip varies a little around it. */
export function playSound(name: SoundName, pitch = 680) {
  if (!getSettings().sound || typeof AudioContext === 'undefined') return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    if (name === 'move' || name === 'capture') return playClip(ctx, name)
    const t = ctx.currentTime
    switch (name) {
      case 'talk': // a talking blip, at a slightly different pitch each time
        tone(t, pitch * (0.82 + Math.random() * 0.36), 0.05, 0.12, 'triangle')
        break
      case 'check':
        tone(t, 660, 0.08, 0.25, 'square')
        tone(t + 0.09, 880, 0.1, 0.2, 'square')
        break
      case 'end':
        tone(t, 523, 0.25, 0.2)
        tone(t + 0.12, 659, 0.25, 0.2)
        tone(t + 0.24, 784, 0.4, 0.2)
        break
    }
  } catch {
    // Audio is optional; never let it break a game.
  }
}
