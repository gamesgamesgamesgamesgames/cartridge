import { type Metadata } from 'next'
import { notFound } from 'next/navigation'

import { CompanyPageContent } from '@/components/CompanyPage/CompanyPageContent'
import { CATALOGUE_DID } from '@/helpers/gameRoute'
import { getOrgByRkey } from '@/helpers/getOrgByUri'

type Props = Readonly<{
	params: Promise<{ id: string }>
}>

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { id } = await props.params
	const org = await getOrgByRkey(CATALOGUE_DID, id)

	if (!org) return {}

	return {
		title: org.displayName ?? 'Company',
		description: org.description
			? org.description.length > 160
				? org.description.slice(0, 157) + '...'
				: org.description
			: undefined,
	}
}

export default async function CompanyPage(props: Props) {
	const { id } = await props.params
	const org = await getOrgByRkey(CATALOGUE_DID, id)

	if (!org) notFound()

	return (
		<CompanyPageContent org={org} />
	)
}
