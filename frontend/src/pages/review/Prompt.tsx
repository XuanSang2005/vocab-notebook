import { promptStyle } from './card.ts'
import { keyWordsOf } from './focus.ts'
import { ListenPrompt } from './ListenPrompt.tsx'
import type { Question } from './quiz.ts'

/**
 * What the question shows: the term, a meaning, the example with a gap, mixed-up letters, or
 * buttons that read the term aloud.
 */
export function Prompt({ question }: { question: Question }) {
  const { word } = question

  switch (question.kind) {
    case 'choose-meaning':
      return <h2 className={promptStyle}>{word.term}</h2>

    case 'true-false':
      return (
        <>
          <h2 className={promptStyle}>{word.term}</h2>
          <p className="mt-3 text-sm text-ink/70">means</p>
          <p className="mt-0.5 text-lg leading-snug wrap-anywhere whitespace-pre-line md:text-xl">
            {question.shown.meaning}
          </p>
        </>
      )

    case 'fill-blank':
      return (
        <>
          <h2 className={promptStyle}>
            {question.parts.map((part, index) => (
              // The parts never change order, so their place is a safe key.
              <span key={index}>
                {index > 0 && (
                  <span className="mx-1 inline-block w-20 border-b-2 border-current align-baseline">
                    <span className="sr-only">blank</span>
                  </span>
                )}
                {part}
              </span>
            ))}
          </h2>
          <p className="mt-4 wrap-anywhere whitespace-pre-line text-ink/80">
            <span className="text-sm text-ink/70">Meaning: </span>
            {word.meaning}
          </p>
        </>
      )

    case 'unscramble':
      return (
        <>
          <h2 className={promptStyle}>{word.meaning}</h2>
          <p className="sr-only">Letters: {[...question.letters].join(' ')}</p>
          <div aria-hidden className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
            {question.letters.split(' ').map((token, tokenIndex) => (
              <span key={tokenIndex} className="flex flex-wrap gap-1.5">
                {[...token].map((letter, letterIndex) => (
                  <span
                    key={letterIndex}
                    className="flex size-9 items-center justify-center rounded-xl bg-white text-lg font-medium shadow-[0_2px_0_rgba(50,44,82,0.12)] ring-1 ring-ink/10"
                  >
                    {letter}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </>
      )

    case 'listen-type':
      return <ListenPrompt term={word.term} />

    case 'context-blank':
      return (
        <>
          <h2 className={promptStyle}>
            {question.parts.map((part, index) => (
              // The parts never change order, so their place is a safe key.
              <span key={index}>
                {index > 0 && (
                  <span className="mx-1 inline-block w-20 border-b-2 border-current align-baseline">
                    <span className="sr-only">gap</span>
                  </span>
                )}
                {part}
              </span>
            ))}
          </h2>
        </>
      )

    case 'pick-usage':
      return (
        <>
          <h2 className={promptStyle}>{word.term}</h2>
          <p className="mt-3 text-ink/80">Which sentence uses it the way a native speaker would?</p>
        </>
      )

    case 'type-term': {
      const split = keyWordsOf(word)
      if (!split) return <h2 className={promptStyle}>{word.meaning}</h2>
      // A phrase with key words: its meaning, and the phrase with only the key words left out.
      return (
        <>
          <h2 className={promptStyle}>{word.meaning}</h2>
          <p className="mt-4 text-xl leading-snug wrap-anywhere md:text-2xl">
            {split.before}
            <span className="mx-1 inline-block w-16 border-b-2 border-current align-baseline">
              <span className="sr-only">gap</span>
            </span>
            {split.after}
          </p>
        </>
      )
    }

    default:
      return <h2 className={promptStyle}>{word.meaning}</h2>
  }
}
