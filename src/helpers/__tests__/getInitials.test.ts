import { describe, expect, it, vi } from 'vitest'

import { getInitials } from '@/helpers/getInitials'

describe('getInitials', () => {
	it('uppercases the first letter', () => {
		expect(getInitials('trezy')).toBe('T')
		expect(getInitials('élodie')).toBe('É')
	})

	it('keeps an emoji whole instead of splitting its surrogate pair', () => {
		const initial = getInitials('🎮 Gamer')
		expect(initial).toBe('🎮')
		expect(initial.isWellFormed()).toBe(true)
	})

	it('keeps multi-code-point graphemes whole', () => {
		expect(getInitials('👩‍💻 dev')).toBe('👩‍💻')
		expect(getInitials('🇯🇵 fan')).toBe('🇯🇵')
		expect(getInitials('éclair')).toBe('É')
	})

	it('takes two graphemes when asked', () => {
		expect(getInitials('🎮🕹 arcade', 2, '??')).toBe('🎮🕹')
		expect(getInitials('trezy', 2, '??')).toBe('TR')
	})

	it('falls back for missing or blank names', () => {
		expect(getInitials(undefined)).toBe('?')
		expect(getInitials(null, 2, '??')).toBe('??')
		expect(getInitials('   ')).toBe('?')
	})

	it('falls back to code points without Intl.Segmenter', () => {
		vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
		try {
			expect(getInitials('🎮 Gamer')).toBe('🎮')
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
