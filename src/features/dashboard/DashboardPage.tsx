import { auditText } from '@/domain/auditText';
import {forecastRemaining} from '@/domain/trainingProduce';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  calculateRemainingActivePlantsDetailed,
  calculateConfirmedCapacity,
  calculateOutstandingReceivable,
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

import { DateRangeControls } from '@/components/ui/DateRangeControls';
import { OwnerAnnouncementCard } from '@/features/dashboard/OwnerAnnouncementCard';
import { DashboardAnalytics, ChartLink } from '@/features/dashboard/DashboardAnalytics';
import { DashboardCalendarWidget } from '@/features/dashboard/DashboardCalendarWidget';
import { useReportDateRange } from '@/components/ui/useReportDateRange';
import { inDateRange } from '@/domain/dateRange';

const CHART_COLORS = ['#164B35', '#3D9B65', '#68B48A', '#B7791F', '#2865AC', '#C43D3D'];

export const DashboardPage: React.FC = () => {
  // Di HP grafik dibuka lewat tombol agar ringkasan dan peringatan cepat terlihat.
  const [charts, setCharts] = useState(() => window.matchMedia?.('(max-width:639px)').matches ? 0 : 1);
  const navigate = useNavigate();
  const { can } = useApp();
  const [periodRange, setPeriodRange] = useReportDateRange();
  const periodLabel = `${formatDateShort(periodRange.start)} – ${formatDateShort(periodRange.end)}`;
  const today = getJakartaToday();

  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const harvests = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const monitoring = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const incidents = useLiveQuery(() => db.incidents.toArray(), []);
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const inventory = useLiveQuery(() => db.inventoryItems.toArray(), []);
  const invoices = useLiveQuery(() => db.invoices.toArray(), []);
  const accounts = useLiveQuery(() => db.financialAccounts.toArray(), []);
  const transactions = useLiveQuery(() => db.cashTransactions.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);
  const auditLogs = useLiveQuery(() => db.auditLogs.orderBy('createdAt').reverse().limit(3).toArray(), []);

  if (!areas || !cycles || !harvests || !monitoring || !incidents || !tasks || !inventory || !invoices || !accounts || !transactions || !staff) {
    return <LoadingState label="Menghitung ringkasan dashboard..." />;
  }

  const capStats = calculateConfirmedCapacity(areas);
  const activeCycles = cycles.filter(
    (c) => !c.isArchived && c.status !== 'SELESAI' && c.status !== 'GAGAL'
  );
  const populations=activeCycles.map(c=>calculateRemainingActivePlantsDetailed(c,harvests.filter(h=>h.plantingCycleId===c.id)));
  const incompletePopulation=populations.filter(p=>p.remaining===null||p.isInconsistent).length;
  const activePlants=incompletePopulation?null:populations.reduce((s,p)=>s+(p.remaining??0),0);
  const openIncidents = incidents.filter((i) => i.status !== 'SELESAI');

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

  // Chart 2: Plant distribution per zone
  const zoneMap = new Map<string, number>();
  areas.forEach((a) => {
    if (a.areaFunction !== 'production') return;
    zoneMap.set(`Zona ${a.zone}`, (zoneMap.get(`Zona ${a.zone}`) ?? 0) + a.occupiedHoles);
  });
  const zoneData = Array.from(zoneMap.entries()).map(([name, value]) => ({ name, value }));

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

  // Harvest agenda (overdue, ready, approaching next 7 days)
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const agendaCycles = activeCycles
    .map((c) => ({
      cycle: c,
      readiness: classifyHarvestReadiness(c.originalEstimatedHarvestDate, today, 3),
    }))
    .filter((x) => x.readiness === 'overdue' || x.readiness === 'ready' || x.readiness === 'approaching')
    .sort((a, b) =>
      (a.cycle.originalEstimatedHarvestDate ?? '9999').localeCompare(
        b.cycle.originalEstimatedHarvestDate ?? '9999'
      )
    )
    .slice(0, 6);

  // Alerts
  const alerts = buildOperationalAlerts({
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
  const periodTx = transactions.filter(
    (t) => t.transactionDate >= periodRange.start && t.transactionDate <= periodRange.end
  );
  const cashSummary = calculateCashSummary(accounts, periodTx);
  const totalReceivables = invoices.reduce((s, inv) => s + calculateOutstandingReceivable(inv), 0);

  const expenseByCat = new Map<string, number>();
  periodTx
    .filter((t) => t.type === 'PENGELUARAN' && t.approvalStatus === 'DISETUJUI')
    .forEach((t) => expenseByCat.set(t.category, (expenseByCat.get(t.category) ?? 0) + cashLedgerAmount(t)));
  const expenseChartData = Array.from(expenseByCat.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Manajemen"
        subtitle="Ringkasan operasional, produksi, kesehatan kebun, dan arus kas."
      />

      <OwnerAnnouncementCard />

      <DashboardCalendarWidget />

      <Card className="space-y-2">
        <DateRangeControls value={periodRange} onChange={setPeriodRange} />
        <p className="text-xs text-ink-muted">Periode aktif: {periodLabel}. Kapasitas, tanaman aktif, tugas, temuan terbuka, dan piutang menampilkan kondisi terkini.</p>
      </Card>

      {/* Section A — Primary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Indikator utama">
        <KpiCard
          label="Total Area Tanam"
          value={formatNumber(capStats.verifiedAreasCount)}
          sublabel={`${capStats.unverifiedAreasCount} area belum terverifikasi`}
          icon={<Grid className="w-4 h-4" />}
          onClick={() => navigate('/area-tanam')}
        />
        <KpiCard
          label="Kapasitas Terverifikasi"
          value={`${formatNumber(capStats.totalVerifiedCapacity)} lubang`}
          sublabel={`Utilisasi ${formatPercent(capStats.overallUtilizationPct)}`}
          tone="info"
          onClick={() => navigate('/peta-kebun')}
        />
        <KpiCard
          label="Tanaman Aktif"
          value={formatNumber(activePlants)}
          sublabel={incompletePopulation?`${incompletePopulation} siklus: populasi belum lengkap`:`${activeCycles.length} siklus tanam aktif`}
          tone="success"
          icon={<Sprout className="w-4 h-4" />}
          onClick={() => navigate('/penanaman')}
        />
        <KpiCard
          label="Temuan Belum Selesai"
          value={formatNumber(openIncidents.length)}
          sublabel={`${openIncidents.filter((i) => i.riskLevel === 'TINGGI').length} risiko tinggi`}
          tone={openIncidents.some((i) => i.riskLevel === 'TINGGI') ? 'danger' : 'warning'}
          icon={<AlertTriangle className="w-4 h-4" />}
          onClick={() => navigate('/temuan')}
        />
        <KpiCard
          label="Sisa Estimasi Panen Periode"
          value={formatKg(estHarvestMonthKg)}
          sublabel="Target neto dikurangi panen dan sayur pelatihan"
          icon={<CalendarClock className="w-4 h-4" />}
          onClick={() => navigate('/estimasi-panen')}
        />
        <KpiCard
          label="Realisasi Panen Periode"
          value={formatKg(actualHarvestMonthKg)}
          sublabel="Total berat layak jual"
          tone="success"
          icon={<TrendingUp className="w-4 h-4" />}
          onClick={() => navigate('/realisasi-panen')}
        />
        <KpiCard
          label="Monitoring Periode"
          value={formatNumber(monitoring.filter((m) => inDateRange(m.inspectionDate, periodRange)).length)}
          sublabel="Catatan inspeksi shift pagi/sore"
          onClick={() => navigate('/monitoring')}
        />
        <KpiCard
          label="Tugas Belum Selesai"
          value={formatNumber(
            tasks.filter((t) => t.status !== 'SELESAI' && t.status !== 'DIBATALKAN').length
          )}
          sublabel={`${tasks.filter((t) => t.status !== 'SELESAI' && t.status !== 'DIBATALKAN' && t.dueDate < today).length} melewati tenggat`}
          onClick={() => navigate('/tugas')}
        />
      </section>

      {/* Section B — Production Charts */}
      {charts > 0 && <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {can('forecast.view') && <ChartLink to="/estimasi-panen" title="Estimasi vs realisasi panen"><Card>
          <h2 className="text-base font-semibold text-ink mb-1">Estimasi vs Realisasi Panen (kg)</h2>
          <p className="text-xs text-ink-muted mb-4">Perbandingan per komoditas pada periode terpilih</p>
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
        </Card></ChartLink>}

        {can('harvest.view') && <ChartLink to="/realisasi-panen" title="Tren hasil panen"><Card>
          <h2 className="text-base font-semibold text-ink mb-1">Tren Hasil Panen Periode</h2>
          <p className="text-xs text-ink-muted mb-4">Berat layak jual dibandingkan reject & susut (kg)</p>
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
        </Card></ChartLink>}

        {can('map.view') && <ChartLink to="/peta-kebun" title="Lubang per zona"><Card>
          <h2 className="text-base font-semibold text-ink mb-1">Distribusi Lubang Terisi per Zona</h2>
          <p className="text-xs text-ink-muted mb-4">Kondisi terkini, bukan saldo historis</p>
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
        </Card></ChartLink>}

        {can('harvest.view') && <ChartLink to="/realisasi-panen" title="Kualitas panen"><Card>
          <h2 className="text-base font-semibold text-ink mb-1">Komposisi Kualitas Panen</h2>
          <p className="text-xs text-ink-muted mb-4">Periode: {periodLabel}</p>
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
        </Card></ChartLink>}
      </section>}

      {charts > 1 && <DashboardAnalytics harvests={harvests} monitoring={monitoring} incidents={incidents} transactions={transactions} range={periodRange}/>}
      <Button variant="outline" aria-expanded={charts > 1} onClick={() => setCharts(charts > 1 ? 0 : charts + 1)}>
        {charts === 0 ? 'Tampilkan grafik' : charts === 1 ? 'Tampilkan grafik lainnya' : 'Sembunyikan grafik'}
      </Button>

      {/* Section C & D — Harvest Agenda + Operational Health */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-ink">Agenda Panen Terdekat</h2>
            <button
              type="button"
              onClick={() => navigate('/estimasi-panen')}
              className="text-xs font-medium text-forest hover:underline inline-flex items-center gap-1"
            >
              Lihat semua <ArrowRight className="w-3.5 h-3.5" />
            </button>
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
              {alerts.slice(0, 6).map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => navigate(alert.linkPath)}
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
            </div>
          )}
        </Card>
      </section>

      {/* Section F — Financial Summary (RBAC gated) */}
      {canSeeFinance && (
        <section className="space-y-4" aria-label="Ringkasan keuangan">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Ringkasan Arus Kas ({periodLabel})</h2>
            <button
              type="button"
              onClick={() => navigate('/arus-kas')}
              className="text-xs font-medium text-forest hover:underline inline-flex items-center gap-1"
            >
              Buku Kas <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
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
              value={formatCurrency(totalReceivables)}
              sublabel="Posisi terkini — seluruh faktur aktif"
              tone={totalReceivables > 0 ? 'warning' : 'success'}
              onClick={() => navigate('/piutang')}
            />
          </div>

          {expenseChartData.length > 0 && (
            <ChartLink to="/pengeluaran" title="Pengeluaran terbesar"><Card>
              <h3 className="text-sm font-semibold text-ink mb-3">Pengeluaran Terbesar ({periodLabel})</h3>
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
            </Card></ChartLink>
          )}
        </section>
      )}

      {/* Section E — Recent Activity */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-ink">Aktivitas Terbaru</h2>
          {can('audit.view') && (
            <button
              type="button"
              onClick={() => navigate('/riwayat-aktivitas')}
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
