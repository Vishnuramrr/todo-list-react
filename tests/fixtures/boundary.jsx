import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import RenderBoundary from '../../src/components/ui/RenderBoundary'
import '../../src/index.css'
import '../../src/App.css'
import '../../src/styles/tokens.css'
import '../../src/styles/workspace.css'

function Screen({ broken }) {
  if (broken) throw new Error('Synthetic boundary verification')
  return <p data-working-screen>Screen ready</p>
}
function Fixture() {
  const [broken,setBroken]=useState(false),[page,setPage]=useState(0)
  return <main className="app ms-app"><nav><button onClick={()=>setBroken(true)}>Trigger render failure</button><button onClick={()=>{setBroken(false);setPage(value=>value+1)}}>Open another screen</button></nav><RenderBoundary key={page} scope={new URLSearchParams(location.search).get('scope')||'page'} onRetry={()=>setBroken(false)}><Screen broken={broken}/></RenderBoundary></main>
}
window.boundaryCaught=0
createRoot(document.getElementById('root'),{onCaughtError(error){if(error.message!=='Synthetic boundary verification')throw error;window.boundaryCaught++}}).render(<Fixture/> )
