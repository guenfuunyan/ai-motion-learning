# A0.8 – Bảng đối chiếu license model assets (AI 3D)

**Trạng thái A0.8: BLOCKED.** Tài liệu này chỉ tổng hợp điều khoản đọc từ trang license công khai ngày 18/12/2026. Không tải model, checkpoint hay SMPL assets; không chạy inference 3D. Đây không phải tư vấn pháp lý: người phụ trách và giảng viên phải đọc bản gốc và xác nhận.

| Thành phần | License đọc được (nguồn) | Điểm ảnh hưởng tới dự án | Đã xác minh | Chưa xác minh |
|---|---|---|---|---|
| GVHMR (code + weights do repo phát hành) | "GVHMR Project Registration License v1.0" (`zju3dv/GVHMR/LICENSE`, main). Dự án phi thương mại dùng miễn phí. Dùng nghiên cứu/giáo dục cá nhân không cần đăng ký. | **Dùng trong dự án của tổ chức (kể cả nội bộ, kể cả thử nghiệm) phải đăng ký TRƯỚC khi bắt đầu làm việc với phần mềm.** Đồ án nhóm có thể được xem là "Project Use". Thương mại chung không được cấp. | Nội dung LICENSE trên nhánh main | Phiên bản license đi kèm đúng checkpoint sẽ tải; có hay không yêu cầu đăng ký cho đồ án môn học; ai trong nhóm là người đăng ký |
| SMPL / SMPL-X (body model, assets bắt buộc cho GVHMR) | Software Copyright License for non-commercial scientific research (`smpl.is.tue.mpg.de/modellicense.html`). Cấp cho **cá nhân**, đơn người dùng, không chuyển nhượng. | Không được copy, chia sẻ, phân phối lại → **không commit vào repo, không chép giữa các thành viên**; mỗi người tự đăng ký tải. Cấm dùng để huấn luyện model cho mục đích thương mại. Thương mại cần license qua Meshcapade. | Văn bản license trang SMPL | Bản SMPL-X và SMPL-H (đọc riêng tại `smpl-x.is.tue.mpg.de`, `mano.is.tue.mpg.de`); tài khoản đăng ký đang đứng tên ai |
| HMR2 / 4D-Humans | MIT cho **code** (`shubham-goel/4D-Humans/LICENSE.md`). | Code dùng được rộng, nhưng HMR2 cần SMPL (điều khoản ở trên) và checkpoint/dữ liệu huấn luyện có điều khoản riêng. MIT của code không kéo theo quyền với weights hay SMPL. | License code | License checkpoint HMR2, license các dataset dùng huấn luyện |
| ViTPose | Apache-2.0 cho **code** (`ViTAE-Transformer/ViTPose/LICENSE`). | Cho phép dùng/sửa/phân phối code kèm NOTICE. | License code | License weights từng biến thể, license dataset (COCO, v.v.) |
| YOLOv8n-pose (Ultralytics) – dùng ở benchmark 2D A0.5 | **AGPL-3.0** (`ultralytics/ultralytics/LICENSE`); có Enterprise License trả phí. | Nếu đưa vào Media Server chạy như dịch vụ mạng, nghĩa vụ AGPL (mở mã nguồn phần liên quan) có thể phát sinh. Hiện chỉ là thí nghiệm local, chưa tích hợp. | License code | License weights `yolov8n-pose.pt` cụ thể; xem lại trước khi tích hợp vào backend |

## Xác nhận từ người dùng (18/12/2026)

Người dùng trả lời trực tiếp trong phiên làm việc: **đã đăng ký đủ** (GVHMR Project Registration đã nộp; tài khoản SMPL/SMPL-X do người dùng đứng tên). Đây là lời xác nhận miệng, **chưa có bằng chứng văn bản** (email xác nhận đăng ký, phản hồi giảng viên) nằm trong repo hay được người tiếp nhận kiểm tra. Phạm vi đã cho phép trong đợt này: **chỉ chuẩn bị môi trường** (cài code GVHMR và thư viện trong WSL2, ngoài repo). Chưa cho phép tải weights, SMPL/SMPL-X hay chạy inference. A0.8 vẫn **BLOCKED** cho tới khi đủ điều kiện ở mục dưới (giảng viên xác nhận phạm vi/tiêu chí, license từng checkpoint, ground truth).

## Tình trạng trong repository (đã kiểm tra bằng `git ls-files`)

- Không có checkpoint/weights/SMPL assets nào được track (không file `.pt/.pth/.ckpt/.onnx/.safetensors/.npz/.pkl`).
- Có `backend/media-grading-server/app/gvhmr_runner.py`: script gọi GVHMR checkout ngoài repo, không chứa model. README tương ứng yêu cầu người dùng tự xem điều khoản.
- Có hai bản `media-grading-server` khác nhau (gốc repo và `backend/media-grading-server`); chưa xác định bản nào là chuẩn. Chỉ ghi nhận, chưa gộp.

## Điều kiện để gỡ BLOCKED (theo mục 9.2 bàn giao)

1. Người phụ trách + giảng viên xác nhận mục đích, phạm vi nghiên cứu và tiêu chí nghiệm thu cho chuyển động dân dụng.
2. Quyết định ai đăng ký GVHMR Project Registration (trước khi làm việc với phần mềm) và ai đăng ký SMPL/SMPL-X (đứng tên cá nhân, mỗi người tự tải).
3. Kiểm tra license riêng cho từng checkpoint và dataset (cột "Chưa xác minh").
4. Có phương pháp đánh giá và dữ liệu ground truth được duyệt (xem mục AI-REVIEW-06 trong `Dung-session.md`).

Chỉ sau đó mới chạy inference 3D và benchmark. Benchmark 2D 35,35 FPS / 93,74% detection coverage (A0.5) **không** chứng minh chất lượng 3D.
