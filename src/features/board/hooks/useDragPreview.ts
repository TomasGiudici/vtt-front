import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, apiUrl, ApiError } from '../../../shared/services/api'
import type { Point, Token } from '../domain/types'

type Preview = { sender: string; position: Point; dropId?: string }
type Pin = Point & { id: number }
type DragFrame = { type: 'move'; tokenId: string; x: number; y: number }
  | { type: 'end'; tokenId: string }
  | { type: 'drop'; tokenId: string; dropId: string; x: number; y: number }
  | { type: 'rollback'; tokenId: string; dropId: string }

export function useDragPreview(tokens: Token[], encounterId?: string) {
  const [positions, setPositions] = useState<Record<string, Preview>>({})
  const [pins, setPins] = useState<Pin[]>([])
  const nextPin = useRef(0)
  const connection = useRef<WebSocket | null>(null)
  const lastMove = useRef(-Infinity)
  const currentDrag = useRef<Extract<DragFrame, { type: 'move' }> | null>(null)
  const addPin = useCallback((position: Point) => {
    const id = nextPin.current++
    setPins(previous => [...previous, { ...position, id }])
  }, [])
  const removePin = useCallback((id: number) => {
    setPins(previous => previous.filter(pin => pin.id !== id))
  }, [])

  useLayoutEffect(() => {
    const confirmed = Object.entries(positions).filter(([id, preview]) => {
      if (!preview.dropId) return false
      const token = tokens.find(token => token.id === id)
      return !token || (token.position.x === preview.position.x && token.position.y === preview.position.y)
    })
    if (!confirmed.length) return
    setPositions(previous => {
      const next = { ...previous }
      for (const [id, preview] of confirmed) if (next[id] === preview) delete next[id]
      return next
    })
  }, [positions, tokens])

  useEffect(() => {
    if (!encounterId || !apiUrl) return
    const url = new URL(apiUrl + '/encounters/drag-preview', window.location.origin)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const controller = new AbortController()
    const timers = new Map<string, { sender: string; id: number }>()
    let socket: WebSocket | undefined
    let retry: number | undefined
    let connectTimeout: number | undefined

    const clear = () => {
      timers.forEach(timer => window.clearTimeout(timer.id))
      timers.clear()
      setPositions({})
    }

    const schedule = () => {
      if (!controller.signal.aborted) retry = window.setTimeout(() => void connect(), 1500)
    }

    async function connect() {
      try {
        const { ticket } = await api<{ ticket: string }>('/encounters/' + encounterId + '/drag-ticket', {
          method: 'POST', signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const client = new WebSocket(url)
        socket = client
        connectTimeout = window.setTimeout(() => client.close(), 8000)
        client.onopen = () => client.send(JSON.stringify({ ticket }))
        client.onclose = () => {
          window.clearTimeout(connectTimeout)
          if (connection.current === client) connection.current = null
          if (controller.signal.aborted) return
          clear()
          schedule()
        }
        client.onmessage = ({ data }) => {
          if (controller.signal.aborted) return
          let event: { type?: string; tokenId?: string; sender?: string; dropId?: string; x?: number; y?: number }
          try { event = JSON.parse(data) } catch { return }
          if (!event || typeof event !== 'object') return
          if (event.type === 'ready') {
            window.clearTimeout(connectTimeout)
            connection.current = client
            return
          }
          const { tokenId, sender } = event
          if (event.type === 'pin' && sender && Number.isFinite(event.x) && Number.isFinite(event.y) &&
              typeof event.x === 'number' && typeof event.y === 'number') {
            addPin({ x: event.x, y: event.y })
            return
          }
          if (!tokenId || !sender) return
          const expire = (delay: number) => {
            window.clearTimeout(timers.get(tokenId)?.id)
            const id = window.setTimeout(() => {
              timers.delete(tokenId)
              setPositions(previous => {
                if (previous[tokenId]?.sender !== sender) return previous
                const next = { ...previous }
                delete next[tokenId]
                return next
              })
            }, delay)
            timers.set(tokenId, { sender, id })
          }
          if ((event.type === 'move' || event.type === 'drop') && typeof event.x === 'number' && typeof event.y === 'number') {
            const position = { x: event.x, y: event.y }
            const dropId = event.type === 'drop' ? event.dropId : undefined
            setPositions(previous => ({ ...previous, [tokenId]: { position, sender, dropId } }))
            // A missing confirmation (e.g. a disconnected sender) must not lock the token forever.
            expire(dropId ? 60_000 : 1200)
          } else if (event.type === 'rollback' && event.dropId) {
            const dropId = event.dropId
            setPositions(previous => {
              if (previous[tokenId]?.sender !== sender || previous[tokenId]?.dropId !== dropId) return previous
              const next = { ...previous }
              delete next[tokenId]
              return next
            })
          } else if (event.type === 'end' && timers.get(tokenId)?.sender === sender) {
            expire(0)
          }
        }
      } catch (error) {
        if (!(error instanceof ApiError && [401, 403, 404].includes(error.status))) schedule()
      }
    }

    const keepPreview = window.setInterval(() => {
      if (currentDrag.current) sendPreview(currentDrag.current)
    }, 500)
    void connect()
    return () => {
      controller.abort()
      window.clearInterval(keepPreview)
      currentDrag.current = null
      lastMove.current = -Infinity
      connection.current = null
      window.clearTimeout(retry)
      window.clearTimeout(connectTimeout)
      socket?.close()
      clear()
    }
  }, [encounterId, addPin])

  function sendPin(position: Point) {
    addPin(position)
    const socket = connection.current
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify({ type: 'pin', ...position }))
    return true
  }

  function sendPreview(event: DragFrame) {
    if (event.type !== 'rollback') currentDrag.current = event.type === 'move' ? event : null
    const socket = connection.current
    if (socket?.readyState !== WebSocket.OPEN || (event.type === 'move' && socket.bufferedAmount > 4096)) return
    if (event.type === 'move') {
      const now = performance.now()
      if (now - lastMove.current < 100) return
      lastMove.current = now
    }
    socket.send(JSON.stringify(event))
  }

  return { positions, sendPreview, pins, sendPin, removePin }
}
