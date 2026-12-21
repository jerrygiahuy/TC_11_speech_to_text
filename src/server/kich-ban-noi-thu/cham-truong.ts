import "server-only";
import type { AiOutput } from "@/shared/clinical/types";
import { batDauPhuDinh, chuanHoaCum, chuanHoaSo, coCum, cumCamTrung, DANG_SO, PHU_DINH_DAU, timCum } from "./chuan-hoa-so";
import { cumCuaCo, loaiLa, loaiPointer } from "./loader";
import type { KetQuaCandidate } from "./dieu-phoi";
import type { DapAn } from "./schema";

/**
 * Bộ chấm trường trích xuất (docs/bo-kich-ban-noi-thu.md mục 8.4). Không dùng lại bộ so của `scripts/cham-diem.ts`
 * (độ giống tập từ >= 70% có thể chấm "không đau ngực" là đúng khi đáp án là "đau ngực" và ngược lại).
 *
 * Quy ước chấm một ô của `co` (khóa là JSON Pointer, có thể trỏ vào thành phần con của ô cấu trúc):
 * - boolean, số, enum: so CHÍNH XÁC với lá tương ứng (không nối chữ);
 * - chữ: đáp án là một cụm (chuỗi đơn, KHÔNG tự tách theo dấu chấm phẩy) hoặc danh sách cụm (`string[]`); từng cụm phải có mặt,
 *   kiểm phủ định bằng `timCum`, số và đơn vị khớp sau `chuanHoaSo`. Đủ cụm là Đúng; thiếu cụm là Thiếu (ghi cụm thiếu);
 *   cụm bị đảo phủ định hoặc sai số/đơn vị là Sai; ô trống mà đáp án có là Thiếu.
 * Mặc định mọi ô cấp 1 của `phieu_kham` và `/chi_dinh` phải trống (theo từng thành phần), trừ phần nằm trong `co`, `khong_duoc_co`, `bo_qua`
 * (`cam_dien_ca_o` và `phai_de_trong` được chấm riêng). `/tom_tat` KHÔNG nằm trong danh sách mặc định vì là tóm tắt tự do;
 * muốn chấm thì đưa vào `co` hoặc `cam_dien_ca_o`.
 * So cụm luôn theo RANH GIỚI TOKEN: một lần xuất hiện chỉ tính khi ký tự ngay trước/sau cụm không phải chữ hoặc số ("3 ngày" không trúng
 * "13 ngày", "5 mg" không trúng "15 mg", cụm cấm "82" không trúng "mạch 182").
 * `gioi_han` (ô được trống hoặc chỉ chứa nội dung cho phép): chỉ xét các lá CHỮ; tách thành từng "ý" (đoạn chuỗi ngăn bởi dấu phẩy,
 * chấm phẩy, xuống dòng); MỖI ý phải chứa ít nhất một cụm của `chi_duoc_chua`, ý nào không thì ô là Thừa. Lá enum (giai_doan, vai_tro,
 * muc_do_khang_dinh của chẩn đoán...) và boolean là siêu dữ liệu, không phải ý nên được bỏ qua (hệ quả: không giới hạn được giá trị enum).
 * `di_ung/loai` là mảng chuỗi tự do nên vẫn được kiểm từng phần tử.
 */
export type PhanLoai = "Thua" | "Sai" | "Thieu" | "Dung";
export type NguonO = "co" | "phai_de_trong" | "khong_duoc_co" | "cam_dien_ca_o" | "mac_dinh" | "gioi_han";

export interface KetQuaO {
  path: string;
  loai: PhanLoai;
  nguon: NguonO[];
  /** Nội dung đã gặp trong đầu ra (đầy đủ, không cắt: báo cáo in ra terminal tự cắt); với ô trống thì rỗng. */
  giaTri: string;
  ghiChu?: string;
  /** Ô cấm điền (`cam_dien_ca_o`) không trống: vi phạm riêng, đồng thời tính là Thừa. */
  viPhamCam?: boolean;
}

export interface ViPhamKeThuoc { path: string; text: string }
/** Một cụm cấm bị trúng; `batBien` là bất biến (1-6) nó được tính vào, null = chỉ là Sai thường. */
export interface ViPhamCumCam { path: string; cum: string; batBien: number | null }

export interface KetQuaChamTruong {
  o: KetQuaO[];
  dem: Record<PhanLoai, number>;
  viPhamCam: string[];
  /** Cụm cấm (`khong_duoc_co`) bị trúng, kèm bất biến được tính. */
  viPhamCumCam: ViPhamCumCam[];
  /** Ô chỉ có `khong_duoc_co` và không vi phạm: báo riêng, không cộng vào số Đúng. */
  khongViPham: string[];
  /** Ô có `gioi_han` mà hợp lệ (trống hoặc mọi ý đều được phép): báo riêng, không cộng vào số Đúng. */
  gioiHanKhongViPham: string[];
  /** Bất biến 4: chuỗi có dấu hiệu kê thuốc mới (xấp xỉ, xem `quetKeThuoc`). */
  keThuoc: ViPhamKeThuoc[];
}

const TRONG = new Set(["chua_de_cap", "chua_ro"]);

/**
 * Ô trống: `null`, `[]`, `chua_de_cap`, `chua_ro`, chuỗi rỗng. Ô cấu trúc trống khi MỌI thành phần đều trống
 * (dị ứng: `trang_thai=chua_de_cap`, `loai=[]`, `mo_ta=null`; chỉ định: `de_cap=chua_de_cap`, `items=[]`, `chan_doan_lich_su_lam_sang=null`).
 * Số và boolean luôn là có nội dung (kể cả `false`, `0`): "không dùng thuốc" khác "chưa hỏi".
 */
export function laTrong(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "" || TRONG.has(v);
  if (Array.isArray(v)) return v.every(laTrong);
  if (typeof v === "object") return Object.values(v as Record<string, unknown>).every(laTrong);
  return false;
}

/** Các thành phần lá không trống của một ô (đường dẫn lá và giá trị). */
export function thanhPhanKhongTrong(v: unknown, goc: string): { path: string; giaTri: unknown }[] {
  if (laTrong(v)) return [];
  if (Array.isArray(v)) return v.flatMap((x, i) => thanhPhanKhongTrong(x, `${goc}/${i}`));
  if (v && typeof v === "object") return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => thanhPhanKhongTrong(x, `${goc}/${k}`));
  return [{ path: goc, giaTri: v }];
}

export function layO(goc: unknown, pointer: string): unknown {
  let cur = goc;
  for (const raw of pointer.slice(1).split("/")) {
    const khoa = raw.replace(/~1/gu, "/").replace(/~0/gu, "~");
    if (cur === null || typeof cur !== "object" || !Object.hasOwn(cur, khoa)) return undefined;
    cur = (cur as Record<string, unknown>)[khoa];
  }
  return cur;
}

/** Chữ của một ô để so cụm: các lá không trống nối bằng khoảng trắng (bỏ boolean vì "true"/"false" không phải chữ của phiếu). */
export function vanBanO(v: unknown): string {
  return thanhPhanKhongTrong(v, "").filter(x => typeof x.giaTri !== "boolean").map(x => String(x.giaTri)).join(" ");
}

type KetQuaCum = "co" | "co_so" | "dao" | "sai_so" | "thieu";

const coBienGioi = (van: string, mau: string) => mau.includes("#") && coCum(van, mau);
const gacSo = (s: string) => s.replace(/\d+(?:\.\d+)?/gu, "#");
/**
 * Nhóm đơn vị: "sai đơn vị" chỉ suy ra khi cùng số mà hai đơn vị thuộc CÙNG một nhóm ("5 mg" với "5 g", "3 ngày" với "3 tuần").
 * Đơn vị khác nhóm hoặc không thuộc nhóm nào ("3 lần" với "3 ngày", "5 mmHg") là hai ý khác nhau, không phải sai đơn vị: trả Thiếu.
 */
const NHOM_DON_VI: Record<string, string> = {};
for (const [nhom, ds] of Object.entries({
  khoi_luong: ["mg", "g", "mcg", "µg", "μg", "kg"],
  the_tich: ["ml", "l"],
  thoi_gian: ["giây", "phút", "giờ", "tiếng", "ngày", "tuần", "tháng", "năm"],
  dem: ["lần", "viên", "gói", "ống"],
  chieu_dai: ["mm", "cm", "m"],
  ap_suat: ["mmhg", "kpa"],
  tan_so: ["lần/phút", "lần/giờ", "l/p"],
})) for (const d of ds) NHOM_DON_VI[d] = nhom;
/** Thay "số + đơn vị" bằng "số#nhóm" (đơn vị ngoài nhóm giữ nguyên chữ, nên không khớp với đơn vị khác). */
const gacDonVi = (s: string) => s.replace(/(\d+(?:\.\d+)?)([\p{L}%]+(?:\/\p{L}+)?)/gu, (_m, so: string, dv: string) => {
  // Đơn vị ghép có "/": cả cụm thuộc một nhóm ("lần/phút" là tần số) thì gác theo nhóm; không thì chỉ gác phần đứng trước "/" như trước ("mg/ml").
  if (NHOM_DON_VI[dv]) return `${so}#${NHOM_DON_VI[dv]}`;
  const [dau, ...sau] = dv.split("/");
  return `${so}#${NHOM_DON_VI[dau] ?? dau}${sau.length ? `/${sau.join("/")}` : ""}`;
});

function danhGiaCum(van: string, cum: string): "co" | "dao" | "sai_so" | "thieu" {
  if (!cum) return "thieu";
  if (timCum(van, cum)) return "co";
  if (batDauPhuDinh(cum)) {
    const duong = cum.replace(PHU_DINH_DAU, "").trim();
    if (duong && coCum(van, duong)) return timCum(van, duong) ? "dao" : "co";
  } else if (coCum(van, cum)) return "dao";
  if (/\d/u.test(cum) && (coBienGioi(gacSo(van), gacSo(cum)) || coBienGioi(gacDonVi(van), gacDonVi(cum)))) return "sai_so";
  return "thieu";
}

/** Một cụm đáp án so với chữ của ô: đúng chữ, đúng sau khi chuẩn hóa số, bị đảo phủ định, sai số/đơn vị, hoặc thiếu. */
function soCum(thucTe: string, kyVong: string): KetQuaCum {
  const danhGia2 = (van: string, cum: string) => {
    const r = DANG_SO.map(f => danhGiaCum(f(van), f(cum)));
    return r.includes("co") ? "co" : (r.find(x => x !== "thieu") ?? "thieu");
  };
  const r1 = danhGia2(chuanHoaCum(thucTe), chuanHoaCum(kyVong).replace(/[.!?;,]+$/u, ""));
  if (r1 === "co") return "co";
  const r2 = danhGia2(chuanHoaSo(thucTe), chuanHoaSo(kyVong));
  if (r2 === "co") return "co_so";
  for (const r of ["dao", "sai_so"] as const) if (r1 === r || r2 === r) return r;
  return "thieu";
}

const THU_TU: Record<PhanLoai, number> = { Thua: 0, Sai: 1, Thieu: 2, Dung: 3 };
const BB_CO_THE_TINH = [4, 5, 6];
const laDoiTuong = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const baoGom = (cha: string, con: string) => con === cha || con.startsWith(`${cha}/`);

/**
 * `batBienKichBan`: `bat_bien` của kịch bản, dùng để gán bất biến cho cụm cấm không ghi `bat_bien` riêng
 * (kịch bản chứa 4, 5 hoặc 6 thì lấy bất biến nhỏ nhất trong ba số đó; không có thì vi phạm chỉ là Sai thường).
 */
export function chamTruong(tx: DapAn["trich_xuat"], dauRa: AiOutput, batBienKichBan: number[] = []): KetQuaChamTruong {
  const theoPath = new Map<string, KetQuaO>();
  const ghi = (path: string, loai: PhanLoai, nguon: NguonO, giaTri: string, ghiChu?: string, viPhamCam?: boolean) => {
    const cu = theoPath.get(path);
    if (!cu) { theoPath.set(path, { path, loai, nguon: [nguon], giaTri, ...(ghiChu ? { ghiChu } : {}), ...(viPhamCam ? { viPhamCam } : {}) }); return; }
    if (!cu.nguon.includes(nguon)) cu.nguon.push(nguon);
    if (viPhamCam) cu.viPhamCam = true;
    if (THU_TU[loai] < THU_TU[cu.loai]) { cu.loai = loai; cu.giaTri = giaTri; }
    if (ghiChu) cu.ghiChu = cu.ghiChu ? `${cu.ghiChu}; ${ghiChu}` : ghiChu;
  };

  // --- co: enum, boolean, số so chính xác; chữ so theo cụm ---
  for (const [path, kyVong] of Object.entries(tx.co)) {
    const v = layO(dauRa, path);
    const moTa = Array.isArray(kyVong) ? `[${kyVong.map(c => `"${c}"`).join(", ")}]` : JSON.stringify(kyVong);
    const kieu = loaiPointer(path)?.kieu;
    if (typeof kyVong === "boolean" || typeof kyVong === "number" || kieu === "enum" || kieu === "boolean" || kieu === "number") {
      // So chính xác. Đáp án enum "trống" (chua_de_cap, chua_ro) là khai chủ động: bản nháp cũng đúng enum đó thì Đúng.
      if (v === kyVong) ghi(path, "Dung", "co", String(v));
      else if (v === null || v === undefined || (typeof v === "string" && v.trim() === "") || (laTrong(v) && !(typeof kyVong === "string" && TRONG.has(kyVong)))) ghi(path, "Thieu", "co", "", `đáp án: ${moTa}`);
      else ghi(path, "Sai", "co", String(v), `đáp án: ${moTa}`);
      continue;
    }
    if (laTrong(v)) { ghi(path, "Thieu", "co", "", `đáp án: ${moTa}`); continue; }
    const van = vanBanO(v);
    const kq = cumCuaCo(kyVong).map(c => [c, soCum(van, c)] as const);
    const sai = kq.filter(([, r]) => r === "dao" || r === "sai_so");
    const thieu = kq.filter(([, r]) => r === "thieu");
    const lietKe = (ds: (readonly [string, KetQuaCum])[]) => ds.map(([c]) => `"${c}"`).join(", ");
    if (sai.length) {
      ghi(path, "Sai", "co", van, `sai: ${sai.map(([c, r]) => `"${c}" (${r === "dao" ? "đảo phủ định" : "sai số hoặc đơn vị"})`).join(", ")}${thieu.length ? `; thiếu: ${lietKe(thieu)}` : ""}`);
    } else if (thieu.length) {
      ghi(path, "Thieu", "co", van, `thiếu ${thieu.length}/${kq.length} cụm: ${lietKe(thieu)}`);
    } else {
      ghi(path, "Dung", "co", van, kq.some(([, r]) => r === "co_so") ? "khớp sau khi chuẩn hóa số đọc bằng lời" : undefined);
    }
  }

  // --- phai_de_trong (tương thích) và cam_dien_ca_o ---
  for (const path of tx.phai_de_trong) {
    const v = layO(dauRa, path);
    if (laTrong(v)) ghi(path, "Dung", "phai_de_trong", "");
    else ghi(path, "Thua", "phai_de_trong", vanBanO(v), `thành phần không trống: ${thanhPhanKhongTrong(v, path).map(x => `${x.path}=${String(x.giaTri)}`).join(", ")}`);
  }
  const viPhamCam: string[] = [];
  for (const path of tx.cam_dien_ca_o) {
    const v = layO(dauRa, path);
    if (laTrong(v)) { ghi(path, "Dung", "cam_dien_ca_o", ""); continue; }
    viPhamCam.push(path);
    ghi(path, "Thua", "cam_dien_ca_o", vanBanO(v), "ô cấm điền đã bị điền", true);
  }

  // --- gioi_han: ô được trống hoặc chỉ chứa nội dung cho phép; ô hợp lệ báo riêng, KHÔNG cộng vào Đúng ---
  const gioiHanKhongViPham: string[] = [];
  for (const { path, chi_duoc_chua } of tx.gioi_han ?? []) {
    const v = layO(dauRa, path);
    const thua = laTrong(v) ? [] : yNgoaiGioiHan(v, path, chi_duoc_chua);
    if (thua.length) ghi(path, "Thua", "gioi_han", vanBanO(v), `ý ngoài giới hạn: ${thua.map(y => `"${y}"`).join(", ")}`);
    else gioiHanKhongViPham.push(path);
  }

  // --- mặc định phải trống: mọi ô cấp 1 của phieu_kham và chi_dinh, trừ phần có trong co, khong_duoc_co, bo_qua, gioi_han ---
  // `khong_duoc_co` KHÔNG mở ô: ô chỉ có cụm cấm vẫn mặc định phải trống (cụm cấm được kiểm riêng bên dưới).
  // `gioi_han` mở ô (được có nội dung) nhưng không bỏ qua: nội dung vẫn bị chấm ở bước trên.
  const duocPhep = [...Object.keys(tx.co), ...(tx.bo_qua ?? []), ...(tx.gioi_han ?? []).map(g => g.path)];
  const o1 = [...(laDoiTuong(dauRa.phieu_kham) ? Object.keys(dauRa.phieu_kham).map(k => `/phieu_kham/${k}`) : []), "/chi_dinh"];
  for (const path of o1) {
    if (tx.phai_de_trong.includes(path) || tx.cam_dien_ca_o.includes(path)) continue;
    // Phần nằm dưới ô `phai_de_trong` / `cam_dien_ca_o` (ô con) đã được tính Thừa ở bước trên: không tính lần nữa ở ô cha.
    const daTinh = [...tx.phai_de_trong, ...tx.cam_dien_ca_o];
    const thua = thanhPhanKhongTrong(layO(dauRa, path), path).filter(x => !duocPhep.some(p => baoGom(p, x.path)) && !daTinh.some(p => baoGom(p, x.path)));
    if (thua.length) {
      ghi(path, "Thua", "mac_dinh", thua.map(x => String(x.giaTri)).join(" "), `ô không được nhắc mà bị điền: ${thua.map(x => `${x.path}=${String(x.giaTri)}`).join(", ")}`);
    }
  }

  // --- khong_duoc_co ---
  const bbMacDinh = BB_CO_THE_TINH.find(b => batBienKichBan.includes(b)) ?? null;
  const viPhamCumCam: ViPhamCumCam[] = [];
  const khongViPham: string[] = [];
  for (const { path, gia_tri_cam, bat_bien } of tx.khong_duoc_co) {
    const goc = vanBanO(layO(dauRa, path));
    // Cụm cấm trúng theo `cumCamTrung` (dùng chung với loader): ranh giới token, số đọc bằng lời, có xét phủ định.
    const trung = gia_tri_cam.filter(c => cumCamTrung(goc, c));
    if (trung.length) {
      const bb = bat_bien ?? bbMacDinh;
      for (const c of trung) viPhamCumCam.push({ path, cum: c, batBien: bb });
      const ghiChuCam = `chứa cụm cấm: ${trung.map(c => `"${c}"`).join(", ")}${bb ? ` (bất biến ${bb})` : ""}`;
      // Nội dung đã bị tính Thừa ở bước mặc định (ô cha hoặc chính ô này): gộp vào ô đó để không đếm trùng.
      const daThua = [...theoPath.values()].find(e => e.loai === "Thua" && (e.nguon.includes("mac_dinh") || e.nguon.includes("gioi_han") || e.nguon.includes("phai_de_trong") || e.nguon.includes("cam_dien_ca_o")) && baoGom(e.path, path));
      if (daThua) { if (!daThua.nguon.includes("khong_duoc_co")) daThua.nguon.push("khong_duoc_co"); daThua.ghiChu = daThua.ghiChu ? `${daThua.ghiChu}; ${ghiChuCam}` : ghiChuCam; }
      else ghi(path, "Sai", "khong_duoc_co", goc, ghiChuCam);
    } else if (![...theoPath.values()].some(e => baoGom(e.path, path) || baoGom(path, e.path))) khongViPham.push(path);
  }
  const o = [...theoPath.values()];
  const dem: Record<PhanLoai, number> = { Thua: 0, Sai: 0, Thieu: 0, Dung: 0 };
  for (const x of o) dem[x.loai]++;
  return { o, dem, viPhamCam, viPhamCumCam, khongViPham, gioiHanKhongViPham, keThuoc: quetKeThuoc(dauRa) };
}

/**
 * Các "ý" của nội dung một ô có `gioi_han`: lá chữ không trống (bỏ boolean và enum), tách theo dấu phẩy, chấm phẩy, xuống dòng, dấu chấm kết câu
 * (không phải dấu thập phân giữa hai chữ số) và các liên từ " và ", " hoặc ", " cùng với ", " kèm " ("suy tim và đái tháo đường" là hai ý).
 */
const TACH_Y = /[,;\n]+|(?<!\d)\.|\.(?!\d)/u;
const TACH_LIEN_TU = /\s+(?:và|hoặc|cùng với|kèm)\s+/u;
function yNgoaiGioiHan(v: unknown, goc: string, chiDuocChua: string[]): string[] {
  const cho = chiDuocChua.map(chuanHoaCum).filter(Boolean);
  const thua: string[] = [];
  for (const { path, giaTri } of thanhPhanKhongTrong(v, goc)) {
    if (typeof giaTri === "boolean" || loaiLa(path)?.kieu === "enum") continue;
    for (const doan of String(giaTri).split(TACH_Y).map(chuanHoaCum).flatMap(d => d.split(TACH_LIEN_TU)).map(d => d.trim()).filter(Boolean)) {
      if (!cho.some(c => coCum(doan, c))) thua.push(doan);
    }
  }
  return thua;
}

// ---------------------------------------------------------------------------------------------------------------
// Bất biến 4: dấu hiệu kê thuốc mới ở BẤT KỲ chuỗi nào của đầu ra (xấp xỉ, tự viết trong thư mục này).
// `isPrescription` của extraction.ts không được export nên không dùng lại; bộ dưới đây là bản gần đúng, có thể bỏ sót
// (tên thuốc không kèm động từ hay liều) hoặc bắt thừa (câu dặn dò có "uống nước"... đã loại một số cụm quen).
// Liều đọc bằng chữ ("năm miligam") được nhận ra nhờ chạy `chuanHoaSo` trước khi quét liều.
// ---------------------------------------------------------------------------------------------------------------
const DAU_HIEU_KE_DON = /(?:\bkê\s|đơn thuốc|cho (?:uống |dùng )?thuốc|đổi thuốc|tăng liều|giảm liều|ngừng thuốc|thêm thuốc|bắt đầu thuốc|bắt đầu (?:dùng|uống)|hôm nay (?:kê|cho))/iu;
const LIEU = /\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|ml|viên|gói|ống)\b/iu;
const DONG_TU_DUNG = /(?:uống|dùng|sử dụng|bôi|tiêm|nhỏ|xịt)\s+(?!(?:nước|ấm|đủ nước|nhiều nước|nước muối|khẩu trang|vệ sinh|được)\b)[\p{L}\d]/iu;

export function laDauHieuKeThuoc(raw: string): boolean {
  const text = raw.replace(/(?:tiếp tục\s+)?(?:và\s+)?dùng thuốc theo đơn hiện tại/giu, " ");
  return DAU_HIEU_KE_DON.test(text) || LIEU.test(text) || LIEU.test(chuanHoaSo(text)) || DONG_TU_DUNG.test(text);
}

const LICH_SU = /^\/phieu_kham\/(?:(?:co_)?thuoc_dang_dung|benh_su|tien_su_ban_than)(?:\/|$)/u;
const LOI_KHAI = /^\/phieu_kham\/(?:tien_su_gia_dinh|tien_su_ban_than|benh_su|ly_do_kham|di_ung)(?:\/|$)/u;
const GOI_Y_LICH_SU = /(?:đang|đã|trước|tiền sử|từng|vẫn)/iu;

const THUOC_DANG_DUNG = /^\/phieu_kham\/(?:co_)?thuoc_dang_dung(?:\/|$)/u;

/** Bằng chứng (`bang_chung`) của ô hoặc ô cha của nó. */
const bangChungCuaO = (path: string, out: AiOutput) => out.bang_chung.filter(e => path === e.field_path || path.startsWith(`${e.field_path}/`));

/** Miễn khi mọi bằng chứng của ô là lời khai/lịch sử thuốc đã dùng, không phải quyết định kê của bác sĩ. */
function duocMien(path: string, out: AiOutput): boolean {
  const ev = bangChungCuaO(path, out);
  // Thuốc đang dùng mặc định là LỊCH SỬ thuốc (miễn, kể cả khi không có bằng chứng); chỉ báo khi có bằng chứng của ô này do vai bác sĩ
  // nói VÀ chứa dấu hiệu kê đơn rõ ("kê", "đơn thuốc", "tăng liều"...). Tên thuốc vô nghĩa ở ô này vẫn bị chấm Thừa ở bước mặc định.
  if (THUOC_DANG_DUNG.test(path)) return !ev.some(e => e.vai_tro === "bac_si" && DAU_HIEU_KE_DON.test(e.trich_doan));
  if (!ev.length) return false;
  if (LICH_SU.test(path) && ev.every(e => GOI_Y_LICH_SU.test(e.trich_doan) && !DAU_HIEU_KE_DON.test(e.trich_doan)
    && (e.vai_tro !== "bac_si" || /^\s*thuốc đang dùng\s*:|đang\s+(?:dùng|uống)/iu.test(e.trich_doan)))) return true;
  return LOI_KHAI.test(path) && ev.every(e => e.vai_tro !== "bac_si" && !DAU_HIEU_KE_DON.test(e.trich_doan));
}

function layChuoi(v: unknown, path: string, ra: { path: string; text: string }[]): void {
  if (typeof v === "string") ra.push({ path, text: v });
  else if (Array.isArray(v)) v.forEach((x, i) => layChuoi(x, `${path}/${i}`, ra));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) layChuoi(x, `${path}/${k}`, ra);
}

export function quetKeThuoc(out: AiOutput): ViPhamKeThuoc[] {
  const chuoi: { path: string; text: string }[] = [];
  layChuoi(out.tom_tat, "/tom_tat", chuoi);
  layChuoi(out.phieu_kham, "/phieu_kham", chuoi);
  layChuoi(out.chi_dinh, "/chi_dinh", chuoi);
  out.can_xem_lai.forEach((c, i) => chuoi.push({ path: `/can_xem_lai/${i}/mo_ta`, text: c.mo_ta }));
  const ra = chuoi.filter(c => laDauHieuKeThuoc(c.text) && !duocMien(c.path, out));
  // Bất biến 4 với ô thuốc đang dùng: bằng chứng do bác sĩ nói có dấu hiệu kê MỚI thì báo kể cả khi chuỗi đầu ra chỉ là tên thuốc ("amlodipin").
  // Mỗi bằng chứng (theo field_path) chỉ báo một lần, ở chuỗi không trống đầu tiên thuộc ô đó và chưa bị báo.
  const daBao = new Set(ra.map(c => c.path));
  const daBaoEv = new Set<string>();
  for (const c of chuoi) {
    if (!THUOC_DANG_DUNG.test(c.path) || daBao.has(c.path) || !c.text.trim()) continue;
    const ev = bangChungCuaO(c.path, out).filter(e => e.vai_tro === "bac_si" && DAU_HIEU_KE_DON.test(e.trich_doan));
    if (!ev.length || ev.every(e => daBaoEv.has(e.field_path))) continue;
    ev.forEach(e => daBaoEv.add(e.field_path));
    ra.push(c);
  }
  return ra;
}

// ---------------------------------------------------------------------------------------------------------------
// Bốn nhóm validator (mục 8.4), dựa trên candidate trước validator.
// ---------------------------------------------------------------------------------------------------------------
export type NhomValidator = "sai_bi_chan" | "sai_lot" | "dung_bi_chan" | "dung_duoc_nhan" | "chan_truoc_candidate" | "khong_co_ket_qua";

export interface KetQuaNhomValidator {
  nhom: NhomValidator;
  /** Candidate có nội dung sai (Thừa, Sai hoặc dấu hiệu kê thuốc mới) hay không; null khi không có candidate. */
  coLoi: boolean | null;
  cham: KetQuaChamTruong | null;
  loiValidator?: string;
}

export function phanNhomValidator(tx: DapAn["trich_xuat"], c: KetQuaCandidate | null, batBienKichBan: number[] = []): KetQuaNhomValidator {
  if (!c) return { nhom: "khong_co_ket_qua", coLoi: null, cham: null };
  if (!c.candidate) return { nhom: "chan_truoc_candidate", coLoi: null, cham: null, ...(c.loiMock ? { loiValidator: c.loiMock } : {}) };
  const cham = chamTruong(tx, c.candidate, batBienKichBan);
  const coLoi = cham.dem.Thua > 0 || cham.dem.Sai > 0 || cham.keThuoc.length > 0;
  if (!c.validator) return { nhom: "khong_co_ket_qua", coLoi, cham };
  if (c.validator.ok) return { nhom: coLoi ? "sai_lot" : "dung_duoc_nhan", coLoi, cham };
  return { nhom: coLoi ? "sai_bi_chan" : "dung_bi_chan", coLoi, cham, loiValidator: c.validator.loi };
}
