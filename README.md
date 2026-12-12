# Vocab Notebook

A web app for noting down every new vocabulary word: its meaning, an example, and tags.

Built with React, TypeScript and Vite. Tested with Vitest and Testing Library.

## Getting started

Requires Node 24 or newer (see `.nvmrc`).

```sh
npm install
npm run dev
```

## Scripts

| Command          | What it does                                           |
| ---------------- | ------------------------------------------------------ |
| `npm run dev`    | Start the dev server                                   |
| `npm run build`  | Type-check and build for production into `dist/`       |
| `npm run test`   | Run tests once (`npm run test:watch` to watch)         |
| `npm run lint`   | Lint with oxlint                                       |
| `npm run format` | Format all files with Prettier                         |
| `npm run check`  | Typecheck + lint + format check + tests (CI runs this) |

## Project structure

```
src/
├── main.tsx              Entry point: mounts <App /> into index.html
├── app/                  App shell: top-level layout, composes features
│   ├── App.tsx
│   ├── App.css
│   └── App.test.tsx
├── features/             One folder per feature, each self-contained
│   └── vocabulary/       Everything about words: types, storage, UI
│       ├── index.ts      Public API: the only file other code imports from
│       └── types.ts      The Word type
├── styles/
│   └── global.css        Design tokens and base element styles only
└── test/
    └── setup.ts          Test setup shared by all tests
```

### Where to fix a bug

| Symptom                                                    | Look in                               |
| ---------------------------------------------------------- | ------------------------------------- |
| Page layout or app title is wrong                          | `src/app/`                            |
| Something about words (adding, listing, saving, searching) | `src/features/vocabulary/`            |
| Colors, fonts or spacing everywhere                        | `src/styles/global.css`               |
| App does not start / blank page                            | `src/main.tsx`, `index.html`          |
| Tests fail to run at all                                   | `src/test/setup.ts`, `vite.config.ts` |

### Conventions

- **Features own their code.** A feature folder holds its components, logic, styles and tests.
  Code outside a feature imports only from that feature's `index.ts`.
- **Tests sit next to the code** they test, named `*.test.ts(x)`.
- **Styles sit next to their component** (`Thing.tsx` + `Thing.css`); `global.css` is for tokens only.
- **Shared code** used by two or more features goes in `src/shared/` (create it when first needed).
