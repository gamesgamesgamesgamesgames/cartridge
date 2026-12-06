// Module imports
import Image from 'next/image'

// Local imports
import { Header } from '@/components/Header/Header'
import {
	type ExternalReviewsView,
	type MetacriticView,
	type SteamReviewsView,
} from '@/typedefs/ExternalReviews'

const countFormat = new Intl.NumberFormat('en-US')

/**
 * Whether the Metacritic row shows. The Metascore comes from Steam and is shown
 * per Metacritic's mark-usage guidelines (HAP-674): set this to false to hide
 * the row everywhere without touching anything else.
 */
export const METACRITIC_ENABLED = true

function isInt(value: unknown, min: number, max: number): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

/**
 * Metascore badge colours for games, from Metacritic's Marks Usage Guidelines
 * (item 2, "Metascore Specifications"): green for 75–100, yellow for 50–74,
 * red for 0–49. The number is white on all three.
 */
export const METASCORE_COLORS = {
	green: '#66CC33',
	yellow: '#FFCC33',
	red: '#FF0000',
} as const

export type MetascoreBand = keyof typeof METASCORE_COLORS

/** Metacritic's game band for a Metascore. */
export function metascoreBand(score: number): MetascoreBand {
	if (score >= 75) return 'green'
	if (score >= 50) return 'yellow'
	return 'red'
}

/**
 * Metacritic's "circle m" logo, unmodified, from
 * https://www.metacritic.com/a/img/favicon.svg
 */
export const METACRITIC_LOGO_SRC = '/images/metacritic/metacritic-logo.svg'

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
					<div className={'flex items-center justify-between gap-4'}>
						<dt className={'text-muted-foreground'}>{'Metacritic'}</dt>
						<dd>
							{/* Metacritic's guideline layout 5: the Metascore and the logo, without wordmark or review count. */}
							<a
								aria-label={`Metascore ${metacritic.score} on Metacritic`}
								className={'flex items-center gap-1.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'}
								href={metacritic.url}
								rel={'noopener noreferrer'}
								target={'_blank'}>
								<span
									className={'flex size-8 items-center justify-center font-sans text-base font-semibold tabular-nums text-white'}
									data-band={metascoreBand(metacritic.score)}
									data-testid={'metascore-badge'}
									style={{ backgroundColor: METASCORE_COLORS[metascoreBand(metacritic.score)] }}>
									{metacritic.score}
								</span>
								<Image
									alt={''}
									className={'size-8'}
									height={32}
									src={METACRITIC_LOGO_SRC}
									width={32}
								/>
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
