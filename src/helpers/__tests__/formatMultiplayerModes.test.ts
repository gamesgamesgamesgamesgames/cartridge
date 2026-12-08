import { describe, expect, it } from 'vitest'

import {
	formatMultiplayerModes,
	getMultiplayerModeFeatures,
} from '@/helpers/formatMultiplayerModes'

const PC = 'at://did:web:example/games.gamesgamesgamesgames.platform/pc'
const MAC = 'at://did:web:example/games.gamesgamesgamesgames.platform/mac'
const PS3 = 'at://did:web:example/games.gamesgamesgamesgames.platform/ps3'

const releases = [
	{ platform: 'PC (Microsoft Windows)', platformURI: PC },
	{ platform: 'Mac', platformUri: MAC },
	{ platform: 'PlayStation 3', platformURI: PS3 },
] as never

describe('getMultiplayerModeFeatures', () => {
	it('hides zero and absent counts', () => {
		expect(getMultiplayerModeFeatures({ onlineMax: 0, offlineMax: 0, hasSplitscreen: true })).toEqual(['Splitscreen'])
		expect(getMultiplayerModeFeatures({ onlineMax: undefined })).toEqual([])
	})

	it('shows co-op counts and pluralises players', () => {
		expect(getMultiplayerModeFeatures({ onlineMax: 1, onlineCoopMax: 2, offlineMax: 4, offlineCoopMax: 2 })).toEqual([
			'Online: up to 1 player',
			'Online co-op: up to 2 players',
			'Local: up to 4 players',
			'Local co-op: up to 2 players',
		])
	})

	it('lists boolean features', () => {
		expect(getMultiplayerModeFeatures({
			hasCampaignCoop: true,
			hasSplitscreen: true,
			hasSplitscreenOnline: true,
			hasLanCoop: true,
			hasDropIn: true,
		})).toEqual(['Campaign co-op', 'Splitscreen', 'Online splitscreen', 'LAN co-op', 'Drop-in/drop-out'])
	})
})

describe('formatMultiplayerModes', () => {
	it('returns nothing for missing modes', () => {
		expect(formatMultiplayerModes(undefined)).toEqual([])
	})

	it('labels modes with platform names resolved from releases', () => {
		const modes = [{ onlineMax: 8, platformURI: PC }] as never

		expect(formatMultiplayerModes(modes, releases)).toEqual([
			{ platforms: ['PC (Microsoft Windows)'], features: ['Online: up to 8 players'] },
		])
	})

	it('prefers the mode platform name when present', () => {
		expect(formatMultiplayerModes([{ platform: 'Switch', onlineMax: 4 }], releases)).toEqual([
			{ platforms: ['Switch'], features: ['Online: up to 4 players'] },
		])
	})

	it('merges identical modes and keeps distinct ones separate', () => {
		const shared = { offlineCoopMax: 2, onlineCoopMax: 2, onlineMax: 0, offlineMax: 0, hasSplitscreen: true }
		const modes = [
			{ ...shared, platformURI: PS3 },
			{ ...shared, hasLanCoop: true, platformURI: PC },
			{ ...shared, hasLanCoop: true, platformUri: MAC },
		] as never

		expect(formatMultiplayerModes(modes, releases)).toEqual([
			{
				platforms: ['PlayStation 3'],
				features: ['Online co-op: up to 2 players', 'Local co-op: up to 2 players', 'Splitscreen'],
			},
			{
				platforms: ['PC (Microsoft Windows)', 'Mac'],
				features: ['Online co-op: up to 2 players', 'Local co-op: up to 2 players', 'Splitscreen', 'LAN co-op'],
			},
		])
	})

	it('drops modes with nothing to show', () => {
		const modes = [
			{ onlineMax: 0, offlineMax: 0, hasSplitscreen: false, platformURI: PC },
			{ onlineMax: 4, platformURI: MAC },
		] as never

		expect(formatMultiplayerModes(modes, releases)).toEqual([
			{ platforms: ['Mac'], features: ['Online: up to 4 players'] },
		])
	})

	it('leaves the label empty when the platform is unknown', () => {
		const modes = [{ onlineMax: 2, platformURI: 'at://unknown' }, { onlineMax: 2 }] as never

		expect(formatMultiplayerModes(modes, releases)).toEqual([
			{ platforms: [], features: ['Online: up to 2 players'] },
		])
	})
})
