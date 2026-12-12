import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { isUUID } from 'class-validator'
import { Repository } from 'typeorm'
import type { CreateWordDto } from './dto/create-word.dto'
import type { UpdateWordDto } from './dto/update-word.dto'
import { Topic } from '../topics/topic.entity'
import { Word } from './word.entity'
import { WORD_MESSAGES } from './word.rules'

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

    const word = this.words.create({
      userId,
      term: input.term,
      meaning: input.meaning,
      example: input.example ?? null,
      ipa: input.ipa ?? null,
      partOfSpeech: input.partOfSpeech ?? null,
      notes: input.notes ?? null,
      tags: input.tags ?? [],
      topicId: input.topicId ?? null,
    })
    // save() fills in `id` and `createdAt`, which PostgreSQL sets.
    return this.words.save(word)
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
    if (changes.tags !== undefined) word.tags = changes.tags
    // Null is a change too: it takes the word out of its topic.
    if (changes.topicId !== undefined) word.topicId = changes.topicId
    return this.words.save(word)
  }

  /** Deletes a word. Throws NotFoundException (404) for an unknown id. */
  async remove(userId: string, id: string): Promise<void> {
    const word = await this.findOne(userId, id)
    await this.words.remove(word)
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
