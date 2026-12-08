// Module imports
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Local imports
const queryAPI = vi.fn()
vi.mock('@/helpers/API', () => ({ queryAPI: (...args: unknown[]) => queryAPI(...args) }))
const getSession = vi.fn()
vi.mock('@/helpers/oauth', () => ({ getClient: () => ({ getSession }) }))

import { store } from '@/store/store'
import {
	adjectiveLabel,
	adjectiveLean,
	adjectiveTally,
	buildIsNotSubject,
	cleanAdjective,
	EMPTY_SCORE,
	DIRECTIONS,
	listJoiner,
	formatStars,
	getCommunityScore,
	isScopeFailure,
	isValidRating,
	parseAverage,
	pickOwnReview,
	putIsNotReview,
	putRatings,
	dropEmptySlots,
	slotsToTags,
	withTrailingSlot,
	ScopeError,
	upsertTag,
} from '@/helpers/communityRatings'

afterEach(() => {
	queryAPI.mockReset()
	getSession.mockReset()
	store.set(() => ({ authDid: null, authScopes: [] }))
})

function jsonResponse(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), { status })
}

describe('score normalisation for display', () => {
	it('shows a 1-10 value as stars out of five', () => {
		expect(formatStars(1)).toBe('0.5')
		expect(formatStars(7)).toBe('3.5')
		expect(formatStars(10)).toBe('5.0')
		// Averages aren't whole: 7.7 on the 1-10 scale is 3.85 stars.
		expect(formatStars(7.7)).toBe('3.9')
	})

	it('reads the AppView\'s text averages', () => {
		expect(parseAverage('7.7')).toBe(7.7)
		expect(parseAverage(undefined)).toBeNull()
		expect(parseAverage('n/a')).toBeNull()
	})

	it('accepts only whole numbers on the scale', () => {
		expect(isValidRating(1)).toBe(true)
		expect(isValidRating(10)).toBe(true)
		expect(isValidRating(0)).toBe(false)
		expect(isValidRating(11)).toBe(false)
		expect(isValidRating(6.5)).toBe(false)
		expect(isValidRating('7')).toBe(false)
	})
})

describe('is/not adjectives', () => {
	it('labels the strip by the direction most people lean', () => {
		expect(adjectiveLabel({ adjective: 'cozy', is: 3, isNot: 1, direction: 'is' })).toBe('cozy')
		expect(adjectiveLabel({ adjective: 'short', is: 0, isNot: 2, direction: 'isNot' })).toBe('not short')
	})

	it('spells out the tally', () => {
		expect(adjectiveTally({ adjective: 'cozy', is: 3, isNot: 1, direction: 'is' }))
			.toBe('3 say it is, 1 says it isn\'t')
		expect(adjectiveTally({ adjective: 'cozy', is: 1, isNot: 0, direction: 'is' }))
			.toBe('1 says it is')
	})

	it('trims adjectives and enforces is/not\'s 16-character limit', () => {
		expect(cleanAdjective('  cozy ')).toBe('cozy')
		expect(cleanAdjective('')).toBeNull()
		expect(cleanAdjective('   ')).toBeNull()
		expect(cleanAdjective('a'.repeat(16))).toBe('a'.repeat(16))
		expect(cleanAdjective('a'.repeat(17))).toBeNull()
		// Characters, not UTF-16 units.
		expect(cleanAdjective('🎮'.repeat(16))).toBe('🎮'.repeat(16))
	})

	it('adds a new adjective or changes an existing one, ignoring case', () => {
		const tags = upsertTag([], 'Cozy', 1)
		expect(tags).toEqual([{ adjective: 'Cozy', direction: 1 }])
		expect(upsertTag(tags, 'cozy', -1)).toEqual([{ adjective: 'Cozy', direction: -1 }])
	})

	it('maps the sentence\'s modifiers to is/not directions', () => {
		expect(DIRECTIONS.map((d) => [d.modifier, d.value])).toEqual([
			['really', 2],
			['', 1],
			['maybe', 0],
			['not', -1],
			['really not', -2],
		])
	})

	it('joins items as an English list with an Oxford comma', () => {
		const join = (count: number) => Array.from({ length: count }, (_, i) => listJoiner(i, count) + `x${i}`).join('')
		expect(join(1)).toBe('x0')
		expect(join(2)).toBe('x0 and x1')
		expect(join(3)).toBe('x0, x1, and x2')
		expect(join(4)).toBe('x0, x1, x2, and x3')
	})

	it('keeps exactly one empty slot at the end of the sentence', () => {
		const empty = { adjective: '', direction: 1 as const }
		expect(withTrailingSlot([])).toEqual([empty])
		// The first character grows a new empty slot.
		expect(withTrailingSlot([{ adjective: 'c', direction: 1 }])).toEqual([{ adjective: 'c', direction: 1 }, empty])
		// Emptying the last filled slot makes it the empty one again.
		expect(withTrailingSlot([{ adjective: 'cozy', direction: 1 }, { adjective: '', direction: -1 }, empty]))
			.toEqual([{ adjective: 'cozy', direction: 1 }, { adjective: '', direction: -1 }])
		expect(dropEmptySlots([{ adjective: '', direction: 2 }, { adjective: 'cozy', direction: 1 }, empty]))
			.toEqual([{ adjective: 'cozy', direction: 1 }, empty])
	})

	it('saves only filled slots, cleaned and de-duplicated', () => {
		expect(slotsToTags([
			{ adjective: ' cozy ', direction: 1 },
			{ adjective: '', direction: 2 },
			{ adjective: 'COZY', direction: -1 },
			{ adjective: 'long', direction: -1 },
			{ adjective: '', direction: 1 },
		])).toEqual([{ adjective: 'cozy', direction: -1 }, { adjective: 'long', direction: -1 }])
	})

	it('edits the English review, or one without a locale', () => {
		const en = { uri: 'at://x/at.isnot.review/en', locale: 'en', tags: [] }
		const none = { uri: 'at://x/at.isnot.review/none', tags: [] }
		const de = { uri: 'at://x/at.isnot.review/de', locale: 'de', tags: [] }
		expect(pickOwnReview([de, none, en])).toBe(en)
		expect(pickOwnReview([de, none])).toBe(none)
		expect(pickOwnReview([de])).toBeNull()
	})

	it('builds the subject with is/not\'s own lens', async () => {
		const require = createRequire(import.meta.url)
		const wasm = await readFile(require.resolve('@is-not/lenses/isnot_lenses.wasm'))
		const subject = await buildIsNotSubject(
			{
				uri: 'at://did:plc:pentaract/games.gamesgamesgamesgames.game/3abc',
				name: 'Celeste',
				externalIds: { igdb: '26226', steam: '504230' },
			},
			'',
			wasm,
		)

		expect(subject.uri).toBe('at://did:plc:pentaract/games.gamesgamesgamesgames.game/3abc')
		expect(subject.title).toBe('Celeste')
		expect(subject.type).toBe('video-game')
		expect(subject.identifiers).toEqual(expect.arrayContaining([{ key: 'igdb', value: '26226' }]))
	})
})

describe('adjectiveLean', () => {
	it.each([
		// [is, isNot, step]
		[1, 1, 'tie'],
		[4, 4, 'tie'],
		// Close: lean below 1/3.
		[5, 4, 'slight'],
		[4, 5, 'slight'],
		[11, 9, 'slight'],
		[9, 11, 'slight'],
		// Clear: 1/3 up to 2/3. 2–1 is exactly 1/3.
		[2, 1, 'clear'],
		[1, 2, 'clear'],
		[3, 1, 'clear'],
		[1, 3, 'clear'],
		// Strong: 2/3 and up. 5–1 is exactly 2/3.
		[5, 1, 'strong'],
		[1, 5, 'strong'],
		[9, 1, 'strong'],
		// Unanimous, either way.
		[1, 0, 'strong'],
		[0, 1, 'strong'],
		[12, 0, 'strong'],
		[0, 12, 'strong'],
	] as const)('%i is, %i isn\'t: %s', (is, isNot, step) => {
		expect(adjectiveLean({ is, isNot })).toBe(step)
	})
})

describe('API calls', () => {
	it('falls back to an empty score when the AppView fails', async () => {
		queryAPI.mockResolvedValue(new Response('nope', { status: 500 }))
		await expect(getCommunityScore('at://x/games.gamesgamesgamesgames.game/1')).resolves.toEqual(EMPTY_SCORE)
	})

	it('sends a removal as a prompt without a value', async () => {
		queryAPI.mockResolvedValue(jsonResponse({ ratings: [] }))
		await putRatings('at://x/games.gamesgamesgamesgames.game/1', [
			{ prompt: 'at://c/community.lexicon.rating.prompt/a', value: 7 },
			{ prompt: 'at://c/community.lexicon.rating.prompt/b', value: null },
		])

		const [path, options] = queryAPI.mock.calls[0]
		expect(path).toBe('/xrpc/games.gamesgamesgamesgames.community.putRatings')
		expect(options).toMatchObject({ isAuthenticated: true, method: 'POST' })
		expect(JSON.parse(options.body)).toEqual({
			subject: 'at://x/games.gamesgamesgamesgames.game/1',
			ratings: [
				{ prompt: 'at://c/community.lexicon.rating.prompt/a', value: 7 },
				{ prompt: 'at://c/community.lexicon.rating.prompt/b' },
			],
		})
	})

	it('writes is/not reviews in English', async () => {
		queryAPI.mockResolvedValue(jsonResponse({ action: 'created' }))
		await putIsNotReview(
			{ uri: 'at://x/games.gamesgamesgamesgames.game/1', cid: '', title: 'Celeste', type: 'video-game' },
			[{ adjective: 'cozy', direction: 1 }],
		)
		expect(JSON.parse(queryAPI.mock.calls[0][1].body).locale).toBe('en')
	})

	it('surfaces a failed write', async () => {
		queryAPI.mockResolvedValue(new Response('bad', { status: 400 }))
		await expect(putRatings('at://x/games.gamesgamesgamesgames.game/1', [])).rejects.toThrow('putRatings failed (400)')
	})

	it('refreshes the grant and retries once when a write is refused on scope', async () => {
		store.set(() => ({ authDid: 'did:plc:me', authScopes: [] }))
		getSession.mockResolvedValue({ did: 'did:plc:me', scopes: 'atproto repo:community.lexicon.rating.rate' })
		queryAPI
			.mockResolvedValueOnce(new Response('{"error":"InsufficientScope"}', { status: 403 }))
			.mockResolvedValueOnce(jsonResponse({ ratings: [] }))

		await putRatings('at://x/games.gamesgamesgamesgames.game/1', [{ prompt: 'at://c/p/a', value: 7 }])

		expect(getSession).toHaveBeenCalledWith('did:plc:me')
		expect(queryAPI).toHaveBeenCalledTimes(2)
		expect(store.state.authScopes).toContain('repo:community.lexicon.rating.rate')
	})

	it('skips the scope retry once a newer value has superseded the write', async () => {
		store.set(() => ({ authDid: 'did:plc:me', authScopes: [] }))
		const controller = new AbortController()
		getSession.mockImplementation(async () => {
			// The user picks another value while the grant refreshes.
			controller.abort()
			return { did: 'did:plc:me', scopes: 'atproto' }
		})
		queryAPI.mockResolvedValue(new Response('{"error":"InsufficientScope"}', { status: 403 }))

		const error = await putRatings(
			'at://x/games.gamesgamesgamesgames.game/1',
			[{ prompt: 'at://c/p/a', value: 7 }],
			controller.signal,
		).catch((e: unknown) => e)

		expect(queryAPI).toHaveBeenCalledTimes(1)
		expect(error).toBeInstanceOf(DOMException)
		expect((error as DOMException).name).toBe('AbortError')
	})

	it('never aborts a request already on the wire', async () => {
		const controller = new AbortController()
		queryAPI.mockImplementation(async () => {
			controller.abort()
			return jsonResponse({ ratings: [] })
		})

		await putRatings('at://x/games.gamesgamesgamesgames.game/1', [{ prompt: 'at://c/p/a', value: 7 }], controller.signal)

		expect(queryAPI.mock.calls[0][1]).not.toHaveProperty('signal')
	})

	it('gives up after one retry with a scope error', async () => {
		store.set(() => ({ authDid: 'did:plc:me', authScopes: [] }))
		getSession.mockRejectedValue(new Error('offline'))
		queryAPI.mockImplementation(async () => new Response('missing scope repo:at.isnot.review', { status: 500 }))

		const error = await putIsNotReview(
			{ uri: 'at://x/games.gamesgamesgamesgames.game/1', cid: '', title: 'Celeste', type: 'video-game' },
			[{ adjective: 'cozy', direction: 1 }],
		).catch((e: unknown) => e)

		expect(error).toBeInstanceOf(ScopeError)
		expect(queryAPI).toHaveBeenCalledTimes(2)
	})

	it('does not retry ordinary failures', async () => {
		queryAPI.mockResolvedValue(new Response('value must be a whole number', { status: 400 }))
		const error = await putRatings('at://x/games.gamesgamesgamesgames.game/1', []).catch((e: unknown) => e)
		expect(queryAPI).toHaveBeenCalledTimes(1)
		expect(error).not.toBeInstanceOf(ScopeError)
	})
})

describe('isScopeFailure', () => {
	// HappyView wraps a script's failure in a 500 script_error.
	const wrapped = (message: string) => JSON.stringify({
		error: 'script_error',
		errorType: 'runtime',
		message,
		method: 'games.gamesgamesgamesgames.community.putRatings',
		line: null,
	})

	// Verbatim from Trezy's failed rating on production (Dec 6).
	const PRODUCTION_BODY = JSON.stringify({
		error: 'script_error',
		errorType: 'runtime',
		line: null,
		message: 'runtime error: PDS createRecord returned 403 Forbidden: {"error":"InsufficientScope","message":"Insufficient scope: requires repo:community.lexicon.rating.rate?action=create"}\nstack traceback:\n\t[C]: in local \'poll\'\n\t[string "?"]:28: in method \'save\'\n\tsrc/lua/execute.rs:497:543: in function \'handle\'\n',
		method: 'games.gamesgamesgamesgames.community.putRatings',
	})

	it('matches the production body', () => {
		expect(isScopeFailure(500, PRODUCTION_BODY)).toBe(true)
	})

	it('refreshes the grant, retries once and raises ScopeError for the production body', async () => {
		store.set(() => ({ authDid: 'did:plc:me', authScopes: [] }))
		getSession.mockResolvedValue({ did: 'did:plc:me', scopes: 'atproto repo:games.gamesgamesgamesgames.feed.list' })
		queryAPI.mockImplementation(async () => new Response(PRODUCTION_BODY, { status: 500 }))

		const error = await putRatings('at://x/games.gamesgamesgamesgames.game/1', [{ prompt: 'at://c/p/a', value: 7 }])
			.catch((e: unknown) => e)

		expect(getSession).toHaveBeenCalledWith('did:plc:me')
		expect(queryAPI).toHaveBeenCalledTimes(2)
		expect(error).toBeInstanceOf(ScopeError)
	})

	it('matches a script_error whose PDS 403 lost its body', () => {
		// HappyView's pds_error can format the failure without the PDS body (HAP-677).
		expect(isScopeFailure(500, wrapped('PDS createRecord failed: PDS error: 403 Forbidden'))).toBe(true)
		expect(isScopeFailure(500, wrapped('PDS putRecord failed: PDS error: 401 Unauthorized'))).toBe(true)
	})

	it('retries and raises ScopeError for the body-less variant', async () => {
		store.set(() => ({ authDid: 'did:plc:me', authScopes: [] }))
		getSession.mockRejectedValue(new Error('offline'))
		queryAPI.mockImplementation(async () => new Response(
			wrapped('PDS createRecord failed: PDS error: 403 Forbidden'),
			{ status: 500 },
		))

		const error = await putRatings('at://x/games.gamesgamesgamesgames.game/1', [{ prompt: 'at://c/p/a', value: 7 }])
			.catch((e: unknown) => e)

		expect(error).toBeInstanceOf(ScopeError)
		expect(queryAPI).toHaveBeenCalledTimes(2)
	})

	it('ignores other script errors', () => {
		expect(isScopeFailure(500, wrapped('attempt to index a nil value (local \'prompt\')'))).toBe(false)
		expect(isScopeFailure(500, wrapped('PDS createRecord failed: PDS error: 400 Bad Request'))).toBe(false)
		expect(isScopeFailure(500, 'internal error')).toBe(false)
	})
})
