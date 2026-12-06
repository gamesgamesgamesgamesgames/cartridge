// Local imports
import { Header } from '@/components/Header/Header'
import {
	type ExternalReviewsView,
	type MetacriticView,
	type SteamReviewsView,
} from '@/typedefs/ExternalReviews'

const countFormat = new Intl.NumberFormat('en-US')

/**
 * Whether the Metacritic row shows. The Metascore comes from Steam, and
 * Metacritic's own terms are still under review (HAP-674): set this to false
 * to hide the row everywhere without touching anything else.
 */
export const METACRITIC_ENABLED = true

function isInt(value: unknown, min: number, max: number): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

/** A Metacritic score worth showing, or null. Links only ever go to metacritic.com. */
export function usableMetacritic(
	metacritic?: MetacriticView,
	enabled: boolean = METACRITIC_ENABLED,
): MetacriticView | null {
	if (!enabled) return null
	if (!metacritic || !isInt(metacritic.score, 1, 100)) return null
	try {
		const url = new URL(metacritic.url)
		if (url.protocol !== 'https:') return null
		if (url.hostname !== 'www.metacritic.com' && url.hostname !== 'metacritic.com') return null
	} catch {
		return null
	}
	return metacritic
}

/** A Steam review summary worth showing, or null. */
export function usableSteamReviews(steam?: SteamReviewsView): SteamReviewsView | null {
	if (!steam) return null
	if (typeof steam.scoreLabel !== 'string' || steam.scoreLabel.trim() === '') return null
	if (!isInt(steam.count, 1, Number.MAX_SAFE_INTEGER)) return null
	if (!isInt(steam.percentPositive, 0, 100)) return null
	if (typeof steam.steamId !== 'string' || !/^\d+$/.test(steam.steamId)) return null
	return steam
}

/** "98% of 393,800 reviews" */
export function formatSteamCounts(steam: Pick<SteamReviewsView, 'count' | 'percentPositive'>): string {
	const noun = steam.count === 1 ? 'review' : 'reviews'
	return `${steam.percentPositive}% of ${countFormat.format(steam.count)} ${noun}`
}

export function hasExternalScores(externalReviews?: ExternalReviewsView): boolean {
	return Boolean(usableMetacritic(externalReviews?.metacritic) || usableSteamReviews(externalReviews?.steam))
}

type Props = Readonly<{
	externalReviews?: ExternalReviewsView
}>

export function ExternalScores(props: Props) {
	const metacritic = usableMetacritic(props.externalReviews?.metacritic)
	const steam = usableSteamReviews(props.externalReviews?.steam)

	if (!metacritic && !steam) return null

	return (
		<div>
			<Header className={'mb-3 text-base md:text-sm'} level={5}>{'Scores'}</Header>
			<dl className={'flex flex-col gap-2 text-sm'}>
				{metacritic && (
					<div className={'flex items-baseline justify-between gap-4'}>
						<dt className={'text-muted-foreground'}>{'Metacritic'}</dt>
						<dd>
							<a
								aria-label={`Metascore ${metacritic.score} on Metacritic`}
								className={'font-semibold text-primary hover:underline'}
								href={metacritic.url}
								rel={'noopener noreferrer'}
								target={'_blank'}>
								{metacritic.score}
							</a>
						</dd>
					</div>
				)}
				{steam && (
					<div className={'flex items-baseline justify-between gap-4'}>
						<dt className={'text-muted-foreground'}>{'Steam'}</dt>
						<dd className={'text-right'}>
							<a
								className={'font-semibold text-primary hover:underline'}
								href={`https://store.steampowered.com/app/${steam.steamId}/`}
								rel={'noopener noreferrer'}
								target={'_blank'}>
								{steam.scoreLabel}
							</a>
							<span className={'block text-xs text-muted-foreground'}>{formatSteamCounts(steam)}</span>
						</dd>
					</div>
				)}
			</dl>
		</div>
	)
}
