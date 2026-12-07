// @vitest-environment happy-dom

// Module imports
import { act, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'

vi.mock('next/navigation', () => ({
	usePathname: () => '/',
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock('next-themes', () => ({
	useTheme: () => ({ theme: 'dark', setTheme: vi.fn() }),
}))

vi.mock('@/store/actions/logout', () => ({ logout: vi.fn() }))

// Local imports
import { store } from '@/store/store'
import { UserMenu } from '@/components/SiteHeader/UserMenu'

type UserOverrides = {
	verifiedAccountType?: string
	roles?: string[]
}

function signIn(overrides: UserOverrides = {}) {
	store.set({
		authDid: 'did:plc:abc',
		user: {
			did: 'did:plc:abc',
			handle: 'birb.house',
			displayName: 'Birb House',
			roles: overrides.roles ?? [],
			verifiedAccountType: overrides.verifiedAccountType,
		},
	} as never)
}

/** The menu content is portalled and only mounts once the trigger is opened. */
async function openMenu() {
	const user = userEvent.setup()
	await user.click(screen.getByRole('button'))
	return user
}

beforeEach(() => {
	signIn()
})

afterEach(() => {
	store.set({ authDid: null, user: null } as never)
})

describe('UserMenu — signed-in state', () => {
	it('renders "Log in" on the server, where there is no session', () => {
		expect(renderToString(<UserMenu />)).toContain('Log in')
	})

	it('shows the account menu once rendered on the client', () => {
		render(<UserMenu />)
		expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
		expect(screen.getByRole('button')).toBeInTheDocument()
	})

	it('shows "Log in" when signed out', () => {
		store.set({ authDid: null, user: null } as never)
		render(<UserMenu />)
		expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login?returnTo=%2F')
	})

	it('switches to the account menu when the session arrives', () => {
		store.set({ authDid: null } as never)
		render(<UserMenu />)
		expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument()

		act(() => {
			store.set({ authDid: 'did:plc:abc' } as never)
		})
		expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
	})
})

describe('UserMenu — Studio link', () => {
	it('is hidden for an unverified account', async () => {
		render(<UserMenu />)
		await openMenu()

		expect(
			screen.queryByRole('menuitem', { name: 'Studio' }),
		).not.toBeInTheDocument()
	})

	it.each(['studio', 'developer', 'publisher', 'game'])(
		'is shown for a verified %s account',
		async (accountType) => {
			signIn({ verifiedAccountType: accountType })
			render(<UserMenu />)
			await openMenu()

			expect(
				screen.getByRole('menuitem', { name: 'Studio' }),
			).toBeInTheDocument()
		},
	)

	it('points at the studio route', async () => {
		signIn({ verifiedAccountType: 'developer' })
		render(<UserMenu />)
		await openMenu()

		expect(screen.getByRole('menuitem', { name: 'Studio' })).toHaveAttribute(
			'href',
			'/studio',
		)
	})

	it('does not replace the profile link', async () => {
		// Studio is the private half; the public profile stays reachable.
		signIn({ verifiedAccountType: 'developer' })
		render(<UserMenu />)
		await openMenu()

		expect(
			screen.getByRole('menuitem', { name: 'View Profile' }),
		).toHaveAttribute('href', '/profile/birb.house')
	})

	it('is independent of admin access', async () => {
		// An unverified admin gets the review queues but has no studio to manage.
		signIn({ roles: ['admin'] })
		render(<UserMenu />)
		await openMenu()

		expect(screen.getByRole('menuitem', { name: 'Admin' })).toBeInTheDocument()
		expect(
			screen.queryByRole('menuitem', { name: 'Studio' }),
		).not.toBeInTheDocument()
	})
})
