# Quyết định có được thử CardioNote với người bệnh hay chưa

**Bản làm việc 25/12/2026.** Các ô trống nghĩa là chưa có minh chứng trong lần rà soát tài liệu này. Đây là đề xuất kiểm soát dự án, không phải danh mục thủ tục hành chính bắt buộc áp dụng đồng loạt. Mỗi dòng cần một người phụ trách, ngày kiểm, đường dẫn bằng chứng hoặc lý do không áp dụng đã được xác nhận. Lưu bằng chứng có thông tin thật trong hệ thống được phép của viện.

## A. Ngay khi phát triển và trình diễn

- [ ] **Trưởng sản phẩm** chốt mục đích sử dụng và giới hạn bằng văn bản. CardioNote chỉ soạn nháp từ nội dung đã nói. Không tự chẩn đoán, kê đơn, phát lệnh xét nghiệm, đặt dịch vụ, thanh toán hoặc ký hồ sơ.
- [ ] **Kỹ thuật** xác nhận kho mã, dữ liệu thử và bản trình diễn chỉ dùng ca hư cấu. Kiểm cả lịch sử kho, tệp đính kèm, nhật ký, lỗi, ảnh phiếu gốc, ghi âm khảo sát, công cụ AI hỗ trợ lập trình và bản dựng. Chặn đường đưa thông tin thật vào dịch vụ bên ngoài. Xử lý riêng giọng và hình ảnh người diễn.
- [ ] **Quản lý sản phẩm và pháp chế** lập danh mục phiên bản, giấy phép của mã, mô hình, dữ liệu và nguồn biểu mẫu. Ghi rõ đâu là mô phỏng, đâu là phép đo thực. Kết quả nhận giọng tổng hợp, tỷ lệ che thông tin và mục tiêu giảm thời gian không được trình bày như hiệu quả đã chứng minh ở bệnh nhân.
- [ ] **Bộ phận phụ trách AI** lưu kết quả phân loại toàn hệ thống và đánh giá thiết bị y tế. Kiểm tra thời điểm hệ thống được cung cấp hoặc đưa vào sử dụng, kể cả bản thử. [Hồ sơ AI](03-ai-va-thiet-bi-y-te.md)

## B. Trước khi thu bất kỳ ca thật nào, kể cả chỉ thu để đo STT

- [ ] **Phòng khám và quản lý chất lượng** xác định đối tượng nhận vào, loại trừ, ai được mời, cách từ chối, người xử lý sai sót. Chỉ nhận người trưởng thành đủ năng lực trong đợt đầu là đề xuất giảm rủi ro. Có quy trình riêng nếu mở rộng.
- [ ] **Nghiên cứu và Pháp chế** xác định cải tiến chất lượng, nghiên cứu y sinh, thử nghiệm thiết bị hoặc kỹ thuật mới. Có kết luận và phê duyệt phù hợp trước tuyển ca, dùng hồ sơ cũ hay lập bộ gán nhãn. Xác định riêng quyền tiếp cận của sinh viên và bên ngoài. [Hồ sơ bệnh viện](02-benh-vien-va-benh-an.md)
- [ ] **Bộ phận bảo vệ dữ liệu** chốt pháp nhân, mục đích, căn cứ, ngày xử lý đầu, bên nhận, đầu mối thực hiện quyền, nhân sự phụ trách, hồ sơ tác động và lịch nộp hoặc cập nhật. Đánh giá riêng chuyển xuyên biên giới. Ghi lý do nếu được miễn. Thời hạn nộp không phải thời gian được tự do thu âm. [Hồ sơ dữ liệu](01-du-lieu-va-quyen-rieng-tu.md)
- [ ] **Pháp chế và CNTT** chốt nơi suy luận, lưu dự phòng, nhà thầu phụ, hỗ trợ từ xa, hợp đồng, giấy chứng nhận nếu thuộc diện, các đích mạng thực tế. Có phê duyệt chia sẻ trước khi cấp quyền ngoài viện. [Hồ sơ bệnh viện](05-chinh-sach-benh-vien.md)
- [ ] **CNTT** tách thử nghiệm khỏi hệ thống thật, khóa tài khoản dùng chung, quyền tối thiểu theo khoa và lượt, mã hóa, đồng bộ thời gian, ghi vết truy cập, cảnh báo, phục hồi và xóa. Không dùng đường hầm demo, bản ghi JSON thử nghiệm hay URL công cộng làm môi trường ca thật. [An ninh và báo cáo](04-an-ninh-mang-va-su-co.md)
- [ ] **Phòng khám** có thông báo đã duyệt, bằng chứng hợp lệ cho người bệnh, nhân viên, phiên dịch và người đi cùng. Xác minh quyền đại diện. Kiểm tra lại trạng thái ngay trước lúc mở micro. Không ghi đệm từ trước khi có căn cứ. Nếu chưa rõ hoặc từ chối, khám thủ công.

## C. Trước khi hiển thị nháp hoặc chuyển sang EMR

- [ ] **Bác sĩ và kỹ thuật** thử đủ ca phủ định, đồng âm, nhiều người nói, sai người bệnh, dị ứng, thuốc đang dùng, đơn vị, số thập phân, mã bệnh, chỉ định chưa xác nhận và hủy chỉ định. So với đáp án do chuyên môn duyệt. Giữ trống dữ kiện thiếu, trỏ về câu nguồn khi có. Không tự điền từ bệnh nhân trước.
- [ ] **Chủ quản EMR** xác nhận ánh xạ mẫu, người ký, phiên bản, trạng thái hồ sơ, kết quả ký và chỉnh sửa sau ký. Không coi nhấn “Duyệt” của prototype là chữ ký bệnh án. Tách chỉ định được nói, chỉ định được bác sĩ xác nhận và lệnh được HIS tiếp nhận.
- [ ] **Vận hành** có luồng báo sự cố y khoa, dữ liệu, AI và an ninh, diễn tập ngắt hệ thống và chuyển về nhập tay. Người trực có quyền ngừng dùng ngay khi không chắc đúng người, phát hiện dữ liệu ra sai nơi hoặc đầu ra có nguy cơ gây hại.

| Phương án | Điểm kiểm soát trước triển khai |
|---|---|
| C, chạy bên cạnh EMR | Bác sĩ đối chiếu trước khi nhập lại. Không tự gửi, không có cơ sở dữ liệu bệnh án thứ hai tồn tại vô hạn. Đo cả thời gian sửa và nhập lại |
| B, chuyển nội dung có kiểm soát khi chưa có API | Phê duyệt kênh chuyển. Chặn sao chép ngoài ứng dụng, bộ nhớ tạm đồng bộ đám mây, tệp tạm trên máy và chuyển nhầm lượt. Không tự động điều khiển EMR khi thiếu ủy quyền |
| A, tích hợp API | Hợp đồng trường dữ liệu, môi trường thử, xác thực hai hệ thống, phạm vi quyền, xác minh người bệnh và lượt, chống ghi lặp, xử lý lỗi một phần, nhật ký phản hồi và khả năng thu hồi kết nối |

## D. Thử nghiệm chấp nhận tối thiểu do nhóm đề xuất

| Tình huống thử bằng dữ liệu giả | Đạt khi | Bằng chứng |
|---|---|---|
| Không đồng ý hoặc trạng thái mất mạng | Không mở mic, không gửi gói audio, vẫn khám tay | Nhật ký sự kiện và kiểm tra lưu lượng đã lọc nội dung |
| Rút đồng ý giữa phiên, có người mới bước vào | Dừng thu và ngăn gửi đoạn chờ, phân loại phần đã có theo căn cứ giữ, không tự bật lại | Dấu thời gian, hàng đợi trước và sau |
| Đổi lượt khi AI trả kết quả muộn | Không ghi nháp, gợi ý hoặc chỉ định của lượt A sang lượt B | Hai mã thử và lịch sử phiên bản |
| AI nội bộ không phản hồi | Không chuyển dữ liệu sang API ngoài danh sách. Có thể nhập tay ngay | Danh sách đích và kịch bản mất kết nối |
| Mất từ “không”, nhầm liều hoặc nhầm người nói | Người duyệt thấy nguồn và cảnh báo, sửa hoặc bác bỏ. Chưa xác nhận thì không phát lệnh | Bản đối chiếu và lịch sử quyết định |
| Hỗ trợ kỹ thuật mở phiếu trái phạm vi | Bị chặn và lưu vết. Báo lỗi không chứa nội dung khám hay token | Kết quả thử phân quyền |
| Xóa bản thu theo lịch rồi phục hồi bản sao | Không làm sống lại bản đã hết hạn. Hồ sơ phải giữ còn nguyên và đọc được | Biên bản phục hồi, đối soát loại dữ liệu |
| Yêu cầu rút khỏi huấn luyện sau khi đã tạo bộ nhãn | Truy được phiên bản dữ liệu, nơi nhận, mô hình liên quan. Tạm khóa tái sử dụng và chuyển người có thẩm quyền quyết định khắc phục | Danh mục nguồn gốc, hồ sơ yêu cầu và quyết định |

## E. Khi kết thúc hoặc mở rộng

- [ ] Đối soát dữ liệu còn tồn, quyền nhà cung cấp, tài khoản dự án, GPU và bản sao. Ký biên bản trả, xóa, tiếp tục lưu theo căn cứ hoặc bàn giao vận hành. Không hứa xóa máy móc bệnh án phải lưu hoặc bằng chứng đang cần cho sự cố.
- [ ] Trước khi mở sang phòng khác, đổi mô hình, cho người bệnh xem đầu ra hoặc học từ dữ liệu thật, đánh giá lại AI, thiết bị, bảo vệ dữ liệu, nghiên cứu, an ninh, hợp đồng và điều kiện chuyên môn.
- [ ] Chốt đầu mối chịu trách nhiệm sau tháng 6/2027. [Rà luật chuyển tiếp](08-moc-hieu-luc-va-pham-vi.md) kể cả khi đã dừng thu âm nhưng còn dữ liệu.

[Biểu mẫu làm việc](09-bieu-mau-lam-viec.md) · [Mục lục](README.md)
