import { useEffect, type RefObject } from 'react'

/** How far away (in pixels) the pointer must be before an eye turns fully towards it. */
const FULL_TURN_DISTANCE = 220

/**
 * Makes a drawn character's eyes follow the mouse pointer.
 *
 * Inside the SVG, each pupil is an element marked `data-pupil` placed right after its
 * eyeball, with `data-reach` saying how far (in the drawing's units) it may move.
 *
 * Pass `fixed` to make the eyes look one way instead (x and y from -1 to 1, for example
 * `{ x: 0, y: -1 }` for straight up); the pointer is ignored while it is set.
 */
export function useEyesFollowPointer(
  drawing: RefObject<SVGSVGElement | null>,
  fixed?: { x: number; y: number } | null,
) {
  const fixedX = fixed?.x
  const fixedY = fixed?.y

  useEffect(() => {
    const svg = drawing.current
    if (!svg) return
    const pupils = () => svg.querySelectorAll<SVGElement>('[data-pupil]')
    const reachOf = (pupil: SVGElement) => Number(pupil.dataset.reach) || 0

    if (fixedX !== undefined && fixedY !== undefined) {
      for (const pupil of pupils()) {
        const reach = reachOf(pupil)
        pupil.style.translate = `${(fixedX * reach).toFixed(2)}px ${(fixedY * reach).toFixed(2)}px`
      }
      return
    }

    // Moved by hand on the elements, not through React state: this runs on every pointer move.
    let frame = 0
    let pointer = { x: 0, y: 0 }
    const aim = () => {
      frame = 0
      for (const pupil of pupils()) {
        const eyeball = pupil.previousElementSibling
        if (!eyeball) continue
        const box = eyeball.getBoundingClientRect()
        const dx = pointer.x - (box.left + box.width / 2)
        const dy = pointer.y - (box.top + box.height / 2)
        const distance = Math.hypot(dx, dy) || 1
        const reach = reachOf(pupil) * Math.min(1, distance / FULL_TURN_DISTANCE)
        pupil.style.translate = `${((dx / distance) * reach).toFixed(2)}px ${((dy / distance) * reach).toFixed(2)}px`
      }
    }
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      pointer = { x: event.clientX, y: event.clientY }
      if (!frame) frame = requestAnimationFrame(aim)
    }

    for (const pupil of pupils()) pupil.style.translate = '0px 0px'
    window.addEventListener('pointermove', follow, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', follow)
    }
  }, [drawing, fixedX, fixedY])
}
