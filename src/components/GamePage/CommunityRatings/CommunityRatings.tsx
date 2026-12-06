'use client'

// Module imports
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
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
	// A write still refused on scope after a refresh and retry. The site-wide
	// banner already asks sessions missing REQUIRED_SCOPES to sign in again;
	// this covers a grant that looked complete but wasn't.
	const handleScopeError = useCallback(() => {
		store.set(() => ({ needsReauth: true }))
		toast.error('Cartridge needs updated permissions to save this.', {
			action: {
				label: 'Update permissions',
				onClick: () => loginWithRedirect(user?.handle, returnTo()),
			},
		})
	}, [user?.handle])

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

	let take = null
	if (authDid) {
		take = (
			<YourTake
				game={game}
				prompts={community.prompts}
				onSaved={refresh}
				onScopeError={handleScopeError} />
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
