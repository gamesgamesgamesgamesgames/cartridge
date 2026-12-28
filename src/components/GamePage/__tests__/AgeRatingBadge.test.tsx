// @vitest-environment happy-dom

// Module imports
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

// Local imports
import { AgeRatingBadge, getAgeRatingInfo } from '@/components/GamePage/AgeRatingBadge'

describe('getAgeRatingInfo', () => {
	it.each([
		['usk', '12', 'Twelve'],
		['usk', '0', 'Zero'],
		['classInd', '14', 'Fourteen'],
		['classInd', '10', 'Ten'],
	])('resolves %s %s like %s', (organization, rating, word) => {
		expect(getAgeRatingInfo(organization, rating)).toBeDefined()
		expect(getAgeRatingInfo(organization, rating)).toBe(getAgeRatingInfo(organization, word))
	})

	it('still resolves words and letters', () => {
		expect(getAgeRatingInfo('pegi', 'Twelve')?.age).toBe('Ages 12+')
		expect(getAgeRatingInfo('classInd', 'L')).toBeDefined()
	})

	it('returns undefined for unknown ratings', () => {
		expect(getAgeRatingInfo('usk', '99')).toBeUndefined()
		expect(getAgeRatingInfo('acb', 'RC')).toBeUndefined()
		expect(getAgeRatingInfo('nope', '12')).toBeUndefined()
	})
})

describe('AgeRatingBadge', () => {
	it('opens the info popover for a numeric USK rating', () => {
		render(<AgeRatingBadge organization={'usk'} rating={'12'} src={'/images/age-ratings/usk/usk_12.svg'} />)

		expect(screen.getByRole('button')).toBeDefined()
		expect(screen.getByAltText('USK 12')).toBeDefined()
	})

	it.each([
		['pegi', 'Twelve', 'PEGI 12'],
		['cero', 'A', 'CERO A'],
		['esrb', 'E', 'ESRB Everyone'],
		['classInd', 'L', 'ClassInd Livre'],
		['usk', '99', 'USK 99'],
		['nope', 'X', 'nope X'],
	])('names the board once in the alt text for %s %s', (organization, rating, alt) => {
		render(<AgeRatingBadge organization={organization} rating={rating} src={'/badge.svg'} />)

		expect(screen.getByAltText(alt)).toBeDefined()
	})
})
