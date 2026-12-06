'use client'

// Module imports
import { Loader2, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'

// Local imports
import { Button } from '@/components/ui/button'
import { Header } from '@/components/Header/Header'
import { HalfStarInput } from '@/components/GamePage/CommunityRatings/HalfStarInput'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
	buildIsNotSubject,
	cleanAdjective,
	flipDirection,
	getViewerOpinions,
	type IsNotTag,
	pickOwnReview,
	type PromptSummary,
	putIsNotReview,
	putRatings,
	removeTag,
	upsertTag,
	ScopeError,
} from '@/helpers/communityRatings'
import { ADJECTIVE_MAX_CHARS } from '@/constants/COMMUNITY_RATINGS'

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
	const [draft, setDraft] = useState('')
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

	const handleAdd = useCallback((event: FormEvent) => {
		event.preventDefault()
		const adjective = cleanAdjective(draft)
		if (!adjective) return
		setTags((current) => upsertTag(current, adjective, 1))
		setDraft('')
	}, [draft])

	const handleSaveTags = useCallback(async () => {
		setSavingTags(true)
		try {
			const subject = await buildIsNotSubject(game)
			await putIsNotReview(subject, tags)
			setSavedTags(tags)
			onSaved()
		} catch (error) {
			if (error instanceof ScopeError) onScopeError()
			else toast.error('Couldn\'t save. Try again.')
		} finally {
			setSavingTags(false)
		}
	}, [game, onSaved, onScopeError, tags])

	const dirty = !sameTags(tags, savedTags)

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

				{tags.length > 0 && (
					<ul className={'flex flex-wrap gap-1.5'}>
						{tags.map((tag) => (
							<li
								key={tag.adjective.toLowerCase()}
								className={cn(
									'flex items-center rounded-full border text-sm',
									tag.direction < 0
										? 'border-border text-muted-foreground'
										: 'border-primary/40 bg-primary/10',
								)}>
								<button
									type={'button'}
									className={'rounded-l-full py-0.5 pr-1 pl-2.5 hover:underline'}
									aria-label={`${tag.direction < 0 ? 'Is not' : 'Is'} ${tag.adjective}. Switch`}
									onClick={() => setTags((current) => upsertTag(current, tag.adjective, flipDirection(tag.direction)))}>
									{tag.direction < 0 ? `not ${tag.adjective}` : tag.adjective}
								</button>
								<button
									type={'button'}
									className={'rounded-r-full py-1 pr-2 pl-0.5 opacity-60 hover:opacity-100'}
									aria-label={`Remove ${tag.adjective}`}
									onClick={() => setTags((current) => removeTag(current, tag.adjective))}>
									<X aria-hidden={'true'} className={'size-3'} />
								</button>
							</li>
						))}
					</ul>
				)}

				<form className={'flex gap-2'} onSubmit={handleAdd}>
					<Input
						aria-label={'Adjective'}
						className={'h-8 text-sm'}
						maxLength={ADJECTIVE_MAX_CHARS}
						placeholder={'Add an adjective'}
						value={draft}
						onChange={(event) => setDraft(event.target.value)}
					/>
					<Button
						type={'submit'}
						size={'sm'}
						variant={'outline'}
						disabled={!cleanAdjective(draft)}>
						{'Add'}
					</Button>
				</form>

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
