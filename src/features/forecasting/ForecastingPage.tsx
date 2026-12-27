import {forecastRemaining,trainingProduceGrams} from '@/domain/trainingProduce';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { classifyHarvestReadiness } from '@/domain/calculations';
import { addCalendarDays, formatDateShort, formatKg, formatNumber, getJakartaToday } from '@/utils/format';
import { Badge, Card, KpiCard, LoadingState, PageHeader, Select } from '@/components/ui';

import { SharedTable } from '@/components/ui/SharedTable';

const READINESS = {
  incomplete: ['warning', 'Belum Lengkap'], overdue: ['danger', 'Terlambat'], ready: ['forest', 'Siap Hari Ini'],
  approaching: ['warning', 'Mendekati'], growing: ['success', 'Pertumbuhan'],
} as const;
const ReadinessBadge: React.FC<{ value: string }> = ({ value }) => {
  const [tone, text] = READINESS[value as keyof typeof READINESS] ?? READINESS.growing;
  return <Badge tone={tone}>{text}</Badge>;
};

export const ForecastingPage: React.FC = () => {
  const today = getJakartaToday();
  const [windowFilter, setWindowFilter] = useState<'ALL' | 'OVERDUE' | 'READY' | 'INCOMPLETE'>('ALL');
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const harvests = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);

  if (!cycles || !areas || !staff || !harvests) return <LoadingState />;

  const areaById = new Map(areas.map((a) => [a.id, a]));
  const staffById = new Map(staff.map((s) => [s.id, s]));

  const active = cycles
    .filter((c) => !c.isArchived && c.status !== 'SELESAI' && c.status !== 'GAGAL')
    .map((c) => ({
      cycle: c,
      readiness: classifyHarvestReadiness(c.originalEstimatedHarvestDate, today, 3),
    }))
    .sort((a, b) =>
      (a.cycle.originalEstimatedHarvestDate ?? '9999').localeCompare(
        b.cycle.originalEstimatedHarvestDate ?? '9999'
      )
    );

  const weekEnd = addCalendarDays(today, 6);
  const d30End = addCalendarDays(today, 29);

  const overdue = active.filter((x) => x.readiness === 'overdue');
  const ready = active.filter((x) => x.readiness === 'ready');
  const thisWeekKg =
    active
      .filter(
        (x) =>
          x.cycle.originalEstimatedHarvestDate &&
          x.cycle.originalEstimatedHarvestDate >= today &&
          x.cycle.originalEstimatedHarvestDate <= weekEnd
      )
      .reduce((s, x) => s + (forecastRemaining(x.cycle,harvests) ?? 0), 0) / 1000;
  const next30Kg =
    active
      .filter(
        (x) =>
          x.cycle.originalEstimatedHarvestDate &&
          x.cycle.originalEstimatedHarvestDate >= today &&
          x.cycle.originalEstimatedHarvestDate <= d30End
      )
      .reduce((s, x) => s + (forecastRemaining(x.cycle,harvests) ?? 0), 0) / 1000;

  const filtered = active.filter(({ cycle, readiness }) => {
    if (windowFilter === 'OVERDUE') return readiness === 'overdue';
    if (windowFilter === 'READY') return readiness === 'ready';
    if (windowFilter === 'INCOMPLETE') return !cycle.forecastComplete;
    return true;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Estimasi Panen"
        subtitle="Dihitung dari jumlah tanaman × persentase hidup × bobot target, lalu dikurangi susut."
        actions={
          <div className="w-48">
            <Select
              aria-label="Filter rentang estimasi"
              value={windowFilter}
              onChange={(e) => setWindowFilter(e.target.value as typeof windowFilter)}
              options={[
                { value: 'ALL', label: 'Semua Siklus Aktif' },
                { value: 'OVERDUE', label: 'Terlambat Panen' },
                { value: 'READY', label: 'Siap Hari Ini' },
                { value: 'INCOMPLETE', label: 'Data Belum Lengkap' },
              ]}
            />
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Terlambat Panen" value={`${overdue.length} siklus`} tone={overdue.length > 0 ? 'danger' : 'success'} active={windowFilter === 'OVERDUE'} onClick={() => setWindowFilter(windowFilter === 'OVERDUE' ? 'ALL' : 'OVERDUE')} />
        <KpiCard label="Siap Hari Ini" value={`${ready.length} siklus`} tone="success" active={windowFilter === 'READY'} onClick={() => setWindowFilter(windowFilter === 'READY' ? 'ALL' : 'READY')} />
        <KpiCard label="Estimasi 7 Hari ke Depan" value={formatKg(thisWeekKg)} tone="info" />
        <KpiCard label="Estimasi 30 Hari ke Depan" value={formatKg(next30Kg)} />
      </div>

      <Card padding="none" className="overflow-x-auto">
        <SharedTable name="Prakiraan panen" date={x=>x.cycle.originalEstimatedHarvestDate} future rows={filtered} id={x=>x.cycle.id} label={x=>x.cycle.batchCode} locked={(_,c)=>'Kolom “'+c+'” dihitung otomatis dari catatan tanam. Ubah di halaman Penanaman.'}>{tools=><>{tools.cards(({cycle,readiness})=>({title:(areaById.get(cycle.areaId)?.code??'—')+' · '+cycle.varietyNameSnapshot,amount:cycle.originalEstimatedNetGrams!==null?formatKg((forecastRemaining(cycle,harvests)??0)/1000):'—',detail:`${formatDateShort(cycle.originalEstimatedHarvestDate)} · ${formatNumber(cycle.transplantedPlants)} tanaman · ${cycle.batchCode}`,badges:<ReadinessBadge value={readiness}/>}))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Target Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Area</th>
              <th className="text-left px-4 py-3 font-medium">Batch</th>
              <th className="text-left px-4 py-3 font-medium">Komoditas</th>
              <th className="text-right px-4 py-3 font-medium">Populasi</th>
              <th className="text-right px-4 py-3 font-medium">Est. Bruto</th>
              <th className="text-right px-4 py-3 font-medium">Est. Neto</th>
              <th className="text-left px-4 py-3 font-medium">PIC</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>{tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!filtered.length && <tr><td colSpan={11} className="p-6 text-center text-ink-secondary">{(cycles ?? []).length ? 'Tidak ada tanaman untuk pilihan ini.' : 'Belum ada perkiraan panen. Perkiraan muncul setelah pindah tanam dicatat di Penanaman.'}</td></tr>}
            {tools.view.map(({ cycle, readiness }) => (
              <tr key={cycle.id} {...tools.rowProps({cycle,readiness})}>{tools.cell({cycle,readiness})}
                <td className="px-4 py-2.5 font-medium">{formatDateShort(cycle.originalEstimatedHarvestDate)}</td>
                <td className="px-4 py-2.5 font-semibold">{areaById.get(cycle.areaId)?.code ?? '—'}</td>
                <td className="px-4 py-2.5">{cycle.batchCode}</td>
                <td className="px-4 py-2.5">{cycle.varietyNameSnapshot}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(cycle.transplantedPlants)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {cycle.originalEstimatedGrossGrams !== null ? formatKg(cycle.originalEstimatedGrossGrams / 1000) : '—'}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                  {cycle.originalEstimatedNetGrams !== null ? formatKg((forecastRemaining(cycle,harvests)??0) / 1000) : '—'}{trainingProduceGrams(cycle)>0&&<div className="text-xs text-ink-secondary">Pelatihan: −{formatKg(trainingProduceGrams(cycle)/1000)}</div>}
                </td>
                <td className="px-4 py-2.5 text-xs text-ink-secondary">
                  {staffById.get(cycle.responsibleId)?.fullName ?? '—'}
                </td>
                <td className="px-4 py-2.5">
                  <ReadinessBadge value={readiness} />
                </td>{tools.menuCell({cycle,readiness})}
              </tr>
            ))}
          </tbody>
        </table></>}</SharedTable>
      </Card>
    </div>
  );
};

export default ForecastingPage;
