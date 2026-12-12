---
title: SpotlightQC M13 Workbench
emoji: 🔍
colorFrom: indigo
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# SpotlightQC — Dataset QA & Annotation Triage Workbench

Công cụ kiểm định chất lượng nhãn Bounding Box (BDD100K / CVAT / YOLO) tích hợp **7 bộ phát hiện lỗi thực tế**, xếp hạng ưu tiên ảnh có nguy cơ sai nhãn cao lên đầu, và giao diện sửa box trực tiếp tối ưu cho reviewer.

## 1. Thuật toán & Bộ dữ liệu mặc định
- **Bộ dữ liệu mặc định**: `sample_1k_balanced_cleaned` (1.000 ảnh balanced: 800 ảnh sạch + 200 ảnh lỗi, nạp sẵn khi khởi động).
- **7 Detector thực tế đang bật** (đã lọc bỏ toàn bộ detector giả lập/không dùng trong `src/api/state.py`):
  1. `CLASS_CONFUSION` — Nhầm class (CCCL + Multi-View Consensus)
  2. `MISSING_OBJECT` — Thiếu vật thể (Ensemble + SAHI Disagreement)
  3. `GHOST_BOX` — Box ảo / False Positive
  4. `BOUNDARY_MISMATCH` — Box lệch biên / quá rộng hoặc quá chật
  5. `DUPLICATE_BOX` — Box trùng lặp (Intra-Frame NMS)
  6. `OCCLUSION_CONFLICT` — Thiếu cờ `occluded`
  7. `TRUNCATION_CONFLICT` — Thiếu cờ `truncated`

## 2. Cài đặt & Chạy nhanh
### Backend + Giao diện đã build sẵn (`web/dist`)
```bash
# 1. Cài đặt dependencies Python (nếu chưa cài)
pip install -r requirements.txt

# 2. Chạy server (mặc định phục vụ cả API lẫn giao diện tại cổng 8503)
python -m uvicorn src.api.server:app --host 127.0.0.1 --port 8503
```
Mở trình duyệt tại: **http://127.0.0.1:8503/**

### Build lại Frontend (nếu có chỉnh sửa trong `web/src/`)
```bash
cd web
npm install
npm run build
```

## 3. Tính năng giao diện & Phím tắt
- **Khung ảnh lớn tối đa**: Sidebar trái (`56px`), Hàng đợi ưu tiên (`Q` / `[`), và Panel lỗi phải (`]`) đều đóng/mở được; tự động mở Hàng đợi và chuyển sang ảnh đầu tiên khi chọn bộ lọc.
- **Hover-to-zoom & Click-to-lock**: Di chuột vào card lỗi bên phải để zoom vào đúng vùng lỗi; bấm chọn để khóa vùng zoom khi chỉnh sửa.
- **Bảng soi 3 lớp (Crop Inspector)**: So sánh `1. Ảnh gốc` · `2. Nhãn người gán` · `3. Tool phát hiện`, bấm để phóng to Lightbox.
- **Phím tắt**:
  - `J` / `→`: Ảnh tiếp theo (tự qua trang)
  - `K` / `←`: Ảnh trước đó
  - `Q` / `[`: Đóng/mở Hàng đợi ưu tiên
  - `]`: Đóng/mở Panel lỗi phải
  - `N`: Vẽ box mới · `M`: Bật/tắt dự đoán model · `Del`: Xóa box · `Ctrl+Z`: Hoàn tác · `Ctrl+S`: Lưu & Chấm lại
  - `1` / `2` / `3`: Chuyển chế độ soi trong Lightbox · `Esc`: Đóng Lightbox · `?`: Mở bảng phím tắt
