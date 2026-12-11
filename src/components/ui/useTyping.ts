import { useEffect, useState } from 'react'
import { playSound } from '../../services/sound'

/** How fast speech "types", per letter. */
const CHAR_MS = 22
const instant = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * Reveals `text` letter by letter with a talking blip at `voice` pitch, and returns how many letters show.
 * Calls `onDone(id)` once it's all shown. Reduced motion shows it at once.
 */
export function useTyping(text: string, voice?: number, id = 0, onDone?: (id: number) => void) {
  const [typed, setTyped] = useState({ text: '', n: 0 })

  useEffect(() => {
    let i = 0
    const timer = setInterval(() => {
      i = instant() ? text.length : i + 1
      setTyped({ text, n: i })
      if (i % 3 === 1 && /\w/.test(text[i - 1] ?? '')) playSound('talk', voice)
      if (i >= text.length) {
        clearInterval(timer)
        onDone?.(id)
      }
    }, CHAR_MS)
    return () => clearInterval(timer)
  }, [text, voice, id, onDone])

  return typed.text === text ? typed.n : 0
}
