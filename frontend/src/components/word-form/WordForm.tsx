import { AGENT_CONNECTED } from '../../api/agent.ts'
import { MemoryAid } from '../memory-aid/MemoryAid.tsx'
import type { Topic } from '../../types/topic.ts'
import { WORD_LIMITS, type PartOfSpeech, type Word } from '../../types/word.ts'
import { DuplicateNotice } from './DuplicateNotice.tsx'
import { FILL_NAMES, isFillField, type FillField } from './fill.ts'
import { PartOfSpeechSelect } from './PartOfSpeechSelect.tsx'
import { partOfSpeechLabel } from './partOfSpeech.ts'
import { PennyFill } from './PennyFill.tsx'
import { PennyOffer } from './PennyMark.tsx'
import { SheetMarks, SheetPad } from './SheetPaper.tsx'
import { SpellingSuggestions } from './SpellingSuggestions.tsx'
import { TagInput } from './TagInput.tsx'
import { TextField } from './TextField.tsx'
import { TopicSelect } from './TopicSelect.tsx'
import { useWordForm } from './useWordForm.ts'
import { WordFormFooter } from './WordFormFooter.tsx'
import type { TextFieldName, WordFormValues } from './wordInput.ts'

interface WordFormProps {
  /** The word to change. Leave it out to add a new word. */
  word?: Word
  /** The user's topics, for the "Topic" field. The field is left out when there are none. */
  topics?: Topic[]
  /** The topic a new word starts in, for example the topic page it is added from. */
  defaultTopicId?: string | null
  /** What a new word's fields start with, for example a word picked up on another site. */
  initial?: Partial<WordFormValues>
  /**
   * Called once the word is saved and the "kept" stamp has shown. Without it the form opens
   * the saved word's page.
   */
  onSaved?: (saved: Word) => void
  /**
   * Adds a "Save & add another" button (new words only): it saves, then clears the text for
   * the next word, keeping the topic and the tags, and calls this instead of `onSaved`.
   */
  onSavedAndNext?: (saved: Word) => void
  /**
   * Starts the id of every input (see `fieldIds`). Two forms in one page, such as the edit
   * page and the top bar's pop-up, need different ones.
   */
  idPrefix?: string
  /** Called by the Cancel button. Without it Cancel is a link back to the previous page. */
  onCancel?: () => void
  /**
   * The small, plain look for the pop-up: labels above the fields, smaller text, and no
   * paper of its own (the pop-up draws the card around it).
   */
  compact?: boolean
}

/**
 * The form for one word. Its full look is a sheet of the notebook that is written on
 * directly (the edit page); `compact` gives the small plain version for the pop-up.
 * Without `word` it adds a new word; with `word` it starts filled in and saves changes to it.
 */
export function WordForm({
  word,
  topics = [],
  defaultTopicId = null,
  initial,
  onSaved,
  onSavedAndNext,
  onCancel,
  compact = false,
  idPrefix = 'word',
}: WordFormProps) {
  const form = useWordForm({ word, defaultTopicId, initial, onSaved, onSavedAndNext, idPrefix })
  const { ids, values, tags, setTags, topicId, setTopicId, penny, save } = form

  /** Penny's proposal for a field the learner had filled in, with its "Use" button. */
  const offerFor = (field: FillField) => {
    const suggestion = penny.offers[field]
    if (suggestion === undefined) return undefined
    return (
      <div className={compact ? undefined : 'text-sm'}>
        <PennyOffer
          field={FILL_NAMES[field]}
          suggestion={
            field === 'partOfSpeech' ? partOfSpeechLabel(suggestion as PartOfSpeech) : suggestion
          }
          onUse={() => penny.writeFromPenny({ [field]: suggestion })}
        />
      </div>
    )
  }

  /** The props every text field needs, built from the field's name. */
  const textField = (name: TextFieldName) => ({
    id: ids[name],
    value: values[name],
    onChange: (text: string) => form.changeText(name, text),
    onBlur: () => form.leave(name),
    error: form.errorOf(name),
    filledByPenny: isFillField(name) && penny.filledByPenny.includes(name),
    notice: isFillField(name) ? offerFor(name) : undefined,
  })

  /** The "Part of speech" list's props. */
  const partOfSpeechField = {
    id: ids.partOfSpeech,
    value: values.partOfSpeech,
    onChange: (value: WordFormValues['partOfSpeech']) => form.changePartOfSpeech(value),
    filledByPenny: penny.filledByPenny.includes('partOfSpeech'),
    notice: offerFor('partOfSpeech'),
  }

  // "Fill with Penny", under the term.
  const pennyFill = AGENT_CONNECTED && (
    <PennyFill
      status={penny.status}
      message={penny.message}
      canFill={values.term.trim() !== ''}
      onFill={() => void penny.fillWithPenny()}
      meanings={penny.meaningChoices}
      currentMeaning={values.meaning}
      onPickMeaning={(meaning) => penny.writeFromPenny({ meaning })}
      compact={compact}
    />
  )

  // "Suggest a memory aid", under the notes. Penny's ideas go into the notes only when the
  // learner adds them, under what is there, and are saved with the word like anything typed.
  const memoryAid = AGENT_CONNECTED && (
    <MemoryAid
      term={values.term}
      meaning={values.meaning}
      partOfSpeech={values.partOfSpeech}
      example={values.example}
      notes={values.notes}
      onAdd={form.setNotes}
      compact={compact}
    />
  )

  // Penny's corrections, when she has some: drawn above the form's buttons.
  const suggestions = save.issues.length > 0 && (
    <SpellingSuggestions
      issues={save.issues}
      typed={values}
      onUse={save.applySuggestion}
      onUseAll={save.applyAllSuggestions}
      onKeep={save.keepAsTyped}
      busy={save.saving}
    />
  )

  const footer = (
    <WordFormFooter
      word={word}
      save={save}
      canAddAnother={form.canAddAnother}
      onCancel={onCancel}
      compact={compact}
    />
  )

  const duplicateNotice = form.duplicate && <DuplicateNotice word={form.duplicate} />
  // Key words matter only for a phrase; the field stays while it holds something.
  const showKeyWords = values.term.trim().includes(' ') || values.focus.trim() !== ''

  if (compact) {
    return (
      // `noValidate`: the messages below replace the browser's own pop-up bubbles.
      <form
        noValidate
        onSubmit={save.handleSubmit}
        onKeyDown={save.saveWithShortcut}
        aria-label={word ? 'Edit word' : 'New word'}
        className="relative"
      >
        <div className="space-y-4 px-6 pt-4 pb-5">
          <TextField
            {...textField('term')}
            notice={duplicateNotice}
            label="Word or phrase"
            placeholder="new word"
            max={WORD_LIMITS.termMax}
            autoFocus={!word}
            compact
            inputClassName="text-base"
          />
          {pennyFill}
          {showKeyWords && (
            <TextField
              {...textField('focus')}
              {...KEY_WORDS_FIELD}
              compact
              inputClassName="text-base"
            />
          )}
          <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2">
            <TextField
              {...textField('ipa')}
              label="Pronunciation"
              placeholder="/ˈæp.əl/"
              max={WORD_LIMITS.ipaMax}
              optional
              compact
              inputClassName="h-9 text-base"
            />
            <PartOfSpeechSelect {...partOfSpeechField} compact />
          </div>
          <TextField
            {...textField('meaning')}
            label="Meaning"
            placeholder="what it means, in your own words"
            max={WORD_LIMITS.meaningMax}
            multiline
            compact
            inputClassName="text-base leading-normal"
          />
          <TextField
            {...textField('example')}
            label="Example"
            placeholder="a sentence that uses it"
            max={WORD_LIMITS.exampleMax}
            multiline
            optional
            compact
            inputClassName="text-base leading-normal"
          />
          {form.notesOpen ? (
            <TextField
              {...textField('notes')}
              {...NOTES_FIELD}
              autoFocus={!word?.notes && !initial?.notes}
              compact
              inputClassName="text-base leading-normal"
            />
          ) : (
            <button
              type="button"
              onClick={form.openNotes}
              className="-my-1 inline-flex min-h-9 items-center gap-1.5 rounded-full text-sm font-medium text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
            >
              <span aria-hidden className="text-base leading-none">
                +
              </span>
              Add notes
            </button>
          )}
          {form.notesOpen && memoryAid}
          {topics.length > 0 && (
            <TopicSelect
              id={ids.topic}
              topics={topics}
              value={topicId}
              onChange={setTopicId}
              compact
            />
          )}
          <TagInput id={ids.tags} label="Tags" value={tags} onChange={setTags} compact />
          {suggestions}
        </div>

        {footer}
      </form>
    )
  }

  return (
    <SheetPad>
      {/* `noValidate`: the messages below replace the browser's own pop-up bubbles. */}
      <form
        noValidate
        onSubmit={save.handleSubmit}
        onKeyDown={save.saveWithShortcut}
        aria-label={word ? 'Edit word' : 'New word'}
        className="relative overflow-hidden rounded-[2rem] bg-white shadow-[0_50px_100px_-50px_rgba(109,92,232,0.5)] ring-1 ring-ink/5"
      >
        <SheetMarks dateLabel={form.dateLabel} />

        <div className="relative space-y-7 pt-14 pr-6 pb-10 pl-14 md:space-y-9 md:pt-16 md:pr-12 md:pb-12 md:pl-0">
          <TextField
            {...textField('term')}
            notice={duplicateNotice}
            label="Word or phrase"
            placeholder="new word"
            max={WORD_LIMITS.termMax}
            autoFocus={!word}
            inputClassName="font-display text-3xl leading-tight tracking-tight md:text-4xl"
            labelClassName="md:pt-2.5"
          />
          {pennyFill && <div className="-mt-4 md:-mt-6 md:pl-57">{pennyFill}</div>}
          {showKeyWords && (
            <TextField {...textField('focus')} {...KEY_WORDS_FIELD} inputClassName="text-lg" />
          )}
          <TextField
            {...textField('ipa')}
            label="Pronunciation"
            placeholder="/ˈæp.əl/"
            max={WORD_LIMITS.ipaMax}
            optional
            inputClassName="text-lg"
          />
          <PartOfSpeechSelect {...partOfSpeechField} />
          <TextField
            {...textField('meaning')}
            label="Meaning"
            placeholder="what it means, in your own words"
            max={WORD_LIMITS.meaningMax}
            multiline
            inputClassName="text-lg leading-normal"
          />
          <TextField
            {...textField('example')}
            label="Example"
            placeholder="a sentence that uses it"
            max={WORD_LIMITS.exampleMax}
            multiline
            optional
            inputClassName="text-lg leading-normal text-grape"
          />
          <TextField
            {...textField('notes')}
            {...NOTES_FIELD}
            inputClassName="text-lg leading-normal"
          />
          {memoryAid && <div className="-mt-4 md:-mt-6 md:pl-57">{memoryAid}</div>}
          {topics.length > 0 && (
            <TopicSelect id={ids.topic} topics={topics} value={topicId} onChange={setTopicId} />
          )}
          <TagInput id={ids.tags} label="Tags" value={tags} onChange={setTags} />
          {suggestions && <div className="md:pl-57">{suggestions}</div>}
        </div>

        {footer}
      </form>
    </SheetPad>
  )
}

/** What the notes field looks like in both forms. */
const NOTES_FIELD = {
  label: 'Notes',
  placeholder: 'a memory trick, words it goes with, where you met it',
  max: WORD_LIMITS.notesMax,
  multiline: true,
  optional: true,
}

/** What the key words field looks like in both forms. */
const KEY_WORDS_FIELD = {
  label: 'Key words',
  hint: 'The part of the phrase you most need to remember, such as “meet” in “meet hygiene standards”. Review gaps ask only for it. Leave it empty and Penny picks it before your review.',
  placeholder: 'the words to practise',
  max: WORD_LIMITS.focusMax,
  optional: true,
}
