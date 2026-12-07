'use client'

// Module imports
import { Loader2 } from 'lucide-react'

// Local imports
import { cn } from '@/lib/utils'
import { SAVED_HOLD_MS, type SaveStatus } from '@/hooks/use-latest-save'

type Props = Readonly<{
	status: SaveStatus
	/**
	 * Include the live region. Turn off only when a SaveAnnouncement that is
	 * always mounted speaks for this indicator: a live region added at the
	 * same time as its text may not be read.
	 */
	announce?: boolean
	className?: string
}>

const ANNOUNCEMENT: Record<SaveStatus, string> = {
	idle: '',
	saving: 'Saving…',
	saved: 'Saved',
}

/** "Saving…" then "Saved", read politely by screen readers. */
export function SaveAnnouncement(props: Readonly<{ status: SaveStatus }>) {
	return (
		<span role={'status'} aria-live={'polite'} className={'sr-only'}>
			{ANNOUNCEMENT[props.status]}
		</span>
	)
}

/**
 * A spinner while a save is in flight, then a jade check that draws itself
 * when it lands. Always takes its box, so the controls beside it never shift.
 * The live region says the same thing for screen readers.
 */
export function SaveIndicator(props: Props) {
	const { status, announce = true, className } = props

	return (
		<span className={cn('relative inline-flex size-4 shrink-0 items-center justify-center', className)}>
			{status === 'saving' && (
				// The wrapper fades in; the icon spins. One element can't run both
				// animations.
				<span data-testid={'save-spinner'} className={'inline-flex animate-in fade-in duration-100'}>
					<Loader2 aria-hidden={'true'} className={'size-3.5 animate-spin text-muted-foreground'} />
				</span>
			)}
			{status === 'saved' && (
				<span
					data-testid={'save-check'}
					// Fades for its last moments, so going idle isn't a blink.
					className={'relative inline-flex size-4 text-success motion-safe:animate-[save-check-out_linear_forwards]'}
					style={{ animationDuration: `${SAVED_HOLD_MS}ms` }}>
					{/* One jade ring, once, so the landing reads at a glance. */}
					<span
						aria-hidden={'true'}
						className={'pointer-events-none absolute inset-0 rounded-full bg-success/40 opacity-0 motion-safe:animate-[save-ring_520ms_cubic-bezier(0.16,1,0.3,1)]'} />
					<svg
						aria-hidden={'true'}
						viewBox={'0 0 16 16'}
						fill={'none'}
						className={'relative size-4 motion-safe:animate-[save-check-pop_360ms_cubic-bezier(0.16,1,0.3,1)]'}>
						<path
							d={'M3.5 8.5 6.5 11.5 12.5 4.75'}
							pathLength={1}
							stroke={'currentColor'}
							strokeWidth={2.25}
							strokeLinecap={'round'}
							strokeLinejoin={'round'}
							className={'[stroke-dasharray:1] motion-safe:animate-[save-check-draw_280ms_cubic-bezier(0.16,1,0.3,1)_60ms_both]'} />
					</svg>
				</span>
			)}
			{announce && <SaveAnnouncement status={status} />}
		</span>
	)
}
