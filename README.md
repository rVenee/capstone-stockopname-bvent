# Bvent — Stock Opname & Forecasting

Monorepo aplikasi **Bvent** yang terdiri dari:
- `stock-opname-backend/` — Backend FastAPI + PostgreSQL + Forecasting & AI Chat (Text-to-SQL)
- `stock-opname/` — Frontend Mobile & Web (Expo / React Native)

> **Catatan file yang dikecualikan (`.gitignore`):**
> File dan folder berikut tidak ikut di-push ke Git (`node_modules/`, `.venv/`, `__pycache__/`, `.env`, `uploads/`, `models/`), sehingga perlu dibuat/diinstal ulang setelah `git clone`.

---

## Prasyarat

- **Git**
- **Docker & Docker Compose** (untuk database PostgreSQL 17)
- **Python 3.10–3.12** (disarankan 3.11 atau 3.12 jika ingin memakai AutoGluon)
- **Node.js (LTS)** & **npm**
- *(Opsional)* **Ollama** jika ingin menggunakan fitur Chat AI (`qwen2.5:7b`)

---

## 1. Clone Repository

```bash
git clone -b feature/forecasting-rahmat https://github.com/rVenee/capstone-stockopname-bvent.git
cd capstone-stockopname-bvent
```

---

## 2. Jalankan Backend (`stock-opname-backend`)

### 2.1. Nyalakan Database PostgreSQL (Docker)

```bash
cd stock-opname-backend
docker compose up -d
```

Database akan otomatis menjalankan skrip inisialisasi dari `db/init/` pada port `5432` dengan konfigurasi default di `docker-compose.yml`:
- **Host:** `localhost:5432`
- **Database:** `stock_opname`
- **User:** `stock`
- **Password:** `stock123`

### 2.2. Buat Virtual Environment & Install Dependensi Python

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

*(Opsional)* Jika ingin mengaktifkan mesin prediksi AutoGluon (Python 3.9–3.12, ukuran ~2–4 GB):
```bash
pip install -r requirements-ag.txt
```
Tanpa AutoGluon, backend tetap berjalan normal menggunakan model statistik bawaan.

### 2.3. Buat File `.env` Backend

Buat file `stock-opname-backend/.env`:

```env
DATABASE_URL=postgresql+psycopg://stock:stock123@localhost:5432/stock_opname
SECRET_KEY=ganti-dengan-secret-key-acak-yang-aman
TOKEN_HARI=7
UPLOAD_DIR=uploads

# Opsional: untuk fitur Chat AI (Text-to-SQL) via Ollama
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:7b
```

*(Opsional)* Jika memakai fitur Chat AI, pastikan Ollama berjalan dan model sudah diunduh:
```bash
ollama pull qwen2.5:7b
```

### 2.4. Jalankan Server Backend

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Saat pertama kali dijalankan, backend otomatis membuat folder/skema yang diperlukan dan mengisi password akun demo:
- `rahmat@jayaabadi.com` / `admin123`
- `leader@jayaabadi.com` / `leader123`
- `staff@jayaabadi.com` / `staff123`
- `staff2@jayaabadi.com` / `staff123`
- `owner@tokomaju.com` / `maju123`
- `admin@tokomaju.com` / `maju123`

API dokumentasi tersedia di `http://localhost:8000/docs`.

---

## 3. Jalankan Frontend (`stock-opname`)

Buka terminal baru dari root repository:

```bash
cd stock-opname
npm install
```

### 3.1. Buat File `.env` Frontend

Buat file `stock-opname/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:8000
```

> **Tips:** Jika menjalankan lewat **Expo Go di HP fisik**, ganti `localhost` dengan IP LAN komputer Anda (misalnya `http://192.168.1.10:8000`) dan pastikan HP serta komputer berada di jaringan Wi-Fi yang sama.

### 3.2. Jalankan Aplikasi Expo

```bash
npm start
```

Atau langsung ke target platform:
- Web: `npm run web`
- Android: `npm run android`
- iOS: `npm run ios`
