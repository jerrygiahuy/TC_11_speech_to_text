import type { DongChiDinh } from "@/shared/eform/dien-phieu";
import type { Truong } from "@/shared/eform/types";

/** Tên dễ hiểu của các trường có khối hiển thị trên tab Phiếu khám (khớp nhãn trên phiếu). */
const NHAN_TRUONG: Record<string, string> = {
  thuoc_dang_dung: "Thuốc hiện đang dùng",
  thoi_gian_kham: "Thời gian khám",
  noi_gioi_thieu: "Nơi giới thiệu",
  ly_do: "Lý do đến khám",
  tien_su_ban_than: "Tiền sử bản thân",
  tien_su_gia_dinh: "Tiền sử gia đình",
  di_ung: "Tiền sử dị ứng",
  di_ung_loai: "Loại dị ứng",
  di_ung_mo_ta: "Mô tả dị ứng",
  benh_su: "Bệnh sử",
  kham_toan_than: "Khám toàn thân",
  kham_chuyen_khoa: "Khám chuyên khoa",
  kham_tim_mach_ho_hap: "Khám tim mạch, hô hấp",
  kham_khac: "Khám các bộ phận khác",
  icd_ban_dau: "Chẩn đoán ban đầu (ICD10)",
  mo_ta_ban_dau: "Mô tả chẩn đoán ban đầu",
  ghi_chu_kq: "Các xét nghiệm, thăm dò chính",
  icd_ra_vien: "Chẩn đoán ra viện (ICD10)",
  mo_ta_ra_vien: "Mô tả chẩn đoán ra viện",
  icd_kem_theo: "Chẩn đoán kèm theo (ICD10)",
  da_xu_ly: "Đã xử lý (thuốc, chăm sóc)",
  huong_dieu_tri: "Hướng điều trị",
  loi_dan: "Lời dặn và theo dõi",
  hen_tai_kham: "Hẹn tái khám",
  ngay_tai_kham: "Ngày tái khám",
  tinh_trang_ra_vien: "Tình trạng người bệnh ra viện",
  xn_benh_tat: "Xác nhận bệnh tật",
  xn_bhxh: "Xác nhận nghỉ việc hưởng BHXH",
};

export type DichDen = { loai: "truong"; id: string } | { loai: "chi_dinh"; index: number };

export interface ChoCanXem {
  khoa: string;
  nhan: string;
  tab: "phieu" | "chi_dinh";
  tenTab: string;
  den: DichDen;
}

/** Trường chỉ hiện trên phiếu khi điều kiện đúng; không hiện thì bác sĩ không thấy nên không đếm. */
function dangHien(id: string, get: (id: string) => string): boolean {
  if (id === "ngay_tai_kham") return get("hen_tai_kham") === "Có";
  if (id === "di_ung_loai" || id === "di_ung_mo_ta") return get("di_ung") === "Có";
  return true;
}

/**
 * Danh sách chỗ AI chưa chắc mà bác sĩ thật sự thấy và sửa được: trường có khối trên phiếu, và dòng chỉ định.
 * Đơn thuốc không tính vì tab Đơn thuốc đang ẩn (kê đơn bằng quy trình riêng).
 */
export function lapDanhSachChoCanXem(fields: Record<string, Truong>, chiDinh: DongChiDinh[]): ChoCanXem[] {
  const get = (id: string) => fields[id]?.value ?? "";
  const truong = Object.entries(fields)
    .filter(([id, f]) => f.nguon === "xem" && id in NHAN_TRUONG && dangHien(id, get))
    .map(([id]): ChoCanXem => ({ khoa: `truong:${id}`, nhan: NHAN_TRUONG[id], tab: "phieu", tenTab: "Phiếu khám", den: { loai: "truong", id } }));
  const dong = chiDinh.flatMap((row, index): ChoCanXem[] =>
    row.nguon === "xem" ? [{ khoa: `chi_dinh:${index}`, nhan: row.ten || "Dịch vụ chưa có tên", tab: "chi_dinh", tenTab: "Chỉ định dịch vụ", den: { loai: "chi_dinh", index } }] : [],
  );
  return [...truong, ...dong];
}

export function demChoCanXem(fields: Record<string, Truong>, chiDinh: DongChiDinh[]): number {
  return lapDanhSachChoCanXem(fields, chiDinh).length;
}

export function anchorChiDinh(index: number): string {
  return `chi-dinh-dong-${index}`;
}
