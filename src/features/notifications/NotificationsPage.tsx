import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Megaphone,
  Send,
  UserCheck,
} from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { createNotificationDirectiveTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { ROLE_LABELS } from '@/domain/constants';
import { formatDateShort } from '@/utils/format';
import type { AppNotification, UserRole } from '@/types/entities';
import { Badge, Button, Card, EmptyState, Input, LoadingState, PageHeader, Select } from '@/components/ui';

type NotifTab = 'mine' | 'unread' | 'directive' | 'all';

const MODULE_LINKS = [
  { value: '/notifikasi', label: 'Halaman Notifikasi' },
  { value: '/peta-kebun', label: 'Peta Kebun Interaktif' },
  { value: '/monitoring', label: 'Monitoring Kebun' },
  { value: '/temuan', label: 'Temuan & Masalah' },
  { value: '/tugas', label: 'Tugas Tim' },
  { value: '/persemaian', label: 'Persemaian' },
  { value: '/penanaman', label: 'Penanaman' },
  { value: '/realisasi-panen', label: 'Realisasi Panen' },
  { value: '/persediaan', label: 'Persediaan Gudang' },
  { value: '/arus-kas', label: 'Arus Kas & Keuangan' },
  { value: '/laporan', label: 'Pusat Laporan & Grafik' },
];

const PRIORITY_BADGE: Record<'RENDAH' | 'SEDANG' | 'TINGGI', { label: string; tone: 'neutral' | 'warning' | 'danger' }> = {
  RENDAH: { label: 'Prioritas Rendah', tone: 'neutral' },
  SEDANG: { label: 'Prioritas Sedang', tone: 'warning' },
  TINGGI: { label: 'Prioritas Tinggi', tone: 'danger' },
};

function isReadByUser(n: AppNotification, userId: string): boolean {
  if (Array.isArray(n.readByUserIds) && n.readByUserIds.length > 0) {
    return n.readByUserIds.includes(userId);
  }
  return n.isRead;
}

function isTargetedToUser(n: AppNotification, userId: string, role: UserRole): boolean {
  if (n.targetUserId) return n.targetUserId === userId || n.senderId === userId;
  if (n.targetRole && n.targetRole !== 'ALL') return n.targetRole === role || n.senderId === userId;
  // System notifications without explicit target are shown by relevant tupoksi or to all
  return true;
}

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, notify } = useApp();
  const items = useLiveQuery(() => db.notifications.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);

  const [tab, setTab] = useState<NotifTab>('mine');
  const [showCompose, setShowCompose] = useState(false);
  const [showDocs, setShowDocs] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'RENDAH' | 'SEDANG' | 'TINGGI'>('SEDANG');
  const [targetType, setTargetType] = useState<'ALL' | 'ROLE' | 'USER'>('ROLE');
  const [targetRole, setTargetRole] = useState<UserRole>('OPERATOR');
  const [targetUserId, setTargetUserId] = useState('');
  const [linkPath, setLinkPath] = useState('/tugas');
  const [sending, setSending] = useState(false);

  const canSendDirective = currentUser.role === 'OWNER' || currentUser.role === 'MANAGER';

  const visibleItems = useMemo(() => {
    if (!items) return [];
    const sorted = items
      .slice()
      .sort(
        (a, b) =>
          Number(isReadByUser(a, currentUser.id)) - Number(isReadByUser(b, currentUser.id)) ||
          b.createdAt.localeCompare(a.createdAt)
      );

    if (tab === 'all' && canSendDirective) return sorted;
    const mine = sorted.filter((n) => isTargetedToUser(n, currentUser.id, currentUser.role));
    if (tab === 'unread') return mine.filter((n) => !isReadByUser(n, currentUser.id));
    if (tab === 'directive') return mine.filter((n) => n.category === 'DIRECTIVE' || n.type === 'DIRECTIVE' || n.type === 'ANNOUNCEMENT');
    return mine;
  }, [items, tab, currentUser.id, currentUser.role, canSendDirective]);

  if (!items || !staff) return <LoadingState label="Memuat pusat notifikasi..." />;

  const staffById = new Map(staff.map((s) => [s.id, s]));
  const mineAll = items.filter((n) => isTargetedToUser(n, currentUser.id, currentUser.role));
  const unreadCount = mineAll.filter((n) => !isReadByUser(n, currentUser.id)).length;

  const markRead = async (n: AppNotification) => {
    if (isCloud) { try { await cloudCommand('notificationRead', [n.id]); } catch (e) { notify((e as Error).message, 'error'); } return; }
    const readSet = new Set(n.readByUserIds ?? []);
    readSet.add(currentUser.id);
    await db.notifications.update(n.id, {
      isRead: true,
      readByUserIds: Array.from(readSet),
    });
  };

  const markAllRead = async () => {
    await Promise.all(mineAll.map((n) => markRead(n)));
    notify('Semua notifikasi Anda ditandai telah dibaca.');
  };

  const openNotif = async (n: AppNotification) => {
    await markRead(n);
    if (n.linkPath && n.linkPath !== '/notifikasi') {
      navigate(n.linkPath);
    }
  };

  const handleSendDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await createNotificationDirectiveTx(
        {
          title,
          message,
          priority,
          targetRole: targetType === 'ALL' ? 'ALL' : targetType === 'ROLE' ? targetRole : undefined,
          targetUserId: targetType === 'USER' ? targetUserId : undefined,
          linkPath,
        },
        currentUser
      );
      notify('Arahan langsung berhasil dikirim ke penerima terkait.');
      setTitle('');
      setMessage('');
      setPriority('SEDANG');
      setShowCompose(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengirim arahan.', 'error');
    } finally {
      setSending(false);
    }
  };

  const formatTargetBadge = (n: AppNotification): string => {
    if (n.targetUserId) {
      const target = staffById.get(n.targetUserId);
      return `Untuk: ${target?.fullName ?? 'Pengguna Khusus'}`;
    }
    if (n.targetRole && n.targetRole !== 'ALL') {
      return `Tupoksi: ${ROLE_LABELS[n.targetRole]}`;
    }
    if (n.targetRole === 'ALL') return 'Semua Tim';
    return 'Notifikasi Sistem';
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="Pusat Notifikasi & Arahan"
        subtitle="Peringatan sistem otomatis serta arahan langsung sesuai pemegang tupoksi dan peran masing-masing."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowDocs((v) => !v)}>
              <BookOpen className="w-4 h-4" /> Dokumentasi
              {showDocs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </Button>
            {canSendDirective && (
              <Button size="sm" onClick={() => setShowCompose((v) => !v)}>
                <Megaphone className="w-4 h-4" /> Kirim Arahan
              </Button>
            )}
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={markAllRead}>
                <CheckCheck className="w-4 h-4" /> Tandai Dibaca ({unreadCount})
              </Button>
            )}
          </div>
        }
      />

      {showDocs && (
        <Card className="space-y-3 border-forest/30 bg-forest-surface/20">
          <div className="flex items-center gap-2 text-sm font-semibold text-forest">
            <BookOpen className="w-4 h-4" /> Dokumentasi Sistem Notifikasi & Alur Tupoksi
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-ink-secondary">
            <div className="p-3 rounded-lg bg-surface border border-line space-y-1">
              <div className="font-semibold text-ink">1. Jenis Notifikasi</div>
              <p>
                <strong>Otomatis Sistem:</strong> muncul dari ambang operasional seperti jadwal panen,
                monitoring terlewat, temuan risiko tinggi, stok minimum, atau piutang jatuh tempo.
              </p>
              <p>
                <strong>Arahan Langsung:</strong> dikirim oleh Pemilik atau Manajer Operasional untuk
                instruksi spesifik ke seluruh tim, satu divisi/tupoksi, atau satu akun staf.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface border border-line space-y-1">
              <div className="font-semibold text-ink">2. Penargetan Tupoksi & Prioritas</div>
              <p>
                Setiap akun hanya melihat notifikasi yang ditujukan kepadanya, ke perannya, atau ke
                semua tim. Pemilik & Manajer dapat memantau seluruh riwayat lewat tab <strong>Semua</strong>.
              </p>
              <p>
                Status baca dicatat per pengguna (`readByUserIds`) dan setiap pengiriman arahan masuk
                ke log audit permanen.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface border border-line space-y-1 md:col-span-2">
              <div className="font-semibold text-ink">3. Panduan Tindak Lanjut Per Peran</div>
              <ul className="list-disc pl-4 space-y-0.5">
                <li><strong>Pemilik / Manajer:</strong> mengirim arahan prioritas, memantau insiden risiko tinggi, dan meninjau kesiapan panen.</li>
                <li><strong>Operator Lapangan:</strong> menindaklanjuti tugas harian, inspeksi pH/PPM, dan pemeliharaan meja di peta kebun.</li>
                <li><strong>Keuangan:</strong> memproses pelunasan piutang jatuh tempo, pembelian, dan buku arus kas.</li>
                <li><strong>Pemasaran:</strong> mengikuti proyeksi panen siap jual serta jadwal pengiriman pelanggan.</li>
              </ul>
            </div>
          </div>
        </Card>
      )}

      {showCompose && canSendDirective && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-forest" />
            <h2 className="text-base font-semibold text-ink">Kirim Arahan / Notifikasi Baru</h2>
          </div>
          <form onSubmit={handleSendDirective} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Sasaran Penerima"
                value={targetType}
                onChange={(e) => {
                  const v = e.target.value as 'ALL' | 'ROLE' | 'USER';
                  setTargetType(v);
                  if (v === 'USER' && !targetUserId && staff[0]) {
                    setTargetUserId(staff[0].id);
                  }
                }}
                options={[
                  { value: 'ROLE', label: 'Per Peran / Tupoksi' },
                  { value: 'USER', label: 'Pengguna Spesifik' },
                  { value: 'ALL', label: 'Semua Tim Kebun' },
                ]}
              />

              {targetType === 'ROLE' && (
                <Select
                  label="Pilih Peran / Tupoksi"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value as UserRole)}
                  options={(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => ({
                    value: r,
                    label: ROLE_LABELS[r],
                  }))}
                />
              )}

              {targetType === 'USER' && (
                <Select
                  label="Pilih Akun Pengguna"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  options={staff
                    .filter((s) => s.isActive)
                    .map((s) => ({
                      value: s.id,
                      label: `${s.fullName} (${ROLE_LABELS[s.role]})`,
                    }))}
                />
              )}

              <Select
                label="Tingkat Prioritas"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'RENDAH' | 'SEDANG' | 'TINGGI')}
                options={[
                  { value: 'RENDAH', label: 'Rendah (Informasi)' },
                  { value: 'SEDANG', label: 'Sedang (Perlu Tindak Lanjut)' },
                  { value: 'TINGGI', label: 'Tinggi (Segera / Mendesak)' },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Input
                  label="Judul Arahan"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mis. Cek ulang pompa tandon zona C sebelum pukul 10.00"
                />
              </div>
              <Select
                label="Tautan Modul Terkait"
                value={linkPath}
                onChange={(e) => setLinkPath(e.target.value)}
                options={MODULE_LINKS}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Isi Arahan Lengkap
              </label>
              <textarea
                required
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tuliskan instruksi kerja, tenggat waktu, dan catatan penting untuk penerima..."
                className="w-full rounded-input border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-forest/40"
              />
            </div>

            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={sending}>
                <Send className="w-4 h-4" /> {sending ? 'Mengirim...' : 'Kirim Arahan'}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setShowCompose(false)}>
                Batal
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['mine', `Untuk Saya (${mineAll.length})`],
            ['unread', `Belum Dibaca (${unreadCount})`],
            ['directive', 'Arahan Langsung'],
            ...(canSendDirective ? [['all', `Semua (${items.length})`]] : []),
          ] as Array<[NotifTab, string]>
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? 'primary' : 'outline'}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <Card>
          <EmptyState
            title="Tidak ada notifikasi di tab ini"
            description="Semua indikator dan arahan untuk filter ini dalam keadaan terkendali."
          />
        </Card>
      ) : (
        <Card padding="none" className="divide-y divide-line">
          {visibleItems.map((n) => {
            const read = isReadByUser(n, currentUser.id);
            const isDirective = n.category === 'DIRECTIVE' || n.type === 'DIRECTIVE' || n.type === 'ANNOUNCEMENT';
            const pMeta = n.priority ? PRIORITY_BADGE[n.priority] : null;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => openNotif(n)}
                className={`w-full text-left p-4 hover:bg-canvas transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                  !read ? 'bg-forest-surface/35' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!read && <span className="w-2 h-2 rounded-full bg-status-danger shrink-0" />}
                    {isDirective && <Megaphone className="w-3.5 h-3.5 text-forest shrink-0" />}
                    <span className="text-sm font-semibold text-ink">{n.title}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">{n.message}</p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted pt-0.5">
                    <span>{formatDateShort(n.createdAt)}</span>
                    {n.senderName && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="w-3 h-3" /> Dari: {n.senderName}
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-canvas border border-line text-ink-secondary">
                      {formatTargetBadge(n)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {pMeta && <Badge tone={pMeta.tone}>{pMeta.label}</Badge>}
                  <Badge tone={!read ? 'warning' : 'neutral'}>{read ? 'Dibaca' : 'Baru'}</Badge>
                </div>
              </button>
            );
          })}
        </Card>
      )}
    </div>
  );
};

export default NotificationsPage;
