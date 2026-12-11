export interface DetectedObject {
  x1: number
  y1: number
  x2: number
  y2: number
  label: string
  confidence: number
}

export interface DetectionResult {
  type: 'result'
  frame_width: number
  frame_height: number
  latency_ms: number
  fps: number
  object_count: number
  device: string
  device_name: string
  detections: DetectedObject[]
}

export type DetectionServerMessage =
  | { type: 'status'; status: 'loading' }
  | {
      type: 'ready'
      model: string
      device: string
      device_name: string
      confidence: number
    }
  | { type: 'configured'; confidence: number }
  | DetectionResult
  | { type: 'error'; fatal: boolean; message: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parseDetection(value: unknown): DetectedObject {
  if (
    !isRecord(value) ||
    !isFiniteNumber(value.x1) ||
    !isFiniteNumber(value.y1) ||
    !isFiniteNumber(value.x2) ||
    !isFiniteNumber(value.y2) ||
    typeof value.label !== 'string' ||
    !isFiniteNumber(value.confidence)
  ) {
    throw new Error('The detection backend returned an invalid object.')
  }

  return {
    x1: value.x1,
    y1: value.y1,
    x2: value.x2,
    y2: value.y2,
    label: value.label,
    confidence: value.confidence,
  }
}

export function parseDetectionMessage(raw: string): DetectionServerMessage {
  const value: unknown = JSON.parse(raw)
  if (!isRecord(value) || typeof value.type !== 'string') {
    throw new Error('The detection backend returned an invalid message.')
  }

  if (value.type === 'status' && value.status === 'loading') {
    return { type: 'status', status: 'loading' }
  }

  if (
    value.type === 'ready' &&
    typeof value.model === 'string' &&
    typeof value.device === 'string' &&
    typeof value.device_name === 'string' &&
    isFiniteNumber(value.confidence)
  ) {
    return {
      type: 'ready',
      model: value.model,
      device: value.device,
      device_name: value.device_name,
      confidence: value.confidence,
    }
  }

  if (value.type === 'configured' && isFiniteNumber(value.confidence)) {
    return { type: 'configured', confidence: value.confidence }
  }

  if (
    value.type === 'result' &&
    isFiniteNumber(value.frame_width) &&
    isFiniteNumber(value.frame_height) &&
    isFiniteNumber(value.latency_ms) &&
    isFiniteNumber(value.fps) &&
    isFiniteNumber(value.object_count) &&
    typeof value.device === 'string' &&
    typeof value.device_name === 'string' &&
    Array.isArray(value.detections)
  ) {
    return {
      type: 'result',
      frame_width: value.frame_width,
      frame_height: value.frame_height,
      latency_ms: value.latency_ms,
      fps: value.fps,
      object_count: value.object_count,
      device: value.device,
      device_name: value.device_name,
      detections: value.detections.map(parseDetection),
    }
  }

  if (
    value.type === 'error' &&
    typeof value.fatal === 'boolean' &&
    typeof value.message === 'string'
  ) {
    return { type: 'error', fatal: value.fatal, message: value.message }
  }

  throw new Error('The detection backend returned an unrecognized message.')
}
