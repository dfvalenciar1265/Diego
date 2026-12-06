'use client'

import { useState, useTransition } from 'react'
import { getLaundryReport, type LaundryRow } from '@/actions/reports'
import { toast } from '@/components/ui/feedback'
import { MONTHS, fmtCOP, PeriodNav, ExportCsvButton, ReportTable, type Column } from './shared'

interface Props {
  initialRows: LaundryRow[]
  initialYear: number
  initialMonth: number
}

export function LaundryReport({ initialRows, initialYear, initialMonth }: Props) {
  const [{ year, month, rows }, setReport] = useState({
    year: initialYear,
    month: initialMonth,
    rows: initialRows,
  })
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
        const nextRows = await getLaundryReport(nextYear, nextMonth)
        setReport({ year: nextYear, month: nextMonth, rows: nextRows })
      } catch {
        toast.error('No se pudo cargar la lavandería de ese mes')
      }
    })
  }

  const checkouts = rows.reduce((sum, row) => sum + row.checkouts, 0)
  const pendingCheckouts = rows.reduce((sum, row) => sum + (row.total === null ? row.checkouts : 0), 0)
  const total = rows.reduce((sum, row) => sum + (row.total ?? 0), 0)
  const totalLabel = pendingCheckouts > 0 ? 'Subtotal con tarifa' : 'Total de lavandería'
  const columns: Column<LaundryRow>[] = [
    { header: 'Apartamento', cell: row => row.property_name },
    { header: 'Habitaciones', numeric: true, cell: row => row.bedrooms ?? '—' },
    { header: 'Ciclos por salida', numeric: true, cell: row => row.cycles_per_checkout ?? '—' },
    { header: 'Check-outs', numeric: true, cell: row => row.checkouts, total: checkouts },
    { header: 'Tarifa por salida', numeric: true, cell: row => row.rate_per_checkout === null ? 'Pendiente' : fmtCOP(row.rate_per_checkout) },
    { header: 'Valor total', numeric: true, cell: row => row.total === null ? 'Pendiente' : fmtCOP(row.total), total: fmtCOP(total) },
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

      <ExportCsvButton
        kind="lavanderia" year={year} month={month} disabled={pending}
        headers={columns.map(column => column.header)}
        rows={rows.map(row => [
          row.property_name, row.bedrooms, row.cycles_per_checkout, row.checkouts,
          row.rate_per_checkout ?? 'Pendiente', row.total ?? 'Pendiente',
        ])}
        totals={[totalLabel, null, null, checkouts, null, total]}
      />

      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#64748b]">Sin check-outs confirmados en {period}</p>
      ) : (
        <>
          <div className="rounded-xl border border-[#e0e7ff] bg-[#eef2ff] px-4 py-4 text-center">
            <p className="text-xs font-semibold text-[#4338ca]">{totalLabel}</p>
            <p className="mt-1 text-2xl font-bold text-[#312e81]">{fmtCOP(total)}</p>
            <p className="mt-1 text-xs text-[#475569]">Check-outs confirmados del mes · {checkouts}</p>
            {pendingCheckouts > 0 && (
              <p className="mt-1 text-xs font-medium text-[#92400e]">Salidas con tarifa pendiente · {pendingCheckouts}</p>
            )}
          </div>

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
                  <dt className="text-[#64748b]">Tarifa por salida</dt>
                  <dd>{row.rate_per_checkout === null ? 'Pendiente' : fmtCOP(row.rate_per_checkout)}</dd>
                </dl>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
