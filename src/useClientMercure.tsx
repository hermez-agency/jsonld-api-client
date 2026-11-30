import { useEffect, useMemo, useRef, useState } from "react"
import { clientMercure } from "@/mercure"
import { getClientConfig } from "@/config"
import { updateDataFromMercure } from "@/httpApiStore"

type MercureEvent = MessageEvent<string>

interface UseMercureReturn<T = any> {
  data: T | null
  error: Error | null
  isConnected: boolean
  onChange: (handler: (event: MercureEvent, parsed?: T | null) => void) => void
}

/**
 * Subscribes to one Mercure topic and re-renders when the API pushes an update.
 *
 * `data` holds the last message, parsed as JSON when possible. Pass a handler
 * to `onChange` to react to each event without waiting for a render.
 *
 * Each message also updates the `httpApiStore` cache (replacement, or removal
 * for a message holding only an `@id`), unless `mercureUpdatesStore` is `false`
 * in {@link configureClient}.
 *
 * @param topic The Mercure topic to subscribe to. Nothing happens while it is `undefined`.
 * @param disabled Despite its name, it enables the subscription: the hook
 * subscribes only while it is `true` (the default).
 */
export function useMercure<T = any>(
  topic: string | undefined,
  disabled: boolean = true
): UseMercureReturn<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [isConnected, setIsConnected] = useState<boolean>(false)

  // Keeps a stable reference to the caller's handler
  const externalHandlerRef = useRef<
    ((event: MercureEvent, parsed?: T | null) => void) | null
  >(null)

  const onChange = useMemo(
    () => (handler: (event: MercureEvent, parsed?: T | null) => void) => {
      externalHandlerRef.current = handler
    },
    []
  )

  useEffect(() => {
    if (!topic || !disabled) return

    const eventSource = clientMercure(topic)
    setIsConnected(true)

    eventSource.onmessage = (event: MercureEvent) => {
      let parsed: T | null = null
      try {
        parsed = JSON.parse(event.data) as T
        setData(parsed)
        if (getClientConfig().mercureUpdatesStore) updateDataFromMercure(parsed)
      } catch {
        setData(event.data as unknown as T)
      }

      if (externalHandlerRef.current) {
        externalHandlerRef.current(event, parsed)
      }
    }

    eventSource.onerror = () => {
      setIsConnected(false)
      setError(new Error("Mercure connection error"))
    }

    return () => {
      setIsConnected(false)
      eventSource.close()
    }
  }, [topic, disabled])

  return { data, error, isConnected, onChange }
}
