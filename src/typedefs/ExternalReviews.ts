// The `externalReviews` object getGame returns (HAP-674). HappyView keeps it
// outside the game record, so it isn't part of the game lexicon.

export type SteamReviewsView = {
	/** Steam's summary, e.g. "Very Positive". */
	scoreLabel: string
	/** Steam's bucket, 1 (Overwhelmingly Negative) to 9. */
	score: number
	/** Total reviews, as Steam rounds them. */
	count: number
	/** 0 to 100. */
	percentPositive: number
	/** The Steam app the reviews belong to. */
	steamId: string
}

export type MetacriticView = {
	/** The Metascore, 1 to 100. */
	score: number
	url: string
}

export type ExternalReviewsView = {
	steam?: SteamReviewsView
	metacritic?: MetacriticView
}
