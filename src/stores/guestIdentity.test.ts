import { describe, expect, it } from 'vitest'
import { getGuestName, randomGuestName, setGuestName, validateGuestName } from './guestIdentity'

describe('guest identity', () => {
  it('generates GuestNNNN names', () => {
    expect(randomGuestName()).toMatch(/^Guest\d{4}$/)
  })

  it('validates display names', () => {
    expect(validateGuestName('Al')).toBeNull()
    expect(validateGuestName('  Knight_Rider-7  ')).toBeNull()
    expect(validateGuestName('A')).toMatch(/at least 2/)
    expect(validateGuestName('x'.repeat(21))).toMatch(/20 characters/)
    expect(validateGuestName('<script>')).toMatch(/letters/)
    expect(validateGuestName('   ')).toMatch(/at least 2/)
  })

  it('creates, persists and updates the name', () => {
    const first = getGuestName()
    expect(first).toMatch(/^Guest\d{4}$/)
    expect(localStorage.getItem('chessworks.guestName')).toBe(first)

    setGuestName('  Pawn Star ')
    expect(getGuestName()).toBe('Pawn Star')
    expect(localStorage.getItem('chessworks.guestName')).toBe('Pawn Star')

    expect(() => setGuestName('!')).toThrow()
    expect(getGuestName()).toBe('Pawn Star')
  })
})
