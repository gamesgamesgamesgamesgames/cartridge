import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { loadAgeRatingDataUri } from '@/helpers/ageRatingDataUri'
import { loadGameForRoute } from '@/helpers/loadGameForRoute'
import { getBlobUrl } from '@/helpers/getBlobUrl'
import { parseATURI } from '@/helpers/parseATURI'
import { resolvePds } from '@/helpers/resolvePds'
import { type AtUriString } from '@atproto/lex'

function getPdsBlobUrl(pds: string, did: string, cid: string): string {
	return `${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(cid)}`
}

async function fetchImageAsDataUri(
	primaryUrl: string,
	pds: string,
	did: string,
	cid: string,
): Promise<string | null> {
	for (const url of [primaryUrl, getPdsBlobUrl(pds, did, cid)]) {
		try {
			const res = await fetch(url)
			if (res.ok) {
				const buffer = await res.arrayBuffer()
				const contentType = res.headers.get('content-type') ?? 'image/jpeg'
				return `data:${contentType};base64,${Buffer.from(buffer).toString('base64')}`
			}
		} catch {
			// try next URL
		}
	}
	return null
}

export const alt = 'Game on Cartridge'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function GameOGImage({
	params,
}: {
	params: Promise<{ slug: string }>
}) {
	const { slug } = await params
	// Fall back to the generic card if the game can't be loaded right now.
	const game = await loadGameForRoute(slug).then((r) => r.game, () => undefined)

	const cartridgeFont = await readFile(
		join(process.cwd(), 'public/fonts/cartridge/Cartridge-Bold.ttf'),
	)

	const readexProFont = await fetch(
		'https://fonts.gstatic.com/s/readexpro/v27/SLXnc1bJ7HE5YDoGPuzj_dh8uc7wUy8ZQQyX2KY8TL0kGZN6blTC4USmgg.ttf',
	).then((res) => res.arrayBuffer())

	const ageRatingDataUris = (
		await Promise.all(
			(game?.ageRatings ?? [])
				.filter((ar) => ar.organization && ar.rating)
				.map((ar) => loadAgeRatingDataUri(ar)),
		)
	).filter((uri): uri is string => uri !== null)

	let coverDataUri: string | null = null
	const blob = game?.media?.[0]?.blob
	if (blob && game?.uri) {
		const ref = (blob as unknown as { ref: { $link: string } }).ref
		const cid = typeof ref === 'string' ? ref : ref?.$link
		if (cid) {
			const { did } = parseATURI(game.uri as AtUriString)
			const pds = await resolvePds(did)
			coverDataUri = await fetchImageAsDataUri(getBlobUrl(pds, did, cid), pds, did, cid)
		}
	}

	return new ImageResponse(
		<div
			style={{
				width: '100%',
				height: '100%',
				display: 'flex',
				alignItems: 'center',
				background:
					'linear-gradient(135deg, #1a1a2e 0%, #0f1628 60%, #0a1020 100%)',
				padding: 60,
				gap: 48,
			}}>
			{/* Cover art */}
			{coverDataUri ? (
				<img
					src={coverDataUri}
					width={330}
					height={440}
					style={{
						borderRadius: 16,
						objectFit: 'cover',
						flexShrink: 0,
					}}
				/>
			) : (
				<div
					style={{
						width: 330,
						height: 440,
						borderRadius: 16,
						background: '#2a2a3e',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						flexShrink: 0,
					}}>
					<div style={{ color: '#6a6a80', fontSize: 20 }}>No cover</div>
				</div>
			)}

			{/* Game info — relative container */}
			<div
				style={{
					display: 'flex',
					flex: 1,
					position: 'relative',
					height: '100%',
					overflow: 'hidden',
				}}>
				{/* Title + summary — full height, centered */}
				<div
					style={{
						display: 'flex',
						flexDirection: 'column',
						justifyContent: 'center',
						// width: '100%',
						// height: '100%',
						gap: 16,
					}}>
					{(() => {
						const name = game?.name ?? 'Unknown Game'
						const parts = name.split(':')
						const titleStyle = {
							display: 'flex' as const,
							fontSize: name.length > 30 ? 48 : 60,
							fontFamily: 'Cartridge',
							fontWeight: 700 as const,
							color: '#ffffff',
							lineHeight: 1.05,
						}
						if (parts.length === 2) {
							return (
								<div style={{ display: 'flex', flexDirection: 'column' as const }}>
									<div style={titleStyle}>{parts[0]}:</div>
									<div style={titleStyle}>{parts[1]}</div>
								</div>
							)
						}
						return (
							<div style={{ ...titleStyle, lineClamp: 3, overflow: 'hidden' }}>
								{name}
							</div>
						)
					})()}

					{game?.summary && (
						<div
							style={{
								fontSize: 32,
								fontFamily: 'Readex Pro',
								color: '#a0a0b8',
								lineClamp: 3,
								overflow: 'hidden',
								lineHeight: 1.3,
							}}>
							{game.summary.length > 200
								? game.summary.slice(0, 197) + '...'
								: game.summary}
						</div>
					)}

					<div
						style={{
							alignItems: 'flex-end',
							display: 'flex',
							justifyContent: 'space-between',
							marginTop: '50px',
						}}>
						{ageRatingDataUris.length > 0 && (
							<div
								style={{
									alignItems: 'flex-end',
									display: 'flex',
									gap: 10,
									marginBottom: '5px',
								}}>
								{ageRatingDataUris.map((dataUri, i) => (
									<img
										key={i}
										height={48}
										src={dataUri}
										style={{ objectFit: 'contain' }}
									/>
								))}
							</div>
						)}

						<div
							style={{
								background:
									'linear-gradient(to right, #FFC753 0%, #FF755F 43%, #FF3CAF 100%)',
								backgroundClip: 'text',
								fontFamily: 'Cartridge',
								fontSize: 28,
								fontWeight: 700,
								color: 'transparent',
								marginLeft: 'auto',
							}}>
							Cartridge
						</div>
					</div>
				</div>
			</div>
		</div>,
		{
			...size,
			fonts: [
				{
					name: 'Cartridge',
					data: cartridgeFont,
					weight: 700,
					style: 'normal',
				},
				{
					name: 'Readex Pro',
					data: readexProFont,
					weight: 400,
					style: 'normal',
				},
			],
		},
	)
}
