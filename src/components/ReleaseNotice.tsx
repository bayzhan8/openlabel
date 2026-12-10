import { useEffect, useState } from 'react'

export function ReleaseNotice() {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const workers = navigator.serviceWorker
    let controller = workers.controller
    const controllerChanged = () => {
      const next = workers.controller
      if (!next) return
      if (controller && next !== controller) setAvailable(true)
      controller = next
    }
    const registration = workers.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }).catch(() => undefined)
    const check = () => {
      if (document.visibilityState === 'visible') {
        void registration.then(worker => worker?.update()).catch(() => undefined)
      }
    }
    workers.addEventListener('controllerchange', controllerChanged)
    document.addEventListener('visibilitychange', check)
    check()
    return () => {
      workers.removeEventListener('controllerchange', controllerChanged)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  return available && <div className="release-bar">
    <span role="status">New version</span>
    <button onClick={() => window.location.reload()}>Reload</button>
  </div>
}
