// @vitest-environment happy-dom

// Module imports
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

// Local imports
import { formatDisplayDate, ReleaseTimeline } from '@/components/GamePage/ReleaseTimeline'

const originalTZ = process.env.TZ

function inTimeZone(timeZone: string) {
	process.env.TZ = timeZone
}

afterEach(() => {
	process.env.TZ = originalTZ
})

describe('formatDisplayDate', () => {
	it.each(['America/Chicago', 'Asia/Tokyo', 'UTC'])(
		'shows the UTC calendar date at UTC midnight in %s',
		(timeZone) => {
			inTimeZone(timeZone)
			expect(formatDisplayDate('2016-02-26T00:00:00.000Z', 'YYYY-MM-DD')).toBe('February 26, 2016')
		},
	)

	it.each(['America/Chicago', 'Asia/Tokyo', 'UTC'])(
		'shows the UTC calendar date just before midnight UTC in %s',
		(timeZone) => {
			inTimeZone(timeZone)
			expect(formatDisplayDate('2016-02-26T23:59:59.000Z', 'YYYY-MM-DD')).toBe('February 26, 2016')
		},
	)

	it('keeps month and year formats on the UTC month and year', () => {
		inTimeZone('America/Chicago')
		expect(formatDisplayDate('2016-03-01T00:00:00.000Z', 'YYYY-MM')).toBe('March 2016')
		expect(formatDisplayDate('2016-01-01T00:00:00.000Z', 'YYYY')).toBe('2016')
		expect(formatDisplayDate('2016-01-01T00:00:00.000Z', 'YYYY-Q1')).toBe('Q1 2016')
	})

	it('shows TBD without a date or format', () => {
		expect(formatDisplayDate(undefined, 'YYYY-MM-DD')).toBe('TBD')
		expect(formatDisplayDate('2016-02-26T00:00:00.000Z', 'TBD')).toBe('TBD')
	})
})

describe('ReleaseTimeline', () => {
	it('renders the UTC calendar date for a browser west of UTC', () => {
		inTimeZone('America/Chicago')
		render(
			<ReleaseTimeline
				releases={[
					{
						platform: 'PC (Microsoft Windows)',
						releaseDates: [
							{ region: 'worldwide', releasedAt: '2016-02-26T00:00:00.000Z', releasedAtFormat: 'YYYY-MM-DD' },
						],
					},
				]}
			/>,
		)
		expect(screen.getByText('February 26, 2016')).toBeTruthy()
		expect(screen.queryByText('February 25, 2016')).toBeNull()
	})
})
