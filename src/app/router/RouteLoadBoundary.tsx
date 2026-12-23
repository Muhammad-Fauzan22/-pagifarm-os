import React from 'react';
import { useLocation } from 'react-router-dom';
import { Card, Button } from '@/components/ui';

class LoadBoundary extends React.Component<{children: React.ReactNode}, {failed:boolean}> {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    if (this.state.failed) {
      return <div className="min-h-screen flex items-center justify-center bg-canvas p-4">
        <Card className="max-w-lg space-y-3">
          <h1 className="text-xl font-semibold text-forest">Halaman belum dapat dimuat</h1>
          <p className="text-sm text-ink-secondary">Modul mungkin belum pernah dimuat di perangkat ini atau aplikasi baru saja diperbarui. Periksa koneksi, lalu muat ulang.</p>
          <Button onClick={() => window.location.reload()}>Muat Ulang</Button>
        </Card>
      </div>;
    }
    return this.props.children;
  }
}
export function RouteLoadBoundary({children}:{children:React.ReactNode}) {
  const {pathname} = useLocation();
  return <LoadBoundary key={pathname}>{children}</LoadBoundary>;
}
