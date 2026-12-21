# Trích bản chụp nguồn ICD-10 (phụ lục Thông tư 06/2026/TT-BYT) cho danh sách bệnh tim mạch tham khảo,
# và kiểm mã/tên trong tài liệu Markdown so với bản trích. Chỉ dùng thư viện chuẩn của Python.
#
# Trích:  python3 scripts/trich-icd10-tt06.py trich "<phu-luc.xlsx>" docs/tim_mach/icd10-tt06-trich.json
# Kiểm:   python3 scripts/trich-icd10-tt06.py kiem docs/tim_mach/icd10-tt06-trich.json docs/tim_mach/danh-sach-benh-tim-mach.md
#
# File Excel phụ lục không đưa lên git. Bản trích giữ nguyên văn dữ liệu nguồn kèm số dòng Excel và mã băm.
import hashlib
import json
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from datetime import date

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"

# Phạm vi trích: toàn bộ chương IX (I00-I99) và các nhóm 3 ký tự ngoài chương IX mà danh sách dùng.
CHUONG_DAY_DU = {"IX"}
NHOM_THEM = [
    "E11", "E66", "E78", "M31", "N18", "Q21", "Q23", "Q25",
    "R00", "R01", "R03", "R06", "R07", "R55", "R60", "R94",
    "T82", "Z01", "Z45", "Z72", "Z82", "Z92", "Z95",
]

NGUON = {
    "van_ban": "Thông tư 06/2026/TT-BYT quy định về mã hóa bệnh tật, nguyên nhân tử vong theo ICD-10",
    "ngay_ban_hanh": "2026-04-02",
    "ngay_hieu_luc": "2026-07-01",
    "phu_luc": "Danh mục mã bệnh theo phân loại quốc tế bệnh tật, nguyên nhân tử vong theo ICD-10",
    "noi_lay_tep": "https://luatvietnam.vn/y-te/thong-tu-06-2026-tt-byt-quy-dinh-ma-hoa-benh-tat-nguyen-nhan-tu-vong-theo-icd-10-430742-d1.html",
    "ban_van_ban_chinh_thuc": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/06-byt.pdf",
    "trang_tra_cuu_chinh_thuc": "https://icd.kcb.vn/",
    "ten_tep_goc": "danh-muc-ma-benh-tat-excel_0304105519.xlsx (tệp đính kèm trên trang LuatVietnam)",
    "trang_thai_xac_thuc": "chua_xac_thuc",
    "ghi_chu": [
        "Tệp Excel lấy từ trang LuatVietnam, chưa đối chiếu với phụ lục công bố chính thức.",
        "Ô A2 của tệp còn để trống số và ngày thông tư (xem trường 'o_a2').",
        "Mã băm chỉ chứng minh tệp nguồn không đổi giữa các lần trích, không chứng minh tệp là bản chính thức.",
    ],
}

# Mọi cột script đọc: chỉ số (0-based) và tiêu đề đúng nguyên văn phụ lục. Trước khi trích, script kiểm
# cả dòng tiêu đề lẫn dòng đánh số 1-29 cho từng cột này, để không trích nhầm cột nếu phụ lục đổi bố cục.
COT = {
    "stt": (0, "STT"),
    "chuong": (1, "STT CHƯƠNG"),
    "ten_chuong": (4, "TÊN CHƯƠNG"),
    "ma_khoi": (5, "MÃ KHỐI"),
    "ten_khoi": (7, "TÊN KHỐI"),
    "nhom_3": (14, "MÃ NHÓM BỆNH 3 KÝ TỰ"),
    "ten_nhom_3": (16, "TÊN NHÓM BỆNH 3 KÝ TỰ"),
    "ma": (17, "MÃ BỆNH"),
    "ma_khong_dau": (18, "MÃ BỆNH KHÔNG DẤU"),
    "ten_en": (19, "DISEASE NAME WHO 2019 (ENGLISH)"),
    "huong_dan_en": (20, "ADDITIONAL CODING GUIDANCE WHO 2019 (ENGLISH)"),
    "ten_vi": (21, "TÊN BỆNH"),
    "huong_dan_vi": (22, "HƯỚNG DẪN MÃ HÓA BỔ SUNG CỦA WHO 2019"),
    "co_24": (23, "MÃ KHÔNG ĐƯỢC DÙNG LÀ BỆNH CHÍNH"),
    "co_25": (24, "MÃ KHÔNG KHUYẾN KHÍCH DÙNG LÀ BỆNH CHÍNH"),
    "co_26": (25, "MÃ KHÔNG ĐƯỢC SỬ DỤNG VÌ CÓ MÃ 4 HOẶC 5 KÝ TỰ CỤ THỂ HƠN"),
    "co_27": (26, "CHỈ SỬ DỤNG MÃ HÓA NGUYÊN NHÂN TỬ VONG"),
    "co_28": (27, "CÁC MÃ BỆNH CHỈ CÓ HOẶC CHỦ YẾU CÓ Ở NỮ GIỚI"),
    "co_29": (28, "CÁC MÃ BỆNH CHỈ CÓ HOẶC CHỦ YẾU CÓ Ở NAM GIỚI"),
}


def chuan_tieu_de(s):
    return " ".join(unicodedata.normalize("NFC", s or "").split()).upper()


def kiem_bo_cuc(dong):
    """Dừng nếu dòng tiêu đề hoặc dòng đánh số 1-29 không khớp từng cột script đọc."""
    vi_tri = next((k for k, (so, r) in enumerate(dong) if chuan_tieu_de(r[0]) == "STT"), None)
    if vi_tri is None or vi_tri + 1 >= len(dong):
        sys.exit("Không tìm thấy dòng tiêu đề 'STT' và dòng đánh số cột ngay sau đó. Dừng để tránh trích sai cột.")
    tieu_de, danh_so = dong[vi_tri][1], dong[vi_tri + 1][1]
    sai = []
    for khoa, (i, mong_doi) in COT.items():
        if chuan_tieu_de(tieu_de[i]) != chuan_tieu_de(mong_doi):
            sai.append(f"cột {i + 1} ({khoa}): tiêu đề mong đợi '{mong_doi}', thấy '{sach(tieu_de[i])}'")
        if sach(danh_so[i]) != str(i + 1):
            sai.append(f"cột {i + 1} ({khoa}): dòng đánh số mong đợi '{i + 1}', thấy '{sach(danh_so[i])}'")
    if sai:
        sys.exit("Bố cục phụ lục khác mong đợi, dừng để tránh trích sai cột:\n- " + "\n- ".join(sai))
    return dong[vi_tri + 1][0]


def chi_so_cot(ref):
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def doc_xlsx(duong_dan):
    """Trả về danh sách (số dòng Excel, list giá trị) của sheet đầu tiên."""
    z = zipfile.ZipFile(duong_dan)
    chuoi = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall(NS + "si"):
            chuoi.append("".join(t.text or "" for t in si.iter(NS + "t")))
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    sheet = wb.find(NS + "sheets")[0]
    dich = rels[sheet.get(NS_R)].lstrip("/")
    dich = dich if dich.startswith("xl/") else "xl/" + dich
    ket_qua = []
    for row in ET.fromstring(z.read(dich)).iter(NS + "row"):
        gia_tri = {}
        for c in row.findall(NS + "c"):
            kieu, v = c.get("t"), c.find(NS + "v")
            if kieu == "inlineStr":
                txt = "".join(x.text or "" for x in c.iter(NS + "t"))
            elif v is None:
                continue
            elif kieu == "s":
                txt = chuoi[int(v.text)]
            else:
                txt = v.text
            gia_tri[chi_so_cot(c.get("r"))] = txt
        if gia_tri:
            ket_qua.append((int(row.get("r")), [gia_tri.get(i, "") for i in range(max(max(gia_tri) + 1, 29))]))
    return sheet.get("name"), ket_qua


def sach(s):
    return (s or "").strip()


def trich(xlsx, dau_ra):
    with open(xlsx, "rb") as f:
        sha = hashlib.sha256(f.read()).hexdigest()
    ten_sheet, dong = doc_xlsx(xlsx)
    dong_danh_so = kiem_bo_cuc(dong)
    o_a2 = next((sach(r[0]) for so, r in dong if so == 2), "")
    nhom_them = set(NHOM_THEM)
    ma = []
    tong = 0

    def o(r, khoa):
        return sach(r[COT[khoa][0]])

    for so, r in dong:
        if so <= dong_danh_so or not re.match(r"^\d+$", o(r, "stt")) or not o(r, "ma"):
            continue
        tong += 1
        if o(r, "chuong") not in CHUONG_DAY_DU and o(r, "nhom_3") not in nhom_them:
            continue
        ma.append({
            "dong_excel": so,
            "ma": o(r, "ma"),
            "ma_khong_dau": o(r, "ma_khong_dau"),
            "nhom_3": o(r, "nhom_3"),
            "ten_nhom_3": o(r, "ten_nhom_3"),
            "chuong": o(r, "chuong"),
            "ma_khoi": o(r, "ma_khoi"),
            "ten_khoi": o(r, "ten_khoi"),
            "ten_vi": o(r, "ten_vi"),
            "ten_en": o(r, "ten_en"),
            "huong_dan_vi": o(r, "huong_dan_vi"),
            "huong_dan_en": o(r, "huong_dan_en"),
            "co": {
                "khong_duoc_dung_benh_chinh": bool(o(r, "co_24")),
                "khong_khuyen_khich_benh_chinh": bool(o(r, "co_25")),
                "co_ma_cu_the_hon": bool(o(r, "co_26")),
                "chi_ma_hoa_nguyen_nhan_tu_vong": bool(o(r, "co_27")),
                "chu_yeu_nu": bool(o(r, "co_28")),
                "chu_yeu_nam": bool(o(r, "co_29")),
            },
        })
    ket_qua = {
        "nguon": {**NGUON, "sha256": sha, "sheet": ten_sheet, "o_a2": o_a2,
                  "so_ma_trong_tep": tong, "ngay_trich": date.today().isoformat()},
        "pham_vi": {"chuong_day_du": sorted(CHUONG_DAY_DU), "nhom_3_ky_tu_them": NHOM_THEM, "so_ma_trich": len(ma)},
        "giai_thich_co": {
            "khong_duoc_dung_benh_chinh": "Cột 24 phụ lục: mã không được dùng là bệnh chính",
            "khong_khuyen_khich_benh_chinh": "Cột 25: mã không khuyến khích dùng là bệnh chính",
            "co_ma_cu_the_hon": "Cột 26: mã không được sử dụng vì có mã 4 hoặc 5 ký tự cụ thể hơn",
            "chi_ma_hoa_nguyen_nhan_tu_vong": "Cột 27: chỉ sử dụng mã hóa nguyên nhân tử vong",
            "chu_yeu_nu": "Cột 28: mã chỉ có hoặc chủ yếu có ở nữ giới",
            "chu_yeu_nam": "Cột 29: mã chỉ có hoặc chủ yếu có ở nam giới",
        },
        "ma": ma,
    }
    with open(dau_ra, "w", encoding="utf-8", newline="\n") as f:
        json.dump(ket_qua, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Đã trích {len(ma)} mã / {tong} mã trong tệp -> {dau_ra}")


# Quy ước viết mã trong tài liệu (chỉ mã đặt trong dấu ` mới được kiểm; mã viết trơn như I13 hay Q87.4 không được kiểm):
#   - Dòng mã được chọn:  `I48.0` · Tên chính thức[ — ghi chú]   -> kiểm tồn tại, tên nguyên văn, cờ cột 26
#   - Tên nhắc trong câu: `I25.8` (Tên chính thức)                -> kiểm tồn tại, tên nguyên văn
#   - Mã nhắc trong câu:  `I21`                                    -> kiểm tồn tại
# Mã có thể kèm ký hiệu † hoặc * như trong nguồn (ví dụ `E11.2†`); ký hiệu phải viết đúng như nguồn.
MA = r"[A-Z]\d\d(?:\.\d{1,2})?[†*]?"
DONG_MA = re.compile(r"`(" + MA + r")` · (.+?)(?:\s+—\s|$)")
TEN_TRONG_CAU = re.compile(r"`(" + MA + r")` \(")
MA_TRONG_CHU = re.compile(r"`(" + MA + r")`")


def kiem(json_path, md_path):
    with open(json_path, encoding="utf-8") as f:
        bang = {m["ma"]: m for m in json.load(f)["ma"]}
    bo_ky_hieu = {re.sub(r"[†*]$", "", k): k for k in bang}
    loi, canh_bao = [], []
    dem = {"dong_ma": 0, "ten_trong_cau": 0, "ma_trong_chu": 0}

    def tim(ma, so):
        if ma in bang:
            return bang[ma]
        if ma in bo_ky_hieu:
            loi.append(f"dòng {so}: mã {ma} thiếu ký hiệu, nguồn ghi '{bo_ky_hieu[ma]}'")
        else:
            loi.append(f"dòng {so}: mã {ma} không có trong bản trích")
        return None

    with open(md_path, encoding="utf-8") as f:
        for so, dong in enumerate(f, 1):
            for m in DONG_MA.finditer(dong):
                dem["dong_ma"] += 1
                ma, ten = m.group(1), m.group(2).strip()
                ban_ghi = tim(ma, so)
                if not ban_ghi:
                    continue
                if ten != ban_ghi["ten_vi"]:
                    loi.append(f"dòng {so}: tên {ma} khác nguồn. Tài liệu: '{ten}' / Nguồn: '{ban_ghi['ten_vi']}'")
                co = ban_ghi["co"]
                if co["co_ma_cu_the_hon"]:
                    loi.append(f"dòng {so}: {ma} có cờ cột 26 (có mã cụ thể hơn), không được liệt kê là mã chọn")
                if co["khong_duoc_dung_benh_chinh"]:
                    canh_bao.append(f"dòng {so}: {ma} có cờ cột 24 (không được dùng là bệnh chính)")
                if co["khong_khuyen_khich_benh_chinh"]:
                    canh_bao.append(f"dòng {so}: {ma} có cờ cột 25 (không khuyến khích dùng là bệnh chính)")
            for m in TEN_TRONG_CAU.finditer(dong):
                dem["ten_trong_cau"] += 1
                ban_ghi = tim(m.group(1), so)
                if ban_ghi and not dong[m.end():].startswith(ban_ghi["ten_vi"] + ")"):
                    loi.append(f"dòng {so}: tên {m.group(1)} trong ngoặc khác nguồn. Nguồn: '{ban_ghi['ten_vi']}'")
            for ma in MA_TRONG_CHU.findall(dong):
                dem["ma_trong_chu"] += 1
                tim(ma, so)
    print(f"Đã kiểm {md_path}: {dem['dong_ma']} dòng mã được chọn, {dem['ten_trong_cau']} tên nhắc trong câu, "
          f"{dem['ma_trong_chu']} lượt mã trong dấu ` (gồm cả hai loại trên).")
    if dem["dong_ma"] == 0:
        loi.append("không có dòng mã nào theo dạng `MÃ` · Tên, nên chưa kiểm được gì")
    for c in canh_bao:
        print("Lưu ý:", c)
    for l in loi:
        print("LỖI:", l)
    if loi:
        sys.exit(1)
    print("Không có lỗi trong phạm vi đã kiểm: mọi mã trong dấu ` có trong bản trích; tên ở dòng mã và tên trong ngoặc "
          "trùng nguyên văn nguồn; không dòng mã được chọn nào mang cờ cột 26. Mã viết trơn không được kiểm.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 4 or sys.argv[1] not in ("trich", "kiem"):
        sys.exit(__doc__ or "Dùng: trich <xlsx> <out.json> | kiem <json> <md>")
    (trich if sys.argv[1] == "trich" else kiem)(sys.argv[2], sys.argv[3])
