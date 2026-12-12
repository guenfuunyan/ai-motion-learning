# QA & Kiểm thử — Phần của Nhân

Tài liệu tổng hợp test case, kiểm thử responsive và kịch bản demo cho phần **Chat 1-1, Chặn/Bỏ chặn, Thông báo, Cài đặt Push, UI dùng chung và QA** (`frontend/`).

## 1. Thành phần đã triển khai

| Hạng mục | Đường dẫn / Ô cắm | File chính |
|---|---|---|
| Chat 1-1 (`NHAN-04`, `NHAN-07`) | `/chat`, `ChatButton` | `src/features/chat/ChatPage.tsx`, `src/features/chat/ChatButton.tsx`, `src/features/chat/api.ts` |
| Chặn / Bỏ chặn (`NHAN-05`, `get_list_blocks`) | `BlockButton`, `/settings` | `src/features/chat/BlockButton.tsx`, `src/features/settings/PushSettingsPage.tsx` |
| Thông báo (`NHAN-07`) | `/notifications` | `src/features/notifications/NotificationsPage.tsx`, `src/features/notifications/api.ts` |
| Cài đặt Push (`NHAN-07`) | `/settings` | `src/features/settings/PushSettingsPage.tsx`, `src/features/settings/api.ts` |
| UI dùng chung (`NHAN-01`) | toàn app | `src/shared/ui/index.tsx`, `src/styles.css` (`ToastViewport`, `Skeleton`, `Toggle`, `ConfirmDialog`, `Badge`, `PullToRefresh`, `LoadMoreFooter`) |
| Cache & Validation (`NHAN-02`, `NHAN-03`) | toàn app | `src/shared/cache/cache.ts`, `src/shared/api/errors.ts`, `src/features/auth/validation.ts` |
| Pull-to-refresh & Load-more (`NHAN-06`) | Newsfeed, Khóa học, Tìm kiếm, Tin nhắn, Thông báo | `src/shared/hooks/usePagedList.ts`, `PullToRefresh` |

## 2. Danh sách Test Case tối thiểu (QA Checklist)

### 2.1. Tài khoản
- Đăng ký hợp lệ (`HV` / `GV`), kiểm tra trùng SĐT (`9996`).
- Nhập sai mật khẩu / sai định dạng (6–10 ký tự chữ và số) → chặn tại FE, không gọi API.
- Đăng nhập đúng theo vai trò `HV` / `GV`.
- Token hết hạn (`9998`) → tự xóa session & cache, quay về `/login`.
- Tài khoản bị khóa (`9991`) → tự xóa session, hiển thị thông báo đã khóa.
- Đăng xuất → xóa session và toàn bộ `aml.cache.*`.

### 2.2. Chat 1-1
- Mở `/chat`: hiển thị cache `conversations:{userId}` trước, cập nhật từ `get_list_conversation` ở nền.
- Bấm `ChatButton` từ trang cá nhân hoặc danh sách học viên → mở `/chat?partner=...`.
- Mở hội thoại: gọi `get_conversation` và `set_read_message` để đánh dấu đã đọc; tin mới nhất ở cuối.
- Tải tin cũ hơn khi cuộn lên đầu hoặc bấm `Tải tin cũ hơn`, giữ nguyên vị trí cuộn, không trùng ID.
- Gửi chuỗi rỗng / quá 2000 ký tự → chặn tại FE (`validateChatMessage`), không gọi API.
- Ngăn bấm gửi trùng khi request đang xử lý (`sendingRef`).
- Mất mạng trước khi gửi: validate trước; nếu hợp lệ nhưng offline thì không gửi request, giữ tin trạng thái `Chưa gửi được` kèm nút `Gửi lại` / `Xóa`.
- Khi đang chặn hoặc bị chặn (`set_block` / `9994` / `is_blocked: '1'`): khóa ô nhập tin nhắn và hiển thị thông báo trạng thái chặn.
- Xóa tin nhắn (`delete_message`) và xóa hội thoại có hộp thoại xác nhận (`delete_conversation`).

### 2.3. Thông báo & Cài đặt Push
- Mở `/notifications`: hiển thị skeleton khi chưa có cache, hỗ trợ chuyển tab `Tất cả` (`group='0'`) và `Khóa học và hệ thống` (`group='1'`).
- Bấm thông báo hoặc nút `Đã đọc` → gọi `set_read_notification` và cập nhật cache.
- Mở `/settings`: tải `get_push_settings`, bật/tắt thông báo chung (`notificationOn`), âm thanh (`soundOn`), rung (`vibrantOn`), đèn (`ledOn`) và từng loại thông báo, lưu qua `set_push_settings`.
- Khi trình duyệt/thiết bị từ chối quyền thông báo (`Notification.permission === 'denied'`) → hiển thị cảnh báo hướng dẫn bật lại quyền.
- Xem danh sách tài khoản đã chặn (`get_list_blocks` phân trang offset) và bỏ chặn trực tiếp.

### 2.4. Bài viết, Chấm điểm AI & Offline
- Upload 2 góc video (`left_video`, `right_video`), sửa/xóa bài, like/comment/report, cache & trạng thái offline.
- Luồng chấm điểm: đang xử lý (`polling`), thành công (điểm + sai lệch trái/phải), thất bại (lỗi từ backend/AI), giảng viên bấm `Chấm lại` (`regrade_post`), reload trang vẫn giữ trạng thái.

## 3. Kiểm thử Responsive (Desktop & Mobile)

| Màn hình | Kích thước tham chiếu | Điểm cần kiểm tra |
|---|---|---|
| Mobile nhỏ | `360 × 740` | Thanh tab dưới đáy cuộn ngang không tràn; Chat chuyển chế độ 1 cột (danh sách ↔ hội thoại + nút quay lại); văn bản dài tự xuống dòng. |
| Mobile lớn | `430 × 932` | Khung hai góc xếp dọc gọn, nút action không che video, toast nằm phía trên thanh tab. |
| Tablet | `768 × 1024` | Modal vừa khung nhìn (`max-height: calc(100dvh - 32px)`), bảng Admin cuộn ngang mượt. |
| Laptop / Desktop | `1280 × 800` / `1440 × 900` | Thanh điều hướng trái cố định, chat chia 2 cột rõ ràng không che Newsfeed, hai video nằm cạnh nhau. |

## 4. Kịch bản dữ liệu Demo đề xuất

- **Tài khoản**: 1 GV (`0912345678`), 2–3 HV (`0987654321`, …), mật khẩu dạng 6–10 ký tự chữ và số (ví dụ `Demo123456`).
- **Khóa học & bài viết**: 2 khóa học, 5–10 bài viết (bài mẫu 2 video của GV, bài nộp của HV có kết quả chấm thành công và bài chấm lỗi để thử `Chấm lại`).
- **Tương tác & xã hội**: ít nhất 1 hội thoại 1-1 nhiều tin nhắn, thông báo đã đọc/chưa đọc, 1 báo cáo bài viết và 1 tài khoản ở trạng thái đã chặn.
