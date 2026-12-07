export interface Stats {
  speed: number | null
  maxHp: number | null
  hp: number | null
  temporaryHp: number | null
}
export interface Character {
  id: string
  name: string
  imageId: string
  stats: Stats
}
