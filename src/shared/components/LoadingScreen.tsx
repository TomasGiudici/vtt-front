import { useEffect, useId, useState } from 'react'

type Axis = readonly [number, number, number]

const faces: { normal: Axis; across: Axis; down: Axis; paper: string; pips: number[] }[] = [
  { normal: [0, 0, 1], across: [1, 0, 0], down: [0, 1, 0], paper: '#e6e1d6', pips: [5] },
  { normal: [1, 0, 0], across: [0, 0, -1], down: [0, 1, 0], paper: '#c6c4bb', pips: [1, 9] },
  { normal: [0, -1, 0], across: [1, 0, 0], down: [0, 0, 1], paper: '#eeeadf', pips: [1, 5, 9] },
  { normal: [0, 1, 0], across: [1, 0, 0], down: [0, 0, -1], paper: '#bbb9b0', pips: [1, 3, 7, 9] },
  { normal: [-1, 0, 0], across: [0, 0, 1], down: [0, 1, 0], paper: '#d7d4cb', pips: [1, 3, 5, 7, 9] },
  { normal: [0, 0, -1], across: [-1, 0, 0], down: [0, 1, 0], paper: '#dcd8cd', pips: [1, 3, 4, 6, 7, 9] },
]

const outline = 'M-31 -47 Q-14 -49 4 -47 L32 -48 Q48 -48 48 -31 L47 -8 L49 22 L47 34 Q47 48 32 48 L8 47 L-24 49 Q-47 49 -48 34 L-47 9 L-49 -23 Q-49 -46 -31 -47Z'
const fastSpinMs = 600
const brakeMs = 350
const restMs = 850
const cycleMs = fastSpinMs + brakeMs + restMs
const fullTurn = 2 * Math.PI
const rollDirections = [
  [10, 11], [-8, -12], [5, 13], [-12, -2], [10, 4], [-5, -13], [9, 2], [-9, -3],
] as const

// Each pair gives a horizontal turn in eighths and a vertical turn in sixteenths.
// Together the turns return to the original pose at the end of the sequence.
let yawStart = 0.63
let pitchStart = -0.58
const rolls = rollDirections.map(([horizontal, vertical]) => {
  const yawDelta = horizontal * fullTurn / 8
  const pitchDelta = vertical * fullTurn / 16
  const roll = { yawStart, pitchStart, yawDelta, pitchDelta }
  yawStart += yawDelta
  pitchStart += pitchDelta
  return roll
})

function rollOrientation(elapsed: number) {
  const time = elapsed % cycleMs
  const roll = rolls[Math.floor(elapsed / cycleMs) % rolls.length]
  const movingTime = Math.min(time, fastSpinMs + brakeMs)
  const brakingTime = Math.max(0, movingTime - fastSpinMs)
  // Keep the landing angle as the starting angle of the next roll.
  const distance = movingTime - brakingTime ** 2 / (2 * brakeMs)
  const progress = distance / (fastSpinMs + brakeMs / 2)
  return {
    yaw: roll.yawStart + progress * roll.yawDelta,
    pitch: roll.pitchStart + progress * roll.pitchDelta,
  }
}

function project([x, y, z]: Axis, yaw: number, pitch: number): Axis {
  const horizontal = x * Math.cos(yaw) + z * Math.sin(yaw)
  const depth = z * Math.cos(yaw) - x * Math.sin(yaw)
  return [horizontal, y * Math.cos(pitch) - depth * Math.sin(pitch), y * Math.sin(pitch) + depth * Math.cos(pitch)]
}

function EyeEngraving() {
  return <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="M-27 2 Q-2 -19 27 0 Q7 18 -27 2Z" fill="#f3efe4" strokeWidth="2.5" />
    <path d="M-25 4 Q0 13 25 2 M-21 -11 Q0 -23 23 -12" fill="none" strokeWidth="1.2" />
    <path d="M-10 0 Q-9 -10 0 -10 Q9 -11 11 -1 Q9 9 0 9 Q-9 8 -10 0Z" fill="none" strokeWidth="1.6" />
    <ellipse cx="0" cy="-1" rx="4" ry="7" fill="currentColor" />
    <path d="M0 -29V-24 M-11 -26l2 5 M11 -26l-2 5 M-18 16l3 -3 M0 19v5 M18 16l-3 -3" fill="none" strokeWidth="1.4" />
    <path d="M0 28l3 4 -3 4 -3 -4Z" fill="currentColor" />
  </g>
}

export function LoadingScreen({ label, fullPage = false }: { label: string; fullPage?: boolean }) {
  return <div className={'screen-loading' + (fullPage ? ' screen-loading-full' : '')}>
    <LoadingDie label={label} />
  </div>
}

function LoadingDie({ label }: { label: string }) {
  const [rollTime, setRollTime] = useState(0)
  const id = useId()
  const faceClip = id + '-face'
  const inkHatch = id + '-hatch'

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame: number
    let origin: number
    function draw(now: number) {
      origin ??= now
      const elapsed = now - origin
      const time = elapsed % cycleMs
      setRollTime(elapsed - time + Math.min(time, fastSpinMs + brakeMs))
      frame = window.requestAnimationFrame(draw)
    }
    function updateMotion() {
      window.cancelAnimationFrame(frame)
      if (motion.matches) setRollTime(0)
      else frame = window.requestAnimationFrame(draw)
    }
    updateMotion()
    motion.addEventListener('change', updateMotion)
    return () => {
      window.cancelAnimationFrame(frame)
      motion.removeEventListener('change', updateMotion)
    }
  }, [])

  const { yaw, pitch } = rollOrientation(rollTime)

  return <div className="board-loading-die" role="status">
    <span className="sr-only">{label}</span>
    <div className="board-die-seal" aria-hidden="true">
      <span /><span /><span /><span />
    </div>
    <svg className="board-die-engraving" viewBox="0 0 176 176" aria-hidden="true">
      <defs>
        <clipPath id={faceClip}><path d={outline} /></clipPath>
        <pattern id={inkHatch} width="5.3" height="5.3" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
          <path d="M1 0L.8 3 1.2 5.3 M3.6 .7l.2 1.7" fill="none" stroke="#262623" strokeWidth=".65" />
        </pattern>
      </defs>
      <g transform="translate(88 88) rotate(-10)">
        {faces.map(({ normal, across, down, paper, pips }, index) => {
          const [cx, cy, depth] = project(normal, yaw, pitch)
          if (depth < 0.005) return null
          const [a, b] = project(across, yaw, pitch)
          const [c, d] = project(down, yaw, pitch)
          return <g key={index} transform={`matrix(${a} ${b} ${c} ${d} ${cx * 47} ${cy * 47})`}>
            <path d={outline} fill={paper} stroke="currentColor" strokeWidth="3.3" strokeLinejoin="round" />
            <g clipPath={`url(#${faceClip})`}>
              <path d="M-51 -43l10 5 -2 49 8 22 26 11 44 -1 16 -10v19h-102Z" fill="#33332f" opacity=".13" />
              <path d="M-51 -47l14 6 -3 32 5 25 19 21 34 7 34 -12v21h-103Z" fill={`url(#${inkHatch})`} opacity=".62" />
              <path d="M-37 -38l18 -3 7 1 M11 -40l20 1 8 5 M-38 19l2 13 10 6 M22 39l12 -2 5 -5 M-34 -14l3 -3 M32 15l4 -2" stroke="currentColor" fill="none" strokeWidth="1" opacity=".37" />
              {index === 0 ? <EyeEngraving /> : <>
                {index === 1 && <path d="M-22 -22L22 22" stroke="currentColor" strokeWidth="1.25" />}
                {index === 4 && <path d="M-22 -22L22 22 M-22 22L22 -22" stroke="currentColor" strokeWidth="1.25" />}
                {pips.map(pip => <ellipse key={pip} cx={((pip - 1) % 3 - 1) * 22}
                  cy={(Math.floor((pip - 1) / 3) - 1) * 22} rx="5.4" ry="5.1" fill="currentColor" />)}
              </>}
            </g>
          </g>
        })}
      </g>
    </svg>
  </div>
}
