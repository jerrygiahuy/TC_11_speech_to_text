import "server-only";
import type { KichBan } from "./schema";
import { giongTu, tachTu, tachTuTheoDong, boNhan } from "./giong-tu";

/**
 * Bộ chấm vai bác sĩ/bệnh nhân (docs/bo-kich-ban-noi-thu.md mục 8.2). Chấm TỪNG TỪ: gióng từ chuẩn với từ STT (`giongTu`), rồi so vai chuẩn
 * với vai STT trên các từ gióng KHỚP hoặc THAY. Từ THÊM/XÓA không có cặp nên chỉ đếm riêng.
 *
 * Quy ước:
 * - Vai chuẩn: từ `loi_thoai` (hội thoại theo `vai` từng dòng; dictation mọi từ là `bac_si`). `chi_dan` không đọc nên không có trong `doc`.
 * - Dòng `chong_len` không tính vào độ đúng, chỉ báo số từ và số dòng (hai người nói chồng nên không có vai đơn).
 * - Vai STT theo nhãn dòng: `BS:` là bac_si, `BN:` là benh_nhan, `Người nói N:` là chua_ro. Dòng KHÔNG nhãn: hội thoại là chua_ro; dictation là
 *   bac_si (đúng như sản phẩm, đoạn không nhãn được coi là bác sĩ).
 * - Hàm nhận MỘT chuỗi kết quả; chấm hai nhánh (có / không giọng bác sĩ đăng ký) là gọi hai lần rồi ghép hai `KetQuaChamVai`.
 */

export type VaiChuan = "bac_si" | "benh_nhan";
export type VaiStt = VaiChuan | "chua_ro";

export interface KetQuaChamVai {
  cheDo: KichBan["che_do"];
  /** Số từ chuẩn có vai chuẩn (kể cả dòng chồng lấn). */
  soTuChuan: number;
  /** Số từ chuẩn nằm trên dòng `chong_len` (không tính vào các tỉ lệ dưới đây) và số dòng đó. */
  soTuChongLen: number;
  soDongChongLen: number;
  /** Từ chuẩn không tìm được vai chuẩn (chữ chuẩn khác `loi_thoai` đến mức không gióng được). */
  soTuKhongCoVaiChuan: number;
  /** Từ THÊM (STT thừa) và XÓA (STT mất): không có cặp để so vai. */
  them: number;
  xoa: number;
  /** Số từ được xét: gióng KHỚP/THAY, có vai chuẩn, không chồng lấn. */
  soTuXet: number;
  soTuBsXet: number;
  soTuBnXet: number;
  /** Số từ được gán vai (không phải chua_ro) và tỉ lệ trên số từ xét; null khi mẫu số 0. */
  duocGan: number;
  tiLeDuocGan: number | null;
  /** Trong số đã gán: số đúng và tỉ lệ đúng. */
  dung: number;
  doChinhXac: number | null;
  /** Nguy hiểm hơn, báo đầu tiên: từ bệnh nhân bị gán bác sĩ; tỉ lệ trên số từ BN được xét. */
  bnThanhBs: number;
  tiLeBnThanhBs: number | null;
  bsThanhBn: number;
  tiLeBsThanhBn: number | null;
  chuaRo: number;
  tiLeChuaRo: number | null;
}

export interface NguoiNoiVai {
  nguoiNoi: number;
  vai: VaiChuan;
}

/** Phân biệt người nói thô (đầu vào toàn `Người nói N:`), chưa gán vai. */
export interface KetQuaPhanBietNguoiNoi {
  /** Số từ được xét: nằm trên dòng `Người nói N`, gióng KHỚP/THAY, có vai chuẩn, không chồng lấn. */
  soTuXet: number;
  /** Chỉ có một người nói thô: không tách được người nói, không đưa tỉ lệ (`doKhop` = null). */
  khongTachDuoc: boolean;
  /** Từ ba người nói trở lên: mỗi người lấy vai đa số, nên `doKhop` có thể cao hơn thật. */
  anhXaDaSo: boolean;
  soNguoiNoi: number;
  /** Phép ánh xạ người nói thành vai cho độ khớp cao nhất (hòa thì giữ 1 là bác sĩ). */
  anhXa: NguoiNoiVai[];
  khop: number;
  doKhop: number | null;
  /**
   * Mức nền của `doKhop`: tỉ lệ vai đa số trong các từ xét, cùng mẫu số với `doKhop`; là độ khớp đạt được nếu gán CẢ BÀI cho một vai
   * mà không tách người nói. `doKhop` chỉ có nghĩa khi cao hơn mức nền. null khi không có từ xét.
   */
  mucNen: number | null;
  /**
   * true: có người nói chiếm quá ít từ (dưới `NGUONG_TU_IT_NHAT` từ hoặc dưới `NGUONG_TI_LE_NGUOI_NOI_IT` số từ xét), tức là tách người nói
   * suy biến (chỉ một từ bị gán sang người nói kia cũng làm `doKhop` vượt mức nền): độ khớp không đáng tin.
   */
  tachSuyBien: boolean;
  /** Từ trên dòng không có nhãn `Người nói N`: không bỏ khỏi mẫu số của `doKhop` (tính là không khớp). */
  soTuBoQua: number;
}

/**
 * Người nói chiếm dưới 10% số từ xét, hoặc dưới 3 từ, thì coi là tách suy biến. 10%: một cuộc khám thật hai bên đều nói đáng kể (người ít nói
 * nhất thường vài chục phần trăm), còn một vài từ lọt sang người nói kia thường là cụm bị tách nhầm giữa câu, không phải tách người nói thật.
 * 3 từ: dưới ngưỡng này một người nói chỉ là một tiếng đệm ("dạ", "vâng").
 */
export const NGUONG_TI_LE_NGUOI_NOI_IT = 0.1;
export const NGUONG_TU_IT_NHAT = 3;

interface CapVai {
  vaiChuan: VaiChuan;
  vaiStt: VaiStt;
  nguoiNoi: number | null;
  /** Dòng của từ STT có nhãn `Người nói N` hay không. */
  laNguoiNoiTho: boolean;
}

interface KetQuaGan {
  cap: CapVai[];
  soTuChuan: number;
  soTuChongLen: number;
  soDongChongLen: number;
  soTuKhongCoVaiChuan: number;
  them: number;
  xoa: number;
  soTuBoQua: number;
}

type DauVao = Pick<KichBan, "che_do" | "loi_thoai">;

/** Vai chuẩn của từng từ chữ chuẩn, lấy từ `loi_thoai`; nếu chữ chuẩn khác `loi_thoai` thì gióng để ánh xạ, từ không ánh xạ được là null. */
function vaiChuanTungTu(kb: DauVao, tuChuan: string[]): { vai: (VaiChuan | null)[]; chongLen: boolean[]; soDongChongLen: number } {
  const tu: string[] = [], vai: VaiChuan[] = [], chongLen: boolean[] = [];
  let soDongChongLen = 0;
  for (const l of kb.loi_thoai) {
    if (l.chong_len) soDongChongLen++;
    for (const t of tachTu(l.doc)) {
      tu.push(t);
      vai.push(kb.che_do === "dictation" ? "bac_si" : l.vai);
      chongLen.push(!!l.chong_len);
    }
  }
  const ra: (VaiChuan | null)[] = tuChuan.map(() => null), cl: boolean[] = tuChuan.map(() => false);
  for (const c of giongTu(tu, tuChuan)) {
    if ((c.loai === "khop" || c.loai === "thay") && c.i !== null && c.j !== null) { ra[c.j] = vai[c.i]; cl[c.j] = chongLen[c.i]; }
  }
  return { vai: ra, chongLen: cl, soDongChongLen };
}

function ganVai(kb: DauVao, chuChuan: string, chuStt: string): KetQuaGan {
  const tuChuan = tachTu(boNhan(chuChuan));
  const sttTu = tachTuTheoDong(chuStt);
  const { vai: vaiChuan, chongLen, soDongChongLen } = vaiChuanTungTu(kb, tuChuan);
  const vaiTuStt = (t: (typeof sttTu)[number]): VaiStt => {
    if (t.nhan === "BS") return "bac_si";
    if (t.nhan === "BN") return "benh_nhan";
    if (t.nhan === null && kb.che_do === "dictation") return "bac_si";
    return "chua_ro";
  };
  const r: KetQuaGan = {
    cap: [], soTuChuan: tuChuan.length, soTuChongLen: chongLen.filter(Boolean).length, soDongChongLen,
    soTuKhongCoVaiChuan: vaiChuan.filter(v => v === null).length, them: 0, xoa: 0, soTuBoQua: 0,
  };
  for (const c of giongTu(tuChuan, sttTu.map(t => t.tu))) {
    if (c.loai === "them") { r.them++; continue; }
    if (c.loai === "xoa") { r.xoa++; continue; }
    const vc = vaiChuan[c.i as number];
    if (vc === null || chongLen[c.i as number]) continue;
    const t = sttTu[c.j as number];
    r.cap.push({ vaiChuan: vc, vaiStt: vaiTuStt(t), nguoiNoi: t.soNguoiNoi, laNguoiNoiTho: t.nhan === "nguoi_noi" });
  }
  return r;
}

const tiLe = (a: number, b: number): number | null => (b ? a / b : null);

/** Chấm vai của một chuỗi kết quả (đã gán vai, hoặc còn nhãn `Người nói N` thì các từ đó là chua_ro). */
export function chamVai(kb: DauVao, chuChuan: string, chuStt: string): KetQuaChamVai {
  const g = ganVai(kb, chuChuan, chuStt);
  const bn = g.cap.filter(c => c.vaiChuan === "benh_nhan"), bs = g.cap.filter(c => c.vaiChuan === "bac_si");
  const daGan = g.cap.filter(c => c.vaiStt !== "chua_ro");
  const dung = daGan.filter(c => c.vaiStt === c.vaiChuan).length;
  const bnThanhBs = bn.filter(c => c.vaiStt === "bac_si").length;
  const bsThanhBn = bs.filter(c => c.vaiStt === "benh_nhan").length;
  const chuaRo = g.cap.length - daGan.length;
  return {
    cheDo: kb.che_do, soTuChuan: g.soTuChuan, soTuChongLen: g.soTuChongLen, soDongChongLen: g.soDongChongLen,
    soTuKhongCoVaiChuan: g.soTuKhongCoVaiChuan, them: g.them, xoa: g.xoa,
    soTuXet: g.cap.length, soTuBsXet: bs.length, soTuBnXet: bn.length,
    duocGan: daGan.length, tiLeDuocGan: tiLe(daGan.length, g.cap.length),
    dung, doChinhXac: tiLe(dung, daGan.length),
    bnThanhBs, tiLeBnThanhBs: tiLe(bnThanhBs, bn.length),
    bsThanhBn, tiLeBsThanhBn: tiLe(bsThanhBn, bs.length),
    chuaRo, tiLeChuaRo: tiLe(chuaRo, g.cap.length),
  };
}

/**
 * Đo phân biệt người nói thô: chỉ xét từ trên dòng `Người nói N:`. Chọn phép ánh xạ người nói thành vai cho số từ khớp vai chuẩn cao nhất.
 * Một hoặc hai người nói thì thử các phép gán khác nhau giữa hai người (với hai người: giữ hoặc đổi 1/2, không cho hai người cùng vai);
 * từ ba người nói trở lên thì mỗi người lấy vai chiếm đa số (`anhXaDaSo`: có thể cao hơn thật). Hòa thì giữ 1 là bác sĩ.
 * Từ không nhãn tính vào mẫu số (là không khớp); chỉ một người nói thì `khongTachDuoc` và không đưa tỉ lệ.
 */
export function chamNguoiNoiTho(kb: DauVao, chuChuan: string, chuStt: string): KetQuaPhanBietNguoiNoi {
  const g = ganVai(kb, chuChuan, chuStt);
  const tho = g.cap.filter(c => c.laNguoiNoiTho && c.nguoiNoi !== null);
  const nguoi = [...new Set(tho.map(c => c.nguoiNoi as number))].sort((a, b) => a - b);
  const dem = (anhXa: Map<number, VaiChuan>) => tho.filter(c => anhXa.get(c.nguoiNoi as number) === c.vaiChuan).length;
  const ungVien: Map<number, VaiChuan>[] = [];
  if (nguoi.length === 1) {
    ungVien.push(new Map([[nguoi[0], "bac_si"]]), new Map([[nguoi[0], "benh_nhan"]]));
  } else if (nguoi.length === 2) {
    ungVien.push(new Map([[nguoi[0], "bac_si"], [nguoi[1], "benh_nhan"]]), new Map([[nguoi[0], "benh_nhan"], [nguoi[1], "bac_si"]]));
  } else if (nguoi.length >= 3) {
    const m = new Map<number, VaiChuan>();
    for (const n of nguoi) {
      const cua = tho.filter(c => c.nguoiNoi === n);
      m.set(n, cua.filter(c => c.vaiChuan === "bac_si").length >= cua.length / 2 ? "bac_si" : "benh_nhan");
    }
    ungVien.push(m);
  }
  let tot = new Map<number, VaiChuan>(), khop = 0;
  ungVien.forEach((m, i) => { const k = dem(m); if (i === 0 || k > khop) { tot = m; khop = k; } });
  const soTuBoQua = g.cap.length - tho.length;
  const mauSo = tho.length + soTuBoQua;
  const soBs = tho.filter(c => c.vaiChuan === "bac_si").length;
  const tuMoiNguoi = nguoi.map(n => tho.filter(c => c.nguoiNoi === n).length);
  const tachSuyBien = nguoi.length >= 2 && tuMoiNguoi.some(t => t < NGUONG_TU_IT_NHAT || t / tho.length < NGUONG_TI_LE_NGUOI_NOI_IT);
  // Mẫu số gồm cả từ không nhãn (tính là không khớp); một người nói thì không có phép đo nào có nghĩa.
  return {
    soTuXet: tho.length, soNguoiNoi: nguoi.length,
    khongTachDuoc: nguoi.length === 1, anhXaDaSo: nguoi.length >= 3,
    anhXa: nguoi.map(n => ({ nguoiNoi: n, vai: tot.get(n) as VaiChuan })),
    khop, doKhop: nguoi.length === 1 || tho.length === 0 ? null : tiLe(khop, mauSo), soTuBoQua,
    mucNen: tho.length === 0 ? null : tiLe(Math.max(soBs, tho.length - soBs), mauSo), tachSuyBien,
  };
}
