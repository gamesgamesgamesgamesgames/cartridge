'use client'

// Module imports
import { useState, type KeyboardEvent, type PointerEvent } from 'react'

// Local imports
import { cn } from '@/lib/utils'
import { formatStars } from '@/helpers/communityRatings'
import { RATING_MAX, RATING_MIN } from '@/constants/COMMUNITY_RATINGS'

type Props = Readonly<{
	label: string
	value: number | null
	disabled?: boolean
	onChange: (value: number | null) => void
}>

/** The 1-10 value under the pointer: each star is two halves. */
function valueAt(event: PointerEvent<HTMLElement>, star: number): number {
	const rect = event.currentTarget.getBoundingClientRect()
	const isLeftHalf = event.clientX - rect.left < rect.width / 2
	return star * 2 - (isLeftHalf ? 1 : 0)
}

/**
 * Five stars in half-star steps, stored 1-10. A slider for keyboards and
 * assistive tech: arrows step by half a star, Delete clears.
 */
export function HalfStarInput(props: Props) {
	const { label, value, disabled, onChange } = props
	const [hover, setHover] = useState<number | null>(null)

	const shown = hover ?? value ?? 0

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (disabled) return
		const current = value ?? 0
		let next: number | null | undefined

		switch (event.key) {
			case 'ArrowRight':
			case 'ArrowUp':
				next = Math.min(RATING_MAX, Math.max(RATING_MIN, current + 1))
				break
			case 'ArrowLeft':
			case 'ArrowDown':
				next = current <= RATING_MIN ? RATING_MIN : current - 1
				break
			case 'Home':
				next = RATING_MIN
				break
			case 'End':
				next = RATING_MAX
				break
			case 'Delete':
			case 'Backspace':
				next = null
				break
			default:
				return
		}

		event.preventDefault()
		if (next !== value) onChange(next)
	}

	return (
		<div
			role={'slider'}
			tabIndex={disabled ? -1 : 0}
			aria-label={label}
			aria-valuemin={RATING_MIN}
			aria-valuemax={RATING_MAX}
			aria-valuenow={value ?? undefined}
			aria-valuetext={value == null ? 'Not rated' : `${formatStars(value)} stars`}
			aria-disabled={disabled || undefined}
			className={cn(
				'inline-flex items-center rounded-sm text-lg leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring',
				disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
			)}
			onKeyDown={handleKeyDown}
			onPointerLeave={() => setHover(null)}>
			{Array.from({ length: 5 }, (_, i) => {
				const star = i + 1
				const full = shown >= star * 2
				const half = !full && shown === star * 2 - 1

				return (
					<span
						key={star}
						aria-hidden={'true'}
						className={'relative px-px'}
						onPointerMove={(event) => !disabled && setHover(valueAt(event, star))}
						onClick={(event) => {
							if (disabled) return
							const next = valueAt(event as unknown as PointerEvent<HTMLElement>, star)
							onChange(next === value ? null : next)
						}}>
						<span className={full ? 'text-primary' : 'text-muted-foreground/40'}>{'★'}</span>
						{half && (
							<span className={'absolute inset-y-0 left-px w-1/2 overflow-hidden text-primary'}>
								{'★'}
							</span>
						)}
					</span>
				)
			})}
		</div>
	)
}
