import { progressApi } from '../../api/progress.ts'
import { useLoad } from '../../api/useLoad.ts'
import { GoalRing } from '../../components/GoalRing.tsx'
import { countLabel } from '../../components/word-list/filters.ts'
import { daysLabel } from '../../types/progress.ts'

/**
 * One line under the result of a review: where today stands against the daily goal, and the
 * streak. Loads GET /api/progress when it appears, so draw it only once the answers are
 * saved. Shows nothing while it loads or when the load fails: the result matters more.
 */
export function GoalNote() {
  const { data } = useLoad('progress-after-review', () => progressApi.get())
  if (!data) return null

  const { goal, reviewedToday, todayDone, streak } = data
  const streakText = streak > 0 ? ` ${daysLabel(streak)} in a row.` : ''

  return (
    <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 ring-1 ring-ink/10">
      <GoalRing done={reviewedToday} goal={goal} size="sm" />
      <p className="text-sm text-ink/80">
        {todayDone
          ? `Daily goal reached: ${countLabel(reviewedToday)} today.`
          : `${reviewedToday} of ${countLabel(goal)} today, ${goal - reviewedToday} to go.`}
        {streakText}
      </p>
    </div>
  )
}
