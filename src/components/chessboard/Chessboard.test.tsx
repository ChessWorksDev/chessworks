import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { applyDarkMode, updateSettings } from '../../stores/settings'
import { Chessboard } from './Chessboard'

afterEach(cleanup)

describe('king animations', () => {
  it('shakes the king in check', () => {
    const { container } = render(<Chessboard fen="rnbqkbnr/ppppp1pp/8/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2" />)
    expect(container.querySelector('.king-shake')?.closest('button')?.getAttribute('aria-label')).toBe('e8, black king')
    expect(container.querySelector('.king-shard')).toBeNull()
  })

  it('topples and cracks the checkmated king into three', () => {
    const { container } = render(<Chessboard fen="rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3" />)
    const fall = container.querySelector('.king-fall')
    expect(fall?.closest('button')?.getAttribute('aria-label')).toBe('e1, white king')
    expect(fall?.querySelectorAll('.king-shard')).toHaveLength(3)
    expect(container.querySelector('.king-shake')).toBeNull()
  })
})

describe('dark mode', () => {
  it('follows the setting', () => {
    updateSettings({ darkMode: true })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    updateSettings({ darkMode: false })
    applyDarkMode()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})
