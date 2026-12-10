import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { auth } from './shared/services/api'
import { initializeCombat } from './features/board/state/combatStore'
import { BoardView } from './features/board/components/BoardView'
import { LoadingScreen } from './shared/components/LoadingScreen'
import './shared/styles/styles.css'
import './shared/styles/cloud.css'
import './shared/styles/identity.css'

const CloudApp = lazy(() => import('./app/CloudApp'))

if (!auth) void initializeCombat()
createRoot(document.getElementById('root')!).render(auth
  ? <Suspense fallback={<LoadingScreen fullPage label="Abriendo Cielo Gris." />}><CloudApp /></Suspense>
  : <BoardView />)
