// Module imports
import { describe, expect, it, vi } from 'vitest'

// Local imports
import { LatestSaveQueue } from '@/hooks/use-latest-save'

type Call = {
	key: string
	value: number | null
	signal: AbortSignal
	resolve: () => void
	reject: (error: unknown) => void
}

/** A write whose requests settle only when the test says so. */
function controlledWrite() {
	const calls: Call[] = []
	const write = vi.fn((key: string, value: number | null, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
		calls.push({ key, value, signal, resolve, reject })
	}))
	return { calls, write }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

/** A stand-in server that applies writes in the order they arrive. */
function server() {
	const held = new Map<string, number | null>()
	return { held, apply: (call: Call) => held.set(call.key, call.value) }
}

describe('LatestSaveQueue', () => {
	it('persists the last of many rapid clicks, written last', async () => {
		const { calls, write } = controlledWrite()
		const onSaved = vi.fn()
		const queue = new LatestSaveQueue(write, { onSaved })
		const db = server()

		queue.submit('overall', 2)
		queue.submit('overall', 4)
		queue.submit('overall', 6)
		queue.submit('overall', 9)

		// One request in flight; the middle clicks never go out.
		expect(calls.map((c) => c.value)).toEqual([2])

		db.apply(calls[0])
		calls[0].resolve()
		await flush()

		expect(calls.map((c) => c.value)).toEqual([2, 9])
		db.apply(calls[1])
		calls[1].resolve()
		await flush()

		expect(db.held.get('overall')).toBe(9)
		expect(onSaved).toHaveBeenCalledTimes(1)
		expect(onSaved).toHaveBeenCalledWith('overall', 9)
	})

	it('aborts the superseded request so it can skip its unsent retry', () => {
		const { calls, write } = controlledWrite()
		const queue = new LatestSaveQueue(write)

		queue.submit('overall', 2)
		queue.submit('overall', 4)

		expect(calls[0].signal.aborted).toBe(true)
	})

	it('ignores a stale response: an old success never shows as saved', async () => {
		const { calls, write } = controlledWrite()
		const onStatus = vi.fn()
		const onSaved = vi.fn()
		const queue = new LatestSaveQueue(write, { onStatus, onSaved })

		queue.submit('overall', 2)
		queue.submit('overall', 4)
		onStatus.mockClear()

		calls[0].resolve()
		await flush()

		expect(onSaved).not.toHaveBeenCalled()
		expect(onStatus).not.toHaveBeenCalledWith('overall', 'saved')
	})

	it('treats an aborted request as superseded, not as an error', async () => {
		const { calls, write } = controlledWrite()
		const onError = vi.fn()
		const onSaved = vi.fn()
		const queue = new LatestSaveQueue(write, { onError, onSaved })

		queue.submit('overall', 2)
		queue.submit('overall', 4)
		calls[0].reject(new DOMException('aborted', 'AbortError'))
		await flush()

		expect(onError).not.toHaveBeenCalled()
		calls[1].resolve()
		await flush()
		expect(onError).not.toHaveBeenCalled()
		expect(onSaved).toHaveBeenCalledWith('overall', 4)
	})

	it('still sends the newest value when the one before it failed', async () => {
		const { calls, write } = controlledWrite()
		const onError = vi.fn()
		const onSaved = vi.fn()
		const queue = new LatestSaveQueue(write, { onError, onSaved })

		queue.submit('overall', 2)
		queue.submit('overall', 4)
		calls[0].reject(new Error('boom'))
		await flush()

		expect(onError).not.toHaveBeenCalled()
		calls[1].resolve()
		await flush()
		expect(onSaved).toHaveBeenCalledWith('overall', 4)
	})

	it('reports a failure with the last confirmed value to roll back to', async () => {
		const { calls, write } = controlledWrite()
		const onError = vi.fn()
		const onStatus = vi.fn()
		const queue = new LatestSaveQueue(write, { onError, onStatus })
		queue.seed('overall', 8)

		queue.submit('overall', 3)
		const error = new Error('boom')
		calls[0].reject(error)
		await flush()

		expect(onError).toHaveBeenCalledWith('overall', error, 3, 8)
		expect(onStatus).toHaveBeenLastCalledWith('overall', 'idle')
	})

	it('rolls back to what a superseded write confirmed, not the seed', async () => {
		const { calls, write } = controlledWrite()
		const onError = vi.fn()
		const queue = new LatestSaveQueue(write, { onError })
		queue.seed('overall', 8)

		queue.submit('overall', 3)
		queue.submit('overall', 5)
		calls[0].resolve()
		await flush()
		calls[1].reject(new Error('boom'))
		await flush()

		expect(onError).toHaveBeenCalledWith('overall', expect.any(Error), 5, 3)
	})

	it('keeps prompts independent', async () => {
		const { calls, write } = controlledWrite()
		const queue = new LatestSaveQueue(write)

		queue.submit('overall', 2)
		queue.submit('gameplay', 7)

		expect(calls.map((c) => [c.key, c.value])).toEqual([['overall', 2], ['gameplay', 7]])
		expect(calls[0].signal.aborted).toBe(false)
	})

	it('goes saving, then saved', async () => {
		const { calls, write } = controlledWrite()
		const onStatus = vi.fn()
		const queue = new LatestSaveQueue(write, { onStatus })

		queue.submit('overall', 2)
		expect(onStatus).toHaveBeenLastCalledWith('overall', 'saving')
		calls[0].resolve()
		await flush()
		expect(onStatus).toHaveBeenLastCalledWith('overall', 'saved')
	})
})
