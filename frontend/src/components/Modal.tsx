import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'

interface ModalProps {
  open: boolean
  /** Called when the user closes the pop-up: Escape, the backdrop, or a button inside it. */
  onClose: () => void
  /** The id of the heading that names the pop-up, for screen readers. */
  labelledBy: string
  /** The id of the element that should take the keyboard focus when the pop-up opens. */
  focusId?: string
  /** Width of the pop-up, as a max-width class. */
  width?: string
  children: ReactNode
}

/**
 * A pop-up over the page, built on the browser's own <dialog>: it keeps the keyboard focus
 * inside, closes on Escape, and hands the focus back to the button that opened it.
 *
 * The children stay mounted while it is closed, so anything typed inside is still there when
 * it opens again.
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  focusId,
  width = 'max-w-[37rem]',
  children,
}: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element || element.open === open) return

    if (open) {
      // `showModal` is missing in some test environments; the plain attribute still shows it.
      if (typeof element.showModal === 'function') element.showModal()
      else element.setAttribute('open', '')
      if (focusId) document.getElementById(focusId)?.focus()
    } else if (typeof element.close === 'function') {
      element.close()
    } else {
      element.removeAttribute('open')
    }
  }, [open, focusId])

  /** A click on the dimmed area around the content closes the pop-up. */
  const closeFromBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    const target = event.target as HTMLElement
    if (target === event.currentTarget || target.dataset.backdrop !== undefined) onClose()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={labelledBy}
      // Fires when the browser closes it (Escape), so the page's state can follow.
      onClose={onClose}
      onClick={closeFromBackdrop}
      className={`m-auto max-h-[calc(100svh-1rem)] w-full overflow-y-auto bg-transparent text-ink backdrop:bg-ink/15 backdrop:backdrop-blur-[3px] ${width}`}
    >
      {/* Generous room around the content, so its soft shadow fades out before the dialog's
          edge instead of being cut off there; clicking here closes too.
          The pop-in plays each time the dialog is shown. */}
      <div data-backdrop className="animate-pop px-4 pt-6 pb-16 [animation-duration:0.3s] sm:px-10">
        {children}
      </div>
    </dialog>
  )
}
