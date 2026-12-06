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
}>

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
					showHint ? 'text-muted-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500' : 'invisible',
				)}>
				{text || hint}
				{'​'}
			</span>
			{children}
		</span>
	)
}

// Absolutely placed, so only the twin sets the slot's size.
const FIELD = 'absolute inset-0 size-full min-w-0 border-0 bg-transparent p-0 [font:inherit] [letter-spacing:inherit] outline-none'

/**
 * The modifier before an adjective ("really", "maybe", "not", "really not").
 * Direction 1 has no word, so the sentence reads clean; there the select
 * shrinks to a small chevron that shows on hover or focus.
 */
function DirectionSelect(props: Readonly<{
	value: Direction
	disabled?: boolean
	onChange: (direction: Direction) => void
}>) {
	const { value, disabled, onChange } = props
	const modifier = directionModifier(value)
	return (
		<span
			className={cn(
				'relative inline-grid rounded-sm align-baseline font-medium text-muted-foreground',
				'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
				// With no word, the slot takes no room until the item is hovered or
				// focused, so the sentence reads clean at rest.
				!modifier && 'w-0 overflow-hidden group-hover/item:w-3.5 group-focus-within/item:w-3.5 motion-safe:transition-[width]',
			)}>
			<span aria-hidden={'true'} className={'col-start-1 row-start-1 whitespace-pre'}>
				{/* The space is part of the twin so the sentence reads "not long". */}
				{modifier ? `${modifier} ` : (
					<ChevronDown
						data-testid={'modifier-affordance'}
						className={'inline size-3 opacity-0 group-hover/item:opacity-100 group-focus-within/item:opacity-100'}
					/>
				)}
			</span>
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
		</span>
	)
}

/** One adjective slot. Empty, it shows a hint from GAME_ADJECTIVES that cycles until focused. */
function AdjectiveSlot(props: Readonly<{
	value: string
	label: string
	/** Where this slot's hint starts in GAME_ADJECTIVES. */
	hintStart: number
	disabled?: boolean
	onChange: (adjective: string) => void
	onBlur: () => void
	onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}>) {
	const { value, label, hintStart, disabled, onChange, onBlur, onKeyDown } = props
	const [focused, setFocused] = useState(false)
	const hint = useCyclingPlaceholder(GAME_ADJECTIVES, focused || value !== '', hintStart)

	return (
		<InlineSlot
			text={value}
			hint={hint}
			className={cn('border-b font-semibold focus-within:border-b-2', value ? 'border-foreground' : 'border-muted-foreground')}>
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
		</InlineSlot>
	)
}

/**
 * The viewer's is/not review as one English list: "Celeste is really tough,
 * heartfelt, not long, and …". The trailing empty slot counts as the last item
 * while it's shown; typing into it adds another.
 */
export function IsNotSentence(props: Props) {
	const { name, slots, disabled, onChange, onSubmit } = props
	const count = slots.length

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

	return (
		<p className={'text-base leading-loose break-words'}>
			<span className={'font-semibold'}>{name}</span>{' is '}
			{slots.map((slot, index) => {
				const filled = slot.adjective.trim() !== ''
				const last = index === count - 1
				// The comma before the next item stays glued to this one.
				const comma = listJoiner(index + 1, count).startsWith(',') ? ',' : ''
				const before = listJoiner(index, count).replace(/^,/u, '')
				const modifier = directionModifier(slot.direction)
				return (
					<Fragment key={index}>
						{before && (before.includes('and')
							? <>{' '}<span className={'text-muted-foreground'}>{'and'}</span>{' '}</>
							: ' ')}
						{/* No break inside an item, or before its comma or full stop. */}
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
								// Each new slot starts well away from the last one's hint.
								hintStart={index * 37}
								disabled={disabled}
								onChange={(adjective) => update(index, { adjective })}
								onBlur={() => onChange(dropEmptySlots(slots))}
								onKeyDown={(event) => handleKeyDown(event, index)}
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
							{last ? '.' : comma}
						</span>
					</Fragment>
				)
			})}
		</p>
	)
}
