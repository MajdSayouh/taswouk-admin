/**
 * The new-order ring, played with the Web Audio API so no sound file ships.
 *
 * Browsers keep audio silent until the page has had a click or a key press, so
 * `unlockOrderRing` runs on the first one; until then a ring is skipped and the
 * toast is the only signal.
 */

/** @type {AudioContext | null} */
let context = null

function audioContextClass() {
  if (typeof window === 'undefined') return null
  return window.AudioContext || /** @type {any} */ (window).webkitAudioContext || null
}

function getContext() {
  if (context) return context
  const AudioContextClass = audioContextClass()
  if (!AudioContextClass) return null
  context = new AudioContextClass()
  return context
}

/** Call from a click or key press: lets later rings play. */
export function unlockOrderRing() {
  const ctx = getContext()
  if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
}

export function isOrderRingUnlocked() {
  return context?.state === 'running'
}

function bell(ctx, frequency, at, duration) {
  // A sine with a quieter inharmonic partial reads as a bell, not a beep.
  for (const [ratio, level] of [
    [1, 0.32],
    [2.76, 0.08],
  ]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(frequency * ratio, at)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(at)
    osc.stop(at + duration + 0.05)
  }
}

/**
 * Ding-dong, `times` over (about 0.9 s each).
 * @returns {boolean} false when the browser has not let the page play sound yet
 */
export function playOrderRing(times = 3) {
  if (!audioContextClass()) return false
  // Before the first click the context cannot start, and creating it then only
  // earns a console warning: skip, the toast still shows.
  if (!context) return false
  const ctx = context
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
  if (ctx.state !== 'running') return false
  const start = ctx.currentTime + 0.05
  for (let i = 0; i < times; i += 1) {
    const at = start + i * 0.9
    bell(ctx, 988, at, 0.45)
    bell(ctx, 784, at + 0.28, 0.6)
  }
  return true
}
