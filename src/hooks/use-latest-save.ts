'use client'

// Module imports
import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveStatus = 'idle' | 'saving' | 'saved'

/** How long the "saved" check stays before the indicator goes idle. */
export const SAVED_HOLD_MS = 1200

type Write<V> = (key: string, value: V, signal: AbortSignal) => Promise<void>

type Callbacks<V> = Readonly<{
	/** The newest value for `key` is saved. */
	onSaved?: (key: string, value: V) => void
	/**
	 * The newest value for `key` failed. `confirmed` is the last value the
	 * server acknowledged (or the seeded one), for rolling back.
	 */
	onError?: (key: string, error: unknown, failed: V, confirmed: V | undefined) => void
	/** The newest value for `key` started or stopped saving. */
	onStatus?: (key: string, status: SaveStatus) => void
}>

type Entry<V> = {
	/** Bumped on every submit; the newest submit's number. */
	latest: number
	inFlight: { seq: number; controller: AbortController } | null
	/** The newest value waiting for the in-flight write to settle. */
	pending: { seq: number; value: V } | null
	/** The last value the server acknowledged. */
	confirmed: V | undefined
	hasConfirmed: boolean
}

export function isAbortError(error: unknown): boolean {
	return error instanceof DOMException && error.name === 'AbortError'
}

/**
 * Per-key writes where the newest value always wins.
 *
 * A server may apply an aborted request anyway, and two overlapping requests
 * for one key can land in either order. So each key has at most one write in
 * flight. A submit while one is in flight becomes the single pending value
 * (replacing any older pending one) and goes out once the in-flight write
 * settles, so the newest value is always written last. The in-flight write's
 * AbortController is aborted on supersede; `write` must honour it only before
 * a request leaves (see postWrite), never mid-request.
 *
 * Responses for anything but the newest submit are ignored, apart from
 * recording what the server now holds.
 */
export class LatestSaveQueue<V> {
	private entries = new Map<string, Entry<V>>()

	constructor(private write: Write<V>, private callbacks: Callbacks<V> = {}) {}

	setWrite(write: Write<V>) {
		this.write = write
	}

	setCallbacks(callbacks: Callbacks<V>) {
		this.callbacks = callbacks
	}

	private entry(key: string): Entry<V> {
		let entry = this.entries.get(key)
		if (!entry) {
			entry = { latest: 0, inFlight: null, pending: null, confirmed: undefined, hasConfirmed: false }
			this.entries.set(key, entry)
		}
		return entry
	}

	/** Record what the server holds before any write, e.g. a prefilled value. */
	seed(key: string, value: V) {
		const entry = this.entry(key)
		if (entry.inFlight || entry.pending) return
		entry.confirmed = value
		entry.hasConfirmed = true
	}

	/** True while `key` has a write in flight or waiting. */
	isBusy(key: string): boolean {
		const entry = this.entries.get(key)
		return Boolean(entry?.inFlight || entry?.pending)
	}

	submit(key: string, value: V) {
		const entry = this.entry(key)
		entry.latest += 1
		const seq = entry.latest
		this.callbacks.onStatus?.(key, 'saving')

		if (entry.inFlight) {
			entry.pending = { seq, value }
			entry.inFlight.controller.abort()
			return
		}
		this.send(key, seq, value)
	}

	private send(key: string, seq: number, value: V) {
		const entry = this.entry(key)
		const controller = new AbortController()
		entry.inFlight = { seq, controller }

		let promise: Promise<void>
		try {
			promise = Promise.resolve(this.write(key, value, controller.signal))
		} catch (error) {
			promise = Promise.reject(error)
		}

		promise.then(
			() => {
				entry.confirmed = value
				entry.hasConfirmed = true
				this.settle(key, seq, value, null)
			},
			(error: unknown) => this.settle(key, seq, value, error ?? new Error('write failed')),
		)
	}

	private settle(key: string, seq: number, value: V, error: unknown) {
		const entry = this.entry(key)
		entry.inFlight = null

		if (entry.pending) {
			const next = entry.pending
			entry.pending = null
			this.send(key, next.seq, next.value)
			return
		}

		// Stale: a newer submit exists. With one write in flight per key this
		// only happens when the newer one is already pending (handled above),
		// but never let an old response drive the UI.
		if (seq !== entry.latest) return

		if (error === null) {
			this.callbacks.onStatus?.(key, 'saved')
			this.callbacks.onSaved?.(key, value)
			return
		}

		this.callbacks.onStatus?.(key, 'idle')
		// An abort means the write was superseded before it left. There is
		// always a newer submit then, so this is defensive.
		if (isAbortError(error)) return
		this.callbacks.onError?.(key, error, value, entry.hasConfirmed ? entry.confirmed : undefined)
	}
}

/**
 * React binding for LatestSaveQueue: per-key status for a spinner/check, with
 * the check held for SAVED_HOLD_MS before going idle.
 *
 * Writes outlive the component: a pending value still goes out after unmount,
 * so the user's last choice persists if they navigate away mid-save.
 */
export function useLatestSave<V>(write: Write<V>, callbacks: Omit<Callbacks<V>, 'onStatus'> = {}) {
	const [status, setStatus] = useState<Record<string, SaveStatus>>({})
	const mounted = useRef(true)
	const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
	const callbacksRef = useRef(callbacks)
	const [queue] = useState(() => new LatestSaveQueue<V>(write))

	// Keep the newest closures; writes only start from events, after this runs.
	useEffect(() => {
		queue.setWrite(write)
		callbacksRef.current = callbacks
	})

	useEffect(() => {
		mounted.current = true
		const pendingTimers = timers.current
		queue.setCallbacks({
			onSaved: (key, value) => {
				if (mounted.current) callbacksRef.current.onSaved?.(key, value)
			},
			onError: (key, error, failed, confirmed) => {
				if (mounted.current) callbacksRef.current.onError?.(key, error, failed, confirmed)
			},
			onStatus: (key, next) => {
				if (!mounted.current) return
				clearTimeout(pendingTimers.get(key))
				pendingTimers.delete(key)
				setStatus((current) => ({ ...current, [key]: next }))
				if (next === 'saved') {
					pendingTimers.set(key, setTimeout(() => {
						pendingTimers.delete(key)
						if (mounted.current) setStatus((current) => ({ ...current, [key]: 'idle' }))
					}, SAVED_HOLD_MS))
				}
			},
		})
		return () => {
			mounted.current = false
			pendingTimers.forEach(clearTimeout)
			pendingTimers.clear()
			queue.setCallbacks({})
		}
	}, [queue])

	const submit = useCallback((key: string, value: V) => queue.submit(key, value), [queue])
	const seed = useCallback((key: string, value: V) => queue.seed(key, value), [queue])

	return { status, submit, seed }
}
