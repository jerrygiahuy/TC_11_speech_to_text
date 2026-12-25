# CardioNote • Hồ sơ pháp lý tại Việt Nam

**Rà soát đến 25/12/2026** · Ngoại trú Tim mạch

**Khuyến nghị hiện tại là tiếp tục phát triển bằng ca giả lập và chưa bật ghi âm ca thật.** Chưa có đủ bằng chứng về phê duyệt riêng của cơ sở, căn cứ từng mục đích, phân loại sản phẩm và hệ thống, người được tiếp cận, nơi xử lý và thời hạn lưu. Đây là khuyến nghị từ hồ sơ đã xem. Để ra quyết định cho từng phiên bản, dùng [bảng kiểm trước thí điểm](07-kiem-tra-truoc-thi-diem.md).

Phạm vi đánh giá là phần mềm nghe cuộc khám, chuyển lời nói thành văn bản, trích nội dung vào nháp phiếu khám và chỉ định bác sĩ đã nêu. Bác sĩ kiểm tra, sửa và duyệt. Phần mềm chưa tự kê đơn, quyết định điều trị hoặc ghi thẳng vào bệnh án điện tử (EMR). Việc tự đề xuất chỉ định, thay đổi người nhận đầu ra hoặc mở tích hợp có thể làm thay đổi kết luận.

## Đọc theo câu hỏi

| Câu hỏi | Nơi tra |
|---|---|
| Có được ghi âm, nhận dạng giọng, gán nhãn, huấn luyện hoặc dùng GPU thuê không? | [01 • Dữ liệu và quyền riêng tư](01-du-lieu-va-quyen-rieng-tu.md) |
| Ai có quyền xem, ký, sửa và lưu? Khi nào cần hội đồng đạo đức? | [02 • Bệnh viện và bệnh án](02-benh-vien-va-benh-an.md) |
| CardioNote thuộc mức rủi ro nào, có phải thiết bị y tế không? | [03 • AI và thiết bị y tế](03-ai-va-thiet-bi-y-te.md) |
| Máy chủ, API, sao lưu, xử lý sự cố theo quy định nào? | [04 • An ninh mạng và sự cố](04-an-ninh-mang-va-su-co.md) |
| Cần đối chiếu chính sách và xin xác nhận của đơn vị nào? | [05 • Chính sách bệnh viện và hồ sơ nội bộ cần xác nhận](05-chinh-sach-benh-vien.md) |
| Ai chịu trách nhiệm, ai sở hữu mã và mô hình, có thể bị xử phạt gì? | [06 • Hợp đồng, bản quyền và trách nhiệm](06-hop-dong-ban-quyen-va-trach-nhiem.md) |
| Trước ca đầu tiên, đội phát triển và bác sĩ phải kiểm tra những gì? | [07 • Bảng kiểm và tình huống nghiệm thu](07-kiem-tra-truoc-thi-diem.md) |
| Luật nào sắp đổi, có ảnh hưởng đến mua sắm, BHYT và vận hành sau tháng 6 không? | [08 • Mốc hiệu lực và phạm vi](08-moc-hieu-luc-va-pham-vi.md) |
| Giải thích với người bệnh thế nào, quản lý bằng chứng ra sao? | [09 • Mẫu làm việc, chưa ban hành](09-bieu-mau-lam-viec.md) |
| Tra bản luật, nghị định, thông tư hoặc mở đúng trang bản ký ở đâu? | [Thư viện Markdown kèm nguồn PDF](van-ban/ban-doc/README.md) |

## Sáu quyết định quan trọng nhất

### 1. Không dùng một ô đồng ý cho tất cả

Dữ liệu đã được xử lý từ lúc thu nhận âm thanh, kể cả khi không lưu tệp. Với cuộc khám thông thường, thiết kế lấy đồng ý rõ ràng trước khi thu và cho phép khám thủ công nếu từ chối. Nếu viện dựa vào ngoại lệ, Pháp chế cần chỉ ra trường hợp cụ thể theo khoản 1 Điều 19. Không mặc định mọi hoạt động y tế đều được miễn. Xử lý riêng người đi cùng, nhân viên, trẻ em và trường hợp có đại diện. [Luật 91, Điều 9, 19, 24–26, 31–32](https://vanban.chinhphu.vn/?docid=214590&pageid=27160).

Tách việc hỗ trợ lượt khám khỏi nghiên cứu và phát triển sản phẩm. Đối chiếu thông báo tại quầy, bằng chứng đồng ý và quy chế [của từng cơ sở](05-chinh-sach-benh-vien.md) trước khi giữ âm thanh hoặc huấn luyện từ ca thật.

### 2. Máy chủ nội bộ giúp giảm rủi ro, còn nghĩa vụ vẫn phải thực hiện

Đề xuất cho dự án là chỉ chạy ca thật trên hạ tầng bệnh viện đã duyệt, dùng GPU bên ngoài cho ca giả. Đây là giới hạn dự án đề xuất. Luật còn phân biệt đối tượng cung cấp dịch vụ, loại dữ liệu, việc thuê xử lý, lưu trữ trong nước và chuyển xuyên biên giới. Mức che 95% là mục tiêu kỹ thuật. Đạt ngưỡng này chưa chứng minh dữ liệu hết khả năng nhận diện hoặc được phép gửi ra ngoài. Kiểm tra cả nhật ký, bản sao, mẫu giọng, hỗ trợ từ xa và hệ thống dự phòng. [NĐ 356, Điều 7, 10, 12, 17–20](https://vanban.chinhphu.vn/?docid=216387&pageid=27160) và [NĐ 392, Điều 42–47](https://vanban.chinhphu.vn/?docid=220055&pageid=27160).

### 3. Tách phân loại AI, phần mềm y tế và an ninh

Phần mềm chỉ soạn nháp nội bộ có cơ sở để xem xét **AI rủi ro thấp**, cần nhà cung cấp lập luận trên chức năng thực tế trước sử dụng. Hai nhóm y tế trong [QĐ 33/2026, phụ lục mục III](https://vanban.chinhphu.vn/?docid=218658&pageid=27160) liên quan rô-bốt phẫu thuật. Đối chiếu thêm toàn bộ danh mục, tiêu chí rủi ro trung bình, phân vai và nhận dạng giọng. Vẫn phải xác định riêng mục đích y tế của phần mềm, cấp độ hệ thống và phân loại dữ liệu. Mức AI thấp không làm mất tính nhạy cảm của bệnh án.

### 4. Tách nháp, bệnh án chính thức và bộ nghiên cứu

[Luật Khám bệnh, chữa bệnh, Điều 10 và 69](https://vanban.chinhphu.vn/?docid=220829&pageid=27160) và [TT 33/2025, Phụ lục mục 44](https://vanban.chinhphu.vn/?docid=214427&pageid=27160) là điểm xuất phát. Mốc 10 năm áp dụng cho bệnh án ngoại trú thông thường. Xác định riêng thời hạn cho âm thanh, bản chép, nháp, chứng cứ đồng ý, dữ liệu nghiên cứu và nhật ký. Phải phân loại hoạt động nghiên cứu trước khi tuyển ca, lấy hồ sơ cũ hoặc gán nhãn. Nút duyệt bản thử chưa chứng minh chữ ký bệnh án hợp lệ.

### 5. Tính hạn theo từng sự kiện và pháp nhân

Hồ sơ tác động phải sẵn sàng khi bắt đầu xử lý thuộc diện áp dụng. Hai hạn nộp lần đầu 60 ngày tính riêng từ lần đầu xử lý và lần đầu chuyển xuyên biên giới khi thuộc diện. Kiểm tra hồ sơ đang có của bệnh viện trước khi quyết định lập mới hoặc cập nhật. Với sự cố, có nhánh báo ngay, 24 giờ, 72 giờ hoặc hạn riêng của AI. Dùng [bảng phân luồng sự cố](04-an-ninh-mang-va-su-co.md), đừng chờ đến mốc dài nhất.

### 6. Lập kế hoạch cho cả giai đoạn sau thí điểm

Từ 01/03/2027 rà lại [Luật 54/2026](https://vanban.chinhphu.vn/?docid=220667&pageid=27160), hướng dẫn về thiết bị và thử nghiệm. Từ 01/07/2027, [Luật An ninh dữ liệu 39/2026, Điều 15](https://vanban.chinhphu.vn/?docid=220652&pageid=27160) có yêu cầu riêng với AI, gồm đánh giá an ninh dữ liệu đối với hệ thống xử lý dữ liệu từ cấp độ 3 trong các trường hợp luật định. Cần chuẩn bị nếu còn lưu bản sao hoặc tiếp tục vận hành sau tháng 6.

## Nội dung cần có trong hồ sơ triển khai

| Hồ sơ | Nội dung nên sửa |
|---|---|
| Đề xuất | Ghi rõ thí điểm có điều kiện, quyền từ chối, tách hoạt động phát triển, người chịu trách nhiệm và điều kiện dừng. Không cam kết sử dụng ca thật chỉ vì tới tháng 4 |
| Kiến trúc | Vẽ đủ đường đi của audio, văn bản, mẫu giọng, suy luận, nhật ký, sao lưu, quản trị và dữ liệu dẫn xuất. Khóa chuyển dự phòng ra ngoài đối với ca thật. Tách vai trò duyệt nháp và ký chính thức |
| Ngân sách | Tách chi phí dữ liệu giả và môi trường thật. Dự trù đánh giá, bảo mật, vận hành, đào tạo, kiểm thử, xử lý yêu cầu, lưu trữ, tiêu hủy và bàn giao sau tháng 6. Chưa gán đơn giá khi chưa có báo giá |

## Độ tin cậy và giới hạn

- Nguồn gồm văn bản nhà nước và tài liệu công khai của ngành y tế. [Phiếu dữ liệu](van-ban/du-lieu/01-luat-91-va-quyen-rieng-tu.md), [phiếu y tế](van-ban/y-te/01-nguon-benh-vien-benh-an.md) và [phiếu AI](van-ban/ai-thiet-bi/README.md) ghi điều khoản và đường dẫn đối chiếu. Bản đọc gồm **62 tệp từ 2.935 trang nguồn**, có văn bản chia nhiều phần và có bản hợp nhất. Một số nguồn bổ trợ chỉ có liên kết và tóm lược.
- Bản nhận dạng chữ có thể sai số, dấu, từ phủ định hoặc cấu trúc bảng. Tra trang PDF được liên kết trước khi trích dẫn, quyết định hay điền biểu mẫu. Đã kiểm tra chọn mẫu, chưa hiệu đính từng dòng. Khi xác định hiệu lực cần kiểm tra lại nguồn chính thức đúng ngày triển khai.
- Các kiến nghị kỹ thuật, quy trình nhóm và mẫu làm việc chưa phải quyết định của bệnh viện. Chưa có quy chế nội bộ đầy đủ, hợp đồng, quyết định phân loại hoặc ý kiến cơ quan quản lý cho sản phẩm cụ thể. Phân tích phục vụ chuẩn bị và làm việc với Pháp chế, không xác nhận đủ điều kiện vận hành. Phạm vi theo chức năng đã mô tả, chưa bao quát mọi mô hình kinh doanh hay chuyên khoa tương lai.
