let audioContext: AudioContext | null = null
let nextAlertAt = 0

function getAudioContext(): AudioContext {
  if (!audioContext || audioContext.state === 'closed') {
    audioContext = new AudioContext()
  }
  return audioContext
}

function scheduleTone(
  context: AudioContext,
  frequency: number,
  startsAt: number,
  duration: number,
  volume: number,
) {
  const oscillator = context.createOscillator()
  const gain = context.createGain()

  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(frequency, startsAt)
  gain.gain.setValueAtTime(0.0001, startsAt)
  gain.gain.exponentialRampToValueAtTime(volume, startsAt + 0.025)
  gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + duration)

  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start(startsAt)
  oscillator.stop(startsAt + duration + 0.02)
}

async function resumeAudio(): Promise<AudioContext | null> {
  try {
    const context = getAudioContext()
    if (context.state === 'suspended') await context.resume()
    return context.state === 'running' ? context : null
  } catch {
    return null
  }
}

export async function armAlertSound(): Promise<boolean> {
  const context = await resumeAudio()
  if (!context) return false

  const startsAt = context.currentTime + 0.02
  scheduleTone(context, 660, startsAt, 0.12, 0.06)
  scheduleTone(context, 880, startsAt + 0.11, 0.16, 0.08)
  return true
}

export async function playAlertSound(): Promise<boolean> {
  const context = await resumeAudio()
  if (!context) return false

  const startsAt = Math.max(context.currentTime + 0.02, nextAlertAt)
  scheduleTone(context, 740, startsAt, 0.16, 0.18)
  scheduleTone(context, 988, startsAt + 0.14, 0.2, 0.22)
  scheduleTone(context, 1_318, startsAt + 0.31, 0.28, 0.24)
  nextAlertAt = startsAt + 0.68
  return true
}
