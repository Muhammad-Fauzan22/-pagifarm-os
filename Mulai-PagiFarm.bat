@echo off
setlocal EnableDelayedExpansion
title PagiFarm OS - Produksi Lokal
cd /d "%~dp0"

echo ========================================================
echo   PAGIFARM OS - Sistem Manajemen Kebun Hidroponik
echo ========================================================
echo.

if not exist "package.json" (
  echo [GAGAL] File package.json tidak ditemukan di folder ini.
  echo Pastikan Anda sudah mengekstrak seluruh isi ZIP terlebih dahulu.
  echo Jangan klik Mulai-PagiFarm.bat langsung dari dalam ZIP.
  echo.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  if exist "%ProgramFiles%\nodejs\node.exe" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
  ) else if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
    set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
  ) else (
    echo [GAGAL] Node.js belum terpasang di komputer ini.
    echo Unduh dan pasang Node.js LTS dari: https://nodejs.org/
    echo.
    pause
    exit /b 1
  )
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] npm.cmd tidak ditemukan. Pasang ulang Node.js LTS.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Mengunduh paket aplikasi pertama kali...
  call npm.cmd install
  if errorlevel 1 (
    echo [GAGAL] Instalasi paket gagal. Periksa koneksi internet.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [2/3] Membangun hasil produksi PagiFarm OS...
  call npm.cmd run build
  if errorlevel 1 (
    echo [GAGAL] Build produksi gagal.
    pause
    exit /b 1
  )
)

echo [3/3] Menjalankan hasil build di http://localhost:4173 ...
echo Browser akan terbuka otomatis dalam 3 detik.
echo Biarkan jendela hitam ini tetap terbuka selama memakai aplikasi.
echo.
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:4173"
call npm.cmd run preview -- --host localhost --port 4173 --strictPort
pause
