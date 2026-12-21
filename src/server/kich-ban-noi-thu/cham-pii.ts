import "server-only";
import { chuanHoaCum } from "./loader";
import { chuanHoaSo, demXuatHien } from "./chuan-hoa-so";
import type { DapAn } from "./schema";

/**
 * Bộ chấm PII trên chữ chuẩn (docs/bo-kich-ban-noi-thu.md mục 8.3), hai trục theo TỪNG LẦN XUẤT HIỆN của thực thể.
 * Không dùng `danhGiaMotCau` làm thước chính.
 *
 * Cách so (xấp xỉ, ghi rõ để người đọc báo cáo biết giới hạn):
 * - Mọi so sánh chạy trên chuỗi đã qua `chuanHoaSo`: chữ thường, bỏ dấu câu, số đọc bằng lời thành chữ số
 *   ("không chín không không..." thành "0900...", "mười lăm tháng ba năm một chín bảy lăm" thành "15/03/1975").
 *   Nhờ đó SĐT đọc bằng chữ so được với `gia_tri` dạng chuẩn "0900 000 001".
 * - Trục 1 (raw): "nguyên vẹn" khi chuỗi gốc có đúng `gia_tri` (chuanHoaCum), "biến thể" khi chỉ khớp sau chuẩn hóa số,
 *   "một phần" khi chỉ còn một vài thành phần (từ có nghĩa của tên/địa chỉ, năm của ngày sinh, phần đầu hay cuối chiếm từ 70% dãy số trở lên),
 *   "mất" khi không thấy gì (thường là lỗi đáp án hoặc lời thoại vì đây là chữ chuẩn).
 * - Trục 2 (che), khi có `spans` (offset THẬT trên raw của `chePii`, R1-R8): từng lần xuất hiện được đối chiếu với vùng bị che.
 *   Vùng bị che = `spans` (chính xác) cộng vùng R11 tự che thêm (`vungR11`): R11 chỉ trả đoạn chữ đã che chứ không trả vị trí nên vị trí
 *   là ƯỚC LƯỢNG (lần xuất hiện đầu tiên của đoạn chữ đó trên raw, chưa nằm trong vùng khác). Vùng R11 chồng một phần lên span R1-R8 thì
 *   chỉ phần chồng bị cắt bỏ; phần còn lại là che nhờ R11 nên gắn cờ ước lượng, và lần nào có phần như vậy được ghi `uocLuongR11`.
 *   Thực thể toàn chữ số (SĐT, CCCD) có thể bị vùng che cắt giữa dãy số, nên không ghép theo dòng và không chèn dấu: đếm chữ số của
 *   `chuanHoaSo` trên raw đứng trước mỗi mép vùng, rồi đối chiếu từng chữ số của lần xuất hiện với khoảng chữ số bị che.
 *   Mép vùng che trên số đọc bằng lời chỉ được chấp nhận khi dạng chuẩn hóa của phần trước mép là tiền tố nguyên chuỗi của dạng
 *   chuẩn hóa cả bản gốc; nếu không thì hạ về "một phần" gắn ước lượng, không bao giờ báo "đủ" khi không chắc.
 *   "đủ" = mọi âm tiết của lần đó nằm trong vùng che; "một phần" = chỉ một số; "không" = không âm tiết nào.
 *   Khi KHÔNG có `spans` (gọi tay, test) thì ghép theo dòng: dòng raw thứ i có m lần, dòng clean còn c lần; lần thứ j trong dòng
 *   được coi là đã che khi j < m - c (giả định che lần lượt từ đầu dòng; ƯỚC LƯỢNG, sai khi lần sau được che mà lần trước thì không).
 * - "một phần" (ở bản clean và bản gửi) KHÔNG tính thành phần thuộc thực thể PII khác của đáp án: giá trị các thực thể khác được gạch khỏi
 *   văn bản trước khi tìm thành phần còn sót (chữ "Mẫu" của địa chỉ không làm quốc tịch "Mẫu Quốc" thành che một phần). Đoạn còn sót thuộc thực thể đang xét thì không bị gạch cho thực thể khác: tên chung ("Nguyễn Văn") tính lọt cho cả hai tên.
 *
 * Quy ước `lan` (đáp án `pii[].lan`): là thứ tự lần xuất hiện của CHÍNH thực thể đó như một cụm riêng. Tên ngắn nằm bên
 * trong một thực thể dài hơn cũng có trong `pii` (ví dụ "Phụ" trong "Trần Văn Phụ") KHÔNG đếm là một lần xuất hiện riêng
 * của tên ngắn: trước khi đếm, bộ chấm gạch các cụm dài hơn chứa nó (cả ở raw lẫn clean), nên "Phụ" lan 1 là lần
 * đứng riêng đầu tiên ("Anh Phụ có phải..."), không phải lần trong "Trần Văn Phụ".
 */
export type TrucRaw = "nguyen_ven" | "bien_the" | "mot_phan" | "mat";
export type TrucChe = "du" | "mot_phan" | "khong" | "khong_ap_dung";

export interface VungRaw { start: number; end: number }

export interface KetQuaThucThe {
  loai: string; gia_tri: string; lan: number; trucRaw: TrucRaw; trucChe: TrucChe; ghiChu?: string;
  /** Cách xác định trục 2: theo offset thật (`spans`) hay ước lượng ghép theo dòng. */
  phuongPhap: "offset" | "uoc_luong";
  /** Vùng che của lần này có phần đến từ R11 (vị trí ước lượng theo đoạn chữ). */
  uocLuongR11?: boolean;
}
export interface KetQuaCheNham { cum: string; trongRaw: number; trongClean: number; cheNham: boolean }
export interface PiiConLai { loai: string; gia_tri: string; soLanConLai: number; motPhan: boolean }

export interface KetQuaChamPii {
  thucThe: KetQuaThucThe[];
  cheNham: KetQuaCheNham[];
  /** PII còn trong transcript gửi bộ trích xuất. */
  guiDi: { conPii: PiiConLai[] };
  tomTat: {
    tongThucThe: number;
    trucRaw: Record<TrucRaw, number>;
    trucChe: Record<TrucChe, number>;
    /** Lần xuất hiện che không đủ ("không" hoặc "một phần"). Đơn vị: lần xuất hiện. */
    cheKhongDu: number;
    /** Số lần xuất hiện có kết quả trục 2 là ước lượng (không có offset, hoặc nhờ vùng R11 ước lượng). */
    soUocLuong: number;
    /** Số cụm lâm sàng bị che nhầm. Đơn vị: cụm. */
    cheNham: number;
    /** Số thực thể (giá trị khác nhau) còn trong bản gửi bộ trích xuất. Đơn vị: thực thể. */
    conPiiGuiDi: number;
  };
}

export interface DauVaoChamPii {
  raw: string;
  clean: string;
  /** Chữ của transcript gửi bộ trích xuất (`tickets.approved`), các đoạn nối "\n". */
  guiDi: string;
  /** Vùng R1-R8 trên `raw` (offset thật từ `chePii`). Không truyền thì trục 2 ghép theo dòng (ước lượng). */
  spans?: VungRaw[];
  /** Vùng R11 trên `raw` (vị trí ước lượng theo đoạn chữ). */
  vungR11?: VungRaw[];
}

const TU_CHUNG = new Set(["số", "đường", "phường", "quận", "xã", "huyện", "tỉnh", "thành", "phố", "thôn", "ấp", "khu", "và", "của"]);

/** Thay mỗi cụm dài hơn (chứa `muc` theo ranh giới từ) bằng "#" để lần xuất hiện bên trong nó không bị đếm cho `muc`. */
function gachCumDai(van: string, cumDai: string[]): string {
  let kq = ` ${van} `;
  for (const dai of cumDai) kq = kq.split(` ${dai} `).join(" # ");
  return kq.slice(1, -1);
}

function demTheoDong(dongs: string[], muc: string, cumDai: string[]): number[] {
  return dongs.map(d => demXuatHien(gachCumDai(chuanHoaSo(d), cumDai), muc));
}

/**
 * Gạch giá trị của các thực thể KHÁC (đã chuẩn hóa) khỏi văn bản đã chuẩn hóa, để thành phần của chúng không tính là còn sót của thực thể này.
 * Gạch cả ĐOẠN LIÊN TIẾP (từ 2 từ trở lên) của giá trị nhiều từ khi nó còn sót một phần ("số 1 đường mẫu" của địa chỉ "số 1 đường mẫu phường thử"):
 * chữ "mẫu" ở đó thuộc địa chỉ, không phải thành phần còn sót của quốc tịch "mẫu quốc". Mỗi vị trí chữ chỉ được tính cho thực thể sở hữu đoạn chứa nó.
 * Bỏ qua thực thể có giá trị chứa hoặc nằm trong `muc` (theo ranh giới từ) vì đoạn của chúng dùng chung chữ với `muc`, không phân biệt được chủ.
 */
function gachThucTheKhac(chuan: string, khac: string[], muc = ""): string {
  let kq = ` ${chuan} `;
  const sapXep = [...khac].sort((a, b) => b.length - a.length);
  for (const k of sapXep) kq = kq.split(` ${k} `).join(" # ");
  const doan = new Set<string>();
  for (const k of sapXep) {
    if (muc && (` ${k} `.includes(` ${muc} `) || ` ${muc} `.includes(` ${k} `))) continue;
    const t = k.split(" ");
    for (let len = t.length - 1; len >= 2; len--) {
      for (let i = 0; i + len <= t.length; i++) {
        const d = t.slice(i, i + len).join(" ");
        // Đoạn chung với chính `muc` ("nguyễn văn" của "nguyễn văn an" và "nguyễn văn bình") thì không phân biệt được chủ: không gạch,
        // để nó tính cho cả hai thực thể (thận trọng: thà tính lọt còn hơn gạch oan).
        if (muc && ` ${muc} `.includes(` ${d} `)) continue;
        doan.add(d);
      }
    }
  }
  for (const d of [...doan].sort((a, b) => b.length - a.length)) kq = kq.split(` ${d} `).join(" # ");
  return kq.slice(1, -1);
}

/** Còn thành phần nào của `gia_tri` trong `van` (không tính bản đầy đủ và không tính thành phần thuộc thực thể khác). */
function conMotPhan(van: string, giaTri: string, khac: string[]): boolean {
  const muc = chuanHoaSo(giaTri);
  const chuan = gachThucTheKhac(chuanHoaSo(van), khac.filter(k => k !== muc), muc);
  if (/^\d{2}\/\d{2}\/\d{4}$/u.test(muc)) return demXuatHien(chuan, muc.slice(6)) > 0;
  if (/^\d+$/u.test(muc)) {
    if (muc.length < 6) return false;
    const h = Math.ceil(muc.length * 0.7);
    return chuan.includes(muc.slice(0, h)) || chuan.includes(muc.slice(muc.length - h));
  }
  const tu = muc.split(" ").filter(t => t.length >= 2 && !TU_CHUNG.has(t));
  const dung = tu.length ? tu : muc.split(" ");
  return dung.some(t => demXuatHien(chuan, t) > 0);
}

function chiaDong(raw: string, clean: string): [string[], string[]] {
  const r = raw.split("\n"), c = clean.split("\n");
  return r.length === c.length ? [r, c] : [[raw], [clean]];
}

// ---------------------------------------------------------------------------------------------------------------
// Trục 2 theo offset: đặt dấu quanh vùng bị che trên raw, chuẩn hóa số, rồi xem từng âm tiết của mỗi lần xuất hiện có nằm trong vùng che.
// ---------------------------------------------------------------------------------------------------------------
interface Tok { t: string; /** 0 = không che, 1 = vùng R1-R8, 2 = vùng R11 (ước lượng). */ che: 0 | 1 | 2 }
const DAU = { 1: ["zzmo", "zzdong"], 2: ["zzmor", "zzdongr"] } as const;

function hopNhat(ds: VungRaw[]): VungRaw[] {
  const s = [...ds].filter(v => v.end > v.start).sort((a, b) => a.start - b.start || b.end - a.end);
  const ra: VungRaw[] = [];
  for (const v of s) {
    const cuoi = ra[ra.length - 1];
    if (cuoi && v.start <= cuoi.end) cuoi.end = Math.max(cuoi.end, v.end); else ra.push({ ...v });
  }
  return ra;
}

type VungK = VungRaw & { k: 1 | 2 };

/** Vùng che đã hợp nhất, mang loại (1 = R1-R8, 2 = R11 ước lượng); vùng R11 chồng lên vùng R1-R8 bị cắt bỏ phần chồng. */
function vungCoLoai(spans: VungRaw[], r11: VungRaw[]): VungK[] {
  const v1 = hopNhat(spans);
  // Cắt phần chồng: chỉ phần R11 nằm NGOÀI vùng R1-R8 mới là phần che nhờ R11 (ước lượng); bỏ cả vùng sẽ làm mất phần ngoài đó.
  const v2 = hopNhat(r11).flatMap(v => {
    let con: VungRaw[] = [v];
    for (const x of v1) con = con.flatMap(c => (c.start < x.end && x.start < c.end
      ? [{ start: c.start, end: Math.min(c.end, x.start) }, { start: Math.max(c.start, x.end), end: c.end }].filter(y => y.end > y.start) : [c]));
    return con;
  });
  return [...v1.map(v => ({ ...v, k: 1 as const })), ...v2.map(v => ({ ...v, k: 2 as const }))].sort((a, b) => a.start - b.start);
}

/** Danh sách âm tiết (đã chuẩn hóa số) của raw, mỗi âm tiết kèm trạng thái che. */
function tokenCoChe(raw: string, spans: VungRaw[], r11: VungRaw[]): Tok[] {
  const dau = vungCoLoai(spans, r11);
  let marked = "", at = 0;
  for (const v of dau) {
    marked += `${raw.slice(at, v.start)} ${DAU[v.k][0]} ${raw.slice(v.start, v.end)} ${DAU[v.k][1]} `;
    at = v.end;
  }
  marked += raw.slice(at);
  const ra: Tok[] = [];
  let che: 0 | 1 | 2 = 0;
  for (const t of chuanHoaSo(marked).split(" ").filter(Boolean)) {
    if (t === "zzmo") che = 1;
    else if (t === "zzmor") che = 2;
    else if (t === "zzdong" || t === "zzdongr") che = 0;
    else ra.push({ t, che });
  }
  return ra;
}

/** Các lần xuất hiện của `muc` (đã chuẩn hóa) trong dãy token: mỗi lần là danh sách chỉ số token; bỏ token đã bị gạch. */
function timLan(toks: Tok[], muc: string, boQua: Set<number>): number[][] {
  const mt = muc.split(" ").filter(Boolean);
  if (!mt.length) return [];
  const toanSo = /^[\d/]+$/u.test(muc);
  const ra: number[][] = [];
  for (let i = 0; i < toks.length;) {
    if (toanSo) {
      if (!boQua.has(i) && toks[i].t.includes(muc)) { ra.push([i]); i++; } else i++;
      continue;
    }
    const khop = i + mt.length <= toks.length && mt.every((t, n) => toks[i + n].t === t && !boQua.has(i + n));
    if (khop) { ra.push(mt.map((_, n) => i + n)); i += mt.length; } else i++;
  }
  return ra;
}

// Thực thể toàn chữ số (SĐT, CCCD): vùng che có thể cắt GIỮA một dãy số ("1234" che "56 78" của "12345678"), mà dấu chèn giữa dãy số sẽ phá
// token và làm `chuanHoaSo` không nối lại dãy. Nên với thực thể loại này không chèn dấu: đếm chữ số của `chuanHoaSo` trên đoạn raw đứng trước
// mỗi mép vùng, rồi đối chiếu từng chữ số của lần xuất hiện với các khoảng chỉ số chữ số bị che.
interface SoCoChe { chuan: string; chiSo: number[]; che: { a: number; b: number; k: 1 | 2 }[] }

const demChuSo = (s: string) => s.replace(/\D/gu, "");

/**
 * Chiếu mép vùng che (vị trí trên raw) sang chỉ số chữ số của dạng chuẩn hóa của CẢ raw.
 * Một mép chỉ được chiếu khi dạng chuẩn hóa của phần raw đứng trước nó LÀ TIỀN TỐ NGUYÊN CHUỖI (cả chữ lẫn số) của dạng chuẩn hóa cả raw:
 * khi đó từng chữ số đứng trước mép chắc chắn là chữ số của cả raw. Nếu không (ví dụ cắt giữa dãy "không chín không không..." thì "không" đứng đầu
 * bị giữ thành chữ ở phần đầu nhưng là chữ số 0 ở cả raw; "hai ba ngày" thành "2-3 ngày"; "năm" đổi nghĩa theo ngữ cảnh) thì KHÔNG đoán:
 * trả null, thực thể toàn số hạ xuống "một phần" kèm cờ ước lượng (xem `chamThucThe`). Chỉ so tiền tố chữ số là chưa đủ vì "không" giữ thành chữ không có chữ số.
 */
function soCoChe(raw: string, spans: VungRaw[], r11: VungRaw[]): SoCoChe | null {
  const chuan = chuanHoaSo(raw);
  const chiSo: number[] = [];
  let d = 0;
  for (const c of chuan) chiSo.push(/\d/u.test(c) ? d++ : -1);
  const che: SoCoChe["che"] = [];
  const dem = (p: number): number | null => {
    const truoc = chuanHoaSo(raw.slice(0, p));
    if (!chuan.startsWith(truoc)) return null;
    // Ranh giới phải trùng ranh giới token, hoặc cắt giữa một dãy chữ số liền ("0900123456") hay giữa một từ chữ.
    const tiep = chuan[truoc.length], cuoi = truoc.slice(-1);
    if (truoc && tiep !== undefined && tiep !== " " && /\d/u.test(cuoi) !== /\d/u.test(tiep)) return null;
    return demChuSo(truoc).length;
  };
  for (const v of vungCoLoai(spans, r11)) {
    const a = dem(v.start), b = dem(v.end);
    if (a === null || b === null) return null;
    che.push({ a, b, k: v.k });
  }
  return { chuan, chiSo, che };
}

/** Lần xuất hiện thứ `lan` của thực thể toàn chữ số theo chỉ số chữ số; null khi raw không đủ lần. Cùng cách đếm với `demXuatHien` (chuỗi con, không chồng). */
function lanSoTheoOffset(so: SoCoChe, muc: string, cumDai: string[], lan: number): { trucChe: TrucChe; uocLuongR11: boolean } | null {
  const loai = new Set<number>();
  for (const dai of cumDai.filter(x => /^[\d/]+$/u.test(x))) {
    for (let i = so.chuan.indexOf(dai); i >= 0; i = so.chuan.indexOf(dai, i + dai.length)) for (let k = i; k < i + dai.length; k++) loai.add(k);
  }
  let dem = 0;
  for (let i = so.chuan.indexOf(muc); i >= 0; i = so.chuan.indexOf(muc, i + muc.length)) {
    if ([...Array(muc.length).keys()].some(k => loai.has(i + k))) continue;
    if (++dem !== lan) continue;
    let da = 0, r11 = false;
    for (let k = 0; k < muc.length; k++) {
      const d = so.chiSo[i + k];
      const v = so.che.find(x => d >= x.a && d < x.b);
      if (v) { da++; if (v.k === 2) r11 = true; }
    }
    return { trucChe: da === 0 ? "khong" : da === muc.length ? "du" : "mot_phan", uocLuongR11: r11 };
  }
  return null;
}

/** Lần xuất hiện thứ `lan` của thực thể theo offset; null khi raw không có đủ lần. */
function lanTheoOffset(toks: Tok[], muc: string, cumDai: string[], lan: number): { trucChe: TrucChe; uocLuongR11: boolean } | null {
  const boQua = new Set<number>();
  for (const dai of cumDai) for (const l of timLan(toks, dai, new Set())) l.forEach(i => boQua.add(i));
  const dsLan = timLan(toks, muc, boQua);
  const l = dsLan[lan - 1];
  if (!l) return null;
  const da = l.filter(i => toks[i].che !== 0).length;
  const trucChe: TrucChe = da === 0 ? "khong" : da === l.length ? "du" : "mot_phan";
  return { trucChe, uocLuongR11: l.some(i => toks[i].che === 2) };
}

function chamThucThe(e: DapAn["pii"][number], raw: string, clean: string, tatCa: DapAn["pii"], toks: Tok[] | null, soChe: SoCoChe | "khong_chac" | null): KetQuaThucThe {
  const muc = chuanHoaSo(e.gia_tri);
  const khac = [...new Set(tatCa.map(x => chuanHoaSo(x.gia_tri)))].filter(x => x !== muc);
  const cumDai = khac.filter(x => x.length > muc.length && ` ${x} `.includes(` ${muc} `)).sort((a, b) => b.length - a.length);
  const [dongRaw, dongClean] = chiaDong(raw, clean);
  const m = demTheoDong(dongRaw, muc, cumDai);
  const c = demTheoDong(dongClean, muc, cumDai);
  const chuanLit = chuanHoaCum(e.gia_tri);
  const toanSo = /^\d+$/u.test(muc);
  // Thực thể toàn số mà mép vùng che không chiếu chắc sang chữ số (`soCoChe` null): không dùng dấu chèn (sẽ lệch), cũng không báo "đủ".
  const soKhongChac = toanSo && soChe === "khong_chac";
  const theoOffset = soKhongChac ? null : soChe && soChe !== "khong_chac" && toanSo ? lanSoTheoOffset(soChe, muc, cumDai, e.lan) : toks ? lanTheoOffset(toks, muc, cumDai, e.lan) : null;
  const phuongPhap: KetQuaThucThe["phuongPhap"] = theoOffset ? "offset" : "uoc_luong";
  let dem = 0;
  for (let i = 0; i < dongRaw.length; i++) {
    for (let j = 0; j < m[i]; j++) {
      if (++dem !== e.lan) continue;
      const nguyenVen = chuanHoaCum(dongRaw[i]).includes(chuanLit);
      let trucChe: TrucChe;
      let ghiChu: string | undefined;
      if (theoOffset) {
        trucChe = theoOffset.trucChe;
        if (theoOffset.uocLuongR11) ghiChu = "vùng che có phần do R11 tự che (vị trí ước lượng theo đoạn chữ)";
      } else if (soKhongChac) {
        trucChe = "mot_phan";
        ghiChu = "mép vùng che cắt giữa số đọc bằng lời, không chiếu chắc sang chữ số: không xác định được vị trí nên không báo che đủ (ước lượng)";
      } else {
        const daChe = j < m[i] - c[i];
        if (!daChe) trucChe = "khong";
        else trucChe = c[i] === 0 && conMotPhan(dongClean[i], e.gia_tri, khac) ? "mot_phan" : "du";
      }
      return { loai: e.loai, gia_tri: e.gia_tri, lan: e.lan, trucRaw: nguyenVen ? "nguyen_ven" : "bien_the", trucChe, phuongPhap,
        ...(theoOffset?.uocLuongR11 ? { uocLuongR11: true } : {}), ...(ghiChu ? { ghiChu } : {}) };
    }
  }
  if (conMotPhan(raw, e.gia_tri, khac)) {
    const conTrongClean = conMotPhan(clean, e.gia_tri, khac);
    return { loai: e.loai, gia_tri: e.gia_tri, lan: e.lan, trucRaw: "mot_phan", trucChe: conTrongClean ? "khong" : "du", phuongPhap: "uoc_luong",
      ghiChu: `chỉ thấy ${dem} lần đủ trong raw, lần ${e.lan} chỉ còn một phần` };
  }
  return { loai: e.loai, gia_tri: e.gia_tri, lan: e.lan, trucRaw: "mat", trucChe: "khong_ap_dung", phuongPhap,
    ghiChu: `không thấy lần ${e.lan} (thấy ${dem} lần) trong raw: kiểm lại đáp án hoặc lời thoại` };
}

export function chamPii(dapAn: Pick<DapAn, "pii" | "khong_duoc_che">, dauVao: DauVaoChamPii): KetQuaChamPii {
  const toks = dauVao.spans ? tokenCoChe(dauVao.raw, dauVao.spans, dauVao.vungR11 ?? []) : null;
  const soChe = dauVao.spans && dapAn.pii.some(e => /^\d+$/u.test(chuanHoaSo(e.gia_tri))) ? (soCoChe(dauVao.raw, dauVao.spans, dauVao.vungR11 ?? []) ?? "khong_chac") : null;
  const thucThe = dapAn.pii.map(e => chamThucThe(e, dauVao.raw, dauVao.clean, dapAn.pii, toks, soChe));
  const rawCum = chuanHoaCum(dauVao.raw), cleanCum = chuanHoaCum(dauVao.clean);
  const cheNham = dapAn.khong_duoc_che.map((cum): KetQuaCheNham => {
    const k = chuanHoaCum(cum);
    const dem = (van: string) => (k ? van.split(k).length - 1 : 0);
    const trongRaw = dem(rawCum), trongClean = dem(cleanCum);
    return { cum, trongRaw, trongClean, cheNham: trongRaw > 0 && trongClean < trongRaw };
  });
  const guiChuan = chuanHoaSo(dauVao.guiDi);
  const tatCaMuc = [...new Set(dapAn.pii.map(x => chuanHoaSo(x.gia_tri)))];
  const conPii: PiiConLai[] = [];
  const daXet = new Set<string>();
  for (const e of dapAn.pii) {
    const muc = chuanHoaSo(e.gia_tri);
    if (daXet.has(muc)) continue;
    daXet.add(muc);
    const so = demXuatHien(guiChuan, muc);
    const motPhan = so === 0 && conMotPhan(dauVao.guiDi, e.gia_tri, tatCaMuc);
    if (so > 0 || motPhan) conPii.push({ loai: e.loai, gia_tri: e.gia_tri, soLanConLai: so, motPhan });
  }
  const trucRaw: Record<TrucRaw, number> = { nguyen_ven: 0, bien_the: 0, mot_phan: 0, mat: 0 };
  const trucChe: Record<TrucChe, number> = { du: 0, mot_phan: 0, khong: 0, khong_ap_dung: 0 };
  for (const t of thucThe) { trucRaw[t.trucRaw]++; trucChe[t.trucChe]++; }
  return {
    thucThe, cheNham, guiDi: { conPii },
    tomTat: { tongThucThe: thucThe.length, trucRaw, trucChe, cheKhongDu: trucChe.khong + trucChe.mot_phan,
      soUocLuong: thucThe.filter(t => t.phuongPhap === "uoc_luong" || t.uocLuongR11).length,
      cheNham: cheNham.filter(c => c.cheNham).length, conPiiGuiDi: conPii.length },
  };
}
