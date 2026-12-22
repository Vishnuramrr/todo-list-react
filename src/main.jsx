import RenderBoundary from './components/ui/RenderBoundary'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'
import { pwaUpdates } from './lib/pwaUpdates'

// Electron file:// builds and the development server do not register a worker.
if(import.meta.env.PROD&&['http:','https:'].includes(window.location.protocol)&&'serviceWorker' in navigator){
  pwaUpdates.start(registerSW)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RenderBoundary scope="app"><App /></RenderBoundary>
  </StrictMode>,
)
