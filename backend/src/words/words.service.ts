import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { isUUID } from 'class-validator'
import { Repository } from 'typeorm'
import type { CreateWordDto } from './dto/create-word.dto'
import type { UpdateWordDto } from './dto/update-word.dto'
import { Word } from './word.entity'

/** Reads and writes words in the database. The controller calls this; it knows nothing of HTTP bodies. */
@Injectable()
export class WordsService {
  constructor(@InjectRepository(Word) private readonly words: Repository<Word>) {}

  /** All words, newest first. */
  findAll(): Promise<Word[]> {
    return this.words.find({ order: { createdAt: 'DESC' } })
  }

  /** One word. Throws NotFoundException (404) when there is none with this id. */
  async findOne(id: string): Promise<Word> {
    // PostgreSQL raises an error when asked for an id that is not a uuid at all.
    // Such an id cannot belong to any word, so it is answered like any other unknown id.
    if (!isUUID(id)) throw new NotFoundException('Word not found.')

    const word = await this.words.findOneBy({ id })
    if (!word) throw new NotFoundException('Word not found.')
    return word
  }

  /** Stores a new word. `input` has already been validated and cleaned up by CreateWordDto. */
  create(input: CreateWordDto): Promise<Word> {
    const word = this.words.create({
      term: input.term,
      meaning: input.meaning,
      example: input.example ?? null,
      tags: input.tags ?? [],
    })
    // save() fills in `id` and `createdAt`, which PostgreSQL sets.
    return this.words.save(word)
  }

  /** Changes only the fields that were sent. Throws NotFoundException (404) for an unknown id. */
  async update(id: string, changes: UpdateWordDto): Promise<Word> {
    const word = await this.findOne(id)
    // A field that was left out of the request is undefined here.
    if (changes.term !== undefined) word.term = changes.term
    if (changes.meaning !== undefined) word.meaning = changes.meaning
    if (changes.example !== undefined) word.example = changes.example
    if (changes.tags !== undefined) word.tags = changes.tags
    return this.words.save(word)
  }

  /** Deletes a word. Throws NotFoundException (404) for an unknown id. */
  async remove(id: string): Promise<void> {
    const word = await this.findOne(id)
    await this.words.remove(word)
  }
}
