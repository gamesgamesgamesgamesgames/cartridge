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

function hostOf(url: string): string | null {
	try {
		return new URL(url).hostname.toLowerCase()
	} catch {
		return null
	}
}

export function resolveWebsiteType(website: Website): ResolvedWebsite['type'] {
	const type = website.type ?? 'other'

	if (type !== 'other') {
		return type
	}

	const host = hostOf(website.url)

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
			if (!stores.some(store => store.type === resolved.type)) {
				stores.push(resolved)
			}
		} else if (includes(SOCIAL_TYPES, resolved.type)) {
			socials.push(resolved)
		} else {
			links.push(resolved)
		}
	}

	stores.sort((a, b) => STORE_TYPES.indexOf(a.type as StoreType) - STORE_TYPES.indexOf(b.type as StoreType))
	links.sort((a, b) => linkRank(a.type) - linkRank(b.type))

	return { stores, links, socials }
}
