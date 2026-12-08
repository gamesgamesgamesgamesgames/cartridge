// Local imports
import {
	type MultiplayerMode,
	type Release,
} from '@/helpers/lexicons/games/gamesgamesgamesgames/defs.defs'

// Records written by the IGDB sync carry the platform as an AT URI under
// `platformURI` (and releases may use either `platformUri` or `platformURI`).
// Neither spelling is in the multiplayerMode lexicon, so read them loosely.
type LooseMultiplayerMode = MultiplayerMode & {
	platformUri?: string
	platformURI?: string
}

type LooseRelease = Release & {
	platformURI?: string
}

export type MultiplayerModeGroup = {
	/** Platform names this group applies to, in first-seen order. Empty when unknown. */
	platforms: string[]
	/** Human-readable feature lines, e.g. "Online co-op: up to 2 players". */
	features: string[]
}

/**
 * Formats a player count. IGDB uses 0 for "not set", so 0, negatives and
 * missing values all return null and the line is hidden.
 */
function playerCount(value: number | undefined): string | null {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
		return null
	}

	return value === 1 ? '1 player' : `${value} players`
}

/** Builds the visible feature lines for one mode, skipping zero or absent values. */
export function getMultiplayerModeFeatures(mode: MultiplayerMode): string[] {
	const features: string[] = []

	const counts: [string, number | undefined][] = [
		['Online', mode.onlineMax],
		['Online co-op', mode.onlineCoopMax],
		['Local', mode.offlineMax],
		['Local co-op', mode.offlineCoopMax],
	]

	for (const [label, value] of counts) {
		const count = playerCount(value)

		if (count) {
			features.push(`${label}: up to ${count}`)
		}
	}

	if (mode.hasCampaignCoop) features.push('Campaign co-op')
	if (mode.hasSplitscreen) features.push('Splitscreen')
	if (mode.hasSplitscreenOnline) features.push('Online splitscreen')
	if (mode.hasLanCoop) features.push('LAN co-op')
	if (mode.hasDropIn) features.push('Drop-in/drop-out')

	return features
}

function buildPlatformNameMap(releases: Release[] | undefined): Map<string, string> {
	const names = new Map<string, string>()

	for (const release of (releases ?? []) as LooseRelease[]) {
		const uri = release.platformUri ?? release.platformURI

		if (uri && release.platform) {
			names.set(uri, release.platform)
		}
	}

	return names
}

function getPlatformName(
	mode: LooseMultiplayerMode,
	platformNames: Map<string, string>,
): string | null {
	if (mode.platform) {
		return mode.platform
	}

	const uri = mode.platformUri ?? mode.platformURI

	return uri ? (platformNames.get(uri) ?? null) : null
}

/**
 * Turns a game's multiplayer modes into display groups:
 * - each mode is labelled with its platform name, taken from the mode itself
 *   or resolved from the game's releases via the platform URI;
 * - modes with identical features are merged into one group listing every
 *   platform they apply to;
 * - zero or absent counts are hidden, and modes with nothing left to show are dropped.
 */
export function formatMultiplayerModes(
	modes: MultiplayerMode[] | undefined,
	releases?: Release[],
): MultiplayerModeGroup[] {
	const platformNames = buildPlatformNameMap(releases)
	const groups = new Map<string, MultiplayerModeGroup>()

	for (const mode of (modes ?? []) as LooseMultiplayerMode[]) {
		const features = getMultiplayerModeFeatures(mode)

		if (!features.length) {
			continue
		}

		const key = features.join('\n')
		let group = groups.get(key)

		if (!group) {
			group = { platforms: [], features }
			groups.set(key, group)
		}

		const platform = getPlatformName(mode, platformNames)

		if (platform && !group.platforms.includes(platform)) {
			group.platforms.push(platform)
		}
	}

	return [...groups.values()]
}
