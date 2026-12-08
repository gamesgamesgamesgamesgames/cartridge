'use client'

// Module imports
import { type CSSProperties, useState, type KeyboardEvent, type PointerEvent } from 'react'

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

/** Stars a rating lights: half a star still lights its star. */
function starsLit(value: number | null): number {
	return Math.ceil((value ?? 0) / 2)
}

/** Delay between stars in a cascade, and the most a cascade may take. */
const STAGGER_MS = 40
const STAGGER_CAP_MS = 160

/** Sparks from the fifth star on a five-star rating, in the wordmark's colours. */
const SPARKS = [
	{ angle: -70, color: 'bg-chart-1' },
	{ angle: -25, color: 'bg-chart-2' },
	{ angle: 20, color: 'bg-chart-3' },
	{ angle: 65, color: 'bg-chart-1' },
	{ angle: 115, color: 'bg-chart-2' },
	{ angle: 160, color: 'bg-chart-3' },
	{ angle: -115, color: 'bg-chart-2' },
] as const

type Commit = Readonly<{ nonce: number; from: number | null; to: number | null }>

/**
 * How a star reacts to the latest commit: newly lit stars snap in left to
 * right; lowering a rating re-seats its new top star; clearing releases them.
 */
function reaction(commit: Commit | null, star: number): { animation: string; delay: number } | null {
	if (!commit) return null
	const from = starsLit(commit.from)
	const to = starsLit(commit.to)

	if (commit.to == null) {
		if (star > from) return null
		return { animation: 'motion-safe:animate-[star-release_260ms_cubic-bezier(0.16,1,0.3,1)_both]', delay: 0 }
	}

	const pop = 'motion-safe:animate-[star-pop_340ms_cubic-bezier(0.34,1.56,0.64,1)_both]'
	if (to > from) {
		if (star <= from || star > to) return null
		return { animation: pop, delay: Math.min((star - from - 1) * STAGGER_MS, STAGGER_CAP_MS) }
	}
	// Same star count (a half step) or fewer: the new top star re-seats.
	return star === to ? { animation: pop, delay: 0 } : null
}

/**
 * Five stars in half-star steps, stored 1-10. A slider for keyboards and
 * assistive tech: arrows step by half a star, Delete clears.
 */
export function HalfStarInput(props: Props) {
	const { label, value, disabled, onChange } = props
	const [hover, setHover] = useState<number | null>(null)
	// The last value the user placed here, to animate from. Prefills and
	// rollbacks change `value` without a commit, so they don't animate.
	const [commit, setCommit] = useState<Commit | null>(null)

	const shown = hover ?? value ?? 0
	const hoverStar = hover == null ? null : starsLit(hover)
	const sparking = commit !== null && commit.to === RATING_MAX && commit.from !== RATING_MAX

	const place = (next: number | null) => {
		setCommit((current) => ({ nonce: (current?.nonce ?? 0) + 1, from: value, to: next }))
		onChange(next)
	}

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
		if (next !== value) place(next)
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
				const react = reaction(commit, star)

				return (
					<span
						key={star}
						aria-hidden={'true'}
						className={'relative px-px'}
						onPointerMove={(event) => !disabled && setHover(valueAt(event, star))}
						onClick={(event) => {
							if (disabled) return
							const next = valueAt(event as unknown as PointerEvent<HTMLElement>, star)
							place(next === value ? null : next)
						}}>
						{/* Visual only: transforms never change the hit area above. */}
						<span
							className={cn(
								'relative inline-block motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out',
								hoverStar === star && 'motion-safe:scale-[1.18]',
							)}>
							<span
								// A new key per commit restarts the animation.
								key={react ? commit?.nonce : 'still'}
								className={cn('relative inline-block', react?.animation)}
								style={react ? { animationDelay: `${react.delay}ms` } : undefined}>
								<span className={cn('transition-colors duration-150', full ? 'text-primary' : 'text-muted-foreground/40')}>{'★'}</span>
								{half && (
									<span className={'absolute inset-y-0 left-0 w-1/2 overflow-hidden text-primary'}>
										{'★'}
									</span>
								)}
							</span>
						</span>
						{star === 5 && sparking && (
							<span key={commit?.nonce} className={'pointer-events-none absolute inset-0 motion-reduce:hidden'}>
								{SPARKS.map((spark) => (
									<span
										key={spark.angle}
										data-testid={'star-spark'}
										className={cn(
											'absolute left-1/2 top-1/2 size-1 rounded-full opacity-0',
											'animate-[star-spark_520ms_cubic-bezier(0.16,1,0.3,1)_120ms_both]',
											spark.color,
										)}
										style={{ '--spark-angle': `${spark.angle}deg` } as CSSProperties} />
								))}
							</span>
						)}
					</span>
				)
			})}
		</div>
	)
}
