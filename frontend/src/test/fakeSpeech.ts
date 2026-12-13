import { vi } from 'vitest'

/**
 * A stand-in for the browser's speech (window.speechSynthesis), which jsdom does not have.
 * `installFakeSpeech()` puts it on window; undo it with `vi.unstubAllGlobals()`.
 */

export class FakeUtterance {
  text: string
  lang = ''
  rate = 1
  voice: SpeechSynthesisVoice | null = null
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(text: string) {
    this.text = text
  }
}

/** A voice as the browser lists it. */
export function fakeVoice(lang: string, name = lang, isDefault = false): SpeechSynthesisVoice {
  return { lang, name, default: isDefault, localService: true, voiceURI: name }
}

export function installFakeSpeech(initialVoices: SpeechSynthesisVoice[] = []) {
  let voices = initialVoices
  const voiceListeners = new Set<() => void>()
  const spoken: FakeUtterance[] = []

  const synth = {
    speak: vi.fn((utterance: FakeUtterance) => {
      spoken.push(utterance)
    }),
    cancel: vi.fn(),
    getVoices: vi.fn(() => voices),
    addEventListener: vi.fn((type: string, listener: () => void) => {
      if (type === 'voiceschanged') voiceListeners.add(listener)
    }),
    removeEventListener: vi.fn((type: string, listener: () => void) => {
      if (type === 'voiceschanged') voiceListeners.delete(listener)
    }),
  }

  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)

  return {
    synth,
    /** Every utterance handed to speak(), oldest first. */
    spoken,
    /** The last utterance handed to speak(). */
    last: () => spoken.at(-1),
    /** The browser finishes loading its voices. */
    loadVoices(next: SpeechSynthesisVoice[]) {
      voices = next
      voiceListeners.forEach((listener) => listener())
    },
  }
}
