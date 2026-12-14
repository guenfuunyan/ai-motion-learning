# Kiểm thử frontend nộp bài và xem điểm

Ngày 14/12/2026, trên nhánh `trong`. Các kiểm tra dưới đây dùng API giả lập ở phía trình duyệt. Kết quả tích hợp với NestJS và Media/Grading Server của Công vẫn là [22/25 ca đạt](../docs/be2/AI_INTEGRATION_TESTS.md).

## Ba mục cần thống nhất

| Ca | Frontend hiện tại | Điều kiện để kết luận |
|---|---|---|
| AI-14 · Nộp một video | Khi thiếu một góc, form báo góc còn thiếu và khóa nút gửi. Không gọi `add_post`. | Dương và nhóm xác nhận quy tắc hai góc. Nếu chấp nhận một góc, cần thống nhất cách ghép video mẫu, cách tính điểm và sửa Backend trước khi mở nút gửi. |
| AI-18 · HTML/ZIP | Đã mở HTML và tải ZIP với dữ liệu mẫu. Mỗi liên kết chỉ hiện khi có URL hợp lệ trong kết quả chấm thành công của SystemBot. | Công xác nhận trường dữ liệu, quyền truy cập và cung cấp bài đã chấm có báo cáo thật để thử lại. |
| AI-19 · AI Server | [Hàm chấm trong repo](../media-grading-server/app/grading.py) trả điểm và sai lệch bằng 0 khi chạy giả lập. Tắt chế độ này sẽ gặp `NotImplementedError`. | Cần đầu mối triển khai mô hình xác nhận lịch, môi trường và bộ video có kết quả đối chiếu. Chưa đánh giá độ chính xác hay tốc độ của AI. |

Quy tắc hai góc dựa trên [mã xử lý bài viết của Backend tại 97f0aa2](https://github.com/shirosama1111/beta/blob/97f0aa26bd1883a802ab24ac771ebacbc0ad225f/src/posts/posts.service.ts). Khi sửa bài mẫu, giảng viên vẫn có thể giữ video cũ ở góc không thay.

## Dữ liệu báo cáo để Công đối chiếu

Ví dụ dưới đây là phần tử giả lập trong `data.data` của `get_comment`. Hai trường URL là đề xuất theo tài liệu nhóm, đang chờ xác nhận từ Backend.

```json
{
  "id": "grade-demo",
  "poster": { "id": "00000000-0000-0000-0000-000000000001" },
  "score": 0,
  "detail_mistakes": "Left video raw distance: 0.12. Right video raw distance: 0.08.",
  "report_html_url": "/reports/demo.html",
  "report_zip_url": "/reports/demo.zip"
}
```

FE nhận đường dẫn bắt đầu bằng một dấu `/` trên máy chủ API hoặc URL HTTP(S) đầy đủ. Nếu báo cáo nằm ở Media Server khác địa chỉ API, cần dùng URL đầy đủ. Liên kết mở trực tiếp trên trình duyệt, không tự gửi token trong body. Với ZIP khác nguồn, máy chủ cần trả `Content-Disposition: attachment` để trình duyệt tải tệp. FE không lưu các URL báo cáo vào bộ nhớ cục bộ.

## Kết quả và cách kiểm tra lại

Trong `frontend/`, chạy `npm test` và `npm run build`. Đã đạt 99/99 kiểm thử trong 12 tệp, kiểm tra TypeScript và build thành công. Vite có cảnh báo gói JavaScript lớn hơn 500 kB sau khi nén mã.

| Tình huống | Kết quả quan sát |
|---|---|
| MP4 và WebM tạo bằng trình duyệt | Video ngắn dưới 10 giây và tệp MP4 hỏng bị từ chối. Hai video dài khoảng 11 giây được nhận. |
| Đổi góc rồi gửi | Kiểm tra nội dung multipart của cả lần gửi đầu và lần gửi lại. `left_video` chứa MP4, `right_video` chứa WebM sau khi đổi. |
| API trả HTTP 503 | Giữ hai video trong form, không tự gửi lại. Gửi thủ công thành công và chuyển sang bài nộp. |
| Mất kết nối API rồi thử lại | Hiển thị bản lưu của bài, điểm 0 và biểu đồ. Ẩn liên kết báo cáo khi dùng bản lưu. Tải lại dữ liệu khi có kết nối. |
| Edge ở 360 × 740, 430 × 932, 768 × 1024 và 1280 × 800 | Không tràn ngang. Hai góc xếp dọc ở hai kích thước nhỏ, cạnh nhau ở hai kích thước lớn. |

Các kiểm thử tự động trong [newsfeed](test/newsfeed.test.tsx), [logic](test/logic.test.ts) và [API](test/api.test.ts) kiểm tra thêm quyền hiển thị nút chấm lại, dữ liệu sau khi đổi tài khoản, bình luận, lịch sử tìm kiếm, HTTP 413/415 và giới hạn dung lượng. Giới hạn mặc định là 500 MB mỗi video. Đặt `VITE_MAX_UPLOAD_SIZE_MB` bằng `MAX_UPLOAD_SIZE_MB` của [Media Server](../media-grading-server/app/main.py) nếu cấu hình triển khai thay đổi.

Các ca kích thước tệp dùng giá trị dung lượng mô phỏng. Vẫn cần thử upload tệp lớn qua máy chủ thật, kiểm tra trên điện thoại thật và xác nhận Backend từ chối `regrade_post` của học viên.
