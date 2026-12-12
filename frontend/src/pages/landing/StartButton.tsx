/** Where the "start" buttons lead: the notebook itself. */
export const NOTEBOOK_PATH = '/app'

interface StartButtonProps {
  children: string
  /** `solid` is the page's main call to action; `quiet` is the small one in the nav. */
  look?: 'solid' | 'quiet'
}

const LOOKS = {
  solid:
    'bg-grape px-7 py-4 text-lg text-white shadow-[0_14px_30px_-12px_rgba(109,92,232,0.7)] hover:-translate-y-0.5 hover:bg-[#5f4ee0] hover:shadow-[0_20px_36px_-12px_rgba(109,92,232,0.75)]',
  quiet: 'bg-grape/10 px-4 py-2 text-sm text-[#5546d6] hover:bg-grape/20',
}

/** A link into the notebook, styled as a button. */
export function StartButton({ children, look = 'solid' }: StartButtonProps) {
  return (
    <a
      href={NOTEBOOK_PATH}
      className={`group inline-flex items-center gap-2 rounded-full font-medium transition-[translate,box-shadow,background-color] duration-300 ease-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-grape ${LOOKS[look]}`}
    >
      {children}
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className={`transition-[translate] duration-300 ease-soft group-hover:translate-x-1 ${look === 'solid' ? 'size-5' : 'size-4'}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 10h12M11 5l5 5-5 5" />
      </svg>
    </a>
  )
}
