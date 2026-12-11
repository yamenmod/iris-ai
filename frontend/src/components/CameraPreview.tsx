import { useEffect, useRef, useState } from 'react'

type CameraState = 'stopped' | 'starting' | 'live'

function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Camera access was denied. Allow camera access in your browser settings and try again.'
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'No camera was found. Connect a webcam and try again.'
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return 'The camera is unavailable or already in use by another application.'
    }
  }
  return error instanceof Error ? error.message : 'Could not start the camera preview.'
}

export function CameraPreview() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [cameraState, setCameraState] = useState<CameraState>('stopped')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
    },
    [],
  )

  const startCamera = async () => {
    setErrorMessage('')
    setCameraState('starting')

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not available in this browser.')
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user' },
      })
      streamRef.current = stream

      if (!videoRef.current) {
        throw new Error('The camera preview could not be initialized.')
      }

      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setCameraState('live')
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      if (videoRef.current) {
        videoRef.current.srcObject = null
      }
      setCameraState('stopped')
      setErrorMessage(cameraErrorMessage(error))
    }
  }

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraState('stopped')
    setErrorMessage('')
  }

  const isLive = cameraState === 'live'

  return (
    <div className="camera-content">
      <div className={`camera-frame camera-frame-${cameraState}`}>
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="Live webcam preview"
          className="camera-video"
        />
        {!isLive && (
          <div className="camera-placeholder">
            <span className={`camera-placeholder-icon ${cameraState === 'starting' ? 'is-loading' : ''}`}>
              <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <rect x="6" y="12" width="25" height="24" rx="5" />
                <path d="m31 20 11-6v20l-11-6" />
                <path d="M15 20h7M18.5 16.5v7" />
              </svg>
            </span>
            <strong>{cameraState === 'starting' ? 'Connecting to camera…' : 'Your camera is off'}</strong>
            <span>
              {cameraState === 'starting'
                ? 'Waiting for browser permission'
                : 'Start a private preview whenever you’re ready.'}
            </span>
          </div>
        )}
        {isLive && (
          <span className="camera-live-pill"><span /> LIVE PREVIEW</span>
        )}
        <span className="camera-frame-caption">IRIS VISION · PREVIEW</span>
      </div>

      <div className="camera-controls">
        <div className="camera-control-copy">
          <span className={`camera-state-dot camera-state-${cameraState}`} />
          <span>
            <strong>{isLive ? 'Camera is active' : 'Camera is inactive'}</strong>
            <small>{isLive ? 'Preview only · nothing is being saved' : 'No camera data is being accessed'}</small>
          </span>
        </div>
        {isLive ? (
          <button className="camera-button camera-button-stop" type="button" onClick={stopCamera}>
            <span className="stop-square" aria-hidden="true" />
            Stop preview
          </button>
        ) : (
          <button
            className="camera-button camera-button-start"
            type="button"
            onClick={() => void startCamera()}
            disabled={cameraState === 'starting'}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <rect x="2.5" y="5" width="10.5" height="10" rx="2" />
              <path d="m13 8 4.5-2.5v9L13 12" />
            </svg>
            {cameraState === 'starting' ? 'Connecting…' : 'Start preview'}
          </button>
        )}
      </div>
      {errorMessage && <p className="camera-error" role="alert">{errorMessage}</p>}
    </div>
  )
}
