/**
 * Every NSID the community ratings feature reads or writes, in one place.
 *
 * The ratings lexicon (`community.lexicon.rating.*`) is still a proposal. If it
 * is published under another name, change it here and in the AppView's
 * `src/shared/community_ratings.lua`.
 */
export const COMMUNITY_NSIDS = {
	rate: 'community.lexicon.rating.rate',
	isNotReview: 'at.isnot.review',
} as const

/** The AppView endpoints behind the feature. */
export const COMMUNITY_XRPC = {
	getScore: 'games.gamesgamesgamesgames.community.getScore',
	getAdjectives: 'games.gamesgamesgamesgames.community.getAdjectives',
	getViewerOpinions: 'games.gamesgamesgamesgames.community.getViewerOpinions',
	putRatings: 'games.gamesgamesgamesgames.community.putRatings',
	putIsNotReview: 'games.gamesgamesgamesgames.community.putIsNotReview',
} as const

/**
 * Repo scopes for writing ratings and is/not reviews. A permission set can only
 * grant collections in its own namespace, so these are requested directly
 * rather than through a `games.gamesgamesgamesgames` set.
 */
export const COMMUNITY_REPO_SCOPES = [
	`repo:${COMMUNITY_NSIDS.rate}`,
	`repo:${COMMUNITY_NSIDS.isNotReview}`,
] as const

/** The rating scale: 1 is half a star, 10 is five stars. */
export const RATING_MIN = 1
export const RATING_MAX = 10

/** Cartridge's UI is English, so is/not reviews written here are too. */
export const IS_NOT_LOCALE = 'en'

/** is/not's limits on one adjective. */
export const ADJECTIVE_MAX_CHARS = 16
export const MAX_ADJECTIVES = 32
