# Performance Testing Guide

Panduan detail untuk menjalankan dan memahami project *website performance testing* ini.

## Daftar Isi

1. [Prinsip Dasar](#prinsip-dasar)
2. [Konfigurasi Target Website](#konfigurasi-target-website)
3. [Konfigurasi Threshold (Quality Gate)](#konfigurasi-threshold-quality-gate)
4. [Referensi Skenario](#referensi-skenario)
5. [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
6. [Menjalankan dari GitHub Actions](#menjalankan-dari-github-actions)
7. [Membaca Laporan](#membaca-laporan)
8. [Safety & Batasan](#safety--batasan)
9. [Troubleshooting Lanjutan](#troubleshooting-lanjutan)

## Prinsip Dasar

- **Target diganti lewat konfigurasi.** Tidak ada URL yang di-hardcode pada script. Target berasal dari environment variable `BASE_URL` (GitHub Secret atau input workflow).
- **Satu skenario = satu script k6.** Masing-masing memiliki default yang dapat di-override lewat environment variable.
- **Read-only.** Seluruh request menggunakan HTTP GET; tidak ada POST/PUT/DELETE.
- **Quality gate otomatis.** Hasil akhir selalu PASS atau FAIL, tercermin pada status job dan GitHub Actions Summary.

## Konfigurasi Target Website

`BASE_URL` harus berupa URL absolut `http://` atau `https://`, contoh:

```
BASE_URL=https://example.com
```

Aturan validasi yang diterapkan (di workflow dan di script k6):

1. Tidak boleh kosong.
2. Harus diawali `http://` atau `https://`.
3. Tidak boleh mengandung kredensial (`https://user:pass@host`).

## Konfigurasi Threshold (Quality Gate)

Threshold didefinisikan terpusat pada [config/thresholds.js](../config/thresholds.js).

| Environment variable | Default | Keterangan |
| --- | --- | --- |
| `THRESHOLD_P95_MS` | `500` | P95 latency harus di bawah nilai ini (ms) |
| `THRESHOLD_P99_MS` | `1000` | P99 latency harus di bawah nilai ini (ms) |
| `THRESHOLD_FAILURE_RATE` | `0.01` | HTTP failure rate harus di bawah 1% |

Contoh menaikkan budget untuk skenario stress di GitHub Actions: tambahkan environment variable pada workflow atau jalankan lokal dengan:

```powershell
$env:THRESHOLD_P95_MS = "800"
$env:THRESHOLD_FAILURE_RATE = "0.02"
k6 run tests/scenarios/stress-test.js
```

> Catatan: skenario stress/spike dirancang untuk *menemukan* titik degradasi. Wajar bila threshold default dilanggar saat sistem benar-benar jenuh — quality gate akan menandainya FAIL agar menjadi sinyal.

## Referensi Skenario

### Smoke Test (`smoke-test.js`)

| Env var | Default | Rentang | Keterangan |
| --- | --- | --- | --- |
| `SMOKE_VUS` | `2` | 1–2 | Jumlah virtual user |
| `SMOKE_DURATION` | `30s` | 10s–120s | Durasi |

### Load Test (`load-test.js`)

| Env var | Default | Rentang | Keterangan |
| --- | --- | --- | --- |
| `LOAD_VUS` | `25` | 10–50 | Virtual user |
| `LOAD_DURATION` | `3m` | 120s–300s | Durasi |

### Stress Test (`stress-test.js`)

| Env var | Default | Batas | Keterangan |
| --- | --- | --- | --- |
| `STRESS_MAX_VUS` | `100` | maks. 500 | Puncak VU (safety cap 500) |
| `STRESS_RAMP_DURATION` | `4m` | 30s–900s | Durasi kenaikan bertahap |
| `STRESS_HOLD_DURATION` | `2m` | 30s–900s | Durasi menahan beban puncak |

Pola tahapan: warm-up 10% VU → ramp ke `STRESS_MAX_VUS` → hold → cooldown.

### Spike Test (`spike-test.js`)

| Env var | Default | Batas | Keterangan |
| --- | --- | --- | --- |
| `SPIKE_BASELINE_VUS` | `10` | maks. 100 | VU saat kondisi normal |
| `SPIKE_PEAK_VUS` | `200` | maks. 500 | VU saat lonjakan |
| `SPIKE_PEAK_DURATION` | `1m` | 10s–600s | Durasi lonjakan |

Pola tahapan: baseline 1 menit → lonjakan 10 detik → tahan lonjakan → turun 10 detik → recovery 1 menit.

### Soak Test (`soak-test.js`)

| Env var | Default | Batas | Keterangan |
| --- | --- | --- | --- |
| `SOAK_VUS` | `20` | maks. 100 | Virtual user konstan |
| `SOAK_DURATION` | `30m` | 300s–3600s | Durasi total (safety cap 60 menit) |

## Menjalankan Secara Lokal

1. Pastikan k6 terpasang:

   ```powershell
   k6 version
   ```

2. Set target dan jalankan skenario:

   ```powershell
   $env:BASE_URL = "https://example.com"
   k6 run tests/scenarios/smoke-test.js
   ```

3. Raw JSON summary tersimpan di `reports/raw/smoke-<timestamp>.json`.

4. Generate laporan:

   ```powershell
   node scripts/generate-report.js --json reports/raw/smoke-<timestamp>.json
   ```

   Laporan HTML dan JSON dihasilkan di `reports/`.

## Menjalankan dari GitHub Actions

1. **Actions → Website Performance Testing → Run workflow.**
2. Pilih `scenario` dan (opsional) `base_url`, `vus`, `duration`.
3. Pantau log pada step `Run k6 scenario` dan `Evaluate quality gate`.
4. Unduh artifact `performance-report-<scenario>-<run_id>` untuk laporan HTML/JSON.

Alur step workflow:

| Step | Fungsi |
| --- | --- |
| Checkout repository | Mengambil kode |
| Validate target URL | Validasi `BASE_URL` |
| Verify k6 installation | Cek/instal k6 via winget |
| Run k6 scenario | Menjalankan skenario + menyimpan raw JSON |
| Generate HTML and JSON reports | Menjalankan `generate-report.js` |
| Evaluate quality gate | Menentukan PASS/FAIL |
| Write job summary | Menulis ringkasan ke GitHub Actions Summary |
| Upload reports artifact | Mengunggah laporan |
| Enforce quality gate | Menandai job FAIL bila gate gagal |

Workflow memakai `continue-on-error` pada step k6 sehingga laporan **tetap** di-generate dan diunggah meskipun pengujian gagal; kegagalan akhir ditentukan oleh step `Enforce quality gate`.

## Membaca Laporan

Laporan HTML bersifat *self-contained* (tanpa dependency eksternal):

1. **Status badge** — indikasi keseluruhan PASS/FAIL.
2. **Test Information** — target website, jenis pengujian, waktu (UTC), durasi, quality gate.
3. **Performance Metrics** — tabel seluruh metric:
   - Response time: average, minimum, maximum.
   - Latency percentile: P90, P95, P99.
   - Throughput: requests per second.
   - Volume: total requests, failed requests.
   - Error rate: HTTP error rate (%).
   - Load: virtual users (maksimum).
4. **Threshold Evaluation** — setiap threshold beserta hasil PASS/FAIL.

Raw JSON memiliki struktur yang sama dengan yang ditampilkan HTML (field `target`, `scenario`, `started_at`, `finished_at`, `duration_ms`, `metrics`, `thresholds`, `passed`).

## Safety & Batasan

- Jalankan **smoke** terlebih dahulu sebelum skenario dengan beban lebih besar.
- Skenario stress/spike/soak memiliki safety cap VU dan durasi di dalam kode; override lewat env **tidak dapat melebihi** safety cap.
- Hanya gunakan pada website milik sendiri atau yang telah diizinkan.
- Jangan pernah mencantumkan kredensial pada URL.

## Troubleshooting Lanjutan

| Gejala | Penyebab umum | Solusi |
| --- | --- | --- |
| `k6: The term 'k6' is not recognized` | k6 belum di PATH | Instal k6 (README bagian 5) |
| `BASE_URL must be a valid absolute...` | URL tidak valid | Gunakan `https://...` lengkap |
| Threshold selalu FAIL | Budget terlalu ketat / website lambat | Naikkan `THRESHOLD_P95_MS`, periksa latensi |
| `getaddrinfo` / DNS error | Domain tidak resolve dari runner | Periksa DNS/proxy laptop runner |
| Runner job stuck | Laptop tidur / runner offline | Cek status runner di Settings → Actions → Runners |
| Artifact `performance-report-...` kosong | k6 gagal sebelum summary | Baca log step `Run k6 scenario` |
| `winget` gagal menginstal k6 | Tidak ada koneksi / policy | Instal k6 manual (README bagian 5.3) |
