import { isSameName, TOPIC_COLORS, type TopicColor } from '@inkling/shared'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { isUUID } from 'class-validator'
import { Repository } from 'typeorm'
import { isUniqueViolation } from '../database/postgres-errors'
import type { CreateTopicDto } from './dto/create-topic.dto'
import type { PublishTopicDto } from './dto/publish-topic.dto'
import type { UpdateTopicDto } from './dto/update-topic.dto'
import { Topic } from './topic.entity'
import { compareNames, TOPIC_MESSAGES } from './topic.rules'

/**
 * Reads and writes topics in the database. The controller calls this; it knows nothing of HTTP bodies.
 *
 * Every method takes the id of the signed-in user and sees only that user's topics: another
 * user's topic is answered like one that does not exist (404), so the answer does not even
 * say that it exists.
 *
 * A user has a handful of topics, so sorting them and looking for a name that is already taken
 * are done here in plain code, on the whole list, rather than in SQL.
 */
@Injectable()
export class TopicsService {
  constructor(@InjectRepository(Topic) private readonly topics: Repository<Topic>) {}

  /** All the user's topics from A to Z, ignoring case. */
  async findAll(userId: string): Promise<Topic[]> {
    const topics = await this.topics.find({ where: { userId } })
    return topics.sort((a, b) => compareNames(a.name, b.name))
  }

  /** One of the user's topics. Throws NotFoundException (404) when they have none with this id. */
  async findOne(userId: string, id: string): Promise<Topic> {
    // PostgreSQL raises an error when asked for an id that is not a uuid at all.
    // Such an id cannot belong to any topic, so it is answered like any other unknown id.
    if (!isUUID(id)) throw new NotFoundException('Topic not found.')

    const topic = await this.topics.findOneBy({ id, userId })
    if (!topic) throw new NotFoundException('Topic not found.')
    return topic
  }

  /**
   * Stores a new topic. `input` has already been validated and cleaned up by CreateTopicDto.
   * Throws ConflictException (409) when another of the user's topics has the name.
   */
  async create(userId: string, input: CreateTopicDto): Promise<Topic> {
    await this.checkNameIsFree(userId, input.name)

    const topic = this.topics.create({
      userId,
      name: input.name,
      color: input.color ?? (await this.nextColor(userId)),
      // A new topic is private: it is in the library only once the user shares it.
      description: null,
      sharedBy: null,
      publishedAt: null,
    })
    // save() fills in `id` and `createdAt`, which PostgreSQL sets.
    const saved = await this.save(topic)
    // PostgreSQL counts the words only when a topic is read; a new topic has none.
    saved.wordCount = 0
    return saved
  }

  /**
   * Changes only the fields that were sent. Throws NotFoundException (404) for an unknown id
   * and ConflictException (409) when another topic has the new name.
   */
  async update(userId: string, id: string, changes: UpdateTopicDto): Promise<Topic> {
    const topic = await this.findOne(userId, id)
    // A field that was left out of the request is undefined here.
    if (changes.name !== undefined) {
      // The topic's own name does not count, so "travel" can be renamed "Travel".
      await this.checkNameIsFree(userId, changes.name, topic.id)
      topic.name = changes.name
    }
    if (changes.color !== undefined) topic.color = changes.color
    return this.save(topic)
  }

  /**
   * Deletes a topic. Its words are kept: PostgreSQL sets their `topicId` to null
   * (ON DELETE SET NULL). Throws NotFoundException (404) for an unknown id.
   */
  async remove(userId: string, id: string): Promise<void> {
    const topic = await this.findOne(userId, id)
    await this.topics.remove(topic)
  }

  /**
   * Puts a topic in the library, or changes what the library says about one that is already
   * there (its first sharing date is kept). `input` has been cleaned up by PublishTopicDto.
   * Throws NotFoundException (404) for an unknown id and BadRequestException (400) for a topic
   * without words: there would be nothing to read.
   */
  async publish(userId: string, id: string, input: PublishTopicDto): Promise<Topic> {
    const topic = await this.findOne(userId, id)
    // The message is in a list, as the ValidationPipe sends its messages (400 for a bad field).
    if (topic.wordCount === 0) throw new BadRequestException([TOPIC_MESSAGES.publishEmpty])

    topic.description = input.description ?? null
    topic.sharedBy = input.sharedBy ?? null
    topic.publishedAt ??= new Date()
    return this.topics.save(topic)
  }

  /**
   * Takes a topic out of the library; nothing else about it changes. A topic that is not in
   * the library is left as it is. Throws NotFoundException (404) for an unknown id.
   */
  async unpublish(userId: string, id: string): Promise<Topic> {
    const topic = await this.findOne(userId, id)
    topic.publishedAt = null
    return this.topics.save(topic)
  }

  /** The colour for a new topic when the user did not choose one: the six colours in turn. */
  private async nextColor(userId: string): Promise<TopicColor> {
    const topicCount = await this.topics.count({ where: { userId } })
    return TOPIC_COLORS[topicCount % TOPIC_COLORS.length]
  }

  /**
   * Throws ConflictException (409) when one of the user's topics already has this name,
   * ignoring case. `ownId` is the topic being renamed, which may keep its own name.
   */
  private async checkNameIsFree(userId: string, name: string, ownId?: string): Promise<void> {
    const topics = await this.topics.find({ where: { userId } })
    const taken = topics.find((topic) => topic.id !== ownId && isSameName(topic.name, name))
    if (taken) throw new ConflictException(TOPIC_MESSAGES.nameTaken(taken.name))
  }

  /**
   * Saves a topic. The database has the last word on names: its unique index refuses a name
   * that `checkNameIsFree` missed (for example when two requests arrive at the same moment).
   * That is answered with 409 as well.
   */
  private async save(topic: Topic): Promise<Topic> {
    try {
      return await this.topics.save(topic)
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      throw new ConflictException(TOPIC_MESSAGES.nameTaken(topic.name))
    }
  }
}
