import type { ApprovalScope } from "@/shared/clinical/approvals";
import { chiDinhChuaCoDichVu } from "@/shared/clinical/schema";
import type { Encounter } from "@/shared/clinical/types";

/**
 * Bản kiểm tra nhẹ phía trình duyệt, phản chiếu các điều kiện server trả 422 khi duyệt, để hộp kết thúc lượt khám
 * báo trước "Còn thiếu". Server vẫn là nơi quyết định; nếu server từ chối thì lỗi của server vẫn hiện trong hộp.
 */
function thieuChanDoan(record: Encounter, ravien: boolean): string[] {
  const dong = record.chan_doan.filter((item) => (item.noi_dung.giai_doan === "ra_vien") === ravien && !["loai_tru", "phu_dinh"].includes(item.noi_dung.muc_do_khang_dinh ?? ""));
  if (!ravien && dong.length === 0) return ["Chẩn đoán (giai đoạn và mã ICD)"];
  const chuaXong = dong.some((item) => !item.noi_dung.mo_ta?.trim() || item.noi_dung.giai_doan === "chua_ro" || !item.icd.code?.trim());
  return chuaXong ? [ravien ? "Giai đoạn và mã ICD của chẩn đoán ra viện" : "Giai đoạn và mã ICD của chẩn đoán"] : [];
}

export function thieuKhiDuyet(record: Encounter, scopes: ApprovalScope[]): string[] {
  const thieu: string[] = [];
  if (chiDinhChuaCoDichVu(record.chi_dinh)) thieu.push("Dịch vụ chỉ định (hoặc xác nhận không chỉ định)");
  for (const scope of scopes) {
    if (scope === "initial_note") {
      if (!record.phieu_kham.ly_do_kham?.trim()) thieu.push("Lý do đến khám");
      if (!record.phieu_kham.benh_su?.trim()) thieu.push("Bệnh sử");
      thieu.push(...thieuChanDoan(record, false));
      if (record.chi_dinh.de_cap === "chua_de_cap") thieu.push("Xác nhận có hoặc không chỉ định dịch vụ");
    } else if (scope === "conclusion") thieu.push(...thieuChanDoan(record, true));
    else if (scope === "summary") {
      if (!record.tom_tat?.trim()) thieu.push("Tóm tắt buổi khám");
    }
  }
  return [...new Set(thieu)];
}
