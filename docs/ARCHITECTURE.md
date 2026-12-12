# Kiến trúc Hệ thống — SpotlightQC (M13 · Nhóm T51)

![SpotlightQC Architecture Diagram](architecture_diagram.png)

---

## 1. Kiến trúc Tổng thể 4 Tầng (System Architecture)

```mermaid
flowchart TB
    subgraph L0["Tầng 0 · Dữ liệu & Dự đoán Tham chiếu (Offline / Cloud)"]
        IN1["Nhãn cần kiểm định<br/>BDD100K JSON / CVAT 1.1 XML / YOLO ZIP"]
        IN2["Dự đoán Ensemble (.parquet)<br/>YOLO26m-BDD-FT + YOLO11m-P2 + RT-DETR-l<br/>+ 2x2 SAHI Sliced Inference"]
    end

    subgraph L1["Tầng 1 · Trích xuất Tín hiệu & 7 Bộ Detector (src/signals/)"]
        S1["cccl_confident_learning.py<br/>Hungarian 2 vòng + Sloppy-Box Recovery<br/>+ CCCL t_{c,d} & Containment IoA ≥ 0.58"]
        S2["geometry_rules.py<br/>Mask Union 200x200 (occluded)<br/>Border Truncation & Intra-Frame NMS"]
        S3["domain_adaptation.py & extractor.py<br/>4 Operational Domains + 45 Features"]
    end

    subgraph L2["Tầng 2 · Xếp hạng Rủi ro & Học Trực tuyến (src/ranker/)"]
        R1["meta_ranker.py (SpotlightQCMetaRanker)<br/>Soft-Voting: HistGBDT(d=3, d=4) + SignedLogLogReg<br/>+ DomainRelativeRiskCalibrator"]
        R2["triage_queue.py<br/>Priority Queue (0–100) + Smart Auto-Stop"]
        R3["active_learning.py (ActiveLabelCleaningEngine)<br/>Beta-Binomial Pattern Posterior + Martingale Ridge"]
    end

    subgraph L3["Tầng 3 · Webapp Production & CVAT Bridge (src/api/ + web/)"]
        API["FastAPI Server (src/api/server.py & state.py)<br/>DatasetBundle · <15ms Single-Frame Rescore · Export"]
        UI["React 18 + TypeScript + Tailwind (3 Tabs)<br/>1. Triage & Box Editor · 2. Queue Data Table · 3. CVAT Sync"]
        CVAT["src/cvat_bridge/<br/>client.py (XML 1.1) & live_sync.py (cvat-sdk 2-way)"]
    end

    IN1 --> S1 & S2
    IN2 --> S1
    S1 & S2 --> S3 --> R1 --> R2 --> API
    API <--> UI
    UI -->|"Confirm / Clean / Mute Pattern"| R3
    R3 -->|"Rerank Queue"| R2
    API <--> CVAT
```

---

## 2. Luồng Sửa Nhãn & Chấm Lại Điểm Tức thì (`< 15 ms` Live Rescore)

```mermaid
sequenceDiagram
    actor Reviewer
    participant UI as React Workbench (BoundingBoxStage)
    participant API as FastAPI (server.py)
    participant State as DatasetBundle (state.py)
    participant Sig as Signals & Ranker

    Reviewer->>UI: Lọc Domain / 7 Detectors -> Chọn ảnh lỗi
    UI->>API: GET /api/frames/{image_id}
    API-->>UI: Annotations + Consensus Predictions + Reasons + Smart Fix

    Reviewer->>UI: Kéo 8 chốt góc / Phím N, M / 1-Click Smart Fix
    UI->>API: PUT /api/frames/{id}/annotations hoặc POST /smart-fix
    API->>State: Lưu overlay không phá hủy gốc
    State->>Sig: extract_single_frame_signals() + SpotlightQCMetaRanker
    Sig-->>State: Risk Score & Reasons mới (< 15 ms)
    State-->>API: Trả Frame đã cập nhật (không nhảy khung hình)
    API-->>UI: Toast Live Rescore + Giữ nguyên ảnh đang sửa

    Reviewer->>UI: Bấm Confirm / Clean Pass / Mute Pattern
    UI->>API: POST /api/frames/{id}/feedback
    API->>State: ActiveLabelCleaningEngine cập nhật thứ tự hàng đợi
```

---

## 3. Ánh xạ Thành phần Mã nguồn & API Endpoints

### 3.1. Các Module Backend (`src/`)
| Thành phần | File nguồn | Trách nhiệm chính |
| :--- | :--- | :--- |
| **Data & Parser** | `src/data/bdd100k_parser.py`, `src/schemas.py` | Parse BDD100K JSON, tính thông số quang học (`brightness`, `glare_ratio`, `blur_score`). |
| **Signal Engine** | `src/signals/cccl_confident_learning.py`, `geometry_rules.py`, `domain_adaptation.py`, `extractor.py` | Phát hiện 7 loại lỗi nhãn, hiệu chuẩn theo 4 tiểu miền, xuất 45 cột đặc trưng (`RANKER_FEATURE_COLS`). |
| **Meta-Ranker & AL** | `src/ranker/meta_ranker.py`, `active_learning.py`, `triage_queue.py` | Chấm điểm rủi ro `0–100`, đo `Epistemic Uncertainty`, tái xếp hạng tức thì & tính `Smart Auto-Stop`. |
| **API & State** | `src/api/server.py`, `src/api/state.py`, `src/api/schemas.py` | Quản lý `DatasetBundle`, cache `.joblib`, live rescore, upload batch & export 4 định dạng. |
| **CVAT Bridge** | `src/cvat_bridge/client.py`, `src/cvat_bridge/live_sync.py` | Đọc/xuất `CVAT for Images 1.1 (.xml)` và kết nối API 2 chiều (`Pull Job` / `Push Issues`). |

### 3.2. Danh sách FastAPI Endpoints (`src/api/server.py`)
| Nhóm | Method & Route | Chức năng |
| :--- | :--- | :--- |
| **Health & Dataset** | `GET /api/health`, `GET /api/datasets`, `POST /api/datasets/switch` | Kiểm tra trạng thái, liệt kê và chuyển đổi bộ dữ liệu. |
| **Queue & Frames** | `GET /api/workspace/summary`, `GET /api/frames`, `GET /api/frames/{image_id}`, `GET /api/images/{image_id}` | Thống kê KPI, lọc phân trang hàng đợi, tải chi tiết & ảnh gốc. |
| **Edit & Active Learning** | `PUT /api/frames/{image_id}/annotations`, `POST /api/frames/{image_id}/smart-fix`, `POST /api/frames/{image_id}/reset`, `POST /api/frames/{image_id}/feedback` | Lưu sửa box, chạy 1-Click Smart Fix, khôi phục gốc, gửi phản hồi Active Learning. |
| **Upload, CVAT & Export** | `POST /api/batch/upload`, `POST /api/cvat/connect`, `POST /api/cvat/pull-job`, `POST /api/cvat/push-issues`, `GET /api/export/{fmt}` | Upload `.xml/.json/.zip`, đồng bộ CVAT Live, xuất `bdd100k_json` / `cvat_xml` / `yolo_zip` / `triage_csv`. |

### 3.3. Frontend React (`web/src/`)
- **3 Màn hình điều hướng (`AppSidebar.tsx`):**
  1. `TriageWorkstationPage.tsx` + `BoundingBoxStage.tsx` + `DefectActionPanel.tsx`: Hàng đợi ưu tiên thu gọn (`Q`), khung sửa 8 chốt góc, Hover-to-Zoom, Lightbox 3 lớp (`Ảnh gốc | Người gán | Tool`).
  2. `QueueDataTablePage.tsx`: Bảng dữ liệu ưu tiên toàn lô ảnh.
  3. `CvatSyncUploadPage.tsx`: Upload lô dữ liệu mới & đồng bộ CVAT 2 chiều.
