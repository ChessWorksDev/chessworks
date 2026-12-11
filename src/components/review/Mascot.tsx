import type { ReactNode } from 'react'
import { Pip } from '../pip/Pip'
import { SpeechBubble } from '../ui/SpeechBubble'
import { useTyping } from '../ui/useTyping'

type Props = {
  level: number
  title?: ReactNode
  /** Sits on the bubble's top corner. */
  badge?: ReactNode
  text: string
  /** Passed back to `onDone` once the whole text is shown. */
  id: number
  onDone: (id: number) => void
}

/** Pip with a speech bubble that types its text letter by letter, with a little blip as he talks. */
export function Mascot({ level, title, badge, text, id, onDone }: Props) {
  const shown = useTyping(text, undefined, id, onDone)
  return (
    <div className="flex items-end gap-2">
      <Pip level={level} talking={shown < text.length} />
      <SpeechBubble text={text} shown={shown} title={title} badge={badge} className="mb-6" />
    </div>
  )
}
