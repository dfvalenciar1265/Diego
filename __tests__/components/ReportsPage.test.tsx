import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fakeDb } from '../helpers/fake-db'
import ReportsPage from '@/app/(app)/reports/page'
import { getProperties } from '@/actions/properties'

const mocks = vi.hoisted(() => ({ db: vi.fn(), member: vi.fn(), tab: '' }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.db }))
vi.mock('@/lib/auth', () => ({ getCurrentMember: mocks.member }))
vi.mock('@/actions/expenses', () => ({ getExpenses: async () => [] }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mocks.tab ? { tab: mocks.tab } : {}),
  redirect: () => { throw new Error('Redirección sintética') },
}))

const torres = '4b10f347-cf1b-4b89-81b6-b73c41d697a3'
const name = 'Apto 1303B'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-05T17:00:00Z'))
  mocks.member.mockResolvedValue({ role: 'admin' })
  mocks.db.mockResolvedValue(fakeDb({
    properties: [
      { id: 'unknown', name: 'Otro apartamento sintético', active: true },
      { id: torres, name, active: true },
      { id: 'palmetto', name: 'Palmetto 1001', active: true },
    ],
    tasks: [{ id: 'aseo', property_id: torres, property: { name }, type: 'cleaning',
      status: 'done', scheduled_for: '2026-12-03', completed_at: '2026-12-03T17:00:00Z',
      cost: null, assigned_to: 'empleada', assignee: { name: 'Empleada sintética' } }],
    reservations: [{ id: 'reserva', property_id: torres, property: { name },
      guest_name: 'Huésped sintético', check_in: '2026-12-01', check_out: '2026-12-03',
      status: 'confirmed', amount: 300000 }],
  }))
})
afterEach(() => { cleanup(); vi.useRealTimers() })

it.each(['cleaning_costs', 'employee', 'profitability'])('muestra la tarifa vigente de 1303B en Reportes: %s', async tab => {
  mocks.tab = tab
  render(await ReportsPage())
  const panel = within(screen.getByRole('tabpanel'))
  expect(panel.getAllByText(/Apto 1303B/).length).toBeGreaterThan(0)
  expect(panel.queryByText('Apto 1303')).not.toBeInTheDocument()
  expect(panel.getAllByText(/\$55\.000/).length).toBeGreaterThan(0)
  if (tab === 'profitability') expect(panel.getAllByText(/\$245\.000/).length).toBeGreaterThan(0)
})

it('conserva el orden del apartamento por ID después de renombrarlo', async () => {
  expect((await getProperties(true)).map(p => p.name))
    .toEqual(['Palmetto 1001', name, 'Otro apartamento sintético'])
})
