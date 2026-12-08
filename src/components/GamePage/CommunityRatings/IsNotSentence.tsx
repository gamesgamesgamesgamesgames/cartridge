'use client'

// Module imports
import { Trash2 } from 'lucide-react'
import { Fragment, type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'

// Local imports
import { cn } from '@/lib/utils'
import { useCyclingPlaceholder } from '@/hooks/use-cycling-placeholder'
import { ADJECTIVE_MAX_CHARS } from '@/constants/COMMUNITY_RATINGS'
import { GAME_ADJECTIVES } from '@/constants/GAME_ADJECTIVES'
import {
	type Direction,
	DIRECTIONS,
	directionModifier,
	dropEmptySlots,
	type IsNotTag,
	listJoiner,
	withTrailingSlot,
} from '@/helpers/communityRatings'

type Props = Readonly<{
	name: string
	/** Filled slots, then exactly one empty one (see withTrailingSlot). */
	slots: IsNotTag[]
	disabled?: boolean
	onChange: (slots: IsNotTag[]) => void
	/** Enter in an empty slot: save the review. */
	onSubmit: () => void
	/**
	 * Goes up by one each time the review saves. Each change runs the ink
	 * across the saved words' underlines once.
	 */
	saveCount?: number
}>

/** No modifier: the word on its own ("tough"). */
const PLAIN: Direction = 1

/** The strip's modifiers, strongest yes to strongest no. Plain is the unpressed state. */
const MODIFIERS = DIRECTIONS.filter((direction) => direction.value !== PLAIN)

const LONGEST_HINT = GAME_ADJECTIVES.reduce((a, b) => (b.length > a.length ? b : a))

/**
 * A control that sizes itself to its text, so it sits in the sentence like a
 * word. A hidden twin sets the width; when the field is empty the twin shows
 * the hint instead, so the hint never becomes the field's accessible name.
 */
function InlineSlot(props: Readonly<{ text: string; hint?: string; className?: string; children: ReactNode }>) {
	const { text, hint, className, children } = props
	const showHint = !text && hint !== undefined
	return (
		<span className={cn('relative inline-grid max-w-full align-baseline', className)}>
			<span
				// A new key per hint word replays the fade, so the change is seen.
				key={showHint ? hint : 'text'}
				aria-hidden={'true'}
				data-testid={hint === undefined ? undefined : 'adjective-hint'}
				className={cn(
					'col-start-1 row-start-1 whitespace-pre',
					// Clearly a placeholder: lighter, regular weight, italic.
					showHint ? 'font-normal italic text-muted-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500' : 'invisible',
				)}>
				{text || hint}
				{'​'}
			</span>
			{showHint && (
				// Holds the blank at the longest hint's width, so the sentence
				// doesn't reflow (or rewrap) each time the hint changes.
				// Drawn as generated content, so it isn't part of the sentence's text.
				<span
					aria-hidden={'true'}
					data-reserve={LONGEST_HINT}
					className={'invisible col-start-1 row-start-1 whitespace-pre font-normal italic after:content-[attr(data-reserve)]'} />
			)}
			{children}
		</span>
	)
}

// Absolutely placed, so only the twin sets the slot's size.
const FIELD = 'absolute inset-0 size-full min-w-0 border-0 bg-transparent p-0 [font:inherit] [letter-spacing:inherit] outline-none'

/**
 * A word's options, in a strip just under the word while it (or the strip)
 * has focus: the modifiers as toggle buttons (pressing the pressed one makes
 * the word plain again), then Remove. Out of flow, so it never moves the
 * sentence. A toolbar: one tab stop, arrow keys and Home/End move between
 * buttons, Escape goes back to the word.
 */
function WordOptions(props: Readonly<{
	slot: IsNotTag
	removable: boolean
	/** Step into the strip once it's placed (Shift+Tab from the next word). */
	enter?: boolean
	disabled?: boolean
	onDirection: (direction: Direction) => void
	onRemove: () => void
	onEscape: () => void
}>) {
	const { slot, removable, enter, disabled, onDirection, onRemove, onEscape } = props
	const ref = useRef<HTMLSpanElement>(null)
	// Tab lands on the pressed modifier, or the first.
	const [focusIndex, setFocusIndex] = useState(() => Math.max(0, MODIFIERS.findIndex((d) => d.value === slot.direction)))
	const adjective = slot.adjective.trim()
	// Anchored under the word's start; near the right edge it slides left so
	// it stays inside the sentence's column and the viewport. Measured first
	// as a transparent fixed box at the viewport's corner, so it never overflows
	// the page, even for the one layout before it's placed (a mobile browser
	// would widen the page for that).
	const [shift, setShift] = useState<number | null>(null)
	useLayoutEffect(() => {
		const strip = ref.current
		const item = strip?.parentElement
		const column = strip?.closest('p')
		if (!strip || !item || !column) return
		const start = item.getBoundingClientRect().left
		const bounds = column.getBoundingClientRect()
		const right = Math.min(bounds.right, document.documentElement.clientWidth)
		const left = Math.max(bounds.left, 0)
		setShift(Math.max(left - start, Math.min(0, right - (start + strip.offsetWidth))))
	}, [removable])

	useEffect(() => {
		if (enter && shift !== null) ref.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus()
	}, [enter, shift])

	function handleKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
		if (event.key === 'Escape') {
			event.preventDefault()
			onEscape()
			return
		}
		const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
		const current = all.indexOf(document.activeElement as HTMLButtonElement)
		let next = -1
		if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % all.length
		if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current - 1 + all.length) % all.length
		if (event.key === 'Home') next = 0
		if (event.key === 'End') next = all.length - 1
		if (next < 0) return
		event.preventDefault()
		setFocusIndex(next)
		all[next]?.focus()
	}

	// A 24px target (WCAG 2.5.8), 32px on touch screens. The ring is inset
	// and in the text colour, so it shows on the pressed fill and never
	// touches a neighbour.
	const option = 'inline-flex min-h-6 [@media(pointer:coarse)]:min-h-8 items-center gap-1 rounded px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset'

	return (
		<span
			ref={ref}
			role={'toolbar'}
			aria-label={adjective ? `Options for ${adjective}` : 'Options for this word'}
			data-testid={'word-options'}
			style={shift ? { transform: `translateX(${shift}px)` } : undefined}
			className={cn(
				// Placed while transparent, then faded in where it is: opacity only,
				// so it never visibly moves. Reduced motion: shown at once.
				shift === null
					? 'pointer-events-none fixed top-0 left-0 opacity-0'
					: 'absolute top-full left-0 motion-safe:animate-[isnot-fade_120ms_ease-out]',
				'z-20 mt-0.5 flex items-center gap-0.5 rounded-md border border-border bg-popover p-0.5 text-xs leading-none font-normal whitespace-nowrap shadow-md',
			)}
			onKeyDown={handleKeyDown}>
			{MODIFIERS.map((direction, index) => {
				const pressed = slot.direction === direction.value
				return (
					<button
						key={direction.value}
						type={'button'}
						aria-pressed={pressed}
						tabIndex={index === focusIndex ? 0 : -1}
						disabled={disabled}
						// A pointer pick keeps the caret in the word, so typing goes on.
						onMouseDown={(event) => event.preventDefault()}
						onFocus={() => setFocusIndex(index)}
						onClick={() => onDirection(pressed ? PLAIN : direction.value)}
						className={cn(option, pressed ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
						{direction.modifier}
					</button>
				)
			})}
			{removable && (
				<>
					<span aria-hidden={'true'} className={'mx-0.5 h-4 w-px bg-border'} />
					<button
						type={'button'}
						aria-label={`Remove ${adjective}`}
						tabIndex={focusIndex === MODIFIERS.length ? 0 : -1}
						disabled={disabled}
						onMouseDown={(event) => event.preventDefault()}
						onFocus={() => setFocusIndex(MODIFIERS.length)}
						onClick={onRemove}
						className={cn(option, 'text-muted-foreground hover:bg-destructive/10 hover:text-destructive')}>
						<Trash2 aria-hidden={'true'} className={'size-3'} />
						<span aria-hidden={'true'}>{'Remove'}</span>
					</button>
				</>
			)}
		</span>
	)
}

/**
 * One adjective slot. Empty, it shows either a hint from GAME_ADJECTIVES that
 * cycles until focused (only in a new review's first slot), or a plain blank.
 */
function AdjectiveSlot(props: Readonly<{
	value: string
	label: string
	/** Show a cycling hint while empty. Without one, an empty slot is a blank. */
	withHint: boolean
	disabled?: boolean
	onChange: (adjective: string) => void
	onBlur: () => void
	onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
	/** Run the saved-ink sweep, keyed so each save replays it, after `delay` ms. */
	ink?: Readonly<{ key: number; delay: number }>
}>) {
	const { value, label, withHint, disabled, onChange, onBlur, onKeyDown, ink } = props
	const [focused, setFocused] = useState(false)
	const hint = useCyclingPlaceholder(GAME_ADJECTIVES, !withHint || focused || value !== '')

	return (
		<InlineSlot
			text={value}
			hint={withHint ? hint : undefined}
			className={cn(
				'font-semibold',
				value
					// Focus thickens the rule with an inset shadow, not a wider
					// border, so the slot's box never changes.
					? 'border-b border-foreground focus-within:shadow-[inset_0_-1px_0_0_var(--foreground)]'
					// An empty blank: a fixed-width dashed rule, so it reads as "type here".
					: cn(
						'border-b-2 border-dashed border-muted-foreground focus-within:border-foreground',
						!withHint && 'min-w-16',
					),
			)}>
			<input
				aria-label={label}
				autoCapitalize={'none'}
				className={FIELD}
				disabled={disabled}
				maxLength={ADJECTIVE_MAX_CHARS}
				value={value}
				onBlur={() => {
					setFocused(false)
					onBlur()
				}}
				onChange={(event) => onChange(event.target.value)}
				onFocus={() => setFocused(true)}
				onKeyDown={onKeyDown}
			/>
			{ink && (
				// On save, the wordmark's colours run along the underline and fade:
				// the words are signed into the sentence. Out of flow, and only
				// with motion allowed; the save check says the same thing plainly.
				<span
					key={ink.key}
					aria-hidden={'true'}
					data-testid={'saved-ink'}
					className={'pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left rounded-full bg-linear-to-r from-chart-1 via-chart-2 to-chart-3 opacity-0 motion-safe:animate-[isnot-ink_900ms_cubic-bezier(0.16,1,0.3,1)_both]'}
					style={{ animationDelay: `${ink.delay}ms` }} />
			)}
		</InlineSlot>
	)
}

/**
 * The viewer's is/not review as one English list: "Celeste is really tough,
 * heartfelt, and not long". The user's words are full strength. The trailing
 * blank and the words around it (", and", the full stop) are dimmed until it
 * has text.
 * Focusing a word opens its options just under it (WordOptions).
 */
export function IsNotSentence(props: Props) {
	const { name, slots, disabled, onChange, onSubmit, saveCount = 0 } = props
	const lastIndex = slots.length - 1
	// The blank counts as the list's last item, so "A, B, and ___." never
	// reads "A and B, and ___.".
	const filledCount = lastIndex
	const listCount = slots.length

	const sentence = useRef<HTMLParagraphElement>(null)
	const [announcement, setAnnouncement] = useState('')
	// Bumped by each removal, so the strips start fresh: the word that slides
	// into the removed one's place mustn't open with Remove focused.
	const [removals, setRemovals] = useState(0)
	// The word whose options are open: the one with focus, in it or its strip.
	const [active, setActive] = useState<number | null>(null)
	// The word whose strip takes focus as it opens.
	const [entering, setEntering] = useState<number | null>(null)

	function inputs() {
		return [...(sentence.current?.querySelectorAll('input') ?? [])]
	}

	function sentenceFor(next: IsNotTag) {
		const modifier = directionModifier(next.direction)
		return `${name} is ${modifier ? `${modifier} ` : ''}${next.adjective.trim() || '…'}`
	}

	function update(index: number, patch: Partial<IsNotTag>) {
		onChange(withTrailingSlot(slots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot))))
	}

	function setDirection(index: number, direction: Direction) {
		update(index, { direction })
		setAnnouncement(sentenceFor({ ...slots[index], direction }))
	}

	function remove(index: number) {
		const removed = slots[index].adjective.trim()
		onChange(dropEmptySlots(slots.filter((_, i) => i !== index)))
		setAnnouncement(`Removed ${removed}`)
		setRemovals((count) => count + 1)
		// The pressed button goes with its word; the word that slid into its
		// place (or the blank) takes focus, so it isn't lost.
		requestAnimationFrame(() => inputs()[index]?.focus())
	}

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
		if (event.key === 'Escape') {
			setActive(null)
			return
		}
		// Shift+Tab goes back through the previous word's options, as Tab
		// goes forward through this one's: open them first, then step in.
		if (event.key === 'Tab' && event.shiftKey && index > 0) {
			event.preventDefault()
			setActive(index - 1)
			setEntering(index - 1)
			return
		}
		if (event.key !== 'Enter') return
		event.preventDefault()
		const next = inputs()[index + 1]
		if (slots[index].adjective.trim() && next) next.focus()
		else onSubmit()
	}

	function item(slot: IsNotTag, index: number, after: ReactNode) {
		const filled = slot.adjective.trim() !== ''
		const last = index === lastIndex
		const modifier = directionModifier(slot.direction)
		return (
			// No break inside an item, or before its comma or full stop.
			<span
				data-item={''}
				className={'relative whitespace-nowrap'}
				onFocus={() => {
					setActive(index)
					setEntering(null)
				}}
				onBlur={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget)) setActive((current) => (current === index ? null : current))
				}}>
				{modifier && (
					<span data-testid={'modifier'} className={'font-medium text-muted-foreground'}>{`${modifier} `}</span>
				)}
				<AdjectiveSlot
					value={slot.adjective}
					// The sentence so far, stable while typing: "Celeste is really".
					label={`${name} is${modifier ? ` ${modifier}` : ''}`}
					// Hints only while nothing is filled in; after that a hint would
					// read as a word the user is about to submit.
					withHint={filledCount === 0}
					disabled={disabled}
					onChange={(adjective) => update(index, { adjective })}
					onBlur={() => onChange(dropEmptySlots(slots))}
					onKeyDown={(event) => handleKeyDown(event, index)}
					// Left to right, a beat apart, so the sentence reads as it inks.
					ink={saveCount > 0 && filled && !last ? { key: saveCount, delay: Math.min(index, 8) * 90 } : undefined}
				/>
				{active === index && <WordOptions
					key={removals}
					slot={slot}
					removable={!last && filled}
					enter={entering === index}
					disabled={disabled}
					onDirection={(direction) => setDirection(index, direction)}
					onRemove={() => remove(index)}
					onEscape={() => inputs()[index]?.focus()}
				/>}
				{after}
			</span>
		)
	}

	// What joins the blank to the filled items: " and" after one, ", and" after more.
	const pendingJoiner = listJoiner(filledCount, filledCount + 1).trimEnd()

	return (
		<>
			<p ref={sentence} className={'text-base leading-loose break-words'}>
				<span className={'font-semibold'}>{name}</span>{' is '}
				{/*
				  One keyed list, and every entry has the same shape, so a slot keeps
				  its field (and focus) as it goes from blank to filled.
				*/}
				{slots.map((slot, index) => {
					const pending = index === lastIndex
					const before = listJoiner(index, listCount).replace(/^,/u, '')
					// The blank's joiner splits in two: its comma stays on the line of
					// the word before, and "and" wraps with the blank, so a wrap never
					// strands a dimmed "and" at the end of a line.
					const comma = pending && pendingJoiner.startsWith(',')
						? <span data-testid={'pending-comma'} className={'text-muted-foreground'}>{','}</span>
						: null
					const joiner = pending
						? (pendingJoiner
							? <span data-testid={'pending-joiner'} className={'text-muted-foreground'}>{`${pendingJoiner.replace(/^,?\s*/u, '')} `}</span>
							: null)
						: (before || null)
					const after = pending
						? <span data-testid={'pending-stop'} className={'text-muted-foreground'}>{'.'}</span>
						: (index + 1 < filledCount && listJoiner(index + 1, listCount).startsWith(',') ? ',' : null)
					return (
						<Fragment key={index}>
							{comma}
							{/* The break point before "and", outside the no-wrap span. */}
							{pending && pendingJoiner ? ' ' : null}
							<span
								className={cn(
									pending && 'whitespace-nowrap',
									// A new blank (a new slot opening up as you type) fades in.
									pending && 'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300',
								)}>
								{joiner}
								{item(slot, index, after)}
							</span>
						</Fragment>
					)
				})}
			</p>
			<span role={'status'} aria-live={'polite'} className={'sr-only'}>{announcement}</span>
		</>
	)
}
