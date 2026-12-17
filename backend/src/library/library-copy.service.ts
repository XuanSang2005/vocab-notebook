import { normaliseTerm } from '@inkling/shared'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { isUUID } from 'class-validator'
import { DataSource, type EntityManager } from 'typeorm'
import { isUniqueViolation } from '../database/postgres-errors'
import { Topic } from '../topics/topic.entity'
import { TOPIC_MESSAGES } from '../topics/topic.rules'
import { Word } from '../words/word.entity'
import { WORD_MESSAGES } from '../words/word.rules'
import { findSharedTopic } from './library.service'
import { copyName, LIBRARY_MESSAGES } from './library.rules'
import type { LibraryCopyReport } from './library.types'

/**
 * Copies from the library into the reader's own notebook: a whole shared topic, or one of its
 * words. The controller calls this; it knows nothing of HTTP.
 *
 * A copy is the reader's own word, independent of the shared one: later changes by the sharer
 * do not reach it, and it starts fresh in spaced repetition (no review card is copied).
 * The fields copied are the term, meaning, example, IPA, part of speech and tags.
 *
 * A word whose term the reader already has (compared with `normaliseTerm`, as the "You already
 * have" warning of the word form does) is never copied a second time.
 *
 * Copying a topic one shared oneself is allowed, and does nothing: every word in it is already
 * in one's notebook, so every word is skipped and no topic is made.
 */
@Injectable()
export class LibraryCopyService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Makes a new topic in the reader's notebook with the shared topic's name (or "Name (2)"
   * when they already have one called that), colour and description, holding copies of the
   * shared words the reader does not have yet. All of it happens in one transaction.
   *
   * When the reader already has every word, nothing is made and `topic` is null.
   * Throws NotFoundException (404) when the topic is not in the library.
   */
  copyTopic(userId: string, sharedTopicId: string): Promise<LibraryCopyReport> {
    return this.dataSource.transaction(async (manager) => {
      const shared = await findSharedTopic(manager.getRepository(Topic), sharedTopicId)
      // Oldest first, so the copies are made in the order the sharer noted the words.
      const sharedWords = await manager
        .getRepository(Word)
        .find({ where: { topicId: shared.id }, order: { createdAt: 'ASC' } })

      const known = await this.knownTerms(manager, userId)
      const toCopy: Word[] = []
      const skipped: string[] = []
      for (const word of sharedWords) {
        const term = normaliseTerm(word.term)
        if (known.has(term)) {
          skipped.push(word.term)
        } else {
          // A term that appears twice in the shared topic is copied once.
          known.add(term)
          toCopy.push(word)
        }
      }
      if (toCopy.length === 0) return { topic: null, added: 0, skipped }

      const topic = await this.createTopic(manager, userId, shared)
      const createdAt = Date.now()
      for (const [index, word] of toCopy.entries()) {
        // In one transaction PostgreSQL's now() is the same for every row; a millisecond
        // apart keeps the copies in the sharer's order when the notebook sorts by date.
        await this.saveCopy(manager, userId, word, topic.id, new Date(createdAt + index))
      }
      // PostgreSQL counts the words only when a topic is read.
      topic.wordCount = toCopy.length
      return { topic, added: toCopy.length, skipped }
    })
  }

  /**
   * Copies one word of a shared topic into the reader's notebook, in the reader's topic
   * `topicId`, or in no topic when it is null. Answers with the new word.
   *
   * Throws NotFoundException (404) when the topic is not in the library or the word is not
   * one of its words, BadRequestException (400) when `topicId` is not one of the reader's
   * topics, and ConflictException (409) when the reader already has a word with this term.
   */
  copyWord(
    userId: string,
    sharedTopicId: string,
    wordId: string,
    topicId: string | null,
  ): Promise<Word> {
    return this.dataSource.transaction(async (manager) => {
      const shared = await findSharedTopic(manager.getRepository(Topic), sharedTopicId)
      // PostgreSQL raises an error when asked for an id that is not a uuid at all.
      const word = isUUID(wordId)
        ? await manager.getRepository(Word).findOneBy({ id: wordId, topicId: shared.id })
        : null
      if (!word) throw new NotFoundException(LIBRARY_MESSAGES.wordNotFound)

      if (topicId !== null) {
        const isTheirs = await manager.getRepository(Topic).existsBy({ id: topicId, userId })
        // In a list, as the ValidationPipe sends its messages (400 for a bad field).
        if (!isTheirs) throw new BadRequestException([WORD_MESSAGES.topicNotFound])
      }

      const known = await this.knownTerms(manager, userId)
      if (known.has(normaliseTerm(word.term))) {
        throw new ConflictException(LIBRARY_MESSAGES.alreadyHave(word.term))
      }
      return this.saveCopy(manager, userId, word, topicId, new Date())
    })
  }

  /** Every term in the reader's notebook, as `normaliseTerm` writes it. */
  private async knownTerms(manager: EntityManager, userId: string): Promise<Set<string>> {
    const words = await manager.getRepository(Word).find({ where: { userId } })
    return new Set(words.map((word) => normaliseTerm(word.term)))
  }

  /**
   * Makes the reader's copy of a shared topic: private, with a name none of their topics has.
   * Two copies made at the same moment could still pick the same name; the database's unique
   * index then refuses the second, which is answered with 409.
   */
  private async createTopic(manager: EntityManager, userId: string, shared: Topic) {
    const topics = manager.getRepository(Topic)
    const theirs = await topics.find({ where: { userId } })
    const topic = topics.create({
      userId,
      name: copyName(
        shared.name,
        theirs.map((own) => own.name),
      ),
      color: shared.color,
      description: shared.description,
      // The copy is private: it is in the library only if the reader shares it.
      sharedBy: null,
      publishedAt: null,
    })
    try {
      return await topics.save(topic)
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      throw new ConflictException(TOPIC_MESSAGES.nameTaken(topic.name))
    }
  }

  /** Saves the reader's own copy of `word`, in their topic `topicId` (null for none). */
  private saveCopy(
    manager: EntityManager,
    userId: string,
    word: Word,
    topicId: string | null,
    createdAt: Date,
  ): Promise<Word> {
    const words = manager.getRepository(Word)
    return words.save(
      words.create({
        userId,
        term: word.term,
        meaning: word.meaning,
        example: word.example,
        ipa: word.ipa,
        partOfSpeech: word.partOfSpeech,
        tags: [...word.tags],
        topicId,
        createdAt,
      }),
    )
  }
}
