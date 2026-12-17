import { Link } from 'react-router'
import { AGENT_CONNECTED } from '../api/agent.ts'
import { paths } from '../routes.ts'
import { quietButton } from './styles.ts'

/** The fewest words due for a talk to be offered (the talk route's minimum). */
const TALK_MIN_WORDS = 4

interface TalkReviewLinkProps {
  /** How many words are due now (new ones included). The link shows only when enough are. */
  due: number
  className?: string
}

/**
 * "Talk with Penny": the way to the talk review (pages/review/TalkReviewPage), offered beside
 * the usual review and the story where words are due. Nothing when too few words are due for
 * a talk, or when Penny, who asks the questions, is not connected.
 */
export function TalkReviewLink({ due, className = '' }: TalkReviewLinkProps) {
  if (!AGENT_CONNECTED || due < TALK_MIN_WORDS) return null
  return (
    <Link to={paths.reviewTalk} className={`${quietButton} min-h-11 ${className}`}>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5 fill-none stroke-current stroke-[1.75]"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
        <path d="M8.5 9h7M8.5 12h4.5" />
      </svg>
      Talk with Penny
    </Link>
  )
}
