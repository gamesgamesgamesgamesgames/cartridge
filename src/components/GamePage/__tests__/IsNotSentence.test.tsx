// @vitest-environment happy-dom

// Module imports
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Local imports
import { IsNotSentence } from '@/components/GamePage/CommunityRatings/IsNotSentence'
import { GAME_ADJECTIVES } from '@/constants/GAME_ADJECTIVES'
import { ADJECTIVE_MAX_CHARS } from '@/constants/COMMUNITY_RATINGS'
import { PLACEHOLDER_INTERVAL_MS } from '@/hooks/use-cycling-placeholder'
import { type IsNotTag, withTrailingSlot } from '@/helpers/communityRatings'

const realMatchMedia = window.matchMedia

function mockReducedMotion(reduce: boolean) {
	window.matchMedia = vi.fn((query: string) => ({
		matches: reduce && query.includes('reduce'),
		media: query,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	})) as unknown as typeof window.matchMedia
}

const TAGS: IsNotTag[] = [{ adjective: 'witty', direction: 1 }, { adjective: 'clever', direction: 2 }]

function renderSentence(slots: IsNotTag[] = withTrailingSlot(TAGS)) {
	const noop = vi.fn()
	return render(<IsNotSentence name={'Portal 2'} slots={slots} onChange={noop} onSubmit={noop} />)
}

const lastHint = () => screen.getAllByTestId('adjective-hint').at(-1)!
const hint = () => lastHint().textContent?.replace('\u200b', '')

beforeEach(() => {
	vi.useFakeTimers()
	mockReducedMotion(false)
})

afterEach(() => {
	vi.useRealTimers()
	window.matchMedia = realMatchMedia
})

describe('GAME_ADJECTIVES', () => {
	it('has over 100 distinct one-word adjectives is/not accepts', () => {
		expect(GAME_ADJECTIVES.length).toBeGreaterThanOrEqual(100)
		expect(new Set(GAME_ADJECTIVES).size).toBe(GAME_ADJECTIVES.length)
		for (const adjective of GAME_ADJECTIVES) {
			expect(adjective).toMatch(/^\S+$/u)
			expect(adjective.length).toBeLessThanOrEqual(ADJECTIVE_MAX_CHARS)
		}
	})
})

describe('IsNotSentence', () => {
	it('reads as one sentence, with the direction words in order', () => {
		const { container } = renderSentence()
		expect(container.querySelector('p')?.textContent).toMatch(/^Portal 2 .*witty.*, .*clever.*, and /u)
		const options = Array.from(screen.getAllByRole('combobox', { name: 'How much' }).at(-1)!.querySelectorAll('option'))
		expect(options.map((o) => [o.textContent, o.value])).toEqual([
			['really is', '2'],
			['is', '1'],
			['may be', '0'],
			['is not', '-1'],
			['really isn\'t', '-2'],
		])
	})

	it('starts a new review with one empty slot', () => {
		renderSentence(withTrailingSlot([]))
		expect(screen.getAllByRole('textbox')).toHaveLength(1)
		expect(screen.getAllByRole('textbox', { name: 'Portal 2 is' }).at(-1)!).toHaveValue('')
		expect(screen.getAllByTestId('adjective-hint')).toHaveLength(1)
	})

	it('starts each new slot on a different hint', () => {
		renderSentence(withTrailingSlot([{ adjective: GAME_ADJECTIVES[0], direction: 1 }]))
		expect(hint()).not.toBe(GAME_ADJECTIVES[0])
	})

	it('draws no underline under the direction words', () => {
		renderSentence()
		for (const select of screen.getAllByTestId('direction')) {
			expect(select.parentElement?.className).not.toMatch(/border-b|underline/u)
		}
	})

	it('names the draft field by its sentence, not by the cycling hint', () => {
		renderSentence()
		const input = screen.getAllByRole('textbox', { name: 'Portal 2 is' }).at(-1)!
		expect(input).not.toHaveAttribute('placeholder')
		expect(lastHint()).toHaveAttribute('aria-hidden', 'true')
	})

	it('cycles the hint, and stops while the field is focused', () => {
		renderSentence(withTrailingSlot([]))
		expect(hint()).toBe(GAME_ADJECTIVES[0])
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS))
		expect(hint()).toBe(GAME_ADJECTIVES[1])

		fireEvent.focus(screen.getAllByRole('textbox', { name: 'Portal 2 is' }).at(-1)!)
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS * 3))
		expect(hint()).toBe(GAME_ADJECTIVES[1])

		fireEvent.blur(screen.getAllByRole('textbox', { name: 'Portal 2 is' }).at(-1)!)
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS))
		expect(hint()).toBe(GAME_ADJECTIVES[2])
	})

	it('stops cycling once the field has text', () => {
		renderSentence([{ adjective: 'tense', direction: 1 }])
		const before = screen.getByTestId('adjective-hint').className
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS * 3))
		expect(screen.getByTestId('adjective-hint').textContent).toContain('tense')
		expect(before).toContain('invisible')
	})

	it('shows one static hint when the user prefers reduced motion', () => {
		mockReducedMotion(true)
		renderSentence(withTrailingSlot([]))
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS * 5))
		expect(hint()).toBe(GAME_ADJECTIVES[0])
	})
})
