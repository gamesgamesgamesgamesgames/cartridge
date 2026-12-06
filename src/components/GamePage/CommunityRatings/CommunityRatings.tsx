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
import { loginWithRedirect } from '@/helpers/oauth'
import { store } from '@/store/store'
import {
	type CommunityAdjectives,
	type CommunityScore,
	getCommunityAdjectives,
	getCommunityScore,
} from '@/helpers/communityRatings'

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
	const { authDid, user } = useStore(store)

	const [community, setCommunity] = useState(initialScore)
	const [adjectives, setAdjectives] = useState(initialAdjectives)
	// Set only when a write is still refused on scope after a refresh and
	// retry. A grant from before the permission sets changed usually picks up
	// the new scopes at its next refresh, so the scopes alone don't decide this.
	const [needsPermissions, setNeedsPermissions] = useState(false)
	const handleScopeError = useCallback(() => setNeedsPermissions(true), [])

	const refresh = useCallback(async () => {
		const [score, strip] = await Promise.all([
			getCommunityScore(game.uri),
			getCommunityAdjectives(game.uri),
		])
		setCommunity(score)
		setAdjectives(strip)
	}, [game.uri])

	// Until Cartridge's prompt records exist there is nothing to rate, only
	// adjectives to add.
	const hasPrompts = community.prompts.length > 0
	const verb = hasPrompts ? 'rate' : 'describe this game'

	let take = null
	if (authDid) {
		take = (
			<div className={'flex flex-col gap-4'}>
				<YourTake
					game={game}
					prompts={community.prompts}
					onSaved={refresh}
					onScopeError={handleScopeError} />
				{needsPermissions && (
					<Button
						className={'self-start'}
						size={'sm'}
						variant={'outline'}
						onClick={() => loginWithRedirect(user?.handle, returnTo())}>
						{`Update permissions to ${verb}`}
					</Button>
				)}
			</div>
		)
	} else if (hasPrompts) {
		// Signed out, only the ratings get a sign-in prompt. "Describe it" is
		// for signed-in users and is hidden entirely.
		take = (
			<Button
				size={'sm'}
				variant={'outline'}
				onClick={() => {
					window.location.href = `/login?returnTo=${encodeURIComponent(returnTo())}`
				}}>
				{'Sign in to rate'}
			</Button>
		)
	}

	return (
		<div className={'flex flex-col gap-8'}>
			<CommunityScoreCard community={community} />
			<PeopleSay adjectives={adjectives} />
			{take && (
				<div>
					<Header className={'mb-3 text-base md:text-sm'} level={5}>
						{hasPrompts ? 'Your rating' : 'How would you describe this game?'}
					</Header>
					{take}
				</div>
			)}
		</div>
	)
}
