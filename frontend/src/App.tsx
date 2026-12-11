import { useEffect, useState } from 'react'
import { CameraPreview } from './components/CameraPreview'
import { getBackendHealth } from './lib/api'
import './App.css'

type BackendStatus = 'checking' | 'online' | 'offline'

function App() {
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking')
  const [backendMessage, setBackendMessage] = useState('')

  useEffect(() => {
    let isMounted = true

    const checkBackend = async () => {
      try {
        await getBackendHealth()
        if (isMounted) {
          setBackendStatus('online')
          setBackendMessage('')
        }
      } catch (error) {
        if (isMounted) {
          setBackendStatus('offline')
          setBackendMessage(
            error instanceof Error ? error.message : 'Unable to reach the API.',
          )
        }
      }
    }

    void checkBackend()
    const intervalId = window.setInterval(() => void checkBackend(), 15_000)

    return () => {
      isMounted = false
      window.clearInterval(intervalId)
    }
  }, [])

  const statusLabel = {
    checking: 'Checking API',
    online: 'API connected',
    offline: 'API unavailable',
  }[backendStatus]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="IRIS home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path
                d="M4.5 16s4.2-7 11.5-7 11.5 7 11.5 7-4.2 7-11.5 7S4.5 16 4.5 16Z"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <circle cx="16" cy="16" r="3.5" fill="currentColor" />
            </svg>
          </span>
          <span className="brand-copy">
            <strong>IRIS</strong>
            <span>LOCAL INTELLIGENCE</span>
          </span>
        </a>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <a className="nav-link nav-link-active" href="#dashboard" aria-current="page">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
              <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
              <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
              <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
            </svg>
            Dashboard
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-card">
            <span className="privacy-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <rect x="4.5" y="10" width="15" height="10" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2" />
              </svg>
            </span>
            <strong>Your device. Your data.</strong>
            <p>Camera preview stays in this browser. Nothing is recorded.</p>
          </div>
          <span className="version-label">PHASE 1 · FOUNDATION</span>
        </div>
      </aside>

      <main className="main-content" id="dashboard">
        <header className="topbar">
          <span className="breadcrumb">Workspace <span>/</span> Overview</span>
          <div className={`connection-status status-${backendStatus}`} role="status">
            <span className="status-dot" />
            {statusLabel}
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <div className="eyebrow"><span /> YOUR PRIVATE AI WORKSPACE</div>
              <h1>See your world clearly.</h1>
              <p>
                A thoughtful foundation for an assistant that understands your
                surroundings — right on your device.
              </p>
            </div>
            <div className="heading-badge">
              <span className="heading-badge-mark">I</span>
              <span>IRIS <strong>01</strong></span>
            </div>
          </section>

          <div className="dashboard-grid">
            <section className="panel camera-panel" aria-labelledby="camera-heading">
              <div className="panel-heading">
                <div>
                  <div className="section-kicker">LIVE INPUT</div>
                  <h2 id="camera-heading">Camera preview</h2>
                </div>
                <span className="local-badge"><span /> LOCAL ONLY</span>
              </div>
              <CameraPreview />
            </section>

            <aside className="right-column">
              <section className="panel system-panel" aria-labelledby="system-heading">
                <div className="section-kicker">SYSTEM</div>
                <h2 id="system-heading">Your setup</h2>
                <div className="system-row">
                  <span className="system-icon api-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none">
                      <path d="M7 7h10M7 12h10M7 17h6" />
                      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
                    </svg>
                  </span>
                  <span className="system-copy">
                    <strong>IRIS API</strong>
                    <small>{backendStatus === 'online' ? 'Health check responding' : statusLabel}</small>
                  </span>
                  <span className={`mini-status mini-${backendStatus}`} aria-label={statusLabel} />
                </div>
                {backendStatus === 'offline' && (
                  <p className="backend-error" role="status">{backendMessage}</p>
                )}
                <div className="system-divider" />
                <div className="system-row">
                  <span className="system-icon privacy-system-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none">
                      <path d="M12 3.5 19 6v5.5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6l7-2.5Z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </span>
                  <span className="system-copy">
                    <strong>Privacy mode</strong>
                    <small>On · no recording</small>
                  </span>
                  <span className="mini-status mini-online" aria-label="Privacy mode active" />
                </div>
              </section>

              <section className="next-panel" aria-labelledby="next-heading">
                <div className="next-panel-top">
                  <span className="next-sparkle" aria-hidden="true">✳</span>
                  <span className="section-kicker">ON THE HORIZON</span>
                </div>
                <h2 id="next-heading">Built to grow with you.</h2>
                <p>
                  Local vision, visual memory, and voice are planned next. No
                  models run in this foundation release.
                </p>
                <a className="roadmap-link" href="https://github.com/yamenmod/iris-ai/blob/main/docs/ROADMAP.md">
                  Explore the roadmap
                  <span aria-hidden="true">↗</span>
                </a>
              </section>
            </aside>
          </div>

          <footer className="page-footer">
            <span>SEE. UNDERSTAND. REMEMBER. ACT.</span>
            <span>Private by design <i /> Running locally</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
