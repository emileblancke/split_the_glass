import { useEffect, useState } from "react"

/** Een adres om een foto te tonen. Het geheugen komt vrij zodra ze niet meer nodig is. */
export function useObjectUrl(blob: Blob): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const made = URL.createObjectURL(blob)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [blob])
  return url
}
