import Anthropic from '@anthropic-ai/sdk'
import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { TopicsService } from '../topics/topics.service'
import { countCharacters } from '../validation/max-characters.decorator'
import { isPartOfSpeech, type PartOfSpeech, WORD_LIMITS } from '../words/word.rules'
import { WordsService } from '../words/words.service'
import {
  CHAT_INSTRUCTIONS,
  CHECK_FORMAT,
  CHECK_INSTRUCTIONS,
  describeNotebook,
  FILL_FORMAT,
  FILL_INSTRUCTIONS,
} from './agent.prompt'
import {
  AGENT_LIMITS,
  AGENT_MESSAGES,
  CHECKED_FIELDS,
  type CheckedField,
  FILL_LIMITS,
  FILL_MESSAGES,
  type WordFill,
  type WordIssue,
} from './agent.rules'
import { AI_CLIENT } from './ai-client'
import { isPhrase, usableFocus } from './focus.rules'
import {
  describeMemoryAidRequest,
  MEMORY_AID_FORMAT,
  MEMORY_AID_INSTRUCTIONS,
} from './memory-aid.prompt'
import { MEMORY_AID_MESSAGES, type MemoryAid, readMemoryAid } from './memory-aid.rules'
import type { ChatMessageDto } from './dto/chat.dto'
import type { CheckWordDto } from './dto/check-word.dto'
import type { FillWordDto } from './dto/fill-word.dto'
import type { GradeSentenceDto } from './dto/grade-sentence.dto'
import type { MemoryAidDto } from './dto/memory-aid.dto'
import type { PracticeItemDto } from './dto/practice-questions.dto'
import {
  describeGrading,
  describeItems,
  GRADE_FORMAT,
  GRADE_INSTRUCTIONS,
  QUESTIONS_FORMAT,
  QUESTIONS_INSTRUCTIONS,
} from './practice.prompt'
import {
  PRACTICE_MESSAGES,
  readGrade,
  readQuestions,
  type SentenceGrade,
  type WrittenQuestion,
} from './practice.rules'

/**
 * The model behind Penny: Claude Haiku, the fast and inexpensive one, which suits short
 * chat answers and proof-reading. Change this one line to use a different model.
 */
export const MODEL = 'claude-haiku-5-5'

/** What Penny says when the AI declines to answer a message. */
const DECLINED = 'I cannot help with that one. Ask me about a word instead.'

/**
 * Penny's brain: turns a conversation into a reply, and proof-reads a word before it is
 * saved. Both ask Claude; the key stays here on the server and never reaches the browser.
 */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name)

  constructor(
    @Inject(AI_CLIENT) private readonly ai: Anthropic,
    private readonly topics: TopicsService,
    private readonly words: WordsService,
  ) {}

  /**
   * Penny's answer to the last message of `conversation`, knowing the topics and words of
   * `userId`'s notebook (and nobody else's).
   */
  async reply(userId: string, conversation: ChatMessageDto[]): Promise<string> {
    if (conversation.at(-1)?.role !== 'user') {
      throw new BadRequestException(AGENT_MESSAGES.lastNotUser)
    }
    // Only the newest messages are sent, starting from one the user wrote (the API needs
    // a conversation to open with the user).
    const recent = conversation.slice(-AGENT_LIMITS.messagesSent)
    const messages = recent.slice(recent.findIndex((message) => message.role === 'user'))

    const [topics, words] = await Promise.all([
      this.topics.findAll(userId),
      this.words.findAll(userId),
    ])

    const response = await this.ask(() =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // A chat answer needs little deliberation; low effort keeps Penny quick.
        output_config: { effort: 'low' },
        // The fixed instructions come first and the notebook, which changes, after them.
        system: `${CHAT_INSTRUCTIONS}\n\n${describeNotebook(topics, words)}`,
        messages: messages.map(({ role, content }) => ({ role, content })),
      }),
    )

    if (response.stop_reason === 'refusal') return DECLINED
    const text = textOf(response)
    if (text === '') throw new BadGatewayException('The helper gave no answer.')
    return text
  }

  /** Spelling and grammar corrections for a word about to be saved. Empty when it is fine. */
  async checkWord(word: CheckWordDto): Promise<WordIssue[]> {
    const fields: Record<CheckedField, string> = {
      term: word.term,
      meaning: word.meaning,
      example: word.example ?? '',
    }

    const response = await this.ask(() =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        output_config: { effort: 'low', format: CHECK_FORMAT },
        system: CHECK_INSTRUCTIONS,
        messages: [
          {
            role: 'user',
            content: `<term>${fields.term}</term>\n<meaning>${fields.meaning}</meaning>\n<example>${fields.example}</example>`,
          },
        ],
      }),
    )

    // A declined or cut-off answer is not valid JSON; treat it as "nothing to report".
    if (response.stop_reason !== 'end_turn') return []
    return readIssues(textOf(response), fields)
  }

  /**
   * A meaning in Vietnamese, an example, the IPA and the part of speech for a new word, for the
   * learner to check before saving. Keeps to the sense of `context.meaning` when it is given.
   *
   * Throws UnprocessableEntityException (422) when the term is not an English word or phrase,
   * and BadGatewayException (502) when the AI's answer cannot be used.
   */
  async fillWord({ term, context }: FillWordDto): Promise<WordFill> {
    // Text that cannot be English (another script, emoji) is turned away without asking the AI.
    if (!looksLikeEnglish(term)) throw new UnprocessableEntityException(FILL_MESSAGES.notAWord)

    const hints = [
      context?.meaning && `<learner_meaning>${context.meaning}</learner_meaning>`,
      context?.example && `<learner_example>${context.example}</learner_example>`,
      context?.partOfSpeech &&
        `<learner_part_of_speech>${context.partOfSpeech}</learner_part_of_speech>`,
    ].filter(Boolean)

    const response = await this.ask(() =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        output_config: { effort: 'low', format: FILL_FORMAT },
        system: FILL_INSTRUCTIONS,
        messages: [{ role: 'user', content: [`<term>${term}</term>`, ...hints].join('\n') }],
      }),
    )

    if (response.stop_reason === 'refusal') {
      throw new UnprocessableEntityException(FILL_MESSAGES.declined)
    }
    const fill =
      response.stop_reason === 'end_turn'
        ? readFill(textOf(response), term, context?.partOfSpeech ?? null)
        : null
    if (fill === null) {
      this.logger.warn(`The AI gave an unusable fill-in answer (stop: ${response.stop_reason}).`)
      throw new BadGatewayException(FILL_MESSAGES.badAnswer)
    }
    if (fill === 'not-english') throw new UnprocessableEntityException(FILL_MESSAGES.notAWord)
    return fill
  }

  /**
   * A memory trick, the word's real parts and common collocations for a word, for the learner
   * to pick from and add to the notes. Keeps to the sense of `meaning` when it is given.
   *
   * Throws UnprocessableEntityException (422) when the term is not an English word or phrase
   * or the AI declines, and BadGatewayException (502) when its answer cannot be used.
   */
  async memoryAid(word: MemoryAidDto): Promise<MemoryAid> {
    if (!looksLikeEnglish(word.term)) {
      throw new UnprocessableEntityException(MEMORY_AID_MESSAGES.notAWord)
    }

    const response = await this.ask(() =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // The learner waits for this one, so keep it quick, like "Fill with Penny".
        output_config: { effort: 'low', format: MEMORY_AID_FORMAT },
        system: MEMORY_AID_INSTRUCTIONS,
        messages: [{ role: 'user', content: describeMemoryAidRequest(word) }],
      }),
    )

    if (response.stop_reason === 'refusal') {
      throw new UnprocessableEntityException(MEMORY_AID_MESSAGES.declined)
    }
    const aid =
      response.stop_reason === 'end_turn' ? readMemoryAid(textOf(response), word.term) : null
    if (aid === null) {
      this.logger.warn(`The AI gave an unusable memory aid (stop: ${response.stop_reason}).`)
      throw new BadGatewayException(MEMORY_AID_MESSAGES.badAnswer)
    }
    if (aid === 'not-english') throw new UnprocessableEntityException(MEMORY_AID_MESSAGES.notAWord)
    return aid
  }

  /**
   * Review questions about `userId`'s words that test whether they can be used: a new sentence
   * with the word left out, three sentences to pick the good one from, a Vietnamese sentence
   * to translate, a question to answer with the word. One call for all of them. A question the AI did not write well is left out,
   * and so is one about a word the user does not have; the review asks another kind instead.
   */
  async practiceQuestions(userId: string, items: PracticeItemDto[]): Promise<WrittenQuestion[]> {
    const words = new Map((await this.words.findAll(userId)).map((word) => [word.id, word]))
    const asked = items.flatMap(({ wordId, kind }) => {
      const word = words.get(wordId)
      return word
        ? [{ wordId, kind, example: word.example, term: word.term, focus: word.focus, word }]
        : []
    })
    if (asked.length === 0) return []

    const response = await this.ask(() =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // Wrong-but-plausible sentences take some care; these are written ahead, off screen.
        output_config: { effort: 'medium', format: QUESTIONS_FORMAT },
        system: QUESTIONS_INSTRUCTIONS,
        messages: [{ role: 'user', content: describeItems(asked) }],
      }),
    )

    if (response.stop_reason !== 'end_turn') {
      this.logger.warn(`The AI wrote no review questions (stop: ${response.stop_reason}).`)
      return []
    }
    return readQuestions(textOf(response), asked)
  }

  /**
   * How good a sentence is that the learner wrote with one of their words (their own, or a
   * translation of `source`). Throws NotFoundException (404) for a word they do not have,
   * UnprocessableEntityException (422) when the AI declines and BadGatewayException (502)
   * when its answer cannot be used.
   */
  async gradeSentence(
    userId: string,
    { wordId, kind, answer, source }: GradeSentenceDto,
  ): Promise<SentenceGrade> {
    const word = await this.words.findOne(userId, wordId)

    const response = await this.ask(() =>
      this.ai.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // The learner waits for this one: keep it quick.
        output_config: { effort: 'low', format: GRADE_FORMAT },
        system: GRADE_INSTRUCTIONS,
        messages: [{ role: 'user', content: describeGrading(word, kind, answer, source ?? null) }],
      }),
    )

    if (response.stop_reason === 'refusal') {
      throw new UnprocessableEntityException(PRACTICE_MESSAGES.declined)
    }
    const grade = response.stop_reason === 'end_turn' ? readGrade(textOf(response), answer) : null
    if (grade === null) {
      this.logger.warn(`The AI gave an unusable grade (stop: ${response.stop_reason}).`)
      throw new BadGatewayException(PRACTICE_MESSAGES.badGrade)
    }
    return grade
  }

  /**
   * Runs one call to the AI and turns its failures into answers the app can give. The real
   * reason goes to the server log; the browser only learns that the helper is unavailable.
   */
  private async ask<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call()
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) {
        this.logger.error('The AI key was rejected. Check ANTHROPIC_API_KEY in backend/.env.')
        throw new ServiceUnavailableException('The helper is not available right now.')
      }
      if (error instanceof Anthropic.RateLimitError) {
        this.logger.warn('The AI is rate limited.')
        throw new ServiceUnavailableException('The helper is busy. Try again in a moment.')
      }
      if (error instanceof Anthropic.APIConnectionError) {
        this.logger.error(`Cannot reach the AI: ${error.message}`)
        throw new ServiceUnavailableException('The helper is not available right now.')
      }
      if (error instanceof Anthropic.APIError) {
        this.logger.error(`The AI answered ${error.status}: ${error.message}`)
        throw new BadGatewayException('The helper could not answer.')
      }
      throw error
    }
  }
}

/** The text of an answer, without the thinking and other non-text parts. */
function textOf(response: Anthropic.Message): string {
  return response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim()
}

/**
 * Reads the proof-reading answer. The API enforces its shape, but the content is still the
 * model's: anything that is not a usable correction is dropped rather than shown.
 */
function readIssues(json: string, fields: Record<CheckedField, string>): WordIssue[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return []
  }
  const items = (parsed as { issues?: unknown } | null)?.issues
  if (!Array.isArray(items)) return []

  const issues: WordIssue[] = []
  for (const item of items as Array<Partial<Record<keyof WordIssue, unknown>>>) {
    const { field, suggestion, note } = item
    if (typeof field !== 'string' || typeof suggestion !== 'string' || typeof note !== 'string') {
      continue
    }
    if (!CHECKED_FIELDS.includes(field as CheckedField)) continue
    const checkedField = field as CheckedField
    const corrected = suggestion.trim()
    // Not a correction: empty, the same as what was typed, or for a field left empty.
    if (corrected === '' || corrected === fields[checkedField] || fields[checkedField] === '') {
      continue
    }
    // One correction per field: keep the first.
    if (issues.some((issue) => issue.field === checkedField)) continue
    issues.push({ field: checkedField, suggestion: corrected, note: note.trim() })
  }
  return issues
}

/**
 * True when `term` could be English: Latin letters (accents allowed, as in "café"), digits,
 * spaces and the punctuation found in phrases. Whether it really is English, the AI decides.
 */
function looksLikeEnglish(term: string): boolean {
  return /^[\p{Script=Latin}\d\s'’.,!?&/()-]+$/u.test(term) && /\p{Script=Latin}/u.test(term)
}

/** Cuts `text` to at most `max` characters, counted as PostgreSQL counts them. */
function clamp(text: string, max: number): string {
  return countCharacters(text) <= max ? text : Array.from(text).slice(0, max).join('').trimEnd()
}

/**
 * Reads the fill-in answer. The API enforces its shape, but the content is still the model's:
 * text is trimmed and cut to the limits of a word, small slips are repaired, key words that are
 * not words of `term` are dropped, and an answer
 * without a meaning or an example is not usable (null). 'not-english' when the AI judged the
 * term not to be English.
 */
function readFill(
  json: string,
  term: string,
  hintedPartOfSpeech: PartOfSpeech | null,
): WordFill | 'not-english' | null {
  let parsed: Partial<Record<keyof WordFill | 'isEnglish', unknown>> | null
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  if (parsed.isEnglish === false) return 'not-english'

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
  const meaningVi = clamp(text(parsed.meaningVi), WORD_LIMITS.meaningMax)
  const example = clamp(text(parsed.example), WORD_LIMITS.exampleMax)
  if (meaningVi === '' || example === '') return null

  // IPA is written between slashes; add them when the model left them out.
  let ipa = text(parsed.ipa)
  if (ipa !== '' && !/^[/[]/.test(ipa)) ipa = `/${ipa.replace(/\/+$/, '')}/`
  ipa = clamp(ipa, WORD_LIMITS.ipaMax)

  const said = text(parsed.partOfSpeech).toLowerCase()
  const partOfSpeech = isPartOfSpeech(said) ? said : (hintedPartOfSpeech ?? 'other')

  const alternatives: string[] = []
  for (const item of Array.isArray(parsed.alternatives) ? parsed.alternatives : []) {
    const gloss = clamp(text(item), FILL_LIMITS.alternativeMax)
    const seen = [meaningVi, ...alternatives].map((known) => known.toLowerCase())
    if (gloss === '' || seen.includes(gloss.toLowerCase())) continue
    alternatives.push(gloss)
    if (alternatives.length === FILL_LIMITS.alternativesMax) break
  }

  // Key words only for a phrase, and only words of it (see focus.rules.ts).
  const focus = isPhrase(term) ? usableFocus(term, parsed.focus) : null

  return {
    meaningVi,
    example,
    ipa,
    partOfSpeech,
    ...(alternatives.length > 0 ? { alternatives } : {}),
    ...(focus ? { focus } : {}),
  }
}
