import { apiResponse, ApiError } from '../../shared/services/api'
import type { Encounter } from './models'

export function watchEncounter(id: string, changed: (board?: Encounter) => void, removed: () => void) {
  const controller = new AbortController()
  const { signal } = controller
  let retry: number | undefined

  async function connect() {
    try {
      const response = await apiResponse('/encounters/' + id + '/events', {
        signal, headers: { Accept: 'text/event-stream' },
      })
      if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        throw new Error('No se pudo abrir la conexión del combate.')
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      try {
        let buffer = ''
        let event = ''
        let payload = ''
        while (!signal.aborted) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += value
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const chunk of lines) {
            const line = chunk.replace(/\r$/, '')
            if (line.startsWith('event:')) event = line.slice(6).trim()
            else if (line.startsWith('data:')) payload += line.slice(5).trimStart() + '\n'
            else if (!line) {
              if (event === 'changed') {
                let board: Encounter | undefined
                try { if (payload.startsWith('{')) board = JSON.parse(payload) as Encounter } catch { /* Fall back to a full read. */ }
                changed(board)
              }
              event = ''
              payload = ''
            }
          }
        }
      } finally {
        await reader.cancel().catch(() => undefined)
        reader.releaseLock()
      }
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 404) {
        removed()
        return
      }
    }
    if (!signal.aborted) retry = window.setTimeout(() => void connect(), 1500)
  }

  void connect()
  return () => {
    controller.abort()
    window.clearTimeout(retry)
  }
}
