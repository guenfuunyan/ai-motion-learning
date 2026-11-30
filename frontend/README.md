# Frontend — phần Dũng: tài khoản, khóa học, tương tác

React 19 + TypeScript + Vite. Chạy app cần Node 20.19+ hoặc 22.12+; chạy test cần Node 22.22.2+ hoặc 24.15+.

Nối với code của người khác: xem [`../NOI-CODE.md`](../NOI-CODE.md). Quy ước giao diện: [`DESIGN.md`](DESIGN.md).

## Chạy

```bash
cd frontend
npm install
cp .env.example .env.local   # sửa VITE_API_URL, VITE_ADMIN_PHONES
npm run dev                  # http://localhost:5173
```

Cần backend `shirosama1111/beta` đang chạy (mặc định `http://localhost:3000/it4788`).

| Lệnh | Việc |
|---|---|
| `npm run typecheck` | Kiểm tra kiểu |
| `npm test` | Unit test + test giao diện |
| `npm run build` | Build ra `dist/` |
| `npm run noi` | Liệt kê điểm nối |

Khi deploy `dist/`, server tĩnh phải trả `index.html` cho mọi đường dẫn (app dùng client-side routing).

## Đã làm

| Yêu cầu trong Dũng.docx | Màn hình | Component / file chính |
|---|---|---|
| Đăng ký, xác minh, đăng nhập, đăng xuất, hồ sơ + avatar | `/signup`, `/verify`, `/login`, `/complete-profile` | `LoginForm`, `SignupForm`, `VerifyCodeForm`, `CompleteProfileForm` |
| Token hết hạn / tài khoản khóa → xóa auth, về login | mọi màn | `shared/api/http.ts`, `App.tsx` |
| Phân quyền HV/GV | mọi màn | `shared/permissions/`, `RoleBadge`, `Can` |
| Giao diện khóa học, đăng ký, duyệt | `/courses`, `/my-courses`, `/students`, `/requests` | `CourseCard`, `EnrollmentRequestCard`, `StudentList` |
| Quản lý bài tập (GV) | `/exercises` | `features/exercises/` |
| Like, comment, report | dưới mỗi bài | `LikeButton`, `CommentInput`, `CommentSection`, `ReportModal` |
| Tìm kiếm và lịch sử | `/search` | `SearchBar`, `SearchPage` |
| Trang cá nhân, trạng thái đã chặn | `/profile/:userId` | `ProfilePage` |
| Sửa giới thiệu, ảnh bìa, đổi mật khẩu (theo `FRONTEND_API_EXAMPLES.md`) | `/profile` | `ProfileDetailsForm`, `ChangePasswordForm` |
| Admin | `/admin` | `AdminTable`, `AdminActionModal`, `AdminPage` |

## Tài khoản demo

Mật khẩu phải 6–10 ký tự chữ và số.

1. Đăng ký tại `/signup`, mã xác minh hiện ngay trên màn hình (backend chưa gửi SMS).
2. Gợi ý: GV `0912345678`, HV `0987654321`, mật khẩu `Demo123456`.
3. Mở màn Quản trị: thêm SĐT của một tài khoản **GV** vào `VITE_ADMIN_PHONES` rồi chạy lại `npm run dev`.
4. Khóa học chỉ hiện giảng viên đã có ít nhất một bài đăng: vào `/exercises` tạo một bài trước.
