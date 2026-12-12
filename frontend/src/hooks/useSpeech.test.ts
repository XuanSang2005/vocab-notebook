import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeVoice, installFakeSpeech } from '../test/fakeSpeech.ts'

// The module remembers the voices and what is being read, so each test loads a fresh copy.
type SpeechModule = typeof import('./useSpeech.ts')
let speech: SpeechModule

beforeEach(async () => {
  vi.resetModules()
  speech = await import('./useSpeech.ts')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isSpeechSupported', () => {
  it('is false where the browser has no speech (jsdom)', () => {
    expect(speech.isSpeechSupported()).toBe(false)
  })

  it('is true once the browser has speechSynthesis and SpeechSynthesisUtterance', () => {
    installFakeSpeech()
    expect(speech.isSpeechSupported()).toBe(true)
  })
})

describe('pickVoice', () => {
  const us = fakeVoice('en-US', 'Samantha')
  const usDefault = fakeVoice('en-US', 'Alex', true)
  const gb = fakeVoice('en_GB', 'Daniel')
  const fr = fakeVoice('fr-FR', 'Thomas', true)

  it('prefers a voice for exactly the language, the default one first', () => {
    expect(speech.pickVoice([fr, gb, us, usDefault])).toBe(usDefault)
    expect(speech.pickVoice([fr, gb, us])).toBe(us)
  })

  it('falls back to another voice of the same language', () => {
    expect(speech.pickVoice([fr, gb])).toBe(gb)
  })

  it('finds none when there is no English voice', () => {
    expect(speech.pickVoice([fr])).toBeUndefined()
    expect(speech.pickVoice([])).toBeUndefined()
  })
})

describe('speak', () => {
  it('does nothing where the browser cannot speak', () => {
    expect(speech.speak('hello')).toBeNull()
  })

  it('does nothing for blank text', () => {
    const fake = installFakeSpeech()
    expect(speech.speak('   ')).toBeNull()
    expect(fake.synth.speak).not.toHaveBeenCalled()
  })

  it('stops what was being read, then reads the text in US English at normal speed', () => {
    const fake = installFakeSpeech([fakeVoice('fr-FR'), fakeVoice('en-US', 'Samantha')])

    speech.speak(' petrichor ')

    expect(fake.synth.cancel).toHaveBeenCalled()
    expect(fake.synth.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      fake.synth.speak.mock.invocationCallOrder[0],
    )
    const utterance = fake.last()!
    expect(utterance.text).toBe('petrichor')
    expect(utterance.lang).toBe('en-US')
    expect(utterance.rate).toBe(1)
    expect(utterance.voice?.name).toBe('Samantha')
  })

  it('reads at the rate asked for, and in another language when asked', () => {
    const fake = installFakeSpeech()
    speech.speak('lento', { rate: 0.7, lang: 'es-ES' })
    expect(fake.last()).toMatchObject({ rate: 0.7, lang: 'es-ES', voice: null })
  })

  it('uses a voice that only arrives after the page has loaded', () => {
    const fake = installFakeSpeech([])
    speech.speak('first')
    expect(fake.last()!.voice).toBeNull()

    fake.loadVoices([fakeVoice('en-GB', 'Daniel')])
    speech.speak('second')
    expect(fake.last()!.voice?.name).toBe('Daniel')
  })

  it('reports when the reading ends, and whether anything is being read', async () => {
    installFakeSpeech()
    const started = speech.speak('hello')!
    expect(speech.isSpeaking()).toBe(true)

    started.utterance.onend?.(new Event('end') as SpeechSynthesisEvent)
    await expect(started.done).resolves.toBeUndefined()
    expect(speech.isSpeaking()).toBe(false)
  })

  it('stops the reading with cancelSpeech', () => {
    const fake = installFakeSpeech()
    speech.speak('hello')
    fake.synth.cancel.mockClear()

    speech.cancelSpeech()
    expect(fake.synth.cancel).toHaveBeenCalledOnce()
    expect(speech.isSpeaking()).toBe(false)
  })
})

describe('useSpeech', () => {
  it('says speech is not supported in jsdom', () => {
    const { result } = renderHook(() => speech.useSpeech())
    expect(result.current.supported).toBe(false)
    expect(result.current.speaking).toBe(false)
  })

  it('is speaking from the start of its reading until the end', () => {
    const fake = installFakeSpeech()
    const { result } = renderHook(() => speech.useSpeech())
    expect(result.current.supported).toBe(true)

    act(() => result.current.speak('wanderlust'))
    expect(result.current.speaking).toBe(true)
    expect(fake.last()!.text).toBe('wanderlust')

    act(() => fake.last()!.onend?.())
    expect(result.current.speaking).toBe(false)
  })

  it('stops counting as speaking when another component starts reading', () => {
    installFakeSpeech()
    const first = renderHook(() => speech.useSpeech())
    const second = renderHook(() => speech.useSpeech())

    act(() => first.result.current.speak('one'))
    act(() => second.result.current.speak('two'))

    expect(first.result.current.speaking).toBe(false)
    expect(second.result.current.speaking).toBe(true)
  })

  it('stops its reading when the component goes away, but not someone else’s', () => {
    const fake = installFakeSpeech()
    const reader = renderHook(() => speech.useSpeech())
    const bystander = renderHook(() => speech.useSpeech())

    act(() => reader.result.current.speak('leaving'))
    fake.synth.cancel.mockClear()
    bystander.unmount()
    expect(fake.synth.cancel).not.toHaveBeenCalled()

    reader.unmount()
    expect(fake.synth.cancel).toHaveBeenCalledOnce()
    expect(speech.isSpeaking()).toBe(false)
  })
})
