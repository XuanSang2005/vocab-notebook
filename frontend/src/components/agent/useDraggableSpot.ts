import {
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'

/** Where the user last left the mascot, remembered in the browser. */
const SPOT_KEY = 'vocab-notebook:agent-spot'

/** How far (in pixels) a press must travel before it counts as a drag and not a click. */
const DRAG_START = 6

/** How far one press of an arrow key moves the mascot, in pixels. */
const KEY_STEP = 24

/** The top bar's height plus a little air: the chat window never goes above this line. */
const TOP_LIMIT = 88

/** The space kept between the chat window and the edges of the screen. */
const EDGE = 12

/**
 * A place on the screen, as shares (0 to 1) of the room the mascot has to move in: `x` 0 is
 * the left edge and 1 the right; `y` 0 is the top and 1 the bottom. Shares, not pixels, so
 * the place still makes sense after the window is resized.
 */
interface Spot {
  x: number
  y: number
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

function readSpot(): Spot | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(SPOT_KEY) ?? 'null') as Spot | null
    if (stored && Number.isFinite(stored.x) && Number.isFinite(stored.y)) {
      return { x: clamp(stored.x, 0, 1), y: clamp(stored.y, 0, 1) }
    }
  } catch {
    // Unreadable or blocked storage: the mascot starts in its corner.
  }
  return null
}

function saveSpot(spot: Spot) {
  try {
    window.localStorage.setItem(SPOT_KEY, JSON.stringify(spot))
  } catch {
    // Without storage the place is simply forgotten on reload.
  }
}

const watchWindowSize = (notify: () => void) => {
  window.addEventListener('resize', notify)
  return () => window.removeEventListener('resize', notify)
}
const windowSize = () => `${window.innerWidth}x${window.innerHeight}`

/**
 * Lets the mascot be dragged anywhere on the screen (or moved with the arrow keys), keeps it
 * inside the window, remembers where it was left, and works out where the chat window fits
 * beside it.
 *
 * Returns:
 * - `mascotStyle`: where to put the mascot (`position: fixed` is up to the caller).
 * - `panelStyle`: where to put the chat window, also in window coordinates.
 * - `hintOnRight`: whether there is room for the little speech bubble on the mascot's right.
 * - `dragging`: true while the mascot is being dragged.
 * - `handlers`: spread these on the mascot's button.
 * - `wasDragged()`: call it in the button's click handler; true means the click was the end
 *   of a drag and should be ignored.
 */
export function useDraggableSpot() {
  const [spot, setSpot] = useState<Spot | null>(readSpot)
  const [dragging, setDragging] = useState(false)
  const [width, height] = useSyncExternalStore(watchWindowSize, windowSize).split('x').map(Number)

  // The mascot's size follows from its classes (w-11, or w-14 from the `sm` breakpoint) and
  // the shape of its drawing (80 by 204), so it does not have to be measured.
  const mascotWidth = width >= 640 ? 56 : 44
  const mascotHeight = (mascotWidth * 204) / 80
  const roomX = Math.max(0, width - mascotWidth)
  const roomY = Math.max(0, height - mascotHeight)

  // Until it is moved, the mascot stands in the bottom-left corner.
  const left = spot ? spot.x * roomX : width >= 640 ? 16 : 8
  const top = spot ? spot.y * roomY : roomY

  const press = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(
    null,
  )
  const endedDrag = useRef(false)

  const moveTo = (nextLeft: number, nextTop: number) => {
    const next = {
      x: roomX === 0 ? 0 : clamp(nextLeft, 0, roomX) / roomX,
      y: roomY === 0 ? 1 : clamp(nextTop, 0, roomY) / roomY,
    }
    setSpot(next)
    return next
  }

  const handlers = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return
      press.current = { x: event.clientX, y: event.clientY, left, top, moved: false }
      // Keep receiving the moves even when the pointer leaves the mascot. A browser may
      // refuse (the pointer is already gone); dragging then still works while over her.
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // Nothing to do.
      }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const start = press.current
      if (!start) return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (!start.moved && Math.hypot(dx, dy) < DRAG_START) return
      start.moved = true
      setDragging(true)
      moveTo(start.left + dx, start.top + dy)
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const start = press.current
      press.current = null
      if (!start?.moved) return
      setDragging(false)
      // The click that follows this release belongs to the drag, not to opening the chat.
      endedDrag.current = true
      saveSpot(moveTo(start.left + event.clientX - start.x, start.top + event.clientY - start.y))
    },
    onPointerCancel: () => {
      press.current = null
      setDragging(false)
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const step: Record<string, [number, number]> = {
        ArrowLeft: [-KEY_STEP, 0],
        ArrowRight: [KEY_STEP, 0],
        ArrowUp: [0, -KEY_STEP],
        ArrowDown: [0, KEY_STEP],
      }
      const move = step[event.key]
      if (!move) return
      event.preventDefault()
      saveSpot(moveTo(left + move[0], top + move[1]))
    },
  }

  /** True once after a drag ends, so the click that ends it can be told from a real click. */
  const wasDragged = () => {
    const dragged = endedDrag.current
    endedDrag.current = false
    return dragged
  }

  // --- Where the chat window goes ---
  const onLeftHalf = left + mascotWidth / 2 < width / 2
  const inBottomHalf = top + mascotHeight / 2 > height / 2
  const panelWidth = Math.min(352, width - 2 * EDGE)
  // Beside the mascot, on the side with more room, but never off the screen.
  const panelLeft = clamp(
    onLeftHalf ? left + mascotWidth + 8 : left - 8 - panelWidth,
    EDGE,
    Math.max(EDGE, width - panelWidth - EDGE),
  )
  // On a narrow screen "beside" would cover the mascot; then it goes above or below instead.
  const covers = panelLeft < left + mascotWidth + 4 && panelLeft + panelWidth > left - 4

  const panelStyle: CSSProperties = { left: panelLeft, width: panelWidth }
  if (inBottomHalf) {
    const bottomEdge = covers ? top - 8 : Math.min(top + mascotHeight, height - 16)
    panelStyle.bottom = height - bottomEdge
    panelStyle.maxHeight = clamp(bottomEdge - TOP_LIMIT, 200, 512)
  } else {
    const topEdge = covers ? top + mascotHeight + 8 : Math.max(top, TOP_LIMIT)
    panelStyle.top = topEdge
    panelStyle.maxHeight = clamp(height - 16 - topEdge, 200, 512)
  }

  return {
    mascotStyle: { left, top } satisfies CSSProperties,
    panelStyle,
    hintOnRight: onLeftHalf,
    dragging,
    handlers,
    wasDragged,
  }
}
