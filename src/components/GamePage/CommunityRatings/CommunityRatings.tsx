'use client'

// Module imports
import { useCallback, useState } from 'react'
import { useStore } from 'statery'

// Local imports
import { Button } from '@/components/ui/button'
import { CommunityScoreCard } from '@/components/GamePage/CommunityRatings/CommunityScoreCard'
import { Header } from '@/components/Header/Header'
import { PeopleSay } from '@/components/GamePage/CommunityRatings/PeopleSay'
import { YourTake, type YourTakeGame } from '@/components/GamePage/CommunityRatings/YourTake'
import { coversScopes } from '@/helpers/grantedScopes'
import { loginWithRedirect } from '@/helpers/oauth'
import { store } from '@/store/store'
import {
	type CommunityAdjectives,
	type CommunityScore,
	getCommunityAdjectives,
	getCommunityScore,
} from '@/helpers/communityRatings'
import { COMMUNITY_REPO_SCOPES } from '@/constants/COMMUNITY_RATINGS'

type Props = Readonly<{
	game: YourTakeGame
	initialScore: CommunityScore
	initialAdjectives: CommunityAdjectives
}>

function returnTo() {
	return window.location.pathname + window.location.search
}

/**
 * The game page's community section: the combined score, the is/not strip, and
 * the viewer's own ratings and adjectives.
 */
export function CommunityRatings(props: Props) {
	const { game, initialScore, initialAdjectives } = props
	const { authDid, authScopes, user } = useStore(store)

	const [community, setCommunity] = useState(initialScore)
	const [adjectives, setAdjectives] = useState(initialAdjectives)

	const refresh = useCallback(async () => {
		const [score, strip] = await Promise.all([
			getCommunityScore(game.uri),
			getCommunityAdjectives(game.uri),
		])
		setCommunity(score)
		setAdjectives(strip)
	}, [game.uri])

	const canWrite = Boolean(authDid) && coversScopes(authScopes, COMMUNITY_REPO_SCOPES)
	// Until Cartridge's prompt records exist there is nothing to rate, only
	// adjectives to add.
	const hasPrompts = community.prompts.length > 0
	const verb = hasPrompts ? 'rate' : 'describe it'

	let take
	if (!authDid) {
		take = (
			<Button
				size={'sm'}
				variant={'outline'}
				onClick={() => {
					window.location.href = `/login?returnTo=${encodeURIComponent(returnTo())}`
				}}>
				{`Sign in to ${verb}`}
			</Button>
		)
	} else if (!canWrite) {
		take = (
			<Button
				size={'sm'}
				variant={'outline'}
				onClick={() => loginWithRedirect(user?.handle, returnTo())}>
				{`Update permissions to ${verb}`}
			</Button>
		)
	} else {
		take = <YourTake game={game} prompts={community.prompts} onSaved={refresh} />
	}

	return (
		<div className={'flex flex-col gap-8'}>
			<CommunityScoreCard community={community} />
			<PeopleSay adjectives={adjectives} />
			<div>
				<Header className={'mb-3 text-base md:text-sm'} level={5}>
					{hasPrompts ? 'Your rating' : 'Describe it'}
				</Header>
				{take}
			</div>
		</div>
	)
}
