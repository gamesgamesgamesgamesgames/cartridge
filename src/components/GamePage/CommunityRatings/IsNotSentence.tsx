'use client'

// Module imports
import { Trash2 } from 'lucide-react'
import {
	type FocusEvent,
	Fragment,
	type KeyboardEvent,
	type ReactNode,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'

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
 * The options for the focused word, docked under the sentence: the modifiers
 * as toggle buttons (pressing the pressed one makes the word plain again),
 * then Remove. A toolbar: one tab stop, arrow keys move between buttons.
 */
function WordOptions(props: Readonly<{
	slot: IsNotTag
	removable: boolean
	disabled?: boolean
	onDirection: (direction: Direction) => void
	onRemove: () => void
	onTabOut: (event: KeyboardEvent<HTMLDivElement>) => void
}>) {
	const { slot, removable, disabled, onDirection, onRemove, onTabOut } = props
	const ref = useRef<HTMLDivElement>(null)
	// Tab lands on the pressed modifier, or the first.
	const [focusIndex, setFocusIndex] = useState(() => Math.max(0, MODIFIERS.findIndex((d) => d.value === slot.direction)))
	const adjective = slot.adjective.trim()

	function buttons() {
		return [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
	}

	function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
		if (event.key === 'Tab' || event.key === 'Escape') {
			onTabOut(event)
			return
		}
		const all = buttons()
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

	const option = 'inline-flex min-h-9 min-w-9 items-center justify-center rounded-md px-1.5 text-sm [@media(pointer:coarse)]:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground disabled:opacity-50'

	return (
		<div
			ref={ref}
			role={'toolbar'}
			aria-label={adjective ? `Options for ${adjective}` : 'Options for this word'}
			data-testid={'word-options'}
			className={'flex flex-wrap items-center gap-1'}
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
						className={cn(
							option,
							pressed
								? 'bg-primary font-medium text-primary-foreground'
								: 'text-muted-foreground hover:bg-muted hover:text-foreground',
						)}>
						{direction.modifier}
					</button>
				)
			})}
			{removable && (
				// The divider wraps with Remove, never alone at a line end.
				<span className={'flex items-center'}>
					<span aria-hidden={'true'} className={'mx-0.5 h-5 w-px shrink-0 bg-border'} />
					<button
						type={'button'}
						aria-label={`Remove ${adjective}`}
						title={`Remove ${adjective}`}
						tabIndex={focusIndex === MODIFIERS.length ? 0 : -1}
						disabled={disabled}
						onMouseDown={(event) => event.preventDefault()}
						onFocus={() => setFocusIndex(MODIFIERS.length)}
						onClick={onRemove}
						className={cn(option, 'gap-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive')}>
						<Trash2 aria-hidden={'true'} className={'size-3.5'} />
						{/* The word only where the strip has room for it on one row. */}
						<span aria-hidden={'true'} className={'hidden @[20rem]:inline'}>{'Remove'}</span>
					</button>
				</span>
			)}
		</div>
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
 * heartfelt and not long". The user's words are full strength. The trailing
 * blank and the words around it (", and", the full stop) are dimmed until it
 * has text, so the sentence that would be submitted reads on its own.
 *
 * Focusing a word opens its options (WordOptions) in a strip under the
 * sentence. The strip pushes what follows the sentence down, never the
 * sentence itself, and never covers the lines being typed in.
 */
export function IsNotSentence(props: Props) {
	const { name, slots, disabled, onChange, onSubmit, saveCount = 0 } = props
	const lastIndex = slots.length - 1
	// Filled items are punctuated as a list of their own; the blank after them
	// is a pending extra item.
	const filledCount = lastIndex

	const wrapper = useRef<HTMLDivElement>(null)
	const sentence = useRef<HTMLParagraphElement>(null)
	const row = useRef<HTMLDivElement>(null)
	// The word whose options are open; null while focus is outside.
	const [active, setActive] = useState<number | null>(null)
	const [announcement, setAnnouncement] = useState('')
	// Bumped by each removal, so the strip for the word that slides into the
	// removed one's place starts fresh instead of on Remove.
	const [removals, setRemovals] = useState(0)
	// Where the strip sits: under the active word, kept inside the column.
	const [offset, setOffset] = useState(0)

	const open = active !== null && active <= lastIndex

	function inputs() {
		return [...(sentence.current?.querySelectorAll('input') ?? [])]
	}

	useLayoutEffect(() => {
		if (!open || !wrapper.current || !row.current) return
		const word = sentence.current?.querySelectorAll('[data-item]')[active]
		if (!word) return
		const left = word.getBoundingClientRect().left - wrapper.current.getBoundingClientRect().left
		const room = wrapper.current.clientWidth - row.current.scrollWidth
		setOffset(Math.max(0, Math.min(left, room)))
	}, [open, active, slots])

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
		// The word that slid into its place (or the blank) takes the caret.
		requestAnimationFrame(() => inputs()[index]?.focus())
	}

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
		// Tab steps into this word's options before the next word.
		if (event.key === 'Tab' && !event.shiftKey && open) {
			const target = row.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')
			if (target) {
				event.preventDefault()
				target.focus()
			}
			return
		}
		if (event.key === 'Escape' && open) {
			event.preventDefault()
			setActive(null)
			return
		}
		if (event.key !== 'Enter') return
		event.preventDefault()
		const next = inputs()[index + 1]
		if (slots[index].adjective.trim() && next) next.focus()
		else onSubmit()
	}

	function handleStripTab(event: KeyboardEvent<HTMLDivElement>) {
		if (active === null) return
		// Escape and Shift+Tab go back to the word; Tab goes on to the next one.
		const back = event.key === 'Escape' || event.shiftKey
		const target = back ? inputs()[active] : inputs()[active + 1]
		// Past the last word, Tab carries on to whatever follows the form.
		if (!target) return
		event.preventDefault()
		target.focus()
	}

	function handleBlur(event: FocusEvent<HTMLDivElement>) {
		if (!wrapper.current?.contains(event.relatedTarget as Node | null)) setActive(null)
	}

	function item(slot: IsNotTag, index: number, after: ReactNode) {
		const filled = slot.adjective.trim() !== ''
		const last = index === lastIndex
		const modifier = directionModifier(slot.direction)
		return (
			// No break inside an item, or before its comma or full stop.
			<span
				data-item={''}
				className={'whitespace-nowrap'}
				onFocus={() => setActive(index)}>
				{modifier && (
					// The modifier reads as a word. A dotted rule says it can be
					// changed; a click opens the word's options.
					<span
						data-testid={'modifier'}
						className={'cursor-pointer font-medium text-muted-foreground underline decoration-muted-foreground/50 decoration-dotted underline-offset-4'}
						onMouseDown={(event) => {
							event.preventDefault()
							inputs()[index]?.focus()
						}}>
						{`${modifier} `}
					</span>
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
				{after}
			</span>
		)
	}

	// What joins the blank to the filled items: " and" after one, ", and" after more.
	const pendingJoiner = listJoiner(filledCount, filledCount + 1).trimEnd()
	const activeSlot = open ? slots[active] : null

	return (
		<div ref={wrapper} className={'@container'} onBlur={handleBlur}>
			<p ref={sentence} className={'text-base leading-loose break-words'}>
				<span className={'font-semibold'}>{name}</span>{' is '}
				{/*
				  One keyed list, and every entry has the same shape, so a slot keeps
				  its field (and focus) as it goes from blank to filled.
				*/}
				{slots.map((slot, index) => {
					const pending = index === lastIndex
					const before = listJoiner(index, filledCount).replace(/^,/u, '')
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
						: (index + 1 < filledCount && listJoiner(index + 1, filledCount).startsWith(',') ? ',' : null)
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

			{/*
			  The word's options. In the flow below the sentence, so it can't cover
			  a line someone is typing in; it opens by growing its row (animated
			  when motion is allowed), which moves only what comes after the form.
			*/}
			<div
				data-testid={'word-options-row'}
				data-open={open}
				className={cn('grid motion-safe:transition-[grid-template-rows] motion-safe:duration-200 motion-safe:ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
				<div className={'min-h-0 overflow-hidden'} inert={!open}>
					<div
						ref={row}
						className={'w-fit max-w-full pt-1.5 pb-0.5 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out'}
						style={{ transform: `translateX(${offset}px)` }}>
						{activeSlot && (
							<WordOptions
								key={`${active}:${removals}`}
								slot={activeSlot}
								removable={active !== lastIndex && activeSlot.adjective.trim() !== ''}
								disabled={disabled}
								onDirection={(direction) => setDirection(active!, direction)}
								onRemove={() => remove(active!)}
								onTabOut={handleStripTab}
							/>
						)}
					</div>
				</div>
			</div>

			<span role={'status'} aria-live={'polite'} className={'sr-only'}>{announcement}</span>
		</div>
	)
}
