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
	it('shows a remake as a remake, not as DLC', () => {
		render(<ParentGame applicationType={'remake'} parentGame={parentGame} />)

		expect(screen.getByText('Remake of')).toBeInTheDocument()
		expect(screen.queryByText(/DLC/)).not.toBeInTheDocument()
		expect(screen.getByRole('link', { name: parentGame.name })).toHaveAttribute('href', parentGame.href)
	})

	it('shows DLC as DLC', () => {
		render(<ParentGame applicationType={'dlc'} parentGame={parentGame} />)

		expect(screen.getByText('DLC for')).toBeInTheDocument()
	})
})
