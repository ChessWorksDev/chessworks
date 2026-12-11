import { createDevRooms } from '../../scripts/guestRoomsDev.ts'
import { createRoomsClient } from '../services/multiplayer/guestRooms'

/** The real guest-rooms server on PGlite, and a way to make separate "devices" that talk to it. */
export async function roomsBackend() {
  const { handler } = await createDevRooms()
  const fetchImpl = ((url: string, init: RequestInit) => handler(new Request(url, init))) as typeof fetch
  const device = () => {
    let token: string | null = null
    return createRoomsClient('http://rooms.test', fetchImpl, { get: () => token, set: (t) => (token = t) })
  }
  return { handler, fetchImpl, device }
}
