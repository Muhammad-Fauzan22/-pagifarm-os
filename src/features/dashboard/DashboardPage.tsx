import { serverReady } from '@/app/serverReady';
import { auditText } from '@/domain/auditText';
import {forecastRemaining} from '@/domain/trainingProduce';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  Grid,
  Sprout,
  CalendarClock,
  AlertTriangle,
  Wallet,
  TrendingUp,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { db } from '@/repositories/local/db';
import { useApp } from '@/app/providers/AppContext';
import {
  calculateCashSummary,
  cashLedgerAmount,
  classifyHarvestReadiness,
} from '@/domain/calculations';
import { buildOperationalAlerts } from '@/domain/intelligence';
import {
  formatCurrency,
  formatDateShort,
  formatKg,
  formatNumber,
  formatPercent,
  getJakartaToday,
} from '@/utils/format';
import { Badge, Button, Card, KpiCard, LoadingState, PageHeader } from '@/components/ui';

import { OwnerAnnouncementCard } from '@/features/dashboard/OwnerAnnouncementCard';
import { DashboardAnalytics } from '@/features/dashboard/DashboardAnalytics';
import { TodayCards } from '@/features/dashboard/TodayCards';
import { useVisit } from '@/app/router/useVisit';
import { DashboardCalendarWidget } from '@/features/dashboard/DashboardCalendarWidget';
import { inDateRange, withRange, type DateRange } from '@/domain/dateRange';
import { capacityOn, holesByZone, openIncidentsIn, openTasksIn, plantsOn, positionDate, receivableOn } from '@/domain/positionAt';
import { Dated } from '@/components/ui/DateMenu';

const CHART_COLORS = ['#164B35', '#3D9B65', '#68B48A', '#B7791F', '#2865AC', '#C43D3D'];

const NO_HISTORY = 'Riwayat meja tidak tersimpan untuk tanggal ini';

export const DashboardPage: React.FC = () => {
  // Di HP grafik dibuka lewat tombol agar ringkasan dan peringatan cepat terlihat.
  const [allAlerts, setAllAlerts] = useState(false);
  const [charts, setCharts] = useState(() => window.matchMedia?.('(max-width:639px)').matches ? 0 : 1);
  const visit = useVisit();
  const { can } = useApp();
  const today = getJakartaToday();

  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const harvests = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const monitoring = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const incidents = useLiveQuery(() => db.incidents.toArray(), []);
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const inventory = useLiveQuery(() => db.inventoryItems.toArray(), []);
  const invoices = useLiveQuery(() => db.invoices.toArray(), []);
  const payments = useLiveQuery(() => db.payments.toArray(), []);
  const accounts = useLiveQuery(() => db.financialAccounts.toArray(), []);
  const transactions = useLiveQuery(() => db.cashTransactions.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const auditLogs = useLiveQuery(() => db.auditLogs.orderBy('createdAt').reverse().limit(3).toArray(), []);

  if (!areas || !cycles || !harvests || !monitoring || !incidents || !tasks || !inventory || !invoices || !payments || !accounts || !transactions || !staff) {
    return <LoadingState label="Menghitung ringkasan dashboard..." />;
  }

  const activeCycles = cycles.filter(
    (c) => !c.isArchived && c.status !== 'SELESAI' && c.status !== 'GAGAL'
  );
  /** Ringkasan mengikuti periodenya; saldo dan keadaan memakai posisi pada tanggal akhir. */
  const summaryFor = (periodRange: DateRange) => {
    const estHarvestMonthKg =
      cycles
        .filter(
          (c) =>
            !c.isArchived &&
            c.status !== 'GAGAL' &&
            inDateRange(c.originalEstimatedHarvestDate, periodRange) &&
            c.originalEstimatedNetGrams !== null
        )
        .reduce((s, c) => s + (forecastRemaining(c,harvests) ?? 0), 0) / 1000;

    const actualHarvestMonthKg =
      harvests
        .filter((h) => inDateRange(h.harvestDate, periodRange))
        .reduce((s, h) => s + h.saleableWeightGrams, 0) / 1000;
    const at = positionDate(periodRange, today);
    return { at, estHarvestMonthKg, actualHarvestMonthKg, capStats: capacityOn(areas, at, today), plants: plantsOn(cycles, harvests, at, today),
      incidents: openIncidentsIn(incidents, periodRange), tasks: openTasksIn(tasks, periodRange) };
  };
  const harvestCharts = (periodRange: DateRange) => {
    const periodHarvests = harvests.filter(
      (h) => h.harvestDate >= periodRange.start && h.harvestDate <= periodRange.end
    );
    const periodGross = periodHarvests.reduce((s, h) => s + h.grossWeightGrams, 0);
    const periodRejected = periodHarvests.reduce((s, h) => s + h.rejectedWeightGrams, 0);
    const periodLoss = periodHarvests.reduce((s, h) => s + h.lossWeightGrams, 0);

    // Chart 1: Estimate vs Actual by crop
    const cropMap = new Map<string, { name: string; estimasiKg: number; realisasiKg: number }>();
    cycles
      .filter((c) => !c.isArchived && c.status !== 'GAGAL' && inDateRange(c.originalEstimatedHarvestDate, periodRange))
      .forEach((c) => {
        const key = c.varietyNameSnapshot;
        const cur = cropMap.get(key) ?? { name: key, estimasiKg: 0, realisasiKg: 0 };
        cur.estimasiKg += (c.originalEstimatedNetGrams ?? 0) / 1000;
        cropMap.set(key, cur);
      });
    periodHarvests.forEach((h) => {
      const cycle = cycles.find((c) => c.id === h.plantingCycleId);
      const key = cycle?.varietyNameSnapshot ?? 'Lainnya';
      const cur = cropMap.get(key) ?? { name: key, estimasiKg: 0, realisasiKg: 0 };
      cur.realisasiKg += h.saleableWeightGrams / 1000;
      cropMap.set(key, cur);
    });
    const estVsActualData = Array.from(cropMap.values()).map((d) => ({
      ...d,
      estimasiKg: Number(d.estimasiKg.toFixed(1)),
      realisasiKg: Number(d.realisasiKg.toFixed(1)),
    }));

    // Kelompokkan seluruh catatan pada periode (harian untuk 1 bulan, bulanan untuk lebih).
    const daily = periodRange.start.slice(0, 7) === periodRange.end.slice(0, 7);
    const trendMap = new Map<string, { saleable: number; reject: number }>();
    for (const h of periodHarvests) {
      const key = daily ? h.harvestDate : h.harvestDate.slice(0, 7);
      const row = trendMap.get(key) ?? { saleable: 0, reject: 0 };
      row.saleable += h.saleableWeightGrams;
      row.reject += h.rejectedWeightGrams + h.lossWeightGrams;
      trendMap.set(key, row);
    }
    const trendData = [...trendMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, row]) => ({
      month: daily ? formatDateShort(key) : key,
      layakKg: row.saleable / 1000,
      rejectKg: row.reject / 1000,
    }));

    // Chart 4: Quality / Reject breakdown
    const qualityPie = [
      { name: 'Layak Jual', value: Number(((periodGross - periodRejected - periodLoss) / 1000).toFixed(1)) },
      { name: 'Reject', value: Number((periodRejected / 1000).toFixed(1)) },
      { name: 'Susut', value: Number((periodLoss / 1000).toFixed(1)) },
    ].filter((x) => x.value > 0);
    return { estVsActualData, trendData, qualityPie };
  };

  // Harvest agenda (overdue, ready, approaching next 7 days)
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const allAgenda = activeCycles
    .map((c) => ({
      cycle: c,
      readiness: classifyHarvestReadiness(c.originalEstimatedHarvestDate, today, 3),
    }))
    .filter((x) => x.readiness === 'overdue' || x.readiness === 'ready' || x.readiness === 'approaching')
    .sort((a, b) =>
      (a.cycle.originalEstimatedHarvestDate ?? '9999').localeCompare(
        b.cycle.originalEstimatedHarvestDate ?? '9999'
      )
    );
  const agendaCycles = allAgenda.slice(0, 6), harvestAgendaTotal = allAgenda.length;

  // Alerts
  const alerts = buildOperationalAlerts({
    crops: serverReady ? crops : undefined,
    todayJakarta: today,
    areas,
    plantingCycles: cycles,
    monitoringLogs: monitoring,
    incidents,
    tasks,
    inventoryItems: inventory,
    invoices,
  });

  // Financial summary (only authorized roles)
  const canSeeFinance = can('finance.view');
  const financeFor = (periodRange: DateRange) => {
    const periodTx = transactions.filter(
      (t) => t.transactionDate >= periodRange.start && t.transactionDate <= periodRange.end
    );
    const cashSummary = calculateCashSummary(accounts, periodTx);
    const totalReceivables = receivableOn(invoices, payments, positionDate(periodRange, today), today);

    const expenseByCat = new Map<string, number>();
    periodTx
      .filter((t) => t.type === 'PENGELUARAN' && t.approvalStatus === 'DISETUJUI')
      .forEach((t) => expenseByCat.set(t.category, (expenseByCat.get(t.category) ?? 0) + cashLedgerAmount(t)));
    const expenseChartData = Array.from(expenseByCat.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    return { cashSummary, totalReceivables, expenseChartData: expenseChartData.slice(0, 6), expenseCategories: expenseChartData.length };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Keadaan kebun hari ini, lalu ringkasannya."
      />

      <OwnerAnnouncementCard />

      <TodayCards today={today} problems={alerts.filter((a) => a.severity !== 'info').length} />

      <DashboardCalendarWidget />

      {/* Section A — Primary KPIs */}
      <Dated title="Ringkasan kebun" desc="Kapasitas dan tanaman aktif adalah posisi pada tanggal akhir.">{range => { const { at, estHarvestMonthKg, actualHarvestMonthKg, capStats, plants, incidents: openIncidents, tasks: openTasks } = summaryFor(range); return (
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Indikator utama">
        {visit('/area-tanam') && <KpiCard
          label="Total Area Tanam"
          value={capStats ? formatNumber(capStats.verifiedAreasCount) : '—'}
          sublabel={capStats ? `${capStats.unverifiedAreasCount} area belum terverifikasi` : NO_HISTORY}
          icon={<Grid className="w-4 h-4" />}
          onClick={visit('/area-tanam')}
        />}
        {visit('/peta-kebun') && <KpiCard
          label="Kapasitas Terverifikasi"
          value={capStats ? `${formatNumber(capStats.totalVerifiedCapacity)} lubang` : '—'}
          sublabel={capStats ? `Utilisasi ${formatPercent(capStats.overallUtilizationPct)}` : NO_HISTORY}
          tone="info"
          onClick={visit('/peta-kebun')}
        />}
        {visit('/penanaman') && <KpiCard
          label="Tanaman Aktif"
          value={plants.plants === null ? '—' : formatNumber(plants.plants)}
          sublabel={plants.unknown ? `${plants.unknown} siklus tidak menyimpan tanggal perubahannya` : plants.incomplete ? `${plants.incomplete} siklus: populasi belum lengkap` : `${plants.active} siklus tanam aktif`}
          tone="success"
          icon={<Sprout className="w-4 h-4" />}
          onClick={visit('/penanaman')}
        />}
        {visit(withRange('/temuan', range)) && <KpiCard
          label="Temuan Belum Selesai"
          value={formatNumber(openIncidents.length)}
          sublabel={`${openIncidents.filter((i) => i.riskLevel === 'TINGGI').length} risiko tinggi`}
          tone={openIncidents.some((i) => i.riskLevel === 'TINGGI') ? 'danger' : 'warning'}
          icon={<AlertTriangle className="w-4 h-4" />}
          onClick={visit(withRange('/temuan', range))}
        />}
        {visit(withRange('/estimasi-panen', range)) && <KpiCard
          label="Sisa Estimasi Panen Periode"
          value={formatKg(estHarvestMonthKg)}
          sublabel="Target neto dikurangi panen dan sayur pelatihan"
          icon={<CalendarClock className="w-4 h-4" />}
          onClick={visit(withRange('/estimasi-panen', range))}
        />}
        {visit(withRange('/realisasi-panen', range)) && <KpiCard
          label="Realisasi Panen Periode"
          value={formatKg(actualHarvestMonthKg)}
          sublabel="Total berat layak jual"
          tone="success"
          icon={<TrendingUp className="w-4 h-4" />}
          onClick={visit(withRange('/realisasi-panen', range))}
        />}
        {visit(withRange('/monitoring', range)) && <KpiCard
          label="Monitoring Periode"
          value={formatNumber(monitoring.filter((m) => inDateRange(m.inspectionDate, range)).length)}
          sublabel="Catatan inspeksi shift pagi/sore"
          onClick={visit(withRange('/monitoring', range))}
        />}
        {visit(withRange('/tugas', range)) && <KpiCard
          label="Tugas Belum Selesai"
          value={formatNumber(openTasks.length)}
          sublabel={`${openTasks.filter((t) => t.dueDate < at).length} melewati tenggat`}
          onClick={visit(withRange('/tugas', range))}
        />}
      </section>
      ); }}</Dated>

      {/* Section B — Production Charts */}
      {charts > 0 && <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {can('forecast.view') && <Card><Dated to="/estimasi-panen" title="Estimasi vs Realisasi Panen (kg)" desc="Perbandingan per komoditas pada periode terpilih">{range => { const { estVsActualData } = harvestCharts(range); return (<>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={estVsActualData} margin={{ top: 8, right: 8, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#53675C' }} angle={-18} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#53675C' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="estimasiKg" name="Target Neto Awal (kg)" fill="#A8D5B5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="realisasiKg" name="Realisasi Layak (kg)" fill="#164B35" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>); }}</Dated></Card>}

        {can('harvest.view') && <Card><Dated to="/realisasi-panen" title="Tren Hasil Panen Periode" desc="Berat layak jual dibandingkan reject & susut (kg)">{range => { const { trendData } = harvestCharts(range); return (<>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#53675C' }} />
                <YAxis tick={{ fontSize: 11, fill: '#53675C' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="layakKg" name="Layak Jual (kg)" stroke="#164B35" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="rejectKg" name="Reject & Susut (kg)" stroke="#C43D3D" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>); }}</Dated></Card>}

        {can('map.view') && <Card><Dated to="/peta-kebun" title="Distribusi Lubang Terisi per Zona" desc="Posisi pada tanggal akhir">{range => { const zoneData = holesByZone(areas, cycles, harvests, positionDate(range, today), today); if (!zoneData) return <div className="h-[240px] flex items-center justify-center text-sm text-ink-muted text-center">Sebagian siklus tanam tidak menyimpan tanggal selesainya, jadi posisi pada tanggal ini belum bisa dihitung.</div>; return (<>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneData} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#53675C' }} />
                <YAxis tick={{ fontSize: 11, fill: '#53675C' }} />
                <Tooltip />
                <Bar dataKey="value" name="Lubang Terisi" fill="#3D9B65" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>); }}</Dated></Card>}

        {can('harvest.view') && <Card><Dated to="/realisasi-panen" title="Komposisi Kualitas Panen" desc="Bagian layak jual, reject, dan susut">{range => { const { qualityPie } = harvestCharts(range); return (<>
          {qualityPie.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-sm text-ink-muted">
              Belum ada panen tercatat pada periode ini.
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={qualityPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={2}
                  >
                    {qualityPie.map((_, i) => (
                      <Cell key={i} fill={['#164B35', '#C43D3D', '#B7791F'][i]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => `${formatNumber(v, 1)} kg`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </>); }}</Dated></Card>}
      </section>}

      {charts > 1 && <DashboardAnalytics harvests={harvests} monitoring={monitoring} incidents={incidents} transactions={transactions}/>}
      <Button variant="outline" aria-expanded={charts > 1} onClick={() => setCharts(charts > 1 ? 0 : charts + 1)}>
        {charts === 0 ? 'Tampilkan grafik' : charts === 1 ? 'Tampilkan grafik lainnya' : 'Sembunyikan grafik'}
      </Button>

      {/* Section C & D — Harvest Agenda + Operational Health */}
      <section id="peringatan" className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-ink">Agenda Panen Terdekat</h2>
            {visit('/estimasi-panen') && <button
              type="button"
              onClick={visit('/estimasi-panen')}
              className="text-xs font-medium text-forest hover:underline inline-flex items-center gap-1"
            >
              Lihat semua ({harvestAgendaTotal}) <ArrowRight className="w-3.5 h-3.5" />
            </button>}
          </div>
          {agendaCycles.length === 0 ? (
            <p className="text-sm text-ink-muted py-6 text-center">
              Tidak ada jadwal panen mendesak dalam 3 hari ke depan.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {agendaCycles.map(({ cycle, readiness }) => (
                <div key={cycle.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-ink">
                        {areaById.get(cycle.areaId)?.code ?? '—'}
                      </span>
                      <span className="text-sm text-ink-secondary truncate">
                        {cycle.varietyNameSnapshot}
                      </span>
                      <Badge
                        tone={
                          readiness === 'overdue'
                            ? 'danger'
                            : readiness === 'ready'
                            ? 'forest'
                            : 'warning'
                        }
                      >
                        {readiness === 'overdue'
                          ? 'Terlambat'
                          : readiness === 'ready'
                          ? 'Hari Ini'
                          : 'Segera'}
                      </Badge>
                    </div>
                    <div className="text-xs text-ink-muted mt-0.5">
                      {formatDateShort(cycle.originalEstimatedHarvestDate)} · PIC:{' '}
                      {staffById.get(cycle.responsibleId)?.fullName ?? '—'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold tabular-nums text-ink">
                      {cycle.originalEstimatedNetGrams !== null
                        ? formatKg((forecastRemaining(cycle,harvests)??0) / 1000)
                        : 'Belum lengkap'}
                    </div>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      {formatNumber(cycle.transplantedPlants)} tan. saat pindah
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-ink">Kesehatan Operasional & Peringatan</h2>
            <Badge tone="neutral">{alerts.length} aktif</Badge>
          </div>
          {alerts.length === 0 ? (
            <div className="py-8 text-center text-sm text-status-success flex flex-col items-center gap-2">
              <CheckCircle2 className="w-6 h-6" />
              <span>Seluruh indikator operasional berada dalam kondisi baik.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {(allAlerts ? alerts : alerts.slice(0, 6)).map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={visit(alert.linkPath)}
                  className="w-full text-left p-3 rounded-input border border-line hover:bg-canvas transition-colors flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={
                          alert.severity === 'danger'
                            ? 'danger'
                            : alert.severity === 'warning'
                            ? 'warning'
                            : 'info'
                        }
                      >
                        {alert.category}
                      </Badge>
                      <span className="text-sm font-medium text-ink">{alert.title}</span>
                    </div>
                    <p className="text-xs text-ink-secondary mt-1">{alert.detail}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-ink-muted shrink-0 mt-1" />
                </button>
              ))}
              {alerts.length > 6 && <Button variant="outline" size="sm" aria-expanded={allAlerts} onClick={() => setAllAlerts(!allAlerts)}>{allAlerts ? 'Ringkas' : `Lihat semua (${alerts.length})`}</Button>}
            </div>
          )}
        </Card>
      </section>

      {/* Section F — Financial Summary (RBAC gated) */}
      {canSeeFinance && (
        <section className="space-y-4" aria-label="Ringkasan keuangan">
          <Dated to="/arus-kas" title="Ringkasan Arus Kas" desc="Piutang adalah posisi pada tanggal akhir.">{range => { const { cashSummary, totalReceivables } = financeFor(range); return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <KpiCard
              label="Kas Masuk"
              value={formatCurrency(cashSummary.cashInflowIdr)}
              sublabel="Termasuk setoran modal jika ada"
              tone="success"
              icon={<Wallet className="w-4 h-4" />}
            />
            <KpiCard
              label="Kas Keluar"
              value={formatCurrency(cashSummary.cashOutflowIdr)}
              sublabel="Termasuk penarikan pemilik jika ada"
              tone="danger"
            />
            <KpiCard
              label="Pergerakan Kas Bersih"
              value={formatCurrency(cashSummary.netCashMovementIdr)}
              sublabel="Bukan laba akuntansi"
              tone={cashSummary.netCashMovementIdr >= 0 ? 'success' : 'warning'}
            />
            <KpiCard
              label="Piutang Belum Tertagih"
              value={totalReceivables === null ? '—' : formatCurrency(totalReceivables)}
              sublabel={totalReceivables === null ? 'Riwayat sebagian invoice tidak lengkap' : 'Seluruh invoice yang belum lunas'}
              tone={totalReceivables === null || totalReceivables > 0 ? 'warning' : 'success'}
              onClick={visit('/piutang')}
            />
          </div>
          ); }}</Dated>

          <Card><Dated to="/pengeluaran" title="Pengeluaran Terbesar" level={3}>{range => { const { expenseChartData, expenseCategories } = financeFor(range); return expenseChartData.length ? (<>
              {expenseCategories > 6 && <p className="text-xs text-ink-secondary mb-2">6 terbesar dari {expenseCategories} kategori. Klik judul untuk semuanya.</p>}
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={expenseChartData} layout="vertical" margin={{ top: 4, right: 20, left: 20, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#53675C' }} tickFormatter={(v) => `${Math.round(v / 1000)}rb`} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#53675C' }} width={95} />
                    <Tooltip formatter={(v: number) => formatCurrency(v)} />
                    <Bar dataKey="value" name="Pengeluaran" fill="#164B35" radius={[0, 4, 4, 0]}>
                      {expenseChartData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>) : <p className="py-8 text-center text-sm text-ink-muted">Belum ada pengeluaran pada periode ini.</p>; }}</Dated></Card>
        </section>
      )}

      {/* Section E — Recent Activity */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-ink">Aktivitas Terbaru</h2>
          {can('audit.view') && (
            <button
              type="button"
              onClick={visit('/riwayat-aktivitas')}
              className="text-xs font-medium text-forest hover:underline"
            >
              Semua riwayat
            </button>
          )}
        </div>
        {!auditLogs || auditLogs.length === 0 ? (
          <p className="text-sm text-ink-muted py-4">Belum ada aktivitas tercatat.</p>
        ) : (
          <div className="divide-y divide-line">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="text-sm text-ink">{auditText(log)}</span>
                  <div className="text-xs text-ink-muted">oleh {log.actorName}</div>
                </div>
                <span className="text-xs text-ink-muted shrink-0">
                  {formatDateShort(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default DashboardPage;
