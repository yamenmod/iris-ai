export interface BackendHealth {
  status: 'ok'
  service: 'iris-api'
}

const HEALTH_TIMEOUT_MS = 5_000

export async function getBackendHealth(): Promise<BackendHealth> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    HEALTH_TIMEOUT_MS,
  )

  let response: Response
  try {
    response = await fetch('/api/health', { signal: controller.signal })
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('The local API did not respond within 5 seconds.')
    }
    if (error instanceof TypeError) {
      throw new Error('Could not reach the local IRIS API.')
    }
    throw error
  } finally {
    window.clearTimeout(timeoutId)
  }

  if (!response.ok) {
    throw new Error(`Health check failed (${response.status}).`)
  }

  const payload: unknown = await response.json()
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('status' in payload) ||
    payload.status !== 'ok' ||
    !('service' in payload) ||
    payload.service !== 'iris-api'
  ) {
    throw new Error('The backend returned an unexpected health response.')
  }

  return { status: payload.status, service: payload.service }
}
