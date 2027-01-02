import { createRoot } from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './styles.css'
import { captureKeyFromUrl } from './lib/sync'

captureKeyFromUrl()
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>)
