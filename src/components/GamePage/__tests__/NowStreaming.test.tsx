// @vitest-environment happy-dom

// Module imports
import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Local imports
const api = vi.hoisted(() => ({
	getLiveStreams: vi.fn(),
	withHandles: vi.fn(async (streams: unknown[]) => streams),
}))
vi.mock('@/helpers/liveStreams', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/helpers/liveStreams')>()),
	...api,
}))

import { LIVE_STREAMS_REFRESH_MS, NowStreaming, STREAMPLACE_LOGO_SRC } from '@/components/GamePage/NowStreaming'
import { type LiveStreamView } from '@/helpers/liveStreams'

const GAME = 'at://did:web:games.example/games.gamesgamesgamesgames.game/3game'

const STREAMS: LiveStreamView[] = [
	{
		uri: 'at://did:plc:alpha/place.stream.livestream/3a',
		did: 'did:plc:alpha',
		title: 'Any% practice',
		thumb: 'bafkalpha',
		handle: 'alpha.example',
	},
	{
		uri: 'at://did:plc:beta/place.stream.livestream/3b',
		did: 'did:plc:beta',
		title: 'Blind first run',
		url: 'https://watch.example/beta',
	},
]

beforeEach(() => {
	vi.useFakeTimers()
	api.getLiveStreams.mockReset()
})

afterEach(() => {
	vi.useRealTimers()
})

describe('NowStreaming', () => {
	it('renders nothing while nobody is live', () => {
		const { container } = render(<NowStreaming gameUri={GAME} initialStreams={[]} />)
		expect(container).toBeEmptyDOMElement()
	})

	it('shows each stream with its title, handle, Live badge and link', () => {
		render(<NowStreaming gameUri={GAME} initialStreams={STREAMS} />)

		expect(screen.getByRole('heading', { name: 'Now streaming' })).toBeInTheDocument()
		const links = screen.getAllByRole('link')
		expect(links).toHaveLength(2)

		const alpha = within(links[0])
		expect(alpha.getByText('Any% practice')).toBeInTheDocument()
		expect(alpha.getByText('@alpha.example')).toBeInTheDocument()
		expect(alpha.getByText('Live')).toBeInTheDocument()
		expect(links[0]).toHaveAttribute('href', 'https://stream.place/alpha.example')
		expect(links[0]).toHaveAttribute('target', '_blank')
		expect(alpha.getByAltText('').getAttribute('src')).toContain('bafkalpha')

		expect(links[1]).toHaveAttribute('href', 'https://watch.example/beta')
		expect(within(links[1]).queryByAltText('')).toBeNull()
	})

	it('marks every card, with or without a thumbnail, as a Streamplace stream', () => {
		render(<NowStreaming gameUri={GAME} initialStreams={STREAMS} />)

		for (const link of screen.getAllByRole('link')) {
			const logo = within(link).getByAltText('On Streamplace')
			expect(logo.getAttribute('src')).toBe(STREAMPLACE_LOGO_SRC)
		}
		expect(screen.getAllByRole('link')[0]).toHaveAccessibleName(/On Streamplace/)
	})

	it('checks again each minute and drops streams that ended', async () => {
		api.getLiveStreams.mockResolvedValue([STREAMS[1]])
		render(<NowStreaming gameUri={GAME} initialStreams={STREAMS} />)

		await act(async () => {
			await vi.advanceTimersByTimeAsync(LIVE_STREAMS_REFRESH_MS)
		})

		expect(api.getLiveStreams).toHaveBeenCalledWith(GAME, expect.any(AbortSignal))
		expect(screen.queryByText('Any% practice')).not.toBeInTheDocument()
		expect(screen.getByText('Blind first run')).toBeInTheDocument()
	})

	it('keeps what it shows when a check fails', async () => {
		api.getLiveStreams.mockResolvedValue(null)
		render(<NowStreaming gameUri={GAME} initialStreams={STREAMS} />)

		await act(async () => {
			await vi.advanceTimersByTimeAsync(LIVE_STREAMS_REFRESH_MS)
		})

		expect(screen.getAllByRole('link')).toHaveLength(2)
	})

	it('appears when a stream starts while the page is open', async () => {
		api.getLiveStreams.mockResolvedValue([STREAMS[0]])
		render(<NowStreaming gameUri={GAME} initialStreams={[]} />)
		expect(screen.queryByRole('heading')).not.toBeInTheDocument()

		await act(async () => {
			await vi.advanceTimersByTimeAsync(LIVE_STREAMS_REFRESH_MS)
		})

		expect(screen.getByRole('heading', { name: 'Now streaming' })).toBeInTheDocument()
	})
})
