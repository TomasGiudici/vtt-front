import { useEffect, useState } from 'react'
import { CloudOff, Hexagon, Map, Ruler, Swords } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Board } from './Board'
import { retryCombatSave, useCombat } from '../state/combatStore'
import type { MapDimensions } from '../../maps/models'
import { MapControls } from './MapControls'
import { TokenPanel } from './TokenPanel'

export function BoardView({ header, uploadMap, tokenOptions }: {
  header?: ReactNode
  uploadMap?(file: File, name: string, dimensions: MapDimensions): Promise<void>
  tokenOptions?: Omit<ComponentProps<typeof TokenPanel>, 'report'>
}) {
  const { combat, ready, saveStatus } = useCombat()
  const [notice, setNotice] = useState<{ text: string; id: number }>()
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])
  const report = (text: string) => setNotice({ text, id: Date.now() })

  return <div className="app">
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true"><Hexagon size={34} strokeWidth={1.15} /><Swords size={16} strokeWidth={1.65} /></span>
        <div><div className="brand-name">Cielo Gris</div><div className="brand-subtitle">Mesa de combate</div></div>
      </div>
      <div className="scene">
        <Map size={18} strokeWidth={1.5} aria-hidden="true" />
        <h1 title={combat.name}>{combat.name}</h1>
      </div>
      <div className="board-header-actions">{header}<MapControls report={report} uploadMap={uploadMap} /></div>
    </header>
    <main className="workspace">
      {ready ? <Board report={report} /> : <section className="board loading">Cargando tablero…</section>}
      <TokenPanel report={report} {...tokenOptions} />
    </main>
    <footer className="statusbar">
      <div><span><Ruler size={13} aria-hidden="true" /> Escala {combat.feetPerPixel.toLocaleString('es-AR', { maximumSignificantDigits: 4 })} pies/px</span></div>
      <span className={'save-status ' + saveStatus} role="status">
        {saveStatus === 'error' ? <CloudOff size={15} aria-hidden="true" /> : <i aria-hidden="true" />}
        {!ready ? 'Abriendo combate' : { saved: uploadMap ? 'Guardado' : 'Guardado local', saving: 'Guardando…', error: 'Error al guardar' }[saveStatus]}
      </span>
      {saveStatus === 'error' && <button className="button" onClick={retryCombatSave}>Reintentar guardado</button>}
    </footer>
    <div className="notification" role="status">{notice && <div>{notice.text}</div>}</div>
  </div>
}
