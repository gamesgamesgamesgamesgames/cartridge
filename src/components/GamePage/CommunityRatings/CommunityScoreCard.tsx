// Local imports
import { Header } from '@/components/Header/Header'
import { StarRating } from '@/components/ui/star-rating'
import {
	type CommunityScore,
	formatStars,
	parseAverage,
	SOURCE_LABELS,
} from '@/helpers/communityRatings'

type Props = Readonly<{
	community: CommunityScore
}>

function plural(count: number, one: string, many: string) {
	return `${count.toLocaleString()} ${count === 1 ? one : many}`
}

function Row(props: Readonly<{ label: string; average?: string; count: number }>) {
	const { label, average, count } = props
	const value = parseAverage(average)
	if (value == null) return null

	return (
		<div className={'flex items-center justify-between gap-3'}>
			<span className={'text-sm text-muted-foreground'}>{label}</span>
			<span className={'flex items-center gap-2'}>
				<StarRating rating={value} />
				<span className={'w-8 text-right text-sm font-semibold tabular-nums'}>{formatStars(value)}</span>
				<span className={'w-10 text-right text-xs text-muted-foreground tabular-nums'}>{count.toLocaleString()}</span>
			</span>
		</div>
	)
}

export function CommunityScoreCard(props: Props) {
	const { community } = props
	const overall = parseAverage(community.score.average)
	const sources = community.sources.filter((source) => source.count > 0)
	const aspects = community.prompts.filter((prompt) => !prompt.overall && prompt.count > 0)

	return (
		<div className={'rounded-lg border border-border bg-card p-5'}>
			<Header className={'mb-4 text-base md:text-sm'} level={5}>{'Community score'}</Header>

			{overall == null ? (
				<p className={'text-sm text-muted-foreground'}>{'No ratings yet'}</p>
			) : (
				<div className={'flex flex-col gap-5'}>
					<div className={'flex items-end gap-3'}>
						<span className={'text-4xl leading-none font-black text-primary tabular-nums'}>
							{formatStars(overall)}
						</span>
						<div className={'flex flex-col gap-1'}>
							<StarRating rating={overall} size={'md'} />
							<span className={'text-xs text-muted-foreground'}>
								{plural(community.score.count, 'rating', 'ratings')}
							</span>
						</div>
					</div>

					{sources.length > 1 && (
						<div className={'flex flex-col gap-2'}>
							{sources.map((source) => (
								<Row
									key={source.source}
									label={SOURCE_LABELS[source.source] ?? source.source}
									average={source.average}
									count={source.count}
								/>
							))}
						</div>
					)}

					{aspects.length > 0 && (
						<div className={'flex flex-col gap-2 border-t border-border pt-4'}>
							{aspects.map((prompt) => (
								<Row
									key={prompt.uri}
									label={prompt.label}
									average={prompt.average}
									count={prompt.count}
								/>
							))}
						</div>
					)}
				</div>
			)}
		</div>
	)
}
