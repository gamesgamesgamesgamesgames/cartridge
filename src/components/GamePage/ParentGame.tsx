// Module imports
import Link from 'next/link'

// Local imports
import { Header } from '@/components/Header/Header'
import { type ApplicationType } from '@/helpers/lexicons/games/gamesgamesgamesgames/defs.defs'

// A record's `parent` comes from IGDB's parent_game, which is set for remakes,
// remasters, ports, episodes and bundles as well as DLC, so the label has to
// come from the game's own applicationType.
const PARENT_RELATION_LABELS: Partial<Record<ApplicationType, string>> = {
	addon: 'Add-on for',
	dlc: 'DLC for',
	episode: 'Episode of',
	expandedGame: 'Expanded edition of',
	expansion: 'Expansion for',
	fork: 'Fork of',
	mod: 'Mod for',
	port: 'Port of',
	remake: 'Remake of',
	remaster: 'Remaster of',
	season: 'Season of',
	standaloneExpansion: 'Expansion for',
	update: 'Update for',
}

const FALLBACK_PARENT_RELATION_LABEL = 'Related to'

export function getParentRelationLabel(applicationType?: string): string {
	if (!applicationType) return FALLBACK_PARENT_RELATION_LABEL
	return PARENT_RELATION_LABELS[applicationType as ApplicationType] ?? FALLBACK_PARENT_RELATION_LABEL
}

type Props = Readonly<{
	applicationType?: string
	parentGame: { name: string; href: string }
}>

export function ParentGame(props: Props) {
	const { applicationType, parentGame } = props

	return (
		<div>
			<Header className={'mb-3 text-base md:text-sm'} level={5}>{'Relationships'}</Header>
			<p className={'text-sm'}>
				{`${getParentRelationLabel(applicationType)} `}
				<Link
					className={'font-medium text-primary hover:underline'}
					href={parentGame.href}>
					{parentGame.name}
				</Link>
			</p>
		</div>
	)
}
