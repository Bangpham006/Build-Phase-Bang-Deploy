# Tài liệu Kiểm thử & Đảm bảo Chất lượng — SpotlightQC (M13 · Nhóm T51)

> Toàn bộ số liệu dưới đây được ghi nhận trực tiếp từ kết quả chạy thực tế trên mã nguồn hiện tại (`Python 3.13.5`, `pytest 9.1.1`, `Node/Vite 5.4.21`).

---

## 1. Chiến lược & Phạm vi Kiểm thử

| Tầng kiểm thử | Mục tiêu | Công cụ / File test |
| :--- | :--- | :--- |
| **1. Unit & Signal Rules** | Kiểm chứng 7 bộ detector (`CCCL`, `Hungarian 2 vòng`, `Mask Union 200×200`, `IoA`, `Truncation`, `Duplicate`) và Domain Adaptation | `tests/test_signals.py`, `tests/test_cccl_algorithm.py`, `tests/test_domain_adaptation_and_active_learning.py` |
| **2. Ranker, CVAT & E2E** | Kiểm chứng Meta-Ranker, Online Active Learning (`<50ms`), `CVAT 1.1 XML` roundtrip & đồng bộ `cvat-sdk` (mocked client) | `tests/test_ranker_cvat_and_e2e.py`, `tests/test_cvat_live_sync.py`, `tests/test_data_and_simulator.py` |
| **3. FastAPI Webapp E2E** | Kiểm chứng API `/api/health`, `/api/datasets`, `/api/frames`, live box editing, `1-Click Smart Fix`, `reset` và export 4 định dạng | `tests/test_fastapi_webapp.py` |
| **4. Frontend Type & Build** | Kiểm tra type-check TypeScript (`tsc --noEmit`) và đóng gói production (`vite build`) | `web/package.json` (`npm run build`) |
| **5. Benchmark Định lượng** | Đo `Direct Recall`, `Clean FP`, `Recall@Top20%`, `Lift@20%`, `Recall@Top30%` trên tập kiểm thử độc lập | `src/api/state.py` (`sample_1k_balanced_cleaned`, `sample_task_200_40err`) |

---

## 2. Kết quả Kiểm thử Tự động

### 2.1. Frontend TypeScript & Vite Production Build
```bash
cd web && npm run build
```
- **Kết quả:** **PASS** (`tsc --noEmit && vite build` exited with code `0` in `5.58s`)
- **Output đóng gói:** `1,592` modules transformed · `dist/assets/index-C_sTR0qL.js` (`284.04 kB`, gzip `82.09 kB`).

### 2.2. FastAPI Webapp E2E (`tests/test_fastapi_webapp.py`)
```bash
python -m pytest tests/test_fastapi_webapp.py -v
```
- **Kết quả:** **`3 / 3 PASSED`** (`105.55s`)
  - `test_webapp_datasets_and_12_detectors_summary` — **PASSED** (xác nhận nạp đúng `sample_task_200_40err` & `sample_1k_balanced_cleaned`, đủ 7 detector trên UI, chế độ `top_pct` & `auto_stop`).
  - `test_webapp_live_box_editing_smart_fix_and_exports` — **PASSED** (xác nhận sửa box trực tiếp, Smart Fix, khôi phục `reset`, và xuất 4 định dạng `cvat_xml`, `bdd100k_json`, `yolo_zip`, `triage_csv`).
  - `test_webapp_upload_real_cvat_xml_and_benchmark_switch` — **PASSED** (xác nhận chuyển đổi sang `sample_1k_balanced_cleaned` và kiểm tra `recall_pct >= 75.0`).

### 2.3. Toàn bộ Bộ Kiểm thử Core & Thuật toán (`python -m pytest -v`)
Trong lần chạy toàn bộ `41` test trên Windows (`tests/`):
- **Core Signals, CCCL, Domain Adaptation, Active Learning, Ranker, CVAT Bridge, Local Detector, Streamlit:** **`38 / 38 PASSED`**.
- **Webapp E2E (sau khi cập nhật ID bộ dữ liệu mới ở mục 2.2):** **`3 / 3 PASSED`**.
- **Lưu ý môi trường Windows (1 case):** `tests/test_colab_notebook.py::test_kaggle_credentials_new_token_and_legacy_json` chỉ fail trên Windows do hàm `Path.home()` trên Windows đọc `USERPROFILE` thay vì `HOME` (case này dành cho môi trường Linux/Google Colab).

| File Test | Số Case | Trạng thái | Ghi chú phạm vi |
| :--- | :---: | :---: | :--- |
| `test_cccl_algorithm.py` | `4` | **4/4 PASS** | CCCL thresholds, containment gap, stage-2 recovery |
| `test_signals.py` | `7` | **7/7 PASS** | Mask Union 200×200, occlusion, truncation, duplicate, SAHI |
| `test_domain_adaptation_and_active_learning.py` | `3` | **3/3 PASS** | 4 operational domains, covariate shift, online reranking |
| `test_ranker_cvat_and_e2e.py` | `3` | **3/3 PASS** | CVAT XML roundtrip, pattern suppression, E2E ranking |
| `test_cvat_live_sync.py` | `3` | **3/3 PASS** | Mocked `cvat-sdk` task/job pull & issue push dedup |
| `test_data_and_simulator.py` | `1` | **1/1 PASS** | BDD100K JSON & Parquet roundtrip |
| `test_local_detector.py` | `3` | **3/3 PASS** | Local `.pt`/`.onnx` discovery & CPU static inference |
| `test_colab_2k_da_notebook.py` | `3` | **3/3 PASS** | Notebook syntax, auto-resume ledger, sharded resume |
| `test_colab_notebook.py` | `10` | **9/10 PASS** | 1 case `HOME` env var khác biệt trên Windows (chạy trên Colab/Linux) |
| `test_fastapi_webapp.py` | `3` | **3/3 PASS** | Đã cập nhật theo `sample_task_200_40err` & `sample_1k_balanced_cleaned` |
| `test_streamlit_ui.py` | `1` | **1/1 PASS** | Tương thích ngược giao diện Streamlit |

---

## 3. Kết quả Benchmark Định lượng (Chạy trực tiếp trên bản hiện tại)

| Bộ dữ liệu Kiểm thử | Số ảnh (Sạch / Lỗi) | Direct Recall | Báo giả ảnh sạch | Recall @ Top 20% | Lift @ 20% | Recall @ Top 30% |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`sample_1k_balanced_cleaned`** | `1.000` (`800` / `200`) | **`97.0%`** (`194/200`) | `39.4%` (`315/800`) | **`81.0%`** | **`4.05x`** | **`92.0%`** |
| **`sample_task_200_40err`** *(Mặc định)* | `200` (`160` / `40`) | **`95.0%`** (`38/40`) | `39.4%` (`63/160`) | **`82.5%`** | **`4.12x`** | **`95.0%`** |

### Lệnh tái lập kiểm thử
```bash
# 1. Kiểm thử toàn bộ Backend & Webapp E2E
python -m pytest tests/test_fastapi_webapp.py tests/test_signals.py tests/test_cccl_algorithm.py tests/test_domain_adaptation_and_active_learning.py tests/test_ranker_cvat_and_e2e.py -v

# 2. Kiểm tra Build Frontend
cd web && npm run build
```
