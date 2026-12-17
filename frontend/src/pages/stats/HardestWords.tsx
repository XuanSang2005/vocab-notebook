import { Link } from 'react-router'
import { paths } from '../../routes.ts'
import type { HardWord } from '../../types/progress.ts'
import { troubleOf } from './stats.ts'

/** The words that gave the most trouble, hardest first, each a link to its page. */
export function HardestWords({ words }: { words: HardWord[] }) {
  return (
    <ol className="-my-1 flex flex-col divide-y divide-ink/5">
      {words.map((word, index) => (
        <li key={word.id}>
          <Link
            to={paths.word(word.id)}
            className="group -mx-3 grid min-h-11 grid-cols-[2rem_1fr] items-center gap-x-3 rounded-2xl px-3 py-2.5 transition-colors duration-200 hover:bg-lilac/40 focus-visible:outline-2 focus-visible:outline-grape sm:grid-cols-[2rem_1fr_auto]"
          >
            <span aria-hidden className="font-hand text-2xl leading-none text-violet">
              {index + 1}
            </span>
            <span className="min-w-0">
              <span className="block font-medium wrap-anywhere group-hover:text-grape">
                {word.term}
              </span>
              <span className="block truncate text-sm text-ink-soft">{word.meaning}</span>
            </span>
            <span className="col-start-2 mt-1.5 justify-self-start rounded-full bg-rose/70 px-2.5 py-1 text-xs text-blush-deep sm:col-start-auto sm:mt-0 sm:justify-self-end sm:whitespace-nowrap">
              {troubleOf(word)}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
