import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Tokens del manual de marca (fuente única) y, encima, los estilos del dashboard.
import '../../marca/tokens/solarnexus.css'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
