interface DialogHeaderProps {
  /** The heading's id, which the pop-up is labelled by. */
  id: string
  title: string
  onClose: () => void
}

/** The top of the import and export pop-ups: the title and a round close button. */
export function DialogHeader({ id, title, onClose }: DialogHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-4 pt-4 pr-4 pl-6">
      <h2 id={id} className="font-display text-xl tracking-[-0.01em]">
        {title}
      </h2>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="relative grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors duration-200 before:absolute before:-inset-1 hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="size-4 fill-none stroke-current stroke-[1.75]"
        >
          <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
        </svg>
      </button>
    </header>
  )
}
