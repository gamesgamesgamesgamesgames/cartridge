// Local imports
import { Header } from '@/components/Header/Header'
import { cn } from '@/lib/utils'
import {
	adjectiveLabel,
	adjectiveTally,
	type CommunityAdjectives,
} from '@/helpers/communityRatings'

type Props = Readonly<{
	adjectives: CommunityAdjectives
}>

/** The "people say it's…" strip: the most used is/not adjectives. */
export function PeopleSay(props: Props) {
	const { adjectives } = props
	if (adjectives.adjectives.length === 0) return null

	return (
		<div>
			<Header className={'mb-3 text-base md:text-sm'} level={5}>{'People say it\'s'}</Header>
			<ul className={'flex flex-wrap gap-1.5'}>
				{adjectives.adjectives.map((adjective) => (
					<li
						key={adjective.adjective.toLowerCase()}
						title={adjectiveTally(adjective)}
						className={cn(
							'rounded-full border px-2.5 py-0.5 text-sm',
							adjective.direction === 'isNot'
								? 'border-border text-muted-foreground'
								: 'border-primary/40 bg-primary/10 text-foreground',
						)}>
						{adjectiveLabel(adjective)}
						<span className={'sr-only'}>{` (${adjectiveTally(adjective)})`}</span>
					</li>
				))}
			</ul>
		</div>
	)
}
