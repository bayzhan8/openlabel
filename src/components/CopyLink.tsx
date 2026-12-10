import { useEffect, useRef, useState } from 'react'

export function CopyLink() {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    const href = window.location.href
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(href)
      confirmed()
    } catch {
      setStatus('manual')
    }
  }

  function confirmed() {
    setStatus('copied')
    timer.current = setTimeout(() => setStatus('idle'), 1800)
  }

  return <div className="stack compact">
    <button onClick={() => void copy()}>Copy link</button>
    {status === 'copied' && <span role="status">Copied</span>}
    {status === 'manual' && <label>Copy this link manually
      <input readOnly value={window.location.href} ref={input => { if (input) { input.focus(); input.select() } }} />
    </label>}
  </div>
}
