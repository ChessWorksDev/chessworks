import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SpeechBubble } from './SpeechBubble'

afterEach(cleanup)

it('types two speakers line by line, names in bold', () => {
  const text = 'Kyle: Gotcha!\nCarl: Sorry.'
  // 'Kyle: Gotcha!' is 13 letters, plus the line break; 17 letters shows 'Car' of the second line.
  const { container } = render(<SpeechBubble text={text} shown={17} />)
  const lines = [...container.querySelectorAll('[aria-hidden="true"] > .block')]
  expect(lines.map((l) => l.querySelector('strong')?.textContent)).toEqual(['Kyle: ', 'Carl: '])
  expect(lines.map((l) => l.textContent)).toEqual(['Kyle: Gotcha!', 'Carl: Sorry.'])
  expect(container.querySelectorAll('.invisible')[1].textContent).toBe('') // first line's text fully typed
  expect(lines[1].querySelector('strong .invisible')?.textContent).toBe('l: ')
})
