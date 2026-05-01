# Backup & Restore

Panduan ini disiapkan untuk menjaga PTIJS tetap bisa dibackup dan direstore 100% lokal tanpa layanan berbayar.

## Quick Commands

Backup database lokal Docker:

```powershell
npm run backup:db
```

Restore dari file backup:

```powershell
npm run restore:db -- -InputPath .\backups\ptijs-YYYYMMDD-HHMMSS.sql
```

## Default Assumptions

- Container MySQL: `ptijs_mysql`
- Database: `ptijs`
- User aplikasi: `ptijs_user`
- Folder backup lokal: `.\backups`

Semua nilai itu bisa dioverride lewat parameter PowerShell jika environment Anda berbeda.

## Contoh Override

```powershell
.\scripts\backup-mysql.ps1 -ContainerName ptijs_mysql -Database ptijs -Username ptijs_user -Password ptijs_pass -OutputDir .\backups
```

```powershell
.\scripts\restore-mysql.ps1 -InputPath .\backups\ptijs-20260328-120000.sql -ContainerName ptijs_mysql
```

## Catatan Operasional

- Backup folder `backups/` sudah di-ignore dari git.
- Untuk produksi sungguhan, backup database harus dijadwalkan di level infrastruktur atau cron, bukan manual saja.
- Backup SQL ini tidak mencakup file upload runtime. Folder berikut perlu dibackup terpisah jika dipakai di produksi:
  - `backend/public/uploads`
  - `backend/private`
- Sebelum restore ke environment aktif, matikan write traffic atau lakukan di maintenance window agar konsistensi data terjaga.
