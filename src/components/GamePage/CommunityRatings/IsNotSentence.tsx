'use client'

// Module imports
import { ChevronDown, X } from 'lucide-react'
import { Fragment, type KeyboardEvent, type ReactNode, useState } from 'react'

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
 * The modifier before an adjective ("really", "maybe", "not", "really not").
 * Direction 1 has no word, so the sentence reads clean; there the select is a
 * small chevron that shows on hover or focus.
 *
 * Hover and focus never change layout here. An item that grew on hover could
 * wrap out from under the cursor, shrink back, be hovered again, and flicker.
 * So the wordless chevron takes no room in the line at all: it sits in the
 * word space before the adjective, which the sentence widens for it.
 */
function DirectionSelect(props: Readonly<{
	value: Direction
	disabled?: boolean
	onChange: (direction: Direction) => void
}>) {
	const { value, disabled, onChange } = props
	const modifier = directionModifier(value)

	const select = (
		<select
			aria-label={'Modifier'}
			className={cn(FIELD, 'cursor-pointer appearance-none text-transparent')}
			data-testid={'direction'}
			disabled={disabled}
			value={value}
			onChange={(event) => onChange(Number(event.target.value) as Direction)}>
			{DIRECTIONS.map((direction) => (
				<option key={direction.value} value={direction.value} className={'text-foreground'}>
					{direction.option}
				</option>
			))}
		</select>
	)

	const focusRing = 'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-ring'

	if (!modifier) {
		return (
			// Zero width in the line; the chevron and its select hang left of the
			// adjective, over the word space.
			<span data-testid={'direction-anchor'} className={'relative inline-block w-0 align-baseline'}>
				<span
					className={cn(
						'absolute right-0 bottom-[-0.45em] flex h-[1.4em] w-[0.6em] items-center justify-center rounded-sm text-muted-foreground',
						focusRing,
					)}>
					<ChevronDown
						aria-hidden={'true'}
						data-testid={'modifier-affordance'}
						className={'size-[0.6em] opacity-0 group-hover/item:opacity-100 group-focus-within/item:opacity-100 [@media(hover:none)]:opacity-60'}
					/>
					{select}
				</span>
			</span>
		)
	}

	return (
		<span className={cn('relative inline-grid rounded-sm align-baseline font-medium text-muted-foreground', focusRing)}>
			<span aria-hidden={'true'} className={'col-start-1 row-start-1 whitespace-pre'}>
				{/* The space is part of the twin so the sentence reads "not long". */}
				{`${modifier} `}
			</span>
			{select}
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
 * heartfelt and not long". The user's words are full strength. The trailing
 * blank and the words around it (", and", the full stop) are dimmed until it
 * has text, so the sentence that would be submitted reads on its own.
 */
export function IsNotSentence(props: Props) {
	const { name, slots, disabled, onChange, onSubmit, saveCount = 0 } = props
	const lastIndex = slots.length - 1
	// Filled items are punctuated as a list of their own; the blank after them
	// is a pending extra item.
	const filledCount = lastIndex

	function update(index: number, patch: Partial<IsNotTag>) {
		onChange(withTrailingSlot(slots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot))))
	}

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
		if (event.key !== 'Enter') return
		event.preventDefault()
		const next = event.currentTarget.closest('p')?.querySelectorAll('input')[index + 1]
		if (slots[index].adjective.trim() && next) next.focus()
		else onSubmit()
	}

	function item(slot: IsNotTag, index: number, after: ReactNode) {
		const filled = slot.adjective.trim() !== ''
		const last = index === lastIndex
		const modifier = directionModifier(slot.direction)
		return (
			// No break inside an item, or before its comma or full stop.
			<span className={'group/item whitespace-nowrap'}>
				<DirectionSelect
					value={slot.direction}
					disabled={disabled}
					onChange={(direction) => update(index, { direction })}
				/>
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
				{!last && filled && (
					<button
						type={'button'}
						aria-label={`Remove ${slot.adjective}`}
						className={'ml-0.5 inline-flex size-4 items-center justify-center rounded-sm align-middle text-muted-foreground/60 hover:text-foreground focus-visible:text-foreground'}
						disabled={disabled}
						onClick={() => onChange(dropEmptySlots(slots.filter((_, i) => i !== index)))}>
						<X aria-hidden={'true'} className={'size-3'} />
					</button>
				)}
				{after}
			</span>
		)
	}

	// What joins the blank to the filled items: " and" after one, ", and" after more.
	const pendingJoiner = listJoiner(filledCount, filledCount + 1).trimEnd()

	return (
		// Wider word spaces leave room for the hover chevron (see DirectionSelect).
		<p className={'text-base leading-loose break-words [word-spacing:0.12em]'}>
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
	)
}
