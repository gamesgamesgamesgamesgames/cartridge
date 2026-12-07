// @vitest-environment happy-dom

// Module imports
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

// Local imports
import { GameLayoutContent } from '@/components/GamePage/GameLayoutContent'
import { type GameRecord } from '@/typedefs/GameRecord'
import { type LiveStreamView } from '@/helpers/liveStreams'

// Next ships its own React canary with ViewTransition; the test React doesn't.
vi.mock('react', async (importOriginal) => ({
	...(await importOriginal<typeof import('react')>()),
	ViewTransition: ({ children }: { children: React.ReactNode }) => children,
}))

// Client-side pieces of the page that need a browser session or the API.
vi.mock('@/components/GamePage/ActionBar', () => ({ ActionBar: () => null }))
vi.mock('@/components/GamePage/ActionBarButtons', () => ({ ActionBarButtons: () => null }))
vi.mock('@/components/GamePage/ArtworkBackground', () => ({ ArtworkBackground: () => null }))
vi.mock('@/components/GamePage/GamePageCTA', () => ({ GamePageCTA: () => null }))
vi.mock('@/components/BackToTop/BackToTop', () => ({ BackToTop: () => null }))
vi.mock('@/components/BoxArt/BoxArt', () => ({ BoxArt: () => null }))
vi.mock('@/helpers/liveStreams', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/helpers/liveStreams')>()),
	getLiveStreams: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/context/LikeContext/LikeContext', () => ({
	LikeProvider: ({ children }: { children: React.ReactNode }) => children,
}))

const parentGame = {
	name: 'The Legend of Zelda: Ocarina of Time',
	href: '/game/the-legend-of-zelda-ocarina-of-time',
}

function renderGame(
	gameRecord: Partial<GameRecord>,
	options: { parentGame?: typeof parentGame | null; liveStreams?: LiveStreamView[] } = {},
) {
	return render(
		<GameLayoutContent
			basePath={'/game/test'}
			gameRecord={{
				uri: 'at://did:web:example.com/games.gamesgamesgamesgames.game/abc',
				name: 'The Legend of Zelda: Ocarina of Time 3D',
				slug: 'the-legend-of-zelda-ocarina-of-time-3d',
				summary: 'A summary.',
				...gameRecord,
			} as GameRecord}
			likes={{ count: 0, liked: false }}
			liveStreams={options.liveStreams}
			parentGame={options.parentGame === undefined ? parentGame : options.parentGame}
			reviews={[]}
			similarGames={[]}
			transitionName={'test'}
		/>,
	)
}

describe('GameLayoutContent parent game', () => {
	it('shows the parent in the sidebar, labelled by the game type', () => {
		renderGame({ applicationType: 'remake' })

		const heading = screen.getByRole('heading', { name: 'Relationships' })
		expect(heading.closest('aside')).not.toBeNull()
		expect(screen.getByText(/Remake of/).closest('aside')).not.toBeNull()
		expect(screen.getByRole('link', { name: parentGame.name }).closest('aside')).not.toBeNull()
		expect(screen.queryByText(/DLC for/)).not.toBeInTheDocument()
	})

	it('still shows the sidebar when the parent is its only entry', () => {
		renderGame({ applicationType: 'dlc' })

		expect(screen.getByRole('heading', { name: 'Relationships' }).closest('aside')).not.toBeNull()
		expect(screen.getByText(/DLC for/).closest('aside')).not.toBeNull()
	})
})

describe('GameLayoutContent scores', () => {
	it('shows Metacritic and Steam scores in the sidebar', () => {
		renderGame({
			externalReviews: {
				metacritic: { score: 94, url: 'https://www.metacritic.com/game/3ds/the-legend-of-zelda-ocarina-of-time-3d' },
				steam: { scoreLabel: 'Very Positive', score: 8, count: 1200, percentPositive: 91, steamId: '1' },
			},
		})

		expect(screen.getByRole('heading', { name: 'Scores' }).closest('aside')).not.toBeNull()
		expect(screen.getByRole('link', { name: 'Metascore 94 on Metacritic' }).closest('aside')).not.toBeNull()
		expect(screen.getByText('91% of 1,200 reviews').closest('aside')).not.toBeNull()
	})

	it('has no Scores section without the data', () => {
		renderGame({})

		expect(screen.queryByRole('heading', { name: 'Scores' })).not.toBeInTheDocument()
	})
})

describe('GameLayoutContent live streams', () => {
	const stream: LiveStreamView = {
		uri: 'at://did:plc:streamer/place.stream.livestream/3live',
		did: 'did:plc:streamer',
		title: 'Speedrun practice',
		handle: 'streamer.example',
	}

	it('shows a sidebar for live streams even when nothing else would fill it', () => {
		renderGame({}, { parentGame: null, liveStreams: [stream] })

		expect(screen.getByRole('heading', { name: 'Now streaming' }).closest('aside')).not.toBeNull()
		expect(screen.getByText('Speedrun practice').closest('aside')).not.toBeNull()
	})

	it('has no sidebar when nobody is live and nothing else fills it', () => {
		const { container } = renderGame({}, { parentGame: null, liveStreams: [] })

		expect(container.querySelector('aside')).toBeNull()
	})

	it('has no Now streaming section when nobody is live', () => {
		renderGame({}, { liveStreams: [] })

		expect(screen.queryByRole('heading', { name: 'Now streaming' })).not.toBeInTheDocument()
	})
})
