import { Component } from 'react'

// Never show a blank page: catch render errors and offer a way back.
// The way back is a real page load: a screen whose file failed to load stays broken until then.
export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error('[Lantern]', error, info) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="crash">
        <div className="crash-card">
          <div className="done-badge fail">错</div>
          <h2>Something went wrong</h2>
          <p className="muted">Your progress is saved. Head back home and carry on.</p>
          <pre>{String(this.state.error?.message || this.state.error)}</pre>
          <button className="btn primary" onClick={() => location.assign('/')}>Back to home</button>
        </div>
      </div>
    )
  }
}
