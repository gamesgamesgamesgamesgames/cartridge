import { describe, expect, it } from 'vitest'

import { groupWebsites, resolveWebsiteType } from '@/helpers/groupWebsites'
import { type Website } from '@/helpers/lexicons/games/gamesgamesgamesgames/defs.defs'

function site(type: string | undefined, url: string): Website {
	return { type, url } as Website
}

const types = (websites: { type: string }[]) => websites.map(website => website.type)

describe('resolveWebsiteType', () => {
	it('keeps typed links as they are', () => {
		expect(resolveWebsiteType(site('steam', 'https://store.steampowered.com/app/1'))).toBe('steam')
		expect(resolveWebsiteType(site('official', 'https://apps.apple.com/app/id1'))).toBe('official')
	})

	it('files Apple and Google store links typed other as stores', () => {
		expect(resolveWebsiteType(site('other', 'https://apps.apple.com/us/app/balatro/id6502451661'))).toBe('appleAppStore')
		expect(resolveWebsiteType(site('other', 'https://itunes.apple.com/app/id1'))).toBe('appleAppStore')
		expect(resolveWebsiteType(site(undefined, 'https://play.google.com/store/apps/details?id=a.b'))).toBe('googlePlay')
	})

	it('leaves other links and unparseable URLs as other', () => {
		expect(resolveWebsiteType(site('other', 'https://example.com'))).toBe('other')
		expect(resolveWebsiteType(site('other', 'not a url'))).toBe('other')
	})
})

describe('groupWebsites', () => {
	const balatro = [
		site('other', 'https://play.google.com/store/apps/details?id=com.playstack.balatro.android'),
		site('xbox', 'https://www.xbox.com/en-us/games/store/balatro/9PK087LNGJC5'),
		site('nintendo', 'https://www.nintendo.com/us/store/products/balatro-switch/'),
		site('playstation', 'https://store.playstation.com/en-us/concept/10010334'),
		site('twitch', 'https://www.twitch.tv/directory/category/balatro'),
		site('other', 'https://apps.apple.com/us/app/balatro/id6502451661'),
		site('other', 'https://apps.apple.com/app/id6502453075'),
		site('bluesky', 'https://bsky.app/profile/playbalatro.com'),
		site('wiki', 'https://balatrowiki.org/'),
		site('steam', 'https://store.steampowered.com/app/2379780'),
		site('other', 'https://example.com/press'),
		site('wikipedia', 'https://en.wikipedia.org/wiki/Balatro_(video_game)'),
		site('official', 'https://www.playbalatro.com/'),
	]

	it('puts mobile stores in stores, once per store, in a fixed order', () => {
		const { stores } = groupWebsites(balatro)

		expect(types(stores)).toEqual(['steam', 'playstation', 'xbox', 'nintendo', 'appleAppStore', 'googlePlay'])
		expect(stores.find(store => store.type === 'appleAppStore')?.url).toBe('https://apps.apple.com/us/app/balatro/id6502451661')
	})

	it('puts the official website first and other links last', () => {
		const { links } = groupWebsites(balatro)

		expect(types(links)).toEqual(['official', 'wiki', 'wikipedia', 'other'])
	})

	it('puts unknown types between the known links and other', () => {
		const { links } = groupWebsites([
			site('other', 'https://example.com/a'),
			site('presskit', 'https://example.com/press'),
			site('other', 'https://example.com/b'),
			site('official', 'https://example.com'),
		])

		expect(links.map(link => link.url)).toEqual([
			'https://example.com',
			'https://example.com/press',
			'https://example.com/a',
			'https://example.com/b',
		])
	})

	it('keeps socials in their original order', () => {
		const { socials } = groupWebsites(balatro)

		expect(types(socials)).toEqual(['twitch', 'bluesky'])
	})
})
