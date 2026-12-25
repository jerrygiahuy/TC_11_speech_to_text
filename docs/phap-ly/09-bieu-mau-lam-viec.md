# Mẫu làm việc trước thí điểm

Bản đề xuất, 25/12/2026. Các mẫu này để hoàn thiện hồ sơ nội bộ. Chưa được cơ sở khám bệnh ban hành. Không điền tên, mã bệnh nhân, giọng thật, chữ ký hay hồ sơ cá nhân vào thư mục này. Khi nộp cơ quan quản lý, dùng mẫu chính thức có hiệu lực từ [NĐ 356](https://vanban.chinhphu.vn/?docid=216387&pageid=27160) và [NĐ 392](https://vanban.chinhphu.vn/?docid=220055&pageid=27160) hoặc quy định thay thế. Bản nhận dạng chữ của bảng biểu chỉ dùng để tra.

## 1. Bản giải thích ngắn tại phòng khám

> Hôm nay bác sĩ muốn dùng CardioNote để hỗ trợ ghi chép. Nếu cô/chú đồng ý, micro sẽ thu lời nói trong buổi khám. Phần mềm chuyển lời nói thành chữ, sau đó AI chọn thông tin để lập phiếu nháp. Máy có thể nghe nhầm hoặc bỏ sót, nên bác sĩ sẽ kiểm tra, sửa và quyết định nội dung chính thức. Bản ghi có thể chứa thông tin nhạy cảm về sức khỏe.
>
> [Tên pháp nhân] xử lý thông tin để [mục đích]. [Đơn vị được tiếp cận] sẽ xử lý tại [địa điểm, có hay không chuyển ra nước ngoài]. Âm thanh được [cách xử lý và thời hạn]. Bản chép và nháp được [thời hạn, cách xóa]. Hồ sơ khám chính thức được lưu theo quy định. [Giải thích quyền, rủi ro, cách liên hệ và cách rút lại].
>
> Cô/chú có thể từ chối hoặc đề nghị dừng bất kỳ lúc nào và vẫn được khám bình thường. Việc dùng dữ liệu để nghiên cứu hoặc huấn luyện sẽ được giải thích và hỏi riêng nếu có. Cô/chú có muốn bác sĩ dùng CardioNote cho lượt khám này không?

**Trước khi sử dụng**, điền đủ nội dung trong ngoặc, kèm thông báo đầy đủ đã duyệt về dữ liệu, cách xử lý tự động, quyền, nghĩa vụ, thời điểm bắt đầu, kết thúc, hệ quả, kênh phản ánh và người đại diện. Không thu âm chính câu xin phép khi chưa có căn cứ. Xác nhận riêng người khác trong tầm micro.

| Mục đích | Đồng ý | Không đồng ý | Điều cần ghi nhận |
|---|---|---|---|
| Thu và xử lý hội thoại cho nháp của lượt này | ☐ | ☐ | Thời điểm, phiên bản thông báo, phạm vi, người xác nhận |
| Giữ bản ghi để kiểm tra chất lượng ngoài lượt khám nếu có | ☐ | ☐ | Ai nghe, bao lâu, được sao chép không |
| Nghiên cứu cụ thể nếu có | ☐ | ☐ | Mã đề cương, đơn vị, tài liệu đồng ý tham gia nghiên cứu riêng |
| Tinh chỉnh mô hình nếu có | ☐ | ☐ | Loại dữ liệu, phiên bản tập huấn luyện, bên nhận, thời hạn và giới hạn khi rút |

Chỉ hiện mục đích đã được duyệt và thực sự có kế hoạch thực hiện. Không mặc định tích sẵn. Nếu thuê bên khác xử lý, chỉ rõ vai trò, nội dung thuê và bằng chứng đồng ý tương ứng. Phần đăng ký giọng bác sĩ là quy trình nhân sự riêng. Xem [chính sách bệnh viện](05-chinh-sach-benh-vien.md).

## 2. Sổ xử lý và vòng đời dữ liệu

Mỗi hàng cần thêm chủ quản, hệ thống nguồn, vị trí chính và sao lưu, người được cấp quyền, căn cứ, hạn cụ thể, cách xác minh xóa, ngoại lệ giữ và mã quyết định. “Chưa chốt” phải được giải quyết trước khi sử dụng dữ liệu tương ứng.

| Đối tượng | Phương án hạn chế đề xuất | Mốc cần chốt |
|---|---|---|
| Bộ đệm trình duyệt, đoạn audio và tệp tạm | Tránh lưu bền. Không ghi trước đồng ý. Xóa cả khi hủy, lỗi hoặc mất mạng | Sau khi xử lý xong, hủy hoặc hết thời gian chờ đã duyệt |
| Mẫu giọng, vector nhận diện | Tắt mặc định. Tách khỏi hồ sơ bệnh nhân và chỉ dùng đúng người đăng ký | Hết mục đích, rút đăng ký hoặc chấm dứt vai trò, xét căn cứ giữ khác |
| Bản chép, yêu cầu gửi mô hình, câu trả lời, đoạn chứng cứ | Chỉ dùng trong lượt, không ghi nội dung vào nhật ký lỗi, phân loại phần phải lưu cùng hồ sơ | Khi bác sĩ hoàn tất và sau khi giải quyết các yêu cầu lưu bắt buộc |
| Lịch sử nháp và bản ký | Ghi phiên bản được duyệt và nơi ký, tránh hồ sơ chính thức thứ hai | Hồ sơ ngoại trú thông thường 10 năm theo mục 44 TT 33, đối chiếu nhóm đặc biệt và cách tính thời hạn trước khi hủy |
| Nhật ký, đồng ý, yêu cầu thực hiện quyền, sự cố | Tách nhật ký kỹ thuật khỏi nội dung lâm sàng. Hạn chế truy cập | Xác định theo từng nghĩa vụ lưu bằng chứng, sự cố, kiểm tra và tranh chấp |
| Bộ nhãn, tập đánh giá, trọng số, bản sao | Mã phiên bản, bảng liên kết tách riêng, truy được nơi nhận và quyền sử dụng | Theo đề cương, thông báo, hợp đồng và yêu cầu pháp luật, kiểm tra cả sau khi đóng máy |
| Bản sao lưu và bản phục hồi | Kiểm soát khóa, chu kỳ ghi đè, chống phục hồi dữ liệu đã xóa | Ngày hết hạn bản sao và ngày kiểm chứng xóa sau phục hồi |

## 3. Phiếu quyết định cho mỗi thay đổi

- **Thông tin bản phát hành** gồm phiên bản, ngày, cơ sở, số phòng, mô hình, danh sách chức năng và điểm cuối mới.
- **Vai trò** gồm pháp nhân quyết định mục đích, bên xử lý, bên cung cấp AI, bên triển khai, chủ quản hệ thống, đơn vị ký và đầu mối trực.
- **Bốn kết luận tách biệt** gồm phân loại AI, thiết bị y tế, cấp độ hệ thống và phân loại dữ liệu. Bổ sung cấp độ an ninh dữ liệu từ tháng 7/2027. Ghi điều khoản, bằng chứng, người duyệt, ngày rà lại.
- **Hồ sơ** gồm phê duyệt chuyên môn, nghiên cứu, thông báo và đồng ý, hợp đồng, hồ sơ tác động, xác nhận tiếp nhận hoặc căn cứ miễn, kết quả kiểm thử và phương án dừng.
- **Quyết định** chọn một trong ba trạng thái ☐ chỉ ca giả ☐ thí điểm giới hạn theo phê duyệt ☐ tạm dừng. Ghi sự kiện buộc dừng và người được phép mở lại.

## 4. Nhật ký yêu cầu và sự cố

| Mã nội bộ | Giờ nhận hoặc phát hiện | Giờ xác nhận sự cố AI | Đối tượng và phạm vi | Luật áp dụng, hạn, người nhận | Người phụ trách | Mã biên nhận và ngày đóng |
|---|---|---|---|---|---|---|
| … | … | … | … | … | … | … |

Yêu cầu quyền dữ liệu cần xác minh danh tính, ghi hình thức trả lời và chuyển yêu cầu đến bên liên quan. Sự cố cần ghi hành động bảo vệ người bệnh, cô lập, lưu vết, bằng chứng, nơi đã thông báo và biện pháp tránh lặp lại. Sử dụng [bảng thời hạn](04-an-ninh-mang-va-su-co.md) và [mẫu theo NĐ 356](van-ban/du-lieu/02-nghi-dinh-356-va-392.md).

[Mục lục](README.md)
