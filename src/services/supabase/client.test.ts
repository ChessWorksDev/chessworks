import { describe, expect, it } from 'vitest'
import { isPrivilegedKey } from './client'

const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.sig`

describe('browser key guard', () => {
  it('rejects secret and service keys, accepts publishable and anon keys', () => {
    expect(isPrivilegedKey('sb_secret_abc')).toBe(true)
    expect(isPrivilegedKey(jwt('service_role'))).toBe(true)
    expect(isPrivilegedKey('eyJnot-a-jwt')).toBe(true)
    expect(isPrivilegedKey(jwt('anon'))).toBe(false)
    expect(isPrivilegedKey('sb_publishable_abc')).toBe(false)
  })
})
