import '@fontsource-variable/mona-sans/wght.css'
import '@fontsource/commit-mono/latin-400.css'
import '@fontsource/commit-mono/latin-600.css'
import './styles/tokens.css'
import './styles/app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
