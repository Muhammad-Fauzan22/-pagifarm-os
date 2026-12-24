import { saveMonitoring } from '@/features/monitoring/outbox';
import {forecastRemaining} from '@/domain/trainingProduce';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Calculator,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Image as ImageIcon,
  Layers,
  List,
  Map as MapIcon,
  RotateCcw,
  Search,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
  X,
} from 'lucide-react';
import { cropsWithLimits } from '@/repositories/cropLimits';
import { db } from '@/repositories/local/db';
import { createTaskTx, updateAreaVerificationTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { AREA_STATUS_LABELS } from '@/domain/constants';
import { CONDITIONS, areaConditions, type ConditionKey } from '@/domain/areaCondition';
import { cycleFlow } from '@/domain/cropFlow';
import { usePhone } from '@/components/ui/usePhone';
import { serverReady } from '@/app/serverReady';
import { ConditionBadge, ConditionDetail } from '@/features/area-detail/AreaConditionBadge';
import { WaterAdvice } from '@/features/monitoring/WaterAdvice';
import { FlowSteps } from '@/features/planting/CropFlow';
import {
  BOGOR_BED_COORDS,
  BOGOR_FACILITIES,
  BOGOR_POSITION_NOTES,
  MAP_CANVAS_HEIGHT,
  MAP_CANVAS_WIDTH,
  MAP_RAW_HEIGHT,
  getBogorLayoutStats,
  getZoneCapacityTotal,
  type FarmFacilityLayout,
} from '@/domain/farmLayout';
import { calculateAreaUtilization } from '@/domain/calculations';
import { emptyMeasurementForm, emptyMonitoringConditions, parseMeasurementForm } from '@/domain/monitoringMeasurements';
import { cropsOnArea, lastReading, sharedLimits, waterNumber, FRESH_DAYS } from '@/domain/waterLimits';
import { MonitoringMeasurementFields } from '@/features/monitoring/MonitoringMeasurementFields';
import { MonitoringMeasurementSummary } from '@/features/monitoring/MonitoringMeasurementSummary';
import {
  diffCalendarDays,
  formatDateShort,
  formatKg,
  formatNumber,
  formatPercent,
  getJakartaToday, currentShift } from '@/utils/format';
import type { AreaFunction, AreaOperationalStatus, GrowingArea, ShiftType, VerificationStatus } from '@/types/entities';
import { Badge, Button, Card, Input, LoadingState, PageHeader, Select } from '@/components/ui';

type MapViewMode = 'status' | 'capacity' | 'raw' | 'list';
type DrawerMode = 'detail' | 'calc' | 'monitoring' | 'task' | 'edit_area';

const ZONE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

import { SharedTable } from '@/components/ui/SharedTable';

export const FarmMapPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, isOnline, can, notify } = useApp();
  const today = getJakartaToday();
  const phone = usePhone();
  const mapScrollRef = useRef<HTMLDivElement>(null);

  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const harvestsForForecast = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const monitoring = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const crops = useLiveQuery(() => cropsWithLimits(), []);
  const incidents = useLiveQuery(() => db.incidents.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);

  const [viewMode, setViewMode] = useState<MapViewMode>('status');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const panel = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('detail');
  const [showRecap, setShowRecap] = useState(false);
  const [showReferenceImage, setShowReferenceImage] = useState(true);

  // Quick monitoring form state
  const [monShift, setMonShift] = useState<ShiftType>(currentShift);
  const [monMeasurements, setMonMeasurements] = useState(emptyMeasurementForm);
  const [saving, setSaving] = useState(false);

  // Quick task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(today);
  const [taskDueTime, setTaskDueTime] = useState('09:00');

  // Interactive harvest estimator state
  const [calcPlants, setCalcPlants] = useState(0);
  const [calcGrams, setCalcGrams] = useState(100);
  const [calcSurvival, setCalcSurvival] = useState(92);
  const [calcLoss, setCalcLoss] = useState(5);

  // Management area verification & editing state
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editFunction, setEditFunction] = useState<AreaFunction>('production');
  const [editCapacity, setEditCapacity] = useState('');
  const [editVerification, setEditVerification] = useState<VerificationStatus>('verified');
  const [editOpStatus, setEditOpStatus] = useState<AreaOperationalStatus>('empty');
  const [editNotes, setEditNotes] = useState('');

  const layoutStats = useMemo(() => getBogorLayoutStats(), []);

  const activeAreas = useMemo(() => {
    if (!areas) return [];
    return areas.filter((a) => !a.isArchived);
  }, [areas]);

  const conditions = useMemo(
    () => areaConditions({ areas: activeAreas, cycles: cycles ?? [], logs: monitoring ?? [], incidents: incidents ?? [], crops: serverReady ? crops : undefined }, today),
    [activeAreas, cycles, monitoring, incidents, crops, today]
  );

  // Sama dengan warna di denah: meja yang posisinya belum dicek punya warnanya sendiri.
  const stateOf = useCallback((a: GrowingArea) => a.verificationStatus !== 'verified' ? 'cek_posisi' : conditions.get(a.id)?.key ?? 'kosong', [conditions]);
  const filteredAreas = useMemo(() => {
    if (zoneFilter === 'FAC') return [];
    return activeAreas.filter((a) => {
      if (zoneFilter !== 'ALL' && a.zone !== zoneFilter) return false;
      if (statusFilter !== 'ALL' && stateOf(a) !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!`${a.code} ${a.name}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [activeAreas, zoneFilter, statusFilter, search, stateOf]);

  const filteredFacilities = useMemo(() => {
    if (zoneFilter !== 'ALL' && zoneFilter !== 'FAC') return [];
    if (statusFilter !== 'ALL' && zoneFilter !== 'FAC') return [];
    if (!search.trim()) return BOGOR_FACILITIES;
    const q = search.trim().toLowerCase();
    return BOGOR_FACILITIES.filter(
      (f) => f.name.toLowerCase().includes(q) || f.topic.toLowerCase().includes(q)
    );
  }, [zoneFilter, statusFilter, search]);

  if (!areas || !cycles || !monitoring || !incidents || !staff) {
    return <LoadingState label="Memuat peta kebun interaktif..." />;
  }

  const selectedFacility: FarmFacilityLayout | undefined = selectedFacilityId
    ? BOGOR_FACILITIES.find((f) => f.id === selectedFacilityId)
    : undefined;

  const selectedArea: GrowingArea | undefined = selectedFacility
    ? undefined
    : activeAreas.find((a) => a.id === selectedAreaId) ??
      filteredAreas[0] ??
      activeAreas[0];

  const activeCycle = selectedArea
    ? cycles.find(
        (c) =>
          c.areaId === selectedArea.id &&
          !c.isArchived &&
          c.status !== 'SELESAI' &&
          c.status !== 'GAGAL'
      )
    : undefined;

  const latestMon = selectedArea
    ? monitoring
        .filter((m) => m.areaId === selectedArea.id)
        .sort((a, b) =>
          `${b.inspectionDate}-${b.inspectionTime}`.localeCompare(`${a.inspectionDate}-${a.inspectionTime}`)
        )[0]
    : undefined;

  const openIncs = selectedArea
    ? incidents.filter((i) => i.areaId === selectedArea.id && i.status !== 'SELESAI')
    : [];

  const waterText = (areaId: string) => {
    const r = lastReading(monitoring, areaId, today);
    return r ? [r.ph !== null && 'pH ' + waterNumber(r.ph, 'ph'), r.ppm !== null && 'PPM ' + waterNumber(r.ppm, 'ppm')].filter(Boolean).join(' · ') : '—';
  };
  // Langkah hanya ditampilkan untuk pembacaan yang masih menggambarkan keadaan meja.
  const recent = selectedArea && serverReady ? lastReading(monitoring, selectedArea.id, today) : null;
  const adviceFor = recent && selectedArea && diffCalendarDays(recent.log.inspectionDate, today) <= FRESH_DAYS
    ? { ph: recent.ph, ppm: recent.ppm, limits: sharedLimits(cropsOnArea(selectedArea.id, cycles, crops ?? [])) } : null;
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const assignees = [{ value: '', label: 'Pilih petugas' }, ...staff.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.fullName }))];
  const visibleAreaIds = new Set(filteredAreas.map((a) => a.id));
  const visibleFacilityIds = new Set(filteredFacilities.map((f) => f.id));

  const positionCheckCount = activeAreas.filter((a) => a.verificationStatus !== 'verified').length;
  const totalVisibleHoles = filteredAreas.reduce((sum, a) => sum + (a.capacityHoles ?? 0), 0);
  const liveProdCount = activeAreas.filter((a) => a.areaFunction === 'production').length || layoutStats.productionBeds;
  const liveNurseryCount = activeAreas.filter((a) => a.areaFunction === 'nursery').length || layoutStats.nurseryBeds;
  const liveTotalHoles = activeAreas.reduce((sum, a) => sum + (a.capacityHoles ?? 0), 0) || layoutStats.totalLegendHoles;
  const canManageAreas = can('areas.manage');

  // Di HP rincian berada di bawah denah, jadi ringkasannya muncul di dekat jari.
  const toPanel = () => { setPeek(false); setTimeout(() => panel.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); };
  const showPicked = () => { if (!phone) return; if (viewMode === 'list') toPanel(); else setPeek(true); };
  const selectBed = (area: GrowingArea) => {
    setSelectedFacilityId(null);
    setSelectedAreaId(area.id);
    setDrawerMode('detail');
    showPicked();
    setSearchFeedback(null);
    const defaultPlants =
      area.occupiedHoles > 0
        ? area.occupiedHoles
        : area.capacityHoles
        ? Math.floor(area.capacityHoles * 0.8)
        : 0;
    setCalcPlants(defaultPlants);
    setTaskTitle(
      area.verificationStatus !== 'verified'
        ? `Verifikasi label fisik ${area.code}`
        : openIncs.length > 0
        ? `Tindak lanjut temuan di ${area.code}`
        : `Inspeksi rutin ${area.code}`
    );
  };

  const selectFacility = (fac: FarmFacilityLayout) => {
    setSelectedAreaId(null);
    setSelectedFacilityId(fac.id);
    setDrawerMode('detail');
    showPicked();
    setSearchFeedback(null);
    setTaskTitle(`${fac.defaultTask} (${fac.name})`);
  };

  const handleFindSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;

    const matchedBed = activeAreas.find(
      (a) => a.code.toLowerCase() === q || a.name.toLowerCase() === q
    );
    if (matchedBed) {
      setZoneFilter('ALL');
      setStatusFilter('ALL');
      selectBed(matchedBed);
      requestAnimationFrame(() => {
        const el = mapScrollRef.current?.querySelector(`[data-map-id="${matchedBed.code}"]`);
        el?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
      return;
    }

    const matchedFac = BOGOR_FACILITIES.find(
      (f) => f.name.toLowerCase() === q || f.name.toLowerCase().includes(q)
    );
    if (matchedFac) {
      setZoneFilter('ALL');
      setStatusFilter('ALL');
      selectFacility(matchedFac);
      requestAnimationFrame(() => {
        const el = mapScrollRef.current?.querySelector(`[data-map-id="${matchedFac.id}"]`);
        el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
      return;
    }

    setSearchFeedback('Kode tidak ditemukan. Coba A1, B7, F3, atau Gudang.');
  };

  const openTaskForm = (defaultText: string) => {
    setTaskTitle(defaultText);
    setTaskDueDate(today);
    setTaskAssignee('');
    setDrawerMode('task');
  };

  const openEditArea = (area: GrowingArea) => {
    setEditCode(area.code);
    setEditName(area.name);
    setEditFunction(area.areaFunction);
    setEditCapacity(area.capacityHoles !== null ? String(area.capacityHoles) : '');
    setEditVerification(area.verificationStatus);
    setEditOpStatus(area.operationalStatus);
    setEditNotes(area.notes ?? '');
    setDrawerMode('edit_area');
  };

  const handleSaveAreaEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArea) return;
    setSaving(true);
    try {
      const capVal = editCapacity.trim() === '' ? null : Number(editCapacity);
      if (capVal !== null && (Number.isNaN(capVal) || capVal < 0)) {
        notify('Kapasitas lubang harus berupa angka nol atau positif.', 'error');
        return;
      }
      await updateAreaVerificationTx(
        selectedArea.id,
        {
          code: editCode,
          name: editName,
          areaFunction: editFunction,
          capacityHoles: capVal,
          verificationStatus: editVerification,
          operationalStatus: editOpStatus,
          notes: editNotes,
        },
        currentUser
      );
      notify(`Perubahan & verifikasi ${editCode.trim().toUpperCase()} tersimpan.`);
      setDrawerMode('detail');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan meja.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openCalc = (area: GrowingArea) => {
    const cap = area.capacityHoles ?? 0;
    setCalcPlants(area.occupiedHoles > 0 ? area.occupiedHoles : Math.floor(cap * 0.8));
    setCalcGrams(activeCycle?.targetWeightGrams ?? 100);
    setCalcSurvival(activeCycle?.survivalPctSnapshot ?? 92);
    setCalcLoss(activeCycle?.lossPctSnapshot ?? 5);
    setDrawerMode('calc');
  };

  const handleSaveMonitoring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArea || saving || !can('monitoring.record')) return;
    setSaving(true);
    try {
      const saved = await saveMonitoring(
        { inspectionDate: getJakartaToday(), shift: monShift, areaId: selectedArea.id,
          ...parseMeasurementForm(monMeasurements), ...emptyMonitoringConditions() },
        currentUser, !isOnline
      );
      setMonMeasurements(emptyMeasurementForm());
      notify(saved === 'ditunda' ? `Monitoring ${selectedArea.code} disimpan di perangkat ini. Terkirim sendiri saat internet kembali.` : `Monitoring ${selectedArea.code} (${monShift}) berhasil disimpan.`);
      setDrawerMode('detail');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan monitoring.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      notify('Judul tugas wajib diisi.', 'error');
      return;
    }
    if (!taskAssignee) {
      notify('Pilih petugas yang mengerjakan.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createTaskTx(
        {
          title: taskTitle.trim(),
          description: selectedArea
            ? `Dijadwalkan dari Peta Kebun untuk ${selectedArea.name} (${selectedArea.code}).`
            : selectedFacility
            ? `Dijadwalkan dari Peta Kebun untuk fasilitas ${selectedFacility.name}.`
            : `Dijadwalkan dari Peta Kebun.`,
          areaId: selectedArea?.id,
          assignedToId: taskAssignee,
          startDate: today,
          dueDate: taskDueDate,
          dueTime: taskDueTime || undefined,
          isRecurring: false,
          priority: selectedArea?.verificationStatus !== 'verified' ? 'TINGGI' : 'SEDANG',
          status: 'BELUM_DIKERJAKAN',
        },
        currentUser
      );
      notify(`Tugas "${taskTitle.trim()}" berhasil dijadwalkan.`);
      setDrawerMode('detail');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan tugas.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const calcMax = selectedArea?.capacityHoles ?? 10000;
  const calcValid =
    calcPlants >= 0 &&
    calcPlants <= calcMax &&
    calcGrams >= 0 &&
    calcGrams <= 10000 &&
    calcSurvival >= 0 &&
    calcSurvival <= 100 &&
    calcLoss >= 0 &&
    calcLoss <= 100;
  const calcNetKg = calcValid
    ? (calcPlants * calcGrams * (calcSurvival / 100) * (1 - calcLoss / 100)) / 1000
    : 0;

  const isRaw = viewMode === 'raw';
  const canvasHeight = isRaw ? MAP_RAW_HEIGHT : MAP_CANVAS_HEIGHT;

  const getBedStyle = (area: GrowingArea) => {
    const isFlagged = area.verificationStatus !== 'verified';
    if (isFlagged) {
      return { fill: '#e2d8f1', stroke: '#7c5db5', text: '#3d2568', dashed: true };
    }
    if (viewMode === 'capacity' && area.capacityHoles !== null) {
      return { fill: '#cce6c9', stroke: '#2d7a4f', text: '#164b35', dashed: false };
    }
    const c = CONDITIONS[conditions.get(area.id)?.key ?? 'kosong'];
    return { fill: c.fill, stroke: c.stroke, text: c.text, dashed: false };
  };

  return (
    <div className="space-y-4">
      {!activeAreas.length&&<Card>Denah referensi. Belum ada master aktif. Tanda ? menunjukkan posisi yang perlu diperiksa.</Card>}
      <PageHeader
        title="Peta Kebun Interaktif"
        subtitle="Ketuk satu meja untuk melihat tanaman, monitoring, dan tugasnya."
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['status', 'Keadaan', MapIcon],
                ['capacity', 'Kapasitas', Layers],
                ['raw', 'Denah asli', ImageIcon],
                ['list', 'Daftar', List],
              ] as const
            ).map(([mode, label, Icon]) => (
              <Button
                key={mode}
                variant={viewMode === mode ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </Button>
            ))}
          </div>
        }
      />

      {/* Official Layout KPI Strip */}
      <div className="hidden sm:grid grid-cols-3 gap-3">
        <Card padding="sm" className="text-center sm:text-left">
          <div className="text-xs text-ink-muted">Meja produksi</div>
          <div className="text-xl sm:text-2xl font-bold text-forest tabular-nums">
            {liveProdCount}
          </div>
        </Card>
        <Card padding="sm" className="text-center sm:text-left">
          <div className="text-xs text-ink-muted">Meja semai B</div>
          <div className="text-xl sm:text-2xl font-bold text-sky-700 tabular-nums">
            {liveNurseryCount}
          </div>
        </Card>
        <Card padding="sm" className="text-center sm:text-left">
          <div className="text-xs text-ink-muted">Lubang di legenda</div>
          <div className="text-xl sm:text-2xl font-bold text-ink tabular-nums">
            {formatNumber(liveTotalHoles)}
          </div>
        </Card>
      </div>

      {/* Filter & Search Bar */}
      <Card padding="sm">
        <form onSubmit={handleFindSubmit} className="flex flex-wrap items-end gap-2">
          <div className="relative min-w-0 flex-[1_1_8rem] sm:max-w-xs">
            <Input
              placeholder="Cari A1, Gudang"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchFeedback(null);
              }}
              aria-label="Cari kode meja atau fasilitas"
            />
            <button
              type="submit"
              aria-label="Temukan kode"
              className="absolute right-0 top-0 inline-flex h-full w-10 items-center justify-center text-ink-muted hover:text-forest"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
          <div className="min-w-0 flex-[1_1_8rem] sm:max-w-xs">
            <Select
              aria-label="Filter zona"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua zona' },
                ...ZONE_LETTERS.map((z) => ({ value: z, label: `Zona ${z}` })),
                { value: 'FAC', label: 'Fasilitas (11)' },
              ]}
            />
          </div>
          <div className="ml-auto hidden sm:flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
              aria-label="Perkecil peta"
            >
              <ZoomOut className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              aria-label="Perbesar peta"
            >
              <ZoomIn className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoom(1)}
              aria-label="Reset zoom"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
          </div>
        </form>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <span>
            {zoneFilter === 'FAC'
              ? `${filteredFacilities.length} fasilitas ditampilkan`
              : `${filteredAreas.length} kode meja · ${formatNumber(totalVisibleHoles)} lubang · ${positionCheckCount} posisi perlu dicek`}
          </span>
          {searchFeedback && <span className="text-red-600 font-medium">{searchFeedback}</span>}
        </div>
      </Card>

      {/* Keterangan warna sekaligus saringan. Hanya keadaan yang sedang terjadi, supaya pendek. */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs sm:flex-wrap" role="group" aria-label="Saring keadaan meja">
        {[...(Object.keys(CONDITIONS) as ConditionKey[]), 'cek_posisi' as const].map((st) => {
          const count = activeAreas.filter((a) => stateOf(a) === st).length, on = statusFilter === st;
          if (!count && !on) return null;
          const c = st === 'cek_posisi' ? { fill: '#e2d8f1', stroke: '#7c5db5', label: 'Cek posisi' } : CONDITIONS[st];
          return (
            <button
              key={st}
              type="button"
              aria-pressed={on}
              disabled={zoneFilter === 'FAC'}
              onClick={() => setStatusFilter(on ? 'ALL' : st)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3 sm:min-h-[32px] disabled:opacity-45 ${on ? 'border-forest bg-forest-surface font-semibold text-forest' : 'border-line bg-surface text-ink hover:border-forest'}`}
            >
              {viewMode !== 'raw' && viewMode !== 'capacity' && <span className="h-3 w-3 shrink-0 rounded-sm border" style={{ backgroundColor: c.fill, borderColor: c.stroke, borderStyle: st === 'cek_posisi' ? 'dashed' : 'solid' }} />}
              {c.label} <span className="tabular-nums text-ink-secondary">{count}</span>
            </button>
          );
        })}
        {statusFilter !== 'ALL' && <button type="button" onClick={() => setStatusFilter('ALL')} className="min-h-[40px] shrink-0 px-2 text-forest underline sm:min-h-[32px]">Tampilkan semua</button>}
      </div>
      {(viewMode === 'raw' || viewMode === 'capacity') && <p className="text-xs text-ink-secondary">{viewMode === 'raw' ? 'Ketuk posisi meja atau fasilitas di denah.' : 'Angka adalah jumlah lubang menurut legenda resmi.'} Tanda tanya berarti posisi C3 sampai C8 perlu dicek di lapangan.</p>}

      {/* Main Layout: Map/List + Detail Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <div className="xl:col-span-2 min-w-0">
          {viewMode !== 'list' ? (
            <Card padding="sm" className="overflow-auto" >
              <div
                ref={mapScrollRef}
                className="overflow-x-auto pb-1"
              >
                <div
                  className="relative mx-auto rounded-lg border border-line overflow-hidden select-none"
                  style={{
                    width: `${Math.max(100, zoom * 100)}%`,
                    minWidth: phone ? '1350px' : '720px',
                    aspectRatio: `${MAP_CANVAS_WIDTH} / ${canvasHeight}`,
                    backgroundColor: isRaw ? '#e7e2d5' : '#f4f7f2',
                  }}
                >
                  {isRaw ? (
                    <img
                      src="/assets/denah-asli-bogor.webp"
                      alt="Denah asli kebun PagiFarm Bogor"
                      width={MAP_CANVAS_WIDTH}
                      height={MAP_RAW_HEIGHT}
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                  ) : (
                    <>
                      <span className="absolute top-[5.5%] left-[10%] text-xs font-bold tracking-widest text-ink-muted pointer-events-none">
                        PAGIFARM / BOGOR
                      </span>
                      <span className="absolute top-[46%] left-[41%] text-xs font-bold text-forest pointer-events-none">
                        GREENHOUSE · ZONA D
                      </span>
                      <span className="absolute top-[11%] right-[10%] text-xs font-bold text-ink-muted pointer-events-none">
                        ↑ U
                      </span>
                      {/* Subtle Greenhouse D outline */}
                      <div
                        className="absolute rounded-lg border border-dashed border-emerald-400/70 bg-emerald-50/40 pointer-events-none"
                        style={{
                          left: `${(516 / MAP_CANVAS_WIDTH) * 100}%`,
                          top: `${(316 / canvasHeight) * 100}%`,
                          width: `${(190 / MAP_CANVAS_WIDTH) * 100}%`,
                          height: `${(268 / canvasHeight) * 100}%`,
                        }}
                      />
                    </>
                  )}

                  {/* 11 Supporting Facilities */}
                  {BOGOR_FACILITIES.map((fac) => {
                    const matched = visibleFacilityIds.has(fac.id);
                    const isPicked = selectedFacility?.id === fac.id;
                    return (
                      <button
                        key={fac.id}
                        type="button"
                        data-map-id={fac.id}
                        onClick={() => selectFacility(fac)}
                        disabled={!matched}
                        title={`${fac.name} · ${fac.topic}`}
                        aria-label={`${fac.name} · ${fac.topic}`}
                        className={`absolute flex items-center justify-center text-center leading-tight rounded border transition-all focus:outline-none focus:ring-2 focus:ring-forest ${
                          isRaw
                            ? 'bg-transparent border-transparent text-transparent hover:bg-forest/25 hover:border-forest hover:text-white'
                            : 'bg-white/95 border-slate-300 text-slate-700 hover:border-forest'
                        } ${isPicked ? 'ring-2 ring-forest ring-offset-1 z-20 !border-forest' : 'z-10'} ${
                          !matched ? 'opacity-20 pointer-events-none' : 'cursor-pointer'
                        }`}
                        style={{
                          left: `${(fac.x / MAP_CANVAS_WIDTH) * 100}%`,
                          top: `${(fac.y / canvasHeight) * 100}%`,
                          width: `${(fac.w / MAP_CANVAS_WIDTH) * 100}%`,
                          height: `${(fac.h / canvasHeight) * 100}%`,
                          fontSize: fac.w < 55 ? '9px' : '11px',
                          fontWeight: 600,
                        }}
                      >
                        {fac.name === 'Panel surya' ? (
                          <span>
                            Panel
                            <br />
                            surya
                          </span>
                        ) : (
                          fac.name
                        )}
                      </button>
                    );
                  })}

                  {!activeAreas.length && BOGOR_BED_COORDS.map(b=><div key={b.code} data-reference={b.code} className="absolute flex items-center justify-center border rounded bg-forest-surface text-forest text-xs" title={b.code+' · Denah referensi · '+(b.capacityHoles??'Semai')+(b.needsPositionCheck?' · Cek posisi':'')} style={{left:b.x/MAP_CANVAS_WIDTH*100+'%',top:b.y/canvasHeight*100+'%',width:b.w/MAP_CANVAS_WIDTH*100+'%',height:b.h/canvasHeight*100+'%'}}>{b.code}{b.needsPositionCheck?'?':''}</div>)}
                  {/* 54 Growing & Nursery Beds */}
                  {activeAreas.map((area) => {
                    const matched = visibleAreaIds.has(area.id);
                    const isPicked = selectedArea?.id === area.id && !selectedFacility;
                    const style = getBedStyle(area);
                    const isCheck = area.verificationStatus !== 'verified';
                    const capText =
                      area.capacityHoles !== null ? formatNumber(area.capacityHoles) : 'Semai';
                    const compact = area.mapW < 60;
                    const shortRow = area.mapH < 35;

                    return (
                      <button
                        key={area.id}
                        type="button"
                        data-map-id={area.code}
                        onClick={() => selectBed(area)}
                        disabled={!matched}
                        title={`${area.code} · ${CONDITIONS[conditions.get(area.id)?.key ?? 'kosong'].label} · ${conditions.get(area.id)?.reasons[0] ?? ''}`}
                        aria-label={`Area ${area.code}, ${CONDITIONS[conditions.get(area.id)?.key ?? 'kosong'].label}, kapasitas ${capText}`}
                        className={`absolute flex flex-col items-center justify-center rounded border transition-all focus:outline-none focus:ring-2 focus:ring-forest leading-none ${
                          isPicked ? 'ring-2 ring-forest ring-offset-1 z-20' : 'z-10'
                        } ${!matched ? 'opacity-20 pointer-events-none' : 'cursor-pointer hover:brightness-95'}`}
                        style={{
                          left: `${(area.mapX / MAP_CANVAS_WIDTH) * 100}%`,
                          top: `${(area.mapY / canvasHeight) * 100}%`,
                          width: `${(area.mapW / MAP_CANVAS_WIDTH) * 100}%`,
                          height: `${(area.mapH / canvasHeight) * 100}%`,
                          backgroundColor: isRaw ? 'rgba(255,255,255,0.08)' : style.fill,
                          borderColor: isRaw
                            ? isPicked
                              ? '#164B35'
                              : isCheck
                              ? '#7c5db5'
                              : 'rgba(22,75,53,0.45)'
                            : style.stroke,
                          borderStyle: style.dashed ? 'dashed' : 'solid',
                          borderWidth: isPicked ? 2 : 1,
                          color: isRaw ? 'transparent' : style.text,
                          fontSize: compact ? '9px' : '10.5px',
                          fontWeight: 700,
                        }}
                      >
                        {!isRaw && (
                          <>
                            {viewMode === 'capacity' && area.capacityHoles !== null ? (
                              shortRow ? (
                                <span className="truncate px-0.5">
                                  {area.code}
                                  {isCheck ? ' ?' : ''} · {capText}
                                </span>
                              ) : (
                                <>
                                  <span>
                                    {area.code}
                                    {isCheck ? ' ?' : ''}
                                  </span>
                                  <span className="text-xs font-medium opacity-90 mt-0.5">
                                    {capText}
                                  </span>
                                </>
                              )
                            ) : (
                              <span>
                                {area.code}
                                {isCheck ? ' ?' : ''}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>
          ) : (
            <Card padding="none" className="overflow-x-auto">
              <SharedTable name="Daftar meja" rows={filteredAreas} id={a=>a.id} label={a=>'Meja '+a.code} open={selectBed} openOnDouble editable={()=>false}>{tools=><>{tools.cards(a=>({title:a.code+' · Zona '+a.zone,amount:a.capacityHoles!==null?formatNumber(a.occupiedHoles)+' / '+formatNumber(a.capacityHoles):'Semai',detail:<>{waterText(a.id)}{conditions.get(a.id)?.reasons[0]&&<><br/>{conditions.get(a.id)!.reasons[0]}</>}</>,badges:a.verificationStatus!=='verified'?<Badge tone="warning">Cek posisi</Badge>:conditions.get(a.id)&&<ConditionBadge value={conditions.get(a.id)!}/>}))}<table className="w-full text-sm">
                <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
                  <tr>{tools.head}
                    <th className="text-left px-4 py-3 font-medium">Kode / Nama</th>
                    <th className="text-left px-4 py-3 font-medium">Zona</th>
                    <th className="text-left px-4 py-3 font-medium">Fungsi / Tipe</th>
                    <th className="text-right px-4 py-3 font-medium">Kapasitas</th>
                    <th className="text-right px-4 py-3 font-medium">Terisi</th>
                    <th className="text-left px-4 py-3 font-medium">Keadaan</th>
                    <th className="text-left px-4 py-3 font-medium">Alasan</th>
                    <th className="text-left px-4 py-3 font-medium">pH dan PPM terakhir</th>{tools.menuHead}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {tools.view.map((a) => (
                    <tr key={a.id} {...tools.rowProps(a)}>{tools.cell(a)}
                      <td className="px-4 py-2.5 font-semibold text-ink">
                        {a.code}
                        {a.verificationStatus !== 'verified' ? ' ?' : ''}
                      </td>
                      <td className="px-4 py-2.5">Zona {a.zone}</td>
                      <td className="px-4 py-2.5">
                        {a.areaFunction === 'nursery' ? 'Semai' : a.installationType}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {a.capacityHoles !== null ? formatNumber(a.capacityHoles) : 'Semai'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNumber(a.occupiedHoles)}
                      </td>
                      <td className="px-4 py-2.5">
                        {a.verificationStatus !== 'verified' ? <Badge tone="warning">Cek posisi</Badge> : conditions.get(a.id) && <ConditionBadge value={conditions.get(a.id)!} />}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-ink-secondary">{conditions.get(a.id)?.reasons[0]}</td>
                      <td className="px-4 py-2.5 text-xs whitespace-nowrap tabular-nums">{waterText(a.id)}</td>{tools.menuCell(a)}
                    </tr>
                  ))}
                  {filteredFacilities.map((f) => (
                    <tr
                      key={f.id}
                      onClick={() => selectFacility(f)}
                      className={`cursor-pointer hover:bg-forest-surface/40 ${
                        selectedFacility?.id === f.id ? 'bg-forest-surface/60' : ''
                      }`}
                    >
                      <td/><td className="px-4 py-2.5 font-semibold text-ink">{f.name}</td>
                      <td className="px-4 py-2.5">Fasilitas</td>
                      <td className="px-4 py-2.5">{f.topic}</td>
                      <td className="px-4 py-2.5 text-right text-ink-muted">—</td>
                      <td className="px-4 py-2.5 text-right text-ink-muted">—</td>
                      <td className="px-4 py-2.5">
                        <Badge tone="neutral">Pendukung</Badge>
                      </td><td/><td/><td/>
                    </tr>
                  ))}
                </tbody>
              </table></>}</SharedTable>
            </Card>
          )}
        </div>

        {/* Interactive Detail & Action Panel */}
        <div ref={panel} className="scroll-mt-36 xl:sticky xl:top-20"><Card>
          {selectedFacility ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Fasilitas Pendukung
                  </div>
                  <h2 className="text-lg font-semibold text-ink">{selectedFacility.name}</h2>
                  <p className="text-xs text-ink-secondary">{selectedFacility.topic}</p>
                </div>
                <Badge tone="neutral">Fasilitas</Badge>
              </div>

              {drawerMode === 'task' ? (
                <form onSubmit={handleSaveTask} className="space-y-3 border-t border-line pt-3">
                  <div className="text-sm font-semibold text-ink">Jadwalkan Tugas Fasilitas</div>
                  <Input
                    label="Pekerjaan"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    required
                  />
                  <Select
                    label="Petugas"
                    required
                    value={taskAssignee}
                    onChange={(e) => setTaskAssignee(e.target.value)}
                    options={assignees}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Tanggal"
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      required
                    />
                    <Input
                      label="Jam WIB"
                      type="time"
                      value={taskDueTime}
                      onChange={(e) => setTaskDueTime(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Tugas
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="space-y-2 border-t border-line pt-3">
                  <p className="text-xs text-ink-secondary">
                    Tugas bawaan: <strong className="text-ink">{selectedFacility.defaultTask}</strong>
                  </p>
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() =>
                      openTaskForm(`${selectedFacility.defaultTask} — ${selectedFacility.name}`)
                    }
                  >
                    <CalendarPlus className="w-4 h-4" /> Jadwalkan: {selectedFacility.defaultTask}
                  </Button>
                </div>
              )}
            </div>
          ) : selectedArea ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Zona {selectedArea.zone} · {selectedArea.installationType}
                  </div>
                  <h2 className="text-lg font-semibold text-ink">{selectedArea.name}</h2>
                  {selectedArea.verificationStatus !== 'verified' && <p className="text-xs text-ink-secondary">Cek posisi (kode sementara)</p>}
                </div>
                <Badge tone={selectedArea.verificationStatus === 'verified' ? 'success' : 'warning'}>
                  {selectedArea.verificationStatus === 'verified' ? 'Terverifikasi' : 'Cek Posisi'}
                </Badge>
              </div>

              {drawerMode === 'detail' && conditions.get(selectedArea.id) && <ConditionDetail value={conditions.get(selectedArea.id)!} />}
              {drawerMode === 'detail' && adviceFor && <WaterAdvice areaId={selectedArea.id} ph={adviceFor.ph} ppm={adviceFor.ppm} limits={adviceFor.limits} logs={monitoring} />}

              {selectedArea.notes && (
                <div className="flex items-start gap-2 rounded-input bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{selectedArea.notes}</span>
                </div>
              )}

              {drawerMode === 'edit_area' ? (
                <form onSubmit={handleSaveAreaEdit} className="space-y-3 border-t border-line pt-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-ink">
                      Ubah & Verifikasi Meja
                    </div>
                    <Badge tone="forest">Manajemen</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Kode meja"
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value)}
                      required
                    />
                    <Input
                      label="Kapasitas (kosong = semai)"
                      type="number"
                      min={0}
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(e.target.value)}
                      placeholder="Mis. 950"
                    />
                  </div>
                  <Input
                    label="Nama meja"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      label="Status verifikasi"
                      value={editVerification}
                      onChange={(e) => setEditVerification(e.target.value as VerificationStatus)}
                      options={[
                        { value: 'verified', label: 'Terverifikasi' },
                        { value: 'provisional', label: 'Sementara (Cek posisi)' },
                        { value: 'unverified', label: 'Belum terverifikasi' },
                      ]}
                    />
                    <Select
                      label="Fungsi area"
                      value={editFunction}
                      onChange={(e) => setEditFunction(e.target.value as AreaFunction)}
                      options={[
                        { value: 'production', label: 'Produksi' },
                        { value: 'nursery', label: 'Persemaian' },
                        { value: 'display', label: 'Display' },
                        { value: 'support', label: 'Pendukung' },
                      ]}
                    />
                  </div>
                  <Select
                    label="Status operasional"
                    value={editOpStatus}
                    onChange={(e) => setEditOpStatus(e.target.value as AreaOperationalStatus)}
                    options={(Object.keys(AREA_STATUS_LABELS) as AreaOperationalStatus[]).map((st) => ({
                      value: st,
                      label: AREA_STATUS_LABELS[st],
                    }))}
                  />
                  <Input
                    label="Catatan verifikasi lapangan"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Contoh: Label fisik sudah dikonfirmasi di lokasi."
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Verifikasi
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : drawerMode === 'calc' ? (
                <div className="space-y-3 border-t border-line pt-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-ink">
                      Simulasi Hasil Panen · {selectedArea.code}
                    </div>
                    <Badge tone="neutral">Kalkulator</Badge>
                  </div>
                  <p className="text-xs text-ink-muted">
                    Asumsi 1 tanaman per lubang. Ubah nilai sesuai kondisi siklus.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label={`Tanaman pindah (maks ${formatNumber(calcMax)})`}
                      type="number"
                      min={0}
                      max={calcMax}
                      value={calcPlants}
                      onChange={(e) => setCalcPlants(Number(e.target.value))}
                    />
                    <Input
                      label="Target gram / tanaman"
                      type="number"
                      min={0}
                      max={10000}
                      step="1"
                      value={calcGrams}
                      onChange={(e) => setCalcGrams(Number(e.target.value))}
                    />
                    <Input
                      label="Kelangsungan hidup (%)"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={calcSurvival}
                      onChange={(e) => setCalcSurvival(Number(e.target.value))}
                    />
                    <Input
                      label="Susut panen (%)"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={calcLoss}
                      onChange={(e) => setCalcLoss(Number(e.target.value))}
                    />
                  </div>
                  <div className="rounded-input bg-forest-surface/60 border border-forest/20 p-3 text-center">
                    <div className="text-xs text-ink-secondary">Estimasi Bersih Panen</div>
                    <div className="text-xl font-bold text-forest tabular-nums">
                      {calcValid ? formatKg(calcNetKg) : 'Periksa batas nilai'}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setDrawerMode('detail')}
                  >
                    Kembali ke detail meja
                  </Button>
                </div>
              ) : drawerMode === 'monitoring' ? (
                <form onSubmit={handleSaveMonitoring} className="space-y-3 border-t border-line pt-3">
                  <div className="text-sm font-semibold text-ink">
                    Catat Monitoring Cepat · {selectedArea.code}
                  </div>
                  <Select
                    label="Shift"
                    value={monShift}
                    onChange={(e) => setMonShift(e.target.value as ShiftType)}
                    options={[
                      { value: 'PAGI', label: 'Pagi' },
                      { value: 'SORE', label: 'Sore' },
                    ]}
                  />
                  <MonitoringMeasurementFields value={monMeasurements} onChange={setMonMeasurements} disabled={saving} guide={{ last: lastReading(monitoring ?? [], selectedArea.id, getJakartaToday()), limits: sharedLimits(cropsOnArea(selectedArea.id, cycles ?? [], crops ?? [])) }}/>
                  <p className="text-xs text-ink-muted">Kondisi pompa dan tanaman yang belum diperiksa tidak diasumsikan sehat/lancar.</p>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Monitoring
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : drawerMode === 'task' ? (
                <form onSubmit={handleSaveTask} className="space-y-3 border-t border-line pt-3">
                  <div className="text-sm font-semibold text-ink">
                    Jadwalkan Tugas · {selectedArea.code}
                  </div>
                  <Input
                    label="Pekerjaan"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    required
                  />
                  <Select
                    label="Petugas"
                    required
                    value={taskAssignee}
                    onChange={(e) => setTaskAssignee(e.target.value)}
                    options={assignees}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Tanggal"
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      required
                    />
                    <Input
                      label="Jam WIB"
                      type="time"
                      value={taskDueTime}
                      onChange={(e) => setTaskDueTime(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Tugas
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 text-sm">
                    <div className="p-2.5 rounded-input bg-canvas border border-line">
                      <div className="text-xs text-ink-muted">Kapasitas Legenda</div>
                      <div className="font-semibold tabular-nums">
                        {selectedArea.capacityHoles !== null
                          ? `${formatNumber(selectedArea.capacityHoles)} lubang`
                          : 'Meja semai'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-input bg-canvas border border-line">
                      <div className="text-xs text-ink-muted">Lubang terisi</div>
                      <div className="font-semibold tabular-nums">
                        {formatNumber(selectedArea.occupiedHoles)} (
                        {formatPercent(
                          calculateAreaUtilization(
                            selectedArea.occupiedHoles,
                            selectedArea.capacityHoles
                          )
                        )}
                        )
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-line pt-3 space-y-1.5 text-sm">
                    <div className="font-semibold text-ink">Siklus Tanam Aktif</div>
                    {activeCycle ? (
                      <div className="text-xs space-y-1 text-ink-secondary">
                        <div className="py-1.5"><FlowSteps flow={cycleFlow(activeCycle, harvestsForForecast ?? [], today)} /></div>
                        <div>
                          Batch: <strong className="text-ink">{activeCycle.batchCode}</strong>
                        </div>
                        <div>
                          Komoditas:{' '}
                          <strong className="text-ink">{activeCycle.varietyNameSnapshot}</strong>
                        </div>
                        <div>
                          Tanggal Tanam:{' '}
                          {formatDateShort(activeCycle.transplantDate || activeCycle.sowingDate)}
                        </div>
                        <div>
                          Umur Tanaman:{' '}
                          {activeCycle.transplantDate ? diffCalendarDays(activeCycle.transplantDate,today)+' hari sejak pindah' : 'Belum diketahui'}
                        </div>
                        <div>
                          Estimasi Panen:{' '}
                          {formatDateShort(activeCycle.originalEstimatedHarvestDate)}
                        </div>
                        {can('harvest.view') && <div>
                          Sisa Estimasi Neto:{' '}
                          {activeCycle.originalEstimatedNetGrams !== null
                            ? formatKg((forecastRemaining(activeCycle,harvestsForForecast??[])??0) / 1000)
                            : 'Data belum lengkap'}
                        </div>}
                        <div>
                          PIC: {staffById.get(activeCycle.responsibleId)?.fullName ?? '—'}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Tidak ada siklus tanam aktif di area ini.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-line pt-3 space-y-1.5">
                    <div className="font-semibold text-sm text-ink">Monitoring Terakhir</div>
                    {latestMon ? (
                      <div className="space-y-2">
                        <p className="text-xs text-ink-muted">{latestMon.inspectionDate}{latestMon.historicalSource ? " · Riwayat Excel" : ""}</p>
                        <MonitoringMeasurementSummary log={latestMon}/>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Belum tersedia data monitoring untuk area ini.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-line pt-3 space-y-2">
                    {can('incidents.view') && <div className="text-xs text-ink-secondary">
                      Temuan aktif: <strong className="text-ink">{openIncs.length}</strong>
                    </div>}

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        disabled={!can('monitoring.record') || selectedArea.verificationStatus === 'provisional'}
                        onClick={() => { setMonMeasurements(emptyMeasurementForm()); setMonShift(currentShift()); setDrawerMode('monitoring'); }}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" /> Catat Monitoring
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!selectedArea.capacityHoles}
                        onClick={() => openCalc(selectedArea)}
                      >
                        <Calculator className="w-3.5 h-3.5" /> Simulasi Panen
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openTaskForm(
                            selectedArea.verificationStatus !== 'verified'
                              ? `Verifikasi label fisik ${selectedArea.code}`
                              : `Inspeksi rutin ${selectedArea.code}`
                          )
                        }
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />{' '}
                        {selectedArea.verificationStatus !== 'verified'
                          ? 'Verifikasi Label'
                          : 'Jadwalkan Tugas'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/penanaman?action=new&area=${selectedArea.id}`)}
                      >
                        Tambah Tanam
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/realisasi-panen?action=new&area=${selectedArea.id}`)}
                      >
                        Catat Panen
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/temuan?action=new&area=${selectedArea.id}`)}
                      >
                        Lapor Temuan
                      </Button>
                    </div>
                    {canManageAreas && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={() => openEditArea(selectedArea)}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Ubah & Verifikasi Meja (Manajemen)
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Pilih meja atau fasilitas pada peta.</p>
          )}
        </Card></div>
      </div>

      {/* Collapsible Zone Capacity Recap & Reference Blueprint */}
      <Card padding="none">
        <button
          type="button"
          onClick={() => setShowRecap((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-left text-sm font-semibold text-ink hover:bg-canvas/70 rounded-card"
        >
          <span>Rekap kapasitas dan posisi yang perlu dicek</span>
          {showRecap ? (
            <ChevronUp className="w-4 h-4 text-ink-muted" />
          ) : (
            <ChevronDown className="w-4 h-4 text-ink-muted" />
          )}
        </button>

        {showRecap && (
          <div className="px-4 pb-4 space-y-4 border-t border-line pt-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {ZONE_LETTERS.map((z) => (
                <div
                  key={z}
                  className="rounded-input bg-canvas border border-line px-3 py-2 text-center"
                >
                  <div className="text-xs text-ink-muted">Zona {z}</div>
                  <div className="text-sm font-bold text-ink tabular-nums">
                    {formatNumber(getZoneCapacityTotal(z))}
                  </div>
                </div>
              ))}
            </div>

            <ul className="space-y-1.5 text-xs text-ink-secondary list-disc pl-5">
              {BOGOR_POSITION_NOTES.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">
                  Referensi visual: Denah Kebun PagiFarm Bogor
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowReferenceImage((v) => !v)}
                >
                  {showReferenceImage ? 'Sembunyikan gambar' : 'Tampilkan gambar'}
                </Button>
              </div>
              {showReferenceImage && (
                <div className="overflow-hidden rounded-lg border border-line bg-white">
                  <img
                    src="/assets/denah-kebun-pagifarm.jpg"
                    alt="Denah Kebun PagiFarm Bogor beserta legenda jumlah lubang tanam"
                    className="w-full h-auto block"
                    loading="lazy"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
      {phone && peek && (selectedArea || selectedFacility) && createPortal(
        <div role="status" className="fixed inset-x-2 bottom-24 z-40 rounded-card border border-line-strong bg-surface p-3 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-ink">{selectedArea ? selectedArea.name : selectedFacility!.name}</div>
              <div className="text-xs text-ink-secondary">{selectedArea ? `${activeCycle ? activeCycle.varietyNameSnapshot + ' · ' : ''}${waterText(selectedArea.id)}` : selectedFacility!.topic}</div>
              {selectedArea && conditions.get(selectedArea.id) && <div className="mt-1.5 text-xs text-ink"><ConditionBadge value={conditions.get(selectedArea.id)!} /> {conditions.get(selectedArea.id)!.reasons[0]}</div>}
            </div>
            <button type="button" aria-label="Tutup ringkasan" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-secondary" onClick={() => setPeek(false)}><X className="w-4 h-4" /></button>
          </div>
          <div className="mt-2 flex gap-2">
            {selectedArea && can('monitoring.record') && <Button size="sm" className="flex-1" onClick={() => navigate('/monitoring?action=new&area=' + selectedArea.id)}>Catat monitoring</Button>}
            <Button size="sm" variant="outline" className="flex-1" onClick={toPanel}>Lihat lengkap</Button>
          </div>
        </div>, document.body)}
    </div>
  );
};

export default FarmMapPage;
