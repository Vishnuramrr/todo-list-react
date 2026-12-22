import React from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/App.jsx'
import RenderBoundary from '../../src/components/ui/RenderBoundary'
import '../../src/index.css'
import { fixture } from './supabase.js'
window.fixture = fixture
if(sessionStorage.getItem('phase4-offline')==='true')Object.defineProperty(navigator,'onLine',{configurable:true,value:false})
createRoot(document.getElementById('root')).render(<React.StrictMode><RenderBoundary scope="app"><App /></RenderBoundary></React.StrictMode>)
