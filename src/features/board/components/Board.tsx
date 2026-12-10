import { useEffect, useRef, useState } from 'react'
import type { ComponentProps, MouseEvent as ReactMouseEvent } from 'react'
import type { KonvaEventObject, Node as KonvaNode } from 'konva/lib/Node.js'
import { Circle, Group, Image as KonvaImage, Label, Layer, Line, Rect, Shape, Stage, Tag, Text } from 'react-konva'
import { distance, formatDistance, toMapPoint } from '../domain/geometry'
import { canMoveToken, exceedsMovement, isOccupied, limitBoardDrag, movesFreely, remainingMovement } from '../domain/movement'
import type { Asset, Point, Token, Tool } from '../domain/types'
import { flushCombat, useCombat } from '../state/combatStore'
import { BoardToolbar } from './BoardToolbar'
import { useBoardCamera } from '../hooks/useBoardCamera'
import { useDragPreview } from '../hooks/useDragPreview'
import { TokenPiece } from './TokenPiece'
import { BoardPin } from './BoardPin'

type Measurement = { from: Point; to?: Point; via?: Point[] }
type Drag = { id: string; from: Point; to: Point }

const measureHint = 'Marcá fichas o puntos · Shift + clic para agregar tramos · Esc para borrar'

export function Board({ live, imageFor, report, ...toolbarOptions }: Omit<ComponentProps<typeof BoardToolbar>, 'camera'> & {
  live?: boolean
  imageFor(asset?: Asset): HTMLImageElement | undefined
}) {
  const { combat, selectedId, select, tool, setTool, move, ignoreMovement } = useCombat()
  const { map, tokens, feetPerPixel, grid } = combat
  const { positions, sendPreview, pins, sendPin, removePin } = useDragPreview(tokens, live ? combat.id : undefined)
  const mapImage = imageFor(map?.asset)
  const { host, view, camera, fitted, zoom, startPan, movePan, stopPan, resetCamera } = useBoardCamera(map)
  const [measure, setMeasure] = useState<Measurement>()
  const [hover, setHover] = useState<Point>()
  const [drag, setDrag] = useState<Drag>()
  const activeDrag = useRef<{ origin: Point; node: KonvaNode; endPreview(): void } | null>(null)
  const lastPin = useRef(-Infinity)
  const middlePan = useRef(false)
  const selected = tokens.find((token) => token.id === selectedId)
  const dragToken = drag && tokens.find((token) => token.id === drag.id)

  useEffect(() => {
    setMeasure(undefined)
    setHover(undefined)
  }, [tool, map])

  useEffect(() => {
    let suppressContextMenu = false

    function cancelDrag() {
      const current = activeDrag.current
      if (!current) return false
      activeDrag.current = null
      current.node.position(current.origin)
      current.node.stopDrag()
      current.endPreview()
      setDrag(undefined)
      useCombat.setState({ dragging: false })
      return true
    }

    // A second mouse button pressed during a drag still emits mousedown.
    function mousedown(event: MouseEvent) {
      if (event.button !== 2) return
      suppressContextMenu = cancelDrag()
      if (suppressContextMenu) event.preventDefault()
    }

    function contextmenu(event: MouseEvent) {
      if (suppressContextMenu || cancelDrag()) event.preventDefault()
      suppressContextMenu = false
    }

    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape' && cancelDrag()) {
        event.preventDefault()
        return
      }
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (event.key === 'Escape') {
        setMeasure(undefined)
        setHover(undefined)
        if (tool !== 'select') setTool('select')
        else select(null)
        return
      }
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const keys: Record<string, Tool> = { v: 'select', m: 'measure' }
      const next = keys[event.key.toLowerCase()]
      if (next) {
        setTool(next)
        setMeasure(undefined)
        setHover(undefined)
      }
    }
    window.addEventListener('keydown', keydown)
    window.addEventListener('mousedown', mousedown, true)
    window.addEventListener('contextmenu', contextmenu, true)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('mousedown', mousedown, true)
      window.removeEventListener('contextmenu', contextmenu, true)
    }
  }, [setTool, select, tool, map])

  const world = (screen: Point) => toMapPoint(screen, camera)
  const topLeft = world({ x: 0, y: 0 })
  const bottomRight = world({ x: view.width, y: view.height })
  const rangeOrigin = dragToken && drag ? drag.from : selected?.position
  const rangeToken = dragToken ?? selected
  const rangeRadius = rangeToken && canMoveToken(combat, rangeToken) && !movesFreely(combat, rangeToken, ignoreMovement)
    ? remainingMovement(rangeToken) / feetPerPixel : 0

  function placePin(cursor: Point) {
    const now = performance.now()
    if (activeDrag.current || now - lastPin.current < 250) return
    const position = world(cursor)
    if (map && (position.x < 0 || position.y < 0 || position.x > map.width || position.y > map.height)) return
    lastPin.current = now
    if (!sendPin(position) && live) report('El pin solo se ve en tu tablero mientras se restablece la conexión.')
  }

  function hostPoint(event: ReactMouseEvent<HTMLDivElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  function measurementPoint(target: KonvaNode, cursor: Point): Point {
    // The token group is positioned in map coordinates, like the ruler.
    const token = tool === 'measure' ? target.findAncestor('.token', true) : undefined
    return token?.position() ?? world(cursor)
  }

  function pointerDown(event: KonvaEventObject<PointerEvent>) {
    const { evt, target } = event
    const stage = target.getStage()
    const cursor = stage?.getPointerPosition()
    if (!cursor) return
    if (evt.button === 0 && tool === 'select' && target === stage) {
      startPan(cursor, evt.pointerId)
      if (evt.target instanceof Element) evt.target.setPointerCapture(evt.pointerId)
      return
    }
    if (evt.button !== 0) return
    if (tool === 'pin') {
      placePin(cursor)
      return
    }
    if (tool === 'measure') {
      const point = measurementPoint(target, cursor)
      setHover(point)
      setMeasure((previous) => {
        if (!previous) return { from: point }
        if (!previous.to) return { ...previous, to: point }
        if (event.evt.shiftKey) return { ...previous, via: [...(previous.via ?? []), previous.to], to: point }
        return { from: point }
      })
    }
  }

  function pointerMove(event: KonvaEventObject<PointerEvent>) {
    const cursor = event.target.getStage()?.getPointerPosition()
    if (!cursor) return
    if (tool === 'measure' && !(event.evt.buttons & 4)) {
      setHover(measurementPoint(event.target, cursor))
    }
  }

  function dragDestination(token: Token, position: Point): Point {
    const edges = map
      ? { min: { x: 0, y: 0 }, max: { x: map.width, y: map.height } }
      : { min: topLeft, max: bottomRight }
    const radius = movesFreely(combat, token, ignoreMovement) ? Infinity : remainingMovement(token) / feetPerPixel
    return limitBoardDrag(token.position, position, radius, edges, token.sizePx / 2)
  }

  function constrainDrag(token: Token, screenPosition: Point): Point {
    const limited = dragDestination(token, world(screenPosition))
    return { x: camera.x + limited.x * camera.scale, y: camera.y + limited.y * camera.scale }
  }

  function previewDrag(token: Token, event: KonvaEventObject<DragEvent>) {
    if (activeDrag.current?.node !== event.target) return
    const position = event.target.position()
    setDrag({ id: token.id, from: token.position, to: position })
    sendPreview({ type: 'move', tokenId: token.id, ...position })
  }

  useEffect(() => () => { useCombat.setState({ dragging: false }) }, [])

  function finishDrag(token: Token, event: KonvaEventObject<DragEvent>) {
    if (activeDrag.current?.node !== event.target) return
    activeDrag.current = null
    const position = event.target.position()
    const destination = dragDestination(token, position)
    const occupied = isOccupied(token, destination, useCombat.getState().combat.tokens)
    const confirmed = move(token.id, destination)
    event.target.position(confirmed ?? token.position)
    setDrag(undefined)
    if (live && confirmed && (confirmed.x !== token.position.x || confirmed.y !== token.position.y)) {
      const dropId = crypto.randomUUID()
      sendPreview({ type: 'drop', tokenId: token.id, dropId, ...confirmed })
      void flushCombat().then(saved => {
        if (!saved) sendPreview({ type: 'rollback', tokenId: token.id, dropId })
      })
    } else {
      sendPreview({ type: 'end', tokenId: token.id })
    }
    useCombat.setState({ dragging: false })
    if (occupied) {
      report('Esa posición está ocupada por otra ficha.')
    } else if (confirmed && (confirmed.x !== destination.x || confirmed.y !== destination.y) && !movesFreely(combat, token, ignoreMovement)) {
      report('El desplazamiento supera el movimiento disponible.')
    }
  }

  const measuring = tool === 'measure' && measure
  const from = drag?.from ?? (measuring ? measuring.from : undefined)
  const to = drag?.to ?? (measuring ? measuring.to ?? hover : undefined)
  const path = from && to ? [from, ...(drag ? [] : measure?.via ?? []), to] : []
  const span = path.length ? path.slice(1).reduce((sum, point, index) => sum + distance(path[index], point, feetPerPixel), 0) : undefined
  const labelFrom = path.at(-2)
  const beyondRange = dragToken && !movesFreely(combat, dragToken, ignoreMovement) &&
    span !== undefined && exceedsMovement(span, remainingMovement(dragToken))
  const occupied = !!(drag && dragToken && isOccupied(dragToken, drag.to, tokens))
  const lineColor = occupied ? '#e49387' : drag && !beyondRange ? '#a3edc8' : '#f1cc9c'

  return <>
    <BoardToolbar {...toolbarOptions} report={report} camera={{
      percent: Math.round(camera.scale / fitted.scale * 100), zoom, center: resetCamera,
    }} />
    <section className="board" aria-label="Tablero de combate">
      <div
        ref={host}
        className={'stage-host tool-' + tool}
        onPointerDown={(event) => {
          if (event.button !== 1) return
          middlePan.current = false
          startPan(hostPoint(event), event.pointerId)
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onMouseDown={(event) => { if (event.button === 1) event.preventDefault() }}
        onPointerMove={(event) => movePan(hostPoint(event), event.pointerId)}
        onPointerUp={(event) => {
          const clickedBackground = stopPan(event.pointerId)
          if (event.button === 1) middlePan.current = !clickedBackground
          if (clickedBackground && event.button === 0 && tool === 'select') select(null)
        }}
        onAuxClick={(event) => {
          if (event.button !== 1) return
          event.preventDefault()
          if (!middlePan.current) placePin(hostPoint(event))
        }}
        onLostPointerCapture={(event) => stopPan(event.pointerId)}
        onPointerCancel={(event) => stopPan(event.pointerId)}
      >
        {view.width > 0 && view.height > 0 && <Stage
          width={view.width}
          height={view.height}
          onWheel={(event) => {
            event.evt.preventDefault()
            const pointer = event.target.getStage()?.getPointerPosition()
            zoom(Math.exp(-Math.max(-130, Math.min(130, event.evt.deltaY)) * 0.002), pointer ?? undefined)
          }}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
        >
          <Layer listening={false}>
            <Group x={camera.x} y={camera.y} scaleX={camera.scale} scaleY={camera.scale}>
              {map && <>
                <Rect width={map.width} height={map.height} fill={map.asset ? '#20272a' : '#141414'}
                  cornerRadius={map.asset ? 0 : 8 / camera.scale}
                  shadowColor="black" shadowBlur={32} shadowOpacity={0.57} stroke="#54505a" strokeWidth={1} strokeScaleEnabled={false} />
                {mapImage && <KonvaImage image={mapImage} width={map.width} height={map.height} />}
              </>}
            </Group>
          </Layer>
          <Layer listening={false}>
            <Group x={camera.x} y={camera.y} scaleX={camera.scale} scaleY={camera.scale}>
              {grid?.visible && <Shape
                stroke="rgba(207, 209, 226, 0.26)"
                strokeWidth={1}
                strokeScaleEnabled={false}
                sceneFunc={(ctx, shape) => {
                  const step = grid.sizePx * Math.max(1, Math.ceil(9 / (grid.sizePx * camera.scale)))
                  ctx.beginPath()
                  for (let x = Math.ceil(topLeft.x / step) * step; x <= bottomRight.x; x += step) {
                    ctx.moveTo(x, topLeft.y)
                    ctx.lineTo(x, bottomRight.y)
                  }
                  for (let y = Math.ceil(topLeft.y / step) * step; y <= bottomRight.y; y += step) {
                    ctx.moveTo(topLeft.x, y)
                    ctx.lineTo(bottomRight.x, y)
                  }
                  ctx.strokeShape(shape)
                }}
              />}
              {tool === 'select' && rangeOrigin && rangeRadius > 0 && <Circle
                {...rangeOrigin}
                radius={rangeRadius}
                fill="rgba(102, 220, 164, 0.17)"
                stroke="rgba(147, 240, 193, 0.8)"
                strokeWidth={1.6}
                strokeScaleEnabled={false}
              />}
              {from && to && <>
                <Line points={path.flatMap(({ x, y }) => [x, y])} stroke={lineColor} strokeWidth={2} strokeScaleEnabled={false} />
                {path.map((point, index) => <Circle key={index} {...point} radius={3.6 / camera.scale} fill={lineColor} />)}
              </>}
            </Group>
          </Layer>
          <Layer>
            <Group x={camera.x} y={camera.y} scaleX={camera.scale} scaleY={camera.scale}>
              {tokens.map((token) => <TokenPiece
                key={token.id}
                token={token}
                portrait={imageFor(token.portrait)}
                preview={drag?.id === token.id ? undefined : positions[token.id]?.position}
                diameter={token.sizePx}
                occupied={occupied && drag?.id === token.id}
                selected={selectedId === token.id}
                interactive={tool === 'select'}
                measurable={tool === 'measure'}
                canMove={canMoveToken(combat, token) && (movesFreely(combat, token, ignoreMovement) || remainingMovement(token) > 0)}
                constrainDrag={(position) => constrainDrag(token, position)}
                onSelect={() => select(token.id)}
                  onStart={(event) => {
                    activeDrag.current = {
                      origin: token.position, node: event.target,
                      endPreview: () => sendPreview({ type: 'end', tokenId: token.id }),
                    }
                    useCombat.setState({ dragging: true })
                    select(token.id)
                    previewDrag(token, event)
                  }}
                onMove={(event) => previewDrag(token, event)}
                onEnd={(event) => finishDrag(token, event)}
              />)}
            </Group>
          </Layer>
          <Layer listening={false}>
            {pins.map(pin => <BoardPin key={pin.id} id={pin.id}
              x={camera.x + pin.x * camera.scale} y={camera.y + pin.y * camera.scale} remove={removePin} />)}
            {labelFrom && to && span !== undefined && <Label
              x={Math.min(view.width - 52, Math.max(52, camera.x + (labelFrom.x + to.x) * camera.scale / 2))}
              y={Math.min(view.height - 12, Math.max(30, camera.y + (labelFrom.y + to.y) * camera.scale / 2 - 10))}
            >
              <Tag fill="#14141a" stroke={lineColor} strokeWidth={1} cornerRadius={5} pointerDirection="down" pointerWidth={7} pointerHeight={5} />
              <Text text={formatDistance(span)} fill={lineColor} fontFamily="system-ui" fontStyle="bold" fontSize={13} padding={7} />
            </Label>}
          </Layer>
        </Stage>}
      </div>
      {tool === 'measure' && <div className="board-hint" aria-live="polite">{measureHint}</div>}
      {tool === 'pin' && <div className="board-hint" aria-live="polite">Hacé clic en el tablero para compartir un pin · Esc para salir</div>}
    </section>
  </>
}

