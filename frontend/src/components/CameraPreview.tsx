import { useCallback, useEffect, useRef, useState } from 'react'
import type { DetectedObject } from '../lib/detection'

type CameraState = 'stopped' | 'starting' | 'live'

interface CameraPreviewProps {
  onVideoElement: (video: HTMLVideoElement | null) => void
  onCameraStateChange: (active: boolean) => void
  detections: DetectedObject[]
  frameWidth: number
  frameHeight: number
}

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

export function CameraPreview({
  onVideoElement,
  onCameraStateChange,
  detections,
  frameWidth,
  frameHeight,
}: CameraPreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const overlayRef = useRef<HTMLCanvasElement | null>(null)
  const [cameraState, setCameraState] = useState<CameraState>('stopped')
  const [errorMessage, setErrorMessage] = useState('')

  const attachVideo = useCallback(
    (video: HTMLVideoElement | null) => {
      videoRef.current = video
      onVideoElement(video)
    },
    [onVideoElement],
  )

  const handleCameraDisconnect = useCallback(() => {
    const stream = streamRef.current
    streamRef.current = null
    stream?.getTracks().forEach((track) => {
      track.onended = null
      track.stop()
    })
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraState('stopped')
    setErrorMessage('The camera disconnected. Reconnect it to continue.')
    onCameraStateChange(false)
  }, [onCameraStateChange])

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => {
        track.onended = null
        track.stop()
      })
    },
    [],
  )

  useEffect(() => {
    const canvas = overlayRef.current
    const video = videoRef.current
    const frame = canvas?.parentElement
    if (!canvas || !video || !frame) return

    const drawDetections = () => {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = window.devicePixelRatio || 1
      const width = Math.max(1, Math.round(bounds.width * pixelRatio))
      const height = Math.max(1, Math.round(bounds.height * pixelRatio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }

      const context = canvas.getContext('2d')
      if (!context) return
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      context.clearRect(0, 0, bounds.width, bounds.height)
      if (!frameWidth || !frameHeight || !detections.length) return

      const scale = Math.max(bounds.width / frameWidth, bounds.height / frameHeight)
      const offsetX = (bounds.width - frameWidth * scale) / 2
      const offsetY = (bounds.height - frameHeight * scale) / 2
      context.font = '12px Segoe UI, sans-serif'
      context.textBaseline = 'middle'
      context.lineWidth = 2

      for (const detection of detections) {
        const left = (frameWidth - detection.x2) * scale + offsetX
        const top = detection.y1 * scale + offsetY
        const right = (frameWidth - detection.x1) * scale + offsetX
        const bottom = detection.y2 * scale + offsetY
        const label = `${detection.label} ${Math.round(detection.confidence * 100)}%`
        const labelWidth = context.measureText(label).width + 12
        const labelTop = Math.max(0, top - 23)

        context.strokeStyle = '#c8f169'
        context.strokeRect(left, top, right - left, bottom - top)
        context.fillStyle = '#11120fe8'
        context.fillRect(left, labelTop, labelWidth, 20)
        context.fillStyle = '#d7fa8c'
        context.fillText(label, left + 6, labelTop + 10)
      }
    }

    const observer = new ResizeObserver(drawDetections)
    observer.observe(frame)
    drawDetections()
    return () => observer.disconnect()
  }, [cameraState, detections, frameHeight, frameWidth])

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
      stream.getVideoTracks().forEach((track) => {
        track.onended = handleCameraDisconnect
      })

      if (!videoRef.current) {
        throw new Error('The camera preview could not be initialized.')
      }

      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setCameraState('live')
      onCameraStateChange(true)
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => {
        track.onended = null
        track.stop()
      })
      streamRef.current = null
      if (videoRef.current) {
        videoRef.current.srcObject = null
      }
      setCameraState('stopped')
      onCameraStateChange(false)
      setErrorMessage(cameraErrorMessage(error))
    }
  }

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => {
      track.onended = null
      track.stop()
    })
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraState('stopped')
    onCameraStateChange(false)
    setErrorMessage('')
  }

  const isLive = cameraState === 'live'

  return (
    <div className="camera-content">
      <div className={`camera-frame camera-frame-${cameraState}`}>
        <video
          ref={attachVideo}
          autoPlay
          muted
          playsInline
          aria-label="Live webcam preview"
          className="camera-video"
        />
        <canvas
          ref={overlayRef}
          aria-hidden="true"
          className="camera-overlay"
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
