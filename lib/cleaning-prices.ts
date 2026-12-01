import { CASA_BLUE_CATALOG } from '@/lib/public-availability/catalog'

// Las tarifas son por identidad del apartamento; el nombre se puede cambiar para portería.
const ratesBySlug: Readonly<Partial<Record<string, number>>> = {
  'torres-del-lago-1303': 55000,
  'conquistador-1821': 45000,
  'mar-adentro-1305': 45000,
  'marina-del-rey-1104': 45000,
  'palmetto-1001': 45000,
  'tocahagua-1208': 35000,
  'tocahagua-708': 35000,
}
const ratesByProperty = new Map(CASA_BLUE_CATALOG.map(({ propertyId, slug }) =>
  [propertyId, ratesBySlug[slug]] as const))

export function fixedCleaningRate(propertyId: string): number | undefined {
  return ratesByProperty.get(propertyId)
}
