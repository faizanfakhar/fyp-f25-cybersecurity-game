import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { startAccessibility } from './accessibility'

document.documentElement.classList.add('dark')
// Text size, colour-safe palette and reduced motion follow the settings.
startAccessibility()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)