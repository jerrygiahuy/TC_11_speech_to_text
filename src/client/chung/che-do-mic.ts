import type { AsrTrangThai } from "@/shared/api";

export type CheDoMic = { mode: "zipformer" } | { mode: "blocked"; note: string };

export const GHI_CHU_CHINH_SACH = "Chính sách dữ liệu y tế chỉ cho phép nhận dạng trên máy. Đặt ASR_PROVIDER=zipformer hoặc gõ tay.";
export const GHI_CHU_LOI_KIEM_TRA = "Không kiểm tra được nhận dạng trên máy. Hãy thử lại hoặc gõ tay.";

/**
 * Quyết định hiện micro theo chính sách provider, không theo `sanSang`/`thieu` của /api/asr:
 * `sanSang` kiểm file model của đường nhận dạng chạy trong Node, mà micro eForm luôn đi `DenoisedMic`
 * qua backend Python (/api/stt). Backend thiếu thì `DenoisedMic` tự báo lỗi khi bấm micro.
 * Truyền `null` khi gọi /api/asr lỗi.
 */
export function cheDoMic(trangThai: AsrTrangThai | null): CheDoMic {
  if (!trangThai) return { mode: "blocked", note: GHI_CHU_LOI_KIEM_TRA };
  if (trangThai.provider === "zipformer") return { mode: "zipformer" };
  return { mode: "blocked", note: GHI_CHU_CHINH_SACH };
}

/**
 * Xử lý phản hồi /api/asr: chỉ hiện micro khi HTTP ok VÀ JSON là object có `provider === "zipformer"`.
 * Phản hồi lỗi (403/500) dù kèm JSON hợp lệ vẫn bị chặn; JSON sai dạng coi là lỗi kiểm tra.
 */
export function cheDoMicTuPhanHoi(ok: boolean, duLieu: unknown): CheDoMic {
  if (!ok) return { mode: "blocked", note: GHI_CHU_LOI_KIEM_TRA };
  if (typeof duLieu !== "object" || duLieu === null || Array.isArray(duLieu)) {
    return { mode: "blocked", note: GHI_CHU_LOI_KIEM_TRA };
  }
  const provider = (duLieu as Record<string, unknown>).provider;
  if (provider === "zipformer") return { mode: "zipformer" };
  if (typeof provider === "string") return { mode: "blocked", note: GHI_CHU_CHINH_SACH };
  return { mode: "blocked", note: GHI_CHU_LOI_KIEM_TRA };
}
