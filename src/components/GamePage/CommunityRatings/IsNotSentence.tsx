'use client'

// Module imports
import { X } from 'lucide-react'
import { Fragment, type KeyboardEvent, type ReactNode, useState } from 'react'

// Local imports
import { cn } from '@/lib/utils'
import { useCyclingPlaceholder } from '@/hooks/use-cycling-placeholder'
import { ADJECTIVE_MAX_CHARS } from '@/constants/COMMUNITY_RATINGS'
import { GAME_ADJECTIVES } from '@/constants/GAME_ADJECTIVES'
import {
	type Direction,
	DIRECTIONS,
	directionLabel,
	dropEmptySlots,
	type IsNotTag,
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

function DirectionSelect(props: Readonly<{
	value: Direction
	label: string
	disabled?: boolean
	onChange: (direction: Direction) => void
}>) {
	const { value, label, disabled, onChange } = props
	return (
		<InlineSlot
			text={directionLabel(value)}
			className={'rounded-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring'}>
			<select
				aria-label={label}
				className={cn(FIELD, 'cursor-pointer appearance-none hover:text-muted-foreground')}
				data-testid={'direction'}
				disabled={disabled}
				value={value}
				onChange={(event) => onChange(Number(event.target.value) as Direction)}>
				{DIRECTIONS.map((direction) => (
					<option key={direction.value} value={direction.value}>{direction.label}</option>
				))}
			</select>
		</InlineSlot>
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
 * The viewer's is/not review as one sentence: "Celeste is cozy, really is
 * tough, and is …". Typing into the last, empty slot adds another after it.
 */
export function IsNotSentence(props: Props) {
	const { name, slots, disabled, onChange, onSubmit } = props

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
			<span className={'font-semibold'}>{name}</span>{' '}
			{slots.map((slot, index) => {
				const filled = slot.adjective.trim() !== ''
				const last = index === slots.length - 1
				// Labels stay put while typing, so a screen reader isn't re-announcing
				// the field on every keystroke: the sentence so far, e.g. "Celeste is".
				const label = `${name} ${directionLabel(slot.direction)}`
				return (
					<Fragment key={index}>
						{index > 0 && (last
							? <span className={'text-muted-foreground'}>{'and '}</span>
							: null)}
						<DirectionSelect
							label={'How much'}
							value={slot.direction}
							disabled={disabled}
							onChange={(direction) => update(index, { direction })}
						/>{' '}
						{/* No break between a word, its remove button and its comma. */}
						<span className={'whitespace-nowrap'}>
							<AdjectiveSlot
								value={slot.adjective}
								label={label}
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
							{!last && ','}
						</span>{' '}
					</Fragment>
				)
			})}
		</p>
	)
}
