import "server-only";

/**
 * Tiện ích dùng chung cho bộ chấm STT (`cham-stt.ts`) và bộ chấm vai (`cham-vai.ts`): tách dòng theo nhãn người nói, chuẩn hóa và tách từ,
 * gióng từ (Levenshtein có truy vết).
 * Cách tách từ và khoảng cách chỉnh sửa tham khảo `scripts/eval-giong-noi.ts` (`tachTu`, `khoangCach`), viết lại ở đây vì server không import script.
 * Khác script: KHÔNG đổi số thành chữ và KHÔNG áp `suaChu`; chữ so sánh là chữ STT thô sau chuẩn hóa dấu câu và chữ hoa.
 */

/** Nhãn đầu dòng của ô nhập eForm: `BS: `, `BN: ` (đã gán vai) hoặc `Người nói N: ` (chưa gán, xem `nhanNguoiNoi` ở src/shared/clinical/vai-tro-nguoi-noi.ts). */
export type NhanDong = "BS" | "BN" | "nguoi_noi" | null;

export interface DongTach {
  nhan: NhanDong;
  /** Số N của nhãn `Người nói N`; null với các nhãn khác. */
  soNguoiNoi: number | null;
  noiDung: string;
}

const NHAN_VAI = /^\s*(BS|BN)\s*:\s*/u;
const NHAN_NGUOI_NOI = /^\s*Người nói (\d+)\s*:\s*/iu;

/** Tách chuỗi nhiều dòng thành các dòng có nhãn; bỏ dòng trống. Nhãn chỉ nhận ở ĐẦU dòng. */
export function tachDong(chu: string): DongTach[] {
  const ra: DongTach[] = [];
  for (const dong of chu.normalize("NFC").split(/\r?\n/u)) {
    if (!dong.trim()) continue;
    const v = NHAN_VAI.exec(dong);
    if (v) { ra.push({ nhan: v[1] === "BS" ? "BS" : "BN", soNguoiNoi: null, noiDung: dong.slice(v[0].length) }); continue; }
    const n = NHAN_NGUOI_NOI.exec(dong);
    if (n) { ra.push({ nhan: "nguoi_noi", soNguoiNoi: Number(n[1]), noiDung: dong.slice(n[0].length) }); continue; }
    ra.push({ nhan: null, soNguoiNoi: null, noiDung: dong });
  }
  return ra;
}

/**
 * Chuẩn hóa chữ để gióng: NFC, chữ thường theo `vi`, bỏ dấu câu, gộp khoảng trắng. Số thập phân ("2,5") giữ một token "2.5"; "/" và "%" giữ
 * (để "140/90" và "50%" là một token). KHÔNG đổi số chữ thành chữ số: lỗi nghe số ("tám mươi" thay "bảy mươi") phải hiện ra trong WER.
 */
export function chuanHoaChu(s: string): string {
  return s.normalize("NFC").toLocaleLowerCase("vi")
    .replace(/(\d)[.,](\d)/gu, "$1\u0001$2")
    .replace(/[^\p{L}\p{M}\p{N}\s/%\u0001]/gu, " ")
    .replace(/\u0001/gu, ".")
    .replace(/\s+/gu, " ").trim();
}

/** Tách từ theo khoảng trắng sau `chuanHoaChu` (chữ đã bỏ nhãn). */
export function tachTu(s: string): string[] {
  const c = chuanHoaChu(s);
  return c ? c.split(" ") : [];
}

export interface TuCoNhan {
  tu: string;
  /** Chỉ số dòng (đã bỏ dòng trống) trong chuỗi gốc. */
  dong: number;
  nhan: NhanDong;
  soNguoiNoi: number | null;
}

/** Từ của cả chuỗi, mỗi từ kèm nhãn dòng chứa nó; nhãn đầu dòng không thành từ. */
export function tachTuTheoDong(chu: string): TuCoNhan[] {
  const ra: TuCoNhan[] = [];
  tachDong(chu).forEach((d, dong) => {
    for (const tu of tachTu(d.noiDung)) ra.push({ tu, dong, nhan: d.nhan, soNguoiNoi: d.soNguoiNoi });
  });
  return ra;
}

/** Chữ bỏ nhãn đầu dòng (các dòng nối bằng "\n"), dùng cho so từ khóa và phủ định. */
export function boNhan(chu: string): string {
  return tachDong(chu).map(d => d.noiDung).join("\n");
}

export type LoaiGiong = "khop" | "thay" | "them" | "xoa";

/** Một bước gióng: `i` là chỉ số trong dãy chuẩn (null khi THÊM), `j` là chỉ số trong dãy STT (null khi XÓA). */
export interface CapGiong {
  loai: LoaiGiong;
  i: number | null;
  j: number | null;
}

/**
 * Gióng `chuan` với `stt` bằng Levenshtein (thay, thêm, xóa cùng giá 1) có truy vết. Hòa giá thì ưu tiên đi chéo (khớp/thay), rồi xóa, rồi thêm,
 * nên kết quả ổn định. "xoa" là từ chuẩn bị mất, "them" là từ STT thừa. Bộ nhớ O(n*m): đủ cho kịch bản vài trăm từ.
 */
export function giongTu(chuan: string[], stt: string[]): CapGiong[] {
  const n = chuan.length, m = stt.length, w = m + 1;
  const d = new Uint32Array((n + 1) * w);
  for (let i = 0; i <= n; i++) d[i * w] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      d[i * w + j] = Math.min(d[(i - 1) * w + j] + 1, d[i * w + j - 1] + 1, d[(i - 1) * w + j - 1] + (chuan[i - 1] === stt[j - 1] ? 0 : 1));
    }
  }
  const nguoc: CapGiong[] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const hien = d[i * w + j];
    if (i > 0 && j > 0 && hien === d[(i - 1) * w + j - 1] + (chuan[i - 1] === stt[j - 1] ? 0 : 1)) {
      nguoc.push({ loai: chuan[i - 1] === stt[j - 1] ? "khop" : "thay", i: i - 1, j: j - 1 }); i--; j--;
    } else if (i > 0 && hien === d[(i - 1) * w + j] + 1) {
      nguoc.push({ loai: "xoa", i: i - 1, j: null }); i--;
    } else {
      nguoc.push({ loai: "them", i: null, j: j - 1 }); j--;
    }
  }
  return nguoc.reverse();
}
