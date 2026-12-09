import { Component } from 'react'
import type { ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <main className="page">
      <section className="card stack" aria-labelledby="app-error">
        <p className="eyebrow">OpenLabel</p>
        <h1 id="app-error">OpenLabel could not continue</h1>
        <p>Reload the page to try again. Reloading does not clear your local data.</p>
        <div><button className="primary" onClick={() => window.location.reload()}>Reload OpenLabel</button></div>
      </section>
    </main>
  }
}
