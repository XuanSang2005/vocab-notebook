import { rightText, wrongText } from './card.ts'

interface ChoiceProps {
  children: string
  /** True for the right answer. Shown only once the question is answered. */
  isAnswer: boolean
  /** True for the answer the user picked. */
  picked: boolean
  /** True once any answer has been picked: nothing can be picked after that. */
  answered: boolean
  onPick: () => void
  /** Centre the text, for one-word answers such as True and False. */
  centred?: boolean
}

/**
 * One answer to pick. After the question is answered the right one turns green and a wrong
 * pick turns red, each with a mark and a few words, so colour is not the only sign.
 */
export function Choice({
  children,
  isAnswer,
  picked,
  answered,
  onPick,
  centred = false,
}: ChoiceProps) {
  const wrongPick = picked && !isAnswer
  const look = !answered
    ? 'bg-white ring-1 ring-ink/10 hover:-translate-y-0.5 hover:ring-grape/50'
    : isAnswer
      ? `bg-[#e3f6ea] ring-2 ring-[#1d7a50] ${rightText}`
      : wrongPick
        ? `bg-[#fde3e3] ring-2 ring-[#b3261e] ${wrongText}`
        : 'bg-white/60 text-ink/60 ring-1 ring-ink/10'

  return (
    <button
      type="button"
      disabled={answered}
      onClick={onPick}
      className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-3 transition-[translate,box-shadow,background-color] duration-200 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:cursor-default ${centred ? 'justify-center font-medium' : 'text-left'} ${look}`}
    >
      <span className="min-w-0 wrap-anywhere whitespace-pre-line">{children}</span>
      {answered && isAnswer && (
        <>
          <span aria-hidden className={centred ? '' : 'ml-auto'}>
            ✓
          </span>
          <span className="sr-only"> (right answer)</span>
        </>
      )}
      {wrongPick && (
        <>
          <span aria-hidden className={centred ? '' : 'ml-auto'}>
            ✕
          </span>
          <span className="sr-only"> (your answer)</span>
        </>
      )}
    </button>
  )
}
