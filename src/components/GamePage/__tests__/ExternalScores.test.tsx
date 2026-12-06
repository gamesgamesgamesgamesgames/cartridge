// @vitest-environment happy-dom

// Module imports
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

// Local imports
import {
	ExternalScores,
	formatSteamCounts,
	hasExternalScores,
	METACRITIC_LOGO_SRC,
	METASCORE_COLORS,
	metascoreBand,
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

describe('metascoreBand', () => {
	it.each([
		[100, 'green'],
		[75, 'green'],
		[74, 'yellow'],
		[50, 'yellow'],
		[49, 'red'],
		[1, 'red'],
	] as const)('puts a Metascore of %i in the %s band', (score, band) => {
		expect(metascoreBand(score)).toBe(band)
	})

	it("uses the guidelines' colours", () => {
		expect(METASCORE_COLORS).toEqual({ green: '#66CC33', yellow: '#FFCC33', red: '#FF0000' })
	})
})

describe('ExternalScores', () => {
	it.each([
		[95, 'green', '#66CC33'],
		[62, 'yellow', '#FFCC33'],
		[38, 'red', '#FF0000'],
	])('colours a Metascore of %i %s', (score, band, hex) => {
		render(<ExternalScores externalReviews={{ metacritic: { score, url: 'https://www.metacritic.com/game/x' } }} />)

		const badge = screen.getByTestId('metascore-badge')
		expect(badge).toHaveTextContent(String(score))
		expect(badge).toHaveAttribute('data-band', band)
		expect(badge.style.backgroundColor.toUpperCase()).toBe(hex)
	})

	it('links the badge and the Metacritic logo to the game on Metacritic', () => {
		render(<ExternalScores externalReviews={both} />)

		const link = screen.getByRole('link', { name: 'Metascore 95 on Metacritic' })
		expect(link).toHaveAttribute('href', 'https://www.metacritic.com/game/pc/portal-2')
		expect(link).toContainElement(screen.getByTestId('metascore-badge'))

		const logo = link.querySelector('img')
		expect(logo).not.toBeNull()
		expect(logo).toHaveAttribute('src', METACRITIC_LOGO_SRC)
	})

	it('spells Metacritic and Metascore with only the M capitalized', () => {
		const { container } = render(<ExternalScores externalReviews={both} />)

		expect(screen.getByText('Metacritic')).toBeInTheDocument()
		const labels = [container.textContent ?? '', ...Array.from(container.querySelectorAll('[aria-label]'), (el) => el.getAttribute('aria-label') ?? '')].join(' ')
		expect(labels).toContain('Metascore')
		for (const word of labels.match(/meta(critic|score)/gi) ?? []) {
			expect(['Metacritic', 'Metascore']).toContain(word)
		}
	})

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
