import { FinalCall } from './sections/FinalCall.tsx'
import { Hero } from './sections/Hero.tsx'
import { Nav } from './sections/Nav.tsx'
import { TagShelf } from './sections/TagShelf.tsx'
import { WordRiver } from './sections/WordRiver.tsx'
import { WordStory } from './sections/WordStory.tsx'

/**
 * The public front door. `data-landing` switches the document to the light paper theme
 * (see global.css). Uses `overflow-x-clip`, not `hidden`, so sticky sections keep working.
 */
export function LandingPage() {
  return (
    <div
      data-landing
      className="relative overflow-x-clip bg-paper font-sans text-ink selection:bg-butter"
    >
      <Nav />
      <main>
        <Hero />
        <WordStory />
        <WordRiver />
        <TagShelf />
        <FinalCall />
      </main>
    </div>
  )
}
