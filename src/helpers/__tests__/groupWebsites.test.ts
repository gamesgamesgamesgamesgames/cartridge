import { describe, expect, it } from 'vitest'

import { getStoreRegion, groupWebsites, resolveWebsiteType } from '@/helpers/groupWebsites'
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

describe('getStoreRegion', () => {
	it('reads the country from an App Store path', () => {
		expect(getStoreRegion('appleAppStore', 'https://apps.apple.com/gb/app/balatro/id1')).toBe('United Kingdom')
		expect(getStoreRegion('appleAppStore', 'https://apps.apple.com/app/id1')).toBeNull()
	})

	it('reads the country from Google Play gl, then hl', () => {
		expect(getStoreRegion('googlePlay', 'https://play.google.com/store/apps/details?id=a&gl=de')).toBe('Germany')
		expect(getStoreRegion('googlePlay', 'https://play.google.com/store/apps/details?id=a&hl=en_GB')).toBe('United Kingdom')
		expect(getStoreRegion('googlePlay', 'https://play.google.com/store/apps/details?id=a&hl=en')).toBeNull()
	})

	it('ignores codes that are not countries and other stores', () => {
		expect(getStoreRegion('appleAppStore', 'https://apps.apple.com/xx/app/a/id1')).toBeNull()
		expect(getStoreRegion('steam', 'https://store.steampowered.com/app/1?cc=us')).toBeNull()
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

	it('puts mobile stores in stores in a fixed order, keeping every link', () => {
		const { stores } = groupWebsites(balatro)

		expect(types(stores)).toEqual(['steam', 'playstation', 'xbox', 'nintendo', 'appleAppStore', 'appleAppStore', 'googlePlay'])
		expect(stores.filter(store => store.type === 'appleAppStore').map(store => store.url)).toEqual([
			'https://apps.apple.com/us/app/balatro/id6502451661',
			'https://apps.apple.com/app/id6502453075',
		])
	})

	it('names the region only on stores with more than one link', () => {
		const { stores } = groupWebsites([
			site('other', 'https://apps.apple.com/us/app/a/id1'),
			site('other', 'https://apps.apple.com/gb/app/a/id1'),
			site('other', 'https://play.google.com/store/apps/details?id=a&gl=US'),
			site('steam', 'https://store.steampowered.com/app/1'),
		])

		expect(stores.map(store => [store.type, store.region])).toEqual([
			['steam', undefined],
			['appleAppStore', 'United States'],
			['appleAppStore', 'United Kingdom'],
			['googlePlay', undefined],
		])
	})

	it('leaves the region off a duplicate whose URL has none', () => {
		const { stores } = groupWebsites(balatro)

		expect(stores.filter(store => store.type === 'appleAppStore').map(store => store.region)).toEqual([
			'United States',
			undefined,
		])
	})

	it('names duplicates by their listing title instead of their region', () => {
		const { stores } = groupWebsites([
			{ type: 'appleAppStore', url: 'https://apps.apple.com/us/app/balatro/id6502451661', title: 'Balatro+' },
			{ type: 'appleAppStore', url: 'https://apps.apple.com/app/id6502453075', title: 'Balatro' },
			{ type: 'steam', url: 'https://store.steampowered.com/app/2379780', title: 'Balatro' },
		])

		expect(stores.map(store => [store.type, store.listingTitle, store.region])).toEqual([
			['steam', undefined, undefined],
			['appleAppStore', 'Balatro+', undefined],
			['appleAppStore', 'Balatro', undefined],
		])
	})

	it('falls back to the region when a duplicate has no title or shares it', () => {
		const { stores } = groupWebsites([
			{ type: 'appleAppStore', url: 'https://apps.apple.com/us/app/a/id1', title: 'A' },
			{ type: 'appleAppStore', url: 'https://apps.apple.com/gb/app/a/id1', title: 'A' },
			{ type: 'appleAppStore', url: 'https://apps.apple.com/de/app/a-plus/id2', title: 'A+' },
			{ type: 'googlePlay', url: 'https://play.google.com/store/apps/details?id=a&gl=US' },
			{ type: 'googlePlay', url: 'https://play.google.com/store/apps/details?id=a&gl=DE' },
		])

		expect(stores.map(store => [store.listingTitle, store.region])).toEqual([
			[undefined, 'United States'],
			[undefined, 'United Kingdom'],
			['A+', undefined],
			[undefined, 'United States'],
			[undefined, 'Germany'],
		])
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
