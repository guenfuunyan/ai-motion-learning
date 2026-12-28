# Pose Grading API Documentation

---

## POST `/it4788/add_post`

Tạo bài viết mới. Nếu bài viết có `exercise_id`, hệ thống sẽ **tự động chấm điểm trong nền**.

### Request Body (`multipart/form-data`)

| Field | Type | Required | Description |
|---|---|---|---|
| `token` | string | ✅ | Token xác thực người dùng |
| `exercise_id` | string | ❌ | ID bài tập gốc của GV. Nếu có → kích hoạt auto-grading |
| `left_video` | file | ❌ | Video góc trái (cần ít nhất một trong hai video) |
| `right_video` | file | ❌ | Video góc phải |
| `described` | string | ❌ | Nội dung mô tả bài viết |
| `device_master` | string | ✅ | Thiết bị chính |
| `device_slave` | string | ❌ | Thiết bị phụ |

### Response `200 OK`

```json
{
    "code": "1000",
    "message": "OK",
    "data": {
        "id": "post_id"
    }
}
```

### Lưu ý

> Sau khi nhận response `200 OK`, hệ thống bắt đầu chấm điểm nền.
> Client cần gọi `get_comment` sau **~10–15 giây** để lấy kết quả.

> **Góc video của bài nộp phải khớp bài mẫu** (chỉ áp dụng cho HV nộp bài, có `exercise_id`):
> bài mẫu có cả `left_video` và `right_video` thì phải nộp đủ cả hai; bài mẫu chỉ có một góc thì chỉ nộp đúng góc đó,
> góc còn lại để trống. Sai thì trả `1004` (`Parameter value is invalid`) kèm `message` tiếng Việt nói rõ, không tạo bài.
> `get_post` / `get_list_posts` / `search` trả thêm `side` (`left` hoặc `right`) cho mỗi phần tử của `video[]`
> để client biết bài mẫu có những góc nào.

---

## POST `/it4788/get_comment`

Lấy danh sách comment của bài viết. Dùng để **kiểm tra kết quả chấm điểm**.

### Request Body (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `token` | string | ✅ | Token xác thực người dùng |
| `id` | string | ✅ | ID bài viết |
| `index` | string | ✅ | Trang hiện tại (bắt đầu từ `"0"`) |
| `count` | string | ✅ | Số lượng comment mỗi trang |

### Response `200 OK`

#### Ví dụ 1: Chấm điểm thành công (Trả về điểm số và chi tiết khoảng cách)
```json
{
    "code": "1000",
    "message": "OK",
    "data": {
        "data": [
            {
                "id": "comment_id",
                "comment": null,
                "score": "85",
                "detail_mistakes": "Left video raw distance: 0.12. Right video raw distance: 0.08.",
                "created": "2026-06-09T15:14:33.063683Z",
                "poster": {
                    "id": "00000000-0000-0000-0000-000000000001",
                    "name": "Hệ thống",
                    "avatar": ""
                }
            }
        ],
        "is_blocked": "0"
    }
}
```

#### Ví dụ 2: Chấm điểm thất bại (Trả về thông báo lỗi chi tiết từ server chấm điểm)
```json
{
    "code": "1000",
    "message": "OK",
    "data": {
        "data": [
            {
                "id": "comment_id",
                "comment": "There are no longer any instances available with the requested specifications. Please refresh and try again.",
                "score": null,
                "detail_mistakes": null,
                "created": "2026-06-09T15:16:12.124567Z",
                "poster": {
                    "id": "00000000-0000-0000-0000-000000000001",
                    "name": "Hệ thống",
                    "avatar": ""
                }
            }
        ],
        "is_blocked": "0"
    }
}
```

### Nhận biết kết quả chấm điểm

Comment do hệ thống tạo có `poster.id = "00000000-0000-0000-0000-000000000001"`.

| Trạng thái | Dấu hiệu | Hành động client |
|---|---|---|
| ✅ Chấm thành công | `score` có giá trị điểm (VD: `"85"`), `comment` thường là `null` | Hiển thị điểm |
| ❌ Chấm thất bại | `score` = `null`, `comment` chứa nội dung thông báo lỗi cố định | Hiển thị lỗi từ trường `comment` + nút **"Chấm lại"** (chỉ GV) |
| ⏳ Đang xử lý | Chưa có comment của SystemBot | Đợi thêm khoảng 10-15s, thử lại sau |

> [!NOTE]
> **Cơ chế trả lỗi khi chấm thất bại:**
> Khi xảy ra bất kỳ lỗi nào trong quá trình tự động chấm điểm (lỗi kết nối, lỗi API chấm điểm, lỗi hạ tầng không khởi tạo được instance GPU,...), Mercari-server sẽ tạo comment của Hệ thống với nội dung lỗi cố định là:
> `"There are no longer any instances available with the requested specifications. Please refresh and try again."`
> Client chỉ cần hiển thị nguyên văn nội dung của trường `comment` này lên màn hình.

---

## POST `/it4788/get_grading_report`

Giải thích điểm của một bài nộp: **cách tính**, **trừ bao nhiêu điểm ở đoạn nào, vì sao**, kèm ảnh so sánh bộ xương (khung giáo viên bên trái, khung học viên bên phải, xương lệch tô đỏ). Chủ bài nộp hoặc GV của khóa học xem được. Chỉ có với bài chấm bằng AI server (không có với bài chấm bằng máy tính cá nhân) và bài chấm sau khi tính năng này ra đời; bài cũ cần GV bấm chấm lại.

### Request Body (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `token` | string | ✅ | Token của người dùng |
| `id` | string | ✅ | ID bài nộp của học viên |

### Response `200 OK`

```json
{
    "code": "1000",
    "message": "OK",
    "data": {
        "average_score": 45.73,
        "sides": [
            {
                "side": "left",
                "label": "Video trái",
                "score": 45.73,
                "raw_distance": 11.7358,
                "report": {
                    "score_scale_degrees": 15,
                    "total_deduction": 54.27,
                    "deciding_joints": [{ "label": "góc khuỷu tay phải", "share_percent": 21.4 }],
                    "segments": [
                        {
                            "index": 1,
                            "student_start_s": 0.0,
                            "student_end_s": 4.2,
                            "deduction": 15.11,
                            "share_percent": 27.8,
                            "reason": "Lệch nhiều nhất khi học viên ở giây 0.5 so với giáo viên ở giây 0.6: góc khuỷu tay phải: giáo viên 105°, học viên 155° (lệch 50°); …",
                            "joints": [{ "code": "elbow_R", "label": "góc khuỷu tay phải", "teacher_deg": 105, "student_deg": 155, "difference_deg": 50 }],
                            "image_url": "http://localhost:3000/it4788/grading_images/<uuid>.jpg"
                        }
                    ],
                    "motion": {
                        "bones": [[0, 1], [1, 4]],
                        "teacher": [[0, 94, 0]],
                        "student": [[0, 91, 0]],
                        "teacher_s": [0.0],
                        "student_s": [0.0],
                        "bad": [[17]]
                    }
                }
            }
        ]
    }
}
```

- `motion` (chỉ có khi chấm bằng GVHMR) là hai khung xương 3D để phát lại trên web, đã căn thời gian: bước thứ i của `teacher` và `student` là cặp khung hình được so với nhau. Mỗi bước gồm 22 khớp SMPL, 66 số nguyên `x, y, z` liền nhau (cm, `y` hướng lên); ví dụ trên đã rút gọn. `bones` là các cặp khớp nối nhau, `bad[i]` là thứ tự trong `bones` của các xương lệch từ 15° trở lên. Tối đa 300 bước.
- `score = 100 × e^(−raw_distance / score_scale_degrees)`: `raw_distance` là chênh lệch góc trung bình (độ) giữa hai chuyển động sau khi căn thời gian bằng DTW, khớp cử động nhiều trong bài tính nặng hơn. Điểm cuối của bài là trung bình các góc quay.
- `deduction` của các đoạn cộng lại bằng `total_deduction` = `100 − score` của góc đó.
- `image_url` là chuỗi rỗng nếu không dựng được ảnh. Ảnh lấy bằng `GET /it4788/grading_images/{uuid}.jpg` (không cần token; tên là UUID ngẫu nhiên).
- Bộ xương trong ảnh do MediaPipe vẽ để minh họa; điểm tính từ các góc khớp của engine chấm (MediaPipe hoặc GVHMR).

### Error Responses

| Code | Message | Mô tả |
|---|---|---|
| `9998` | Token is invalid | Token không hợp lệ hoặc hết hạn |
| `9992` | Post not found | Bài viết không tồn tại |
| `1009` | Not access | Không phải chủ bài và không phải GV của khóa học |
| `9994` | No data | Bài này chưa có báo cáo giải thích |

---

## POST `/it4788/regrade_post`

Yêu cầu chấm điểm lại một bài viết. Chỉ dành cho **Giáo viên (GV)**.

Trong chế độ `server`, hệ thống nhận yêu cầu chấm lại bài đang chờ hoặc thất bại, xóa bình luận chấm cũ khi đã chuyển trạng thái thành công, gửi job đến Grading Server và lưu kết quả mới. Yêu cầu đồng thời cho bài đang chấm được bỏ qua; điểm đã hoàn thành được giữ lại. Trong chế độ `client`, hệ thống đưa bài về hàng chờ chấm trên PC như trước.

### Request Body (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `token` | string | ✅ | Token của GV |
| `id` | string | ✅ | ID bài viết của học sinh cần chấm lại |

### Response `200 OK`

```json
{
    "code": "1000",
    "message": "OK",
    "data": {}
}
```

### Error Responses

| Code | Message | Mô tả |
|---|---|---|
| `9998` | Token is invalid | Token không hợp lệ hoặc hết hạn |
| `9995` | Account is locked | Tài khoản bị khóa |
| `1009` | Not access | Người dùng không phải GV |
| `9992` | Post not found | Bài viết không tồn tại |
| `1004` | Post is not a student submission | Bài viết không có `exercise_id` |

### Lưu ý

> API trả về ngay lập tức **không chờ** kết quả chấm.
> Trong chế độ `server`, sự kiện Socket.IO `post_updated` với `type: comment` được gửi cho chủ bài và giáo viên có quyền truy cập sau khi kết quả đã lưu. Frontend lấy lại kết quả bằng `get_comment`; polling vẫn được sử dụng khi mất kết nối realtime.
