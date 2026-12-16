import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { isUUID } from 'class-validator'
import { IsNull, Repository } from 'typeorm'
import type { CreateWordDto, WordFieldsDto } from './dto/create-word.dto'
import type { ImportWordsDto } from './dto/import-words.dto'
import type { UpdateWordDto } from './dto/update-word.dto'
import { Topic } from '../topics/topic.entity'
import { Word } from './word.entity'
import { focusInTerm } from './word-focus'
import { comparableTerm, IMPORT_SKIP_REASONS, WORD_MESSAGES } from './word.rules'
import type { ImportResult, SkippedWord } from './words.types'

/**
 * Reads and writes words in the database. The controller calls this; it knows nothing of HTTP bodies.
 *
 * Every method takes the id of the signed-in user and sees only that user's words: another
 * user's word is answered like one that does not exist (404).
 */
@Injectable()
export class WordsService {
  constructor(
    @InjectRepository(Word) private readonly words: Repository<Word>,
    @InjectRepository(Topic) private readonly topics: Repository<Topic>,
  ) {}

  /** All the user's words, newest first. */
  findAll(userId: string): Promise<Word[]> {
    return this.words.find({ where: { userId }, order: { createdAt: 'DESC' } })
  }

  /** One of the user's words. Throws NotFoundException (404) when they have none with this id. */
  async findOne(userId: string, id: string): Promise<Word> {
    // PostgreSQL raises an error when asked for an id that is not a uuid at all.
    // Such an id cannot belong to any word, so it is answered like any other unknown id.
    if (!isUUID(id)) throw new NotFoundException('Word not found.')

    const word = await this.words.findOneBy({ id, userId })
    if (!word) throw new NotFoundException('Word not found.')
    return word
  }

  /**
   * Stores a new word. `input` has already been validated and cleaned up by CreateWordDto.
   * Throws BadRequestException (400) when `topicId` is not the id of one of the user's topics.
   */
  async create(userId: string, input: CreateWordDto): Promise<Word> {
    await this.checkTopicExists(userId, input.topicId)

    const word = this.newWord(this.words, userId, input, input.topicId ?? null)
    // save() fills in `id` and `createdAt`, which PostgreSQL sets.
    return this.words.save(word)
  }

  /**
   * Stores many new words in one topic (null: no topic), all or none. `input` has already
   * been validated and cleaned up by ImportWordsDto.
   *
   * A word whose term the user already has in that topic is skipped, and so is a term that
   * comes a second time in the import; terms are compared as `comparableTerm` does. The same
   * term in another topic is no reason to skip.
   *
   * The words are listed newest first in the order they were sent: the first word sent is the
   * newest. Throws BadRequestException (400) when `topicId` is not one of the user's topics.
   */
  async importWords(userId: string, input: ImportWordsDto): Promise<ImportResult> {
    const topicId = input.topicId ?? null
    await this.checkTopicExists(userId, topicId)

    return this.words.manager.transaction(async (manager) => {
      const words = manager.getRepository(Word)
      const existing = await words.find({ where: { userId, topicId: topicId ?? IsNull() } })
      const taken = new Set(existing.map((word) => comparableTerm(word.term)))
      const alreadyThere = topicId
        ? IMPORT_SKIP_REASONS.alreadyInTopic
        : IMPORT_SKIP_REASONS.alreadyUnsorted

      const added: Word[] = []
      const skipped: SkippedWord[] = []
      const seen = new Set<string>()
      // One millisecond apart, so "newest first" keeps the order they were sent in.
      const now = Date.now()
      for (const fields of input.words) {
        const term = comparableTerm(fields.term)
        if (taken.has(term) || seen.has(term)) {
          skipped.push({
            term: fields.term,
            reason: taken.has(term) ? alreadyThere : IMPORT_SKIP_REASONS.repeated,
          })
          continue
        }
        seen.add(term)
        const word = this.newWord(words, userId, fields, topicId)
        word.createdAt = new Date(now - added.length)
        added.push(word)
      }

      if (added.length > 0) await words.save(added)
      return { created: added.length, skipped }
    })
  }

  /**
   * Changes only the fields that were sent. Throws NotFoundException (404) for an unknown id
   * and BadRequestException (400) when `topicId` is not the id of one of the user's topics.
   */
  async update(userId: string, id: string, changes: UpdateWordDto): Promise<Word> {
    const word = await this.findOne(userId, id)
    await this.checkTopicExists(userId, changes.topicId)

    // A field that was left out of the request is undefined here.
    if (changes.term !== undefined) word.term = changes.term
    if (changes.meaning !== undefined) word.meaning = changes.meaning
    if (changes.example !== undefined) word.example = changes.example
    if (changes.ipa !== undefined) word.ipa = changes.ipa
    if (changes.partOfSpeech !== undefined) word.partOfSpeech = changes.partOfSpeech
    if (changes.notes !== undefined) word.notes = changes.notes
    word.focus = this.focusAfterUpdate(word.focus, word.term, changes.focus)
    if (changes.tags !== undefined) word.tags = changes.tags
    // Null is a change too: it takes the word out of its topic.
    if (changes.topicId !== undefined) word.topicId = changes.topicId
    return this.words.save(word)
  }

  /**
   * Gives a word the key words `focus` (Penny's pick), unless it has some already: the learner
   * may have written their own meanwhile, and theirs win. True when they were saved; false for
   * a word the user does not have, or key words that are not words of its term (see
   * `focusInTerm`).
   */
  async setFocusIfNone(userId: string, id: string, focus: string): Promise<boolean> {
    const word = await this.words.findOneBy({ id, userId })
    if (!word || word.focus) return false
    const found = focusInTerm(word.term, focus)
    if (found === null) return false
    word.focus = found
    await this.words.save(word)
    return true
  }

  /** Deletes a word. Throws NotFoundException (404) for an unknown id. */
  async remove(userId: string, id: string): Promise<void> {
    const word = await this.findOne(userId, id)
    await this.words.remove(word)
  }

  /** A new, unsaved word of the user, from fields already cleaned up by the DTO. */
  private newWord(
    words: Repository<Word>,
    userId: string,
    fields: WordFieldsDto,
    topicId: string | null,
  ): Word {
    return words.create({
      userId,
      term: fields.term,
      meaning: fields.meaning,
      example: fields.example ?? null,
      ipa: fields.ipa ?? null,
      partOfSpeech: fields.partOfSpeech ?? null,
      notes: fields.notes ?? null,
      // Already checked against the term (WordFieldsDto); stored as the term writes it.
      focus: fields.focus ? focusInTerm(fields.term, fields.focus) : null,
      tags: fields.tags ?? [],
      topicId,
    })
  }

  /**
   * The key words of a word after an update, once its term is the new one: those sent, as the
   * term writes them (400 when they are not words of the term); or, when none were sent, the
   * ones it had, unless the term changed and they are no longer in it, so they are dropped.
   */
  private focusAfterUpdate(
    current: string | null,
    term: string,
    sent: string | null | undefined,
  ): string | null {
    if (sent === undefined) return current ? focusInTerm(term, current) : null
    if (sent === null) return null
    const focus = focusInTerm(term, sent)
    // The message is in a list, as the ValidationPipe sends its messages (400 for a bad field).
    if (focus === null) throw new BadRequestException([WORD_MESSAGES.focusNotInTerm])
    return focus
  }

  /**
   * Throws BadRequestException (400) when `topicId` is the id of none of the user's topics:
   * another user's topic is refused just like a topic that does not exist.
   * No topic at all (null, or left out of the request) is fine.
   */
  private async checkTopicExists(
    userId: string,
    topicId: string | null | undefined,
  ): Promise<void> {
    if (topicId === undefined || topicId === null) return

    const exists = await this.topics.existsBy({ id: topicId, userId })
    // The message is in a list, as the ValidationPipe sends its messages (400 for a bad field).
    if (!exists) throw new BadRequestException([WORD_MESSAGES.topicNotFound])
  }
}
