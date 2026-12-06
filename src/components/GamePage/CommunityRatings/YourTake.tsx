'use client'

// Module imports
import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

// Local imports
import { Button } from '@/components/ui/button'
import { Header } from '@/components/Header/Header'
import { HalfStarInput } from '@/components/GamePage/CommunityRatings/HalfStarInput'
import { IsNotSentence } from '@/components/GamePage/CommunityRatings/IsNotSentence'
import { cn } from '@/lib/utils'
import {
	buildIsNotSubject,
	cleanAdjective,
	getViewerOpinions,
	type IsNotTag,
	pickOwnReview,
	type PromptSummary,
	putIsNotReview,
	putRatings,
	renameTag,
	upsertTag,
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

const EMPTY_DRAFT: IsNotTag = { adjective: '', direction: 1 }

/** The tags plus the draft, if the draft is a usable adjective. */
function withDraft(tags: IsNotTag[], draft: IsNotTag) {
	const adjective = cleanAdjective(draft.adjective)
	return adjective ? upsertTag(tags, adjective, draft.direction) : tags
}

function sameTags(a: IsNotTag[], b: IsNotTag[]) {
	return a.length === b.length
		&& a.every((tag, i) => tag.adjective === b[i].adjective && tag.direction === b[i].direction)
}

/** The signed-in viewer's own ratings and is/not adjectives for a game. */
export function YourTake(props: Props) {
	const { game, prompts, onSaved, onScopeError } = props

	const [loaded, setLoaded] = useState(false)
	const [ratings, setRatings] = useState<Record<string, number | null>>({})
	const [savingPrompt, setSavingPrompt] = useState<string | null>(null)

	const [savedTags, setSavedTags] = useState<IsNotTag[]>([])
	const [tags, setTags] = useState<IsNotTag[]>([])
	const [draft, setDraft] = useState<IsNotTag>(EMPTY_DRAFT)
	const [savingTags, setSavingTags] = useState(false)

	useEffect(() => {
		let cancelled = false
		getViewerOpinions(game.uri)
			.then((opinions) => {
				if (cancelled) return
				setRatings(Object.fromEntries(opinions.ratings.map((r) => [r.prompt, r.value])))
				const own = pickOwnReview(opinions.isNotReviews)?.tags ?? []
				setSavedTags(own)
				setTags(own)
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
	}, [game.uri])

	const handleRate = useCallback(async (prompt: string, value: number | null) => {
		const previous = ratings[prompt] ?? null
		setRatings((current) => ({ ...current, [prompt]: value }))
		setSavingPrompt(prompt)
		try {
			await putRatings(game.uri, [{ prompt, value }])
			onSaved()
		} catch (error) {
			setRatings((current) => ({ ...current, [prompt]: previous }))
			if (error instanceof ScopeError) onScopeError()
			else toast.error('Couldn\'t save your rating. Try again.')
		} finally {
			setSavingPrompt(null)
		}
	}, [game.uri, onSaved, onScopeError, ratings])

	const handleCommit = useCallback(() => {
		setTags((current) => withDraft(current, draft))
		setDraft(EMPTY_DRAFT)
	}, [draft])

	const handleSaveTags = useCallback(async () => {
		setSavingTags(true)
		try {
			const next = withDraft(tags, draft)
			const subject = await buildIsNotSubject(game)
			await putIsNotReview(subject, next)
			setTags(next)
			setSavedTags(next)
			setDraft(EMPTY_DRAFT)
			onSaved()
		} catch (error) {
			if (error instanceof ScopeError) onScopeError()
			else toast.error('Couldn\'t save. Try again.')
		} finally {
			setSavingTags(false)
		}
	}, [draft, game, onSaved, onScopeError, tags])

	const dirty = !sameTags(withDraft(tags, draft), savedTags)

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
								{savingPrompt === prompt.uri && (
									<Loader2 aria-hidden={'true'} className={'size-3.5 animate-spin text-muted-foreground'} />
								)}
								<HalfStarInput
									label={prompt.label}
									value={ratings[prompt.uri] ?? null}
									disabled={!loaded || savingPrompt !== null}
									onChange={(value) => handleRate(prompt.uri, value)}
								/>
							</span>
						</div>
					))}
				</div>
			)}

			<div className={'flex flex-col gap-3'}>
				{prompts.length > 0 && (
					<Header className={'text-sm md:text-xs'} level={6}>{'Describe it'}</Header>
				)}

				<IsNotSentence
					name={game.name}
					tags={tags}
					draft={draft}
					disabled={!loaded || savingTags}
					onDirectionChange={(index, direction) => setTags((current) => current.map((tag, i) => (i === index ? { ...tag, direction } : tag)))}
					onRename={(index, adjective) => setTags((current) => renameTag(current, index, adjective))}
					onRemove={(index) => setTags((current) => current.filter((_, i) => i !== index))}
					onDraftChange={setDraft}
					onCommit={handleCommit}
					onSubmit={() => {
						if (dirty) handleSaveTags()
					}}
				/>

				{dirty && (
					<Button
						size={'sm'}
						className={'self-start'}
						disabled={savingTags}
						onClick={handleSaveTags}>
						{savingTags && <Loader2 aria-hidden={'true'} className={'size-3.5 animate-spin'} />}
						{'Save'}
					</Button>
				)}
			</div>
		</div>
	)
}
