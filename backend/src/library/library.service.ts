import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { isUUID } from 'class-validator'
import { Repository } from 'typeorm'
import { Topic } from '../topics/topic.entity'
import { Word } from '../words/word.entity'
import { LIBRARY_MESSAGES } from './library.rules'
import type {
  LibraryListing,
  LibraryTopic,
  LibraryTopicWithWords,
  LibraryWord,
} from './library.types'

/** How many of a topic's newest terms the library's list shows. */
const PREVIEW_SIZE = 4

/**
 * Reads the library: the topics that were shared (`publishedAt` is set), by any user, for
 * anyone to read, signed in or not.
 * It only reads. Sharing a topic and taking it back are done by TopicsService.
 *
 * The library shows a topic as it is now, not a copy from the day it was shared: a word
 * added to a shared topic is in the library at once.
 */
@Injectable()
export class LibraryService {
  constructor(
    @InjectRepository(Topic) private readonly topics: Repository<Topic>,
    @InjectRepository(Word) private readonly words: Repository<Word>,
  ) {}

  /** Every shared topic, the most recently shared first. */
  async findAll(): Promise<LibraryListing[]> {
    // As in TopicsService, the topics are few enough to pick and sort in plain code.
    const topics = await this.topics.find()
    // Every user's shared topics. A topic from before there were accounts that nobody has
    // claimed yet (userId null) stays hidden, like everything else that belongs to nobody.
    const shared = topics
      .filter((topic) => topic.publishedAt !== null && topic.userId !== null)
      .sort((a, b) => b.publishedAt!.getTime() - a.publishedAt!.getTime())

    return Promise.all(
      shared.map(async (topic) => {
        const newest = await this.words.find({
          where: { topicId: topic.id },
          order: { createdAt: 'DESC' },
          take: PREVIEW_SIZE,
        })
        return { ...toLibraryTopic(topic), preview: newest.map((word) => word.term) }
      }),
    )
  }

  /**
   * One shared topic with all its words, newest first. Throws NotFoundException (404) when
   * there is no topic with this id, and just the same when there is one but it is private:
   * the answer must not give away that a private topic exists.
   */
  async findOne(id: string): Promise<LibraryTopicWithWords> {
    const topic = await findSharedTopic(this.topics, id)
    const words = await this.words.find({
      where: { topicId: topic.id },
      order: { createdAt: 'DESC' },
    })
    return { ...toLibraryTopic(topic), words: words.map(toLibraryWord) }
  }
}

/**
 * The shared topic with this id, read from `topics`. Throws NotFoundException (404) when there
 * is no topic with this id, and just the same when there is one but it is private.
 * LibraryCopyService uses it too, inside its transaction.
 */
export async function findSharedTopic(
  topics: Pick<Repository<Topic>, 'findOneBy'>,
  id: string,
): Promise<Topic> {
  // PostgreSQL raises an error when asked for an id that is not a uuid at all.
  if (!isUUID(id)) throw new NotFoundException(LIBRARY_MESSAGES.topicNotFound)

  const topic = await topics.findOneBy({ id })
  // A topic from before there were accounts that nobody has claimed yet (userId null) is
  // never in the library.
  if (!topic || topic.publishedAt === null || topic.userId === null) {
    throw new NotFoundException(LIBRARY_MESSAGES.topicNotFound)
  }
  return topic
}

/** Picks the public fields of a shared topic. Anything added to Topic later stays private. */
function toLibraryTopic(topic: Topic): LibraryTopic {
  return {
    id: topic.id,
    name: topic.name,
    color: topic.color,
    description: topic.description,
    sharedBy: topic.sharedBy,
    wordCount: topic.wordCount,
    publishedAt: topic.publishedAt!,
  }
}

function toLibraryWord(word: Word): LibraryWord {
  return {
    id: word.id,
    term: word.term,
    meaning: word.meaning,
    example: word.example,
    tags: word.tags,
  }
}
