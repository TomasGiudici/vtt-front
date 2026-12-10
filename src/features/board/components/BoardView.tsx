import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Board } from './Board'
import { retryCombatSave, useCombat } from '../state/combatStore'
import type { MapDimensions } from '../../maps/models'
import type { TokenOptions } from './TokenInspector'
import { TokenPanel } from './TokenPanel'
import { useBoardImages } from '../hooks/useBoardImages'
import { LoadingScreen } from '../../../shared/components/LoadingScreen'

export function BoardView({ live = false, opening = false, savedMapPicker, uploadMap, tokenOptions, recover }: {
  recover?(): Promise<void>
  live?: boolean
  opening?: boolean
  savedMapPicker?: ReactNode
  uploadMap?(file: File | undefined, name: string, dimensions: MapDimensions): Promise<void>
  tokenOptions?: TokenOptions
}) {
  const { combat, ready, saveStatus } = useCombat()
  const { loading, missingImages, imageFor } = useBoardImages(combat, ready && !opening)
  const [panelOpen, setPanelOpen] = useState(true)
  const [notice, setNotice] = useState<{ text: string; id: number }>()
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])
  const report = (text: string) => setNotice({ text, id: Date.now() })

  return <div className="app">
    {!live && <header className="cloud-nav"><span className="brand-name">Cielo Gris</span></header>}
    {loading ? <LoadingScreen label="Cargando combate." /> :
      <main className={'workspace' + (panelOpen ? '' : ' participants-collapsed')}>
        <Board report={report} live={live} imageFor={imageFor}
          uploadMap={uploadMap} savedMapPicker={savedMapPicker} tokenOptions={tokenOptions} />
        <TokenPanel imageFor={imageFor} open={panelOpen} toggle={() => setPanelOpen(value => !value)} />
        {(missingImages > 0 || saveStatus === 'error') && <div className="board-alerts">
          {missingImages > 0 && <div role="status">
            {missingImages === 1 ? 'Una imagen no se pudo cargar' : missingImages + ' imágenes no se pudieron cargar'}
          </div>}
          {saveStatus === 'error' && <div>
            <span role="alert">Error al guardar</span>
            <button className="button" onClick={recover ?? retryCombatSave}>
              {recover ? 'Cargar última versión' : 'Reintentar guardado'}
            </button>
          </div>}
        </div>}
      </main>}
    <div className="notification" role="status">{notice && <div>{notice.text}</div>}</div>
  </div>
}
