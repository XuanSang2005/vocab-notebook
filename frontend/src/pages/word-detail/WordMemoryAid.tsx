import { AGENT_CONNECTED } from '../../api/agent.ts'
import { wordsApi } from '../../api/words.ts'
import { MemoryAid } from '../../components/memory-aid/MemoryAid.tsx'
import type { Word } from '../../types/word.ts'

interface WordMemoryAidProps {
  word: Word
  /** Called with the word as saved, so the page shows the new notes. */
  onSaved: (word: Word) => void
}

/**
 * "Suggest a memory aid" on the word's page. There is no form here, so adding saves at once
 * (PATCH /api/words/:id). The rest of the word goes with it as the page shows it, since the
 * update takes a whole word; only the notes change. Left out, space and all, while Penny is
 * not set up.
 */
export function WordMemoryAid({ word, onSaved }: WordMemoryAidProps) {
  if (!AGENT_CONNECTED) return null
  return (
    <div className="mt-6">
      <MemoryAid
        term={word.term}
        meaning={word.meaning}
        partOfSpeech={word.partOfSpeech}
        example={word.example}
        notes={word.notes ?? ''}
        onAdd={async (notes) => {
          const { term, meaning, example, tags, topicId } = word
          onSaved(await wordsApi.update(word.id, { term, meaning, example, tags, topicId, notes }))
        }}
      />
    </div>
  )
}
