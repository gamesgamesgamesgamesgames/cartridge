// Local imports
import { queryAPI } from '@/helpers/API'
import { getClient } from '@/helpers/oauth'
import { store } from '@/store/store'
import { toScopeList } from '@/helpers/grantedScopes'
import {
	ADJECTIVE_MAX_CHARS,
	COMMUNITY_XRPC,
	IS_NOT_LOCALE,
	MAX_ADJECTIVES,
	RATING_MAX,
	RATING_MIN,
} from '@/constants/COMMUNITY_RATINGS'

// ---------------------------------------------------------------------------
// Types (mirror the games.gamesgamesgamesgames.community.* lexicons)
// ---------------------------------------------------------------------------

export type RatingSource = 'cartridge' | 'postgame' | 'popfeed'

export type RatingSummary = {
	count: number
	/** Mean on the 1-10 scale, as text with one decimal place. */
	average?: string
}

export type SourceSummary = RatingSummary & { source: RatingSource }

export type PromptSummary = RatingSummary & {
	uri: string
	key: string
	label: string
	overall: boolean
}

export type CommunityScore = {
	score: RatingSummary
	sources: SourceSummary[]
	prompts: PromptSummary[]
}

export type AdjectiveSummary = {
	adjective: string
	is: number
	isNot: number
	direction: 'is' | 'isNot'
}

export type CommunityAdjectives = {
	adjectives: AdjectiveSummary[]
	reviewers: number
}

export type Direction = -2 | -1 | 0 | 1 | 2

export type IsNotTag = { adjective: string; direction: Direction }

export type ViewerOpinions = {
	ratings: { prompt: string; value: number }[]
	isNotReviews: { uri: string; locale?: string; tags: IsNotTag[] }[]
}

export type IsNotSubject = {
	uri: string
	cid: string
	title: string
	type: string
	identifiers?: { key: string; value: string }[]
}

export const EMPTY_SCORE: CommunityScore = {
	score: { count: 0 },
	sources: [],
	prompts: [],
}

export const EMPTY_ADJECTIVES: CommunityAdjectives = {
	adjectives: [],
	reviewers: 0,
}

export const SOURCE_LABELS: Record<RatingSource, string> = {
	cartridge: 'Cartridge',
	postgame: 'Postgame',
	popfeed: 'Popfeed',
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

/** A 1-10 average as a number, or null when there isn't one. */
export function parseAverage(average?: string): number | null {
	if (average == null) return null
	const value = Number(average)
	return Number.isFinite(value) ? value : null
}

/** A 1-10 value as stars out of five, with one decimal: 7 → "3.5". */
export function formatStars(value: number): string {
	return (Math.round(value * 5) / 10).toFixed(1)
}

/** True for a whole number on the 1-10 scale. */
export function isValidRating(value: unknown): value is number {
	return Number.isInteger(value)
		&& (value as number) >= RATING_MIN
		&& (value as number) <= RATING_MAX
}

/** How an adjective reads in the strip: "cozy" or "not cozy". */
export function adjectiveLabel(adjective: AdjectiveSummary): string {
	return adjective.direction === 'isNot'
		? `not ${adjective.adjective}`
		: adjective.adjective
}

/** "3 say it is, 1 says it isn't" — the tally behind one adjective. */
export function adjectiveTally(adjective: AdjectiveSummary): string {
	const parts: string[] = []
	if (adjective.is > 0) {
		parts.push(`${adjective.is} ${adjective.is === 1 ? 'says' : 'say'} it is`)
	}
	if (adjective.isNot > 0) {
		parts.push(`${adjective.isNot} ${adjective.isNot === 1 ? 'says' : 'say'} it isn't`)
	}
	return parts.join(', ')
}

/**
 * How lopsided an adjective's vote is, in a few steps a pill can show:
 * "tie" when the votes are even, then "slight", "clear" and "strong" as one
 * side pulls ahead. From lean = |is − isNot| / (is + isNot), which runs from
 * 0 (split) to 1 (unanimous): below 1/3 is slight, below 2/3 clear, the rest
 * strong.
 */
export type AdjectiveLean = 'tie' | 'slight' | 'clear' | 'strong'

export function adjectiveLean(adjective: Pick<AdjectiveSummary, 'is' | 'isNot'>): AdjectiveLean {
	const total = adjective.is + adjective.isNot
	const margin = Math.abs(adjective.is - adjective.isNot)
	if (margin === 0) return 'tie'
	// Integer comparisons, so 2–1 sits exactly on the 1/3 line, not beside it.
	if (margin * 3 < total) return 'slight'
	if (margin * 3 < total * 2) return 'clear'
	return 'strong'
}

// ---------------------------------------------------------------------------
// Editing is/not tags
// ---------------------------------------------------------------------------

/** Trim an adjective, or return null when is/not wouldn't accept it. */
export function cleanAdjective(input: string): string | null {
	const adjective = input.trim()
	const length = [...adjective].length
	if (length < 1 || length > ADJECTIVE_MAX_CHARS) return null
	return adjective
}

/**
 * Add an adjective, or change its direction if it's already there. Adjectives
 * compare case-insensitively, as the AppView tallies them.
 */
export function upsertTag(tags: IsNotTag[], adjective: string, direction: Direction): IsNotTag[] {
	const key = adjective.toLowerCase()
	const index = tags.findIndex((tag) => tag.adjective.toLowerCase() === key)
	if (index === -1) {
		if (tags.length >= MAX_ADJECTIVES) return tags
		return [...tags, { adjective, direction }]
	}
	return tags.map((tag, i) => (i === index ? { ...tag, direction } : tag))
}

/**
 * The modifier before each adjective in the is/not sentence, strongest first.
 * Direction 1 has no word: "Celeste is cozy". `option` is what the select's
 * list shows.
 */
export const DIRECTIONS: readonly { value: Direction; modifier: string; option: string }[] = [
	{ value: 2, modifier: 'really', option: 'really' },
	{ value: 1, modifier: '', option: '(none)' },
	{ value: 0, modifier: 'maybe', option: 'maybe' },
	{ value: -1, modifier: 'not', option: 'not' },
	{ value: -2, modifier: 'really not', option: 'really not' },
]

export function directionModifier(direction: Direction): string {
	return DIRECTIONS.find((d) => d.value === direction)?.modifier ?? ''
}

/**
 * What goes before item `index` of `count` in "is a, b, and c": nothing for
 * the first, " and " between exactly two, ", " then ", and " for three or more.
 */
export function listJoiner(index: number, count: number): string {
	if (index === 0) return ''
	if (count === 2) return ' and '
	return index === count - 1 ? ', and ' : ', '
}

const EMPTY_SLOT: IsNotTag = { adjective: '', direction: 1 }

/**
 * The is/not sentence's slots: whatever the viewer has typed, then
 * exactly one empty slot. Typing into the empty slot grows a new one after
 * it; emptying the last filled slot makes it the empty one again.
 */
export function withTrailingSlot(slots: IsNotTag[]): IsNotTag[] {
	let end = slots.length
	while (end > 0 && slots[end - 1].adjective.trim() === '') end -= 1
	// Keep the first empty slot (and the direction already picked for it).
	return [...slots.slice(0, end), slots[end] ?? EMPTY_SLOT]
}

/** Drop empty slots that aren't the trailing one, e.g. after leaving one. */
export function dropEmptySlots(slots: IsNotTag[]): IsNotTag[] {
	return withTrailingSlot(slots.filter((slot, i) => slot.adjective.trim() !== '' || i === slots.length - 1))
}

/** The tags to save: filled slots only, cleaned and de-duplicated. */
export function slotsToTags(slots: IsNotTag[]): IsNotTag[] {
	return slots.reduce<IsNotTag[]>((tags, slot) => {
		const adjective = cleanAdjective(slot.adjective)
		return adjective ? upsertTag(tags, adjective, slot.direction) : tags
	}, [])
}

/** The viewer's review in Cartridge's locale, or one without a locale. */
export function pickOwnReview(reviews: ViewerOpinions['isNotReviews']) {
	return reviews.find((review) => review.locale === IS_NOT_LOCALE)
		?? reviews.find((review) => !review.locale)
		?? null
}

/**
 * Build the is/not subject for a game with is/not's own lens, so the record
 * matches what is/not would write. The wasm loads only when someone saves.
 */
export async function buildIsNotSubject(
	game: { uri: string; name: string; externalIds?: unknown },
	cid = '',
	wasm?: BufferSource,
): Promise<IsNotSubject> {
	const { loadLenses } = await import('@is-not/lenses')
	const lenses = await loadLenses(wasm)
	const resolution = lenses.resolveSubject({
		uri: game.uri,
		cid,
		record: {
			$type: 'games.gamesgamesgamesgames.game',
			name: game.name,
			externalIds: game.externalIds,
		},
	})

	if ('error' in resolution) {
		throw new Error(resolution.error)
	}

	return resolution.subject
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export async function getCommunityScore(uri: string): Promise<CommunityScore> {
	const params = new URLSearchParams({ uri })
	const resp = await queryAPI(`/xrpc/${COMMUNITY_XRPC.getScore}?${params}`).catch(() => null)
	if (!resp?.ok) return EMPTY_SCORE
	return resp.json()
}

export async function getCommunityAdjectives(uri: string, limit = 12): Promise<CommunityAdjectives> {
	const params = new URLSearchParams({ uri, limit: String(limit) })
	const resp = await queryAPI(`/xrpc/${COMMUNITY_XRPC.getAdjectives}?${params}`).catch(() => null)
	if (!resp?.ok) return EMPTY_ADJECTIVES
	return resp.json()
}

export async function getViewerOpinions(uri: string): Promise<ViewerOpinions> {
	const params = new URLSearchParams({ uri })
	const resp = await queryAPI(`/xrpc/${COMMUNITY_XRPC.getViewerOpinions}?${params}`, {
		isAuthenticated: true,
	})
	if (!resp.ok) {
		throw new Error(`getViewerOpinions failed (${resp.status})`)
	}
	return resp.json()
}

/** A write the session wasn't allowed to make. */
export class ScopeError extends Error {
	constructor(message: string) {
		super(message)
		this.name = 'ScopeError'
	}
}

/**
 * True when a failed write looks like a missing scope rather than bad input.
 * The new procedures sit in G5 permission sets, which a grant only picks up at
 * its next token refresh, so a write can be refused for a while after deploy.
 */
export function isScopeFailure(status: number, body: string): boolean {
	return status === 401 || status === 403 || /scope/iu.test(body) || isWrappedPdsRefusal(body)
}

/**
 * HappyView reports a PDS refusal inside a script as a 500 `script_error`, and
 * may drop the PDS's body ("PDS createRecord failed: PDS error: 403
 * Forbidden"). Treat a wrapped 401 or 403 as a scope failure too.
 */
function isWrappedPdsRefusal(body: string): boolean {
	try {
		const parsed: unknown = JSON.parse(body)
		if (!parsed || typeof parsed !== 'object') return false
		const { error, message } = parsed as { error?: unknown, message?: unknown }
		return error === 'script_error'
			&& typeof message === 'string'
			&& /\bPDS\b[^\n]*\b40[13]\b/u.test(message)
	} catch {
		return false
	}
}

/**
 * Ask HappyView for the session's current scopes (it refreshes the grant on
 * its side) and keep the store in step. Never throws.
 */
export async function refreshGrantedScopes(): Promise<void> {
	const did = store.state.authDid
	if (!did) return
	try {
		const { scopes } = await getClient().getSession(did)
		store.set(() => ({ authScopes: toScopeList(scopes) }))
	} catch {
		// Keep the scopes we had; the retry will tell us if they're enough.
	}
}

/**
 * POST a community write; on a scope failure, refresh once and retry.
 *
 * `signal` cancels the write only where cancelling is safe: before a request
 * goes out. A request already on the wire is never aborted, because aborting
 * the fetch wouldn't stop the server applying it. Callers that need the
 * newest value to win (see useLatestSave) rely on that: when this resolves or
 * rejects, nothing it sent is still in flight.
 */
async function postWrite(method: string, body: unknown, signal?: AbortSignal): Promise<void> {
	const send = () => {
		signal?.throwIfAborted()
		return queryAPI(`/xrpc/${method}`, {
			isAuthenticated: true,
			method: 'POST',
			body: JSON.stringify(body),
		})
	}

	let resp = await send()
	if (resp.ok) return

	let text = await resp.text()
	if (isScopeFailure(resp.status, text)) {
		await refreshGrantedScopes()
		resp = await send()
		if (resp.ok) return
		text = await resp.text()
		if (isScopeFailure(resp.status, text)) {
			throw new ScopeError(`${method} refused (${resp.status}): ${text}`)
		}
	}

	throw new Error(`${method} failed (${resp.status}): ${text}`)
}

/** Set one or more ratings. A null value removes that prompt's rating. */
export async function putRatings(
	subject: string,
	ratings: { prompt: string; value: number | null }[],
	signal?: AbortSignal,
): Promise<void> {
	await postWrite(COMMUNITY_XRPC.putRatings, {
		subject,
		ratings: ratings.map(({ prompt, value }) => (value == null ? { prompt } : { prompt, value })),
	}, signal)
}

/** Save the viewer's is/not review. An empty tag list deletes it. */
export async function putIsNotReview(
	subject: IsNotSubject,
	tags: IsNotTag[],
	signal?: AbortSignal,
): Promise<void> {
	await postWrite(COMMUNITY_XRPC.putIsNotReview, { subject, tags, locale: IS_NOT_LOCALE }, signal)
}

