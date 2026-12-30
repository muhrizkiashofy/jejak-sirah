@echo off
title Update Game Jejak Sirah
echo ==========================================
echo   MENGIRIM UPDATE KE GITHUB DAN CLOUDFLARE
echo ==========================================
echo.

set /p pesan="Ketik catatan update (lalu tekan Enter): "
if "%pesan%"=="" set pesan=update konten game

echo.
echo [1/3] Menyiapkan file yang berubah...
git add .

echo [2/3] Menyimpan riwayat perubahan...
git commit -m "%pesan%"

echo [3/3] Mengunggah ke GitHub (Cloudflare otomatis update)...
git push

echo.
echo ==========================================
echo   SELESAI! Tunggu +-25 detik agar tayang.
echo ==========================================
pause
