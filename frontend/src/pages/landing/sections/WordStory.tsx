import { useState } from 'react'
import { Mark } from '../motion/Mark.tsx'
import { useMediaQuery } from '../motion/useMediaQuery.ts'
import { useScrollProgress } from '../motion/useScrollProgress.ts'
import { NotePaper } from '../../../components/NotePaper.tsx'

/**
 * The four beats of noting a word. `from` and `to` are the share of the scroll each one owns;
 * what is left after the last beat holds the finished page on screen.
 */
const STEPS = [
  {
    verb: 'Catch',
    line: 'Met a new word? Write it down.',
    accent: 'text-coral-deep',
    from: 0,
    to: 0.2,
  },
  {
    verb: 'Define',
    line: 'In words that make sense to you.',
    accent: 'text-blush-deep',
    from: 0.2,
    to: 0.42,
  },
  {
    verb: 'Use',
    line: 'One sentence makes it stick.',
    accent: 'text-leaf-deep',
    from: 0.42,
    to: 0.64,
  },
  {
    verb: 'Tag',
    line: 'So it’s easy to find again.',
    accent: 'text-violet-deep',
    from: 0.64,
    to: 0.84,
  },
]

/** One soft wash of colour per step, cross-faded behind the page. */
const WASHES = [
  'radial-gradient(55% 60% at 72% 45%, var(--color-peach), transparent 72%), radial-gradient(38% 38% at 12% 70%, var(--color-rose), transparent 70%)',
  'radial-gradient(55% 60% at 72% 45%, var(--color-butter), transparent 72%), radial-gradient(38% 38% at 12% 70%, var(--color-rose), transparent 70%)',
  'radial-gradient(55% 60% at 72% 45%, var(--color-mint), transparent 72%), radial-gradient(38% 38% at 12% 70%, var(--color-sky), transparent 70%)',
  'radial-gradient(55% 60% at 72% 45%, var(--color-lilac), transparent 72%), radial-gradient(38% 38% at 12% 70%, var(--color-sky), transparent 70%)',
]

const TERM = 'petrichor'
const MEANING = 'The smell of rain on dry earth.'
const EXAMPLE = 'The whole street smelled of petrichor.'
const TAGS = [
  { name: 'nature', tone: 'bg-mint', at: 0.66 },
  { name: 'weather', tone: 'bg-sky', at: 0.71 },
  { name: 'favourites', tone: 'bg-butter', at: 0.76 },
]
const KEPT_AT = 0.82

/** The scene pins only when the screen is tall enough to hold it and motion is welcome. */
const CAN_PIN = '(min-height: 560px) and (prefers-reduced-motion: no-preference)'

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
/** Where `p` sits between `from` and `to`, as 0 to 1. */
const span = (p: number, from: number, to: number) => clamp01((p - from) / (to - from))

interface TypedProps {
  text: string
  /** 0 to 1: how much of the text has been written. */
  amount: number
  caret: boolean
  /** Shown faintly until writing starts, like an empty field. */
  hint: string
}

/** Text that is written out as `amount` grows. Keeps its full size from the start. */
function Typed({ text, amount, caret, hint }: TypedProps) {
  const count = Math.round(clamp01(amount) * text.length)
  return (
    <span className="relative block">
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        <Hint show={count === 0}>{hint}</Hint>
        {text.slice(0, count)}
        {caret && <Caret />}
        <span className="opacity-0">{text.slice(count)}</span>
      </span>
    </span>
  )
}

function Hint({ show, children }: { show: boolean; children: string }) {
  return (
    <span
      className={`absolute top-0 left-0 whitespace-nowrap text-ink-soft/45 transition-opacity duration-300 ${show ? 'opacity-100' : 'opacity-0'}`}
    >
      {children}
    </span>
  )
}

function Caret() {
  return (
    <span className="inline-block w-0">
      <span className="inline-block h-[0.85em] w-[2px] translate-y-[0.1em] animate-caret bg-grape" />
    </span>
  )
}

export function WordStory() {
  const pinned = useMediaQuery(CAN_PIN)
  const [scrolled, setScrolled] = useState(0)
  // Rounded so the page re-renders a few hundred times across the scroll, not on every pixel.
  const ref = useScrollProgress<HTMLElement>('pinned', (value) =>
    setScrolled(Math.round(value * 400) / 400),
  )
  // Not pinned: skip the writing and show the finished page.
  const p = pinned ? scrolled : 1
  const step = STEPS.findLastIndex((s) => p >= s.from)

  const exampleCount = Math.round(span(p, 0.44, 0.59) * EXAMPLE.length)
  const termStart = EXAMPLE.indexOf(TERM)
  const termEnd = termStart + TERM.length
  const exampleShown = EXAMPLE.slice(0, exampleCount)

  return (
    <section
      id="how"
      ref={ref}
      className={`relative ${pinned ? 'h-[360svh]' : 'scroll-mt-20 py-20'}`}
    >
      <div
        className={`flex items-center ${pinned ? 'sticky top-0 h-svh overflow-hidden' : 'relative'}`}
      >
        {WASHES.map((wash, i) => (
          <div
            key={wash}
            aria-hidden
            className={`absolute inset-0 transition-opacity duration-1000 ${i === step ? 'opacity-100' : 'opacity-0'}`}
            style={{ backgroundImage: wash }}
          />
        ))}

        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-5 px-6 pt-16 md:grid-cols-[1fr_1.05fr] md:gap-10 md:pt-0 lg:gap-16 lg:px-10 2xl:max-w-7xl">
          <div>
            <h2 className="font-hand text-xl text-grape md:text-2xl lg:text-3xl">how it works</h2>

            {pinned ? (
              <ol className="relative mt-1 h-[5.5rem] md:h-[9.5rem] lg:mt-3 lg:h-[13.5rem]">
                {STEPS.map((s, i) => (
                  <li
                    key={s.verb}
                    className={`absolute inset-0 transition-[opacity,translate] duration-500 ease-soft ${
                      i === step
                        ? 'translate-y-0 opacity-100'
                        : `${i < step ? '-translate-y-8' : 'translate-y-8'} opacity-0`
                    }`}
                  >
                    <p className="font-display text-[clamp(3rem,9vw,8.5rem)] leading-none font-[380] tracking-[-0.04em]">
                      {s.verb} <em className={s.accent}>it.</em>
                    </p>
                    <p className="mt-1.5 text-base text-ink-soft md:mt-3 md:text-lg lg:mt-5 lg:text-2xl">
                      {s.line}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <ol className="mt-3 space-y-4">
                {STEPS.map((s) => (
                  <li key={s.verb}>
                    <p className="font-display text-4xl leading-none font-[380] tracking-[-0.03em]">
                      {s.verb} <em className={s.accent}>it.</em>
                    </p>
                    <p className="mt-1 text-base text-ink-soft">{s.line}</p>
                  </li>
                ))}
              </ol>
            )}

            {pinned && (
              <div aria-hidden className="mt-4 flex items-center gap-2 md:mt-8 lg:mt-10">
                {STEPS.map((s) => (
                  <span key={s.verb} className="h-1.5 w-10 overflow-hidden rounded-full bg-ink/10">
                    <span
                      className="block h-full origin-left rounded-full bg-grape"
                      style={{ scale: `${span(p, s.from, s.to)} 1` }}
                    />
                  </span>
                ))}
                <span className="ml-2 text-sm text-ink-soft tabular-nums">
                  0{step + 1} <span className="opacity-60">/ 04</span>
                </span>
              </div>
            )}
          </div>

          {/* The notebook page being written as you scroll. */}
          <div
            className="relative mx-auto w-full max-w-[27rem] xl:max-w-[30rem] 2xl:max-w-[38rem]"
            style={{ rotate: `${(2.5 - p * 5).toFixed(2)}deg` }}
          >
            <div
              aria-hidden
              className="absolute inset-0 translate-x-3 translate-y-3 rotate-3 rounded-[2rem] bg-white/55 ring-1 ring-white"
            />
            <NotePaper
              size="page"
              className="pt-9 pr-5 pb-6 shadow-[0_50px_90px_-50px_rgba(109,92,232,0.55)] ring-1 ring-ink/5 md:pt-11 md:pr-7 md:pb-9"
            >
              <p className="absolute -top-6 right-0 font-hand text-lg text-ink-soft md:-top-7 md:text-xl">
                12 Dec
              </p>

              <p className="font-display text-[2.75rem] leading-none tracking-[-0.03em] md:text-6xl lg:text-7xl 2xl:text-8xl">
                <Typed
                  text={TERM}
                  amount={span(p, 0.02, 0.14)}
                  caret={p < STEPS[1]!.from}
                  hint="new word"
                />
              </p>

              <p className="mt-3 text-[1.05rem] leading-snug md:mt-6 md:text-xl 2xl:text-[1.6rem]">
                <Typed
                  text={MEANING}
                  amount={span(p, 0.22, 0.37)}
                  caret={p >= STEPS[1]!.from && p < STEPS[2]!.from}
                  hint="what it means"
                />
              </p>

              <p className="relative mt-3 font-hand text-2xl leading-tight text-grape md:mt-5 md:text-[2rem] 2xl:text-[2.5rem]">
                <span className="sr-only">{EXAMPLE}</span>
                <span aria-hidden>
                  <Hint show={exampleCount === 0}>a sentence with it</Hint>
                  {exampleShown.slice(0, termStart)}
                  <Mark ink="butter" delay={0} drawn={exampleCount >= termEnd}>
                    {exampleShown.slice(termStart, termEnd)}
                  </Mark>
                  {exampleShown.slice(termEnd)}
                  {p >= STEPS[2]!.from && p < STEPS[3]!.from && <Caret />}
                  <span className="opacity-0">{EXAMPLE.slice(exampleCount)}</span>
                </span>
              </p>

              <div className="relative mt-4 md:mt-6">
                <span
                  aria-hidden
                  className={`absolute top-0 left-0 rounded-full border border-dashed border-ink/25 px-3 py-1 text-sm text-ink-soft/60 transition-opacity duration-300 ${
                    p >= TAGS[0]!.at ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  #tags
                </span>
                <ul className="flex flex-wrap gap-2 pr-24">
                  {TAGS.map((tag) => (
                    <li
                      key={tag.name}
                      className={`rounded-full border border-transparent px-3 py-1 text-sm transition-[opacity,scale] duration-500 ease-spring ${tag.tone} ${
                        p >= tag.at ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                      }`}
                    >
                      #{tag.name}
                    </li>
                  ))}
                </ul>
              </div>

              <p
                aria-hidden
                className={`absolute right-0 bottom-0 -rotate-12 rounded-full border-2 border-grape px-3 py-0.5 font-hand text-2xl text-grape transition-[opacity,scale] duration-500 ease-spring ${
                  p >= KEPT_AT ? 'scale-100 opacity-100' : 'scale-150 opacity-0'
                }`}
              >
                kept ✓
              </p>
            </NotePaper>
          </div>
        </div>
      </div>
    </section>
  )
}
