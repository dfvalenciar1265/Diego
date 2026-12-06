import { CASA_BLUE_CATALOG } from '@/lib/public-availability/catalog'

const cyclesByBedrooms = { 1: 2, 2: 3, 3: 5 }
type BedroomCount = keyof typeof cyclesByBedrooms

// Los nombres pueden cambiar en AirAdmin. La clasificación sigue al apartamento.
const bedroomsBySlug: Partial<Record<string, BedroomCount>> = {
  'mar-adentro-1305': 2,
  'torres-del-lago-1303': 3,
  'crespo-1214': 1,
  'conquistador-1821': 2,
  'marina-del-rey-1104': 2,
  'palmetto-1001': 2,
  'tocahagua-1208': 1,
  'tocahagua-708': 1,
}

const bedroomsByProperty = new Map(CASA_BLUE_CATALOG.map(({ slug, propertyId }) =>
  [propertyId, bedroomsBySlug[slug]] as const))

export function getLaundryPricePerCycle(): number | null {
  const price = Number(process.env.AIRADMIN_LAUNDRY_CYCLE_COP)
  return Number.isSafeInteger(price) && price > 0 ? price : null
}

export function laundryCyclesForProperty(propertyId: string) {
  const bedrooms = bedroomsByProperty.get(propertyId)
  if (bedrooms === undefined) return null

  return { bedrooms, cycles: cyclesByBedrooms[bedrooms] }
}
