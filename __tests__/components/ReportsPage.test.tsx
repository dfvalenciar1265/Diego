import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fakeDb } from '../helpers/fake-db'
import ReportsPage from '@/app/(app)/reports/page'
import { getProperties } from '@/actions/properties'

const mocks = vi.hoisted(() => ({ db: vi.fn(), member: vi.fn(), downloadCsv: vi.fn(), tab: '' }))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.db }))
vi.mock('@/lib/auth', () => ({ getCurrentMember: mocks.member }))
vi.mock('@/actions/expenses', () => ({ getExpenses: async () => [] }))
vi.mock('@/lib/csv', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/csv')>(),
  downloadCsv: mocks.downloadCsv,
}))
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
      status: 'confirmed', source: 'airbnb', amount: 300000 }],
  }))
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
  mocks.downloadCsv.mockClear()
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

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

it.each(['laundry', 'expenses'])('abre Lavandería con seis pestañas desde ?tab=%s', async tab => {
  mocks.tab = tab
  vi.stubEnv('AIRADMIN_LAUNDRY_CYCLE_COP', '11000')
  render(await ReportsPage())
  const tabs = within(screen.getByRole('tablist', { name: 'Reportes' }))
  expect(tabs.getAllByRole('tab')).toHaveLength(6)
  expect(tabs.getByRole('tab', { name: 'Lavandería', selected: true })).toBeInTheDocument()
  expect(tabs.queryByRole('tab', { name: 'Gastos' })).not.toBeInTheDocument()

  expect(screen.getByRole('button', { name: /Primera quincena/, pressed: true })).toBeInTheDocument()
  const table = within(screen.getByRole('table', { name: /1\.ª quincena de Diciembre 2026/ }))
  expect(table.queryByRole('columnheader', { name: 'Habitaciones' })).not.toBeInTheDocument()
  const row = within(table.getByRole('row', { name: /Apto 1303B/ }))
  expect(row.getAllByRole('cell').map(cell => cell.textContent))
    .toEqual(['1', '3', '$33.000', '3', '$33.000'])
  expect(screen.getByText(/\$11\.000 por ciclo/)).toBeInTheDocument()
  expect(screen.getByText('Valor por salida = ciclos por salida × valor por ciclo')).toBeInTheDocument()
})

it('excluye apartamentos solo en la quincena seleccionada y actualiza el CSV', async () => {
  mocks.tab = 'laundry'
  vi.stubEnv('AIRADMIN_LAUNDRY_CYCLE_COP', '11000')
  const marina = '823591d2-e4a9-4893-bd01-f1394a38545d'
  const crespo = '2be6deec-8061-453e-b1ae-ce0bd177fadd'
  const stay = { guest_name: 'Huésped sintético', check_in: '2026-12-01', status: 'confirmed', source: 'airbnb', amount: 300000 }
  mocks.db.mockResolvedValue(fakeDb({
    reservations: [
      { ...stay, id: 'torres-q1', property_id: torres, property: { name: 'Torres sintético' }, check_out: '2026-12-15' },
      { ...stay, id: 'torres-q2', property_id: torres, property: { name: 'Torres sintético' }, check_out: '2026-12-16' },
      { ...stay, id: 'marina-q1', property_id: marina, property: { name: 'Marina sintética' }, check_out: '2026-12-10' },
      { ...stay, id: 'crespo-q1', property_id: crespo, property: { name: 'Crespo sintético' }, check_out: '2026-12-12' },
    ],
  }))
  const view = render(await ReportsPage())
  const report = () => within(screen.getByRole('table', { name: /Lavandería por apartamento/ }))
  const openFilters = () => fireEvent.click(screen.getByRole('button', { name: /^Apartamentos/ }))

  expect(report().getByRole('row', { name: /Total quincena/ })).toHaveTextContent('$66.000')
  openFilters()
  fireEvent.click(screen.getByRole('checkbox', { name: /Torres sintético, primera quincena/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: /Marina sintética, primera quincena/ }))
  expect(report().queryByRole('row', { name: /Torres|Marina/ })).not.toBeInTheDocument()
  expect(report().getByRole('row', { name: /Total quincena/ })).toHaveTextContent('$11.000')

  fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }))
  expect(mocks.downloadCsv).toHaveBeenCalledWith('reporte-lavanderia-q1-2026-12.csv', expect.stringContaining('Crespo sintético;1;1;11000;11000;1;11000'))
  const csv = mocks.downloadCsv.mock.calls[0][1]
  expect(csv).toContain('Total quincena;1;;;;1;11000')
  expect(csv).not.toMatch(/Torres|Marina|Habitaciones/)

  fireEvent.click(screen.getByRole('button', { name: /Segunda quincena/ }))
  expect(report().getByRole('row', { name: /Torres sintético/ })).toHaveTextContent('$33.000')
  expect(report().getByRole('row', { name: /Total quincena/ })).toHaveTextContent('$33.000')
  fireEvent.click(screen.getByRole('button', { name: 'Mes completo' }))
  expect(report().getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$44.000')

  view.unmount()
  render(await ReportsPage())
  expect(report().getByRole('row', { name: /Total quincena/ })).toHaveTextContent('$11.000')
  openFilters()
  fireEvent.click(screen.getByRole('checkbox', { name: /Torres sintético, primera quincena/ }))
  expect(report().getByRole('row', { name: /Total quincena/ })).toHaveTextContent('$44.000')
  expect(report().getByRole('row', { name: /Torres sintético/ })).toBeInTheDocument()
})
