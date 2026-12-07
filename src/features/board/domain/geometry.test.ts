import assert from 'node:assert/strict'
import test from 'node:test'
import { calibrateScale, distance, formatDistance, toMapPoint } from './geometry.ts'
import { migrateCombat } from './migrateCombat.ts'
import { exceedsMovement, limitBoardDrag, limitMovement, moveToken, remainingMovement } from './movement.ts'
import { defaultFeetPerPixel, tokenSizePixels } from './scale.ts'
import type { Token } from './types.ts'

const token: Token = {
  id: 'test', name: 'Fighter', faction: 'player', sizePx: 64, speed: 30,
  position: { x: -10.25, y: 20.125 }, movementSpent: 0,
}

test('el arrastre mantiene la ficha entera dentro del tablero aun con movimiento libre', () => {
  const edges = { min: { x: 0, y: 0 }, max: { x: 100, y: 80 } }
  const origin = { x: 50, y: 40 }
  const destination = { x: 200, y: -20 }
  assert.deepEqual(limitBoardDrag(origin, destination, Infinity, edges, 10), { x: 90, y: 10 })
  const limited = limitBoardDrag(origin, destination, 20, edges, 10)
  assert.equal(distance(origin, limited, 1), 20)
  assert.deepEqual(limited, { x: 66, y: 28 })
})

test('una ficha antigua fuera del tablero puede volver al interior cuando le alcanza el movimiento', () => {
  const edges = { min: { x: 0, y: 0 }, max: { x: 100, y: 80 } }
  const origin = { x: -10, y: 40 }
  assert.deepEqual(limitBoardDrag(origin, { x: 10, y: 40 }, 19, edges, 10), origin)
  assert.deepEqual(limitBoardDrag(origin, { x: 10, y: 40 }, 20, edges, 10), { x: 10, y: 40 })
})

test('el movimiento conserva coordenadas continuas y cobra una diagonal euclidiana', () => {
  const destination = { x: -2.75, y: 30.125 }
  assert.equal(distance(token.position, destination, 1), 12.5)
  assert.equal(distance(destination, token.position, 1), 12.5)
  const moved = moveToken(token, destination, 1, false)
  assert.deepEqual(moved.position, destination)
  assert.equal(remainingMovement(moved), 17.5)
})

test('el cálculo conserva la precisión aunque la etiqueta muestre un decimal', () => {
  const measured = distance({ x: 0, y: 0 }, { x: 1, y: 1 }, 1)
  assert.equal(measured, Math.SQRT2)
  assert.equal(formatDistance(measured), '1,4 pies')
  assert.equal(formatDistance(30), '30,0 pies')
})

test('la calibración y la medición son independientes del zoom y del desplazamiento de cámara', () => {
  const first = { x: 20.25, y: 40.5 }
  const second = { x: 50.25, y: 80.5 }
  for (const camera of [{ x: 0, y: 0, scale: 1 }, { x: -45, y: 73, scale: 2.5 }]) {
    const screen = (p: typeof first) => ({ x: p.x * camera.scale + camera.x, y: p.y * camera.scale + camera.y })
    const from = toMapPoint(screen(first), camera)
    const to = toMapPoint(screen(second), camera)
    assert.deepEqual(from, first)
    assert.deepEqual(to, second)
    const scale = calibrateScale(from, to, 25.5)
    assert.equal(scale, 0.51)
    assert.equal(distance(from, to, scale), 25.5)
    assert.equal(remainingMovement(token) / scale, 30 / 0.51)
  }
})

test('la calibración requiere puntos distintos y una distancia real positiva y finita', () => {
  const from = { x: 0, y: 0 }
  const to = { x: 3, y: 4 }
  assert.equal(calibrateScale(from, from, 10), undefined)
  for (const invalid of [0, -1, Infinity, NaN]) assert.equal(calibrateScale(from, to, invalid), undefined)
})

test('varios tramos consumen movimiento y rechazan el siguiente destino fuera de alcance', () => {
  const first = moveToken(token, { x: 2.25, y: 20.125 }, 1, false)
  const second = moveToken(first, { x: 2.25, y: 30.125 }, 1, false)
  assert.equal(second.movementSpent, 22.5)
  assert.equal(remainingMovement(second), 7.5)
  assert.equal(moveToken(second, { x: 2.25, y: 22.624 }, 1, false), second)
  const final = moveToken(second, { x: 2.25, y: 22.625 }, 1, false)
  assert.equal(remainingMovement(final), 0)
  assert.equal(moveToken(final, { x: 2.25, y: 22.626 }, 1, false), final)
  assert.equal(remainingMovement({ ...final, movementSpent: 0 }), 30)
})

test('el arrastre proyecta un destino fuera del alcance al borde del círculo', () => {
  const inside = { x: -2.75, y: 25.125 }
  assert.equal(limitMovement(token.position, inside, 12.5), inside)
  const outside = { x: token.position.x + 15, y: token.position.y + 20 }
  const edge = limitMovement(token.position, outside, 12.5)
  assert.deepEqual(edge, { x: -2.75, y: 30.125 })
  const moved = moveToken({ ...token, movementSpent: 17.5 }, edge, 1, false)
  assert.deepEqual(moved.position, edge)
  assert.equal(remainingMovement(moved), 0)
  assert.equal(limitMovement(moved.position, outside, 0), moved.position)
})

test('una reubicación libre conserva el gasto acumulado', () => {
  const spent = { ...token, movementSpent: 22.5 }
  const destination = { x: 400.25, y: -721.125 }
  const relocated = moveToken(spent, destination, 1, true)
  assert.deepEqual(relocated.position, destination)
  assert.equal(remainingMovement(relocated), 7.5)
  assert.equal(moveToken(relocated, { x: Infinity, y: 0 }, 1, true), relocated)
})

test('el límite tolera solo el error de punto flotante', () => {
  assert.equal(exceedsMovement(0.1 + 0.2, 0.3), false)
  assert.equal(exceedsMovement(0.3000001, 0.3), true)
})

test('migrar un combate conserva la escala, el centro y el tamaño visual', () => {
  const legacy = {
    id: 'legacy', name: 'Anterior', map: null, diagonal: 'alternating',
    grid: { size: 80, feet: 5, visible: false, opacity: 0.25, offset: { x: 12, y: -24 } },
    tokens: [{ id: 'large', name: 'Grande', faction: 'enemy' as const, speed: 35, size: 3,
      cell: { x: -2, y: 4 }, portrait: { source: 'local' as const, id: 'portrait' } }],
  }
  const migrated = migrateCombat(legacy)
  assert.equal(migrated.feetPerPixel, 5 / 80)
  assert.equal('grid' in migrated, false)
  assert.deepEqual(migrated.tokens[0], {
    id: 'large', name: 'Grande', faction: 'enemy', speed: 35, sizePx: 240,
    position: { x: -28, y: 416 }, movementSpent: 0, portrait: legacy.tokens[0].portrait,
  })
  assert.equal(migrateCombat(migrated), migrated)
  const currentToken = { ...migrated.tokens[0], movementSpent: 7.5 }
  const previousSave = { ...migrated, tokens: [currentToken], grid: legacy.grid }
  assert.deepEqual(migrateCombat(previousSave), { ...migrated, tokens: [currentToken] })
})

test('una ficha ocupa cinco pies con la escala inicial y con una escala calibrada', () => {
  assert.equal(tokenSizePixels(defaultFeetPerPixel), 64)
  const calibrated = calibrateScale({ x: 0, y: 0 }, { x: 100, y: 0 }, 20)!
  assert.equal(tokenSizePixels(calibrated), 25)
  assert.equal(tokenSizePixels(calibrated) * calibrated, 5)
})
