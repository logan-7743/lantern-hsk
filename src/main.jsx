import { createRoot } from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './styles.css'
import { captureKeyFromUrl } from './lib/sync'

captureKeyFromUrl()
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))

const root = createRoot(document.getElementById('root'))
const render = () => root.render(<ErrorBoundary onReset={render}><App key={Date.now()} /></ErrorBoundary>)
render()
