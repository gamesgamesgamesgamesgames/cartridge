// Local imports
import { Header } from '@/components/Header/Header'
import { cn } from '@/lib/utils'
import {
	adjectiveLabel,
	type AdjectiveLean,
	adjectiveLean,
	adjectiveTally,
	type AdjectiveSummary,
	type CommunityAdjectives,
} from '@/helpers/communityRatings'

type Props = Readonly<{
	adjectives: CommunityAdjectives
}>

type Side = AdjectiveSummary['direction']

/**
 * A pill's fill and border by how lopsided its vote is. Only the fill and
 * border change between steps; the text colour is fixed per side and keeps
 * WCAG AA on every fill, in both themes (the lowest is "not" on the strong
 * fill in light mode, about 4.7:1).
 */
const LEAN_STYLES: Record<Side, Record<Exclude<AdjectiveLean, 'tie'>, string>> = {
	is: {
		strong: 'border-primary bg-primary/30 text-foreground',
		clear: 'border-primary/60 bg-primary/15 text-foreground',
		slight: 'border-primary/30 bg-primary/5 text-foreground',
	},
	isNot: {
		strong: 'border-muted-foreground bg-muted-foreground/15 text-muted-foreground',
		clear: 'border-muted-foreground/50 bg-muted-foreground/5 text-muted-foreground',
		slight: 'border-border text-muted-foreground',
	},
}

/** An even split leans neither way: a dashed outline and no fill. */
const TIE_STYLE = 'border-dashed border-muted-foreground/50 text-foreground'

function leanStyle(adjective: AdjectiveSummary): string {
	const lean = adjectiveLean(adjective)
	return lean === 'tie' ? TIE_STYLE : LEAN_STYLES[adjective.direction][lean]
}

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
						data-lean={adjectiveLean(adjective)}
						className={cn('rounded-full border px-2.5 py-0.5 text-sm', leanStyle(adjective))}>
						{adjectiveLabel(adjective)}
						<span className={'sr-only'}>{` (${adjectiveTally(adjective)})`}</span>
					</li>
				))}
			</ul>
		</div>
	)
}
