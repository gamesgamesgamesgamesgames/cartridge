// Local imports
import { type Website } from '@/helpers/lexicons/games/gamesgamesgamesgames/defs.defs'

export const STORE_TYPES = [
	'steam',
	'gog',
	'epicGames',
	'itchIo',
	'playstation',
	'xbox',
	'nintendo',
	'meta',
	'appleAppStore',
	'googlePlay',
] as const

export const SOCIAL_TYPES = [
	'twitter',
	'instagram',
	'youtube',
	'twitch',
	'discord',
	'reddit',
	'facebook',
	'bluesky',
] as const

const LINK_ORDER = ['official', 'wiki', 'wikipedia'] as const

export type StoreType = (typeof STORE_TYPES)[number]
export type SocialType = (typeof SOCIAL_TYPES)[number]
export type LinkType = (typeof LINK_ORDER)[number] | 'other'
export type WebsiteType = StoreType | SocialType | LinkType

export type ResolvedWebsite = Omit<Website, 'type'> & {
	type: WebsiteType | (string & {})
	listingTitle?: string
	region?: string
}

export type GroupedWebsites = {
	stores: ResolvedWebsite[]
	links: ResolvedWebsite[]
	socials: ResolvedWebsite[]
}

// The IGDB sync files iPhone, iPad, and Android links as `other`.
const STORE_HOSTS: Readonly<Record<string, StoreType>> = {
	'apps.apple.com': 'appleAppStore',
	'itunes.apple.com': 'appleAppStore',
	'play.google.com': 'googlePlay',
}

function includes<T extends string>(list: readonly T[], value: string): value is T {
	return (list as readonly string[]).includes(value)
}

function parseUrl(url: string): URL | null {
	try {
		return new URL(url)
	} catch {
		return null
	}
}

const REGION_NAMES = new Intl.DisplayNames(['en'], { type: 'region' })

function regionName(code: string | null | undefined): string | null {
	if (!code || !/^[a-z]{2}$/i.test(code)) {
		return null
	}

	try {
		const name = REGION_NAMES.of(code.toUpperCase())
		return name && name !== code.toUpperCase() ? name : null
	} catch {
		return null
	}
}

export function getStoreRegion(type: string, url: string): string | null {
	const parsed = parseUrl(url)

	if (!parsed) {
		return null
	}

	if (type === 'appleAppStore') {
		return regionName(parsed.pathname.split('/')[1])
	}

	if (type === 'googlePlay') {
		const languageRegion = parsed.searchParams.get('hl')?.split(/[-_]/)[1]
		return regionName(parsed.searchParams.get('gl') ?? languageRegion)
	}

	return null
}

export function resolveWebsiteType(website: Website): ResolvedWebsite['type'] {
	const type = website.type ?? 'other'

	if (type !== 'other') {
		return type
	}

	const host = parseUrl(website.url)?.hostname.toLowerCase()

	return (host && STORE_HOSTS[host]) || type
}

function linkRank(type: string): number {
	if (type === 'other') return LINK_ORDER.length + 1
	return includes(LINK_ORDER, type) ? LINK_ORDER.indexOf(type) : LINK_ORDER.length
}

export function groupWebsites(websites: readonly Website[]): GroupedWebsites {
	const stores: ResolvedWebsite[] = []
	const links: ResolvedWebsite[] = []
	const socials: ResolvedWebsite[] = []

	for (const website of websites) {
		const resolved: ResolvedWebsite = { ...website, type: resolveWebsiteType(website) }

		if (includes(STORE_TYPES, resolved.type)) {
			stores.push(resolved)
		} else if (includes(SOCIAL_TYPES, resolved.type)) {
			socials.push(resolved)
		} else {
			links.push(resolved)
		}
	}

	stores.sort((a, b) => STORE_TYPES.indexOf(a.type as StoreType) - STORE_TYPES.indexOf(b.type as StoreType))

	for (const store of stores) {
		const duplicates = stores.filter(other => other !== store && other.type === store.type)

		if (duplicates.length === 0) {
			continue
		}

		if (store.title && !duplicates.some(other => other.title === store.title)) {
			store.listingTitle = store.title
			continue
		}

		const region = getStoreRegion(store.type, store.url)

		if (region) {
			store.region = region
		}
	}

	links.sort((a, b) => linkRank(a.type) - linkRank(b.type))

	return { stores, links, socials }
}
