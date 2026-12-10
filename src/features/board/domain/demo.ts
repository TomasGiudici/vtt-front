import { migrateCombat } from './migrateCombat'
import type { Combat, Faction } from './types'

export const factions = {
  player: { label: 'Jugador', plural: 'Jugadores', color: '#77d7b0' },
  ally: { label: 'Aliado', plural: 'Aliados', color: '#81b3f4' },
  enemy: { label: 'Enemigo', plural: 'Enemigos', color: '#ef8a8c' },
} satisfies Record<Faction, { label: string; plural: string; color: string }>

export const demo: Combat = migrateCombat({
  id: 'valdren',
  name: 'Ruinas de Valdren',
  map: { asset: { source: 'bundled', path: 'valdren.jpg' }, width: 1536, height: 1024 },
  feetPerPixel: 5 / 64,
  tokens: [
    { id: 'singuinius', name: 'Singüinius', faction: 'player', speed: 30, sizePx: 64, position: { x: 672, y: 672 }, movementSpent: 0, portrait: { source: 'bundled', path: 'paladin.jpg' } },
    { id: 'shentao', name: 'Shen-Tao', faction: 'ally', speed: 40, sizePx: 64, position: { x: 544, y: 736 }, movementSpent: 0, portrait: { source: 'bundled', path: 'monje.jpg' } },
    { id: 'abadon', name: 'Abbadon', faction: 'enemy', speed: 30, sizePx: 64, position: { x: 864, y: 416 }, movementSpent: 0, portrait: { source: 'bundled', path: 'abadon.jpg' } },
    { id: 'centinela', name: 'Centinela hueco', faction: 'enemy', speed: 25, sizePx: 64, position: { x: 992, y: 480 }, movementSpent: 0, portrait: { source: 'bundled', path: 'centinela.jpg' } },
  ],
})
