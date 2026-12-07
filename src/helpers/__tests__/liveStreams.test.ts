// Module imports
import { afterEach, describe, expect, it, vi } from 'vitest'

// Local imports
const queryAPI = vi.fn()
vi.mock('@/helpers/API', () => ({ queryAPI: (...args: unknown[]) => queryAPI(...args) }))

import {
	getLiveStreams,
	handleFromDidDocument,
	LIVE_STREAMS_XRPC,
	liveStreamHref,
	liveStreamThumbUrl,
	resolveStreamerHandle,
	withHandles,
} from '@/helpers/liveStreams'

const GAME = 'at://did:web:games.example/games.gamesgamesgamesgames.game/3game'
const STREAM = {
	uri: 'at://did:plc:streamer/place.stream.livestream/3live',
	did: 'did:plc:streamer',
	title: 'Speedrun practice',
}

function jsonResponse(body: unknown, ok = true) {
	return { ok, json: async () => body } as Response
}

afterEach(() => {
	queryAPI.mockReset()
	vi.unstubAllGlobals()
})

describe('getLiveStreams', () => {
	it('asks the AppView for the game and returns its streams', async () => {
		queryAPI.mockResolvedValue(jsonResponse({ streams: [STREAM] }))
		await expect(getLiveStreams(GAME)).resolves.toEqual([STREAM])
		expect(queryAPI.mock.calls[0][0]).toBe(
			`/xrpc/${LIVE_STREAMS_XRPC}?game=${encodeURIComponent(GAME)}`,
		)
	})

	it('drops entries missing the fields a card needs', async () => {
		queryAPI.mockResolvedValue(jsonResponse({ streams: [STREAM, { uri: 'x' }, null] }))
		await expect(getLiveStreams(GAME)).resolves.toEqual([STREAM])
	})

	it('answers null when the AppView fails, so a refresh keeps what is shown', async () => {
		queryAPI.mockResolvedValue(jsonResponse({}, false))
		await expect(getLiveStreams(GAME)).resolves.toBeNull()
		queryAPI.mockRejectedValue(new Error('offline'))
		await expect(getLiveStreams(GAME)).resolves.toBeNull()
	})
})

describe('handleFromDidDocument', () => {
	it('reads the at:// alias', () => {
		expect(handleFromDidDocument({ alsoKnownAs: ['at://Streamer.Example.com'] })).toBe('streamer.example.com')
	})

	it('ignores anything that is not a plain handle', () => {
		expect(handleFromDidDocument({})).toBeUndefined()
		expect(handleFromDidDocument(null)).toBeUndefined()
		expect(handleFromDidDocument({ alsoKnownAs: ['https://example.com'] })).toBeUndefined()
		expect(handleFromDidDocument({ alsoKnownAs: ['at://bad/handle?x'] })).toBeUndefined()
	})
})

describe('resolveStreamerHandle', () => {
	it('fetches a did:plc document from the PLC directory once', async () => {
		const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ alsoKnownAs: ['at://streamer.example'] }))
		vi.stubGlobal('fetch', fetchMock)
		const did = 'did:plc:resolveonce'
		await expect(resolveStreamerHandle(did)).resolves.toBe('streamer.example')
		await expect(resolveStreamerHandle(did)).resolves.toBe('streamer.example')
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(fetchMock.mock.calls[0][0]).toBe(`https://plc.directory/${did}`)
	})

	it('does not fetch a did:web with a path or port', async () => {
		const fetchMock = vi.fn()
		vi.stubGlobal('fetch', fetchMock)
		await expect(resolveStreamerHandle('did:web:example.com%3A8080')).resolves.toBeUndefined()
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it('leaves the handle out when the lookup fails', async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
		await expect(withHandles([{ ...STREAM, did: 'did:plc:offline' }])).resolves.toEqual([
			{ ...STREAM, did: 'did:plc:offline', handle: undefined },
		])
	})
})

describe('liveStreamHref', () => {
	it("uses the stream's own https link", () => {
		expect(liveStreamHref({ ...STREAM, url: 'https://watch.example/a' })).toBe('https://watch.example/a')
	})

	it('falls back to the Streamplace channel by handle, then by DID', () => {
		expect(liveStreamHref({ ...STREAM, url: 'javascript:alert(1)', handle: 'streamer.example' }))
			.toBe('https://stream.place/streamer.example')
		expect(liveStreamHref(STREAM)).toBe('https://stream.place/did:plc:streamer')
	})
})

describe('liveStreamThumbUrl', () => {
	it("serves the thumbnail blob from the streamer's repo through the image CDN", () => {
		expect(liveStreamThumbUrl({ ...STREAM, thumb: 'bafkthumb' })).toContain('/did:plc:streamer/bafkthumb')
		expect(liveStreamThumbUrl(STREAM)).toBeNull()
	})
})
