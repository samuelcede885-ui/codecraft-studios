import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces/soft.css'
import '@fontsource-variable/fraunces/soft-italic.css'
import '@fontsource-variable/dm-sans'
import './styles/brand.tokens.css'
import './styles/app.css'
import App from './App'

// index.html ya declara lang="es"; esto cubre la versión publicada como página sin <html> propio.
if (!document.documentElement.lang) document.documentElement.lang = 'es'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
