# Chính sách bệnh viện và hồ sơ cần xác nhận

**Đối chiếu ngày 25/12/2026.** Trước khi thử nghiệm tại phòng khám, xác minh pháp nhân cung cấp dịch vụ khám, đơn vị quản trị hệ thống, bên nhận dữ liệu và người có thẩm quyền phê duyệt. Các đơn vị liên kết có thể giữ vai trò khác nhau.

## Đối chiếu chính sách trước khi bật micro

Đây là các câu hỏi cần làm rõ với từng cơ sở. Không dùng bảng này để thay thế chính sách hoặc phê duyệt của bệnh viện.

| Nguồn cần đối chiếu | Câu hỏi cần trả lời |
|---|---|
| Chính sách bảo vệ dữ liệu và thông báo tại quầy | Phiên bản nào được thông báo cho từng nhóm? Bằng chứng đồng ý có bao gồm thu âm cuộc khám và xử lý tự động không? |
| Quyền của người bệnh và người đại diện | Đã giải thích quyền từ chối, tạm dừng, rút khỏi nghiên cứu và tiếp tục khám bằng phương thức thông thường chưa? |
| Chính sách nhân sự | Nhân viên có được giải thích về mẫu giọng, cách đăng ký, phạm vi nhận dạng và cách xóa mẫu khi đổi công tác không? |
| Quy trình bảo mật, chuyển giao và thuê ngoài | Bên nào được truy cập trực tiếp hoặc từ xa, theo căn cứ nào, trong thời gian nào? Ai phê duyệt? |
| Quy chế nghiên cứu và phát triển | Hoạt động gán nhãn, đánh giá, huấn luyện hoặc chia sẻ ngoài cơ sở có mục đích và phê duyệt riêng chưa? |
| Quản lý hồ sơ và sự cố | Ai tiếp nhận yêu cầu truy cập, chỉnh sửa và xử lý sự cố? Kênh nào đủ bảo mật? |

Xem [quyền riêng tư](01-du-lieu-va-quyen-rieng-tu.md), [bệnh án và nghiên cứu](02-benh-vien-va-benh-an.md) và [hợp đồng với bên thứ ba](06-hop-dong-ban-quyen-va-trach-nhiem.md).

## Bảy hồ sơ cần xin để ra quyết định

Đây là danh sách đề xuất cho trưởng dự án. Tên, thẩm quyền và kênh của từng đơn vị phải do bệnh viện xác nhận.

| Đầu mối dự kiến | Bằng chứng cần nhận | Khi chưa có |
|---|---|---|
| Ban giám đốc cơ sở và phòng khám | Quyết định cho thí điểm, phạm vi khoa, người chịu trách nhiệm, ca loại trừ, tiêu chí dừng, quy trình khám dự phòng | Dùng kịch bản giả |
| Pháp chế và bộ phận bảo vệ dữ liệu | Thông báo đang dùng, bản đã ký tại quầy, căn cứ từng mục đích, đánh giá tác động hiện có và kết luận bổ sung, nơi nhận yêu cầu thực hiện quyền | Không suy từ một ô đồng ý chung |
| Bộ phận nghiên cứu và hội đồng đạo đức có thẩm quyền | Kết luận hoạt động là cải tiến quy trình hay nghiên cứu, đề cương, văn bản phê duyệt hoặc xác nhận lộ trình phù hợp | Không tuyển người tham gia hoặc lấy bệnh án hồi cứu để làm bộ dữ liệu |
| CNTT, an ninh mạng và chủ quản EMR | Phân loại hệ thống, sơ đồ máy chủ dùng chung, phân vùng, chủ khóa, khả năng ngắt mạng ngoài, nhật ký, sao lưu, quy trình ứng cứu, danh sách API và AI Gateway đã được duyệt | Không nối EMR hay chuyển ca thật đến nhà cung cấp |
| Nhân sự và quản lý chuyên môn | Thông báo cho nhân viên, quản lý mẫu giọng, tài khoản học viên, cam kết bảo mật, đào tạo | Tắt nhận dạng giọng theo danh tính |
| Quản lý chất lượng, hồ sơ và lưu trữ | Trường bắt buộc, mẫu, người ký, quy trình sửa sai, lịch giữ và tiêu hủy cho từng loại bản ghi, cách kiểm tra sao lưu | Bản nháp đứng riêng, chưa nhập tự động |
| Mua sắm, đối tác và quản lý tài sản trí tuệ | Hợp đồng với trường, nhóm, nhà cung cấp, nhà thầu phụ, quyền đối với mã, bộ nhãn, trọng số, quyền hỗ trợ và nghĩa vụ khi kết thúc | Chưa giao dữ liệu, mô hình học từ ca thật hoặc quyền quản trị |

## Tình huống dễ nhầm

- **Bác sĩ diễn ca giả.** Nội dung giả nhưng giọng thật và tên tài khoản vẫn có thể nhận diện. Quay demo có người thật cần thỏa thuận cả về ghi và về phạm vi trình chiếu.
- **Người nhà vào phòng sau khi bắt đầu.** Tạm dừng. Xác định ai đang được ghi và vai trò đại diện, giải thích rồi chỉ tiếp tục khi đủ điều kiện. Bác sĩ có thể đọc lại tóm tắt sau buổi khám theo quy trình được duyệt.
- **AI Gateway mang tên nội bộ.** Kiểm tra điểm cuối suy luận, bộ nhớ đệm, bản sao lưu, theo dõi lỗi và nhân sự hỗ trợ. Tên miền nội bộ chưa chứng minh dữ liệu ở lại mạng bệnh viện.
- **Học viên nhìn màn hình qua cuộc gọi.** Đây có thể là tiết lộ thông tin ngay cả khi không tải tệp. Chỉ trình diễn bằng dữ liệu giả và tài khoản trình diễn.

[Mở danh sách kiểm tra triển khai](07-kiem-tra-truoc-thi-diem.md) · [Về mục lục](README.md).
