import { useCallback, useEffect, useState } from 'react'
import { CameraPreview } from './components/CameraPreview'
import { useDetection } from './hooks/useDetection'
import { getBackendHealth } from './lib/api'
import './App.css'

type BackendStatus = 'checking' | 'online' | 'offline'

function App() {
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking')
  const [backendMessage, setBackendMessage] = useState('')
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [detectionEnabled, setDetectionEnabled] = useState(false)
  const [detectionAttempt, setDetectionAttempt] = useState(0)
  const [confidence, setConfidence] = useState(0.35)
  const [detectionNotice, setDetectionNotice] = useState('')

  const detection = useDetection({
    enabled: detectionEnabled,
    video: videoElement,
    confidence,
    attempt: detectionAttempt,
  })

  const handleVideoElement = useCallback((video: HTMLVideoElement | null) => {
    setVideoElement(video)
  }, [])

  const handleCameraStateChange = useCallback((active: boolean) => {
    setCameraActive(active)
    if (active) {
      setDetectionNotice('')
    } else {
      setDetectionEnabled(false)
      setDetectionNotice('Camera is off. Start the camera before detection.')
    }
  }, [])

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

  const detectionStatusLabel = {
    idle: 'Detection off',
    connecting: 'Connecting',
    loading: 'Loading YOLO26n',
    running: 'Detecting',
    error: 'Detection unavailable',
  }[detection.status]

  const handleDetectionButton = () => {
    setDetectionNotice('')
    if (detectionEnabled && detection.status === 'error') {
      setDetectionAttempt((current) => current + 1)
      return
    }
    setDetectionEnabled((current) => !current)
  }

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
            <strong>Local by design.</strong>
            <p>
              Active detection sends sampled frames to this device only. Nothing
              is recorded.
            </p>
          </div>
          <span className="version-label">PHASE 2 · OBJECT DETECTION</span>
        </div>
      </aside>

      <main className="main-content" id="dashboard">
        <header className="topbar">
          <span className="breadcrumb">Workspace <span>/</span> Vision</span>
          <div className={`connection-status status-${backendStatus}`} role="status">
            <span className="status-dot" />
            {statusLabel}
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <div className="eyebrow"><span /> REAL-TIME LOCAL VISION</div>
              <h1>See what’s in view.</h1>
              <p>
                Detect everyday objects from your camera using a lightweight
                model running on this PC.
              </p>
            </div>
            <div className="heading-badge">
              <span className="heading-badge-mark">I</span>
              <span>IRIS <strong>02</strong></span>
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
              <CameraPreview
                onVideoElement={handleVideoElement}
                onCameraStateChange={handleCameraStateChange}
                detections={detection.detections}
                frameWidth={detection.frameWidth}
                frameHeight={detection.frameHeight}
              />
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
                    <strong>Inference</strong>
                    <small>
                      {detection.status === 'running'
                        ? `${detection.deviceName} · ${detection.model}`
                        : detectionStatusLabel}
                    </small>
                  </span>
                  <span
                    className={`mini-status ${detection.status === 'running' ? 'mini-online' : detection.status === 'error' ? 'mini-offline' : 'mini-checking'}`}
                    aria-label={detectionStatusLabel}
                  />
                </div>
              </section>

              <section className="panel detections-panel" aria-labelledby="detections-heading">
                <div className="detections-heading">
                  <div>
                    <div className="section-kicker">LIVE ANALYSIS</div>
                    <h2 id="detections-heading">Detected objects</h2>
                  </div>
                  <span className={`detection-state state-${detection.status}`}>
                    <span />
                    {detectionStatusLabel}
                  </span>
                </div>

                <button
                  className={`detection-button ${detectionEnabled && detection.status !== 'error' ? 'detection-button-stop' : ''}`}
                  type="button"
                  onClick={handleDetectionButton}
                  disabled={!cameraActive && !detectionEnabled}
                >
                  {detectionEnabled && detection.status !== 'error' ? (
                    <>
                      <span className="stop-square" aria-hidden="true" />
                      Stop detection
                    </>
                  ) : (
                    <>
                      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <path d="M10 3v2M10 15v2M3 10h2M15 10h2M5.05 5.05l1.42 1.42m7.06 7.06 1.42 1.42m0-10-1.42 1.42m-7.06 7.06-1.42 1.42" />
                        <circle cx="10" cy="10" r="4" />
                      </svg>
                      {detection.status === 'error' ? 'Retry detection' : 'Start detection'}
                    </>
                  )}
                </button>

                <label className="confidence-control" htmlFor="confidence-threshold">
                  <span>
                    Confidence threshold
                    <strong>{Math.round(confidence * 100)}%</strong>
                  </span>
                  <input
                    id="confidence-threshold"
                    type="range"
                    min="0.1"
                    max="0.9"
                    step="0.05"
                    value={confidence}
                    onChange={(event) => setConfidence(Number(event.currentTarget.value))}
                    style={{
                      background: `linear-gradient(90deg, #c8f169 0%, #c8f169 ${((confidence - 0.1) / 0.8) * 100}%, #393a32 ${((confidence - 0.1) / 0.8) * 100}%, #393a32 100%)`,
                    }}
                    aria-valuetext={`${Math.round(confidence * 100)} percent`}
                  />
                  <span className="range-labels"><small>More detections</small><small>Higher certainty</small></span>
                </label>

                <div className="detection-metrics" aria-live="polite">
                  <div className="metric-card">
                    <strong>{detection.fps.toFixed(1)}</strong>
                    <span>FPS</span>
                  </div>
                  <div className="metric-card">
                    <strong>{detection.latencyMs === null ? '—' : `${detection.latencyMs.toFixed(0)} ms`}</strong>
                    <span>LATENCY</span>
                  </div>
                  <div className="metric-card">
                    <strong>{detection.objectCount}</strong>
                    <span>OBJECTS</span>
                  </div>
                </div>

                <div className="object-list">
                  <div className="object-list-heading">
                    <span>Current frame</span>
                    <span>{detection.objectCount}</span>
                  </div>
                  {detection.detections.length > 0 ? (
                    <ul>
                      {detection.detections.map((item, index) => (
                        <li key={`${item.label}-${index}`}>
                          <span className="object-indicator" />
                          <strong>{item.label}</strong>
                          <span>{Math.round(item.confidence * 100)}%</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="object-list-empty">
                      {detection.error ||
                        (detection.status === 'running'
                          ? 'No objects above the confidence threshold.'
                          : 'Start the camera and detection to see objects.')}
                    </p>
                  )}
                </div>
                {detectionNotice && <p className="detection-notice" role="status">{detectionNotice}</p>}
                {detection.error && detection.detections.length > 0 && (
                  <p className="detection-notice" role="status">{detection.error}</p>
                )}
              </section>
            </aside>
          </div>

          <footer className="page-footer">
            <span>SEE. UNDERSTAND. REMEMBER. ACT.</span>
            <span>Frames stay on this device <i /> No recording</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
