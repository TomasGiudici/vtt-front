import { create } from 'zustand'
import { demo } from '../domain/demo'
import { canMoveToken, movesFreely, moveToken } from '../domain/movement'
import type { Combat, Point, Token, Tool } from '../domain/types'
import { combatRepository } from '../persistence/combatRepository'
import { pendingImages, releaseImages } from '../persistence/images'

const movementOrigins = new WeakMap<Combat, Token>()

interface CombatState {
  combat: Combat
  selectedId: string | null
  tool: Tool
  ready: boolean
  dragging: boolean
  ignoreMovement: boolean
  saveStatus: 'saved' | 'saving' | 'error'
  select(id: string | null): void
  setTool(tool: Tool): void
  change(patch: Partial<Combat>): void
  add(token: Token): void
  update(id: string, patch: Partial<Token>): void
  remove(id: string): void
  setIgnoreMovement(ignore: boolean): void
  resetMovement(id: string): void
  move(id: string, position: Point): Point | undefined
}

export const useCombat = create<CombatState>((set, get) => ({
  combat: demo,
  selectedId: null,
  tool: 'select',
  ready: false,
  dragging: false,
  ignoreMovement: false,
  saveStatus: 'saved',
  select: (selectedId) => set({ selectedId }),
  setTool: (tool) => set({ tool }),
  change: (patch) => set(({ combat }) => ({ combat: { ...combat, ...patch } })),
  add: (token) => set(({ combat }) => ({
    combat: { ...combat, tokens: [...combat.tokens, token] }, selectedId: token.id, tool: 'select',
  })),
  update: (id, patch) => set(({ combat }) => ({
    combat: { ...combat, tokens: combat.tokens.map((token) => token.id === id ? { ...token, ...patch } : token) },
  })),
  remove: (id) => set(({ combat, selectedId }) => ({
    combat: { ...combat, tokens: combat.tokens.filter((token) => token.id !== id) },
    selectedId: selectedId === id ? null : selectedId,
  })),
  setIgnoreMovement: (ignoreMovement) => set({ ignoreMovement }),
  resetMovement: (id) => get().update(id, { movementSpent: 0 }),
  move: (id, position) => {
    const { combat, ignoreMovement } = get()
    const token = combat.tokens.find((candidate) => candidate.id === id)
    if (!token || !canMoveToken(combat, token)) return
    const moved = moveToken(token, position, combat.feetPerPixel, movesFreely(combat, token, ignoreMovement), combat.tokens)
    if (moved !== token) {
      const next = { ...combat, tokens: combat.tokens.map(candidate => candidate.id === id ? moved : candidate) }
      movementOrigins.set(next, token)
      set({ combat: next })
    }
    return moved.position
  },
}))

let lastSave: Promise<void> = Promise.resolve()
let latest = 0
let remoteSave: ((combat: Combat) => Promise<void>) | undefined
let changingScene = false

export function rollbackRejectedMove(snapshot: Combat) {
  const original = movementOrigins.get(snapshot)
  if (!original || useCombat.getState().combat !== snapshot) return
  changingScene = true
  useCombat.setState({
    combat: { ...snapshot, tokens: snapshot.tokens.map(token => token.id === original.id ? original : token) },
  })
  changingScene = false
}

useCombat.subscribe(({ combat, ready }, previous) => {
  if (changingScene || !ready || !previous.ready || combat === previous.combat) return
  const version = ++latest
  useCombat.setState({ saveStatus: 'saving' })
  const images = pendingImages()
  const save = remoteSave ?? ((snapshot: Combat) => combatRepository.save(snapshot, images))
  lastSave = lastSave.then(async () => {
    try {
      await save(combat)
      releaseImages(images)
      if (version === latest) useCombat.setState({ saveStatus: 'saved' })
    } catch {
      if (version === latest) useCombat.setState({ saveStatus: 'error' })
    }
  })
})

export async function flushCombat() {
  let pending: Promise<void>
  do {
    pending = lastSave
    await pending
  } while (pending !== lastSave)
  return useCombat.getState().saveStatus !== 'error'
}

export function openSavedCombat(combat: Combat, save: (value: Combat) => Promise<void>) {
  changingScene = true
  remoteSave = save
  latest++
  useCombat.setState({ combat, ready: true, dragging: false, selectedId: null, tool: 'select', ignoreMovement: false, saveStatus: 'saved' })
  changingScene = false
}

export function replaceSavedCombat(combat: Combat) {
  const { selectedId, combat: previous } = useCombat.getState()
  const map = previous.map && combat.map &&
    previous.map.id === combat.map.id && previous.map.width === combat.map.width &&
    previous.map.height === combat.map.height &&
    JSON.stringify(previous.map.asset) === JSON.stringify(combat.map.asset) ? previous.map : combat.map
  changingScene = true
  useCombat.setState({
    combat: { ...combat, map }, saveStatus: 'saved',
    selectedId: combat.tokens.some(token => token.id === selectedId) ? selectedId : null,
  })
  changingScene = false
}

export function retryCombatSave() {
  useCombat.setState(({ combat }) => ({ combat: { ...combat } }))
}

export function clearSavedCombat() {
  changingScene = true
  remoteSave = undefined
  latest++
  useCombat.setState({ combat: demo, ready: false, dragging: false, selectedId: null, saveStatus: 'saved' })
  changingScene = false
}

export function refreshCombatCharacters(characters: Pick<Token, 'characterId' | 'name' | 'portrait'>[], speeds: ReadonlyMap<string, number>) {
  const byId = new Map(characters.map((character) => [character.characterId, character]))
  changingScene = true
  useCombat.setState(({ combat }) => ({
    combat: { ...combat, tokens: combat.tokens.map((token) => {
      if (!token.characterId || (combat.access && token.ownerId !== combat.access.actorId)) return token
      const character = byId.get(token.characterId)
      return character ? { ...token, name: character.name, portrait: character.portrait, speed: speeds.get(token.characterId) ?? token.speed }
        : { ...token, characterId: undefined }
    }) },
  }))
  changingScene = false
}

export async function initializeCombat() {
  try {
    const combat = await combatRepository.read() ?? demo
    useCombat.setState({ combat, ready: true, selectedId: null })
  } catch {
    useCombat.setState({ ready: true, saveStatus: 'error' })
  }
}
