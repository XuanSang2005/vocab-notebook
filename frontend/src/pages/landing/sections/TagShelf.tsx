import { useState } from 'react'
import { flushSync } from 'react-dom'
import { Reveal } from '../motion/Reveal.tsx'
import { NotePaper } from '../../../components/NotePaper.tsx'

type Tag = 'travel' | 'books' | 'feelings' | 'work'

const TAGS: Tag[] = ['travel', 'books', 'feelings', 'work']

const TONES: Record<Tag, string> = {
  travel: 'bg-sky',
  books: 'bg-butter',
  feelings: 'bg-rose',
  work: 'bg-mint',
}

const WORDS: { term: string; meaning: string; example: string; tag: Tag }[] = [
  {
    term: 'wanderlust',
    meaning: 'A strong urge to travel.',
    example: 'My wanderlust never rests.',
    tag: 'travel',
  },
  {
    term: 'cliffhanger',
    meaning: 'An ending that leaves you hanging.',
    example: 'Not another cliffhanger!',
    tag: 'books',
  },
  {
    term: 'giddy',
    meaning: 'Dizzy with happiness.',
    example: 'Giddy after the good news.',
    tag: 'feelings',
  },
  {
    term: 'delegate',
    meaning: 'To hand a task to someone else.',
    example: 'Delegate it, then let go.',
    tag: 'work',
  },
  {
    term: 'nostalgia',
    meaning: 'A warm ache for the past.',
    example: 'This song is pure nostalgia.',
    tag: 'feelings',
  },
  {
    term: 'layover',
    meaning: 'A short stop between flights.',
    example: 'A six-hour layover in Doha.',
    tag: 'travel',
  },
  {
    term: 'deadline',
    meaning: 'When something must be done.',
    example: 'The deadline is Friday.',
    tag: 'work',
  },
  {
    term: 'prose',
    meaning: 'Plain writing, not poetry.',
    example: 'Her prose reads like music.',
    tag: 'books',
  },
]

export function TagShelf() {
  const [active, setActive] = useState<Tag | null>(null)

  // Cards with the chosen tag move to the front. Where the browser can, it animates the shuffle.
  const choose = (tag: Tag | null) => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!calm && 'startViewTransition' in document) {
      document.startViewTransition(() => flushSync(() => setActive(tag)))
    } else {
      setActive(tag)
    }
  }

  const ordered = active
    ? [...WORDS.filter((w) => w.tag === active), ...WORDS.filter((w) => w.tag !== active)]
    : WORDS

  const chip = (selected: boolean) =>
    `rounded-full px-4 py-2 text-base transition-[background-color,color,box-shadow] duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape sm:px-5 sm:text-lg ${
      selected
        ? 'bg-grape text-white shadow-[0_10px_24px_-10px_rgba(109,92,232,0.7)]'
        : 'bg-white text-ink ring-1 ring-ink/10 hover:ring-grape/50'
    }`

  return (
    <section id="tags" className="relative scroll-mt-10 px-4 py-20 sm:px-6 lg:py-28">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_38%_at_85%_30%,var(--color-sky),transparent_70%),radial-gradient(40%_38%_at_10%_70%,var(--color-rose),transparent_70%)] opacity-70"
      />

      <div className="relative mx-auto max-w-6xl">
        <Reveal className="text-center">
          <h2 className="font-display text-[clamp(2.75rem,7vw,6rem)] leading-none font-[380] tracking-[-0.035em]">
            Find it in a blink.
          </h2>
          <p className="mt-4 -rotate-2 font-hand text-3xl text-grape">pick a tag ↓</p>
        </Reveal>

        <Reveal delay={120} className="mt-5 flex flex-wrap justify-center gap-2 sm:gap-3">
          <button
            type="button"
            aria-pressed={active === null}
            onClick={() => choose(null)}
            className={chip(active === null)}
          >
            All words
          </button>
          {TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={active === tag}
              onClick={() => choose(tag)}
              className={chip(active === tag)}
            >
              #{tag}
            </button>
          ))}
        </Reveal>

        <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:mt-14 lg:grid-cols-4">
          {ordered.map((word, i) => {
            const dimmed = active !== null && word.tag !== active
            return (
              <li key={word.term} style={{ viewTransitionName: `shelf-${word.term}` }}>
                <Reveal delay={i * 50} className="h-full">
                  <article
                    aria-hidden={dimmed}
                    className={`h-full rounded-3xl transition-[opacity,scale,translate,rotate,box-shadow,filter] duration-500 ease-soft ${
                      dimmed
                        ? 'scale-95 opacity-30 saturate-50'
                        : 'shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] hover:-translate-y-1.5 hover:-rotate-1'
                    }`}
                  >
                    <NotePaper
                      tone={TONES[word.tag]}
                      className="h-full py-4 pr-3 *:flex *:h-full *:flex-col sm:py-5 sm:pr-5"
                    >
                      <h3 className="font-display text-[1.35rem] leading-none tracking-tight sm:text-[1.75rem]">
                        {word.term}
                      </h3>
                      <p className="mt-2.5 text-sm leading-snug sm:text-base">{word.meaning}</p>
                      <p className="mt-1.5 font-hand text-xl leading-[1.1] text-grape sm:text-2xl">
                        {word.example}
                      </p>
                      <p className="mt-auto self-start pt-3 text-ink-soft">
                        <span className="inline-block rounded-full bg-white/70 px-2.5 py-1 text-xs sm:text-sm">
                          #{word.tag}
                        </span>
                      </p>
                    </NotePaper>
                  </article>
                </Reveal>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
