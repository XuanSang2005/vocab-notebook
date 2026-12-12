import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { WORD_LIMITS } from '../../types/word.ts'
import { TagInput } from './TagInput.tsx'
import { tagField } from './tags.ts'

/** A tiny form around the tag input that keeps its state, as the real form does. */
function TagForm({ tags = [], onSubmit }: { tags?: string[]; onSubmit?: () => void }) {
  const [value, setValue] = useState(() => tagField(tags))
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit?.()
      }}
    >
      <TagInput id="tags" label="Tags" value={value} onChange={setValue} />
      <button type="submit">Save</button>
    </form>
  )
}

const input = () => screen.getByRole('textbox', { name: /tags/i })

/** The text of every chip, in order. */
function chips() {
  const list = screen.queryByRole('list', { name: 'Tags added' })
  return list
    ? within(list)
        .getAllByRole('listitem')
        .map((chip) => chip.textContent)
    : []
}

describe('TagInput', () => {
  it('adds a tag on Enter without submitting the form', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<TagForm onSubmit={onSubmit} />)

    await user.type(input(), 'travel{Enter}')

    expect(chips()).toEqual(['#travel'])
    expect(input()).toHaveValue('')
    expect(input()).toHaveFocus()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('does not submit the form on Enter in the empty input either', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<TagForm onSubmit={onSubmit} />)

    await user.type(input(), '{Enter}')

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('adds a tag when a comma is typed', async () => {
    const user = userEvent.setup()
    render(<TagForm />)

    await user.type(input(), 'travel,food')

    expect(chips()).toEqual(['#travel'])
    expect(input()).toHaveValue('food')
  })

  it('adds every finished tag of a pasted list', async () => {
    const user = userEvent.setup()
    render(<TagForm />)

    await user.click(input())
    await user.paste('travel, food, fun')

    expect(chips()).toEqual(['#travel', '#food'])
    expect(input()).toHaveValue('fun')
  })

  it('adds the typed tag when the field is left', async () => {
    const user = userEvent.setup()
    render(<TagForm />)

    await user.type(input(), 'travel')
    await user.tab()

    expect(chips()).toEqual(['#travel'])
    expect(input()).toHaveValue('')
  })

  it('removes the last tag on Backspace in the empty input', async () => {
    const user = userEvent.setup()
    render(<TagForm tags={['travel', 'food']} />)

    await user.type(input(), '{Backspace}')

    expect(chips()).toEqual(['#travel'])
  })

  it('keeps the chips when Backspace only deletes typed text', async () => {
    const user = userEvent.setup()
    render(<TagForm tags={['travel']} />)

    await user.type(input(), 'f{Backspace}')

    expect(chips()).toEqual(['#travel'])
    expect(input()).toHaveValue('')
  })

  it('removes a tag with its remove button and moves focus back to the input', async () => {
    const user = userEvent.setup()
    render(<TagForm tags={['travel', 'food']} />)

    await user.click(screen.getByRole('button', { name: 'Remove tag travel' }))

    expect(chips()).toEqual(['#food'])
    expect(input()).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Removed tag travel.')
  })

  it('normalises what is typed', async () => {
    const user = userEvent.setup()
    render(<TagForm />)

    await user.type(input(), '  #Phrasal   Verbs  {Enter}')

    expect(chips()).toEqual(['#phrasal-verbs'])
  })

  it('ignores a tag that is already there', async () => {
    const user = userEvent.setup()
    render(<TagForm tags={['travel']} />)

    await user.type(input(), '#Travel{Enter}')

    expect(chips()).toEqual(['#travel'])
    expect(input()).toHaveValue('')
    expect(input()).not.toHaveAttribute('aria-invalid')
  })

  it('explains an invalid tag and keeps the text so it can be fixed', async () => {
    const user = userEvent.setup()
    render(<TagForm />)

    await user.type(input(), 'c++{Enter}')

    expect(chips()).toEqual([])
    expect(input()).toHaveValue('c++')
    expect(input()).toHaveAttribute('aria-invalid', 'true')
    expect(input()).toHaveAccessibleDescription(/only letters a to z, numbers and single hyphens/i)

    // The message goes away as soon as the user starts fixing the text.
    await user.type(input(), '{Backspace}{Backspace}')
    expect(input()).not.toHaveAttribute('aria-invalid')

    await user.type(input(), '{Enter}')
    expect(chips()).toEqual(['#c'])
  })

  it('explains a tag that is too long', async () => {
    const user = userEvent.setup()
    render(<TagForm />)

    await user.type(input(), `${'a'.repeat(WORD_LIMITS.tagMax + 1)}{Enter}`)

    expect(chips()).toEqual([])
    expect(input()).toHaveAccessibleDescription(/24 characters at most/i)
  })

  it('accepts a tag of exactly the longest length', async () => {
    const user = userEvent.setup()
    render(<TagForm />)
    const longest = 'a'.repeat(WORD_LIMITS.tagMax)

    await user.type(input(), `${longest}{Enter}`)

    expect(chips()).toEqual([`#${longest}`])
  })

  it('says so when the tag limit is reached', async () => {
    const user = userEvent.setup()
    const full = Array.from({ length: WORD_LIMITS.tagsMax }, (_, index) => `tag-${index + 1}`)
    render(<TagForm tags={full} />)

    await user.type(input(), 'one-more{Enter}')

    expect(chips()).toHaveLength(WORD_LIMITS.tagsMax)
    expect(input()).toHaveValue('one-more')
    expect(input()).toHaveAccessibleDescription(/8 tags at most/i)

    // Removing a tag makes room, and the same text can then be added.
    await user.click(screen.getByRole('button', { name: 'Remove tag tag-1' }))
    await user.type(input(), '{Enter}')
    expect(chips()).toContain('#one-more')
  })
})
