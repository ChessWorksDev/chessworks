import { describe, expect, it } from 'vitest'
import { createClock, formatClock, press, remaining, stop } from './clock'
import { category, customTimeControl, label, pgnTag, presets } from './timeControls'

describe('clock', () => {
  const tc = { initialMs: 180_000, incrementMs: 2000 }

  it('starts after White’s first move without charging White', () => {
    const c = press(createClock(tc), 'w', 5000, true)
    expect(c.w).toBe(180_000)
    expect(c.running).toBe('b')
    expect(remaining(c, 'b', 8000)).toBe(177_000)
    expect(remaining(c, 'w', 8000)).toBe(180_000)
  })

  it('charges elapsed time then adds the increment', () => {
    let c = press(createClock(tc), 'w', 0, true)
    c = press(c, 'b', 10_000, false) // black used 10s
    expect(c.b).toBe(172_000)
    c = press(c, 'w', 13_000, false) // white used 3s
    expect(c.w).toBe(179_000)
    expect(c.running).toBe('b')
  })

  it('never shows negative time and stops cleanly', () => {
    const c = press(createClock(tc), 'w', 0, true)
    expect(remaining(c, 'b', 999_999)).toBe(0)
    const s = stop(c, 50_000)
    expect(s.b).toBe(130_000)
    expect(s.running).toBeNull()
    expect(remaining(s, 'b', 999_999)).toBe(130_000)
  })

  it('formats time', () => {
    expect(formatClock(300_000)).toBe('5:00')
    expect(formatClock(59_001)).toBe('1:00')
    expect(formatClock(9_450)).toBe('0:09.4')
    expect(formatClock(3_600_000)).toBe('1:00:00')
  })
})

describe('time controls', () => {
  it('has every preset from the spec', () => {
    expect(presets.flatMap((p) => p.controls.map(label))).toEqual(['1+0', '2+1', '3+0', '3+2', '5+0', '5+3', '10+0', '10+5', '15+10'])
  })

  it('categorizes presets into their groups', () => {
    for (const { category: cat, controls } of presets) for (const tc of controls) expect(category(tc)).toBe(cat)
  })

  it('validates custom controls', () => {
    expect(customTimeControl(7, 2)).toEqual({ initialMs: 420_000, incrementMs: 2000 })
    expect(pgnTag({ initialMs: 30_000, incrementMs: 0 })).toBe('30+0')
    expect(customTimeControl(0, 5)).toMatch(/Minutes/)
    expect(customTimeControl(200, 0)).toMatch(/Minutes/)
    expect(customTimeControl(5, 61)).toMatch(/Increment/)
    expect(customTimeControl(5, 1.5)).toMatch(/Increment/)
    expect(customTimeControl(1.001, 0)).toMatch(/whole number of seconds/)
  })
})
