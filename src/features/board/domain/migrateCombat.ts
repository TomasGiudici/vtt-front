import type { Combat, Point, Token } from './types.ts'
import { defaultFeetPerPixel, scalePoint, tokenSizePixels } from './scale.ts'

type LegacyCombat = Omit<Combat, 'grid' | 'tokens' | 'feetPerPixel'> & {
  grid: { size: number; offset: Point; feet: number }
  diagonal: string
  tokens: (Omit<Token, 'position' | 'sizePx' | 'movementSpent'> & { cell: Point; size: number })[]
}

export function migrateCombat(saved: (Omit<Combat, 'grid'> & { grid?: unknown }) | LegacyCombat): Combat {
  if ('feetPerPixel' in saved) {
    const { grid, ...combat } = saved
    if (typeof grid === 'object' && grid && 'sizePx' in grid) {
      return normalizeCombat(saved as Combat)
    }
    return normalizeCombat('grid' in saved ? combat : saved as Combat)
  }
  const { grid, diagonal: _diagonal, tokens, ...combat } = saved
  return normalizeCombat({
    ...combat,
    feetPerPixel: grid.feet / grid.size,
    tokens: tokens.map(({ cell, size, ...token }) => ({
      ...token,
      sizePx: size * grid.size,
      position: {
        x: grid.offset.x + (cell.x + size / 2) * grid.size,
        y: grid.offset.y + (cell.y + size / 2) * grid.size,
      },
      movementSpent: 0,
    })),
  })
}

function normalizeCombat(combat: Combat): Combat {
  const ratio = combat.feetPerPixel / defaultFeetPerPixel
  const sizePx = tokenSizePixels(defaultFeetPerPixel)
  if (ratio === 1) {
    return combat.tokens.every(token => token.sizePx === sizePx) ? combat
      : { ...combat, tokens: combat.tokens.map(token => ({ ...token, sizePx })) }
  }
  return {
    ...combat,
    feetPerPixel: defaultFeetPerPixel,
    map: combat.map && { ...combat.map, width: combat.map.width * ratio, height: combat.map.height * ratio },
    ...(combat.grid && { grid: { ...combat.grid, sizePx: Math.min(600, Math.max(8, combat.grid.sizePx * ratio)) } }),
    tokens: combat.tokens.map(token => ({
      ...token,
      position: scalePoint(token.position, ratio),
      sizePx,
    })),
  }
}
