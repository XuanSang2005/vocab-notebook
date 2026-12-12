import { useEffect, useRef, type ReactNode } from 'react'
import { NotePaper } from '../../components/NotePaper.tsx'

/**
 * How the mascots feel, which follows what the user is doing in the form:
 * - `idle`: nothing focused; they watch the pointer.
 * - `watching`: typing an email; they follow the text.
 * - `shy`: typing a hidden password; nobody looks.
 * - `peeking`: the password is shown; they look.
 * - `sad`: the form was sent with a mistake in it.
 * - `happy`: signed in.
 */
export type Mood = 'idle' | 'watching' | 'shy' | 'peeking' | 'sad' | 'happy'

/** A point on the screen, in viewport pixels. */
export interface Point {
  x: number
  y: number
}

interface MascotSceneProps {
  mood: Mood
  /** Where the mascots should look. Null lets them follow the pointer. */
  gaze: Point | null
  /** Changes on every sign-in attempt, so the shake or hop plays again each time. */
  beat: number
  className?: string
}

const INK = '#322c52'

/** What the notebook page says in its speech bubble. */
const LINES: Record<Mood, string> = {
  idle: 'hello!',
  watching: "who's there?",
  shy: "we won't look",
  peeking: 'just a peek…',
  sad: 'hmm, try again',
  happy: 'welcome back!',
}

/** "Hello" on small notes, drifting above the mascots on wide screens. */
const GREETINGS = [
  { word: 'xin chào', from: 'Vietnamese', tone: 'bg-white', place: 'left-[9%] top-[9%] -rotate-6' },
  { word: 'bonjour', from: 'French', tone: 'bg-mint', place: 'right-[9%] top-[7%] rotate-5' },
  {
    word: 'hola',
    from: 'Spanish',
    tone: 'bg-butter',
    place: 'left-[30%] top-[25%] rotate-3 short:hidden',
  },
  {
    word: 'ciao',
    from: 'Italian',
    tone: 'bg-rose',
    place: 'right-[14%] top-[29%] -rotate-3 short:hidden',
  },
]

/** How far away (in pixels) something must be before an eye turns fully towards it. */
const FULL_TURN_DISTANCE = 240

/**
 * The animated half of the sign-in page: four stationery mascots that react to the form.
 * Decoration only, so it is hidden from screen readers.
 */
export function MascotScene({ mood, gaze, beat, className = '' }: MascotSceneProps) {
  const root = useRef<HTMLDivElement>(null)
  const pointer = useRef<Point | null>(null)

  // Turn every pupil towards the gaze point (or the pointer). Done by hand on the elements,
  // not through React state, because it runs on every pointer move.
  useEffect(() => {
    const scene = root.current
    if (!scene) return

    let frame = 0
    const aim = () => {
      frame = 0
      const target = gaze ?? pointer.current
      for (const pupil of scene.querySelectorAll<SVGCircleElement>('[data-pupil]')) {
        const eyeball = pupil.previousElementSibling
        if (!target || !eyeball) {
          pupil.style.translate = '0px 0px'
          continue
        }
        const box = eyeball.getBoundingClientRect()
        const dx = target.x - (box.left + box.width / 2)
        const dy = target.y - (box.top + box.height / 2)
        const distance = Math.hypot(dx, dy) || 1
        const reach = Number(pupil.dataset.reach) * Math.min(1, distance / FULL_TURN_DISTANCE)
        pupil.style.translate = `${((dx / distance) * reach).toFixed(2)}px ${((dy / distance) * reach).toFixed(2)}px`
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(aim)
    }
    const followPointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      pointer.current = { x: event.clientX, y: event.clientY }
      schedule()
    }

    schedule()
    window.addEventListener('pointermove', followPointer, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', followPointer)
    }
  }, [gaze])

  const shy = mood === 'shy'
  const line = LINES[mood]
  const bubbleWidth = 44 + line.length * 12.5

  return (
    <div
      ref={root}
      aria-hidden
      className={`relative overflow-hidden bg-[linear-gradient(165deg,var(--color-lilac),var(--color-sky)_55%,var(--color-mint))] ${className}`}
    >
      <div className="absolute -top-24 -left-24 size-[22rem] animate-drift rounded-full bg-white/50 blur-3xl" />
      <div className="absolute -right-20 bottom-[20%] size-[20rem] animate-drift-slow rounded-full bg-rose/60 blur-3xl" />
      <div className="absolute inset-0 bg-[radial-gradient(circle,rgba(50,44,82,0.14)_1px,transparent_1.5px)] [mask-image:linear-gradient(black,transparent_75%)] bg-[size:26px_26px]" />

      <div className="hidden lg:block">
        {GREETINGS.map((greeting, i) => (
          <div key={greeting.word} className={`absolute ${greeting.place}`}>
            <div className="animate-bob" style={{ animationDelay: `${i * -1.9}s` }}>
              <NotePaper
                tone={greeting.tone}
                className="py-3 pr-5 shadow-[0_18px_36px_-20px_rgba(109,92,232,0.5)]"
              >
                <p className="font-display text-2xl leading-none tracking-tight text-ink">
                  {greeting.word}
                </p>
                <p className="mt-1 font-hand text-lg leading-none text-grape">{greeting.from}</p>
              </NotePaper>
            </div>
          </div>
        ))}
      </div>

      {/* The mascots stand on the bottom edge. Sizes below are in the drawing's own units. */}
      <svg
        viewBox="-16 0 684 470"
        preserveAspectRatio="xMidYMax meet"
        className="absolute inset-x-0 bottom-0 mx-auto h-full max-h-[35rem] w-full max-w-[46rem]"
      >
        {/* Notebook page */}
        <Mascot x={335} tilt={-3} mood={mood} beat={beat} order={1} shyPose="-rotate-6">
          <rect
            x="-82"
            y="-332"
            width="164"
            height="332"
            rx="22"
            fill="#fff"
            stroke={INK}
            strokeOpacity="0.08"
          />
          <line x1="-48" y1="-332" x2="-48" y2="0" stroke="#ee86ad" strokeOpacity="0.5" />
          {[-270, -170, -70].map((y) => (
            <circle key={y} cx="-65" cy={y} r="6" fill="#e3dafc" />
          ))}
          {[
            [-140, 92],
            [-112, 70],
            [-84, 84],
          ].map(([y, width]) => (
            <rect key={y} x="-30" y={y} width={width} height="7" rx="3.5" fill="#e9e3fb" />
          ))}
          <circle cx="-22" cy="-200" r="9" fill="#ffd6e4" />
          <circle cx="58" cy="-200" r="9" fill="#ffd6e4" />
          <Eye x={-6} y={-236} r={15} closed={shy} outlined blinkAfter={0.4} />
          <Eye x={42} y={-236} r={15} closed={shy} outlined blinkAfter={0.4} />
          <Mouth x={18} y={-203} mood={mood} />
        </Mascot>

        {/* Pencil, standing on its eraser */}
        <Mascot x={470} tilt={4} mood={mood} beat={beat} order={2} shyPose="rotate-6">
          <polygon points="-34,-272 34,-272 0,-338" fill="#ffd9c0" />
          <polygon points="-11,-317 11,-317 0,-338" fill="#6d5ce8" />
          <rect x="-34" y="-272" width="68" height="222" fill="#ffdf80" />
          <rect x="-11" y="-272" width="22" height="222" fill="#ffeaa8" />
          <rect x="-34" y="-52" width="68" height="20" fill="#cdc6ea" />
          <path d="M-34 -32H34V-10Q34 0 24 0H-24Q-34 0 -34 -10Z" fill="#ffb3cb" />
          {/* When shy the pencil turns its back: the face fades out. */}
          <g className={`transition-opacity duration-300 ${shy ? 'opacity-0' : 'opacity-100'}`}>
            <Eye x={-14} y={-196} r={12} closed={false} blinkAfter={2.1} />
            <Eye x={14} y={-196} r={12} closed={false} blinkAfter={2.1} />
            <Mouth x={0} y={-168} mood={mood} size={11} />
          </g>
        </Mascot>

        {/* Ink blob */}
        <Mascot x={172} tilt={0} mood={mood} beat={beat} order={0} shyPose="translate-y-[128px]">
          <path d="M-126 0C-126 -96 -82 -172 0 -172C82 -172 126 -96 126 0Z" fill="#a99cf5" />
          <path
            d="M-78 -112C-66 -138 -44 -152 -22 -156"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.45"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <circle cx="-74" cy="-66" r="12" fill="#ffd6e4" fillOpacity="0.7" />
          <circle cx="66" cy="-66" r="12" fill="#ffd6e4" fillOpacity="0.7" />
          <Eye x={-36} y={-96} r={18} closed={false} blinkAfter={3.3} />
          <Eye x={30} y={-96} r={18} closed={false} blinkAfter={3.3} />
          <Mouth x={-3} y={-58} mood={mood} size={18} />
        </Mascot>

        {/* Sticky note */}
        <Mascot x={556} tilt={6} mood={mood} beat={beat} order={3} shyPose="rotate-3">
          <path d="M-60 -122H60V-30L32 0H-60Z" fill="#ffc2a3" />
          <path d="M60 -30H32V0Z" fill="#ffe4d4" />
          <Eye x={-22} y={-74} r={13} closed={shy} blinkAfter={1.2} />
          <Eye x={18} y={-74} r={13} closed={shy} blinkAfter={1.2} />
          <Mouth x={-2} y={-44} mood={mood} size={12} />
        </Mascot>

        {/* Speech bubble from the notebook page. `key` replays the pop when the words change. */}
        <g key={line} className="origin-bottom-right animate-pop [transform-box:fill-box]">
          <rect
            x={236 - bubbleWidth}
            y="92"
            width={bubbleWidth}
            height="58"
            rx="29"
            fill="#fff"
            stroke={INK}
            strokeOpacity="0.08"
          />
          <path d="M214 146L244 172L196 148Z" fill="#fff" />
          <text
            x={236 - bubbleWidth / 2}
            y="131"
            textAnchor="middle"
            className="fill-grape font-hand text-[30px]"
          >
            {line}
          </text>
        </g>
      </svg>
    </div>
  )
}

interface MascotProps {
  children: ReactNode
  /** Where the mascot stands, across the drawing (its feet are always on the bottom edge). */
  x: number
  /** Resting lean, in degrees. */
  tilt: number
  mood: Mood
  beat: number
  /** Position in the row, used to stagger the hop and the sway. */
  order: number
  /** Classes for the pose it takes when shy. */
  shyPose: string
}

/**
 * One character. Layers, outside in: where it stands, its shy pose, the hop or shake that
 * plays on a sign-in attempt, the idle sway, then the drawing itself.
 * Every layer turns around the mascot's feet (`origin-bottom` of its own box).
 */
function Mascot({ children, x, tilt, mood, beat, order, shyPose }: MascotProps) {
  const reaction = mood === 'happy' ? 'animate-hop' : mood === 'sad' ? 'animate-shake' : ''
  return (
    <g transform={`translate(${x} 470)`}>
      <g
        className={`origin-bottom transition-[translate,rotate] duration-500 ease-spring [transform-box:fill-box] ${mood === 'shy' ? shyPose : ''}`}
      >
        <g
          key={`${reaction}-${beat}`}
          className={`origin-bottom [transform-box:fill-box] ${reaction}`}
          style={{ animationDelay: `${order * 90}ms` }}
        >
          <g
            className="origin-bottom animate-sway [transform-box:fill-box]"
            style={{ animationDelay: `${order * -1.3}s` }}
          >
            <g transform={`rotate(${tilt})`}>{children}</g>
          </g>
        </g>
      </g>
    </g>
  )
}

interface EyeProps {
  x: number
  y: number
  /** Radius of the eyeball. */
  r: number
  closed: boolean
  /** Draw a line around the eyeball; needed on a white mascot. */
  outlined?: boolean
  /** Seconds before the first blink, so the mascots do not all blink together. */
  blinkAfter: number
}

/** An eye whose pupil is moved by the scene (see `data-pupil`), and which blinks and closes. */
function Eye({ x, y, r, closed, outlined = false, blinkAfter }: EyeProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        className={`origin-center transition-[scale] duration-200 ease-soft [transform-box:fill-box] ${closed ? 'scale-y-[0.12]' : ''}`}
      >
        <g
          className="origin-center animate-blink [transform-box:fill-box]"
          style={{ animationDelay: `${blinkAfter}s` }}
        >
          <circle
            r={r}
            fill="#fff"
            stroke={INK}
            strokeWidth={outlined ? 2.5 : 0}
            strokeOpacity="0.85"
          />
          <circle
            data-pupil
            data-reach={(r * 0.45).toFixed(1)}
            r={r * 0.46}
            fill={INK}
            className="transition-[translate] duration-150 ease-out"
          />
        </g>
      </g>
    </g>
  )
}

/** A mouth that changes with the mood: a smile, a frown, a small "o" or an open grin. */
function Mouth({ x, y, mood, size = 14 }: { x: number; y: number; mood: Mood; size?: number }) {
  const stroke = {
    fill: 'none',
    stroke: INK,
    strokeWidth: 3.5,
    strokeLinecap: 'round' as const,
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      {mood === 'happy' && <path d={`M${-size} 0Q0 ${size * 1.7} ${size} 0Z`} fill={INK} />}
      {mood === 'sad' && (
        <path d={`M${-size} ${size * 0.5}Q0 ${-size * 0.6} ${size} ${size * 0.5}`} {...stroke} />
      )}
      {(mood === 'shy' || mood === 'peeking') && (
        <circle cy={size * 0.3} r={size * 0.32} fill={INK} />
      )}
      {(mood === 'idle' || mood === 'watching') && (
        <path d={`M${-size} 0Q0 ${size * 0.9} ${size} 0`} {...stroke} />
      )}
    </g>
  )
}
