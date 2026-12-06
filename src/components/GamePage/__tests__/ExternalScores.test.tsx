// @vitest-environment happy-dom

// Module imports
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

// Local imports
import {
	ExternalScores,
	formatSteamCounts,
	hasExternalScores,
	usableMetacritic,
} from '@/components/GamePage/ExternalScores'
import { type ExternalReviewsView } from '@/typedefs/ExternalReviews'

const both: ExternalReviewsView = {
	metacritic: { score: 95, url: 'https://www.metacritic.com/game/pc/portal-2' },
	steam: {
		scoreLabel: 'Overwhelmingly Positive',
		score: 9,
		count: 393800,
		percentPositive: 98,
		steamId: '620',
	},
}

describe('formatSteamCounts', () => {
	it('shows the share of positive reviews and the total', () => {
		expect(formatSteamCounts({ count: 393800, percentPositive: 98 })).toBe('98% of 393,800 reviews')
		expect(formatSteamCounts({ count: 12, percentPositive: 50 })).toBe('50% of 12 reviews')
	})
})

describe('usableMetacritic', () => {
	it('hides the Metascore when the Metacritic row is switched off', () => {
		expect(usableMetacritic(both.metacritic)).toEqual(both.metacritic)
		expect(usableMetacritic(both.metacritic, false)).toBeNull()
	})
})

describe('ExternalScores', () => {
	it('shows the Metascore linking to Metacritic and the Steam summary with counts', () => {
		render(<ExternalScores externalReviews={both} />)

		expect(screen.getByRole('heading', { name: 'Scores' })).toBeInTheDocument()

		const metacritic = screen.getByRole('link', { name: 'Metascore 95 on Metacritic' })
		expect(metacritic).toHaveAttribute('href', 'https://www.metacritic.com/game/pc/portal-2')
		expect(metacritic).toHaveTextContent('95')

		const steam = screen.getByRole('link', { name: 'Overwhelmingly Positive' })
		expect(steam).toHaveAttribute('href', 'https://store.steampowered.com/app/620/')
		expect(screen.getByText('98% of 393,800 reviews')).toBeInTheDocument()
	})

	it('never marks the links nofollow', () => {
		render(<ExternalScores externalReviews={both} />)

		for (const link of screen.getAllByRole('link')) {
			expect(link.getAttribute('rel')).not.toMatch(/nofollow/)
		}
	})

	it('shows only Steam when there is no Metascore', () => {
		render(<ExternalScores externalReviews={{ steam: both.steam }} />)

		expect(screen.queryByText('Metacritic')).not.toBeInTheDocument()
		expect(screen.getByText('Steam')).toBeInTheDocument()
	})

	it('shows only Metacritic when there are no Steam reviews', () => {
		render(<ExternalScores externalReviews={{ metacritic: both.metacritic }} />)

		expect(screen.getByText('Metacritic')).toBeInTheDocument()
		expect(screen.queryByText('Steam')).not.toBeInTheDocument()
	})

	it.each([
		['no data', undefined],
		['an empty object', {}],
		['a Metascore of 0', { metacritic: { score: 0, url: 'https://www.metacritic.com/game/x' } }],
		['a Metacritic link to another site', { metacritic: { score: 80, url: 'https://example.com/x' } }],
		['an http Metacritic link', { metacritic: { score: 80, url: 'http://www.metacritic.com/game/x' } }],
		['zero Steam reviews', { steam: { ...both.steam!, count: 0 } }],
		['a blank Steam label', { steam: { ...both.steam!, scoreLabel: ' ' } }],
		['a bad Steam app ID', { steam: { ...both.steam!, steamId: '620/../x' } }],
	])('renders nothing for %s', (_, externalReviews) => {
		const { container } = render(<ExternalScores externalReviews={externalReviews as ExternalReviewsView} />)

		expect(container).toBeEmptyDOMElement()
		expect(hasExternalScores(externalReviews as ExternalReviewsView)).toBe(false)
	})
})
