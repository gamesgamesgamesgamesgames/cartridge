// @vitest-environment happy-dom

// Module imports
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

// Local imports
import { getParentRelationLabel, ParentGame } from '@/components/GamePage/ParentGame'

const parentGame = {
	name: 'The Legend of Zelda: Ocarina of Time',
	href: '/game/the-legend-of-zelda-ocarina-of-time',
}

describe('getParentRelationLabel', () => {
	it.each([
		['dlc', 'DLC for'],
		['expansion', 'Expansion for'],
		['standaloneExpansion', 'Expansion for'],
		['remake', 'Remake of'],
		['remaster', 'Remaster of'],
		['port', 'Port of'],
	])('labels %s as "%s"', (applicationType, label) => {
		expect(getParentRelationLabel(applicationType)).toBe(label)
	})

	it('falls back to a neutral label for other or missing types', () => {
		expect(getParentRelationLabel('game')).toBe('Related to')
		expect(getParentRelationLabel('bundle')).toBe('Related to')
		expect(getParentRelationLabel(undefined)).toBe('Related to')
		expect(getParentRelationLabel('somethingNew')).toBe('Related to')
	})
})

describe('ParentGame', () => {
	it.each([
		['remake', 'Remake of The Legend of Zelda: Ocarina of Time'],
		['dlc', 'DLC for The Legend of Zelda: Ocarina of Time'],
		['port', 'Port of The Legend of Zelda: Ocarina of Time'],
		['game', 'Related to The Legend of Zelda: Ocarina of Time'],
		[undefined, 'Related to The Legend of Zelda: Ocarina of Time'],
	])('for %s, shows "%s" under a Relationships heading', (applicationType, phrase) => {
		render(<ParentGame applicationType={applicationType} parentGame={parentGame} />)

		expect(screen.getByRole('heading', { name: 'Relationships' })).toBeInTheDocument()
		expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === phrase)).toBeInTheDocument()
	})

	it('links only the game name', () => {
		render(<ParentGame applicationType={'remake'} parentGame={parentGame} />)

		const links = screen.getAllByRole('link')
		expect(links).toHaveLength(1)
		expect(links[0]).toHaveTextContent(parentGame.name)
		expect(links[0]).toHaveAttribute('href', parentGame.href)
	})

	it('does not call a remake DLC', () => {
		render(<ParentGame applicationType={'remake'} parentGame={parentGame} />)

		expect(screen.queryByText(/DLC/)).not.toBeInTheDocument()
	})
})
