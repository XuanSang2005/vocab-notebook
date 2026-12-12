import type { PointerEvent } from 'react'
import { Mark } from '../motion/Mark.tsx'
import { useScrollProgress } from '../motion/useScrollProgress.ts'
import { NotePaper } from '../../../components/NotePaper.tsx'
import { StartButton } from '../StartButton.tsx'

interface Slip {
  term: string
  meaning: string
  example: string
  tag: string
  /** Pastel paper colour. */
  tone: string
  tilt: string
  /** Where the slip sits around the headline on wide screens. */
  place: string
  /** Pixels the slip shifts with the pointer; bigger feels closer. */
  depth: number
  /** Pixels the slip travels while the hero scrolls away. */
  travel: number
}

const SLIPS: Slip[] = [
  {
    term: 'serendipity',
    meaning: 'A happy accident.',
    example: 'Meeting you was serendipity.',
    tag: 'feelings',
    tone: 'bg-peach',
    tilt: '-rotate-6',
    place: 'left-[3%] top-[17%] xl:left-[7%]',
    depth: 26,
    travel: -160,
  },
  {
    term: 'ephemeral',
    meaning: 'Here, then gone.',
    example: 'Fame is ephemeral.',
    tag: 'books',
    tone: 'bg-lilac',
    tilt: 'rotate-5',
    place: 'right-[3%] top-[15%] xl:right-[8%]',
    depth: 16,
    travel: -60,
  },
  {
    term: 'wanderlust',
    meaning: 'An itch to travel.',
    example: 'Maps feed my wanderlust.',
    tag: 'travel',
    tone: 'bg-mint',
    tilt: 'rotate-3',
    place: 'left-[5%] bottom-[8%] xl:left-[11%]',
    depth: 14,
    travel: -90,
  },
  {
    term: 'mellifluous',
    meaning: 'Sweet to the ear.',
    example: 'Her mellifluous voice.',
    tag: 'music',
    tone: 'bg-butter',
    tilt: '-rotate-3',
    place: 'right-[4%] bottom-[11%] xl:right-[9%]',
    depth: 30,
    travel: -200,
  },
]

const HEADLINE = ['Every', 'word', 'you', 'meet']

interface SlipCardProps {
  slip: Slip
  /** Seconds before the card pops in. */
  delay: number
  className?: string
}

function SlipCard({ slip, delay, className = '' }: SlipCardProps) {
  return (
    <div
      style={{ animationDelay: `${delay}s` }}
      className={`animate-pop rounded-3xl shadow-[0_22px_44px_-22px_rgba(109,92,232,0.45)] ring-1 ring-white/70 ${slip.tilt} ${className}`}
    >
      <NotePaper tone={slip.tone} className="py-4 pr-4 text-left">
        <p className="font-display text-2xl leading-none tracking-tight text-ink">{slip.term}</p>
        <p className="mt-2 text-sm text-ink">{slip.meaning}</p>
        <p className="mt-1.5 font-hand text-xl leading-tight text-grape">{slip.example}</p>
        <p className="mt-3 inline-block rounded-full bg-white/70 px-2.5 py-1 text-xs text-ink-soft">
          #{slip.tag}
        </p>
      </NotePaper>
    </div>
  )
}

export function Hero() {
  const ref = useScrollProgress<HTMLElement>('leaving')

  // The slips lean towards the pointer. Written straight to CSS variables: no re-render.
  const followPointer = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return
    const el = event.currentTarget
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', (((event.clientX - rect.left) / rect.width) * 2 - 1).toFixed(3))
    el.style.setProperty('--my', (((event.clientY - rect.top) / rect.height) * 2 - 1).toFixed(3))
  }

  return (
    <section
      id="top"
      ref={ref}
      onPointerMove={followPointer}
      className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-6 pt-28 pb-20 lg:pt-32 lg:pb-24 short:pt-24 short:pb-10"
    >
      {/* Pastel washes drifting behind dotted notebook paper. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 -left-32 size-[20rem] animate-drift rounded-full bg-peach/80 blur-3xl sm:-top-40 sm:-left-40 sm:size-[38rem]" />
        <div className="absolute -top-24 -right-32 size-[19rem] animate-drift-slow rounded-full bg-lilac/80 blur-3xl sm:-right-48 sm:size-[40rem]" />
        <div className="absolute -bottom-32 left-[4%] size-[18rem] animate-drift-slow rounded-full bg-mint/70 blur-3xl sm:-bottom-56 sm:left-[12%] sm:size-[34rem]" />
        <div className="absolute -right-16 -bottom-28 size-[17rem] animate-drift rounded-full bg-butter/80 blur-3xl sm:right-[6%] sm:-bottom-48 sm:size-[30rem]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle,rgba(50,44,82,0.16)_1px,transparent_1.5px)] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_78%)] bg-[size:26px_26px]" />
        {/* Fade the washes out so the next section starts on clean paper. */}
        <div className="absolute inset-x-0 bottom-0 h-48 bg-linear-to-b from-transparent to-paper" />
      </div>

      {/* Word slips scattered around the headline (wide screens). */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
        {SLIPS.map((slip, i) => (
          <div
            key={slip.term}
            className={`absolute ${slip.place}`}
            style={{ translate: `0 calc(var(--p, 0) * ${slip.travel}px)` }}
          >
            <div
              className="transition-[translate] duration-700 ease-soft"
              style={{
                translate: `calc(var(--mx, 0) * ${slip.depth}px) calc(var(--my, 0) * ${slip.depth}px)`,
              }}
            >
              <div className="animate-bob" style={{ animationDelay: `${i * -1.7}s` }}>
                <SlipCard slip={slip} delay={1.2 + i * 0.14} className="w-56 xl:w-60" />
              </div>
            </div>
          </div>
        ))}
        <p className="absolute top-[43%] left-[9%] -rotate-6 animate-fade-up font-hand text-3xl text-grape [animation-delay:1.9s] xl:left-[13%] short:hidden">
          new word!
          <svg
            viewBox="0 0 60 40"
            className="absolute -top-9 left-14 w-12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 36C10 18 26 8 50 10M40 3l11 7-9 9" />
          </svg>
        </p>
      </div>

      <div className="relative z-10 text-center">
        <h1 className="font-display text-[clamp(3.4rem,min(11vw,17svh),10rem)] leading-[0.92] font-[380] tracking-[-0.04em] text-ink">
          {HEADLINE.map((word, i) => (
            <span key={word}>
              <span className="-mb-[0.3em] inline-block overflow-hidden pb-[0.3em] align-bottom">
                <span
                  className="inline-block animate-rise"
                  style={{ animationDelay: `${120 + i * 90}ms` }}
                >
                  {word}
                </span>
              </span>
              {i === 1 ? <br /> : ' '}
            </span>
          ))}
          <br />
          <span className="-mb-[0.3em] inline-block overflow-hidden px-[0.14em] pb-[0.3em] align-bottom">
            <em
              className="inline-block animate-rise text-grape"
              style={{ animationDelay: '560ms' }}
            >
              <Mark ink="sunset" delay={1250}>
                kept.
              </Mark>
            </em>
          </span>
        </h1>

        <p className="mx-auto mt-8 max-w-sm animate-fade-up text-lg text-ink-soft [animation-delay:1s] sm:max-w-md sm:text-xl short:mt-5">
          A tiny notebook for new words: what they mean, how you’d use them.
        </p>

        <div className="mt-9 flex animate-fade-up flex-wrap items-center justify-center gap-x-6 gap-y-4 [animation-delay:1.15s] short:mt-6">
          <StartButton>Start your notebook</StartButton>
          <a
            href="#how"
            className="rounded-sm text-lg text-ink underline decoration-ink/30 decoration-2 underline-offset-[6px] transition-colors hover:decoration-grape"
          >
            See how it works
          </a>
        </div>
      </div>

      {/* The same slips, fanned under the buttons (narrow screens). */}
      <div aria-hidden className="relative z-10 mt-14 flex justify-center lg:hidden">
        <SlipCard slip={SLIPS[0]!} delay={1.3} className="w-44 translate-x-3 sm:w-56" />
        <SlipCard slip={SLIPS[1]!} delay={1.45} className="mt-8 w-44 -translate-x-3 sm:w-56" />
      </div>

      <a
        href="#how"
        aria-label="Scroll to how it works"
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 animate-fade-up text-ink-soft [animation-delay:2s] lg:block short:hidden"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-6 animate-nudge"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 4v15M6 13l6 6 6-6" />
        </svg>
      </a>
    </section>
  )
}
