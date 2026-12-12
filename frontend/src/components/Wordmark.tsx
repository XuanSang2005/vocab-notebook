/** The product name, set as a dictionary headword with a highlighter stroke. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-display tracking-tight text-ink ${className}`}>
      <em className="bg-[linear-gradient(transparent_55%,var(--color-butter)_55%_92%,transparent_92%)] px-0.5">
        vocab
      </em>{' '}
      notebook
    </span>
  )
}
