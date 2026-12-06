import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../helpers/fake-db'

const mocks = vi.hoisted(() => ({ db: vi.fn(), member: vi.fn(), expenses: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.db }))
vi.mock('@/lib/auth', () => ({ getCurrentMember: mocks.member }))
vi.mock('@/actions/expenses', () => ({ getExpenses: mocks.expenses }))
import { getCleaningByEmployee, getCleaningCostReport, getLaundryReport, getProfitabilityReport } from '@/actions/reports'

const torres = '4b10f347-cf1b-4b89-81b6-b73c41d697a3'
const another = '00000000-0000-4000-8000-000000000000'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.member.mockResolvedValue({ role: 'admin' })
  mocks.expenses.mockResolvedValue([])
})

describe('reportes tras renombrar un apartamento', () => {
  it.each(['Apto 1303', 'Apto 1303B', 'Torres del Lago (nuevo nombre)'])('mantiene la tarifa y los totales de %s por ID', async name => {
    const task = {
      property_id: torres, property: { name }, type: 'cleaning', status: 'done',
      completed_at: '2026-12-01T15:00:00Z', assignee: { name: 'Empleada sintética' },
      assigned_to: 'empleada-sintetica',
    }
    mocks.db.mockResolvedValue(fakeDb({
      tasks: [
        { ...task, id: 'normal', scheduled_for: '2026-11-15', cost: null },
        { ...task, id: 'manual', scheduled_for: '2026-11-16', cost: 60000 },
        { ...task, id: 'gratuita', scheduled_for: '2026-11-17', cost: 0 },
        { ...task, id: 'otro-apartamento', property_id: another, scheduled_for: '2026-11-18', cost: null },
        { ...task, id: 'pendiente', status: 'pending', scheduled_for: '2026-11-16', cost: null },
        { ...task, id: 'diciembre', scheduled_for: '2026-12-01', cost: null },
      ],
      reservations: [{ id: 'estadia-sintetica', property_id: torres, property: { name },
        guest_name: 'Huésped sintético', check_in: '2026-11-15', check_out: '2026-11-19',
        status: 'confirmed', amount: 500000 }],
    }))

    const cleaning = await getCleaningCostReport(2026, 11)
    expect(cleaning.map(({ property_name, period, fixed_price, actual_cost }) =>
      [property_name, period, fixed_price, actual_cost])).toEqual([
      [name, 1, 55000, 55000], [name, 2, 55000, 60000], [name, 2, 55000, 0], [name, 2, 0, 0],
    ])
    const employee = await getCleaningByEmployee(2026, 11)
    expect(employee.map(({ period, property_id, value }) => [period, property_id, value]))
      .toEqual([[1, torres, 55000], [2, torres, 60000], [2, torres, 0], [2, another, 0]])
    const profitability = await getProfitabilityReport(2026, 11)
    expect(profitability.find(row => row.property_id === torres)).toMatchObject({
      property_name: name, reservations: 1, income: 500000, cleaning_cost: 115000, net: 385000,
    })
  })

  it('no permite consultar costos sin rol administrador', async () => {
    mocks.member.mockResolvedValue({ role: 'cleaning' })
    await expect(getCleaningCostReport(2026, 11)).rejects.toThrow('Solo administradores')
    expect(mocks.db).not.toHaveBeenCalled()
  })
})

describe('reporte de lavandería', () => {
  beforeEach(() => vi.stubEnv('AIRADMIN_LAUNDRY_CYCLE_COP', '11000'))
  afterEach(() => vi.unstubAllEnvs())

  const crespo = '2be6deec-8061-453e-b1ae-ce0bd177fadd'
  const palmetto = '097d3266-e9d6-4ed0-a403-6dd051c5d042'

  it('cuenta por fecha de salida y aplica los ciclos de cada unidad por ID', async () => {
    const stay = { status: 'confirmed', source: 'airbnb', check_in: '2026-11-02', check_out: '2026-11-12' }
    const torresStay = { ...stay, property_id: torres, property: { name: 'Apto 1303B' } }
    mocks.db.mockResolvedValue(fakeDb({
      reservations: [
        { ...torresStay, id: 'a', check_in: '2026-10-30', check_out: '2026-11-01' },
        { ...torresStay, id: 'b', source: 'direct', check_out: '2026-11-30' },
        { ...torresStay, id: 'c', check_out: '2026-12-01' },
        { ...torresStay, id: 'd', status: 'cancelled' },
        { ...torresStay, id: 'e', status: 'blocked' },
        { ...torresStay, id: 'f', source: 'blocked' },
        { ...stay, id: 'g', property_id: crespo, property: { name: 'Loft sintético' } },
        { ...stay, id: 'h', property_id: palmetto, property: { name: 'Palmetto sintético' } },
        { ...stay, id: 'i', property_id: another, property: { name: 'Unidad sintética' } },
      ],
      tasks: [],
    }))

    expect(await getLaundryReport(2026, 11)).toEqual({
      pricePerCycle: 11000,
      rows: [
        { property_id: torres, property_name: 'Apto 1303B', bedrooms: 3, cycles_per_checkout: 5,
          checkouts: 2, total_cycles: 10, rate_per_checkout: 55000, total: 110000 },
        { property_id: crespo, property_name: 'Loft sintético', bedrooms: 1, cycles_per_checkout: 1,
          checkouts: 1, total_cycles: 1, rate_per_checkout: 11000, total: 11000 },
        { property_id: palmetto, property_name: 'Palmetto sintético', bedrooms: 2, cycles_per_checkout: 2,
          checkouts: 1, total_cycles: 2, rate_per_checkout: 22000, total: 22000 },
        { property_id: another, property_name: 'Unidad sintética', bedrooms: null, cycles_per_checkout: null,
          checkouts: 1, total_cycles: null, rate_per_checkout: null, total: null },
      ],
    })
  })

  it('mantiene las salidas visibles cuando falta la tarifa por ciclo', async () => {
    vi.stubEnv('AIRADMIN_LAUNDRY_CYCLE_COP', '')
    mocks.db.mockResolvedValue(fakeDb({
      reservations: [{ id: 'sin-tarifa', property_id: torres, property: { name: 'Apto 1303B' },
        status: 'confirmed', source: 'direct', check_out: '2026-11-30' }],
    }))
    expect(await getLaundryReport(2026, 11)).toMatchObject({
      pricePerCycle: null,
      rows: [
        { property_id: torres, bedrooms: 3, cycles_per_checkout: 5, checkouts: 1, total_cycles: 5,
          rate_per_checkout: null, total: null },
      ],
    })
  })

  it('exige rol administrador y rechaza periodos inválidos antes de consultar', async () => {
    mocks.member.mockResolvedValueOnce({ role: 'cleaning' })
    await expect(getLaundryReport(2026, 11)).rejects.toThrow('Solo administradores')
    await expect(getLaundryReport(2026, 13)).rejects.toThrow('El mes de lavandería no es válido')
    expect(mocks.db).not.toHaveBeenCalled()
  })

  it('distingue un error de consulta de un mes sin salidas', async () => {
    mocks.db.mockResolvedValue(fakeDb({ reservations: [] }, { failSelectOnce: 'reservations' }))
    await expect(getLaundryReport(2026, 11)).rejects.toThrow('No se pudo cargar el reporte de lavandería')
    await expect(getLaundryReport(2026, 11)).resolves.toEqual({ pricePerCycle: 11000, rows: [] })
  })
})
