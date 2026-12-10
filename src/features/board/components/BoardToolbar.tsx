import { Crosshair, MapPin, Minus, MousePointer2, Plus, Ruler } from 'lucide-react'
import { IconButton } from '../../../shared/components/IconButton'
import { useCombat } from '../state/combatStore'
import { AddTokenDialog } from './AddTokenDialog'
import { MapControls } from './MapControls'
import { TokenInspector, type TokenOptions } from './TokenInspector'
import type { ComponentProps } from 'react'

export function BoardToolbar({ tokenOptions, report, uploadMap, savedMapPicker, camera }: ComponentProps<typeof MapControls> & {
  tokenOptions?: TokenOptions
  camera: { percent: number; zoom(multiplier: number): void; center(): void }
}) {
  const { combat, tool, setTool, ready, dragging } = useCombat()
  const disabled = !ready || dragging
  return <nav className="board-toolbar" aria-label="Herramientas del tablero">
    <IconButton icon={MousePointer2} label="Seleccionar fichas (V)" disabled={disabled}
      pressed={tool === 'select'} onClick={() => setTool('select')} />
    <IconButton icon={Ruler} label="Medir distancia (M)" disabled={disabled}
      pressed={tool === 'measure'} onClick={() => setTool(tool === 'measure' ? 'select' : 'measure')} />
    <IconButton icon={MapPin} label="Colocar pines temporales" disabled={disabled}
      pressed={tool === 'pin'} onClick={() => setTool(tool === 'pin' ? 'select' : 'pin')} />
    <hr />
    <AddTokenDialog {...tokenOptions} />
    {(!combat.access || combat.access.isDm) && <MapControls report={report} uploadMap={uploadMap} savedMapPicker={savedMapPicker} />}
    <TokenInspector {...tokenOptions} />
    <hr />
    <IconButton label="Alejar" icon={Minus} onClick={() => camera.zoom(1 / 1.2)} />
    <span className="board-zoom-value" aria-label={`Zoom: ${camera.percent}%`}>{camera.percent}%</span>
    <IconButton label="Acercar" icon={Plus} onClick={() => camera.zoom(1.2)} />
    <IconButton label="Centrar" icon={Crosshair} onClick={camera.center} />
  </nav>
}
