import { Reveal } from '../motion/Reveal.tsx'
import { useScrollProgress } from '../motion/useScrollProgress.ts'
import { StartButton } from '../StartButton.tsx'
import { Wordmark } from '../../../components/Wordmark.tsx'

export function FinalCall() {
  const ref = useScrollProgress<HTMLElement>('passing')

  return (
    <section ref={ref} className="px-3 pt-8 sm:px-6">
      {/* One big blank notebook page, waiting for a word. It grows as it scrolls into view. */}
      <div
        className="relative isolate overflow-hidden rounded-[2.5rem] py-[clamp(4.5rem,13svh,10rem)] pr-6 pl-16 sm:pl-28 lg:rounded-[3.5rem] lg:pl-44"
        style={{ scale: 'calc(0.88 + min(var(--p, 1) * 2.2, 1) * 0.12)' }}
      >
        <div
          aria-hidden
          className="absolute inset-y-0 left-0 -z-10 w-[240%] animate-sheen bg-[linear-gradient(100deg,var(--color-peach),var(--color-rose),var(--color-lilac),var(--color-sky),var(--color-mint),var(--color-butter))]"
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(circle,rgba(109,92,232,0.2)_1.2px,transparent_1.8px)] bg-[size:28px_28px]"
        />
        <div
          aria-hidden
          className="absolute inset-y-0 left-11 w-px bg-white sm:left-20 lg:left-32"
        />
        <div
          aria-hidden
          className="absolute inset-y-0 left-3.5 flex flex-col justify-around py-14 sm:left-7 lg:left-12"
        >
          {[0, 1, 2].map((hole) => (
            <span
              key={hole}
              className="size-4 rounded-full bg-paper shadow-[inset_0_2px_3px_rgba(50,44,82,0.25)] sm:size-5 lg:size-7"
            />
          ))}
        </div>

        <Reveal>
          <h2 className="max-w-[11ch] font-display text-[clamp(3rem,min(9.5vw,15svh),8.5rem)] leading-[0.95] font-[380] tracking-[-0.04em]">
            Your <em className="mr-[0.07em] text-grape">next word</em> is waiting.
            <span
              aria-hidden
              className="ml-[0.08em] inline-block h-[0.78em] w-[0.05em] translate-y-[0.08em] animate-caret bg-grape"
            />
          </h2>
        </Reveal>
        <Reveal
          delay={150}
          className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4 lg:mt-12 short:mt-6"
        >
          <StartButton>Start your notebook</StartButton>
          <p className="-rotate-2 font-hand text-2xl text-ink sm:text-3xl">begin with just one</p>
        </Reveal>
      </div>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-3 py-7 text-sm text-ink-soft">
        <Wordmark className="text-lg" />
        <p>© 2026 Vocab Notebook</p>
      </footer>
    </section>
  )
}
