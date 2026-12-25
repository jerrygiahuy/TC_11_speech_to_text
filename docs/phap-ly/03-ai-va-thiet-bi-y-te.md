# AI và phần mềm thiết bị y tế — CardioNote

Mốc rà soát: **25/12/2026**. Phạm vi: ghi âm cuộc khám, chuyển lời nói thành nháp phiếu khám tim mạch; trích chỉ định bác sĩ đã nói; bác sĩ kiểm tra, sửa, duyệt; không tự quyết định điều trị. Phân tích dưới đây là đánh giá sơ bộ theo chức năng, chưa phải xác nhận phân loại của cơ quan quản lý.

## 1. Căn cứ đang áp dụng và thay đổi đã ban hành

| Văn bản | Ban hành; hiệu lực | Ý nghĩa |
|---|---|---|
| [Luật 71/2025/QH15](https://congbao.chinhphu.vn/van-ban/luat-so-71-2025-qh15-45555.htm) | 14/06/2025; 01/01/2026 | Luật Công nghiệp công nghệ số. **Không dùng Chương IV làm căn cứ AI hiện hành** sau 01/03/2026. |
| [Luật 134/2025/QH15](https://chinhphu.vn/?docid=216334&pageid=27160) | 10/12/2025; 01/03/2026 | Điều 33 bãi khoản 9 Điều 3, khoản 7 Điều 4, khoản 6 Điều 12, điểm đ khoản 2 Điều 34 và Chương IV Luật 71; Điều 34–35 quy định hiệu lực/chuyển tiếp. |
| [NĐ 142/2026/NĐ-CP](https://vanban.chinhphu.vn/?docid=218029&pageid=27160) | 30/04/2026; 01/05/2026 | Hướng dẫn phân loại, thông báo, đánh giá phù hợp, minh bạch. |
| [QĐ 33/2026/QĐ-TTg](https://chinhphu.vn/?docid=218658&pageid=27160) | 30/06/2026; 15/08/2026 | Danh mục AI rủi ro cao và lộ trình chuyển tiếp. |
| [TT 05/2026/TT-BKHCN](https://vanban.chinhphu.vn/?docid=217165&pageid=27160) | 10/03/2026; cùng ngày | Khung đạo đức AI quốc gia; Điều 1 phân biệt phạm vi áp dụng bắt buộc trong quản lý nhà nước/dịch vụ công và khuyến khích chủ thể khác. Không tự đồng nhất bệnh viện tư với cơ quan nhà nước. |
| [NĐ 98/2021/NĐ-CP, bản hợp nhất 08/VBHN-BYT năm 2026](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/3/08-vbhn-byt.pdf) | NĐ gốc 08/11/2021; 01/01/2022 | Chế độ thiết bị y tế; bản hợp nhất không có hiệu lực độc lập. Đã hợp nhất NĐ 07/2023, NĐ 96/2023, NĐ 85/2024, NĐ 04/2025, NĐ 342/2025. |
| [TT 24/2026/TT-BYT](https://vanban.chinhphu.vn/?docid=218703&pageid=27160) | 30/06/2026; 01/07/2026 | Điều 2 dẫn về chế độ rủi ro của NĐ 98; Điều 3 sửa Điều 8 TT 05/2022; Điều 4 làm TT 59/2025 hết hiệu lực. |

Tra cứu chính thức tìm được các văn bản trên; chưa phát hiện văn bản thay NĐ 142/QĐ 33 tới mốc rà soát. Đây là kết quả tìm kiếm, không phải bảo đảm cơ sở dữ liệu không thiếu văn bản.

## 2. Phân loại AI của CardioNote

**Chưa có căn cứ kết luận mọi AI dùng trong bệnh viện đều rủi ro cao.** Phụ lục QĐ 33, mục III y tế (trang PDF 7), liệt kê hai trường hợp robot hỗ trợ phẫu thuật/thực thi điều trị có điều kiện cụ thể. Chức năng soạn nháp đang mô tả không khớp hai trường hợp đó. QĐ 33 Điều 2 còn dẫn trường hợp loại trừ tại Điều 8(2) NĐ 142: xử lý dữ liệu không trực tiếp tạo quyết định; giám sát thực chất; khuyến nghị không là căn cứ duy nhất.

**Hướng phân loại dự kiến: thấp, cần lập bản đánh giá có căn cứ.** Căn cứ chính cần kiểm chứng là Điều 6 và Điều 9(1), (3)(c) NĐ 142. Bác sĩ phải nhận biết rõ đầu ra do AI tạo. Kiểm tra hệ thống có tương tác hay cung cấp trực tiếp dịch vụ hoặc nội dung ra công chúng, kể cả qua nền tảng khác, hay không. Không mặc định công cụ lâm sàng là công cụ văn phòng theo điểm b. Điểm đ nêu điều kiện không tương tác trực tiếp với người sử dụng, nên không dựa vào đó khi bác sĩ đang tương tác với trợ lý. Nếu cung cấp nháp cho bệnh nhân hoặc tạo khuyến nghị chẩn đoán/điều trị, phải đánh giá lại. Gắn chữ “bác sĩ duyệt” nhưng thực tế tự động chấp nhận không chứng minh giám sát thực chất.

Nhận diện giọng bác sĩ/TitaNet, phân vai người nói cần đưa vào cùng hồ sơ chức năng: định danh một bác sĩ đã đăng ký trong cuộc khám khác về mục đích với suy đoán thuộc tính, xếp hạng nhân sự hoặc sinh trắc học diện rộng. Chưa xác minh được một mục danh mục áp thẳng cho nhận diện giọng bác sĩ của CardioNote; không nên tự kết luận miễn mọi nghĩa vụ vì chỉ gọi là “phân vai”. Kiểm chứng lỗi nhận người và ảnh hưởng lên chỉ định là phần đánh giá rủi ro nghiệp vụ.

## 3. Thủ tục theo kết quả phân loại

- **Mọi hệ thống:** nhà cung cấp tự phân loại trước sử dụng; bên triển khai phối hợp phân loại lại khi thay đổi làm tăng rủi ro (Luật 134 Điều 10; NĐ 142 Điều 6,11).
- **Trung bình/cao:** lập hồ sơ Điều 12 NĐ 142; thông báo điện tử Bộ KH&CN trước sử dụng theo Điều 14. Thông báo được ghi nhận/cấp mã tự động, không phải giấy phép chứng nhận hệ thống an toàn.
- **Cao:** đánh giá phù hợp trước sử dụng; phân biệt tự đánh giá và chứng nhận bởi tổ chức theo danh mục, theo Luật 134 Điều 13 và NĐ 142 Điều 13; duy trì, công khai kết quả. Hồ sơ cần bối cảnh sử dụng, dữ liệu và biện pháp quản lý rủi ro.
- **Thấp:** chưa thấy nghĩa vụ thông báo theo Điều 14; vẫn nên lưu căn cứ tự phân loại và cơ chế thay đổi phạm vi. Khuyến nghị lưu này là kiểm soát dự án, không diễn giải thành thủ tục pháp lý bắt buộc riêng.

## 4. Minh bạch và trách nhiệm

Luật 134 Điều 11 phân biệt nhận biết tương tác AI, đánh dấu máy đọc với âm thanh/hình ảnh/video và thông báo khi cung cấp nội dung ra công cộng. NĐ 142 Điều 17(1) không bắt buộc đánh dấu máy đọc cho văn bản, trừ luật khác. Vì vậy không suy ra mọi nháp văn bản nội bộ phải mang watermark kỹ thuật. Nên hiển thị “Nháp do AI hỗ trợ — bác sĩ kiểm tra trước sử dụng”, thông tin giới hạn và nguồn đoạn hội thoại để bác sĩ kiểm tra; đây là đề xuất thiết kế.

Phải phân định nhà phát triển, nhà cung cấp hệ thống, nhà cung cấp mô hình và bên triển khai bằng chức năng thực tế/hợp đồng. Dùng mô hình bên thứ ba không tự chuyển hết trách nhiệm. QĐ 33 Điều 1(2) khẳng định AI không chuyển giao hoặc loại trừ trách nhiệm người có thẩm quyền. Luật 134 Điều 12,14,29 cần đọc khi lập quy trình sự cố/bồi thường; không coi bước bác sĩ duyệt là miễn trách nhiệm cho nhà cung cấp.

## 5. Có phải phần mềm thiết bị y tế?

NĐ 98 Điều 2(1) bao gồm phần mềm khi có mục đích y tế được chủ sở hữu chỉ định; dùng tại bệnh viện chưa đủ để kết luận. Scribe thuần túy ghi lại/sắp xếp lời bác sĩ có cơ sở để đánh giá là công cụ tài liệu, nhưng **chưa có xác nhận chính thức cho CardioNote**. Cần chốt tài liệu mục đích sử dụng, tính năng thực tế và tuyên bố thương mại. Tự suy luận chẩn đoán, đề xuất điều trị/thuốc hoặc phân tích tín hiệu lâm sàng có thể đổi kết quả.

Đặc biệt, Điều 3(8)(a) NĐ 98 quy định không áp dụng phân loại, cấp số lưu hành, công bố đủ điều kiện mua bán đối với phần mềm sử dụng cho thiết bị y tế. Không được bỏ qua điều khoản này rồi mặc định mọi phần mềm phải công bố A/B hoặc đăng ký C/D; cũng chưa đủ căn cứ khẳng định mọi phần mềm độc lập đều thuộc ngoại lệ. Cần ý kiến chuyên trách thiết bị y tế trên chính cấu hình dự kiến.

Nếu xác định thuộc chế độ thiết bị y tế và không thuộc ngoại lệ, đối chiếu Điều 4–5 (A–D), Điều 21–22,24–26 (A/B), Điều 28–32 (C/D), cùng TT 05/2022 và phân cấp hiện hành; các bước này là nhánh có điều kiện, không phải yêu cầu đã kết luận áp dụng cho CardioNote.

## 6. Mốc pilot 2027 và việc phải chốt

Luật 134 Điều 35 dành 18 tháng cho hệ thống y tế đã hoạt động trước 01/03/2026. QĐ 33 Điều 4 áp dụng riêng hệ thống thuộc danh mục: đã chạy trước 15/08/2026 hoàn thành trước 01/09/2027 (y tế); đưa vào hoạt động trong 6 tháng từ 15/08/2026 hoàn thành trước 01/03/2027. **Không mặc định pilot mới năm 2027 được hưởng 18 tháng.** Cần chứng minh ngày đưa vào hoạt động và nhánh phân loại.

Luật 54/2026/QH16 sửa Luật KCB, hiệu lực 01/03/2027 ([Điều 3 và Điều 7 bản ký](https://vanban.chinhphu.vn/?docid=220667&pageid=27160)), sửa Điều 113 về thiết bị y tế. Kiểm tra văn bản có hiệu lực thay NĐ 98 trước khi thí điểm. Kế hoạch ban hành nghị định chỉ giúp xác định mốc tra cứu. [Đối chiếu văn bản và chuyển tiếp](van-ban/y-te/01-nguon-benh-vien-benh-an.md).

Trước pilot cần chốt: (1) mục đích sử dụng và chức năng bị khóa; (2) bản phân loại hệ thống toàn bộ có nhận diện giọng; (3) nhà cung cấp/bên triển khai chịu từng nghĩa vụ; (4) xác định nhánh thiết bị y tế; (5) thực hiện thông báo/đánh giá nếu kết quả yêu cầu; (6) bác sĩ có quyền sửa, bác bỏ, dừng và không dùng nháp chưa duyệt. Các quyết định phân loại còn mở phải được đóng trước vận hành có người bệnh.

Nguồn tra riêng và trang/điều khoản: [thư mục ai-thiet-bi](van-ban/ai-thiet-bi/README.md).


Nếu vẫn chưa rõ, Điều 10 NĐ 142 cho phép dùng công cụ hỗ trợ phân loại tự động và đề nghị Bộ Khoa học và Công nghệ hướng dẫn trên cơ sở hồ sơ kỹ thuật. Cần lưu phiên bản đã đánh giá và lý do thay đổi phân loại. [Tra NĐ 142](van-ban/ban-doc/ND142-2026.md) · [Về mục lục](README.md)
