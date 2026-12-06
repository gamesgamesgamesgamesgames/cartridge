// @vitest-environment happy-dom

// Module imports
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Local imports
import { IsNotSentence } from '@/components/GamePage/CommunityRatings/IsNotSentence'
import { GAME_ADJECTIVES } from '@/constants/GAME_ADJECTIVES'
import { ADJECTIVE_MAX_CHARS } from '@/constants/COMMUNITY_RATINGS'
import { PLACEHOLDER_INTERVAL_MS } from '@/hooks/use-cycling-placeholder'
import { type IsNotTag } from '@/helpers/communityRatings'

const realMatchMedia = window.matchMedia

function mockReducedMotion(reduce: boolean) {
	window.matchMedia = vi.fn((query: string) => ({
		matches: reduce && query.includes('reduce'),
		media: query,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	})) as unknown as typeof window.matchMedia
}

function renderSentence(draft: IsNotTag = { adjective: '', direction: 1 }) {
	const noop = vi.fn()
	return render(
		<IsNotSentence
			name={'Portal 2'}
			tags={[{ adjective: 'witty', direction: 1 }, { adjective: 'clever', direction: 2 }]}
			draft={draft}
			onDirectionChange={noop}
			onRename={noop}
			onRemove={noop}
			onDraftChange={noop}
			onCommit={noop}
			onSubmit={noop}
		/>,
	)
}

const hint = () => screen.getByTestId('adjective-hint').textContent?.replace('​', '')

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
		expect(container.querySelector('p')?.textContent).toMatch(/^Portal 2 .*witty.*, .*clever.* and /u)
		const options = Array.from(screen.getByRole('combobox', { name: 'How much' }).querySelectorAll('option'))
		expect(options.map((o) => [o.textContent, o.value])).toEqual([
			['really is', '2'],
			['is', '1'],
			['may be', '0'],
			['is not', '-1'],
			['really isn\'t', '-2'],
		])
	})

	it('names the draft field by its sentence, not by the cycling hint', () => {
		renderSentence()
		const input = screen.getByRole('textbox', { name: 'Portal 2 is' })
		expect(input).not.toHaveAttribute('placeholder')
		expect(screen.getByTestId('adjective-hint')).toHaveAttribute('aria-hidden', 'true')
	})

	it('cycles the hint, and stops while the field is focused', () => {
		renderSentence()
		expect(hint()).toBe(GAME_ADJECTIVES[0])
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS))
		expect(hint()).toBe(GAME_ADJECTIVES[1])

		fireEvent.focus(screen.getByRole('textbox', { name: 'Portal 2 is' }))
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS * 3))
		expect(hint()).toBe(GAME_ADJECTIVES[1])

		fireEvent.blur(screen.getByRole('textbox', { name: 'Portal 2 is' }))
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS))
		expect(hint()).toBe(GAME_ADJECTIVES[2])
	})

	it('stops cycling once the field has text', () => {
		renderSentence({ adjective: 'tense', direction: 1 })
		const before = screen.getByTestId('adjective-hint').className
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS * 3))
		expect(screen.getByTestId('adjective-hint').textContent).toContain('tense')
		expect(before).toContain('invisible')
	})

	it('shows one static hint when the user prefers reduced motion', () => {
		mockReducedMotion(true)
		renderSentence()
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS * 5))
		expect(hint()).toBe(GAME_ADJECTIVES[0])
	})
})
