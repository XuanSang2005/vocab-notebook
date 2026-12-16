import { randomUUID } from 'node:crypto'
import { WordComparison } from '../agent/word-comparison.entity'

/**
 * The fake `word_comparisons` table (Penny's cached comparison cards), with only the
 * repository methods ComparisonService calls. Kept apart from FakeDatabase: nothing else
 * reads it, and it needs none of its rules.
 */
export class FakeWordComparisonsRepository {
  rows: WordComparison[] = []

  async findOneBy(where: Partial<WordComparison>): Promise<WordComparison | null> {
    const row = this.rows.find((candidate) =>
      Object.entries(where).every(
        ([field, value]) => candidate[field as keyof WordComparison] === value,
      ),
    )
    return row ? Object.assign(new WordComparison(), row) : null
  }

  /** Inserts, or replaces the row with the same user and pair, like INSERT … ON CONFLICT. */
  async upsert(fields: Partial<WordComparison>): Promise<void> {
    const same = (row: WordComparison) =>
      row.userId === fields.userId &&
      row.firstWordId === fields.firstWordId &&
      row.secondWordId === fields.secondWordId
    const existing = this.rows.find(same)
    const row = Object.assign(new WordComparison(), existing ?? { id: randomUUID() }, fields, {
      createdAt: new Date(),
    })
    this.rows = [...this.rows.filter((one) => !same(one)), row]
  }
}
