export interface BackendHealth {
  status: 'ok'
  service: 'iris-api'
}

export async function getBackendHealth(): Promise<BackendHealth> {
  const response = await fetch('/api/health')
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
