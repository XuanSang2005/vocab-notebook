import { WORD_LIMITS } from '../words/word.rules'
import { MEMORY_AID_LIMITS, readMemoryAid } from './memory-aid.rules'

/** A good answer for "benevolent", as the AI would write it. */
const BENEVOLENT = {
  isEnglish: true,
  mnemonic: 'Bene như "bên em": người tốt bụng luôn ở bên em.',
  parts: [
    { part: 'bene-', meaning: 'tốt' },
    { part: '-vol-', meaning: 'muốn' },
    { part: '-ent', meaning: '(tính từ)' },
  ],
  collocations: ['benevolent smile', 'benevolent ruler', 'a benevolent gesture'],
}

const read = (answer: object | string, term = 'benevolent') =>
  readMemoryAid(typeof answer === 'string' ? answer : JSON.stringify(answer), term)

describe('readMemoryAid', () => {
  it('keeps a good answer as it is', () => {
    expect(read(BENEVOLENT)).toEqual({
      mnemonic: 'Bene như "bên em": người tốt bụng luôn ở bên em.',
      parts: [
        { part: 'bene-', meaning: 'tốt' },
        { part: '-vol-', meaning: 'muốn' },
        { part: '-ent', meaning: '(tính từ)' },
      ],
      collocations: ['benevolent smile', 'benevolent ruler', 'a benevolent gesture'],
    })
  })

  it('trims text and squeezes runs of spaces and line breaks into one space', () => {
    const aid = read({
      ...BENEVOLENT,
      mnemonic: '  Bene   như\n"bên em".  ',
      collocations: ['  benevolent \n smile ', 'benevolent ruler'],
    })

    expect(aid).toMatchObject({
      mnemonic: 'Bene như "bên em".',
      collocations: ['benevolent smile', 'benevolent ruler'],
    })
  })

  it('cuts a long memory trick to its limit', () => {
    const aid = read({ ...BENEVOLENT, mnemonic: 'á'.repeat(400) })

    expect(aid).toMatchObject({ mnemonic: 'á'.repeat(MEMORY_AID_LIMITS.mnemonicMax) })
  })

  describe('word parts', () => {
    it('drops the whole breakdown when a part is not spelled in the word', () => {
      // "ex-" is not in "benevolent": a sign the breakdown is made up.
      const aid = read({
        ...BENEVOLENT,
        parts: [...BENEVOLENT.parts, { part: 'ex-', meaning: 'ra ngoài' }],
      })

      expect(aid).toMatchObject({ parts: [] })
    })

    it('drops a breakdown of only one part, or one that is the whole word', () => {
      expect(read({ ...BENEVOLENT, parts: [{ part: 'bene-', meaning: 'tốt' }] })).toMatchObject({
        parts: [],
      })
      expect(
        read({
          ...BENEVOLENT,
          parts: [
            { part: 'benevolent', meaning: 'nhân từ' },
            { part: '-ent', meaning: '(tính từ)' },
          ],
        }),
      ).toMatchObject({ parts: [] })
    })

    it('drops a breakdown with a part that is not a word part', () => {
      for (const part of ['bene vol', 'bene!', '', '-', 'a'.repeat(21)]) {
        const aid = read({
          ...BENEVOLENT,
          parts: [{ part, meaning: 'x' }, ...BENEVOLENT.parts],
        })
        expect(aid).toMatchObject({ parts: [] })
      }
    })

    it('drops a breakdown with a part that has no meaning', () => {
      const aid = read({
        ...BENEVOLENT,
        parts: [{ part: 'bene-', meaning: '  ' }, ...BENEVOLENT.parts.slice(1)],
      })

      expect(aid).toMatchObject({ parts: [] })
    })

    it('matches parts to the word whatever the case, and cuts long meanings', () => {
      const aid = read(
        {
          ...BENEVOLENT,
          parts: [
            { part: 'Bene-', meaning: 'b'.repeat(60) },
            { part: '-VOLENT', meaning: 'muốn' },
          ],
        },
        'Benevolent',
      )

      expect(aid).toMatchObject({
        parts: [
          { part: 'Bene-', meaning: 'b'.repeat(MEMORY_AID_LIMITS.partMeaningMax) },
          { part: '-VOLENT', meaning: 'muốn' },
        ],
      })
    })

    it('drops the breakdown when it has more parts than allowed', () => {
      const aid = read(
        {
          ...BENEVOLENT,
          parts: ['un-', 'bene-', '-vol-', '-ent', '-ly'].map((part) => ({ part, meaning: 'x' })),
        },
        'unbenevolently',
      )

      expect(aid).toMatchObject({ parts: [] })
    })

    it('treats a missing or broken list as no breakdown', () => {
      expect(read({ ...BENEVOLENT, parts: 'bene- + vol' })).toMatchObject({ parts: [] })
      expect(read({ ...BENEVOLENT, parts: [null, 7] })).toMatchObject({ parts: [] })
    })
  })

  describe('collocations', () => {
    it('drops repeats, lone words, too-long ones and non-text, and keeps at most five', () => {
      const aid = read({
        ...BENEVOLENT,
        collocations: [
          'benevolent smile',
          'Benevolent  Smile',
          'benevolent',
          `benevolent ${'x'.repeat(40)}`,
          42,
          '',
          'benevolent ruler',
          'benevolent society',
          'benevolent fund',
          'benevolent dictator',
          'benevolent nature',
        ],
      })

      expect(aid).toMatchObject({
        collocations: [
          'benevolent smile',
          'benevolent ruler',
          'benevolent society',
          'benevolent fund',
          'benevolent dictator',
        ],
      })
    })
  })

  it('says when the AI judged the term not to be English', () => {
    expect(read({ isEnglish: false, mnemonic: '', parts: [], collocations: [] })).toBe(
      'not-english',
    )
  })

  it.each([
    ['text that is not JSON', 'Bene means good'],
    ['JSON that is not an object', '"bene"'],
    ['null', 'null'],
    [
      'an answer with nothing in it',
      { isEnglish: true, mnemonic: ' ', parts: [], collocations: [] },
    ],
  ])('gives null for %s', (_case, answer) => {
    expect(read(answer)).toBeNull()
  })

  it('keeps an answer that has only collocations, or only a memory trick', () => {
    expect(read({ ...BENEVOLENT, mnemonic: '' })).toMatchObject({ mnemonic: '' })
    expect(read({ ...BENEVOLENT, collocations: [] })).toMatchObject({ collocations: [] })
  })

  it('stays within the notes field even at every limit, with room left for the learner', () => {
    // The longest aid, written as the app adds it to the notes (see the frontend's
    // components/memory-aid/memoryAidNotes.ts): one line each for the trick, the parts and
    // the collocations.
    const { mnemonicMax, partsMax, partMax, partMeaningMax, collocationsMax, collocationMax } =
      MEMORY_AID_LIMITS
    const parts = Array.from(
      { length: partsMax },
      () => `${'p'.repeat(partMax)} (${'m'.repeat(partMeaningMax)})`,
    )
    const lines = [
      `Memory: ${'t'.repeat(mnemonicMax)}`,
      `Parts: ${parts.join(' + ')}`,
      `Collocations: ${Array.from({ length: collocationsMax }, () => 'c'.repeat(collocationMax)).join(', ')}`,
    ]

    expect(lines.join('\n').length).toBeLessThanOrEqual(WORD_LIMITS.notesMax - 200)
  })
})
