// @vitest-environment happy-dom

// Module imports
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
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
			.toBe('Portal 2 is witty, not long, and .')
		expect(text(withTrailingSlot([
			{ adjective: 'witty', direction: 1 },
			{ adjective: 'clever', direction: 2 },
			{ adjective: 'long', direction: -1 },
		]))).toBe('Portal 2 is witty, really clever, not long, and .')
		expect(text([{ adjective: 'witty', direction: 2 }])).toBe('Portal 2 is really witty.')

	})

	it('has no inline modifier control; focusing a word opens its options just under it', () => {
		renderSentence()
		expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
		expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()

		act(() => screen.getByDisplayValue('clever').focus())
		const options = screen.getByRole('toolbar', { name: 'Options for clever' })
		// An overlay inside the word's own item, so it sits under that word.
		expect(options).toHaveClass('absolute', 'top-full')
		expect(options.parentElement).toContainElement(screen.getByDisplayValue('clever'))
		// The modifiers, no "plain" option, then Remove.
		expect(within(options).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent))
			.toEqual(['really', 'maybe', 'not', 'really not', 'Remove clever'])
		expect(within(options).getByRole('button', { name: 'really' })).toHaveAttribute('aria-pressed', 'true')
		expect(within(options).getByRole('button', { name: 'not' })).toHaveAttribute('aria-pressed', 'false')
	})

	it('toggles a modifier off when its pressed button is pressed again, and says so', () => {
		const onChange = vi.fn()
		render(<IsNotSentence name={'Portal 2'} slots={withTrailingSlot(TAGS)} onChange={onChange} onSubmit={vi.fn()} />)
		act(() => screen.getByDisplayValue('clever').focus())
		const options = screen.getByRole('toolbar', { name: 'Options for clever' })

		fireEvent.click(within(options).getByRole('button', { name: 'really' }))
		expect(onChange).toHaveBeenLastCalledWith(withTrailingSlot([TAGS[0], { adjective: 'clever', direction: 1 }]))
		expect(screen.getByRole('status')).toHaveTextContent('Portal 2 is clever')

		fireEvent.click(within(options).getByRole('button', { name: 'not' }))
		expect(onChange).toHaveBeenLastCalledWith(withTrailingSlot([TAGS[0], { adjective: 'clever', direction: -1 }]))
		expect(screen.getByRole('status')).toHaveTextContent('Portal 2 is not clever')
	})

	it('removes a word from its options, and offers no Remove for the blank', () => {
		const onChange = vi.fn()
		render(<IsNotSentence name={'Portal 2'} slots={withTrailingSlot(TAGS)} onChange={onChange} onSubmit={vi.fn()} />)
		act(() => screen.getByDisplayValue('witty').focus())
		fireEvent.click(screen.getByRole('button', { name: 'Remove witty' }))
		expect(onChange).toHaveBeenLastCalledWith(withTrailingSlot([TAGS[1]]))
		expect(screen.getByRole('status')).toHaveTextContent('Removed witty')

		act(() => screen.getAllByRole('textbox').at(-1)!.focus())
		expect(screen.getByRole('toolbar', { name: 'Options for this word' })).toBeInTheDocument()
		expect(screen.queryByRole('button', { name: /Remove/u })).not.toBeInTheDocument()
	})

	it('is one tab stop after the word, on the pressed modifier, and moves with the arrows', () => {
		renderSentence()
		const clever = screen.getByDisplayValue('clever')
		act(() => clever.focus())
		const buttons = within(screen.getByRole('toolbar', { name: 'Options for clever' })).getAllByRole('button')
		expect(buttons.map((b) => b.tabIndex)).toEqual([0, -1, -1, -1, -1])
		act(() => buttons[0].focus())
		fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
		expect(document.activeElement).toHaveTextContent('maybe')
		fireEvent.keyDown(document.activeElement!, { key: 'End' })
		expect(document.activeElement).toHaveAccessibleName('Remove clever')
		fireEvent.keyDown(document.activeElement!, { key: 'Home' })
		expect(document.activeElement).toHaveTextContent('really')
	})

	it('starts the next word\'s options fresh after a Remove, so Tab never lands on Remove again', () => {
		const tags: IsNotTag[] = [{ adjective: 'witty', direction: 1 }, { adjective: 'clever', direction: 1 }]
		function Harness() {
			const [slots, setSlots] = useState(() => withTrailingSlot(tags))
			return <IsNotSentence name={'Portal 2'} slots={slots} onChange={setSlots} onSubmit={vi.fn()} />
		}
		render(<Harness />)
		act(() => screen.getByDisplayValue('witty').focus())
		const remove = screen.getByRole('button', { name: 'Remove witty' })
		act(() => remove.focus())
		fireEvent.click(remove)

		act(() => screen.getByDisplayValue('clever').focus())
		const buttons = within(screen.getByRole('toolbar', { name: 'Options for clever' })).getAllByRole('button')
		expect(buttons.find((b) => b.tabIndex === 0)).toHaveTextContent('really')
	})

	it('fades the options in where they are placed, with no movement', () => {
		renderSentence()
		act(() => screen.getByDisplayValue('clever').focus())
		const options = screen.getByRole('toolbar', { name: 'Options for clever' })
		expect(options).toHaveClass('motion-safe:animate-[isnot-fade_120ms_ease-out]')
		// No tw-animate enter (it animates transform), slide, zoom or transform transition.
		expect(options.className).not.toMatch(/animate-in|slide-in|zoom-in|transition(?!-opacity)/u)
	})

	it('Shift+Tab from a word goes back into the previous word\'s options', () => {
		renderSentence()
		const clever = screen.getByDisplayValue('clever')
		act(() => clever.focus())
		fireEvent.keyDown(clever, { key: 'Tab', shiftKey: true })
		expect(screen.getByRole('toolbar', { name: 'Options for witty' })).toContainElement(document.activeElement as HTMLElement)
	})

	it('Escape in the options goes back to the word, and Escape in the word closes them', () => {
		renderSentence()
		const clever = screen.getByDisplayValue('clever')
		act(() => clever.focus())
		act(() => screen.getByRole('button', { name: 'maybe' }).focus())
		fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
		expect(document.activeElement).toBe(clever)
		fireEvent.keyDown(clever, { key: 'Escape' })
		expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
	})

	it('draws the options\' focus ring inside the button in the text colour, clear of the pressed fill', () => {
		renderSentence()
		act(() => screen.getByDisplayValue('clever').focus())
		const pressed = screen.getByRole('button', { name: 'really' })
		expect(pressed).toHaveClass('bg-primary', 'focus-visible:ring-foreground', 'focus-visible:ring-inset')
		expect(pressed.className).not.toMatch(/ring-primary|ring-ring/u)
		// 24px for a mouse, 32px on touch.
		expect(pressed).toHaveClass('min-h-6', '[@media(pointer:coarse)]:min-h-8')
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


	it('shows modifier words as plain muted text, not as fields', () => {
		renderSentence()
		const modifier = screen.getByTestId('modifier')
		expect(modifier).toHaveTextContent('really')
		expect(modifier.className).not.toMatch(/border-b|underline/u)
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
