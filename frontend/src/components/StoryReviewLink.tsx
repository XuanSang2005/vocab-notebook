import { Link } from 'react-router'
import { AGENT_CONNECTED } from '../api/agent.ts'
import { paths } from '../routes.ts'
import { quietButton } from './styles.ts'

/** The fewest words due for a story review to be offered (the story route's minimum). */
const STORY_MIN_WORDS = 4

interface StoryReviewLinkProps {
  /** How many words are due now (new ones included). The link shows only when enough are. */
  due: number
  className?: string
}

/**
 * "Review with a story": the way to the story review (pages/review/StoryReviewPage), offered
 * beside the usual review where words are due. Nothing when too few words are due for a
 * story, or when Penny, who writes it, is not connected.
 */
export function StoryReviewLink({ due, className = '' }: StoryReviewLinkProps) {
  if (!AGENT_CONNECTED || due < STORY_MIN_WORDS) return null
  return (
    <Link to={paths.reviewStory} className={`${quietButton} min-h-11 ${className}`}>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5 fill-none stroke-current stroke-[1.75]"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5v-13Z" />
        <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5v-13Z" />
      </svg>
      Review with a story
    </Link>
  )
}
