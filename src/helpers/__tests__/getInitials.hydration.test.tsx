// @vitest-environment happy-dom

import { act } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { getInitials } from '@/helpers/getInitials'

// What the network does to server HTML: UTF-8 can't carry a lone surrogate, so
// it arrives as U+FFFD and no longer matches what the client renders.
function overTheWire(html: string) {
	return new TextDecoder().decode(new TextEncoder().encode(html))
}

async function hydrationErrors(element: React.ReactElement) {
	const container = document.createElement('div')
	container.innerHTML = overTheWire(renderToString(element))
	document.body.appendChild(container)
	const onRecoverableError = vi.fn()
	const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
	await act(async () => {
		hydrateRoot(container, element, { onRecoverableError })
	})
	consoleError.mockRestore()
	container.remove()
	return onRecoverableError.mock.calls.length
}

const NAME = '🎮 Gamer'

describe('avatar initials across server and client', () => {
	it('hydrates without a mismatch for a name starting with an emoji', async () => {
		expect(await hydrationErrors(<span>{getInitials(NAME)}</span>)).toBe(0)
	})

	it('reproduces the old mismatch with charAt(0)', async () => {
		expect(await hydrationErrors(<span>{NAME.charAt(0).toUpperCase()}</span>)).toBeGreaterThan(0)
	})
})
