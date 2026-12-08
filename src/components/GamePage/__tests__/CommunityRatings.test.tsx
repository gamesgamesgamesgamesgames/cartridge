// @vitest-environment happy-dom

// Module imports
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

	it('shows how lopsided each vote is, with a neutral pill for a tie', () => {
		render(<PeopleSay adjectives={{
			reviewers: 12,
			adjectives: [
				{ adjective: 'cozy', is: 12, isNot: 0, direction: 'is' },
				{ adjective: 'tense', is: 3, isNot: 1, direction: 'is' },
				{ adjective: 'weird', is: 5, isNot: 4, direction: 'is' },
				{ adjective: 'long', is: 2, isNot: 2, direction: 'is' },
				{ adjective: 'easy', is: 4, isNot: 5, direction: 'isNot' },
				{ adjective: 'short', is: 0, isNot: 6, direction: 'isNot' },
			],
		}} />)
		const pill = (text: string) => screen.getByText(text).closest('li')!
		expect(pill('cozy')).toHaveAttribute('data-lean', 'strong')
		expect(pill('cozy')).toHaveClass('bg-primary/30')
		expect(pill('tense')).toHaveAttribute('data-lean', 'clear')
		expect(pill('tense')).toHaveClass('bg-primary/15')
		expect(pill('weird')).toHaveAttribute('data-lean', 'slight')
		expect(pill('weird')).toHaveClass('bg-primary/5')
		expect(pill('not easy')).toHaveAttribute('data-lean', 'slight')
		expect(pill('not short')).toHaveAttribute('data-lean', 'strong')
		expect(pill('not short')).toHaveClass('bg-muted-foreground/15')
		// A tie isn't a bright "is" pill: no fill, a dashed outline.
		expect(pill('long')).toHaveAttribute('data-lean', 'tie')
		expect(pill('long')).toHaveClass('border-dashed')
		expect(pill('long').className).not.toMatch(/bg-primary/u)
		// The text colour is fixed per side; only the fill and border change.
		for (const text of ['cozy', 'tense', 'weird', 'long']) expect(pill(text)).toHaveClass('text-foreground')
		for (const text of ['not easy', 'not short']) expect(pill(text)).toHaveClass('text-muted-foreground')
		// The tally stays in the title and the screen-reader text.
		expect(pill('tense')).toHaveAttribute('title', '3 say it is, 1 says it isn\'t')
		expect(pill('tense')).toHaveTextContent('(3 say it is, 1 says it isn\'t)')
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

describe('HalfStarInput delight', () => {
	it('throws sparks when the user places five stars, but not for a prefill', () => {
		const onChange = vi.fn()
		const { rerender } = render(<HalfStarInput label={'Overall'} value={10} onChange={onChange} />)
		expect(screen.queryAllByTestId('star-spark')).toHaveLength(0)

		rerender(<HalfStarInput label={'Overall'} value={8} onChange={onChange} />)
		fireEvent.keyDown(screen.getByRole('slider'), { key: 'End' })
		expect(onChange).toHaveBeenLastCalledWith(10)
		expect(screen.queryAllByTestId('star-spark').length).toBeGreaterThan(0)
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
		expect(api.putRatings).toHaveBeenCalledWith(GAME.uri, [{ prompt: OVERALL, value: 9 }], expect.any(AbortSignal))
		await waitFor(() => expect(api.getCommunityScore).toHaveBeenCalledWith(GAME.uri))

		await act(async () => {
			fireEvent.keyDown(screen.getByRole('slider', { name: 'Overall' }), { key: 'Delete' })
		})
		expect(api.putRatings).toHaveBeenLastCalledWith(GAME.uri, [{ prompt: OVERALL, value: null }], expect.any(AbortSignal))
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
		act(() => second.focus())
		fireEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'not' }))
		fireEvent.change(second, { target: { value: 'long' } })
		expect(screen.getAllByRole('textbox')).toHaveLength(3)

		// Emptying it again drops the extra trailing slot.
		fireEvent.change(second, { target: { value: '' } })
		expect(screen.getAllByRole('textbox')).toHaveLength(2)
		fireEvent.change(second, { target: { value: 'long' } })

		// Right-aligned in the section.
		expect(screen.getByRole('button', { name: 'Submit' }).parentElement).toHaveClass('justify-end')
		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
		})

		expect(api.buildIsNotSubject).toHaveBeenCalledWith(GAME)
		expect(api.putIsNotReview).toHaveBeenCalledWith(
			expect.objectContaining({ uri: GAME.uri }),
			[{ adjective: 'cozy', direction: 1 }, { adjective: 'long', direction: -1 }],
			expect.any(AbortSignal),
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
		act(() => cozy.focus())
		fireEvent.click(within(screen.getByRole('toolbar', { name: 'Options for cozy' })).getByRole('button', { name: 'really' }))
		fireEvent.change(cozy, { target: { value: 'snug' } })
		act(() => screen.getByDisplayValue('long').focus())
		fireEvent.click(screen.getByRole('button', { name: 'Remove long' }))

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
		})
		expect(api.putIsNotReview).toHaveBeenCalledWith(
			expect.anything(),
			[{ adjective: 'snug', direction: 2 }],
			expect.any(AbortSignal),
		)
	})

	describe('saving a rating', () => {
		/** putRatings calls the test settles by hand. */
		function deferWrites() {
			const calls: { value: number | null; resolve: () => void; reject: (e: unknown) => void }[] = []
			api.putRatings.mockImplementation((_uri: string, [{ value }]: { value: number | null }[]) => (
				new Promise<void>((resolve, reject) => {
					calls.push({ value, resolve, reject })
				})
			))
			return calls
		}

		async function renderReady() {
			signIn(FULL_SCOPES)
			render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)
			const overall = await screen.findByRole('slider', { name: 'Overall' })
			await waitFor(() => expect(overall).toHaveAttribute('aria-valuenow', '8'))
			await waitFor(() => expect(overall).not.toHaveAttribute('aria-disabled'))
			return overall
		}

		it('keeps the stars enabled while saving, and lands on the last click', async () => {
			const calls = deferWrites()
			const overall = await renderReady()

			await act(async () => {
				fireEvent.keyDown(overall, { key: 'ArrowRight' })
			})
			expect(overall).not.toHaveAttribute('aria-disabled')
			expect(overall).toHaveAttribute('tabindex', '0')

			await act(async () => {
				fireEvent.keyDown(overall, { key: 'ArrowRight' })
			})
			await act(async () => {
				fireEvent.keyDown(overall, { key: 'Home' })
			})
			expect(overall).toHaveAttribute('aria-valuenow', '1')
			// Only the first click is on the wire; the rest wait behind it.
			expect(calls.map((c) => c.value)).toEqual([9])

			await act(async () => {
				calls[0].resolve()
			})
			expect(calls.map((c) => c.value)).toEqual([9, 1])
			await act(async () => {
				calls[1].resolve()
			})

			expect(api.putRatings).toHaveBeenLastCalledWith(GAME.uri, [{ prompt: OVERALL, value: 1 }], expect.any(AbortSignal))
			expect(overall).toHaveAttribute('aria-valuenow', '1')
		})

		it('shows the spinner to the right of the stars, then the check, then nothing', async () => {
			const calls = deferWrites()
			const overall = await renderReady()

			await act(async () => {
				fireEvent.keyDown(overall, { key: 'ArrowRight' })
			})
			const row = within(overall.parentElement as HTMLElement)
			const spinner = screen.getByTestId('save-spinner')
			// Placed after the stars in the row.
			expect(overall.compareDocumentPosition(spinner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
			expect(row.getByRole('status')).toHaveTextContent('Saving…')

			await act(async () => {
				calls[0].resolve()
			})
			expect(screen.queryByTestId('save-spinner')).not.toBeInTheDocument()
			expect(screen.getByTestId('save-check')).toBeInTheDocument()
			expect(row.getByRole('status')).toHaveTextContent('Saved')

			await waitFor(() => expect(screen.queryByTestId('save-check')).not.toBeInTheDocument(), { timeout: 2000 })
			expect(row.getByRole('status')).toBeEmptyDOMElement()
		})

		it('rolls back on failure, offers a retry, and shows no check', async () => {
			const calls = deferWrites()
			const overall = await renderReady()

			await act(async () => {
				fireEvent.keyDown(overall, { key: 'ArrowRight' })
			})
			expect(overall).toHaveAttribute('aria-valuenow', '9')
			await act(async () => {
				calls[0].reject(new Error('boom'))
			})

			expect(overall).toHaveAttribute('aria-valuenow', '8')
			expect(screen.queryByTestId('save-check')).not.toBeInTheDocument()
			expect(screen.queryByTestId('save-spinner')).not.toBeInTheDocument()
			expect(toast.error).toHaveBeenCalledWith(
				'Couldn\'t save your rating.',
				expect.objectContaining({ action: expect.objectContaining({ label: 'Retry' }) }),
			)

			// Retry puts the value back and sends it again.
			const [, options] = vi.mocked(toast.error).mock.calls[0] as unknown as [string, { action: { onClick: () => void } }]
			await act(async () => {
				options.action.onClick()
			})
			expect(overall).toHaveAttribute('aria-valuenow', '9')
			expect(calls.map((c) => c.value)).toEqual([9, 9])
		})

		it('does not report a superseded, aborted request as an error', async () => {
			const calls = deferWrites()
			const overall = await renderReady()

			await act(async () => {
				fireEvent.keyDown(overall, { key: 'ArrowRight' })
			})
			await act(async () => {
				fireEvent.keyDown(overall, { key: 'ArrowRight' })
			})
			await act(async () => {
				calls[0].reject(new DOMException('aborted', 'AbortError'))
			})
			await act(async () => {
				calls[1].resolve()
			})

			expect(toast.error).not.toHaveBeenCalled()
			expect(overall).toHaveAttribute('aria-valuenow', '10')
			expect(screen.getByTestId('save-check')).toBeInTheDocument()
		})
	})

	it('keeps the is/not sentence editable while it saves, then shows the check', async () => {
		let finish: () => void = () => {}
		api.putIsNotReview.mockImplementation(() => new Promise<void>((resolve) => {
			finish = resolve
		}))
		api.getViewerOpinions.mockResolvedValue({ ratings: [], isNotReviews: [] })
		signIn(FULL_SCOPES)
		render(<CommunityRatings game={GAME} initialScore={SCORE} initialAdjectives={ADJECTIVES} />)
		const first = (await screen.findAllByRole('textbox', { name: 'Celeste is' }))[0]
		await waitFor(() => expect(first).not.toBeDisabled())
		fireEvent.change(first, { target: { value: 'cozy' } })

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
		})
		expect(first).not.toBeDisabled()
		expect(screen.getByTestId('save-spinner')).toBeInTheDocument()
		// The same words are already on their way.
		expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument()

		expect(screen.queryByTestId('saved-ink')).not.toBeInTheDocument()
		await act(async () => {
			finish()
		})
		expect(screen.getByTestId('save-check')).toBeInTheDocument()
		// The saved words ink once, only with motion allowed, then the ink goes.
		const ink = screen.getAllByTestId('saved-ink')
		expect(ink).toHaveLength(1)
		expect(ink[0].className).toMatch(/opacity-0 motion-safe:animate-\[isnot-ink/u)
		await waitFor(() => expect(screen.queryByTestId('saved-ink')).not.toBeInTheDocument(), { timeout: 2500 })
	})
})
