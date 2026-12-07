import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from '../../shared/services/api'
import type { PdfValue, Sheet } from './models'
import { sheetApi } from './api'

export function useSheetDraft(characterId: string, sheet: Sheet, onSaved: () => void) {
  const [values, setValues] = useState(sheet.values)
  const [status, setStatus] = useState<'saved' | 'pending' | 'saving' | 'error'>('saved')
  const [error, setError] = useState('')
  const edits = useRef<Record<string, PdfValue>>({})
  const request = useRef<Promise<boolean> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const revision = useRef(sheet.revision)
  const observer = useRef(onSaved)
  observer.current = onSaved

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current)
    if (request.current) return await request.current ? flush() : false
    if (!Object.keys(edits.current).length) return true
    const sent = edits.current
    edits.current = {}
    setStatus('saving')
    setError('')
    const save = sheetApi.save(characterId, revision.current, sent).then((result) => {
      revision.current = result.revision
      setStatus(Object.keys(edits.current).length ? 'pending' : 'saved')
      observer.current()
      return true
    }).catch((failure: unknown) => {
      edits.current = { ...sent, ...edits.current }
      setError(messageOf(failure))
      setStatus('error')
      return false
    }).finally(() => { request.current = null })
    request.current = save
    return save
  }, [characterId])

  const flushAll = useCallback(async () => {
    do {
      if (!await flush()) return false
    } while (Object.keys(edits.current).length)
    return true
  }, [flush])

  function edit(name: string, value: PdfValue) {
    edits.current = { ...edits.current, [name]: value }
    setValues((old) => ({ ...old, [name]: value }))
    setStatus('pending')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), 700)
  }

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (request.current || Object.keys(edits.current).length) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); clearTimeout(timer.current) }
  }, [])

  return { values, edit, status, error, flush: flushAll }
}
