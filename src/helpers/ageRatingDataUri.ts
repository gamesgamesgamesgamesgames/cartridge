// Module imports
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Local imports
import { getAgeRatingImageFile } from '@/constants/AGE_RATING_IMAGES'
import { type AgeRating } from '@/helpers/lexicons/games/gamesgamesgamesgames/defs.defs'

const AGE_RATINGS_DIR = join(process.cwd(), 'public/images/age-ratings')

// Strips what satori and resvg can't draw. `xlink:href` becomes `href` because
// `xmlns:xlink` is removed and an unbound prefix fails to parse.
export function cleanSvgForOG(svg: string): string {
	return svg
		.replace(/<\?xml[^?]*\?>\s*/g, '')
		.replace(/<!DOCTYPE[^>]*>\s*/g, '')
		.replace(/<!--[\s\S]*?-->\s*/g, '')
		.replace(/\s+xmlns:xlink="[^"]*"/g, '')
		.replace(/\bxlink:href=/g, 'href=')
		.replace(/<sodipodi:[^>]*(?:\/>|>[\s\S]*?<\/sodipodi:[^>]*>)\s*/g, '')
		.replace(/<inkscape:[^>]*(?:\/>|>[\s\S]*?<\/inkscape:[^>]*>)\s*/g, '')
		.replace(/<defs[^>]*\/>\s*/g, '')
		.replace(/<defs[^>]*>\s*<\/defs>\s*/g, '')
		.replace(/\s+xmlns:inkscape="[^"]*"/g, '')
		.replace(/\s+xmlns:sodipodi="[^"]*"/g, '')
		.replace(/\s+(?:inkscape|sodipodi):[a-z-]+="[^"]*"/gi, '')
		.replace(/\s+enable-background="[^"]*"/g, '')
		.replace(/enable-background:[^;"]*;?/g, '')
		.replace(/\s+style=""/g, '')
		.replace(/\s+xml:space="[^"]*"/g, '')
		.replace(/\s+version="[^"]*"/g, '')
		.replace(/\s+x="0px"/g, '')
		.replace(/\s+y="0px"/g, '')
}

export async function loadAgeRatingFileAsDataUri(file: string): Promise<string> {
	const path = join(AGE_RATINGS_DIR, file)

	if (file.endsWith('.svg')) {
		const svg = cleanSvgForOG(await readFile(path, 'utf-8'))
		return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
	}

	return `data:image/png;base64,${(await readFile(path)).toString('base64')}`
}

export async function loadAgeRatingDataUri(
	rating: Pick<AgeRating, 'organization' | 'rating'>,
): Promise<string | null> {
	const file = getAgeRatingImageFile(rating)

	if (!file) {
		return null
	}

	return loadAgeRatingFileAsDataUri(file).catch(() => null)
}
