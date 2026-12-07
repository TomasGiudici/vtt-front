import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Map } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Board } from './Board'
import { retryCombatSave, useCombat } from '../state/combatStore'
import type { MapDimensions } from '../../maps/models'
import { MapControls } from './MapControls'
import { TokenPanel } from './TokenPanel'

export function BoardView({ toolbarHost, header, uploadMap, tokenOptions, recover }: {
  recover?(): Promise<void>
  toolbarHost?: HTMLElement | null
  header?: ReactNode
  uploadMap?(file: File, name: string, dimensions: MapDimensions): Promise<void>
  tokenOptions?: ComponentProps<typeof TokenPanel>
}) {
  const { combat, ready, saveStatus } = useCombat()
  const [notice, setNotice] = useState<{ text: string; id: number }>()
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])
  const report = (text: string) => setNotice({ text, id: Date.now() })

  const controls = <>
      <div className="scene">
        <Map size={18} strokeWidth={1.5} aria-hidden="true" />
        <h1 title={combat.name}>{combat.name}</h1>
      </div>
      <div className="board-header-actions">{header}<MapControls report={report} uploadMap={uploadMap} /></div>
  </>
  return <div className="app">
    {toolbarHost === undefined
      ? <header className="cloud-nav local-board-nav"><span className="brand-name">Cielo Gris</span>{controls}</header>
      : toolbarHost && createPortal(controls, toolbarHost)}
    <main className="workspace">
      {ready ? <Board report={report} live={toolbarHost !== undefined} /> : <section className="board loading">Cargando tablero…</section>}
      <TokenPanel {...tokenOptions} />
    </main>
    {saveStatus === 'error' && <div className="board-save-error" role="alert">
      Error al guardar. <button className="button" onClick={recover ?? retryCombatSave}>
        {recover ? 'Cargar última versión' : 'Reintentar guardado'}
      </button>
    </div>}
    <div className="notification" role="status">{notice && <div>{notice.text}</div>}</div>
  </div>
}
