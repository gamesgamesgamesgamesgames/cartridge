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
	it('reads as an English list, with the modifiers in order', () => {
		const text = (slots: IsNotTag[]) => {
			const { container, unmount } = renderSentence(slots)
			// What a reader sees: the modifier twins, not the selects' option lists.
			const p = container.querySelector('p')!.cloneNode(true) as HTMLElement
			p.querySelectorAll('select').forEach((select) => select.remove())
			const out = p.textContent?.replace(/\u200b/gu, '').replace(/\u00a0/gu, ' ')
			unmount()
			return out
		}
		// A new review: one slot, with the cycling hint and a pending full stop.
		expect(text(withTrailingSlot([]))).toBe(`Portal 2 is ${GAME_ADJECTIVES[0]}.`)
		// After that the trailing blank is empty, and its joiner is pending.
		expect(text(withTrailingSlot([{ adjective: 'witty', direction: 1 }]))).toBe('Portal 2 is witty and .')
		expect(text(withTrailingSlot([{ adjective: 'witty', direction: 1 }, { adjective: 'long', direction: -1 }])))
			.toBe('Portal 2 is witty and not long, and .')
		expect(text(withTrailingSlot([
			{ adjective: 'witty', direction: 1 },
			{ adjective: 'clever', direction: 2 },
			{ adjective: 'long', direction: -1 },
		]))).toBe('Portal 2 is witty, really clever, and not long, and .')
		expect(text([{ adjective: 'witty', direction: 2 }])).toBe('Portal 2 is really witty.')

		renderSentence()
		const select = screen.getAllByRole('combobox', { name: 'Modifier' }).at(-1)!
		expect(Array.from(select.querySelectorAll('option')).map((o) => [o.textContent, o.value])).toEqual([
			['really', '2'],
			['(none)', '1'],
			['maybe', '0'],
			['not', '-1'],
			['really not', '-2'],
		])
	})

	it('shows no modifier word at direction 1, only a chevron on hover or focus', () => {
		renderSentence(withTrailingSlot([]))
		const affordance = screen.getByTestId('modifier-affordance')
		expect(affordance.getAttribute('class')).toMatch(/opacity-0/u)
		expect(affordance.getAttribute('class')).toMatch(/group-hover\/item:opacity-100/u)
		expect(affordance.getAttribute('class')).toMatch(/group-focus-within\/item:opacity-100/u)
		// Takes no room in the line: it hangs over the word space before the adjective.
		expect(screen.getByTestId('direction-anchor').className).toMatch(/\bw-0\b/u)
		expect(screen.getByTestId('direction').parentElement?.className).toMatch(/\babsolute\b/u)
	})

	// Regression: a slot that grew on hover wrapped to the next line, stopped
	// being hovered, shrank back under the cursor and flickered (HAP-687).
	it('never changes layout on hover or focus', () => {
		const { container } = renderSentence(withTrailingSlot([
			{ adjective: 'witty', direction: 1 },
			{ adjective: 'clever', direction: 2 },
			{ adjective: 'long', direction: -1 },
		]))
		const STATE = /^(?:group-hover\/\w+|group-focus-within\/\w+|group-focus\/\w+|hover|focus|focus-visible|focus-within|active|has-\[[^\]]+\]):/u
		// Utilities that move or resize a box. Colour, opacity, outline, shadow
		// and transforms are fine: they don't touch the flow.
		const LAYOUT = /^-?(?:w|h|size|min-w|min-h|max-w|max-h|p[xytrbl]?|m[xytrbl]?|gap|inset|top|right|bottom|left|leading|tracking|text-(?:xs|sm|base|lg|\d?xl)|font-(?:thin|light|normal|medium|semibold|bold|extrabold|black)|hidden|block|inline|flex|grid|absolute|relative|static)(?:-|$)|^border(?:-[xytrbl])?(?:-\d+)?$/u
		const offenders: string[] = []
		for (const element of container.querySelectorAll('*')) {
			for (const token of (element.getAttribute('class') ?? '').split(/\s+/u)) {
				let utility = token
				let stateful = false
				while (STATE.test(utility)) {
					utility = utility.replace(STATE, '')
					stateful = true
				}
				if (stateful && LAYOUT.test(utility)) offenders.push(token)
			}
		}
		expect(offenders).toEqual([])
	})

	it('starts a new review with one empty slot', () => {
		renderSentence(withTrailingSlot([]))
		expect(screen.getAllByRole('textbox')).toHaveLength(1)
		expect(screen.getAllByRole('textbox', { name: 'Portal 2 is' })).toHaveLength(1)
		expect(screen.getAllByRole('textbox', { name: 'Portal 2 is' }).at(-1)!).toHaveValue('')
		expect(screen.getAllByTestId('adjective-hint')).toHaveLength(1)
	})

	it('stops hinting once one adjective is filled: the next slot is a plain blank', () => {
		renderSentence(withTrailingSlot([{ adjective: 'witty', direction: 1 }]))
		expect(screen.queryAllByTestId('adjective-hint')).toHaveLength(0)
		const blank = screen.getAllByRole('textbox').at(-1)!.parentElement!
		expect(blank.className).toMatch(/border-dashed/u)
		expect(blank.className).toMatch(/min-w-16/u)
		act(() => vi.advanceTimersByTime(PLACEHOLDER_INTERVAL_MS * 3))
		expect(blank.textContent).toBe('\u200b')
	})

	it('dims the blank\'s joiner and full stop, but not the user\'s words', () => {
		const { container } = renderSentence(withTrailingSlot([{ adjective: 'witty', direction: 1 }, { adjective: 'long', direction: -1 }]))
		expect(screen.getByTestId('pending-comma')).toHaveTextContent(',')
		expect(screen.getByTestId('pending-comma')).toHaveClass('text-muted-foreground')
		expect(screen.getByTestId('pending-joiner')).toHaveTextContent('and')
		expect(screen.getByTestId('pending-joiner')).toHaveClass('text-muted-foreground')
		// "and" wraps with the blank, never alone at the end of a line.
		expect(screen.getByTestId('pending-joiner').parentElement).toHaveClass('whitespace-nowrap')
		expect(screen.getByTestId('pending-stop')).toHaveClass('text-muted-foreground')
		for (const input of screen.getAllByRole('textbox').slice(0, 2)) {
			expect(input.parentElement?.className).not.toMatch(/muted/u)
		}
		expect(container.querySelector('p')?.className).not.toMatch(/muted/u)
	})


	it('draws no underline under the direction words', () => {
		renderSentence()
		for (const select of screen.getAllByTestId('direction')) {
			expect(select.parentElement?.className).not.toMatch(/border-b|underline/u)
		}
	})

	it('names the draft field by its sentence, not by the cycling hint', () => {
		renderSentence(withTrailingSlot([]))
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
