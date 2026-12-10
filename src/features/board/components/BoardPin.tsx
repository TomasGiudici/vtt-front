import { useEffect, useRef } from 'react'
import Konva from 'konva'
import { Circle, Group, Path } from 'react-konva'
import type { Point } from '../domain/types'

export function BoardPin({ id, x, y, remove }: Point & { id: number; remove(id: number): void }) {
  const marker = useRef<Konva.Group>(null)
  useEffect(() => {
    if (!marker.current) return
    const tween = new Konva.Tween({
      node: marker.current,
      duration: 5,
      opacity: 0,
      onFinish: () => remove(id),
    })
    tween.play()
    return () => tween.destroy()
  }, [id, remove])

  return <Group ref={marker} x={x} y={y} listening={false}>
    <Path data="M 0 0 C -2 -4 -10 -11 -10 -17 A 10 10 0 0 1 10 -17 C 10 -11 2 -4 0 0 Z"
      fill="#d29879" stroke="#251c1b" strokeWidth={2} />
    <Circle y={-17} radius={3.3} fill="#251c1b" />
  </Group>
}
