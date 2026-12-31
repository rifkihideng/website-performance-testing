# Website Performance Testing

Project **mandiri (standalone)** untuk melakukan *automated website performance testing* menggunakan [Grafana k6](https://grafana.com/docs/k6/latest/) dan [GitHub Actions](https://docs.github.com/actions) yang dijalankan pada **self-hosted GitHub Runner di laptop Windows**.

Project ini tidak bergantung pada repository SwapAU ataupun repository DevSecOps lainnya, dan khusus untuk *performance testing* (tidak menggunakan SonarQube, OWASP ZAP, Docker, ataupun security scanning).

---

## 1. Tujuan Project

- Mengukur performa website eksternal secara otomatis dan berulang.
- Mendeteksi penurunan performa (regresi) sebelum rilis.
- Menemukan *bottleneck* melalui skenario stress, spike, dan soak.
- Menghasilkan laporan HTML yang mudah dibaca serta raw result JSON.
- Menerapkan *quality gate* otomatis (PASS/FAIL) berbasis threshold.

Target website **dapat diganti tanpa mengubah source code** — cukup mengubah nilai `BASE_URL`.

## 2. Arsitektur Sistem

```
                    +----------------------------------+
                    |        GitHub Repository         |
                    |  (kode skenario k6 + workflow)   |
                    +----------------+-----------------+
                                     |
                        GitHub Actions (orchestration)
                        workflow_dispatch (manual trigger)
                                     |
                    +----------------+-----------------+
                    |  Self-hosted GitHub Runner       |
                    |  (laptop Windows + PowerShell)   |
                    |  1. validasi BASE_URL            |
                    |  2. cek/install k6               |
                    |  3. jalankan skenario k6         |
                    |  4. generate HTML + JSON report  |
                    |  5. evaluasi quality gate        |
                    +----------------+-----------------+
                                     |
                    +----------------+-----------------+
                    |    Target Website (eksternal)    |
                    |    URL dari secret BASE_URL      |
                    +----------------+-----------------+
                                     |
                    +----------------+-----------------+
                    |  GitHub Actions Artifacts        |
                    |  (HTML + JSON report hasil uji)  |
                    +----------------------------------+
```

Alur singkat:

1. Pengguna memicu `workflow_dispatch` dan memilih skenario.
2. Runner Windows melakukan checkout, memvalidasi `BASE_URL`, dan memastikan k6 terpasang.
3. Skenario k6 dijalankan dengan target `BASE_URL`.
4. Raw JSON summary ditulis ke `reports/raw/`.
5. `scripts/generate-report.js` menghasilkan laporan HTML dan JSON di `reports/`.
6. Quality gate dievaluasi (PASS/FAIL) dan ditampilkan pada GitHub Actions Summary.
7. Seluruh report diunggah sebagai GitHub Actions Artifact.

## 3. Technology Stack

| Komponen | Teknologi |
| --- | --- |
| Performance engine | Grafana k6 |
| Test scripts | JavaScript (ES modules) |
| Orchestration | GitHub Actions |
| Runner | Self-hosted GitHub Runner (Windows) |
| Shell | Windows PowerShell |
| Report | HTML (standalone) + JSON (raw results) |

## 4. Struktur Repository

```
website-performance-testing/
├── .github/workflows/performance-test.yml   # workflow GitHub Actions
├── tests/
│   ├── helpers.js                           # helper bersama seluruh skenario
│   └── scenarios/
│       ├── smoke-test.js
│       ├── load-test.js
│       ├── stress-test.js
│       ├── spike-test.js
│       └── soak-test.js
├── config/thresholds.js                     # threshold (quality gate) terpusat
├── scripts/generate-report.js               # generator laporan HTML + JSON
├── reports/                                 # hasil pengujian (di-generate)
│   └── raw/                                 # raw JSON summary dari k6
├── docs/performance-testing-guide.md        # panduan detail
├── .gitignore
└── README.md
```

## 5. Instalasi k6 pada Windows

Tiga cara instalasi:

### 5.1 Dengan winget (direkomendasikan)

```powershell
winget install --id GrafanaLabs.k6 --exact --accept-source-agreements --accept-package-agreements
```

Tutup dan buka kembali terminal (atau service runner) agar PATH diperbarui, lalu verifikasi:

```powershell
k6 version
```

### 5.2 Dengan Chocolatey

```powershell
choco install k6 -y
```

### 5.3 Manual (portable ZIP)

1. Unduh rilis terbaru dari https://github.com/grafana/k6/releases
2. Pilih `k6-v<versi>-windows-amd64.zip`.
3. Ekstrak dan letakkan `k6.exe` ke folder, misalnya `C:\tools\k6\k6.exe`.
4. Tambahkan `C:\tools\k6` ke `PATH` (System Properties → Environment Variables).

Workflow juga dapat menginstal k6 secara otomatis lewat winget bila belum ditemukan.

## 6. Konfigurasi Self-hosted GitHub Runner

1. Buka repository GitHub → **Settings → Actions → Runners** → **New self-hosted runner**.
2. Pilih OS **Windows** dan ikuti perintah yang ditampilkan di PowerShell (download runner, konfigurasi token).
3. Jalankan runner sebagai **service** (opsional, agar tetap berjalan setelah logout):

   ```powershell
   ./run.cmd          # jalankan interaktif (untuk pengujian)
   ./svc.cmd install  # pasang sebagai Windows service
   ./svc.cmd start
   ```

4. Pastikan runner terdaftar dengan status **Idle**.
5. Workflow menggunakan label `self-hosted` (`runs-on: self-hosted`). Jika Anda menambahkan label sendiri saat mendaftarkan runner, sesuaikan nilai `runs-on` pada [performance-test.yml](.github/workflows/performance-test.yml).

> **Prasyarat pada mesin runner**: `k6` (diinstal otomatis oleh workflow bila winget tersedia) dan **Node.js LTS** (untuk `scripts/generate-report.js`). Pastikan `node` dapat dipanggil dari PATH.

> Pastikan laptop tempat runner berjalan tidak mati/tidur saat pengujian berlangsung.

## 7. Konfigurasi GitHub Secrets

Buka **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Contoh nilai | Keterangan |
| --- | --- | --- |
| `BASE_URL` | `https://example.com` | Target website yang akan diuji (wajib) |

Nilai `BASE_URL` juga dapat diberikan saat memicu workflow melalui input `base_url` (menggantikan secret untuk run tersebut).

> **Jangan** masukkan kredensial ke dalam URL (mis. `https://user:pass@example.com`) — workflow akan menolak URL semacam itu.

## 8. Cara Menjalankan Workflow

1. Buka tab **Actions** pada repository.
2. Pilih workflow **Website Performance Testing**.
3. Klik **Run workflow**.
4. Pilih:
   - **scenario**: `smoke`, `load`, `stress`, `spike`, atau `soak`.
   - **base_url** (opsional): kosongkan untuk memakai secret `BASE_URL`.
   - **vus / duration** (opsional): override beban/durasi untuk run tersebut.
5. Klik **Run workflow**.

Setelah selesai:

- **Summary** menampilkan ringkasan hasil + status quality gate.
- **Artifacts** berisi `performance-report-<scenario>-<run_id>.zip` (HTML + JSON).

### Menjalankan secara lokal (tanpa GitHub Actions)

```powershell
$env:BASE_URL = "https://example.com"
k6 run tests/scenarios/smoke-test.js
node scripts/generate-report.js --json reports/raw/smoke-<timestamp>.json
```

## 9. Penjelasan Skenario

| Skenario | Default | Tujuan | Env override utama |
| --- | --- | --- | --- |
| **Smoke** | 2 VU, 30 dtk | Memastikan website dapat diakses; memeriksa status HTTP & response time. | `SMOKE_VUS`, `SMOKE_DURATION` |
| **Load** | 25 VU, 3 mnt | Mengukur performa pada kondisi beban normal. | `LOAD_VUS`, `LOAD_DURATION` |
| **Stress** | ramp ke 100 VU (4 mnt), hold 2 mnt | Menaikkan VU bertahap untuk menemukan titik degradasi/bottleneck. | `STRESS_MAX_VUS`, `STRESS_RAMP_DURATION`, `STRESS_HOLD_DURATION` |
| **Spike** | baseline 10 VU → spike 200 VU (1 mnt) | Mensimulasikan lonjakan traffic mendadak. | `SPIKE_BASELINE_VUS`, `SPIKE_PEAK_VUS`, `SPIKE_PEAK_DURATION` |
| **Soak** | 20 VU, 30 mnt | Menjalankan beban panjang untuk mendeteksi degradasi bertahap. | `SOAK_VUS`, `SOAK_DURATION` |

Batas keamanan (safety cap) yang selalu diberlakukan:

- Stress & spike: maksimum **500 VU**.
- Soak: maksimum **100 VU** dan **60 menit**.
- Load: 10–50 VU, 2–5 menit.
- Smoke: 1–2 VU, 10–120 detik.

Semua skenario hanya melakukan **HTTP GET** (read-only) — tidak ada operasi yang mengubah/menghapus data.

## 10. Performance Metrics & Threshold

Metric yang diukur: Average/Min/Max response time, P90/P95/P99 latency, requests per second, total requests, failed requests, HTTP error rate, dan jumlah virtual users.

Threshold awal (dapat dikonfigurasi lewat env):

| Env var | Default | Arti |
| --- | --- | --- |
| `THRESHOLD_P95_MS` | `500` | P95 latency < 500 ms |
| `THRESHOLD_P99_MS` | `1000` | P99 latency < 1000 ms |
| `THRESHOLD_FAILURE_RATE` | `0.01` | HTTP failure rate < 1% |

Quality gate:

- **PASS** — seluruh threshold utama terpenuhi.
- **FAIL** — threshold dilanggar, website tidak dapat diakses, atau test script error.

## 11. Cara Membaca HTML Report

Buka file `reports/<scenario>-<timestamp>.html` pada browser:

- **Status badge** (kanan atas): `PASS`/`FAIL` keseluruhan.
- **Test Information**: target, jenis pengujian, waktu mulai/selesai, durasi, quality gate.
- **Performance Metrics**: seluruh metric (response time, throughput, error rate, VU, dll).
- **Threshold Evaluation**: daftar threshold dan hasilnya (hijau = PASS, merah = FAIL).

Lihat [docs/performance-testing-guide.md](docs/performance-testing-guide.md) untuk pembahasan lebih detail.

## 12. Troubleshooting

| Gejala | Solusi |
| --- | --- |
| `BASE_URL is empty` | Tambahkan secret `BASE_URL` atau isi input `base_url` saat memicu workflow. |
| `k6 is not installed` | Instal k6 (lihat bagian 5), atau pastikan `winget` tersedia agar workflow dapat menginstal otomatis. |
| Runner tidak muncul di Actions | Periksa **Settings → Actions → Runners**; pastikan service runner berjalan (`./svc.cmd status` / Task Manager). |
| Job tidak pernah berjalan | Runner offline atau label `runs-on` tidak cocok dengan label runner. |
| Artifact kosong | k6 gagal sebelum menghasilkan summary; lihat log step `Run k6 scenario`. |
| Quality gate FAIL padahal website normal | Threshold terlalu ketat; naikkan `THRESHOLD_P95_MS`/`THRESHOLD_FAILURE_RATE` untuk run tersebut. |
| Koneksi timeout | Website tidak dapat diakses dari laptop runner; periksa firewall/proxy dan pastikan URL valid. |

---

## ⚠️ Safety Rules

- Hanya lakukan pengujian pada website yang **Anda miliki atau telah mendapatkan izin**.
- Jangan mengirim beban besar tanpa persetujuan; mulai dari skenario **smoke**.
- Stress, spike, dan soak memiliki batas maksimum VU dan durasi (lihat bagian 9).
- Semua skenario bersifat **read-only** (HTTP GET) dan tidak mengubah/menghapus data.
- Kredensial tidak boleh ditulis pada URL atau log.
