---
title: SpotlightQC M13 Workbench
emoji: 🔍
colorFrom: indigo
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# SpotlightQC — Dataset QA & Annotation Triage Workbench (M13 · Nhóm T51)

Công cụ **kiểm định chất lượng nhãn Bounding Box (BDD100K / CVAT / YOLO)** tích hợp **7 bộ phát hiện lỗi thực tế**, bộ xếp hạng rủi ro **Meta-Ranker (`0–100`)**, **Online Active Learning** và giao diện chỉnh sửa box trực tiếp tối ưu cho Reviewer.

- **Live MVP (Render):** https://build-phase-bang-deploy-2.onrender.com
- **Nhóm thực hiện (T51):** Trần Quang Vinh · Phạm Công Bằng · Trần Trọng Thái · Vũ Minh Châu · Nguyễn Thị Hương Giang

---

## 1. Tài liệu Kỹ thuật Dự án (BTC Checklist)

| Tài liệu | Nội dung | Đường dẫn |
| :--- | :--- | :--- |
| **Sơ đồ Kiến trúc** | Kiến trúc 4 tầng, Client–Server & luồng `< 15 ms` Live Rescore | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| **Đặc tả & Thiết kế** | Yêu cầu FR/NFR, Data Schema, 7 Detectors & Smart Fix UX | [`docs/DESIGN_SPEC.md`](docs/DESIGN_SPEC.md) |
| **Tài liệu Kiểm thử** | Kết quả `pytest`, API Smoke Test & Benchmark thực nghiệm | [`docs/TESTING.md`](docs/TESTING.md) |
| **Nhật ký Tuần** | Tiến độ & phân công từng tuần theo lịch sử phát triển nhóm | [`docs/WEEKLY_LOGS.md`](docs/WEEKLY_LOGS.md) |

---

## 2. Kiến trúc Hệ thống Tổng quan

```mermaid
flowchart LR
    A["Input<br/>BDD100K JSON / CVAT XML / YOLO ZIP<br/>+ 3-Arch WBF & SAHI Predictions"] --> B["7 Defect Detectors<br/>CCCL + Hungarian 2 vòng<br/>+ Mask Union 200x200 & Geometry"]
    B --> C["Hybrid Meta-Ranker<br/>HistGBDT + SignedLogLogReg<br/>+ Domain Calibration"]
    C --> D["Priority Triage Queue<br/>Top K% / Smart Auto-Stop"]
    D --> E["React + FastAPI Workbench<br/>3 Tabs · Hover-Zoom · 8-Handle Edit<br/>1-Click Smart Fix (<15ms Rescore)"]
    E -->|"Confirm / Mute Pattern"| F["Online Active Learning<br/>Beta-Binomial + Ridge"]
    F --> D
    E --> G["Output<br/>CVAT 1.1 XML · BDD100K JSON<br/>YOLO ZIP · CVAT Issues Push"]
```

---

## 3. Tính năng Cốt lõi & 7 Bộ Detector Thực tế

### 3.1. 7 Bộ Phát Hiện Lỗi (`src/api/state.py` & `src/signals/`)
1. **`CLASS_CONFUSION`** — Nhầm class (`CCCL` ngưỡng theo lớp & miền + đồng thuận đa mô hình).
2. **`MISSING_OBJECT`** — Thiếu vật thể (`3-Arch WBF` + lưới cắt `2×2 SAHI` + `Containment Suppression`).
3. **`GHOST_BOX`** — Box ảo / False Positive (`0/5` góc nhìn AI xác nhận).
4. **`BOUNDARY_MISMATCH`** — Box lệch biên (`IoU` & `ContainmentGap` + `Hungarian` vòng 2 *Sloppy-Box Recovery*).
5. **`DUPLICATE_BOX`** — Box vẽ trùng lặp (`Intra-Frame NMS` & `IoA`).
6. **`OCCLUSION_CONFLICT`** — Thiếu cờ `occluded` (`Mask Union 200×200` chống cộng trùng).
7. **`TRUNCATION_CONFLICT`** — Thiếu cờ `truncated` (kiểm tra sát biên khung hình `1280×720`).

### 3.2. Giao diện Webapp 3 Màn hình (`web/src/`)
1. **`Triage & Box Editor`**:
   - **Lọc đa chiều tự động mở hàng đợi:** Lọc theo **Domain** (`daytime_clear`, `dawn_dusk`, `night_clear`, `adverse_weather`), **7 Defect Detectors**, **Tier**, **Edited Only**, và chế độ ngân sách (**Top K%**, **Auto-Stop**, **Risk ≥ X**, **CRITICAL Only**, **Full Batch**).
   - **Không gian soi ảnh tối đa:** Đóng/mở Sidebar, Hàng đợi (`Q` / `[`), Panel lỗi (`]`); box nghi lỗi tự phát sáng, nét đứt hiển thị `occluded`.
   - **Hover-to-Zoom & Click-to-Lock:** Rê chuột vào card lỗi để zoom cận cảnh; bấm chọn để khóa góc zoom khi chỉnh sửa.
   - **Bảng soi 3 lớp (`Crop Inspector`) & Lightbox:** Đối chiếu `1. Ảnh gốc` · `2. Nhãn người gán` · `3. Tool phát hiện`.
   - **Sửa trực tiếp & Live Rescore:** Kéo 8 chốt góc, vẽ box mới (`N`), bật lớp AI (`M`), hoặc bấm **1-Click Smart Fix** (`Apply All Smart Fixes`) → chấm lại điểm rủi ro tức thì mà không nhảy ảnh; hỗ trợ **Online Active Learning** (`Confirm Defect`, `Mark Clean Pass`, `Mute Pattern`).
2. **`Queue Data Table`**: Bảng quản lý toàn bộ lô ảnh theo thứ tự rủi ro, lọc nhanh & nhảy thẳng tới ảnh cần sửa.
3. **`CVAT Sync & Upload`**: Upload nóng `.xml` (CVAT 1.1), `.json` (BDD100K), `.zip` (YOLO + ảnh); kết nối 2 chiều với CVAT (`Pull Job` / `Push Issues`).
4. **Export 4 định dạng**: `CVAT for Images 1.1 (.xml)`, `BDD100K Cleaned (.json)`, `YOLO 6-Class (.zip)`, `Triage Queue (.csv)`.

---

## 4. Kết quả Thực nghiệm Nổi bật

| Bộ kiểm thử | Quy mô | Direct Recall | Recall @ Top 20% | Lift @ 20% | Recall @ Top 30% |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`sample_1k_balanced_cleaned`** | `1.000` ảnh (`800` sạch + `200` lỗi) | **`97.0%`** | **`81.0%`** | **`4.05x`** | **`92.0%`** |
| **`sample_task_200_40err`** *(Mặc định)* | `200` ảnh (`160` sạch + `40` lỗi) | **`95.0%`** | **`82.5%`** | **`4.12x`** | **`95.0%`** |

---

## 5. Phím tắt Thao tác Nhanh

| Phím | Chức năng | Phím | Chức năng |
| :---: | :--- | :---: | :--- |
| `J` / `→` | Ảnh tiếp theo (tự qua trang) | `N` | Chế độ vẽ box mới |
| `K` / `←` | Ảnh trước đó | `M` | Bật/tắt lớp dự đoán AI |
| `Q` / `[` | Đóng/mở Hàng đợi ưu tiên | `Del` | Xóa box đang chọn |
| `]` | Đóng/mở Panel lỗi phải | `Ctrl+Z` / `Ctrl+S` | Hoàn tác / Lưu & Chấm lại |
| `1` / `2` / `3` | Chuyển chế độ trong Lightbox | `Esc` / `?` | Đóng Lightbox / Bảng phím tắt |

---

## 6. Cài đặt & Chạy nhanh

### Chạy Local (Python + Giao diện đã build sẵn)
```bash
# 1. Cài đặt thư viện Python
pip install -r requirements.txt

# 2. Chạy server FastAPI (phục vụ cả API lẫn React UI tại cổng 8503)
python -m uvicorn src.api.server:app --host 127.0.0.1 --port 8503
```
Mở trình duyệt tại: **http://127.0.0.1:8503/**

### Build lại Frontend (nếu có sửa trong `web/src/`)
```bash
cd web
npm install
npm run build
```

### Deploy trên Render (`render.yaml`)
- **Build Command:** `pip install -r requirements-render.txt && cd web && npm install && npm run build`
- **Start Command:** `uvicorn src.api.server:app --host 0.0.0.0 --port $PORT`
- **Environment:** `PYTHON_VERSION=3.10.14`, `GIT_LFS_ENABLED=true`

---

## 7. Cấu trúc Thư mục Chính

```text
├── configs/config.yaml             # Ngưỡng detector, trọng số ADAS, cấu hình CVAT
├── data/exports/                   # Bộ dữ liệu mẫu nạp sẵn (200 ảnh, 1k Balanced, 100 ảnh)
├── docs/                           # Bộ tài liệu kỹ thuật nộp BTC (Architecture, Spec, Testing, Logs)
├── notebooks_cloud/                # Notebook Colab Auto-Resume train ensemble + SAHI
├── scripts/                        # Script nghiệm thu, tách/xuất dữ liệu & khởi chạy webapp
├── src/
│   ├── api/                        # FastAPI server, state manager, live rescorer & schemas
│   ├── cvat_bridge/                # Import/Export CVAT 1.1 XML & đồng bộ 2 chiều cvat_sdk
│   ├── data/                       # Parser BDD100K, error simulator
│   ├── evaluation/                 # Tính Recall@K, Lift@K, Smart Stopping metrics
│   ├── ranker/                     # Meta-Ranker (HistGBDT + LogReg) & Online Active Learning
│   └── signals/                    # CCCL, Geometry Rules (Mask Union 200x200), Domain Adaptation
├── tests/                          # Bộ kiểm thử tự động pytest (11 files)
└── web/                            # Frontend React 18 + TypeScript + Vite + Tailwind
```
