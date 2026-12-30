<# : batch portion
@echo off
title Update Game Jejak Sirah
mode con: cols=66 lines=22
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression ([System.IO.File]::ReadAllText('%~f0'))"
pause
goto :eof
#>

$Host.UI.RawUI.WindowTitle = 'Update Game Jejak Sirah'
Clear-Host

Write-Host ''
Write-Host '  +----------------------------------------------------------+' -ForegroundColor DarkGreen
Write-Host '  |  JEJAK SIRAH  ::  GITHUB & CLOUDFLARE AUTO-DEPLOY        |' -ForegroundColor Yellow
Write-Host '  +----------------------------------------------------------+' -ForegroundColor DarkGreen
Write-Host ''

$pesan = Read-Host '  Catatan update (Enter = default)'
if ([string]::IsNullOrWhiteSpace($pesan)) { $pesan = 'update konten game' }

function Show-Bar($pct, $text) {
    $filled = [math]::Round($pct / 5)
    $empty = 20 - $filled
    $bar = ([string][char]0x2588 * $filled) + ([string][char]0x2591 * $empty)
    Write-Host -NoNewline ("`r  {0} {1,3}% | {2}          " -f $bar, $pct, $text) -ForegroundColor Green
}

Write-Host ''
Show-Bar 10 'Mengecek perubahan file...'
$status = @(git status --porcelain)
if ($status.Count -eq 0 -or ($status.Count -eq 1 -and [string]::IsNullOrWhiteSpace($status[0]))) {
    Write-Host ''
    Write-Host ''
    Write-Host '  [!] Tidak ada file baru atau yang diubah.' -ForegroundColor DarkYellow
    Write-Host ''
    exit
}

$count = $status.Count
Start-Sleep -Milliseconds 300

Show-Bar 35 "Menyiapkan $count file..."
git add . | Out-Null
Start-Sleep -Milliseconds 300

Show-Bar 65 'Menyimpan riwayat commit...'
git commit -m "$pesan" | Out-Null
Start-Sleep -Milliseconds 300

Show-Bar 85 'Mengunggah ke GitHub...'
git push -q

Show-Bar 100 'Selesai! Cloudflare otomatis update.'
Write-Host ''
Write-Host ''
Write-Host '  ------------------------------------------------------------' -ForegroundColor DarkGreen
Write-Host "  RINGKASAN ($count FILE DIPROSES):" -ForegroundColor Cyan

foreach ($f in $status) {
    if ($f.Length -ge 3) {
        $code = $f.Substring(0, 2).Trim()
        $name = $f.Substring(3).Trim()
        $tag = switch ($code) {
            'M'  { '[UBAH] ' }
            '??' { '[BARU] ' }
            'A'  { '[BARU] ' }
            'D'  { '[HAPUS]' }
            default { '[-]    ' }
        }
        Write-Host "    $tag $name" -ForegroundColor Gray
    }
}

Write-Host '  ------------------------------------------------------------' -ForegroundColor DarkGreen
Write-Host '  Tunggu +-25 detik agar tayang online.' -ForegroundColor White
Write-Host ''
