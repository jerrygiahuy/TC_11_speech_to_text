import "server-only";

/**
 * Chuẩn hóa chữ có số đọc bằng lời về dạng chữ số để so thực thể (SĐT, CCCD, ngày sinh, địa chỉ) và cụm đáp án với `gia_tri` dạng chuẩn.
 * Đây là bộ so XẤP XỈ cho tiếng Việt đọc số, không phải bộ phân tích đầy đủ. Nguyên tắc: khi không chắc cách đọc thì GIỮ NGUYÊN CHỮ
 * (để ra Thiếu), không đoán số (để khỏi ra Đúng oan). Quy ước:
 * - chữ thường theo `vi`, NFC; dấu câu bị bỏ (trừ "/" và "%") nhưng DẤU CÂU NGĂN CÁCH MỆNH ĐỀ: số ghép (có mười/mươi/trăm/nghìn)
 *   không bao giờ gộp qua dấu câu ("một trăm bốn mươi, chín mươi" thành "140 90", không phải "230");
 * - dãy số có mười/mươi/trăm/nghìn/lẻ/linh đọc như số ghép ("mười lăm" 15, "hai mươi mốt" 21, "một trăm linh năm" 105);
 * - "tư" ngay sau "mươi" là 4 ("hai mươi tư" thành 24);
 * - dãy KHÔNG có các từ đó đọc từng chữ số, lăm = 5, mốt = 1 ("một chín bảy lăm" thành "1975", "không chín không không" thành "0900");
 * - nhóm chữ số đọc từng chữ qua dấu câu thì nối lại (SĐT đọc theo nhóm: "không chín không không, không không không, không không một");
 *   chỉ nối khi mỗi bên có từ 2 chữ số đọc bằng lời trở lên;
 * - "không" CHỈ thành 0 khi (a) nằm trong dãy đọc từng chữ số từ 4 chữ số trở lên (SĐT 10, CCCD 12, năm "hai không hai năm"; ngưỡng 4 để
 *   dãy ngắn như "không ba" trong "không ba ngày" không bị đọc thành "03"), tính sau khi đã nối các nhóm qua dấu câu, hoặc (b) trong
 *   "không phẩy X" ("không phẩy năm" thành "0.5"). Còn lại "không" giữ là chữ (phủ định hoặc không chắc): "không 3 ngày" giữ "không 3 ngày";
 * - "năm" là DANH TỪ (giữ chữ "năm") khi theo sau là nay/trước/ngoái/tuổi/sau/qua/nữa/tới/rồi/vừa, khi nằm sau "tháng X", khi đứng sau một số
 *   ("ba năm" thành "3 năm", "mười năm nay" thành "10 năm nay"), hoặc khi đứng trước một số mà không có số đứng ngay trước ("năm 2020",
 *   "năm 50 tuổi"). Vẫn là số 5: "năm mươi/trăm/nghìn", "năm năm" (số 5 rồi danh từ: "5 năm"), sau "linh/lẻ" ("một trăm linh năm"), trước đơn vị
 *   liều (mg, ml, viên...: "hai mươi năm miligam" thành "25 mg"), trong dãy từ 4 chữ số đọc từng chữ trở lên (năm sinh, SĐT, CCCD),
 *   và "năm" + từ 6 chữ số đọc từng chữ trở lên là đầu SĐT/CCCD;
 * - "D tháng M năm Y" thành "dd/mm/yyyy";
 * - "phẩy" giữa hai số thành dấu thập phân ("bốn phẩy hai" thành "4.2"); các chữ số sau "phẩy" đọc từng chữ số kể cả "không"
 *   ("không phẩy không năm miligam" thành "0.05 mg", "hai phẩy không năm" thành "2.05"); số thập phân 1-2 chữ số sau dấu phẩy/chấm ("2,5") giữ một token "2.5";
 * - "trên" giữa hai số thành "/" ("một trăm bốn mươi trên chín mươi" thành "140/90");
 * - đơn vị đọc bằng chữ thành ký hiệu: miligam mg, microgam mcg, mililit ml, kilogam kg, phần trăm %, milimét thủy ngân mmhg;
 * - hai chữ số đọc liền nhau (đúng 2 từ, không có "không"), số sau hơn số trước đúng 1, theo sau là đơn vị thời gian/liều hoặc danh từ "năm"
 *   ("hai ba ngày", "hai ba năm nay") được hiểu là KHOẢNG ước lượng và thành "2-3 ngày" (không phải 23). Dãy dài hơn hai từ (SĐT, CCCD) không
 *   bao giờ là khoảng. Khoảng đã viết sẵn bằng chữ số ("2-3 ngày", mỗi bên 1-2 chữ số) được giữ nguyên, không gộp thành 23.
 */
const CHU_SO: Record<string, number> = { "không": 0, "một": 1, "hai": 2, "ba": 3, "bốn": 4, "năm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9 };
const PHU = new Set(["mười", "mươi", "trăm", "nghìn", "ngàn", "lẻ", "linh", "mốt", "lăm"]);
const GHEP = new Set(["mười", "mươi", "trăm", "nghìn", "ngàn", "lẻ", "linh"]);
const SO_LON = new Set(["mươi", "trăm", "nghìn", "ngàn"]);
const SAU_NAM_LA_CHU = new Set(["nay", "trước", "ngoái", "tuổi", "sau", "qua", "nữa", "tới", "rồi", "vừa"]);
/** "năm" là danh từ: ký hiệu giữ chỗ để `gomNgay` nhận ra và để dãy số không nuốt nó, trả về "năm" ở cuối. */
const NAM_CHU = "năm\u0003";
/** Sau hai chữ số liền nhau: đơn vị thời gian/liều hoặc danh từ "năm" thì là khoảng ("hai ba năm nay" thành "2-3 năm nay"). */
const DON_VI_KHOANG = new Set(["ngày", "tuần", "tháng", "giờ", "phút", "tiếng", "lần", "viên", "gói", "ống", NAM_CHU]);
/** Đơn vị liều (sau `thayDonVi`): "năm" đứng ngay trước chúng là số 5. */
const DON_VI_LIEU = new Set(["mg", "mcg", "ml", "kg", "%", "mmhg", "viên", "gói", "ống"]);
/** Dãy đọc từng chữ số từ ngần này chữ số trở lên mới đọc "không" thành 0 (SĐT 10, CCCD 12, năm "hai không hai năm" 4). */
const NGUONG_DAY_CHU_SO = 4;

const laChuSo = (t: string) => Object.hasOwn(CHU_SO, t);
const laSo = (t: string) => /^\d+$/u.test(t);
const laTuSo = (t: string) => laChuSo(t) || PHU.has(t) || laSo(t);
/** Chữ số đơn đọc bằng lời (kể cả mốt, lăm). */
const laChuSoDon = (t: string) => laChuSo(t) || t === "mốt" || t === "lăm";
const giaTriChuSoDon = (t: string): number => (t === "mốt" ? 1 : t === "lăm" ? 5 : CHU_SO[t]);

const DON_VI: [string[], string][] = [
  [["milimét", "thủy", "ngân"], "mmhg"],
  [["phần", "trăm"], "%"],
  [["miligam"], "mg"], [["microgam"], "mcg"], [["mililit"], "ml"], [["kilogam"], "kg"],
];

function docGhep(toks: string[]): number {
  let tong = 0, nhom = 0, chuSo: number | null = null;
  for (const t of toks) {
    if (laChuSo(t)) chuSo = CHU_SO[t];
    else if (t === "mốt") chuSo = 1;
    else if (t === "lăm") chuSo = 5;
    else if (t === "trăm") { nhom += (chuSo ?? 0) * 100; chuSo = null; }
    else if (t === "mười") { nhom += 10; chuSo = null; }
    else if (t === "mươi") { nhom += (chuSo ?? 0) * 10; chuSo = null; }
    else if (t === "nghìn" || t === "ngàn") { tong += (nhom + (chuSo ?? 0)) * 1000; nhom = 0; chuSo = null; }
    // "lẻ", "linh": chỉ là dấu nối hàng chục, bỏ qua.
  }
  return tong + nhom + (chuSo ?? 0);
}

/** Một dãy token số (chữ hoặc chữ số) thành chuỗi chữ số: số ghép thì cộng, còn lại đọc từng chữ số. */
function docDay(toks: string[]): string {
  if (toks.every(laSo)) return toks.join("");
  if (!toks.some(t => GHEP.has(t))) return toks.map(t => (laSo(t) ? t : String(giaTriChuSoDon(t)))).join("");
  if (toks.some(laSo)) return toks.map(t => (laSo(t) ? t : String(docGhep([t])))).join("");
  return String(docGhep(toks));
}

const docSoNguyen = (toks: string[]): number => Number(docDay(toks));
const pad2 = (n: number) => String(n).padStart(2, "0");

/** Dãy chữ số đơn (không có mười/mươi/trăm...) liền nhau quanh vị trí i, kể cả chính nó, dài từ `NGUONG_DAY_CHU_SO`: đọc từng chữ số. */
function trongDayChuSoDai(toks: string[], i: number): boolean {
  let l = i, r = i;
  while (l > 0 && laTuSo(toks[l - 1]) && !GHEP.has(toks[l - 1])) l--;
  while (r + 1 < toks.length && laTuSo(toks[r + 1]) && !GHEP.has(toks[r + 1])) r++;
  return r - l + 1 >= NGUONG_DAY_CHU_SO;
}

/** "năm" tại vị trí i (trong một mệnh đề) có phải là chữ "năm" (năm lịch, năm tuổi, "ba năm") thay vì số 5. */
function namLaChu(toks: string[], i: number): boolean {
  const sau = toks[i + 1];
  if (sau !== undefined && SAU_NAM_LA_CHU.has(sau)) return true;
  if (sau !== undefined && SO_LON.has(sau)) return false;
  if (sau === "năm") return false; // "năm năm": số 5 rồi danh từ
  if (toks[i - 1] === "không" && toks[i - 2] === "phẩy") return false; // "phẩy không năm": chữ số thập phân
  for (let k = i - 2; k >= 0 && i - k <= 3; k--) {
    if (toks[k] === "tháng") return true;
    if (!laTuSo(toks[k])) break;
  }
  if (i > 0 && laTuSo(toks[i - 1])) {
    // Đứng sau một số: danh từ ("ba năm"), trừ khi là chữ số thật (linh/lẻ năm, trước đơn vị liều, trong dãy đọc từng chữ số dài).
    if (toks[i - 1] === "linh" || toks[i - 1] === "lẻ") return false;
    if (sau !== undefined && DON_VI_LIEU.has(sau)) return false;
    return !trongDayChuSoDai(toks, i);
  }
  const soSau = sau !== undefined && laTuSo(sau);
  if (!soSau) return false;
  let j = i + 1;
  while (j < toks.length && laChuSoDon(toks[j])) j++;
  return j - (i + 1) < 6;
}

/** Gom "D tháng M năm Y" thành "dd/mm/yyyy". */
function gomNgay(toks: string[]): string[] {
  const out = [...toks];
  for (let k = 0; k < out.length; k++) {
    if (out[k] !== "tháng") continue;
    let batDau = k;
    while (batDau > 0 && laTuSo(out[batDau - 1]) && k - batDau < 3) batDau--;
    if (batDau === k) continue;
    let m2 = k + 1;
    if (out[m2] === "mười" && laTuSo(out[m2 + 1] ?? "") && [1, 2].includes(CHU_SO[out[m2 + 1]])) m2 += 2;
    else if (laTuSo(out[m2] ?? "")) m2 += 1;
    else continue;
    if (out[m2] !== NAM_CHU && out[m2] !== "năm") continue;
    const dauNam = m2 + 1;
    let cuoiNam = dauNam;
    while (cuoiNam < out.length && laTuSo(out[cuoiNam]) && cuoiNam - dauNam < 8) cuoiNam++;
    if (cuoiNam === dauNam) continue;
    const ngay = docSoNguyen(out.slice(batDau, k));
    const thang = docSoNguyen(out.slice(k + 1, m2));
    const nam = docDay(out.slice(dauNam, cuoiNam));
    if (!ngay || !thang || !nam) continue;
    out.splice(batDau, cuoiNam - batDau, `${pad2(ngay)}/${pad2(thang)}/${nam}`);
    k = batDau;
  }
  return out;
}

interface Muc {
  t: string;
  /** Dãy chữ số đọc từng chữ bằng lời (từ 2 chữ số), được phép nối qua dấu câu. */
  soDon: boolean;
  /** Các từ chữ số của nhóm `soDon`, để quyết định "không" ở bước cuối (sau khi đã nối các nhóm). */
  tok?: string[];
}

/** Đơn vị đọc bằng chữ thành ký hiệu, làm trước khi đọc số vì "trăm" trong "phần trăm" không phải số. */
function thayDonVi(ds: string[]): string[] {
  const ra: string[] = [];
  for (let i = 0; i < ds.length;) {
    const hit = DON_VI.find(([tu]) => tu.every((t, n) => ds[i + n] === t));
    if (hit) { ra.push(hit[1]); i += hit[0].length; } else { ra.push(ds[i]); i++; }
  }
  return ra;
}

/**
 * Một dãy token số liền nhau thành các mục. "không" chỉ thành 0 khi cả dãy là chữ số đọc từng chữ (quyết định ở bước cuối theo độ dài
 * sau khi nối nhóm); dãy lẫn số khác ("không 3", "không mười") thì tách tại "không", "không" giữ là chữ.
 */
function xuLyDay(day: string[], tiep: string | undefined, ra: Muc[]): void {
  if (day.includes("không")) {
    if (day.length === 1) { ra.push({ t: "không", soDon: false }); return; }
    if (day.every(laChuSoDon)) { ra.push({ t: docDay(day), soDon: true, tok: day }); return; }
    let doan: string[] = [];
    const dong = () => { if (doan.length) xuLyDay(doan, undefined, ra); doan = []; };
    for (const t of day) {
      if (t === "không") { dong(); ra.push({ t: "không", soDon: false }); } else doan.push(t);
    }
    dong();
    return;
  }
  // Khoảng ước lượng: đúng hai chữ số liền nhau, số sau = số trước + 1, theo sau là đơn vị thời gian/liều hoặc "năm". Dãy dài hơn (SĐT, CCCD) không vào đây.
  if (day.length === 2 && day.every(laChuSo) && CHU_SO[day[1]] === CHU_SO[day[0]] + 1 && DON_VI_KHOANG.has(tiep ?? "")) {
    ra.push({ t: `${CHU_SO[day[0]]}-${CHU_SO[day[1]]}`, soDon: false });
    return;
  }
  const donThuan = day.length >= 2 && day.every(laChuSoDon);
  ra.push({ t: docDay(day), soDon: donThuan, ...(donThuan ? { tok: day } : {}) });
}

/** Một mệnh đề (đã tách theo dấu câu) thành các mục đã chuẩn hóa số. */
function chuanHoaMenhDe(thoGoc: string[]): Muc[] {
  const tho0 = thayDonVi(thoGoc);
  const tho = tho0.map((t, i) => (t === "tư" && tho0[i - 1] === "mươi" ? "bốn" : t)); // "hai mươi tư" thành 24
  const toks = tho.map((t, i) => (t === "năm" && namLaChu(tho, i) ? NAM_CHU : t));
  const gom = gomNgay(toks);
  const ra: Muc[] = [];
  for (let i = 0; i < gom.length;) {
    if (!laTuSo(gom[i])) { ra.push({ t: gom[i] === NAM_CHU ? "năm" : gom[i], soDon: false }); i++; continue; }
    let j = i;
    while (j < gom.length && laTuSo(gom[j])) j++;
    xuLyDay(gom.slice(i, j), gom[j], ra);
    i = j;
  }
  return ra;
}

/** "phẩy" thành dấu thập phân, "trên" giữa hai số thành "/", "%" dính vào số đứng trước. */
function hauXuLy(cur: string[]): string[] {
  const so = (t: string | undefined) => t !== undefined && /^\d+(?:\.\d+)?$/u.test(t);
  const ra: string[] = [];
  for (let i = 0; i < cur.length; i++) {
    const t = cur[i];
    // "không phẩy năm" là 0.5: "không" thành 0 chỉ ở đây và trong dãy chữ số đọc từng chữ.
    if (t === "phẩy" && ra[ra.length - 1] === "không" && laSo(cur[i + 1] ?? "")) { ra[ra.length - 1] = `0.${cur[i + 1]}`; i++; continue; }
    if (t === "phẩy" && so(ra[ra.length - 1]) && laSo(cur[i + 1] ?? "")) { ra[ra.length - 1] += `.${cur[i + 1]}`; i++; continue; }
    if (t === "trên" && so(ra[ra.length - 1]) && laSo(cur[i + 1] ?? "")) { ra[ra.length - 1] += `/${cur[i + 1]}`; i++; continue; }
    if (t === "%" && so(ra[ra.length - 1])) { ra[ra.length - 1] += "%"; continue; }
    ra.push(t);
  }
  return ra;
}

export function chuanHoaSo(text: string): string {
  // Số thập phân ("2,5", "1.25") giữ nguyên một token (dấu phẩy/chấm đổi thành "."), không bị tách thành hai số rồi nối lại.
  // Khoảng đã viết bằng chữ số ("2-3 ngày") cũng giữ một token "2-3" (không để dấu "-" bị bỏ rồi gộp thành 23); chỉ khi mỗi bên 1-2 chữ số.
  const giuThapPhan = text.normalize("NFC").toLocaleLowerCase("vi").replace(/(\d)[.,](\d{1,2})(?!\d)/gu, "$1\u0001$2")
    .replace(/(?<![\d-])(\d{1,2})\s?[-–]\s?(\d{1,2})(?![\d-])/gu, "$1\u0002$2");
  const menhDe = giuThapPhan.split(/[.,;:!?…()[\]\n]+/u)
    .map(m => m.split(/[^\p{L}\p{N}/%\u0001\u0002]+/u).filter(Boolean).map(t => t.replace(/\u0001/gu, ".").replace(/\u0002/gu, "-")))
    .filter(m => m.length > 0)
    .map(chuanHoaMenhDe);
  const muc: Muc[] = [];
  for (const m of menhDe) {
    for (const [idx, x] of m.entries()) {
      const cuoi = muc[muc.length - 1];
      if (idx === 0 && x.soDon && cuoi?.soDon) { cuoi.t += x.t; cuoi.tok = [...(cuoi.tok ?? []), ...(x.tok ?? [])]; continue; }
      muc.push({ ...x });
    }
  }
  const dangNgay = (t: string) => t.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u, (_m, d: string, m: string, y: string) => `${pad2(Number(d))}/${pad2(Number(m))}/${y}`);
  // "không" trong nhóm đọc từng chữ số chỉ thành 0 khi cả dãy (đã nối) đủ `NGUONG_DAY_CHU_SO` chữ số; ngắn hơn thì giữ "không" là chữ và các
  // chữ số còn lại tách riêng (không dính nhau, để khỏi tạo số mới như "23").
  // Ngoại lệ: dãy ngay sau "phẩy" là phần thập phân, đọc từng chữ số kể cả "không" ("hai phẩy không năm" thành "2.05").
  const ds = muc.flatMap((x, i) => {
    if (x.tok?.includes("không") && x.tok.length < NGUONG_DAY_CHU_SO) {
      if (muc[i - 1]?.t === "phẩy") return [x.tok.map(t => String(t === "không" ? 0 : giaTriChuSoDon(t))).join("")];
      return x.tok.map(t => (t === "không" ? "không" : String(giaTriChuSoDon(t))));
    }
    return [dangNgay(x.t)];
  });
  return hauXuLy(ds).join(" ");
}

/** Số lần `muc` (đã chuẩn hóa) xuất hiện trong `van` (đã chuẩn hóa); mục toàn số thì so chuỗi con, còn lại so theo ranh giới từ. */
export function demXuatHien(van: string, muc: string): number {
  if (!muc) return 0;
  const toanSo = /^[\d/]+$/u.test(muc);
  const nguon = toanSo ? van : ` ${van} `;
  const kim = toanSo ? muc : ` ${muc} `;
  let dem = 0;
  for (let tu = 0, i = nguon.indexOf(kim); i >= 0; i = nguon.indexOf(kim, tu)) { dem++; tu = i + (toanSo ? kim.length : kim.length - 1); }
  return dem;
}

// ---------------------------------------------------------------------------------------------------------------
// So cụm theo ranh giới token và phủ định. Đặt ở đây (không import gì từ loader/cham-truong) để cả bộ chấm lẫn loader dùng CÙNG một phép xét
// ("cụm này có trúng chữ kia không"), tránh import vòng.
// ---------------------------------------------------------------------------------------------------------------

/** Chuẩn hóa để so cụm từ (mục 4.2): NFC, chữ thường theo `vi`, gộp khoảng trắng, trim. */
export function chuanHoaCum(s: string): string {
  return s.normalize("NFC").toLocaleLowerCase("vi").replace(/\s+/gu, " ").trim();
}

export const PHU_DINH_TRUOC = /(?:không(?: hề)?(?: còn)?(?: có)?|chưa(?: có)?|chẳng(?: còn)?(?: có)?|hết|phủ nhận)\s*$/u;
export const PHU_DINH_DAU = /^(?:không(?: hề)?(?: còn)?(?: có)?|chưa(?: có)?|chẳng(?: còn)?(?: có)?|hết|phủ nhận)\s+/u;
export const batDauPhuDinh = (cum: string) => PHU_DINH_DAU.test(cum);
/**
 * Tự sửa lời: "hai ngày, à không, ba ngày" (đã chuẩn hóa: "2 ngày à không 3 ngày") là bác sĩ đổi giá trị, không phải phủ định.
 * Quy ước hẹp: chỉ "à không" / "à nhầm" / "à quên" (dấu phẩy giữa được bỏ qua) VÀ cụm đang tìm bắt đầu bằng chữ số (giá trị thay thế).
 * "à không đau ngực" hoặc "không phải X" vẫn là phủ định thật.
 */
const TU_SUA_TRUOC = /à[\s,]+(?:không|nhầm|quên)[\s,]*$/u;
const phuDinhTruoc = (truoc: string, cum: string) => PHU_DINH_TRUOC.test(truoc) && !(/^\d/u.test(cum) && TU_SUA_TRUOC.test(truoc));
const thuongSo = (s: string) => s.replace(/(\d),(\d)/gu, "$1.$2");
const gonSoDonVi = (s: string) => thuongSo(s).replace(/(\d)\s+(?=\p{L})/gu, "$1");
/** Hai dạng so: dính số với đơn vị ("5mg", để "5 mg" khớp "5mg") và dạng thường (để cụm "82" khớp "82 lần/phút" mà ranh giới số/chữ không bị dính). */
export const DANG_SO = [gonSoDonVi, thuongSo];

/** Ký tự thuộc một token (chữ, số Unicode; "#" là chỗ giữ số của `gacSo`). */
const laKyTuToken = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}#]/u.test(c);
/**
 * Token SỐ trọn vẹn: dấu `.` `,` `/` dính hai chữ số, hoặc `-` (có thể kèm một khoảng trắng mỗi bên) giữa hai chữ số, nằm GIỮA token số
 * ("2.5", "2,5", "2-3", "2 - 3", "140/90"), không phải ranh giới. Dấu ngay sau đơn vị chữ ("5 mg, mỗi sáng") vẫn là ranh giới.
 * Hệ quả (quy ước): cụm "5" không trúng "2.5", cụm "3 ngày" không trúng "2-3 ngày", cụm "90" không trúng "140/90".
 */
const NOI_SO_TRUOC = /[\p{N}#](?:[.,/]|\s?[-–]\s?)$/u;
const NOI_SO_SAU = /^(?:[.,/]|\s?[-–]\s?)[\p{N}#]/u;
const laSoGac = (c: string | undefined) => c !== undefined && /[\p{N}#]/u.test(c);

/**
 * Vị trí các lần `cum` xuất hiện trong `van` theo RANH GIỚI TOKEN: nếu đầu cụm là chữ/số thì ký tự ngay trước không được là chữ/số;
 * nếu cuối cụm là chữ/số thì ký tự ngay sau không được là chữ/số ("3 ngày" không nằm trong "13 ngày", "82" không nằm trong "182").
 * Cụm bắt đầu (kết thúc) bằng số thì đầu (cuối) cụm cũng không được dính vào token số trọn vẹn ("5 mg" không nằm trong "2.5 mg").
 */
export function viTriCum(van: string, cum: string): number[] {
  const ra: number[] = [];
  if (!cum) return ra;
  const dau = laKyTuToken(cum[0]), cuoi = laKyTuToken(cum[cum.length - 1]);
  const dauSo = laSoGac(cum[0]), cuoiSo = laSoGac(cum[cum.length - 1]);
  for (let i = van.indexOf(cum); i >= 0; i = van.indexOf(cum, i + 1)) {
    if (dau && i > 0 && laKyTuToken(van[i - 1])) continue;
    if (dauSo && i > 0 && NOI_SO_TRUOC.test(van.slice(0, i))) continue;
    if (cuoi && laKyTuToken(van[i + cum.length])) continue;
    if (cuoiSo && NOI_SO_SAU.test(van.slice(i + cum.length))) continue;
    ra.push(i);
  }
  return ra;
}
export const coCum = (van: string, cum: string) => viTriCum(van, cum).length > 0;

/** `cum` có nằm trong `van` (theo ranh giới token) ở chỗ không bị phủ nhận ngay phía trước (trừ khi chính `cum` bắt đầu bằng phủ định). */
export function timCum(van: string, cum: string): boolean {
  if (!cum) return false;
  const kiemPhuDinh = !batDauPhuDinh(cum);
  return viTriCum(van, cum).some(i => !kiemPhuDinh || !phuDinhTruoc(van.slice(0, i), cum));
}

/**
 * Cụm `cam` (cụm cấm) có trúng chữ `goc` không: so cả dạng chữ lẫn dạng đã chuẩn hóa số ("hai ngày" trúng cụm cấm "2 ngày"), theo ranh giới
 * token ("82" không trúng "mạch 182") và có xét phủ định (cụm cấm "có đau ngực" không trúng "không có đau ngực"; cụm cấm tự bắt đầu bằng
 * phủ định thì không xét). Bộ chấm và loader dùng chung hàm này.
 */
export function cumCamTrung(goc: string, cam: string): boolean {
  const van = chuanHoaCum(goc), vanSo = chuanHoaSo(goc), k = chuanHoaCum(cam);
  return !!k && DANG_SO.some(f => timCum(f(van), f(k)) || timCum(f(vanSo), f(chuanHoaSo(cam))));
}
