import { useId, useState } from 'react'
import type { ReactNode } from 'react'

export function SignalDrawer({ title, summary, badge, tone, children }: {
  title: string; summary: string; badge?: string; tone?: string; children: ReactNode
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  return <div className="signal">
    <button className="signal-button" aria-label={title} aria-describedby={`${id}-summary`} aria-controls={id}
      aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="signal-dot" data-tone={tone} aria-hidden="true" />
      <span className="signal-copy"><strong>{title}</strong><span id={`${id}-summary`}>{summary}</span></span>
      {badge && <span className="badge" data-tone={tone}>{badge}</span>}
      <span className="signal-chevron mono" aria-hidden="true">+</span>
    </button>
    <div id={id} className="signal-body" data-open={open} inert={!open} aria-hidden={!open}>
      <div className="signal-inner"><div className="signal-detail stack">{children}</div></div>
    </div>
  </div>
}
