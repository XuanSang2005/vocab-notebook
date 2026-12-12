import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

/**
 * Reading words aloud with the browser's own voices (the Web Speech API). Nothing is sent to
 * a server. Two ways in:
 *
 * - `speak(text)`, `cancelSpeech()` and `isSpeechSupported()`: plain functions, usable from
 *   anywhere (a quiz that reads a word for the learner to type, for example).
 * - `useSpeech()`: the same for a component, plus whether its own words are being read now.
 *
 * Only one thing is read at a time: speaking stops whatever was being read before.
 */

export interface SpeakOptions {
  /** How fast: 1 is normal, 0.7 is slow. Default 1. */
  rate?: number
  /** The language to read in, as a BCP 47 tag. Default 'en-US'. */
  lang?: string
}

export const DEFAULT_LANG = 'en-US'

/** True when this browser can read text aloud. False in old browsers and in tests (jsdom). */
export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    window.speechSynthesis != null &&
    typeof window.SpeechSynthesisUtterance === 'function'
  )
}

// ---- Voices ------------------------------------------------------------------------------
// Browsers load their voices after the page: getVoices() may be empty at first, and
// 'voiceschanged' fires once they are there.

let voices: SpeechSynthesisVoice[] = []
let watchingVoices = false

function loadVoices() {
  voices = window.speechSynthesis.getVoices()
}

/** Starts listening for the voices to arrive. Safe to call many times. */
function watchVoices() {
  if (watchingVoices || !isSpeechSupported()) return
  watchingVoices = true
  loadVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
}

/** 'en_US' and 'EN-us' both become 'en-us'. */
const normalise = (lang: string) => lang.replace('_', '-').toLowerCase()

/**
 * The best voice for a language: one for exactly that language (the browser's default first),
 * else any voice for the same base language ('en-GB' for 'en-US'). Undefined when there is
 * none, and the browser then picks a voice from the utterance's language.
 */
export function pickVoice(
  available: readonly SpeechSynthesisVoice[],
  lang: string = DEFAULT_LANG,
): SpeechSynthesisVoice | undefined {
  const wanted = normalise(lang)
  const base = wanted.split('-')[0]
  const exact = available.filter((voice) => normalise(voice.lang) === wanted)
  if (exact.length > 0) return exact.find((voice) => voice.default) ?? exact[0]
  const sameBase = available.filter((voice) => normalise(voice.lang).split('-')[0] === base)
  return sameBase.find((voice) => voice.default) ?? sameBase[0]
}

// ---- What is being read now ---------------------------------------------------------------
// Kept here, not in the browser, so every component knows whether it is its own words that
// are being read; some browsers do not tell an utterance that it was cut off.

let current: SpeechSynthesisUtterance | null = null
const listeners = new Set<() => void>()

function setCurrent(next: SpeechSynthesisUtterance | null) {
  if (current === next) return
  current = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getCurrent = () => current

/**
 * Reads `text` aloud, after stopping anything being read. Returns the utterance, or null when
 * the browser cannot speak or the text is blank. `done` resolves when the reading ends, fails
 * or is cut off by another one, so a caller can wait for it; it never rejects.
 */
export function speak(
  text: string,
  { rate = 1, lang = DEFAULT_LANG }: SpeakOptions = {},
): { utterance: SpeechSynthesisUtterance; done: Promise<void> } | null {
  const words = text.trim()
  if (!words || !isSpeechSupported()) return null
  watchVoices()

  const synth = window.speechSynthesis
  synth.cancel()

  const utterance = new window.SpeechSynthesisUtterance(words)
  utterance.lang = lang
  utterance.rate = Math.min(Math.max(rate, 0.1), 10)
  // Ask again each time: cheap, and right even if a 'voiceschanged' was missed.
  const listed = synth.getVoices()
  if (listed.length > 0) voices = listed
  const voice = pickVoice(voices, lang)
  if (voice) utterance.voice = voice

  const done = new Promise<void>((resolve) => {
    const finish = () => {
      if (current === utterance) setCurrent(null)
      resolve()
    }
    utterance.onend = finish
    utterance.onerror = finish
  })

  setCurrent(utterance)
  synth.speak(utterance)
  return { utterance, done }
}

/** Stops whatever is being read. */
export function cancelSpeech() {
  if (isSpeechSupported()) window.speechSynthesis.cancel()
  setCurrent(null)
}

/** True while anything at all is being read. */
export function isSpeaking(): boolean {
  return current !== null
}

// ---- The hook -----------------------------------------------------------------------------

export interface UseSpeech {
  /** False when the browser cannot read aloud: hide the controls then. */
  supported: boolean
  /** True while the words this component asked for are being read. */
  speaking: boolean
  /** Reads `text` aloud, stopping anything else first. */
  speak: (text: string, options?: SpeakOptions) => void
  /** Stops the reading, if it is this component's. */
  cancel: () => void
}

/**
 * Reading aloud from a component. `speaking` is about this component only: when another one
 * starts reading, this one's goes back to false. Leaving the page stops its reading.
 */
export function useSpeech(): UseSpeech {
  const [supported] = useState(isSpeechSupported)
  const [mine, setMine] = useState<SpeechSynthesisUtterance | null>(null)
  const now = useSyncExternalStore(subscribe, getCurrent, getCurrent)

  useEffect(() => {
    if (supported) watchVoices()
  }, [supported])

  // When the component goes away while its words are being read, stop them.
  useEffect(
    () => () => {
      if (mine !== null && getCurrent() === mine) cancelSpeech()
    },
    [mine],
  )

  const say = useCallback((text: string, options?: SpeakOptions) => {
    const started = speak(text, options)
    setMine(started?.utterance ?? null)
  }, [])

  const cancel = useCallback(() => {
    if (mine !== null && getCurrent() === mine) cancelSpeech()
  }, [mine])

  return { supported, speaking: mine !== null && now === mine, speak: say, cancel }
}
