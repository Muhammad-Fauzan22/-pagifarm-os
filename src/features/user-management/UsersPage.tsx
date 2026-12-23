import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { KeyRound, Power, RotateCcw, ShieldCheck, UserPlus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import {
  createUserTx,
  resetUserPasswordTx,
  toggleUserActiveTx,
  updateUserPermissionsTx,
  updateUserRoleTx,
} from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { ROLE_LABELS } from '@/domain/constants';
import {
  PERMISSION_GROUPS,
  buildPermissionOverrides,
  getEffectivePermissions,
  type Permission,
} from '@/domain/policies';
import type { StaffProfile, UserRole } from '@/types/entities';
import { AccessDenied, Badge, Button, Card, Input, LoadingState, PageHeader, Select } from '@/components/ui';

import { TemporaryPasswordField } from './TemporaryPasswordField';

interface PermissionMatrixProps {
  selected: Permission[];
  onChange: (next: Permission[]) => void;
  onResetDefault: () => void;
  isOwner: boolean;
}

const PermissionMatrix: React.FC<PermissionMatrixProps> = ({
  selected,
  onChange,
  onResetDefault,
  isOwner,
}) => {
  const selectedSet = new Set(selected);
  const locked=(p:Permission)=>!isOwner&&p.startsWith('notifications.');

  const toggle = (perm: Permission) => {
    if(locked(perm))return;
    const next = new Set(selectedSet);
    if (next.has(perm)) next.delete(perm);
    else next.add(perm);
    onChange(Array.from(next));
  };

  const toggleGroup = (keys: Permission[]) => {
    keys=keys.filter(k=>!locked(k));
    const allChecked = keys.every((k) => selectedSet.has(k));
    const next = new Set(selectedSet);
    if (allChecked) {
      keys.forEach((k) => next.delete(k));
    } else {
      keys.forEach((k) => next.add(k));
    }
    onChange(Array.from(next));
  };

  return (
    <div className="space-y-3 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Kuasa Akses &amp; Data yang Bisa Dilihat
          </h3>
          <p className="text-xs text-ink-secondary">
            Centang modul dan kewenangan yang boleh dilihat atau dijalankan akun ini ({selected.length} aktif).
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onResetDefault}>
          <RotateCcw className="w-3.5 h-3.5" /> Reset ke Default Peran
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {PERMISSION_GROUPS.map((group) => {
          const keys = group.items.map((i) => i.key);
          const allChecked = keys.every((k) => selectedSet.has(k));
          const activeCount = keys.filter((k) => selectedSet.has(k)).length;
          return (
            <div key={group.id} className="rounded-lg border border-line bg-canvas/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5">
                <span className="text-xs font-semibold text-ink">{group.title}</span>
                <button
                  type="button"
                  onClick={() => toggleGroup(keys)}
                  className="text-[11px] font-medium text-forest hover:underline"
                >
                  {allChecked ? 'Hapus semua' : `Pilih semua (${activeCount}/${keys.length})`}
                </button>
              </div>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start gap-2 text-xs cursor-pointer hover:bg-surface/60 rounded p-1 -m-1"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSet.has(item.key)}
                      disabled={locked(item.key)}
                      onChange={() => toggle(item.key)}
                      className="mt-0.5 rounded border-line text-forest focus:ring-forest"
                    />
                    <span className="leading-tight">
                      <span className="font-medium text-ink block">{item.label} <span className="font-normal text-[10px] text-ink-muted">{item.key.endsWith(".view")?"· Lihat":item.key.endsWith(".manage")||item.key.endsWith(".create")||item.key.endsWith(".record")?"· Isi/kelola":"· Aksi"}</span></span>
                      <span className="text-[11px] text-ink-muted block">{item.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const UsersPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const staff = useLiveQuery(() => db.staff.toArray(), []);

  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('OPERATOR');
  const [initialPassword, setInitialPassword] = useState('');
  const [createPermissions, setCreatePermissions] = useState<Permission[]>(
    getEffectivePermissions('OPERATOR')
  );
  const [saving, setSaving] = useState(false);

  const [resetTarget, setResetTarget] = useState<StaffProfile | null>(null);
  const [tempPassword, setTempPassword] = useState('');

  const [permTarget, setPermTarget] = useState<StaffProfile | null>(null);
  const [editPermissions, setEditPermissions] = useState<Permission[]>([]);

  if (!can('users.manage')) return <AccessDenied moduleName="Manajemen Pengguna" />;
  if (!staff) return <LoadingState />;

  const handleRoleChange = async (userId: string, nextRole: UserRole) => {
    try {
      await updateUserRoleTx(userId, nextRole, currentUser);
      notify('Peran pengguna berhasil diperbarui.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengubah peran.', 'error');
    }
  };

  const handleToggleActive = async (user: StaffProfile) => {
    try {
      await toggleUserActiveTx(user.id, !user.isActive, currentUser);
      notify(
        `Akun ${user.username ?? user.fullName} berhasil ${user.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengubah status akun.', 'error');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const overrides = buildPermissionOverrides(role, createPermissions);
      await createUserTx(
        {
          fullName,
          username,
          email,
          phone,
          role,
          initialPassword,
          permissionOverrides: overrides,
        },
        currentUser
      );
      notify(`Akun baru "${username.trim().toLowerCase()}" berhasil dibuat dengan hak akses khusus.`);
      setFullName('');
      setUsername('');
      setEmail('');
      setPhone('');
      setRole('OPERATOR');
      setInitialPassword('');
      setCreatePermissions(getEffectivePermissions('OPERATOR'));
      setShowCreate(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat akun baru.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      await resetUserPasswordTx(resetTarget.id, tempPassword, currentUser);
      notify(
        `Kata sandi sementara untuk ${resetTarget.username ?? resetTarget.fullName} berhasil diatur.`
      );
      setResetTarget(null);
      setTempPassword('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mereset kata sandi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openPermEditor = (user: StaffProfile) => {
    setPermTarget(user);
    setEditPermissions(
      getEffectivePermissions(
        user.role,
        Boolean(user.financeDelegated),
        user.permissionOverrides
      )
    );
  };

  const handleSavePermissions = async () => {
    if (!permTarget) return;
    setSaving(true);
    try {
      let overrides = buildPermissionOverrides(
        permTarget.role,
        editPermissions,
        Boolean(permTarget.financeDelegated)
      );
      if(currentUser.role!=='OWNER'&&overrides)overrides={grant:overrides.grant?.filter(k=>!k.startsWith('notifications.')),revoke:overrides.revoke?.filter(k=>!k.startsWith('notifications.'))};
      await updateUserPermissionsTx(permTarget.id, overrides, currentUser);
      notify(`Kuasa akses & visibilitas data untuk ${permTarget.fullName} berhasil disimpan.`);
      setPermTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui hak akses.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manajemen Pengguna & Hak Akses"
        subtitle="Kelola akun tim kebun, peran dasar, kuasa kewenangan, data yang boleh dilihat per akun, serta reset kata sandi."
        actions={
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            <UserPlus className="w-4 h-4" /> Tambah Akun
          </Button>
        }
      />

      <Card className="space-y-1">
        <p className="text-sm font-semibold text-ink">Pengelolaan kata sandi</p>
        <p className="text-xs text-ink-secondary">Kata sandi lama tidak dapat dilihat. Buat atau reset kata sandi sementara, salin sebelum menyimpan, dan nonaktifkan akun pegawai yang keluar. Jangan gunakan satu akun bersama.</p>
      </Card>

      {showCreate && (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-ink">Tambah Akun Staf Baru</h2>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Input
                label="Nama lengkap"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Mis. Andi Saputra"
              />
              <Input
                label="Username login"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Mis. andi.ops"
              />
              <Input
                label="Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="andi@pagifarm.local"
              />
              <Input
                label="No. HP (opsional)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812-xxxx-xxxx"
              />
              <Select
                label="Peran Dasar (Template)"
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setRole(nextRole);
                  setCreatePermissions(getEffectivePermissions(nextRole));
                }}
                options={(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => ({
                  value: r,
                  label: ROLE_LABELS[r],
                }))}
              />
              <TemporaryPasswordField label="Kata sandi sementara (min. 8 karakter)" value={initialPassword} onChange={setInitialPassword} />
            </div>

            <PermissionMatrix
              isOwner={currentUser.role==='OWNER'}
              selected={createPermissions}
              onChange={setCreatePermissions}
              onResetDefault={() => setCreatePermissions(getEffectivePermissions(role))}
            />

            <div className="flex gap-2 pt-1">
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Menyimpan...' : 'Buat Akun'}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setShowCreate(false)}>
                Batal
              </Button>
            </div>
          </form>
        </Card>
      )}

      {permTarget && (
        <Card className="border-forest/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Atur Kuasa &amp; Data: {permTarget.fullName}
              </h2>
              <p className="text-xs text-ink-secondary">
                Username: <span className="font-mono">{permTarget.username ?? permTarget.email}</span> · Peran dasar: {ROLE_LABELS[permTarget.role]}
              </p>
            </div>
          </div>

          <PermissionMatrix
              isOwner={currentUser.role==='OWNER'}
            selected={editPermissions}
            onChange={setEditPermissions}
            onResetDefault={() =>
              setEditPermissions(
                getEffectivePermissions(permTarget.role, Boolean(permTarget.financeDelegated))
              )
            }
          />

          <div className="flex gap-2">
            <Button size="sm" disabled={saving} onClick={handleSavePermissions}>
              {saving ? 'Menyimpan...' : 'Simpan Hak Akses'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setPermTarget(null)}>
              Batal
            </Button>
          </div>
        </Card>
      )}

      {resetTarget && (
        <Card className="border-amber-300 bg-amber-50/40 space-y-3">
          <h2 className="text-sm font-semibold text-ink">
            Reset Kata Sandi: {resetTarget.fullName} ({resetTarget.username ?? resetTarget.email})
          </h2>
          <form onSubmit={handleResetPassword} className="flex flex-col sm:flex-row gap-2 sm:items-end">
            <div className="flex-1">
              <TemporaryPasswordField label="Kata sandi sementara baru (min. 8 karakter)" value={tempPassword} onChange={setTempPassword} />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={saving}>
                Simpan Reset
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setResetTarget(null);
                  setTempPassword('');
                }}
              >
                Batal
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Nama Lengkap</th>
              <th className="text-left px-4 py-3 font-medium">Username</th>
              <th className="text-left px-4 py-3 font-medium">Peran</th>
              <th className="text-left px-4 py-3 font-medium">Status &amp; Akses</th>
              <th className="text-right px-4 py-3 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {staff.map((s) => {
              const grantCount = s.permissionOverrides?.grant?.length ?? 0;
              const revokeCount = s.permissionOverrides?.revoke?.length ?? 0;
              const hasCustom = grantCount > 0 || revokeCount > 0;
              return (
                <tr key={s.id} className="hover:bg-canvas/70">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-ink">{s.fullName}</div>
                    <div className="text-[11px] text-ink-muted">{s.email}</div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-ink-secondary">
                    {s.username ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 w-52">
                    <Select
                      aria-label={`Peran untuk ${s.fullName}`}
                      value={s.role}
                      onChange={(e) => handleRoleChange(s.id, e.target.value as UserRole)}
                      options={(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => ({
                        value: r,
                        label: ROLE_LABELS[r],
                      }))}
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1 items-start">
                      <Badge tone={s.isActive ? 'success' : 'neutral'}>
                        {s.isActive ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                      {s.mustChangePassword && (
                        <Badge tone="warning">Wajib ganti sandi</Badge>
                      )}
                      {hasCustom && (
                        <Badge tone="forest">
                          Kustom (+{grantCount}/-{revokeCount})
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openPermEditor(s)}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Atur Akses
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setResetTarget(s);
                          setTempPassword('');
                        }}
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset Sandi
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={s.id === currentUser.id}
                        onClick={() => {if(!s.isActive||window.confirm('Nonaktifkan akses pengguna ini? Akun dan riwayat tetap tersimpan.'))void handleToggleActive(s);}}
                      >
                        <Power className="w-3.5 h-3.5" /> {s.isActive ? 'Hapus akses / nonaktifkan' : 'Aktifkan'}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

export default UsersPage;
