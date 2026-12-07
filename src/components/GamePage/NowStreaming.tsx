'use client'

// Module imports
import Image from 'next/image'
import { useEffect, useState } from 'react'

// Local imports
import { Header } from '@/components/Header/Header'
import {
	getLiveStreams,
	liveStreamHref,
	liveStreamThumbUrl,
	type LiveStreamView,
	withHandles,
} from '@/helpers/liveStreams'

/**
 * Streamplace's logo, unmodified, from streamplace-logo.svg in
 * github.com/streamplace/streamplace (the mark stream.place serves as its
 * favicon). It is white, so it sits on a dark chip to read on any thumbnail
 * and on the empty frame.
 */
export const STREAMPLACE_LOGO_SRC = '/images/streamplace/streamplace-logo.svg'

/** How often an open page checks who is live. Stations heartbeat each minute. */
export const LIVE_STREAMS_REFRESH_MS = 60_000

type Props = Readonly<{
	gameUri: string
	initialStreams: LiveStreamView[]
}>

function LiveBadge() {
	return (
		// Coral on Void: DESIGN.md's badge accent.
		<span className={'inline-flex items-center gap-1 rounded-sm bg-[#FF755F] px-1.5 py-0.5 text-[0.625rem] font-bold uppercase tracking-wide text-[#0C1220]'}>
			<span aria-hidden={true} className={'size-1.5 rounded-full bg-current motion-safe:animate-pulse'} />
			{'Live'}
		</span>
	)
}

function StreamCard(props: { stream: LiveStreamView }) {
	const { stream } = props
	const thumb = liveStreamThumbUrl(stream)

	return (
		<li>
			<a
				className={'group flex flex-col gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'}
				href={liveStreamHref(stream)}
				rel={'noopener noreferrer'}
				target={'_blank'}>
				<div className={'relative aspect-video overflow-hidden rounded-md bg-muted'}>
					{thumb && (
						// eslint-disable-next-line @next/next/no-img-element -- blob CDN images, as BoxArt
						<img
							alt={''}
							className={'size-full object-cover transition-transform group-hover:scale-[1.02]'}
							loading={'lazy'}
							// A thumbnail that fails to load leaves the plain frame, not a broken image.
							onError={(event) => {
								event.currentTarget.hidden = true
							}}
							src={thumb}
						/>
					)}
					<div className={'absolute left-2 top-2'}>
						<LiveBadge />
					</div>
					<div className={'absolute right-2 top-2 rounded-sm bg-black/70 p-1'}>
						<Image
							alt={'On Streamplace'}
							className={'size-3.5'}
							height={14}
							src={STREAMPLACE_LOGO_SRC}
							width={14}
						/>
					</div>
				</div>
				<div className={'min-w-0'}>
					<p className={'line-clamp-2 text-sm font-medium group-hover:underline'}>
						{stream.title}
					</p>
					{stream.handle && (
						<p className={'truncate text-xs text-muted-foreground'}>{`@${stream.handle}`}</p>
					)}
				</div>
			</a>
		</li>
	)
}

/**
 * Streamplace streams playing this game right now. Renders nothing when
 * nobody is live. While the tab is visible it checks again every minute, so
 * a stream that ends drops off without a reload.
 */
export function NowStreaming(props: Props) {
	const { gameUri, initialStreams } = props
	const [streams, setStreams] = useState(initialStreams)

	useEffect(() => {
		let controller: AbortController | null = null

		async function refresh() {
			if (document.visibilityState !== 'visible') return
			controller?.abort()
			controller = new AbortController()
			const { signal } = controller
			const live = await getLiveStreams(gameUri, signal)
			// A failed check keeps what's shown rather than blanking the section.
			if (!live) return
			const next = await withHandles(live)
			if (!signal.aborted) setStreams(next)
		}

		const interval = window.setInterval(refresh, LIVE_STREAMS_REFRESH_MS)
		const onVisible = () => {
			if (document.visibilityState === 'visible') refresh()
		}
		document.addEventListener('visibilitychange', onVisible)

		return () => {
			window.clearInterval(interval)
			document.removeEventListener('visibilitychange', onVisible)
			controller?.abort()
		}
	}, [gameUri])

	if (streams.length === 0) return null

	return (
		<section aria-labelledby={'now-streaming-heading'}>
			<Header className={'mb-3 text-base md:text-sm'} level={5}>
				<span id={'now-streaming-heading'}>{'Now streaming'}</span>
			</Header>
			<ul className={'flex flex-col gap-4'}>
				{streams.map((stream) => (
					<StreamCard key={stream.uri} stream={stream} />
				))}
			</ul>
		</section>
	)
}
