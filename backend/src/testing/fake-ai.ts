import type { Provider } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { getRepositoryToken } from '@nestjs/typeorm'
import { randomUUID } from 'node:crypto'
import { AI_CLIENT } from '../agent/ai-client'
import { AiService } from '../agent/ai.service'
import { AiUsage } from '../agent/ai-usage.entity'

/**
 * The fake `ai_usage` table, with only the repository methods AiService calls. Kept apart
 * from FakeDatabase: nothing else reads it, and it needs none of its rules.
 */
export class FakeAiUsageRepository {
  rows: AiUsage[] = []

  async countBy(where: Partial<AiUsage>): Promise<number> {
    return this.rows.filter((row) =>
      Object.entries(where).every(([field, value]) => row[field as keyof AiUsage] === value),
    ).length
  }

  async insert(fields: Partial<AiUsage>): Promise<void> {
    this.rows.push(
      Object.assign(new AiUsage(), { id: randomUUID(), createdAt: new Date() }, fields),
    )
  }
}

/**
 * What a spec of an AI feature puts in its testing module instead of the real AI layer:
 * AiService on a fake client whose `messages.create` is `create` (so no spec ever calls the
 * real API, or needs a key), a fake `ai_usage` table, and `settings` as backend/.env.
 */
export function fakeAiProviders(
  create: (...args: never[]) => unknown,
  usage = new FakeAiUsageRepository(),
  settings: Record<string, string> = {},
): Provider[] {
  return [
    AiService,
    { provide: AI_CLIENT, useValue: { messages: { create } } },
    { provide: ConfigService, useValue: new ConfigService(settings) },
    { provide: getRepositoryToken(AiUsage), useValue: usage },
  ]
}

/**
 * The system prompt of a request the fake client was sent, as one text: a cached prompt is a
 * list of blocks (see `cachedSystem`), an uncached one plain text.
 */
export function systemText(request: { system?: string | Array<{ text: string }> }): string {
  const { system = '' } = request
  return typeof system === 'string' ? system : system.map((block) => block.text).join('\n\n')
}
