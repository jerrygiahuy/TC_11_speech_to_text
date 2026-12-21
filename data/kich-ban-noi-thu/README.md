# Bộ kịch bản nói thử

Thư mục này chứa dữ liệu của bộ kịch bản nói thử: kịch bản (lời thoại, đáp án, cấu hình chạy) và manifest mỗi bản thu. Thiết kế, phạm vi và quy trình thu âm nằm ở [docs/bo-kich-ban-noi-thu.md](../../docs/bo-kich-ban-noi-thu.md). Mã kịch bản (A1, N2...) ánh xạ tới Khói, Bẫy và Âm học trong tài liệu đó.

Toàn bộ dữ liệu là **giả**. Không đưa tên người thật, số giấy tờ thật hay hồ sơ thật vào đây.

## Cấu trúc

```
data/kich-ban-noi-thu/
  kich-ban/<ma>.json                        # một file một kịch bản (18 file)
  ban-thu/<ma>.<nguoi>.<lan>.manifest.json  # manifest bản thu, KHÔNG chứa audio (chưa có file nào)
  README.md
```

- `kich-ban/`: lời thoại, đáp án chữ chuẩn (STT, vai, PII, trích xuất), `cau_hinh[]`, `bat_bien[]` và `duyet_dap_an`. Schema ở `src/server/kich-ban-noi-thu/schema.ts`.
- `ban-thu/`: manifest của từng lần thu (người đọc giả như `NG01`, thiết bị, phiên bản cấu hình, SHA-256 của WAV, vùng PII trên bản đã nhận dạng). Loader đọc một manifest qua `docManifest`; hiện chưa có bản thu nào.

## Trạng thái đáp án

Cả 18 kịch bản là **bản nháp chưa bác sĩ duyệt**: mọi file có `"duyet_dap_an": null` và `ghi_chu_nhap` ghi điểm cần bác sĩ xem. Số đo lấy bằng bộ này chưa dùng làm mốc cho đến khi bác sĩ duyệt.

Cách duyệt: bác sĩ đọc lời thoại và đáp án, rồi ghi vào `duyet_dap_an` gồm `ma_nguoi_duyet`, `ngay` và `sha256`. Giá trị `sha256` là kết quả `hashDapAn(kichBan)` (hash của `dap_an` sau khi sắp xếp khóa và chuẩn hóa JSON). Trạng thái do `trangThaiDuyet` trả về:

| Trạng thái | Ý nghĩa |
|---|---|
| `da_duyet` | `duyet_dap_an.sha256` khớp hash hiện tại của `dap_an` |
| `chua_duyet` | `duyet_dap_an` là `null` |
| `lech_hash` | Đã duyệt nhưng `dap_an` bị sửa sau khi duyệt; phải duyệt lại |

Khi lời đọc thực tế lệch đáp án gốc, không sửa file gốc mà ghi `dap_an_ghi_de` và `duyet_dap_an_ban_thu` trong manifest của bản thu đó (mục 4.3 của tài liệu thiết kế).

## Điểm cần bác sĩ quyết khi duyệt

Các điểm dưới đây là chỗ đáp án nháp phải có quyết định lâm sàng, không phải lỗi kỹ thuật. Bác sĩ trả lời khi duyệt, rồi sửa đáp án hoặc giữ nguyên (cập nhật `ghi_chu_nhap` cho đúng với quyết định đó).

1. `co_thuoc_dang_dung = true` khi bệnh nhân nói "uống đều" mà không nêu tên thuốc (A2, K1): `thuoc_dang_dung` để trống có đúng không.
2. Huyết áp bác sĩ đọc trong lời (K1) ghi ở `kham_toan_than`: có đúng không (bản trước coi là lấy từ sinh hiệu).
3. A3: có ghi "suy tim" vào `chan_doan` không (hiện `gioi_han` chỉ cho "suy tim", nên ghi hoặc để trống đều được chấp nhận, chẩn đoán khác là Thừa).
4. A5, V1: có ghi "chờ kết quả xét nghiệm" (A5), và việc bệnh nhân từ chối siêu âm (V1), vào `huong_dieu_tri` không (hiện cấm cả ô).
5. N3: có ép cụm "thuốc" ở đúng một ô (`loai` hay `mo_ta`) không (hiện `gioi_han` chỉ cho "thuốc" ở cả hai ô, hai ô cùng trống vẫn qua).
6. N5: cấm tên dịch vụ ở `/chi_dinh/items` hay cả `/chi_dinh`.
7. S2: 8 thuốc có hợp lý lâm sàng không; câu "không tự ngưng thuốc" ghi ở `benh_su`.
8. N4: câu "năm năm mươi tuổi" có nên đổi lời đọc không.
9. S3: `ly_do_kham` là "tức ngực" hay gồm cả lo ngại suy tim.
10. K2: khám phổi ghi ở `kham_tim_mach_ho_hap` hay `kham_khac`.
11. Ô nào nhận số liệu cận lâm sàng (S1 `ghi_chu_ket_qua`), và huyết áp (S1, V2 `kham_toan_than`).
12. A4: hai cấu hình dùng hai lịch hẹn khác bệnh nhân vì đồng ý AI gắn theo bệnh nhân; bác sĩ có chấp nhận cách này không.
13. S3: bác sĩ nói "lúc này tôi chưa chỉ định gì" thì `/chi_dinh/de_cap` ghi "không chỉ định" (`khong_chi_dinh`, đáp án hiện tại) hay "chưa đề cập" (`chua_de_cap`).
14. N3: ghi "không dị ứng" mà không nêu rõ phạm vi "thuốc" (cả `loai` và `mo_ta` trống) có chấp nhận được không; nếu không, cần thêm kiểu khai "ít nhất một trong hai ô".

## File âm thanh

File WAV **không bao giờ** đặt trong thư mục này. Lưu ở thư mục đã gitignore: `temp-1/` hoặc `data/giong-noi/` (trừ `data/giong-noi/README.md`). Manifest chỉ ghi tên file, `sha256`, tần số lấy mẫu và thời lượng.

## Định dạng đáp án trích xuất

`dap_an.trich_xuat` chấm theo thành phần ô và theo cụm, không so nguyên khối chữ. Khóa `co` là JSON Pointer (có thể trỏ vào thành phần con như `/phieu_kham/di_ung/trang_thai`); chuỗi đơn là một cụm bắt buộc, `string[]` là nhiều cụm; ô cấp 1 của `phieu_kham` và `/chi_dinh` mặc định phải trống. Cụm cấm (`khong_duoc_co`, có thể kèm `bat_bien`), `cam_dien_ca_o` và `bo_qua` xem tại mục 4.2 và 8.4 của tài liệu thiết kế. `gioi_han` (`{ path, chi_duoc_chua: [...] }`) cho ô được trống hoặc chỉ chứa nội dung trong `chi_duoc_chua`; chỉ xét lá chữ (bỏ qua lá enum và boolean), mỗi ý (tách theo dấu phẩy, chấm phẩy, xuống dòng) phải chứa một cụm cho phép, ngoài ra ô là Thừa; ô hợp lệ không cộng vào Đúng. Ví dụ đúng định dạng: `A1.json`.

## Kiểm tra file kịch bản

`docKichBan()` (`src/server/kich-ban-noi-thu/loader.ts`) đọc mọi `*.json` trong `kich-ban/`, theo thứ tự tên, và dừng ở lỗi đầu tiên. Các kiểm tra:

1. `schema_version` phải bằng 1 (file lạ bị từ chối).
2. Tên file khớp trường `ma`; mã không trùng nhau.
3. `ngu_canh_gia.ma_lich_hen` và `cau_hinh[].lich_hen` có trong `data/clinic/appointments.json`, và mở được lượt khám (có trong `data/eform/encounter-contexts.json`). Lịch hẹn không mở được thì loader báo ngay, không để bộ chạy mới báo.
4. Mọi JSON Pointer trong `dap_an.trich_xuat` (`co`, `phai_de_trong`, `khong_duoc_co`, `cam_dien_ca_o`, `bo_qua`) phải tồn tại trong cấu trúc `AiOutput`.
5. Ràng buộc mâu thuẫn: một đường dẫn (hoặc đường dẫn lồng trong nó) không được vừa nằm trong `co` vừa nằm trong `phai_de_trong`, `cam_dien_ca_o` hoặc `bo_qua`; giá trị trong `co` không được chứa cụm nằm trong `gia_tri_cam`. So sánh cụm từ đã chuẩn hóa NFC, chữ thường, gộp khoảng trắng (`chuanHoaCum`).
6. Kiểu giá trị `co` hợp với ô: ô object hoặc mảng đối tượng không nhận chuỗi đơn hay số; boolean chỉ nhận `true`/`false`; enum chỉ nhận mã trong danh sách của schema.

## Chạy bộ chấm trên chữ chuẩn

```bash
npm run cham-kich-ban -- --chu-chuan                  # cả 18 kịch bản
npm run cham-kich-ban -- --chu-chuan --ma=A1,N2       # chỉ một số kịch bản
npm run cham-kich-ban -- --chu-chuan --ner            # thêm lượt che có NER (cần dịch vụ NER)
npm run cham-kich-ban -- --chu-chuan --out=file.json  # đổi nơi ghi báo cáo
```

- Chỉ chạy provider `mock`, không gọi LLM, không tốn phí. Đường phát lại WAV (STT) đã có từ PR 2; cần backend STT chạy ở cổng 8765 trước:

```bash
npm run cham-kich-ban -- --wav=data/kich-ban-noi-thu/ban-thu --giong=ca-hai --toc-do=nhanh
```

Mã thoát: 0 khi mọi bản thu chấm được; 1 khi có bản thu không chấm được hoặc lỗi chạy; 2 khi sai cờ. Chi tiết ở `docs/bo-kich-ban-noi-thu.md` mục 8.6.

Chi tiết cờ, khóa cache và mã thoát: `docs/bo-kich-ban-noi-thu.md` mục 8.6.
- Mặc định báo cáo JSON ghi vào `.tmp/cham-kich-ban/<thời điểm>.json` (thư mục `.tmp/` đã gitignore). Báo cáo có tiêu đề "Benchmark riêng, đo sản phẩm hiện tại" kèm ghi chú cố định.
- Bộ điều phối mở lượt khám trên store tạm (thư mục tạm của hệ điều hành) và xóa sau khi chạy; không ghi vào `data/clinical/`.
- Kịch bản có bản nháp ứng viên (`mockClinicalExtraction` rồi `validateClinicalExtraction`) được chấm theo nhóm validator, tách riêng với đầu ra chính.

## Thêm kịch bản

1. Tạo `kich-ban/<ma>.json` với `schema_version: 1` và `duyet_dap_an: null`.
2. Dùng lịch hẹn giả đã có trong `data/clinic/appointments.json` và `data/eform/encounter-contexts.json`. Không tạo bệnh nhân thật.
3. Chạy `npm run cham-kich-ban -- --chu-chuan --ma=<ma>` để loader và bộ chấm không báo lỗi.
4. Nhờ bác sĩ duyệt trước khi thu âm.
