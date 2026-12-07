import type { Combat, Point, Token } from './types.ts'

type LegacyCombat = Omit<Combat, 'grid' | 'tokens' | 'feetPerPixel'> & {
  grid: { size: number; offset: Point; feet: number }
  diagonal: string
  tokens: (Omit<Token, 'position' | 'sizePx' | 'movementSpent'> & { cell: Point; size: number })[]
}

export function migrateCombat(saved: (Omit<Combat, 'grid'> & { grid?: unknown }) | LegacyCombat): Combat {
  if ('feetPerPixel' in saved) {
    if (!('grid' in saved)) return saved as Combat
    if (typeof saved.grid === 'object' && saved.grid && 'sizePx' in saved.grid) return saved as Combat
    const { grid: _grid, ...combat } = saved
    return combat
  }
  const { grid, diagonal: _diagonal, tokens, ...combat } = saved
  return {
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
  }
}
