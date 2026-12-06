'use client'

// Module imports
import { X } from 'lucide-react'
import {
	Fragment,
	type KeyboardEvent,
	type ReactNode,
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
	directionLabel,
	type IsNotTag,
} from '@/helpers/communityRatings'

type Props = Readonly<{
	name: string
	tags: IsNotTag[]
	draft: IsNotTag
	disabled?: boolean
	onDirectionChange: (index: number, direction: Direction) => void
	onRename: (index: number, adjective: string) => void
	onRemove: (index: number) => void
	onDraftChange: (draft: IsNotTag) => void
	/** Add the draft to the tags. */
	onCommit: () => void
	/** Enter on an empty draft: save the review. */
	onSubmit: () => void
}>

/**
 * A control that sizes itself to its text, so it sits in the sentence like a
 * word. A hidden twin sets the width; when the field is empty the twin shows
 * the hint instead, so the hint never becomes the field's accessible name.
 */
function InlineSlot(props: Readonly<{ text: string; hint?: string; className?: string; children: ReactNode }>) {
	const { text, hint, className, children } = props
	return (
		<span className={cn('relative inline-grid max-w-full align-baseline', className)}>
			<span
				aria-hidden={'true'}
				data-testid={hint === undefined ? undefined : 'adjective-hint'}
				className={cn(
					'col-start-1 row-start-1 whitespace-pre',
					text ? 'invisible' : 'text-muted-foreground',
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
	soft?: boolean
	disabled?: boolean
	onChange: (direction: Direction) => void
}>) {
	const { value, label, soft, disabled, onChange } = props
	return (
		<InlineSlot
			text={directionLabel(value)}
			className={cn('border-b border-dotted font-medium focus-within:border-solid', soft ? 'border-muted-foreground text-muted-foreground' : 'border-foreground/60')}>
			<select
				aria-label={label}
				className={cn(FIELD, 'cursor-pointer appearance-none')}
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

// Inputs don't draw text-decoration, so the slot draws the underline.
const ADJECTIVE_SLOT = 'border-b border-foreground font-semibold focus-within:border-b-2'

/** An adjective already in the sentence. Edits apply when the field is left. */
function SavedAdjective(props: Readonly<{
	tag: IsNotTag
	label: string
	disabled?: boolean
	onRename: (adjective: string) => void
	onRemove: () => void
}>) {
	const { tag, label, disabled, onRename, onRemove } = props
	const [text, setText] = useState(tag.adjective)

	return (
		<>
			<InlineSlot text={text} className={ADJECTIVE_SLOT}>
				<input
					aria-label={label}
					autoCapitalize={'none'}
					className={FIELD}
					disabled={disabled}
					maxLength={ADJECTIVE_MAX_CHARS}
					value={text}
					onBlur={() => onRename(text)}
					onChange={(event) => setText(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === 'Enter') event.currentTarget.blur()
					}}
				/>
			</InlineSlot>
			<button
				type={'button'}
				aria-label={`Remove ${tag.adjective}`}
				className={'ml-0.5 inline-flex size-4 items-center justify-center rounded-sm align-middle text-muted-foreground/60 hover:text-foreground focus-visible:text-foreground'}
				disabled={disabled}
				onClick={onRemove}>
				<X aria-hidden={'true'} className={'size-3'} />
			</button>
		</>
	)
}

/** The next adjective, with a hint that cycles through GAME_ADJECTIVES. */
function DraftAdjective(props: Readonly<{
	draft: IsNotTag
	label: string
	disabled?: boolean
	onChange: (adjective: string) => void
	onCommit: () => void
	onSubmit: () => void
}>) {
	const { draft, label, disabled, onChange, onCommit, onSubmit } = props
	const [focused, setFocused] = useState(false)
	const hint = useCyclingPlaceholder(GAME_ADJECTIVES, focused || draft.adjective !== '')

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key !== 'Enter') return
		event.preventDefault()
		if (draft.adjective.trim()) onCommit()
		else onSubmit()
	}

	return (
		<InlineSlot text={draft.adjective} hint={hint} className={cn(ADJECTIVE_SLOT, !draft.adjective && 'border-muted-foreground')}>
			<input
				aria-label={label}
				autoCapitalize={'none'}
				className={FIELD}
				disabled={disabled}
				maxLength={ADJECTIVE_MAX_CHARS}
				value={draft.adjective}
				onBlur={() => {
					setFocused(false)
					if (draft.adjective.trim()) onCommit()
				}}
				onChange={(event) => onChange(event.target.value)}
				onFocus={() => setFocused(true)}
				onKeyDown={handleKeyDown}
			/>
		</InlineSlot>
	)
}

/**
 * The viewer's is/not review as one sentence: "Celeste is cozy, really is
 * tough and is …". Each direction word is a select; the last slot takes the
 * next adjective.
 */
export function IsNotSentence(props: Props) {
	const { name, tags, draft, disabled } = props

	return (
		<p className={'text-base leading-loose break-words'}>
			<span className={'font-semibold'}>{name}</span>{' '}
			{tags.map((tag, index) => (
				<Fragment key={`${index}:${tag.adjective}`}>
					<DirectionSelect
						label={`How much ${name} is ${tag.adjective}`}
						value={tag.direction}
						disabled={disabled}
						onChange={(direction) => props.onDirectionChange(index, direction)}
					/>{' '}
					{/* No break between a word, its remove button and its comma. */}
					<span className={'whitespace-nowrap'}>
						<SavedAdjective
							tag={tag}
							label={`Edit ${tag.adjective}`}
							disabled={disabled}
							onRename={(adjective) => props.onRename(index, adjective)}
							onRemove={() => props.onRemove(index)}
						/>
						{index < tags.length - 1 && ','}
					</span>{' '}
				</Fragment>
			))}
			{tags.length > 0 && <span className={'text-muted-foreground italic'}>{'and '}</span>}
			<DirectionSelect
				label={'How much'}
				soft={!draft.adjective}
				value={draft.direction}
				disabled={disabled}
				onChange={(direction) => props.onDraftChange({ ...draft, direction })}
			/>{' '}
			<DraftAdjective
				draft={draft}
				label={`${name} ${directionLabel(draft.direction)}`}
				disabled={disabled}
				onChange={(adjective) => props.onDraftChange({ ...draft, adjective })}
				onCommit={props.onCommit}
				onSubmit={props.onSubmit}
			/>
		</p>
	)
}
