// @vitest-environment happy-dom

// Module imports
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Local imports
const api = vi.hoisted(() => ({
	getCommunityScore: vi.fn(),
	getCommunityAdjectives: vi.fn(),
	getViewerOpinions: vi.fn(),
	putRatings: vi.fn(),
	putIsNotReview: vi.fn(),
	buildIsNotSubject: vi.fn(),
}))

vi.mock('@/helpers/communityRatings', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/helpers/communityRatings')>()),
	...api,
}))
vi.mock('@/helpers/oauth', () => ({ loginWithRedirect: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import { CommunityRatings } from '@/components/GamePage/CommunityRatings/CommunityRatings'
import { CommunityScoreCard } from '@/components/GamePage/CommunityRatings/CommunityScoreCard'
import { HalfStarInput } from '@/components/GamePage/CommunityRatings/HalfStarInput'
import { PeopleSay } from '@/components/GamePage/CommunityRatings/PeopleSay'
import { store } from '@/store/store'
import { toast } from 'sonner'

import { type CommunityScore, ScopeError } from '@/helpers/communityRatings'

const GAME = {
	uri: 'at://did:plc:pentaract/games.gamesgamesgamesgames.game/3abc',
	name: 'Celeste',
	externalIds: { igdb: '26226' },
}
const OVERALL = 'at://did:plc:cartridge/community.lexicon.rating.prompt/overall'
const GAMEPLAY = 'at://did:plc:cartridge/community.lexicon.rating.prompt/gameplay'

const SCORE: CommunityScore = {
	score: { count: 37, average: '7.7' },
	sources: [
		{ source: 'cartridge', count: 3, average: '9.0' },
		{ source: 'postgame', count: 20, average: '7.5' },
		{ source: 'popfeed', count: 14, average: '7.6' },
	],
	prompts: [
		{ uri: OVERALL, key: 'overall', label: 'Overall', overall: true, count: 3, average: '9.0' },
		{ uri: GAMEPLAY, key: 'gameplay', label: 'Gameplay', overall: false, count: 2, average: '8.0' },
	],
}

const ADJECTIVES = {
	reviewers: 4,
	adjectives: [
		{ adjective: 'cozy', is: 3, isNot: 0, direction: 'is' as const },
		{ adjective: 'short', is: 1, isNot: 2, direction: 'isNot' as const },
	],
}

beforeEach(() => {
	api.getCommunityScore.mockResolvedValue(SCORE)
	api.getCommunityAdjectives.mockResolvedValue(ADJECTIVES)
	api.getViewerOpinions.mockResolvedValue({ ratings: [{ prompt: OVERALL, value: 8 }], isNotReviews: [] })
	api.putRatings.mockResolvedValue(undefined)
	api.putIsNotReview.mockResolvedValue(undefined)
	api.buildIsNotSubject.mockResolvedValue({ uri: GAME.uri, cid: '', title: 'Celeste', type: 'video-game' })
})

afterEach(() => {
	vi.clearAllMocks()
	store.set(() => ({ authDid: null, authScopes: [], user: null, needsReauth: false }))
})

function signIn(scopes: string[]) {
	store.set(() => ({ authDid: 'did:plc:me', authScopes: scopes }))
}

const FULL_SCOPES = ['repo:community.lexicon.rating.rate', 'repo:at.isnot.review']

describe('CommunityScoreCard', () => {
	it('shows the combined score in stars, with the breakdown by source and aspect', () => {
		render(<CommunityScoreCard community={SCORE} />)

		// 7.7 on the 1-10 scale is 3.9 stars.
		expect(screen.getByText('3.9')).toBeInTheDocument()
		expect(screen.getByText('37 ratings')).toBeInTheDocument()
		expect(screen.getByText('Postgame')).toBeInTheDocument()
		expect(screen.getByText('Popfeed')).toBeInTheDocument()
		expect(screen.getByText('Gameplay')).toBeInTheDocument()
		// Overall is the score itself, not an aspect row.
		expect(screen.queryByText('Overall')).not.toBeInTheDocument()
	})

	it('says so when nobody has rated the game', () => {
		render(<CommunityScoreCard community={{ score: { count: 0 }, sources: [], prompts: [] }} />)
		expect(screen.getByText('No ratings yet')).toBeInTheDocument()
	})

	it('drops the breakdown when only one source has ratings', () => {
		render(<CommunityScoreCard community={{
			...SCORE,
			sources: [{ source: 'postgame', count: 2, average: '6.0' }, { source: 'popfeed', count: 0 }],
			prompts: [],
		}} />)
		expect(screen.queryByText('Postgame')).not.toBeInTheDocument()
	})
})

describe('PeopleSay', () => {
	it('lists adjectives in the direction people lean', () => {
		render(<PeopleSay adjectives={ADJECTIVES} />)
		expect(screen.getByRole('heading', { name: 'People say it\'s' })).toBeInTheDocument()
		expect(screen.getByText('cozy')).toBeInTheDocument()
		expect(screen.getByText('not short')).toBeInTheDocument()
	})

	it('renders nothing without adjectives', () => {
		const { container } = render(<PeopleSay adjectives={{ adjectives: [], reviewers: 0 }} />)
		expect(container).toBeEmptyDOMElement()
	})
})

describe('HalfStarInput', () => {
	it('steps by half a star from the keyboard and clears with Delete', () => {
		const onChange = vi.fn()
		const { rerender } = render(<HalfStarInput label={'Overall'} value={7} onChange={onChange} />)
		const slider = screen.getByRole('slider', { name: 'Overall' })
		expect(slider).toHaveAttribute('aria-valuetext', '3.5 stars')

		fireEvent.keyDown(slider, { key: 'ArrowRight' })
		expect(onChange).toHaveBeenLastCalledWith(8)
		fireEvent.keyDown(slider, { key: 'ArrowLeft' })
		expect(onChange).toHaveBeenLastCalledWith(6)
		fireEvent.keyDown(slider, { key: 'Delete' })
		expect(onChange).toHaveBeenLastCalledWith(null)

		rerender(<HalfStarInput label={'Overall'} value={null} onChange={onChange} />)
		expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Not rated')
		fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })
		expect(onChange).toHaveBeenLastCalledWith(1)
	})
})

describe('CommunityRatings', () => {
	it('shows a signed-out visitor the score but no Your rating section', () => {
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)
		expect(screen.getByText('Community score')).toBeInTheDocument()
		expect(screen.queryByRole('heading', { name: 'Your rating' })).not.toBeInTheDocument()
		expect(screen.queryByRole('button', { name: 'Sign in to rate' })).not.toBeInTheDocument()
		expect(api.getViewerOpinions).not.toHaveBeenCalled()
	})

	it('shows a signed-in visitor the Your rating section', async () => {
		signIn([])
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)
		expect(screen.getByRole('heading', { name: 'Your rating' })).toBeInTheDocument()
		expect(await screen.findByRole('slider', { name: 'Overall' })).toBeInTheDocument()
	})

	it('lets an older grant rate without a permissions prompt', async () => {
		signIn([])
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)
		expect(await screen.findByRole('slider', { name: 'Overall' })).toBeInTheDocument()
		expect(store.state.needsReauth).toBe(false)
	})

	it('raises the reauth banner when a write is still refused on scope', async () => {
		signIn([])
		api.putRatings.mockRejectedValue(new ScopeError('refused'))
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)

		const overall = await screen.findByRole('slider', { name: 'Overall' })
		await waitFor(() => expect(overall).not.toHaveAttribute('aria-disabled'))
		await act(async () => {
			fireEvent.keyDown(overall, { key: 'ArrowRight' })
		})

		await waitFor(() => expect(store.state.needsReauth).toBe(true))
		expect(toast.error).toHaveBeenCalledWith(
			'Cartridge needs updated permissions to save this.',
			expect.objectContaining({ action: expect.objectContaining({ label: 'Update permissions' }) }),
		)
		expect(overall).toHaveAttribute('aria-valuenow', '8')
	})

	it('hides the is/not sentence from signed-out visitors but keeps what people say', () => {
		render(<CommunityRatings game={GAME} initialScore={{ ...SCORE, prompts: [] }} initialAdjectives={ADJECTIVES} />)
		expect(screen.queryByRole('heading', { name: 'How would you describe this game?' })).not.toBeInTheDocument()
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
		expect(screen.queryByRole('button', { name: /sign in/iu })).not.toBeInTheDocument()
		expect(screen.getByText('cozy')).toBeInTheDocument()
	})

	it('offers only the sentence until Cartridge\'s prompts exist', async () => {
		signIn(FULL_SCOPES)
		render(<CommunityRatings game={GAME} initialScore={{ ...SCORE, prompts: [] }} initialAdjectives={ADJECTIVES} />)
		expect(screen.getByRole('heading', { name: 'How would you describe this game?' })).toBeInTheDocument()
		expect(screen.queryByRole('heading', { name: 'Describe it' })).not.toBeInTheDocument()
		expect(await screen.findAllByRole('textbox', { name: 'Celeste is' })).toHaveLength(1)
		expect(screen.queryByRole('slider')).not.toBeInTheDocument()
	})

	it('prefills, saves and removes the viewer\'s rating, then refreshes the score', async () => {
		signIn(FULL_SCOPES)
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)

		const overall = await screen.findByRole('slider', { name: 'Overall' })
		await waitFor(() => expect(overall).toHaveAttribute('aria-valuenow', '8'))
		await waitFor(() => expect(overall).not.toHaveAttribute('aria-disabled'))

		await act(async () => {
			fireEvent.keyDown(overall, { key: 'ArrowRight' })
		})
		expect(api.putRatings).toHaveBeenCalledWith(GAME.uri, [{ prompt: OVERALL, value: 9 }])
		await waitFor(() => expect(api.getCommunityScore).toHaveBeenCalledWith(GAME.uri))

		await act(async () => {
			fireEvent.keyDown(screen.getByRole('slider', { name: 'Overall' }), { key: 'Delete' })
		})
		expect(api.putRatings).toHaveBeenLastCalledWith(GAME.uri, [{ prompt: OVERALL, value: null }])
	})

	it('starts with one empty slot, grows as you type, and saves only filled slots', async () => {
		api.getViewerOpinions.mockResolvedValue({ ratings: [], isNotReviews: [] })
		signIn(FULL_SCOPES)
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)
		const first = (await screen.findAllByRole('textbox', { name: 'Celeste is' }))[0]
		await waitFor(() => expect(first).not.toBeDisabled())
		expect(screen.getAllByRole('textbox')).toHaveLength(1)

		fireEvent.change(first, { target: { value: 'c' } })
		expect(screen.getAllByRole('textbox')).toHaveLength(2)
		// The same field stays mounted, so typing carries on without losing focus.
		expect(first.isConnected).toBe(true)
		expect(screen.getAllByRole('textbox')[0]).toBe(first)
		fireEvent.change(first, { target: { value: 'cozy' } })
		expect(screen.getAllByRole('textbox')).toHaveLength(2)

		const second = screen.getAllByRole('textbox')[1]
		fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '-1' } })
		fireEvent.change(second, { target: { value: 'long' } })
		expect(screen.getAllByRole('textbox')).toHaveLength(3)

		// Emptying it again drops the extra trailing slot.
		fireEvent.change(second, { target: { value: '' } })
		expect(screen.getAllByRole('textbox')).toHaveLength(2)
		fireEvent.change(second, { target: { value: 'long' } })

		// Right-aligned in the section.
		expect(screen.getByRole('button', { name: 'Submit' })).toHaveClass('self-end')
		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
		})

		expect(api.buildIsNotSubject).toHaveBeenCalledWith(GAME)
		expect(api.putIsNotReview).toHaveBeenCalledWith(
			expect.objectContaining({ uri: GAME.uri }),
			[{ adjective: 'cozy', direction: 1 }, { adjective: 'long', direction: -1 }],
		)
		await waitFor(() => expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument())
		expect(screen.getAllByRole('textbox')).toHaveLength(3)
	})

	it('edits, reweights and removes adjectives from a saved review', async () => {
		api.getViewerOpinions.mockResolvedValue({
			ratings: [],
			isNotReviews: [{ uri: 'at://did:plc:me/at.isnot.review/1', locale: 'en', tags: [
				{ adjective: 'cozy', direction: 1 },
				{ adjective: 'long', direction: -1 },
			] }],
		})
		signIn(FULL_SCOPES)
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)

		const cozy = await screen.findByDisplayValue('cozy')
		await waitFor(() => expect(cozy).not.toBeDisabled())
		fireEvent.change(screen.getAllByRole('combobox', { name: 'Modifier' })[0], { target: { value: '2' } })
		fireEvent.change(cozy, { target: { value: 'snug' } })
		fireEvent.click(screen.getByRole('button', { name: 'Remove long' }))

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
		})
		expect(api.putIsNotReview).toHaveBeenCalledWith(
			expect.anything(),
			[{ adjective: 'snug', direction: 2 }],
		)
	})
})
