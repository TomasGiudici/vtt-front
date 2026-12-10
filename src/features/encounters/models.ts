import type { Combat, Grid, Token } from '../board/domain/types'
import { mapAsset, type SavedMap } from '../maps/models'
import { defaultFeetPerPixel, scalePoint } from '../board/domain/scale'

export interface SavedEncounter {
  id: string; name: string; updatedAt: string; mapId: string | null
  isDm?: boolean
}
type SavedToken = Pick<Token, 'id' | 'name' | 'faction' | 'speed' | 'movementSpent' | 'sizePx'> & {
  x: number; y: number; imageId: string | null; characterId: string | null; bundledIcon: string | null; ownerId: string | null
}
export interface Encounter extends SavedEncounter {
  revision: number
  members: { userId: string; role: 'DM' | 'PLAYER' }[]
  map: SavedMap | null
  feetPerPixel: number
  grid: Grid | null
  tokens: SavedToken[]
}
export function fromEncounter(encounter: Encounter, actorId: string): Combat {
  const ratio = encounter.feetPerPixel / defaultFeetPerPixel
  return {
    id: encounter.id, name: encounter.name, feetPerPixel: defaultFeetPerPixel,
    access: { actorId, isDm: encounter.members.some(member => member.userId === actorId && member.role === 'DM') },
    grid: encounter.grid ? { ...encounter.grid, sizePx: Math.min(600, Math.max(8, encounter.grid.sizePx * ratio)) } : undefined,
    map: encounter.map ? mapAsset(encounter.map) : null,
    tokens: encounter.tokens.map(({ x, y, imageId, characterId, ownerId, bundledIcon, id, name, faction, speed, movementSpent, sizePx }) => ({
      id, name, faction, speed, sizePx: sizePx * ratio, movementSpent, position: scalePoint({ x, y }, ratio), characterId: characterId ?? undefined,
      ownerId: ownerId ?? undefined,
      portrait: imageId ? { source: 'remote', id: imageId } : bundledIcon ? { source: 'bundled', path: bundledIcon } : undefined,
    })),
  }
}
export function encounterData(combat: Combat) {
  return {
    name: combat.name, mapId: combat.map?.id ?? null, feetPerPixel: combat.feetPerPixel, grid: combat.grid ?? null,
    tokens: combat.tokens.map(({ id, name, faction, speed, sizePx, movementSpent, characterId, portrait, position }) => ({
      id, name, faction, speed, sizePx, movementSpent, characterId: characterId ?? null,
      x: position.x, y: position.y,
      imageId: portrait?.source === 'remote' ? portrait.id : null,
      bundledIcon: portrait?.source === 'bundled' ? portrait.path : null,
    })),
  }
}
