# An ninh mạng, máy chủ và ứng phó sự cố

**Rà soát 25/12/2026.** Mục tiêu là quyết định cấu hình nào có thể trình duyệt cho phòng khám. Chưa kiểm toán cấu hình máy chủ hoặc kết nối thực tế.

## 1. Cơ sở pháp lý áp dụng

- [Luật An ninh mạng 116/2025/QH15](https://vanban.chinhphu.vn/?docid=216499&pageid=27160), Điều 8–12, 25–26, 40–45, có hiệu lực **01/07/2026**. Điều 44 chấm dứt hiệu lực của Luật 86/2015/QH13 và 24/2018/QH14. [VBHN 201/2026](https://vanban.chinhphu.vn/?docid=220810&pageid=27160) có cả phần sửa từ **01/07/2027**, nhất là Điều 26. Đọc bản gốc cho thời gian trước đó.
- Điều 40 khoản 1 giao **chủ quản hệ thống** trách nhiệm bảo vệ, kết nối giám sát và phòng chống mã độc tập trung về trung tâm theo luật, báo sự cố tới cơ quan chuyên trách. Xác nhận với CNTT đầu mối và cách đáp ứng ở cấp bệnh viện, dữ liệu thực sự phải truyền, biện pháp loại nội dung bệnh án. Nhóm phát triển không tự mở đường truyền. Khoản 2 có nghĩa vụ riêng khi dùng ngân sách nhà nước.
- [Luật Chuyển đổi số 148/2025/QH15](https://vanban.chinhphu.vn/?docid=220781&pageid=27160), Điều 16, 27, hiệu lực 01/07/2026, đặt trách nhiệm phòng ngừa rủi ro và chủ động lập quy trình bảo vệ dữ liệu. [TT 38/2024/TT-BYT](https://vanban.chinhphu.vn/?docid=211878&pageid=27160), Điều 1, 6–7, 13–14, từ **01/01/2027** điều chỉnh hệ thống thông tin quản lý hoạt động khám chữa bệnh. Phân biệt hệ thống đó với ứng dụng soạn nháp tại cơ sở.
- [NĐ 331/2026/NĐ-CP](https://vanban.chinhphu.vn/?docid=219243&pageid=27160) và [NĐ 333/2026/NĐ-CP](https://vanban.chinhphu.vn/?docid=219244&pageid=27160) cùng hiệu lực 19/08/2026. Trường hợp chuyển tiếp xem Điều 39 NĐ 331 và Điều 31 NĐ 333. Hệ thống đã xác định cấp độ tiếp tục giữ cấp độ, phải đáp ứng điều kiện mới trong 12 tháng từ 01/07/2026 theo Điều 45 Luật 116. Hệ thống đang đầu tư trước ngày đó có quy tắc riêng. Ghi rõ ngày khởi tạo và hồ sơ của hệ thống mẹ.

## 2. Xác định cấp độ theo hệ thống thực tế

1. **Xác định phạm vi.** Điều 2 NĐ 331 áp dụng cho hệ thống phục vụ hoạt động cơ quan, tổ chức nhà nước hoặc cung cấp dịch vụ trực tuyến cho người dân và doanh nghiệp, khuyến khích chủ thể khác áp dụng. Bệnh viện tư cần xác định CardioNote chỉ phục vụ nội bộ hay trực tiếp/hỗ trợ một dịch vụ trực tuyến y tế theo Điều 9(2)(b). Cần xét cả nghĩa vụ chuyên ngành và hồ sơ của EMR nếu tích hợp.
2. **Xác định chủ quản và ranh giới.** Điều 7–10 yêu cầu nhìn chức năng, luồng dữ liệu, phụ thuộc và khả năng lan truyền sự cố. Máy ảo riêng trên cùng cụm máy không tự tạo một hệ thống độc lập. Vẽ từ trình duyệt tới STT, AI, lưu trữ, EMR và kênh quản trị. Đánh giá lại khi thay mô hình, dữ liệu, kết nối, quy mô hoặc có sự cố thuộc Điều 10.
3. **So từng tiêu chí nếu thuộc phạm vi.** Điều 12(1) đề cập hệ thống nội bộ xử lý thông tin riêng, cá nhân mà không có bí mật nhà nước. Với dịch vụ trực tuyến, đối chiếu Điều 12(2), 13(2), gồm cả ngành kinh doanh có điều kiện, ngưỡng 100.000 chủ thể dữ liệu cơ bản hoặc 10.000 chủ thể dữ liệu nhạy cảm ở nhánh tương ứng. Kiểm tra thêm Điều 14–16 và áp dụng mức cao nhất thỏa mãn. Không suy từ số ca thử trong một phòng. Ngưỡng này có mục đích khác danh mục dữ liệu quan trọng, cốt lõi. Y tế là lĩnh vực được xét ở Điều 9 Luật 116, chưa đủ để tự xếp hệ thống vào danh mục quan trọng về an ninh quốc gia.
4. **Hồ sơ.** Theo Điều 18–25 NĐ 331, với cấp 1–2 đơn vị chuyên trách của chủ quản thẩm định, phê duyệt và báo cáo chủ quản. Cấp 3 do đơn vị chuyên trách thẩm định, chủ quản phê duyệt. Nếu đơn vị đó cũng vận hành, áp dụng khoản 4 Điều 18 về thẩm định độc lập. Cấp 4–5 có thẩm quyền riêng. Tập hợp thuyết minh, sơ đồ, đề xuất, phương án bảo vệ, ý kiến thẩm định, quyết định và bằng chứng thực hiện theo Điều 27–33. Điều 37 khuyến khích duyệt sớm trong đầu tư.

## 3. Máy chủ đặt ở đâu và ai có thể đọc dữ liệu

| Lựa chọn | Điều kiện cần làm rõ | Đề xuất trong giai đoạn thử |
|---|---|---|
| Máy chủ bệnh viện có GPU | Phân quyền quản trị, ổ sao lưu và quyền của nhóm khác trên cùng cụm, đường ra ngoài của mô hình | Ưu tiên sau phê duyệt. Chỉ cho phép đích mạng cần thiết |
| AI Gateway | Nơi thực sự suy luận, cơ chế tự chuyển sang nhà cung cấp dự phòng, lưu yêu cầu và phản hồi, nhân viên hỗ trợ | Chỉ gửi dữ liệu thật khi toàn bộ đường đi đã được xác nhận và phê duyệt |
| Thuê máy trong nước | Bên xử lý, bên phụ, điều khoản dùng lại, bản sao và vận hành từ nước ngoài | Chính sách dự án đề xuất chỉ dùng ca giả lập. Vị trí GPU không giải quyết toàn bộ nghĩa vụ |
| Dịch vụ ngoài nước hoặc truy cập từ nước ngoài | Kiểm tra từng luồng theo Điều 20 Luật 91, Luật Dữ liệu, NĐ 165, NĐ 356 đã sửa và quy định chuyên ngành | Chặn đối với ca thật trong phạm vi đang đề xuất. Không tự động chuyển khi máy trong viện lỗi |
| CPU nội bộ chưa có GPU | Vẫn xử lý dữ liệu khi thu âm, gán nhãn hoặc đo nhận dạng | Thiếu phê duyệt thì tiếp tục ca giả, không tự chuyển sang thu ca thật |

**Lưu trữ nội địa.** Khoản 2–3 Điều 25 Luật 116 và Điều 16, 19–20 NĐ 333 phân biệt doanh nghiệp cung cấp dịch vụ thuộc phạm vi, loại dữ liệu người dùng, doanh nghiệp trong và ngoài nước. Điều 19(2) yêu cầu doanh nghiệp trong nước thuộc phạm vi lưu dữ liệu khoản 1 tại Việt Nam. Khoản 3 có điều kiện và thủ tục riêng cho doanh nghiệp nước ngoài. Điều 20 quy định tối thiểu 24 tháng theo yêu cầu lưu trữ và tối thiểu 12 tháng cho nhật ký thuộc điểm b khoản 2 Điều 25. Không lấy các mốc này làm lịch giữ âm thanh khám. Việc phải có bản lưu tại Việt Nam và điều kiện để chuyển ra nước ngoài cần được kiểm tra riêng.

**Nhà cung cấp hạ tầng.** [Luật Viễn thông, Điều 29, 41](https://vanban.chinhphu.vn/?docid=219576&pageid=27160) và [NĐ 163/2024](https://vanban.chinhphu.vn/?docid=212144&pageid=27160) là căn cứ kiểm tra việc đăng ký hoặc thông báo phù hợp của nhà cung cấp, giới hạn truy cập/sử dụng, công bố chất lượng và sự phù hợp của trung tâm dữ liệu. Không chuyển nghĩa vụ của nhà cung cấp sang bệnh viện chỉ vì bệnh viện thuê dịch vụ.

## 4. Khi có sự cố, mở đồng thời các nhánh sau

Ghi hai thời điểm riêng là lúc **phát hiện** và lúc **xác nhận** sự cố AI. Xác định pháp nhân và người trực chịu trách nhiệm ngay từ đầu. Mốc ngắn nhất liên quan quyết định mức khẩn cấp.

| Tình huống | Người thực hiện và nơi nhận | Thời hạn theo căn cứ |
|---|---|---|
| Sự cố an ninh mạng trong phạm vi NĐ 331 | Chủ quản báo cơ quan chuyên trách Bộ Công an với hệ thống dân sự | Điều 31(2)(d). Báo ngay nếu có dấu hiệu xâm phạm an ninh quốc gia, trật tự, an toàn xã hội hoặc gây gián đoạn nghiêm trọng. Sự cố nghiêm trọng thông báo ban đầu trong 24 giờ. Báo nguyên nhân, phạm vi và khắc phục trong 72 giờ từ phát hiện, có cơ chế báo sơ bộ và cập nhật vụ phức tạp |
| Hệ thống bị tấn công gây nguy cơ mất an ninh mạng của người tiêu dùng | Tổ chức kinh doanh hoặc bên lưu trữ thông tin liên quan báo cơ quan quản lý nhà nước có thẩm quyền | **24 giờ từ phát hiện bị tấn công** theo [Luật Bảo vệ quyền lợi người tiêu dùng, Điều 19(3)](https://vanban.chinhphu.vn/?docid=220710&pageid=27160) |
| Vi phạm dữ liệu cá nhân có thể gây tổn hại thuộc Điều 23 | Bên xử lý báo kịp thời cho bên kiểm soát hoặc kiểm soát và xử lý. Bên có nghĩa vụ theo khoản 1 báo cơ quan chuyên trách bảo vệ dữ liệu cá nhân | **72 giờ từ phát hiện**, lập biên bản và xem nghĩa vụ thông báo người bị ảnh hưởng theo [chuyên đề dữ liệu](01-du-lieu-va-quyen-rieng-tu.md) |
| Sự cố AI nghiêm trọng | Nhà cung cấp hoặc bên triển khai báo qua Cổng một cửa AI, tổ chức dùng AI01a. Nếu mất liên lạc với nhà cung cấp, bên triển khai báo | [NĐ 142/2026, Điều 19](https://vanban.chinhphu.vn/?docid=218029&pageid=27160). Sơ bộ trong **72 giờ** với nhóm khẩn cấp nêu ở khoản 3(a), **5 ngày làm việc** với sự cố nghiêm trọng còn lại từ xác nhận. Báo chính thức trong **15 ngày** từ báo sơ bộ. Khoản 5 điều phối với luật chuyên ngành khi trùng, tránh yêu cầu lại thông tin đã có |
| Nhầm bệnh nhân, mất phủ định, sai thuốc hoặc chỉ định có thể ảnh hưởng chăm sóc | Dừng dùng đầu ra, báo ngay bác sĩ phụ trách và quản lý chất lượng, đánh giá người bệnh, kiểm soát hồ sơ đã ký | Kích hoạt quy trình sự cố y khoa của bệnh viện, xem [TT 43/2018, Điều 5 và Phụ lục I](08-moc-hieu-luc-va-pham-vi.md). Không chờ kết luận an ninh mạng hoặc lỗi kỹ thuật |

**Thao tác nội bộ đề xuất ngay khi phát hiện.** Giữ an toàn người bệnh và chuyển sang nhập tay. Ngắt luồng bị ảnh hưởng, khóa quyền không cần thiết, bảo toàn có kiểm soát bản ghi liên quan. Ghi mã sự cố, múi giờ, số ca ảnh hưởng, loại dữ liệu, nơi nhận, phiên bản, hành động ban đầu và người phụ trách. Không phát tán nội dung ca để báo lỗi. Chỉ mở lại khi đã thử biện pháp sửa, có xác nhận chuyên môn và an ninh. Lưu quyết định kể cả khi kết luận chưa đạt ngưỡng báo bên ngoài.

[Danh sách kiểm tra](07-kiem-tra-truoc-thi-diem.md) · [Mục lục](README.md)
