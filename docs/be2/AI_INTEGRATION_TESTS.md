# BE2 – AI Integration Test Cases

## 1. Thông tin kiểm thử

- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày kiểm thử ban đầu:** 12–13/12/2026
- **Ngày cập nhật:** 14/12/2026
- **Môi trường:** Local Development
- **Frontend commit (đợt ban đầu):** c417428
- **Frontend main (đợt E2E):** 7ca6a54
- **Backend commit (đợt ban đầu):** 352635d
- **Backend main (đợt E2E):** 97f0aa2
- **Phương pháp:** Manual Integration Testing
- **Grading Server:** Mock Grading Server

## 2. Mục tiêu kiểm thử

- Xác minh luồng nộp bài từ Frontend đến Backend.
- Kiểm tra khả năng upload và lưu trữ video.
- Xác minh quá trình tạo và theo dõi Grading Job.
- Kiểm tra khả năng nhận, lưu và hiển thị kết quả chấm điểm.
- Kiểm tra validation dữ liệu đầu vào.
- Kiểm tra khả năng xử lý lỗi và phục hồi hệ thống.
- Kiểm tra chức năng chấm lại của giảng viên.

## 3. Điều kiện kiểm thử

### 3.1. Các dịch vụ

| Dịch vụ | Địa chỉ |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:3000/it4788 |
| Media/Grading Server | http://127.0.0.1:8000 |
| PostgreSQL | localhost:5432 |
| Elasticsearch | localhost:9200 |

### 3.2. Tài khoản kiểm thử

| Tài khoản | Vai trò |
|---|---|
| GiangVienDemo | Giảng viên |
| HocVienDemo | Học viên |

Học viên đã được giảng viên duyệt tham gia khóa học trước khi thực hiện kiểm thử nộp bài.

### 3.3. Dữ liệu kiểm thử

| Dữ liệu | Mô tả |
|---|---|
| teacher_left.mp4 | Video mẫu góc trái, khoảng 14 giây |
| teacher_right.mp4 | Video mẫu góc phải, khoảng 11 giây |
| Short video | Video có thời lượng dưới 10 giây |
| MOCK_GRADING=true | Kiểm thử luồng chấm điểm thành công |
| MOCK_GRADING=false | Mô phỏng Grading Job thất bại |

Các video kiểm thử được sử dụng cho mục đích xác minh luồng tích hợp kỹ thuật. Không đưa video cá nhân hoặc thông tin xác thực lên GitHub.

## 4. Danh sách test case

### 4.1. Kiểm thử giao diện và nộp bài

| ID | Test case | Thao tác kiểm thử | Kết quả mong đợi | Kết quả thực tế | Status |
|---|---|---|---|---|---|
| AI-01 | Hiển thị nút nộp bài | Đăng nhập HV và mở bài tập mẫu | Hiển thị nút Nộp bài | Nút hiển thị đúng | PASS |
| AI-02 | Mở form nộp bài | Nhấn Nộp bài | Hiển thị form chọn video | Form mở thành công | PASS |
| AI-03 | Xem trước video | Chọn hai video hợp lệ | Hiển thị preview và tên file | Hai video hiển thị đúng | PASS |
| AI-04 | Nộp hai video | Chọn đủ hai video và gửi | Bài nộp được tiếp nhận | Chuyển đến bài nộp mới | PASS |
| AI-05 | Backend tiếp nhận bài nộp | Theo dõi request add_post | HTTP 200, code 1000 và ID bài nộp | Backend trả về đúng dữ liệu | PASS |

### 4.2. Kiểm thử Media Server và Grading Job

| ID | Test case | Thao tác kiểm thử | Kết quả mong đợi | Kết quả thực tế | Status |
|---|---|---|---|---|---|
| AI-06 | Kết nối Media Server | Nộp bài và kiểm tra log | Upload video thành công | API upload trả HTTP 200 | PASS |
| AI-07 | Tạo Grading Job | Theo dõi log Media Server | Tạo Job cho hai góc quay | Hai Job được tạo thành công | PASS |
| AI-08 | Theo dõi trạng thái Job | Kiểm tra API lấy trạng thái | Backend nhận trạng thái Job | Hai Job trả về success | PASS |
| AI-09 | Tổng hợp điểm | Kiểm tra log Backend | Nhận điểm từng góc và điểm trung bình | Left = 0, Right = 0, Avg = 0 | PASS |
| AI-10 | Lưu kết quả | Kiểm tra log Backend | Lưu kết quả chấm điểm SystemBot | Backend xác nhận lưu thành công | PASS |

### 4.3. Kiểm thử hiển thị kết quả

| ID | Test case | Thao tác kiểm thử | Kết quả mong đợi | Kết quả thực tế | Status |
|---|---|---|---|---|---|
| AI-11 | Hiển thị điểm | Mở bài nộp đã chấm | Hiển thị điểm từ Backend | Điểm Mock bằng 0 | PASS |
| AI-12 | Hiển thị sai lệch | Kiểm tra GradePanel | Hiển thị sai lệch hai góc | Hai thanh sai lệch hiển thị giá trị 0 | PASS |
| AI-13 | Chi tiết kết quả | Mở Chi tiết từ hệ thống | Hiển thị dữ liệu chi tiết | Left và Right raw distance đều bằng 0 | PASS |
| AI-14 | Nộp một video | Chỉ chọn video góc trái | Phụ thuộc yêu cầu nghiệp vụ | Frontend yêu cầu đủ hai góc quay, không gửi API | PENDING |
| AI-15 | Trạng thái đang chấm | Quan sát sau khi nộp bài | Hiển thị trạng thái xử lý và kết quả | Hiển thị Đang chấm điểm, sau đó cập nhật điểm | PASS |
| AI-16 | Grading Job thất bại | Tắt MOCK_GRADING và nộp bài | Hiển thị thông báo chấm thất bại | Backend lưu lỗi SystemBot, Frontend hiển thị lỗi | PASS |
| AI-17 | Xem bài tập mẫu | Nhấn Xem bài tập mẫu | Chuyển về bài tập gốc | Điều hướng đúng bài viết giảng viên | PASS |
| AI-18 | Kết quả HTML/ZIP | Rà soát API contract | Có thể xem hoặc tải kết quả nếu được hỗ trợ | Chưa thấy API hoặc giao diện hỗ trợ | NOT VERIFIED |
| AI-19 | AI Server thực tế | Kiểm thử với mô hình AI thật | Nhận kết quả đánh giá thực tế | Môi trường hiện tại chỉ có Mock Server | BLOCKED |

### 4.4. Kiểm thử validation và xử lý lỗi

| ID | Test case | Thao tác kiểm thử | Kết quả mong đợi | Kết quả thực tế | Status |
|---|---|---|---|---|---|
| AI-20 | Thời lượng video | Chọn video dưới 10 giây | Từ chối video không hợp lệ | Hiển thị lỗi, vô hiệu hóa nút gửi | PASS |
| AI-21 | Đổi góc quay | Nhấn Đổi góc trái và phải | Hoán đổi video và tên file | Preview và tên file đổi đúng | PASS |
| AI-22 | Mất kết nối Media Server | Dừng Media Server và nộp bài | Hiển thị lỗi, không báo thành công | HTTP 500, Frontend báo lỗi hệ thống | PASS |
| AI-23 | Phục hồi kết nối | Khởi động lại Media Server và gửi bài | Nộp bài và nhận kết quả thành công | HTTP 200, kết quả Mock hiển thị đúng | PASS |
| AI-24 | Hiển thị nút Chấm lại theo vai trò | Mở bài chấm lỗi bằng HV và GV | Chỉ GV nhìn thấy nút Chấm lại | Giao diện hiển thị đúng theo vai trò | PASS |
| AI-25 | Giảng viên chấm lại | Bật Mock và nhấn Chấm lại | Tạo Job mới, cập nhật kết quả | Hai Job thành công, điểm mới hiển thị | PASS |

## 5. Kiểm thử API

| API | Phương thức | Chức năng | Kết quả |
|---|---|---|---|
| /it4788/add_post | POST | Gửi bài nộp | PASS |
| /it4788/get_post | POST | Lấy thông tin bài viết | PASS |
| /it4788/get_comment | POST | Lấy kết quả chấm điểm | PASS |
| /it4788/regrade_post | POST | Yêu cầu chấm lại | PASS với tài khoản GV |
| /health | GET | Kiểm tra Media Server | PASS |
| /v1/videos/upload | POST | Upload video | PASS |
| /v1/videos/{video_id}/download | GET | Tải video | PASS |
| /v1/pose-grade/jobs | POST | Tạo Grading Job | PASS |
| /v1/jobs/{job_id} | GET | Lấy trạng thái Job | PASS |

## 6. Kết quả thực nghiệm

### 6.1. Chấm điểm thành công

Backend ghi nhận:

    [PoseGrade] Both jobs successful! Left Score: 0, Right Score: 0, Avg: 0
    [PoseGrade] Successfully saved AI grading comment for post ...

Frontend hiển thị:

- Điểm: 0.
- Sai lệch góc trái: 0.
- Sai lệch góc phải: 0.
- Chi tiết raw distance của hai video.

Các giá trị này là kết quả giả lập, không phải kết quả đánh giá AI thực tế.

### 6.2. Mất kết nối Media Server

Thực hiện dừng Media Server trên local và gửi bài nộp.

Backend ghi nhận:

    TypeError: fetch failed
    Error: connect ECONNREFUSED 127.0.0.1:8000

Kết quả:

- API add_post trả HTTP 500.
- Frontend hiển thị thông báo Lỗi hệ thống.
- Hai video đã chọn vẫn được giữ lại.
- Nút Gửi bài nộp được khôi phục.
- Sau khi khởi động Media Server, bài nộp được xử lý thành công.

### 6.3. Grading Job thất bại

Tạm thời sử dụng biến môi trường:

    MOCK_GRADING=false

Backend ghi nhận:

    [PoseGrade] Checking job ... status, attempt 1/3: failed
    [PoseGrade] Failed to complete pose grading
    NotImplementedError: Real AI grading is not configured.
    [PoseGrade] Saved error comment for post ...

Kết quả:

- Video được upload thành công.
- Bài nộp được tạo thành công.
- Grading Job chuyển sang failed.
- Backend lưu thông báo lỗi SystemBot.
- Frontend hiển thị Không thể chấm điểm.
- Không hiển thị điểm giả khi Job thất bại.

### 6.4. Kiểm thử chấm lại

Sau khi khôi phục MOCK_GRADING=true:

- Đăng nhập bằng tài khoản giảng viên.
- Mở bài nộp đã chấm điểm thất bại.
- Nhấn nút Chấm lại.
- API regrade_post trả HTTP 200.
- Backend tạo hai Grading Job mới.
- Hai Job hoàn thành thành công.
- Backend lưu kết quả mới.
- Frontend hiển thị điểm thay cho thông báo lỗi cũ.
- ID bài nộp không thay đổi.

## 7. Tổng hợp kết quả

| Trạng thái | Số lượng | Tỷ lệ |
|---|---:|---:|
| PASS | 22 | 88% |
| FAIL đã xác nhận | 0 | 0% |
| PENDING | 1 | 4% |
| NOT VERIFIED | 1 | 4% |
| BLOCKED | 1 | 4% |
| Tổng cộng | 25 | 100% |

## 8. Các nội dung cần xác nhận thêm

### AI-14 – Nộp bài với một video

Frontend hiện yêu cầu học viên chọn đủ hai góc quay.

Cập nhật 14/12/2026: Dương đã xác nhận bài nộp yêu cầu đủ hai video. Hành vi từ chối một video trên Frontend phù hợp yêu cầu; không cần thay đổi nghiệp vụ. Chưa kiểm thử độc lập validation Backend đối với request chỉ có một video. Trạng thái PENDING trong bảng lịch sử được giữ để phản ánh đợt kiểm thử ban đầu.

### AI-18 – Kết quả HTML/ZIP

Chưa thấy chức năng này được mô tả trong grading-api.md hoặc triển khai trong các file Grading Frontend đã rà soát.

Dương xác nhận chưa có API contract HTML/ZIP hiện hành. Chưa triển khai hoặc xác minh khả năng hỗ trợ; cần thống nhất phạm vi nếu có yêu cầu mới.

### AI-19 – AI Server thực tế

Mock Grading Server hiện chỉ trả về score và raw distance bằng 0.

Chưa thể đánh giá độ chính xác của mô hình AI hoặc xác nhận kết quả chấm điểm thực tế.

## 9. Giới hạn kiểm thử

- Kiểm thử được thực hiện thủ công trên môi trường local.
- Chưa kiểm thử tải và khả năng phục vụ nhiều người dùng đồng thời.
- Chưa kiểm thử toàn diện các định dạng và dung lượng video.
- Validation thời lượng mới được xác nhận trên Frontend.
- Chức năng đổi góc quay được xác nhận trên giao diện, chưa kiểm tra độc lập payload sau khi hoán đổi.
- Quyền chấm lại được xác nhận trên giao diện và luồng thành công của GV, chưa kiểm thử API từ chối HV.
- Chưa kiểm thử với AI Server thực tế.
- Trong đợt kiểm thử AI ban đầu không sửa logic chấm điểm; các thay đổi tích hợp Chat/Notification ở đợt sau được ghi riêng trong TEST_REPORT.md.

## 10. Kết luận

Luồng tích hợp FE – BE – Mock Grading Server đã hoạt động thành công trong các trường hợp nộp bài, chấm điểm, hiển thị kết quả, xử lý lỗi, phục hồi kết nối và chấm lại.

Kết quả đợt ban đầu: 22/25 test case PASS.

Ba hạng mục chưa PASS trong thống kê lịch sử được cập nhật tình trạng tại mục 8 và mục 11.

Báo cáo này là cơ sở để BE2 phối hợp với BE Integration Lead và Frontend trong các giai đoạn tích hợp tiếp theo.

## 11. Kiểm thử End-to-End sau khi tích hợp main (14/12/2026)

### 11.1. Phiên bản và phạm vi

- Frontend: ai-motion-learning/main, commit `7ca6a54` (PR #5 đã merge).
- Backend: beta/main, commit `97f0aa2` (đã cập nhật chính thức).
- Media/Grading Server: local, `MOCK_GRADING=true`.
- Tài khoản demo: GiangVienDemo và HocVien2.
- Chỉ đánh giá luồng tích hợp kỹ thuật với dữ liệu thử nghiệm; không đánh giá năng lực mô hình AI.

### 11.2. Kết quả kiểm thử

| ID | Nội dung | Bằng chứng / kết quả | Trạng thái |
|---|---|---|---|
| E2E-04 | Đăng bài mẫu hai video | Đã thực hiện theo tiến độ; bài mẫu được sử dụng cho bài nộp tiếp theo | Cơ bản đạt, chưa đối chiếu đủ checklist |
| E2E-05 | Nộp bài tập | Bài nộp HocVien2 xuất hiện trên hồ sơ; hai video hiển thị | PASS trong phạm vi đã quan sát |
| E2E-06 | Chuyển yêu cầu chấm điểm | Hai job success; điểm trái, phải và trung bình đều bằng 0; Backend ghi nhận lưu kết quả | PASS (Mock) |
| E2E-07 | Hiển thị kết quả chấm điểm | Trang chi tiết bài nộp của học viên hiển thị điểm 0 và sai lệch hai góc; chưa chốt phía giảng viên và kiểm tra sau F5 | PARTIALLY VERIFIED |

### 11.3. Đối chiếu API và Frontend

API `get_comment` trả code 1000, bình luận hệ thống có `comment: null`, `score: "0"` và `detail_mistakes` chứa raw distance của hai góc. ID poster khớp `SYSTEM_BOT_ID`.

- `grading/api.ts`: điều kiện `score != null` chấp nhận cả 0 và "0".
- `GradePanel.tsx`: hiển thị trạng thái success và điểm; `GradeDetails.tsx` hiển thị sai lệch.
- `PostDetailPage.tsx`: gọi GradePanel cho bài nộp có exerciseId và đủ điều kiện hiển thị.
- `PostCard.tsx`: thời gian đăng bài là liên kết đến `/posts/:postId`.
- `interactions/api.ts`: lọc bình luận hệ thống khỏi danh sách bình luận thông thường.

### 11.4. BE2-018 – Trải nghiệm xem kết quả

Ban đầu không thấy điểm trên trang cá nhân. Sau khi mở trang chi tiết, điểm Mock và sai lệch hiển thị đúng. Không xác nhận lỗi chức năng chấm điểm và không sửa source code.

Cần thống nhất với Trọng và team về khả năng nhận biết liên kết xem chi tiết, vị trí hiển thị điểm, và bộ đếm bình luận đang tính cả bình luận hệ thống. Kiểm tra bổ sung phía giảng viên và khả năng hiển thị sau tải lại trang.

### 11.5. Các nội dung còn lại

| Hạng mục | Trạng thái hiện tại |
|---|---|
| AI-14 | Đã thống nhất đủ hai video; validation Frontend phù hợp, chưa kiểm tra độc lập Backend |
| AI-18 | Chưa có hợp đồng HTML/ZIP; chưa xác minh hỗ trợ |
| AI-19 | BLOCKED – chưa có môi trường AI thật được xác nhận |
| Quyền regrade | Đã kiểm tra giao diện và luồng GV trước đây; chưa xác minh độc lập từ chối ở Backend |
| E2E-07 | Học viên xem điểm thành công; các tiêu chí còn lại chờ chốt team |

Không cộng các kịch bản E2E vào 25 test lịch sử. Kết quả 22/25 phản ánh đợt ban đầu, không phải tỷ lệ hoàn thiện toàn bộ dự án.
