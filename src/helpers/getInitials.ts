/**
 * The first `count` user-perceived characters of a name, uppercased, for avatar
 * fallbacks.
 *
 * `charAt(0)` and `slice(0, n)` count UTF-16 code units, so a name starting with
 * an emoji yields half a surrogate pair. UTF-8 can't encode a lone surrogate, so
 * the server's HTML carries U+FFFD while the client renders the half pair: a
 * hydration mismatch (React #418).
 * Splitting into graphemes keeps emoji, flags and combined characters whole.
 */
export function getInitials(name: string | null | undefined, count = 1, fallback = '?'): string {
	const trimmed = name?.trim()
	if (!trimmed) return fallback

	return graphemes(trimmed).slice(0, count).join('').toUpperCase()
}

function graphemes(text: string): string[] {
	if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
		const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
		return Array.from(segmenter.segment(text), (part) => part.segment)
	}

	// Code points: keeps surrogate pairs together where Segmenter is missing.
	return Array.from(text)
}
