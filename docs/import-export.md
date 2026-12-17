# Import and export

Words can be imported from a topic's page (**Import**) or the account menu (**Import words**),
and exported from a topic's page (**Export**) or the account menu (**Export all words**). The
code is in `frontend/src/components/import-export/`; the import is saved by
`POST /api/words/import`.

## Import

Paste text or choose a `.csv`, `.tsv` or `.txt` file (UTF-8; a byte order mark is fine). Two
shapes are understood:

- **Quizlet export:** one card per line, the term, a separator, then the definition. Quizlet's
  default separator is a tab; its custom separators comma and semicolon work too (a definition
  may contain the separator, since everything after the first one is the definition).
- **CSV with a header row:** columns named `term` (or `word`, `front`), `meaning` (or
  `definition`, `back`), `example`, `ipa` (or `pronunciation`), `partOfSpeech` (or `pos`),
  `tags`, `notes` and `focus` (or `key words`), in any order and case. Key words that are not
  words of the term are left out, with a warning. Fields follow RFC 4180: quote a field to put the
  separator, line breaks or doubled quotes (`""`) in it. Tags are split at commas or semicolons
  when the cell has any, otherwise at spaces. Other columns are left out.

The separator (tab, comma or semicolon) is detected, or can be chosen. Before importing, a
preview shows each row and why it would be left out: no term or meaning, a field too long, a
term repeated in the file, or a term already in the chosen topic (the same term in another topic
is imported, with a note). At most 500 words go in one import, all or none.

## Export

- **For Anki** (`<topic>-anki.txt`): UTF-8, tab-separated, with Anki's header lines
  (`#separator:tab`, `#html:true`, `#notetype:Basic`, `#deck:<topic>`, `#columns:` naming
  Front, Back and Tags, `#tags column:3`), so Anki 2.1.54 or newer imports it with no setup
  (File › Import).
  Front: the term, with the pronunciation and part of speech under it. Back: the meaning, the
  example in italics, then the notes. The word's tags become Anki tags. Text is HTML-escaped and
  line breaks become `<br>`. Exporting all words puts each topic in its own deck inside
  "Inkling" (`#deck column:4`).
- **As CSV** (`<topic>.csv`): a header row with the import's column names, so the file can be
  imported again.
