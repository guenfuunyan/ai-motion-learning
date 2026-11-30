# DESIGN.md — giao diện AI Motion Learning (phần của Dũng)

## Bối cảnh

Học viên quay **hai góc** (trái, phải) của một động tác, giảng viên đăng bài mẫu, hệ thống so động tác và trả điểm.
Người dùng là học viên và giảng viên Việt Nam, hay dùng điện thoại ngay tại phòng tập.
Đây là màn làm việc (app UI): rõ, dễ quét, quen tay. Nổi bật nằm ở **một** chi tiết, còn lại yên tĩnh.

## Điểm nhận diện: khung hai góc

Chỗ nào có video hoặc góc quay thì dùng `.stage`: nền xanh đêm, hai nửa **Góc trái / Góc phải**, ngăn bằng một trục giữa.
Nhãn góc quay là thông tin thật (điểm AI báo khoảng cách riêng cho từng video), không phải trang trí.
Một video thì dùng cả khung, không để ô trống.

## Màu

10 màu trong `src/shared/theme/colors.ts` là của cả nhóm (mục 32 "thông tin chung"), **không đổi**.
Sắc độ suy ra bằng `color-mix` ở đầu `src/styles.css`. Trong CSS chỉ dùng biến, không viết mã hex.

| Biến | Dùng cho |
|---|---|
| `--color-primary` | viền chọn, vòng focus, thanh trạng thái (không dùng làm chữ nhỏ: thiếu tương phản) |
| `--accent-ink` | link, chữ nhấn trên nền sáng |
| `--accent-solid` | nền nút chính |
| `--accent-tint` | nền đang chọn, hover |
| `--stage`, `--stage-text`, `--stage-muted` | thanh điều hướng, khung video |
| `--line` | đường ngăn mảnh |
| `--success-ink/tint`, `--error-ink/tint`, `--warning-ink/tint` | trạng thái |

## Chữ

Be Vietnam Pro (dấu tiếng Việt chuẩn), tự host qua `@fontsource`. 400 thường, 500 nhãn, 600 tên và nút, 700 tiêu đề.
Cỡ: `--fs-xs` `--fs-sm` `--fs-md` `--fs-lg` `--fs-xl` `--fs-2xl`. Số đếm dùng `tabular-nums`.

## Bố cục

- Từ 900px: thanh điều hướng dọc bên trái. Nhỏ hơn: thanh trên + thanh tab dưới đáy.
- Nội dung canh trái, `.content` tối đa 58rem.
- Danh sách người / khóa / yêu cầu: **một tấm** `.sheet` chia dòng `.sheet-row`, không phải mỗi mục một card.
- Card (`.card`) chỉ cho vật thể độc lập: bài viết, form. Không lồng card.
- Bo góc: nút/ô nhập `--r-control` (8px), tấm `--r-surface` (12px). Viền, không bóng đổ (trừ modal).

## Quy ước

- Icon: `@phosphor-icons/react` (tên có đuôi `Icon`), `aria-hidden`, cỡ 18–20. **Không dùng emoji hay ký tự làm icon.**
- Nút: `AppButton` variant `primary | secondary | danger | link`. Một màn chỉ một hành động chính.
- Trạng thái rỗng nói bước tiếp theo (`EmptyState message action`).
- Lỗi nói cách xử lý, hiện cạnh chỗ sai.
- Copy tiếng Việt, câu thường (không IN HOA), động từ cụ thể, `…` thay `...`.
- Chuyển động: chỉ phản hồi thao tác (nhấn nút, mở modal). Tôn trọng `prefers-reduced-motion`.
- Không: gradient, chữ gradient, nhãn nhỏ phía trên tiêu đề, viền màu một cạnh, dãy card giống hệt nhau.

## CSS

- `src/styles.css`: biến, nền tảng, component chung (kể cả nút chọn file `.file-pick`), khung app, `.stage`, `.sheet`.
- Mỗi tính năng có file riêng cạnh component (ví dụ `features/admin/admin.css`), import trong component.

## Skill đã dùng (cài cục bộ trong `.claude/skills/`, không commit)

`frontend-design` (anthropics, Apache 2.0) · `impeccable` (pbakaus, Apache 2.0, chỉ phần văn bản) ·
`emil-design-eng` (emilkowalski, MIT) · `web-interface-guidelines` (vercel-labs, MIT).
