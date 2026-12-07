'use client'

import { useId, useState, useTransition } from 'react'
import { ListFilter } from 'lucide-react'
import { getLaundryReport, type LaundryFortnight, type LaundryReportData, type LaundryRow } from '@/actions/reports'
import { toast } from '@/components/ui/feedback'
import { setApartmentIncluded, useLaundryExclusions } from './laundry-exclusions'
import { MONTHS, fmtCOP, PeriodNav, ExportCsvButton, ReportTable, type Column } from './shared'

interface Props {
  initialReport: LaundryReportData
  initialYear: number
  initialMonth: number
  initialFortnight: LaundryFortnight
}

type Period = LaundryFortnight | 'month'
type PeriodRow = LaundryRow & { checkouts: number; totalCycles: number | null; total: number | null }

function formatAmount(value: number | null): string {
  return value === null ? 'Pendiente' : fmtCOP(value)
}

export function LaundryReport({ initialReport, initialYear, initialMonth, initialFortnight }: Props) {
  const [{ year, month, report }, setReport] = useState({ year: initialYear, month: initialMonth, report: initialReport })
  const [period, setPeriod] = useState<Period>(initialFortnight)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const filtersId = useId()
  const exclusions = useLaundryExclusions()
  const isCurrentMonth = year === initialYear && month === initialMonth
  const { pricePerCycle } = report
  const monthTitle = `${MONTHS[month - 1]} ${year}`
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const isMonth = period === 'month'
  const periodTitle = isMonth ? monthTitle : `${period}.ª quincena de ${monthTitle}`
  const options: { id: Period; label: string; name: string }[] = [
    { id: 1, label: '1–15', name: 'Primera quincena' },
    { id: 2, label: `16–${lastDay}`, name: 'Segunda quincena' },
    { id: 'month', label: 'Mes completo', name: 'Mes completo' },
  ]
  const fortnights: LaundryFortnight[] = period === 'month' ? [1, 2] : [period]
  const scopes = fortnights.map(fortnight => {
    const key = `${year}-${month}-${fortnight}`
    return {
      key,
      index: fortnight - 1,
      label: fortnight === 1 ? '1–15' : `16–${lastDay}`,
      name: fortnight === 1 ? 'primera quincena' : 'segunda quincena',
      excluded: new Set(exclusions[key] ?? []),
    }
  })
  const eligibleRows = report.rows.filter(row => scopes.some(scope => row.checkouts_by_fortnight[scope.index] > 0))
  const rows: PeriodRow[] = eligibleRows.flatMap(row => {
    const checkouts = scopes.reduce((count, scope) => scope.excluded.has(row.property_id)
      ? count
      : count + row.checkouts_by_fortnight[scope.index], 0)
    if (checkouts === 0) return []
    return [{
      ...row,
      checkouts,
      totalCycles: row.cycles_per_checkout === null ? null : row.cycles_per_checkout * checkouts,
      total: row.rate_per_checkout === null ? null : row.rate_per_checkout * checkouts,
    }]
  })
  const hiddenCount = eligibleRows.length - rows.length
  const checkouts = rows.reduce((sum, row) => sum + row.checkouts, 0)
  const totalCycles = rows.reduce((sum, row) => sum + (row.totalCycles ?? 0), 0)
  const total = rows.reduce((sum, row) => sum + (row.total ?? 0), 0)
  const pendingCheckouts = rows.reduce((sum, row) => sum + (row.total === null ? row.checkouts : 0), 0)
  const totalLabel = pendingCheckouts > 0 ? 'Subtotal con tarifa' : isMonth ? 'Total del mes' : 'Total quincena'
  const priceLabel = pricePerCycle === null ? 'Tarifa por ciclo pendiente' : `${fmtCOP(pricePerCycle)} por ciclo`
  const columns: Column<PeriodRow>[] = [
    {
      header: 'Apartamento',
      cell: row => (
        <>
          <span>{row.property_name}</span>
          <span className="mt-0.5 block text-[11px] font-normal leading-tight text-slate-600 md:hidden">
            {row.cycles_per_checkout ?? '—'} ciclos · {formatAmount(row.rate_per_checkout)} por salida
          </span>
        </>
      ),
    },
    { header: 'Salidas', numeric: true, cell: row => row.checkouts, total: checkouts },
    { header: 'Ciclos/salida', numeric: true, desktopOnly: true, cell: row => row.cycles_per_checkout ?? '—' },
    { header: 'Valor/salida', numeric: true, desktopOnly: true, cell: row => formatAmount(row.rate_per_checkout) },
    { header: 'Ciclos', numeric: true, cell: row => row.totalCycles ?? '—', total: totalCycles },
    { header: 'Total', numeric: true, cell: row => formatAmount(row.total), total: fmtCOP(total) },
  ]

  function navigate(delta: -1 | 1) {
    if (pending || (delta === 1 && isCurrentMonth)) return
    const target = new Date(Date.UTC(year, month - 1 + delta, 1))
    const nextYear = target.getUTCFullYear()
    const nextMonth = target.getUTCMonth() + 1

    startTransition(async () => {
      try {
        const nextReport = await getLaundryReport(nextYear, nextMonth)
        setReport({ year: nextYear, month: nextMonth, report: nextReport })
      } catch {
        toast.error('No se pudo cargar la lavandería de ese mes')
      }
    })
  }

  return (
    <div className="space-y-3">
      <PeriodNav
        title={monthTitle}
        subtitle="Lavandería por check-out"
        pending={pending}
        onPrev={() => navigate(-1)}
        onNext={() => navigate(1)}
        nextDisabled={pending || isCurrentMonth}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Período de lavandería"
             className="grid w-full grid-cols-3 rounded-xl border border-slate-200 bg-slate-50 p-0.5 sm:w-auto">
          {options.map(option => (
            <button key={option.id} type="button" aria-pressed={period === option.id}
                    aria-label={option.id === 'month' ? option.name : `${option.name}, ${option.label}`}
                    disabled={pending} onClick={() => setPeriod(option.id)}
                    className={`min-h-10 rounded-lg px-2 text-xs font-semibold sm:px-3 ${period === option.id
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'}`}>
              {option.id === 'month' ? option.label : `${option.id}.ª · ${option.label}`}
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <button type="button" aria-expanded={filtersOpen} aria-controls={filtersId}
                  onClick={() => setFiltersOpen(open => !open)} disabled={pending || report.rows.length === 0}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium
                             text-slate-900 shadow-sm hover:bg-slate-50 aria-expanded:border-indigo-300 disabled:opacity-50">
            <ListFilter size={16} aria-hidden="true" />
            Apartamentos
            {hiddenCount > 0 && <span className="text-xs text-indigo-700">({hiddenCount} {hiddenCount === 1 ? 'oculto' : 'ocultos'})</span>}
          </button>

          <ExportCsvButton
            kind={isMonth ? 'lavanderia' : `lavanderia-q${period}`} year={year} month={month} disabled={pending}
            headers={['Apartamento', 'Salidas', 'Ciclos por salida', 'Valor por ciclo', 'Valor por salida', 'Ciclos', totalLabel]}
            rows={rows.map(row => [
              row.property_name, row.checkouts, row.cycles_per_checkout, pricePerCycle ?? 'Pendiente',
              row.rate_per_checkout ?? 'Pendiente', row.totalCycles, row.total ?? 'Pendiente',
            ])}
            totals={[totalLabel, checkouts, null, null, null, totalCycles, total]}
          />
        </div>
      </div>

      <div id={filtersId} hidden={!filtersOpen || report.rows.length === 0}
           className="rounded-xl border border-slate-200 bg-white px-3 py-2">
        <p className="text-xs text-slate-600">
          Desmarca los apartamentos que lavan allí mismo. El filtro se guarda por quincena en este navegador.
        </p>
        <table className="mt-1 w-full text-sm">
          <caption className="sr-only">Apartamentos incluidos en el cálculo</caption>
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-600">
              <th scope="col" className="py-1 text-left">Apartamento</th>
              {scopes.map(scope => (
                <th key={scope.key} scope="col" className="w-16 px-1">{isMonth ? scope.label : 'Incluir'}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.map(row => (
              <tr key={row.property_id} className="border-b border-slate-100 last:border-0">
                <th scope="row" className="py-1 text-left font-medium">{row.property_name}</th>
                {scopes.map(scope => (
                  <td key={scope.key} className="text-center">
                    <label className="inline-flex h-9 w-full cursor-pointer items-center justify-center">
                      <input type="checkbox" checked={!scope.excluded.has(row.property_id)} disabled={pending}
                             aria-label={`${row.property_name}, ${scope.name}`}
                             onChange={event => setApartmentIncluded(scope.key, row.property_id, event.target.checked)}
                             className="size-4 accent-indigo-600" />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl
                                         border border-indigo-100 bg-indigo-50 px-3 py-2">
        <p className="text-sm font-semibold text-indigo-950">
          {totalLabel} <strong className="ml-1 tabular-nums">{fmtCOP(total)}</strong>
        </p>
        <p className="text-xs tabular-nums text-slate-700">{checkouts} salidas · {totalCycles} ciclos · {priceLabel}</p>
        {pendingCheckouts > 0 && (
          <p className="w-full text-xs font-medium text-amber-800">Salidas con tarifa pendiente · {pendingCheckouts}</p>
        )}
      </div>

      {rows.length > 0 ? (
        <>
          <ReportTable compact caption={`Lavandería por apartamento, ${periodTitle}`}
                       columns={columns} rows={rows} rowKey={row => row.property_id} totalLabel={totalLabel} />
          <p className="text-xs text-slate-600">Valor por salida = ciclos por salida × valor por ciclo</p>
        </>
      ) : (
        <p className="py-6 text-center text-sm text-slate-600">
          {hiddenCount > 0 ? 'Todos los apartamentos con salidas están ocultos.' : 'Sin salidas confirmadas en este período.'}
        </p>
      )}
    </div>
  )
}
