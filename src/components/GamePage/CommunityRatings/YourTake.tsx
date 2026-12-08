'use client'

// Module imports
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

// Local imports
import { Button } from '@/components/ui/button'
import { Header } from '@/components/Header/Header'
import { HalfStarInput } from '@/components/GamePage/CommunityRatings/HalfStarInput'
import { IsNotSentence } from '@/components/GamePage/CommunityRatings/IsNotSentence'
import { SaveAnnouncement, SaveIndicator } from '@/components/GamePage/CommunityRatings/SaveIndicator'
import { cn } from '@/lib/utils'
import { useLatestSave } from '@/hooks/use-latest-save'
import {
	buildIsNotSubject,
	getViewerOpinions,
	type IsNotTag,
	pickOwnReview,
	type PromptSummary,
	putIsNotReview,
	putRatings,
	slotsToTags,
	withTrailingSlot,
	ScopeError,
} from '@/helpers/communityRatings'

export type YourTakeGame = Readonly<{
	uri: string
	name: string
	externalIds?: unknown
}>

type Props = Readonly<{
	game: YourTakeGame
	prompts: PromptSummary[]
	onSaved: () => void
	/** A write was refused on scope even after a refresh and retry. */
	onScopeError: () => void
}>

/** The is/not review's key in the tags save queue; it has one record per game. */
const IS_NOT_KEY = 'isnot'

/** How long the saved-ink sweep stays mounted: its 900ms plus the stagger (at most 720ms). */
const INK_MS = 1800

function sameTags(a: IsNotTag[], b: IsNotTag[]) {
	return a.length === b.length
		&& a.every((tag, i) => tag.adjective === b[i].adjective && tag.direction === b[i].direction)
}

/** The signed-in viewer's own ratings and is/not adjectives for a game. */
export function YourTake(props: Props) {
	const { game, prompts, onSaved, onScopeError } = props

	const [loaded, setLoaded] = useState(false)
	const [ratings, setRatings] = useState<Record<string, number | null>>({})

	const [savedTags, setSavedTags] = useState<IsNotTag[]>([])
	const [slots, setSlots] = useState<IsNotTag[]>(() => withTrailingSlot([]))
	const [submittedTags, setSubmittedTags] = useState<IsNotTag[] | null>(null)
	// Saves that landed, so the sentence can ink its words once per save. The
	// ink shows only briefly, so words typed later don't replay it.
	const [ink, setInk] = useState({ count: 0, on: false })
	useEffect(() => {
		if (!ink.on) return
		const timer = window.setTimeout(() => setInk((current) => ({ ...current, on: false })), INK_MS)
		return () => window.clearTimeout(timer)
	}, [ink])

	const reportError = useCallback((error: unknown, message: string, retry: () => void) => {
		if (error instanceof ScopeError) {
			onScopeError()
			return
		}
		toast.error(message, { action: { label: 'Retry', onClick: retry } })
	}, [onScopeError])

	// One write in flight per prompt; the newest click always lands last. See
	// useLatestSave for why superseded writes are queued, not raced.
	const ratingSave = useLatestSave<number | null>(
		(prompt, value, signal) => putRatings(game.uri, [{ prompt, value }], signal),
		{
			onSaved: () => onSaved(),
			onError: (prompt, error, failed, confirmed) => {
				setRatings((current) => ({ ...current, [prompt]: confirmed ?? null }))
				reportError(error, 'Couldn\'t save your rating.', () => {
					setRatings((current) => ({ ...current, [prompt]: failed }))
					ratingSave.submit(prompt, failed)
				})
			},
		},
	)

	const tagSave = useLatestSave<IsNotTag[]>(
		async (_key, tags, signal) => {
			const subject = await buildIsNotSubject(game)
			await putIsNotReview(subject, tags, signal)
		},
		{
			onSaved: (_key, tags) => {
				setSavedTags(tags)
				setInk((current) => ({ count: current.count + 1, on: true }))
				// Tidy the slots only if nothing was typed since this save.
				setSlots((current) => (sameTags(slotsToTags(current), tags) ? withTrailingSlot(tags) : current))
				onSaved()
			},
			// The edits stay in the fields, so the Submit button stays too.
			onError: (_key, error, failed) => {
				reportError(error, 'Couldn\'t save your description.', () => tagSave.submit(IS_NOT_KEY, failed))
			},
		},
	)
	const { seed: seedRating } = ratingSave
	const { seed: seedTags } = tagSave

	useEffect(() => {
		let cancelled = false
		getViewerOpinions(game.uri)
			.then((opinions) => {
				if (cancelled) return
				setRatings(Object.fromEntries(opinions.ratings.map((r) => [r.prompt, r.value])))
				opinions.ratings.forEach((r) => seedRating(r.prompt, r.value))
				const own = pickOwnReview(opinions.isNotReviews)?.tags ?? []
				seedTags(IS_NOT_KEY, own)
				setSavedTags(own)
				setSlots(withTrailingSlot(own))
			})
			.catch(() => {
				// Nothing to prefill; the form still works.
			})
			.finally(() => {
				if (!cancelled) setLoaded(true)
			})
		return () => {
			cancelled = true
		}
	}, [game.uri, seedRating, seedTags])

	const submitRating = ratingSave.submit
	const handleRate = useCallback((prompt: string, value: number | null) => {
		setRatings((current) => ({ ...current, [prompt]: value }))
		submitRating(prompt, value)
	}, [submitRating])

	const submitTags = tagSave.submit
	const handleSaveTags = useCallback(() => {
		const next = slotsToTags(slots)
		setSubmittedTags(next)
		submitTags(IS_NOT_KEY, next)
	}, [slots, submitTags])

	const tagStatus = tagSave.status[IS_NOT_KEY] ?? 'idle'
	const currentTags = slotsToTags(slots)
	// Already on its way: no second Submit for the same words.
	const submitting = tagStatus === 'saving' && submittedTags !== null && sameTags(currentTags, submittedTags)
	const dirty = !sameTags(currentTags, savedTags) && !submitting

	return (
		<div className={'flex flex-col gap-5'}>
			{prompts.length > 0 && (
				<div className={'flex flex-col gap-2.5'}>
					{prompts.map((prompt) => (
						<div key={prompt.uri} className={'flex items-center justify-between gap-3'}>
							<span className={cn('text-sm', prompt.overall ? 'font-semibold' : 'text-muted-foreground')}>
								{prompt.label}
							</span>
							<span className={'flex items-center gap-1.5'}>
								<HalfStarInput
									label={prompt.label}
									value={ratings[prompt.uri] ?? null}
									disabled={!loaded}
									onChange={(value) => handleRate(prompt.uri, value)}
								/>
								<SaveIndicator status={ratingSave.status[prompt.uri] ?? 'idle'} />
							</span>
						</div>
					))}
				</div>
			)}

			<div className={'flex flex-col gap-3'}>
				{prompts.length > 0 && (
					<Header className={'text-sm md:text-xs'} level={6}>{'How would you describe this game?'}</Header>
				)}

				<IsNotSentence
					name={game.name}
					slots={slots}
					disabled={!loaded}
					onChange={setSlots}
					saveCount={ink.on ? ink.count : 0}
					onSubmit={() => {
						if (dirty) handleSaveTags()
					}}
				/>

				{(dirty || tagStatus !== 'idle') && (
					<div className={'flex items-center justify-end gap-2'}>
						{dirty && (
							<Button size={'sm'} onClick={handleSaveTags}>
								{'Submit'}
							</Button>
						)}
						<SaveIndicator status={tagStatus} announce={false} />
					</div>
				)}
				<SaveAnnouncement status={tagStatus} />
			</div>
		</div>
	)
}
