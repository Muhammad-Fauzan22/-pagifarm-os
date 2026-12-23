#!/bin/bash
cd "$(dirname "$0")"

echo "========================================================"
echo "  PAGIFARM OS - Sistem Manajemen Kebun Hidroponik"
echo "========================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[GAGAL] Node.js belum terpasang. Unduh dari https://nodejs.org/"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[1/3] Mengunduh paket aplikasi pertama kali..."
  npm install || { echo "[GAGAL] npm install gagal."; exit 1; }
fi

if [ ! -f "dist/index.html" ]; then
  echo "[2/3] Membangun hasil produksi PagiFarm OS..."
  npm run build || { echo "[GAGAL] npm run build gagal."; exit 1; }
fi

echo "[3/3] Menjalankan hasil build di http://localhost:4173 ..."
(
  sleep 3
  if command -v open >/dev/null 2>&1; then
    open "http://localhost:4173"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:4173"
  fi
) &

npm run preview -- --host localhost --port 4173 --strictPort
