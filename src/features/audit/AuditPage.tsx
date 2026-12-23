import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { auditText } from '@/domain/auditText';
import { useApp } from '@/app/providers/AppContext';
import { ROLE_LABELS } from '@/domain/constants';
import { formatDateShort } from '@/utils/format';
import { AccessDenied, Badge, Card, LoadingState, PageHeader } from '@/components/ui';

export const AuditPage: React.FC = () => {
  const { can } = useApp();
  const logs = useLiveQuery(() => db.auditLogs.orderBy('createdAt').reverse().limit(100).toArray(), []);

  if (!can('audit.view')) return <AccessDenied moduleName="Riwayat Aktivitas" />;
  if (!logs) return <LoadingState />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Riwayat Aktivitas & Audit"
        subtitle="Catatan kronologis perubahan data penting, pembalikan transaksi, dan manajemen pengguna."
      />
      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Waktu</th>
              <th className="text-left px-4 py-3 font-medium">Pengguna</th>
              <th className="text-left px-4 py-3 font-medium">Aksi</th>
              <th className="text-left px-4 py-3 font-medium">Entitas</th>
              <th className="text-left px-4 py-3 font-medium">Ringkasan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {logs.map((l) => (
              <tr key={l.id} className="hover:bg-canvas/70">
                <td className="px-4 py-2.5 text-xs whitespace-nowrap">{formatDateShort(l.createdAt)}</td>
                <td className="px-4 py-2.5">
                  <div className="font-medium text-xs">{l.actorName}</div>
                  <div className="text-[11px] text-ink-muted">{ROLE_LABELS[l.actorRole]}</div>
                </td>
                <td className="px-4 py-2.5"><Badge tone="neutral">{l.action}</Badge></td>
                <td className="px-4 py-2.5 text-xs font-mono text-ink-muted">{l.entityType}</td>
                <td className="px-4 py-2.5 text-xs min-w-[16rem] [overflow-wrap:anywhere]">{auditText(l)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

export default AuditPage;
