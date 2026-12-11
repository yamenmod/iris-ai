import { useEffect, useRef, useState } from 'react'
import {
  parseDetectionMessage,
  type DetectedObject,
} from '../lib/detection'

export type DetectionStatus = 'idle' | 'connecting' | 'loading' | 'running' | 'error'

export interface DetectionSession {
  status: DetectionStatus
  error: string
  model: string
  device: string
  deviceName: string
  fps: number
  latencyMs: number | null
  objectCount: number
  frameWidth: number
  frameHeight: number
  detections: DetectedObject[]
}

interface UseDetectionOptions {
  enabled: boolean
  video: HTMLVideoElement | null
  confidence: number
  attempt: number
}

const EMPTY_SESSION: DetectionSession = {
  status: 'idle',
  error: '',
  model: '',
  device: '',
  deviceName: '',
  fps: 0,
  latencyMs: null,
  objectCount: 0,
  frameWidth: 0,
  frameHeight: 0,
  detections: [],
}

const MAX_FRAME_EDGE = 640
const FRAME_INTERVAL_MS = 200
const CONNECT_TIMEOUT_MS = 8_000
const MODEL_READY_TIMEOUT_MS = 120_000
const RESPONSE_TIMEOUT_MS = 15_000

export function useDetection({
  enabled,
  video,
  confidence,
  attempt,
}: UseDetectionOptions): DetectionSession {
  const [session, setSession] = useState(EMPTY_SESSION)
  const socketRef = useRef<WebSocket | null>(null)
  const confidenceRef = useRef(confidence)
  const setupError = !video
    ? 'Start the camera preview before detection.'
    : !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
      ? 'Detection is restricted to a localhost browser session.'
      : ''

  useEffect(() => {
    confidenceRef.current = confidence
  }, [confidence])

  useEffect(() => {
    if (!enabled || setupError || !video) {
      return
    }

    let cancelled = false
    let waitingForResult = false
    let captureTimer: number | undefined
    let responseTimer: number | undefined
    let connectTimer: number | undefined
    let modelTimer: number | undefined
    let failureMessage = ''
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })

    const socketUrl = new URL('/api/detection/ws', window.location.href)
    socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:'

    let socket: WebSocket
    try {
      socket = new WebSocket(socketUrl)
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'Could not open the local detection connection.'
      window.queueMicrotask(() => {
        if (!cancelled) {
          setSession({ ...EMPTY_SESSION, status: 'error', error: message })
        }
      })
      return
    }

    socketRef.current = socket
    connectTimer = window.setTimeout(
      () => failConnection('Could not connect to the local detection backend.'),
      CONNECT_TIMEOUT_MS,
    )

    const clearConnectTimer = () => {
      if (connectTimer !== undefined) {
        window.clearTimeout(connectTimer)
        connectTimer = undefined
      }
    }

    const clearModelTimer = () => {
      if (modelTimer !== undefined) {
        window.clearTimeout(modelTimer)
        modelTimer = undefined
      }
    }

    const clearResponseTimer = () => {
      if (responseTimer !== undefined) {
        window.clearTimeout(responseTimer)
        responseTimer = undefined
      }
    }

    const failConnection = (message: string) => {
      failureMessage = message
      waitingForResult = false
      clearConnectTimer()
      clearModelTimer()
      clearResponseTimer()
      if (!cancelled) {
        setSession((current) => ({ ...current, status: 'error', error: message }))
      }
      if (socket.readyState < WebSocket.CLOSING) {
        socket.close(1011, 'Detection connection failed')
      }
    }

    const scheduleCapture = () => {
      if (cancelled) return
      captureTimer = window.setTimeout(captureFrame, FRAME_INTERVAL_MS)
    }

    const captureFrame = () => {
      if (cancelled || socket.readyState !== WebSocket.OPEN) return
      if (!context) {
        failConnection('This browser could not initialize frame capture.')
        return
      }
      if (
        !waitingForResult &&
        socket.bufferedAmount === 0 &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        const scale = Math.min(
          1,
          MAX_FRAME_EDGE / video.videoWidth,
          MAX_FRAME_EDGE / video.videoHeight,
        )
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
        context.drawImage(video, 0, 0, canvas.width, canvas.height)
        waitingForResult = true
        responseTimer = window.setTimeout(
          () => failConnection('The detection backend stopped responding.'),
          RESPONSE_TIMEOUT_MS,
        )

        canvas.toBlob(
          (blob) => {
            if (cancelled) return
            if (!blob) {
              failConnection('The browser could not encode a camera frame.')
              return
            }
            if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 0) {
              waitingForResult = false
              clearResponseTimer()
              scheduleCapture()
              return
            }
            socket.send(blob)
          },
          'image/jpeg',
          0.72,
        )
      }
      scheduleCapture()
    }

    socket.onopen = () => {
      clearConnectTimer()
      modelTimer = window.setTimeout(
        () => failConnection('YOLO26n did not finish initializing within 2 minutes.'),
        MODEL_READY_TIMEOUT_MS,
      )
      setSession({ ...EMPTY_SESSION, status: 'connecting' })
      socket.send(JSON.stringify({ type: 'start', confidence: confidenceRef.current }))
    }

    socket.onmessage = (event: MessageEvent<string>) => {
      let message
      try {
        if (typeof event.data !== 'string') {
          throw new Error('The detection backend sent an unexpected frame response.')
        }
        message = parseDetectionMessage(event.data)
      } catch (error) {
        failConnection(
          error instanceof Error ? error.message : 'Could not read the detection response.',
        )
        return
      }

      if (message.type === 'status') {
        setSession((current) => ({ ...current, status: 'loading', error: '' }))
      } else if (message.type === 'ready') {
        clearModelTimer()
        setSession({
          ...EMPTY_SESSION,
          status: 'running',
          model: message.model,
          device: message.device,
          deviceName: message.device_name,
        })
        socket.send(
          JSON.stringify({ type: 'confidence', confidence: confidenceRef.current }),
        )
        scheduleCapture()
      } else if (message.type === 'configured') {
        return
      } else if (message.type === 'result') {
        waitingForResult = false
        clearResponseTimer()
        setSession((current) => ({
          ...current,
          status: 'running',
          error: '',
          device: message.device,
          deviceName: message.device_name,
          fps: message.fps,
          latencyMs: message.latency_ms,
          objectCount: message.object_count,
          frameWidth: message.frame_width,
          frameHeight: message.frame_height,
          detections: message.detections,
        }))
      } else {
        if (!message.fatal) {
          waitingForResult = false
          clearResponseTimer()
          setSession((current) => ({ ...current, error: message.message }))
          return
        }
        failConnection(message.message)
      }
    }

    socket.onerror = () => {
      failConnection('Could not connect to the local detection backend.')
    }

    socket.onclose = () => {
      if (cancelled) return
      clearConnectTimer()
      clearModelTimer()
      clearResponseTimer()
      const message = failureMessage || 'The detection backend disconnected.'
      setSession((current) => ({ ...current, status: 'error', error: message }))
    }

    return () => {
      cancelled = true
      waitingForResult = false
      clearConnectTimer()
      clearModelTimer()
      clearResponseTimer()
      if (captureTimer !== undefined) {
        window.clearTimeout(captureTimer)
      }
      if (socketRef.current === socket) {
        socketRef.current = null
      }
      if (socket.readyState < WebSocket.CLOSING) {
        socket.close(1000, 'Detection stopped')
      }
    }
  }, [attempt, enabled, setupError, video])

  useEffect(() => {
    const socket = socketRef.current
    if (enabled && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'confidence', confidence }))
    }
  }, [confidence, enabled])

  if (!enabled) return EMPTY_SESSION
  if (setupError) return { ...EMPTY_SESSION, status: 'error', error: setupError }
  if (session.status === 'idle') {
    return { ...EMPTY_SESSION, status: 'connecting' }
  }
  return session
}
