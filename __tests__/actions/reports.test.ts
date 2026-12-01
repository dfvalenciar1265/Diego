import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../helpers/fake-db'

const mocks = vi.hoisted(() => ({ db: vi.fn(), member: vi.fn(), expenses: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.db }))
vi.mock('@/lib/auth', () => ({ getCurrentMember: mocks.member }))
vi.mock('@/actions/expenses', () => ({ getExpenses: mocks.expenses }))
import { getCleaningByEmployee, getCleaningCostReport, getProfitabilityReport } from '@/actions/reports'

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
