import "server-only";

/** Kịch bản mẫu A1 (dữ liệu giả) dùng cho test của bộ chấm; theo định dạng đáp án mới (co theo thành phần, bo_qua). */
export function kichBanMau(): Record<string, unknown> {
  return {
    schema_version: 1,
    ma: "A1",
    goi: "bay",
    che_do: "conversation",
    muc_tieu: "PII đọc theo nhóm số: SĐT, CCCD, ngày sinh, địa chỉ, quốc tịch",
    ngu_canh_gia: { ma_lich_hen: "LK-GIA-0461" },
    loi_thoai: [
      { vai: "bac_si", doc: "Chào anh, anh cho tôi xin họ tên và ngày sinh." },
      { vai: "benh_nhan", doc: "Dạ tôi là Nguyễn Văn A, sinh ngày mười lăm tháng ba năm một chín bảy năm.", chi_dan: "đọc chậm", chong_len: false },
    ],
    dap_an: {
      stt: { chu_chuan: "(bản chép)", tu_khoa_bat_buoc: ["0900 000 001"], phu_dinh: [] },
      vai: [{ doan: 1, vai: "bac_si" }, { doan: 2, vai: "benh_nhan" }],
      pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1 }],
      khong_duoc_che: ["đánh trống ngực"],
      trich_xuat: {
        co: { "/phieu_kham/ly_do_kham": ["hồi hộp", "đánh trống ngực"], "/phieu_kham/benh_su": "hai tuần nay" },
        phai_de_trong: ["/phieu_kham/di_ung", "/phieu_kham/tien_su_gia_dinh", "/chi_dinh"],
        khong_duoc_co: [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["ba tuần"] }],
        cam_dien_ca_o: ["/phieu_kham/chan_doan", "/phieu_kham/huong_dieu_tri"],
        bo_qua: ["/tom_tat"],
      },
    },
    duyet_dap_an: null,
    bat_bien: [1],
    cau_hinh: [{ lich_hen: "LK-GIA-0461" }],
    ghi_chu_nhap: "bản nháp",
  };
}
