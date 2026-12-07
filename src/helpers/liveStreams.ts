// Local imports
import { queryAPI } from '@/helpers/API'
import { getBlobUrl } from '@/helpers/getBlobUrl'

/** The AppView endpoint behind the "Now streaming" section. */
export const LIVE_STREAMS_XRPC = 'games.gamesgamesgamesgames.getLiveStreams'

/** Where a stream without a usable link of its own is watched. */
export const STREAMPLACE_BASE = 'https://stream.place'

/** Mirrors games.gamesgamesgamesgames.getLiveStreams#liveStream. */
export type LiveStream = {
	uri: string
	did: string
	title: string
	url?: string
	thumb?: string
	startedAt?: string
	lastSeenAt?: string
}

/** A live stream with its streamer's handle, when it could be resolved. */
export type LiveStreamView = LiveStream & { handle?: string }

/**
 * The streams live now for a game, or null when the AppView couldn't answer.
 * The AppView applies the live filter; callers treat null as "nobody is live"
 * on first load and as "no change" on a refresh.
 */
export async function getLiveStreams(gameUri: string, signal?: AbortSignal): Promise<LiveStream[] | null> {
	const params = new URLSearchParams({ game: gameUri })
	const resp = await queryAPI(`/xrpc/${LIVE_STREAMS_XRPC}?${params}`, { signal }).catch(() => null)
	if (!resp?.ok) return null
	const body = await resp.json().catch(() => null)
	return Array.isArray(body?.streams) ? body.streams.filter(isLiveStream) : null
}

function isLiveStream(value: unknown): value is LiveStream {
	const stream = value as LiveStream | null
	return typeof stream?.uri === 'string' && typeof stream.did === 'string' && typeof stream.title === 'string'
}

type DidDocument = { alsoKnownAs?: unknown }

// Handles change rarely, but they do change, and on the server this cache
// lives as long as the process.
const HANDLE_TTL_MS = 60 * 60 * 1000
const handleCache = new Map<string, { at: number; handle: Promise<string | undefined> }>()

function didDocumentUrl(did: string): string | null {
	if (did.startsWith('did:plc:')) return `https://plc.directory/${did}`
	if (did.startsWith('did:web:')) {
		const host = did.slice('did:web:'.length)
		// A did:web with a path or port isn't one we know how to fetch safely.
		if (!/^[a-z0-9.-]+$/i.test(host)) return null
		return `https://${host}/.well-known/did.json`
	}
	return null
}

/** The handle a DID document claims, or undefined. */
export function handleFromDidDocument(doc: DidDocument | null | undefined): string | undefined {
	const aka = Array.isArray(doc?.alsoKnownAs) ? doc.alsoKnownAs : []
	const entry = aka.find((value): value is string => typeof value === 'string' && value.startsWith('at://'))
	const handle = entry?.slice('at://'.length)
	return handle && /^[a-z0-9.-]+$/i.test(handle) ? handle.toLowerCase() : undefined
}

/** A streamer's handle from their DID document, cached for an hour. */
export function resolveStreamerHandle(did: string): Promise<string | undefined> {
	const cached = handleCache.get(did)
	if (cached && Date.now() - cached.at < HANDLE_TTL_MS) return cached.handle

	const url = didDocumentUrl(did)
	const promise = url
		? fetch(url, { signal: AbortSignal.timeout(3000) })
			.then((resp) => (resp.ok ? resp.json() : null))
			.then(handleFromDidDocument)
			.catch(() => undefined)
		: Promise.resolve(undefined)

	handleCache.set(did, { at: Date.now(), handle: promise })
	// A failed lookup is retried next time rather than cached as "no handle".
	promise.then((handle) => {
		if (!handle) handleCache.delete(did)
	})
	return promise
}

/** Add each streamer's handle to their stream. */
export async function withHandles(streams: LiveStream[]): Promise<LiveStreamView[]> {
	return Promise.all(
		streams.map(async (stream) => ({ ...stream, handle: await resolveStreamerHandle(stream.did) })),
	)
}

/** The stream's own link, or its Streamplace channel. */
export function liveStreamHref(stream: LiveStreamView): string {
	if (stream.url) {
		try {
			if (new URL(stream.url).protocol === 'https:') return stream.url
		} catch {
			// Fall through to the Streamplace channel.
		}
	}
	// Handles are checked in handleFromDidDocument; a DID is passed through
	// only when it has no characters a path would need escaped.
	const channel = stream.handle ?? (/^did:[a-z]+:[a-zA-Z0-9._:-]+$/.test(stream.did) ? stream.did : '')
	return `${STREAMPLACE_BASE}/${channel}`
}

/** The thumbnail's image URL, or null when the stream has none. */
export function liveStreamThumbUrl(stream: LiveStream): string | null {
	if (!stream.thumb) return null
	return getBlobUrl('', stream.did, stream.thumb)
}
