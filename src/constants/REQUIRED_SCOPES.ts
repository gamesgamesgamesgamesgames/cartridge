import { COMMUNITY_REPO_SCOPES } from '@/constants/COMMUNITY_RATINGS'

export const REQUIRED_SCOPES = [
	// authGameInteractions — list permissions
	'repo:games.gamesgamesgamesgames.feed.list?action=create',
	'repo:games.gamesgamesgamesgames.feed.listItem?action=create',
	// Ratings and is/not reviews. These live outside the G5 namespace, so no
	// permission set covers them and older sessions don't have them.
	...COMMUNITY_REPO_SCOPES,
]

export const STUDIO_SCOPES = [
	// authGamesCatalog — verified users need these for game management
	'repo:games.gamesgamesgamesgames.game',
	// authGamesOrg — verified users need these for org management
	'repo:games.gamesgamesgamesgames.org.profile',
]
