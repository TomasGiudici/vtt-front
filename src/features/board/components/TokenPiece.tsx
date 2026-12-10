import { useLayoutEffect, useRef } from 'react'
import Konva from 'konva'
import type { KonvaEventObject } from 'konva/lib/Node.js'
import { Circle, Group, Image as KonvaImage, Text } from 'react-konva'
import { factions } from '../domain/demo'
import type { Point, Token } from '../domain/types'

interface Props {
  token: Token
  portrait?: HTMLImageElement
  preview?: Point
  diameter: number
  occupied: boolean
  selected: boolean
  interactive: boolean
  measurable: boolean
  canMove: boolean
  constrainDrag(position: Point): Point
  onSelect(): void
  onStart(event: KonvaEventObject<DragEvent>): void
  onMove(event: KonvaEventObject<DragEvent>): void
  onEnd(event: KonvaEventObject<DragEvent>): void
}

export function TokenPiece({ token, portrait, preview, diameter, occupied, selected, interactive, measurable, canMove, constrainDrag, onSelect, onStart, onMove, onEnd }: Props) {
  const group = useRef<Konva.Group>(null)
  const hadPreview = useRef(false)
  useLayoutEffect(() => {
    const node = group.current
    if (!node || node.isDragging()) return
    if (!preview) {
      if (hadPreview.current) node.position(token.position)
      hadPreview.current = false
      return
    }
    hadPreview.current = true
    const tween = new Konva.Tween({ node, ...preview, duration: 0.09 })
    tween.play()
    return () => tween.destroy()
  }, [preview, token.position])

  const radius = diameter / 2
  const color = factions[token.faction].color
  return (
    <Group
      ref={group}
      {...token.position}
      draggable={interactive && canMove && !preview}
      dragBoundFunc={constrainDrag}
      listening={interactive || measurable}
      name="token"
      onPointerDown={(event) => {
        if (interactive && event.evt.button === 0) onSelect()
      }}
      onDragStart={onStart}
      onDragMove={onMove}
      onDragEnd={onEnd}
    >
      {selected && <Circle radius={radius + 5} stroke={occupied ? '#e49387' : '#d8bfa4'} dash={occupied ? [4, 3] : undefined}
        strokeWidth={occupied ? 2 : 1.4} strokeScaleEnabled={false} listening={false} />}
      <Circle radius={radius} fill="#201e28" shadowColor="#000" shadowBlur={9} shadowOpacity={0.8} shadowOffsetY={4} />
      <Group listening={false} clipFunc={(ctx) => ctx.arc(0, 0, radius, 0, Math.PI * 2)}>
        {portrait ? (
          <KonvaImage
            image={portrait}
            x={-radius}
            y={-radius}
            width={radius * 2}
            height={radius * 2}
            crop={{
              x: (portrait.naturalWidth - Math.min(portrait.naturalWidth, portrait.naturalHeight)) / 2,
              y: (portrait.naturalHeight - Math.min(portrait.naturalWidth, portrait.naturalHeight)) / 2,
              width: Math.min(portrait.naturalWidth, portrait.naturalHeight),
              height: Math.min(portrait.naturalWidth, portrait.naturalHeight),
            }}
          />
        ) : (
          <Text x={-diameter / 2} y={-diameter * 0.17} width={diameter} align="center" text={token.name.slice(0, 2).toUpperCase()} fontSize={diameter * 0.34} fontFamily="system-ui" fill={color} />
        )}
      </Group>
      <Circle radius={radius} stroke={color} strokeWidth={2} strokeScaleEnabled={false} listening={false} />
      {(selected || diameter >= 128) && <Text
        text={token.name}
        x={-diameter}
        y={diameter / 2 + 3}
        width={diameter * 2}
        align="center"
        fontSize={Math.min(25, diameter * 0.23)}
        fontFamily="system-ui"
        fontStyle="bold"
        fill="#f5e9e1"
        stroke="#131217"
        strokeWidth={2.8}
        fillAfterStrokeEnabled
        listening={false}
      />}
    </Group>
  )
}

