import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { AGE_RATING_IMAGES, getAgeRatingImageFile } from '@/constants/AGE_RATING_IMAGES'
import { cleanSvgForOG, loadAgeRatingDataUri, loadAgeRatingFileAsDataUri } from '@/helpers/ageRatingDataUri'

const files = [...new Set(Object.values(AGE_RATING_IMAGES).flatMap(ratings => Object.values(ratings)))]

async function renderBadge(dataUri: string): Promise<sharp.Stats> {
	const response = new ImageResponse(
		<div style={{ display: 'flex', width: '100%', height: '100%', background: '#000000' }}>
			<img alt={''} height={48} src={dataUri} style={{ objectFit: 'contain' }} />
		</div>,
		{ width: 64, height: 64 },
	)

	return sharp(Buffer.from(await response.arrayBuffer())).stats()
}

describe('cleanSvgForOG', () => {
	it('rewrites xlink:href once xmlns:xlink is gone', () => {
		const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>'

		expect(cleanSvgForOG(svg)).toBe('<svg xmlns="http://www.w3.org/2000/svg"><use href="#a"/></svg>')
	})

	it('drops enable-background from style attributes', () => {
		const svg = '<svg viewBox="0 0 1 1" style="enable-background:new 0 0 1 1;"><g style="fill:#fff;enable-background:new"/></svg>'

		expect(cleanSvgForOG(svg)).toBe('<svg viewBox="0 0 1 1"><g style="fill:#fff;"/></svg>')
	})
})

describe('getAgeRatingImageFile', () => {
	it('accepts the numbers the IGDB sync writes for USK and ClassInd', () => {
		expect(getAgeRatingImageFile({ organization: 'usk', rating: '12' })).toBe('usk/usk_12.svg')
		expect(getAgeRatingImageFile({ organization: 'classInd', rating: '14' })).toBe('class_ind/class_ind_14.svg')
		expect(getAgeRatingImageFile({ organization: 'usk', rating: 'Twelve' })).toBe('usk/usk_12.svg')
	})

	it('returns null for unknown ratings', () => {
		expect(getAgeRatingImageFile({ organization: 'acb', rating: 'RC' })).toBeNull()
		expect(getAgeRatingImageFile({ organization: 'nope', rating: 'A' })).toBeNull()
	})
})

describe('loadAgeRatingDataUri', () => {
	it('returns null for ratings without an image', async () => {
		await expect(loadAgeRatingDataUri({ organization: 'acb', rating: 'RC' })).resolves.toBeNull()
	})

	it.each(files)('draws %s in an OG image', async file => {
		const stats = await renderBadge(await loadAgeRatingFileAsDataUri(file))
		const [red, green, blue] = stats.channels

		expect(Math.max(red.max, green.max, blue.max)).toBeGreaterThan(0)
	}, 30_000)
})
