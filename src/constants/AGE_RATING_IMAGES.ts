// Local imports
import { type AgeRating } from '@/helpers/lexicons/games/gamesgamesgamesgames/defs.defs'

type AgeRatingOrganization = 'esrb' | 'pegi' | 'cero' | 'usk' | 'grac' | 'classInd' | 'acb'

// The IGDB sync writes USK and ClassInd ratings as numbers ("12"); older records use words ("Twelve").
export const AGE_RATING_IMAGES: Record<AgeRatingOrganization, Readonly<Record<string, string>>> = {
	esrb: {
		RP: 'esrb/esrb_rp.svg',
		EC: 'esrb/esrb_ec.png',
		E: 'esrb/esrb_e.svg',
		E10: 'esrb/esrb_e10.svg',
		T: 'esrb/esrb_t.svg',
		M: 'esrb/esrb_m.svg',
		AO: 'esrb/esrb_ao.svg',
	},
	pegi: {
		Three: 'pegi/pegi_3.svg',
		Seven: 'pegi/pegi_7.svg',
		Twelve: 'pegi/pegi_12.svg',
		Sixteen: 'pegi/pegi_16.svg',
		Eighteen: 'pegi/pegi_18.svg',
	},
	cero: {
		A: 'cero/cero_a.svg',
		B: 'cero/cero_b.svg',
		C: 'cero/cero_c.svg',
		D: 'cero/cero_d.svg',
		Z: 'cero/cero_z.svg',
	},
	usk: {
		'0': 'usk/usk_0.svg',
		'6': 'usk/usk_6.svg',
		'12': 'usk/usk_12.svg',
		'16': 'usk/usk_16.svg',
		'18': 'usk/usk_18.svg',
		Zero: 'usk/usk_0.svg',
		Six: 'usk/usk_6.svg',
		Twelve: 'usk/usk_12.svg',
		Sixteen: 'usk/usk_16.svg',
		Eighteen: 'usk/usk_18.svg',
	},
	grac: {
		All: 'grac/grac_all.svg',
		Twelve: 'grac/grac_12.svg',
		Fifteen: 'grac/grac_15.svg',
		Nineteen: 'grac/grac_19.svg',
		Testing: 'grac/grac_test.svg',
	},
	classInd: {
		L: 'class_ind/class_ind_l.svg',
		'10': 'class_ind/class_ind_10.svg',
		'12': 'class_ind/class_ind_12.svg',
		'14': 'class_ind/class_ind_14.svg',
		'16': 'class_ind/class_ind_16.svg',
		'18': 'class_ind/class_ind_18.svg',
		Ten: 'class_ind/class_ind_10.svg',
		Twelve: 'class_ind/class_ind_12.svg',
		Fourteen: 'class_ind/class_ind_14.svg',
		Sixteen: 'class_ind/class_ind_16.svg',
		Eighteen: 'class_ind/class_ind_18.svg',
	},
	acb: {
		G: 'acb/acb_g.svg',
		PG: 'acb/acb_pg.svg',
		M: 'acb/acb_m.svg',
		MA15: 'acb/acb_ma_15.svg',
		R18: 'acb/acb_r_18.svg',
	},
}

export function getAgeRatingImageFile(rating: Pick<AgeRating, 'organization' | 'rating'>): string | null {
	return AGE_RATING_IMAGES[rating.organization as AgeRatingOrganization]?.[rating.rating] ?? null
}
