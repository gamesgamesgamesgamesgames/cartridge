'use client'

// Module imports
import { useEffect, useState } from 'react'

// Local imports
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion'

export const PLACEHOLDER_INTERVAL_MS = 2000

/**
 * One word from `words`, moving to the next every PLACEHOLDER_INTERVAL_MS.
 * It holds still while `paused` is true (the field is focused or has text)
 * and never moves when the user prefers reduced motion. `start` picks the
 * first word, so neighbouring fields don't show the same one.
 */
export function useCyclingPlaceholder(words: readonly string[], paused: boolean, start = 0): string {
	const reducedMotion = usePrefersReducedMotion()
	const [index, setIndex] = useState(start)

	useEffect(() => {
		if (paused || reducedMotion || words.length < 2) return
		const timer = window.setInterval(() => {
			setIndex((current) => (current + 1) % words.length)
		}, PLACEHOLDER_INTERVAL_MS)
		return () => window.clearInterval(timer)
	}, [paused, reducedMotion, words.length])

	return reducedMotion ? words[start % words.length] : words[index % words.length]
}
