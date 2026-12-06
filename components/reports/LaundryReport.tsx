'use client'

import { useState, useTransition } from 'react'
import { getLaundryReport, type LaundryReportData, type LaundryRow } from '@/actions/reports'
import { toast } from '@/components/ui/feedback'
import { MONTHS, fmtCOP, PeriodNav, ExportCsvButton, ReportTable, type Column } from './shared'

interface Props {
  initialReport: LaundryReportData
  initialYear: number
  initialMonth: number
}

export function LaundryReport({ initialReport, initialYear, initialMonth }: Props) {
  const [{ year, month, report }, setReport] = useState({ year: initialYear, month: initialMonth, report: initialReport })
  const { pricePerCycle, rows } = report
  const [pending, startTransition] = useTransition()
  const isCurrentMonth = year === initialYear && month === initialMonth
  const period = `${MONTHS[month - 1]} ${year}`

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

  const checkouts = rows.reduce((sum, row) => sum + row.checkouts, 0)
  const pendingCheckouts = rows.reduce((sum, row) => sum + (row.total === null ? row.checkouts : 0), 0)
  const totalCycles = rows.reduce((sum, row) => sum + (row.total_cycles ?? 0), 0)
  const total = rows.reduce((sum, row) => sum + (row.total ?? 0), 0)
  const priceLabel = pricePerCycle === null ? 'Pendiente' : fmtCOP(pricePerCycle)
  const totalLabel = pendingCheckouts > 0 ? 'Subtotal con tarifa' : 'Total de lavandería'
  const columns: Column<LaundryRow>[] = [
    { header: 'Apartamento', cell: row => row.property_name },
    { header: 'Habitaciones', numeric: true, cell: row => row.bedrooms ?? '—' },
    { header: 'Ciclos por salida', numeric: true, cell: row => row.cycles_per_checkout ?? '—' },
    { header: 'Valor por ciclo', numeric: true, cell: () => priceLabel },
    { header: 'Valor por check-out', numeric: true, cell: row => row.rate_per_checkout === null ? 'Pendiente' : fmtCOP(row.rate_per_checkout) },
    { header: 'Check-outs', numeric: true, cell: row => row.checkouts, total: checkouts },
    { header: 'Ciclos del mes', numeric: true, cell: row => row.total_cycles ?? '—', total: totalCycles },
    { header: 'Total del mes', numeric: true, cell: row => row.total === null ? 'Pendiente' : fmtCOP(row.total), total: fmtCOP(total) },
  ]

  return (
    <div className="space-y-4">
      <PeriodNav
        title={period}
        subtitle="Lavandería por check-out"
        pending={pending}
        onPrev={() => navigate(-1)}
        onNext={() => navigate(1)}
        nextDisabled={pending || isCurrentMonth}
      />

      <div className="rounded-xl border border-[#e0e7ff] bg-[#eef2ff] px-4 py-4 text-center">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <p className="text-xs font-semibold text-[#4338ca]">Valor por ciclo</p>
            <p className="mt-1 text-lg font-bold text-[#312e81]">{priceLabel}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#4338ca]">Check-outs del mes</p>
            <p className="mt-1 text-lg font-bold text-[#312e81]">{checkouts}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#4338ca]">Ciclos del mes</p>
            <p className="mt-1 text-lg font-bold text-[#312e81]">{totalCycles}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#4338ca]">{totalLabel}</p>
            <p className="mt-1 text-lg font-bold text-[#312e81]">{fmtCOP(total)}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-[#475569]">Valor por check-out = ciclos por salida × valor por ciclo</p>
        {pendingCheckouts > 0 && (
          <p className="mt-1 text-xs font-medium text-[#92400e]">Salidas con tarifa pendiente · {pendingCheckouts}</p>
        )}
      </div>

      <ExportCsvButton
        kind="lavanderia" year={year} month={month} disabled={pending}
        headers={columns.map(column => column.header)}
        rows={rows.map(row => [
          row.property_name, row.bedrooms, row.cycles_per_checkout, pricePerCycle ?? 'Pendiente',
          row.rate_per_checkout ?? 'Pendiente', row.checkouts, row.total_cycles, row.total ?? 'Pendiente',
        ])}
        totals={[totalLabel, null, null, null, null, checkouts, totalCycles, total]}
      />

      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#64748b]">Sin check-outs confirmados en {period}</p>
      ) : (
        <>
          <ReportTable
            caption={`Lavandería por apartamento, ${period}`}
            columns={columns}
            rows={rows}
            rowKey={row => row.property_id}
            totalLabel={totalLabel}
          />

          <div className="space-y-2.5 md:hidden">
            {rows.map(row => (
              <div key={row.property_id} className="rounded-xl border border-[#e2e8f0] bg-white px-4 py-3 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-sm font-semibold text-[#0f172a]">{row.property_name}</p>
                  <span className="shrink-0 text-sm font-bold text-[#312e81]">
                    {row.total === null ? 'Pendiente' : fmtCOP(row.total)}
                  </span>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                  <dt className="text-[#64748b]">Habitaciones</dt><dd>{row.bedrooms ?? '—'}</dd>
                  <dt className="text-[#64748b]">Ciclos por salida</dt><dd>{row.cycles_per_checkout ?? '—'}</dd>
                  <dt className="text-[#64748b]">Check-outs</dt><dd>{row.checkouts}</dd>
                  <dt className="text-[#64748b]">Valor por check-out</dt>
                  <dd>{row.rate_per_checkout === null ? 'Pendiente' : fmtCOP(row.rate_per_checkout)}</dd>
                  <dt className="text-[#64748b]">Ciclos del mes</dt><dd>{row.total_cycles ?? '—'}</dd>
                </dl>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
