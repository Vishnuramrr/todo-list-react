import React from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/App.jsx'
import '../../src/index.css'

if (new URLSearchParams(location.search).has('storage-blocked')) {
  Storage.prototype.getItem = () => { throw new DOMException('Synthetic denied storage', 'SecurityError') }
  Storage.prototype.setItem = () => { throw new DOMException('Synthetic denied storage', 'SecurityError') }
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>)
