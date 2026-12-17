import type * as Api from '@inkling/shared'
import type { Json } from '@inkling/shared'
import type { ConfusablePair } from './reviews/confusions.service'
import type {
  LibraryCopyReport,
  LibraryListing,
  LibraryTopicWithWords,
} from './library/library.types'
import type {
  DueItem,
  MasteryMap,
  MissedWord,
  ReviewResult,
  ReviewSummary,
} from './reviews/reviews.types'
import type { Topic } from './topics/topic.entity'
import type { Word } from './words/word.entity'

/**
 * The frontend reads the API's answers with the types of @inkling/shared. The server builds
 * them from entities and `Date`s, so here each answer, as JSON.stringify sends it, is checked
 * against the shared type. The checks are made by the type checker (`npm run typecheck`): a
 * field renamed or retyped on one side only fails there, before anything runs.
 */
describe('the API answers match the shared types', () => {
  it('words and topics, sent as the entities are', () => {
    expectTypeOf<Json<Word>>().toExtend<Api.Word>()
    expectTypeOf<Json<Topic>>().toExtend<Api.Topic>()
  })

  it('the reviews API', () => {
    expectTypeOf<Json<DueItem>>().toExtend<Api.DueItem>()
    expectTypeOf<Json<ReviewSummary>>().toExtend<Api.ReviewSummary>()
    expectTypeOf<Json<ReviewResult>>().toExtend<Api.ReviewResult>()
    expectTypeOf<Json<MasteryMap>>().toExtend<Api.MasteryMap>()
    expectTypeOf<Json<MissedWord>>().toExtend<Api.MissedWord>()
    expectTypeOf<Json<ConfusablePair>>().toExtend<Api.ConfusablePair>()
  })

  it('the library', () => {
    expectTypeOf<Json<LibraryListing>>().toExtend<Api.LibraryListing>()
    expectTypeOf<Json<LibraryTopicWithWords>>().toExtend<Api.LibraryTopicWithWords>()
    expectTypeOf<Json<LibraryCopyReport>>().toExtend<Api.LibraryCopyReport>()
  })

  it('a date that is still a Date fails the check', () => {
    expectTypeOf<{ due: Date }>().not.toExtend<{ due: string }>()
    expectTypeOf<Json<{ due: Date }>>().toExtend<{ due: string }>()
  })
})
