import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import type { Asset } from '../domain/types'
import { useCombat } from '../state/combatStore'
import { IconButton } from '../../../shared/components/IconButton'

export function TokenPanel({ open, toggle, imageFor }: { open: boolean; toggle(): void; imageFor(asset?: Asset): HTMLImageElement | undefined }) {
  const { combat, selectedId, select, setTool, ready, dragging } = useCombat()
  return <aside className="sidebar" aria-label="Participantes">
    <div className="panel-heading">
      <h2 aria-inert={!open}>Participantes</h2>
      <IconButton icon={open ? PanelRightClose : PanelRightOpen}
        label={open ? 'Plegar participantes' : 'Desplegar participantes'}
        aria-expanded={open} aria-controls="board-participants" onClick={toggle} />
    </div>
    <ul id="board-participants" className="roster-list" inert={!open}>
      {combat.tokens.map(token => {
        const portrait = imageFor(token.portrait)
        return <li key={token.id}>
          <button className={token.faction === 'enemy' ? 'roster-item roster-enemy' : 'roster-item'}
            type="button" aria-pressed={selectedId === token.id} title={token.name} disabled={!ready || dragging}
            onClick={() => { select(token.id); setTool('select') }}>
            <span className="portrait" aria-hidden="true">
              {portrait ? <img src={portrait.src} alt="" /> : token.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="roster-name">{token.name}</span>
          </button>
        </li>
      })}
    </ul>
  </aside>
}
