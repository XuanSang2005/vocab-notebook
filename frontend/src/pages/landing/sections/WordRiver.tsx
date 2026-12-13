import { Mark } from '../motion/Mark.tsx'
import { Reveal } from '../motion/Reveal.tsx'
import { useScrollProgress } from '../motion/useScrollProgress.ts'

interface RiverWord {
  word: string
  color: string
  /** Handwritten note on where the word was found. */
  from?: string
}

const UPSTREAM: RiverWord[] = [
  { word: 'serendipity', color: 'text-coral', from: 'from a novel' },
  { word: 'luminous', color: 'text-violet' },
  { word: 'wanderlust', color: 'text-leaf', from: 'from a postcard' },
  { word: 'halcyon', color: 'text-azure' },
  { word: 'whimsical', color: 'text-blush', from: 'from a film' },
  { word: 'solitude', color: 'text-honey' },
]

const DOWNSTREAM: RiverWord[] = [
  { word: 'eloquent', color: 'text-azure' },
  { word: 'resilient', color: 'text-blush', from: 'from a meeting' },
  { word: 'ephemeral', color: 'text-honey' },
  { word: 'mellifluous', color: 'text-leaf', from: 'from a song' },
  { word: 'nostalgia', color: 'text-violet' },
  { word: 'petrichor', color: 'text-coral', from: 'from a stranger' },
]

function Row({ words, translate }: { words: RiverWord[]; translate: string }) {
  return (
    <div
      className="flex w-max items-center gap-[4vw] pt-8 will-change-[translate]"
      style={{ translate }}
    >
      {words.map((item, i) => (
        <span key={item.word} className="flex items-center gap-[4vw]">
          <span
            className={`relative font-display text-[clamp(4rem,11.5vw,10.5rem)] leading-none font-[360] tracking-[-0.04em] ${item.color} ${i % 2 ? 'italic' : ''}`}
          >
            {item.word}
            {item.from && (
              <span className="absolute -top-[0.9em] left-[18%] -rotate-6 font-hand text-[clamp(1.25rem,2.2vw,2rem)] tracking-normal whitespace-nowrap text-ink-soft not-italic">
                {item.from}
              </span>
            )}
          </span>
          {/* A middle dot, as dictionaries use between syllables. */}
          <span className="size-[clamp(0.5rem,1vw,0.9rem)] rounded-full bg-ink/20" />
        </span>
      ))}
    </div>
  )
}

export function WordRiver() {
  const ref = useScrollProgress<HTMLElement>('passing')

  return (
    <section ref={ref} className="relative overflow-hidden pt-24 pb-10 lg:pt-40 lg:pb-16">
      <Reveal className="px-6 text-center">
        <h2 className="mx-auto max-w-4xl font-display text-[clamp(2.75rem,7vw,6rem)] leading-none font-[380] tracking-[-0.035em]">
          Words find you <Mark ink="mint">everywhere.</Mark>
        </h2>
      </Reveal>

      {/* Two rows that slide against each other as the page scrolls. */}
      <div aria-hidden className="mt-14 space-y-2 lg:mt-20 lg:space-y-4">
        <Row words={UPSTREAM} translate="calc(2vw - var(--p, 0) * 38%) 0" />
        <Row words={DOWNSTREAM} translate="calc(-44% + var(--p, 0) * 38%) 0" />
      </div>

      <Reveal className="mt-12 px-6 text-center lg:mt-16">
        <p className="text-xl text-ink-soft sm:text-2xl">Keep them all in one place.</p>
      </Reveal>
    </section>
  )
}
