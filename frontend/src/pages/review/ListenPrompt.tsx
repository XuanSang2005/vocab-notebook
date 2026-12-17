import { useEffect, useState } from 'react'
import { SLOW_RATE } from '../../components/SpeakButton.tsx'
import { cancelSpeech, useSpeech } from '../../hooks/useSpeech.ts'
import { promptStyle } from './card.ts'

/**
 * The prompt of a `listen-type` question: the term is read aloud once when the card appears,
 * and again on request, at normal speed or slowly. The term itself is never written here, not
 * even in a label: the answer shows it once the question is answered. Leaving the card stops
 * the reading.
 */
export function ListenPrompt({ term }: { term: string }) {
  const { speaking, speak } = useSpeech()
  const [rate, setRate] = useState(1)

  useEffect(() => {
    speak(term)
    return () => cancelSpeech()
  }, [term, speak])

  function play(nextRate: number) {
    setRate(nextRate)
    speak(term, { rate: nextRate })
  }

  const playingNormal = speaking && rate !== SLOW_RATE
  const playingSlow = speaking && rate === SLOW_RATE
  const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape'

  return (
    <>
      <h2 className={promptStyle}>What word do you hear?</h2>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => play(1)}
          data-speaking={playingNormal || undefined}
          className={`inline-flex min-h-16 items-center gap-3 rounded-full py-3 pr-6 pl-4 text-lg font-medium transition-[background-color,box-shadow,translate] duration-200 ease-soft hover:-translate-y-0.5 ${ring} ${playingNormal ? 'bg-grape text-white shadow-[0_12px_24px_-12px_rgba(109,92,232,0.7)]' : 'bg-white text-grape ring-1 ring-grape/30 hover:ring-grape/60'}`}
        >
          <ListenIcon playing={playingNormal} />
          Play the word
        </button>
        <button
          type="button"
          onClick={() => play(SLOW_RATE)}
          data-speaking={playingSlow || undefined}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-[background-color,box-shadow] duration-200 ease-soft ${ring} ${playingSlow ? 'bg-lilac text-grape ring-1 ring-grape/25' : 'bg-white text-ink-soft ring-1 ring-ink/10 hover:text-grape hover:ring-grape/50'}`}
        >
          Play slowly
        </button>
      </div>
    </>
  )
}

/** A speaker with two sound waves, which pulse while the word is read. */
function ListenIcon({ playing }: { playing: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-8 fill-none stroke-current stroke-[1.75]"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" className="fill-current/15" />
      <g className={playing ? 'animate-pulse motion-reduce:animate-none' : undefined}>
        <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
        <path d="M18.2 6.6a7.6 7.6 0 0 1 0 10.8" />
      </g>
    </svg>
  )
}
