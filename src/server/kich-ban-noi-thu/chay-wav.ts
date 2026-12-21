import "server-only";
import { proxySttVoice } from "@/lib/stt/proxy";
import { getDemoClinicalActor } from "@/server/clinical/encounter-context";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sha256Wav } from "./doc-wav";
import { chamStt } from "./cham-stt";
import { chamNguoiNoiTho, chamVai } from "./cham-vai";
import { chamKichBan, lyDoKhongCham, tinhTacDong, type BanThuDaCham, type BanThuKhongCham, type NhanhSttDaCham } from "./bao-cao";
import { chayKichBan, type DuongPii, type TuyChonChay } from "./dieu-phoi";
import { docKichBan, docManifest, hashDapAn, trangThaiDuyet } from "./loader";
import { dungKetQuaTuPhan, phatLaiWav, SEGMENT_FRAMES, taoFetchNoiBo, type KetQuaPhatLai, type TuyChonPhatLai } from "./phat-lai";
import { dapAnSchema, type DapAn, type KichBan, type Manifest } from "./schema";

/**
 * Chạy bộ kịch bản theo manifest bản thu (docs/bo-kich-ban-noi-thu.md mục 4.3, 8.4, 10): phát lại WAV qua STT, chấm STT và vai,
 * rồi chạy PII và trích xuất trên chữ STT, so với lần chạy trên chữ chuẩn.
 * Chỉ đọc WAV từ `temp-1/` hoặc `data/giong-noi/` (hoặc thư mục chỉ định); cache chỉ lưu chữ và kết quả STT, không lưu audio.
 */

export const THU_MUC_WAV_MAC_DINH = ["temp-1", "data/giong-noi"];
export const THU_MUC_CACHE_STT = ".tmp/cham-kich-ban/cache-stt";
/** Đổi khi đổi nghĩa của kết quả đã cache (hình dạng `KetQuaPhatLai` hoặc cách ghép chữ), để cache cũ không bị dùng nhầm. */
export const PHIEN_BAN_CACHE = "cache-stt-3";

/** Nhánh xin so giọng bác sĩ: chỉ có giọng, chỉ không giọng, hoặc cả hai. */
export type GiongChon = "co" | "khong" | "ca-hai";

export interface TuyChonChayWav {
  /** Thư mục tìm WAV, theo thứ tự; mặc định `temp-1/` rồi `data/giong-noi/`. */
  thuMucWav?: string[];
  /** Bộ kịch bản đã đọc (test); mặc định `docKichBan()`. */
  kichBan?: KichBan[];
  giong?: GiongChon;
  /** true: không đọc cache (vẫn ghi lại kết quả mới). */
  boCache?: boolean;
  thuMucCache?: string;
  /** Hàm phát lại, tiêm để test dùng STT giả; mặc định `phatLaiWav` (backend thật). */
  phatLai?: (nguon: Uint8Array, tuyChon: TuyChonPhatLai) => Promise<KetQuaPhatLai>;
  sendPython?: typeof fetch;
  tocDo?: TuyChonPhatLai["tocDo"];
  /** Đọc `model_id` và `revision` từ `/health` của backend (tiêm để test); mặc định gọi backend thật. null = không xác minh được mô hình. */
  docHealth?: () => Promise<MoHinhStt | null>;
  /** Sha256 nội dung file hotword mà backend đọc mỗi lần nhận dạng (tiêm để test); mặc định đọc cùng đường backend dùng. null = không đọc được: không dùng cache. */
  docHotword?: () => string | null;
  /** Dấu vết giọng bác sĩ đã đăng ký ở backend (GET /voices/{id}: created_at, speech_seconds), đổi khi đăng ký lại (tiêm để test). null = không đọc được: nhánh có giọng không dùng cache. */
  docGiong?: () => Promise<string | null>;
  duongPii?: DuongPii;
  ner?: TuyChonChay["ner"];
}

export interface KetQuaChayWav {
  banThu: BanThuDaCham[];
  banThuKhongCham: BanThuKhongCham[];
  /** Có nhánh phát lại lỗi vì backend STT không sẵn sàng (script dùng để báo gợi ý chạy backend và thoát mã khác 0). */
  backendHong: string | null;
}

/** Mô hình STT backend đang chạy (từ `/health`); là một phần khóa cache để đổi mô hình thì cache cũ không bị dùng nhầm. */
export interface MoHinhStt { modelId: string; revision: string }

const thongBao = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Đường file hotword backend dùng: env `STT_HOTWORDS_FILE` nếu có, không thì `config/stt-hotwords.json` ở gốc dự án (stt/terminology.py). */
export function duongHotword(): string {
  return process.env.STT_HOTWORDS_FILE || path.join(process.cwd(), "config", "stt-hotwords.json");
}

/** Sha256 nội dung file hotword (backend đọc lại mỗi lần nhận dạng nên đổi file là đổi chữ). Không đọc được thì null. */
export function docSha256Hotword(): string | null {
  try { return createHash("sha256").update(fs.readFileSync(duongHotword())).digest("hex"); } catch { return null; }
}

/**
 * Dấu vết giọng bác sĩ đã đăng ký, đọc qua cùng đường proxy với phát lại (chỉ GET, không ghi). Đăng ký lại làm đổi `created_at`.
 * Chưa đăng ký thì "chua-dang-ky". Không đọc được thì null.
 */
export async function docGiongThat(sendPython?: typeof fetch): Promise<string | null> {
  try {
    const r = await proxySttVoice(new Request("http://noi-bo.local/voices", { method: "GET" }), getDemoClinicalActor().doctorId, sendPython ?? fetch);
    const g = await r.json() as { enrolled?: unknown; created_at?: unknown; speech_seconds?: unknown };
    if (!r.ok) return null;
    if (g.enrolled === false) return "chua-dang-ky";
    return g.enrolled === true && typeof g.created_at === "string" ? `${g.created_at}|${String(g.speech_seconds)}` : null;
  } catch { return null; }
}

/** Danh sách file manifest từ một đường dẫn: file thì chính nó, thư mục thì mọi `*.manifest.json` (sắp xếp). */
export function lietKeManifest(duongDan: string): string[] {
  const st = fs.statSync(duongDan);
  if (st.isFile()) return [duongDan];
  return fs.readdirSync(duongDan).filter(f => f.endsWith(".manifest.json")).sort().map(f => path.join(duongDan, f));
}

/** Đáp án có hiệu lực của bản thu: `dap_an` của kịch bản, các phần có trong `dap_an_ghi_de` thay thế phần tương ứng (ghép theo phần cấp 1). */
export function dapAnHieuLuc(kb: KichBan, m: Manifest): DapAn {
  if (!m.dap_an_ghi_de) return kb.dap_an;
  const ghep = Object.fromEntries(Object.entries(m.dap_an_ghi_de).filter(([, v]) => v !== undefined));
  return dapAnSchema.parse({ ...kb.dap_an, ...ghep });
}

type CauHinhStt = KetQuaPhatLai["cauHinh"];

/**
 * Khóa cache: sha256 audio, cấu hình STT (gồm tốc độ phát, `model_id` và `revision` của backend lấy từ `/health`), phiên bản cache
 * và `phien_ban_cau_hinh` của manifest; cộng sha256 file hotword (backend đọc lại mỗi lần nhận dạng) và dấu vết giọng bác sĩ đã đăng ký (nhánh có giọng).
 */
export function khoaCacheStt(sha256: string, cauHinh: CauHinhStt, phienBanCauHinh?: Record<string, string>, ngoai: { hotword?: string; giong?: string } = {}): string {
  const pb = Object.keys(phienBanCauHinh ?? {}).sort().map(k => [k, (phienBanCauHinh as Record<string, string>)[k]]);
  const tho = JSON.stringify({ phienBan: PHIEN_BAN_CACHE, sha256, denoise: cauHinh.denoise, latency: cauHinh.latency, coGiong: cauHinh.coGiong, segmentFrames: cauHinh.segmentFrames, tocDo: cauHinh.tocDo, modelId: cauHinh.modelId, revision: cauHinh.revision, phienBanCauHinh: pb, hotword: ngoai.hotword ?? null, giong: ngoai.giong ?? null });
  return createHash("sha256").update(tho, "utf8").digest("hex");
}

/** Phần của `KetQuaPhatLai` được cache: chỉ kết quả STT thô, không có chữ ghép/đã gán vai (dựng lại khi đọc cache). */
type KetQuaTho = Omit<KetQuaPhatLai, "chuTheoNguoiNoi" | "chuDaGanVai" | "ketQuaVaiTro">;

function docCache(thuMuc: string, khoa: string, sha256: string, cauHinh: CauHinhStt): KetQuaPhatLai | null {
  try {
    const f = JSON.parse(fs.readFileSync(path.join(thuMuc, `${khoa}.json`), "utf8")) as { phienBan?: string; ketQua?: KetQuaTho };
    const k = f.ketQua;
    if (f.phienBan !== PHIEN_BAN_CACHE || !k || k.sha256 !== sha256 || !Array.isArray(k.phanTho)) return null;
    if (k.cauHinh?.coGiong !== cauHinh.coGiong || k.cauHinh?.segmentFrames !== cauHinh.segmentFrames) return null;
    if (k.cauHinh.tocDo !== cauHinh.tocDo || k.cauHinh.modelId !== cauHinh.modelId || k.cauHinh.revision !== cauHinh.revision) return null;
    // Chạy lại đúng bước ghép chữ và gán vai của đường không cache (`phatLaiWav`), để sửa logic đó thì cache không trả chữ cũ.
    return { ...k, ...dungKetQuaTuPhan(k.phanTho, k.giongBacSi ?? null) };
  } catch { return null; }
}

function ghiCache(thuMuc: string, khoa: string, ketQua: KetQuaPhatLai): void {
  try {
    fs.mkdirSync(thuMuc, { recursive: true });
    const tho: Record<string, unknown> = { ...ketQua };
    for (const t of ["chuTheoNguoiNoi", "chuDaGanVai", "ketQuaVaiTro"]) delete tho[t];
    fs.writeFileSync(path.join(thuMuc, `${khoa}.json`), JSON.stringify({ phienBan: PHIEN_BAN_CACHE, ghiLuc: new Date().toISOString(), ketQua: tho }, null, 2), "utf8");
  } catch { /* cache hỏng không làm hỏng lượt chạy */ }
}

const loiBackend = (e: unknown) => /STT_BACKEND_UNAVAILABLE|ECONNREFUSED|fetch failed|ENOTFOUND/u.test(thongBao(e));

/** Đọc mô hình STT từ `/health` (cùng đường với phát lại). Không đọc được hoặc thiếu `model_id`/`revision` thì null: không dùng cache. */
async function docHealthThat(sendPython?: typeof fetch): Promise<MoHinhStt | null> {
  try {
    const r = await taoFetchNoiBo(sendPython ?? fetch)("/api/stt", { cache: "no-store" });
    const h = await r.json() as { model_id?: unknown; revision?: unknown };
    return r.ok && typeof h.model_id === "string" && h.model_id && typeof h.revision === "string" && h.revision ? { modelId: h.model_id, revision: h.revision } : null;
  } catch { return null; }
}

function timWav(ten: string, thuMuc: string[]): string | null {
  for (const d of thuMuc) {
    const f = path.join(d, ten);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
}

/**
 * Chạy mọi manifest. Bản thu không chấm được (thiếu WAV, sai sha256, đáp án ghi đè chưa duyệt hoặc lệch hash, không có kịch bản)
 * vào `banThuKhongCham` kèm lý do; không ném lỗi. Kịch bản chưa duyệt vẫn chấm nhưng `chuaPhaiMoc = true`.
 */
export async function chayTheoManifest(files: string[], tuyChon: TuyChonChayWav = {}): Promise<KetQuaChayWav> {
  const kichBan = tuyChon.kichBan ?? docKichBan();
  const thuMucWav = tuyChon.thuMucWav ?? THU_MUC_WAV_MAC_DINH;
  const thuMucCache = tuyChon.thuMucCache ?? THU_MUC_CACHE_STT;
  const phatLai = tuyChon.phatLai ?? ((nguon, o) => phatLaiWav(nguon, o));
  const giongChon = tuyChon.giong ?? "ca-hai";
  const tocDo = tuyChon.tocDo ?? "nhanh";
  // Đọc `/health` một lần mỗi lượt chạy, và chỉ khi có bản thu cần phát lại.
  let moHinh: MoHinhStt | null | undefined;
  const layMoHinh = async () => (moHinh === undefined ? (moHinh = await (tuyChon.docHealth ?? (() => docHealthThat(tuyChon.sendPython)))()) : moHinh);
  // Hotword và giọng bác sĩ đọc một lần mỗi lượt chạy, chỉ khi có bản thu cần phát lại.
  let hotword: string | null | undefined;
  const layHotword = () => (hotword === undefined ? (hotword = (tuyChon.docHotword ?? docSha256Hotword)()) : hotword);
  let giongDk: string | null | undefined;
  const layGiong = async () => (giongDk === undefined ? (giongDk = await (tuyChon.docGiong ?? (() => docGiongThat(tuyChon.sendPython)))()) : giongDk);
  const duongPii = tuyChon.duongPii ?? "luat";
  const ra: KetQuaChayWav = { banThu: [], banThuKhongCham: [], backendHong: null };

  for (const file of files) {
    const ten = path.basename(file);
    const khongCham = (ma: string, lanThu: number | null, lyDo: string) => { ra.banThuKhongCham.push({ ma, lanThu, file: ten, lyDo }); };
    let m: Manifest;
    try { m = docManifest(file); } catch (e) { khongCham("(không đọc được)", null, thongBao(e)); continue; }
    const kb = kichBan.find(k => k.ma === m.ma_kich_ban);
    if (!kb) { khongCham(m.ma_kich_ban, m.lan_thu, `không có kịch bản "${m.ma_kich_ban}" trong bộ kịch bản`); continue; }
    if (!m.am_thanh) { khongCham(m.ma_kich_ban, m.lan_thu, "manifest chưa có `am_thanh` (chưa có bản thu)"); continue; }
    if (path.basename(m.am_thanh.ten_file) !== m.am_thanh.ten_file) { khongCham(m.ma_kich_ban, m.lan_thu, `am_thanh.ten_file "${m.am_thanh.ten_file}" phải là tên file, không có đường dẫn`); continue; }
    const duongWav = timWav(m.am_thanh.ten_file, thuMucWav);
    if (!duongWav) { khongCham(m.ma_kich_ban, m.lan_thu, `không tìm thấy WAV "${m.am_thanh.ten_file}" trong ${thuMucWav.join(", ")}`); continue; }
    const wav = new Uint8Array(fs.readFileSync(duongWav));
    const sha = sha256Wav(wav);
    if (sha !== m.am_thanh.sha256) { khongCham(m.ma_kich_ban, m.lan_thu, `sha256 của WAV không khớp manifest (file ${sha.slice(0, 12)}..., manifest ${m.am_thanh.sha256.slice(0, 12)}...): không chấm`); continue; }

    // Đáp án có hiệu lực và trạng thái duyệt (mục 4.3).
    let kbHieuLuc = kb;
    let dapAn: DapAn;
    try { dapAn = dapAnHieuLuc(kb, m); } catch (e) { khongCham(m.ma_kich_ban, m.lan_thu, `đáp án ghi đè sai cấu trúc: ${thongBao(e)}`); continue; }
    const daGhiDe = !!m.dap_an_ghi_de;
    if (daGhiDe) {
      if (!m.duyet_dap_an_ban_thu) { khongCham(m.ma_kich_ban, m.lan_thu, "có `dap_an_ghi_de` nhưng chưa có `duyet_dap_an_ban_thu`: không chấm"); continue; }
      if (m.duyet_dap_an_ban_thu.sha256 !== hashDapAn(dapAn)) { khongCham(m.ma_kich_ban, m.lan_thu, "`duyet_dap_an_ban_thu.sha256` không khớp hash đáp án có hiệu lực (đáp án ghi đè đã đổi sau khi duyệt): không chấm"); continue; }
      kbHieuLuc = { ...kb, dap_an: dapAn, duyet_dap_an: m.duyet_dap_an_ban_thu };
    }
    const duyet = trangThaiDuyet(kbHieuLuc);
    const chuChuan = m.chu_chuan ?? dapAn.stt.chu_chuan;

    const kqChuan = chamKichBan(kbHieuLuc, await chayKichBan(kbHieuLuc, { duongPii, ner: tuyChon.ner }));
    const ban: BanThuDaCham = { ma: kb.ma, lanThu: m.lan_thu, maNguoiDoc: m.ma_nguoi_doc, trangThaiDuyet: duyet, chuaPhaiMoc: duyet !== "da_duyet",
      nguonChuChuan: m.chu_chuan !== undefined ? "manifest" : "dap_an", daGhiDeDapAn: daGhiDe, sha256Wav: sha, chuChuan: kqChuan, nhanh: [], nhanhBoQua: [] };

    const dsNhanh = giongChon === "ca-hai" ? [false, true] : [giongChon === "co"];
    const mh = await layMoHinh();
    const hw = layHotword();
    for (const coGiong of dsNhanh) {
      const cauHinh: CauHinhStt = { denoise: "deepfilternet3", latency: "low", coGiong, segmentFrames: SEGMENT_FRAMES, tocDo, modelId: mh?.modelId ?? null, revision: mh?.revision ?? null };
      // Nhánh có giọng: dấu vết giọng đăng ký là một phần khóa; không đọc được thì nhánh có giọng không dùng cache.
      const gd = coGiong ? await layGiong() : null;
      const khoa = khoaCacheStt(sha, cauHinh, m.phien_ban_cau_hinh, { hotword: hw ?? undefined, giong: gd ?? undefined });
      // Không xác minh được mô hình (không có /health), không đọc được file hotword, hoặc (nhánh có giọng) không đọc được trạng thái giọng thì không đọc và không ghi cache.
      const dungCache = !!mh && hw !== null && (!coGiong || gd !== null);
      let kq = tuyChon.boCache || !dungCache ? null : docCache(thuMucCache, khoa, sha, cauHinh);
      const cache = kq !== null;
      if (!kq) {
        if (ra.backendHong) { ban.nhanhBoQua.push({ coGiong, lyDo: `bỏ qua vì backend STT không sẵn sàng (${ra.backendHong})`, loi: true }); continue; }
        try {
          kq = await phatLai(wav, { coGiong, tocDo, sendPython: tuyChon.sendPython });
          if (dungCache) ghiCache(thuMucCache, khoa, kq);
        } catch (e) {
          // Backend hiện không lỗi khi chưa đăng ký giọng bác sĩ (phiên vẫn tạo được, finalize không có voice_match): mọi lỗi ở đây là lỗi thật.
          if (loiBackend(e)) ra.backendHong = thongBao(e);
          ban.nhanhBoQua.push({ coGiong, lyDo: `phát lại lỗi: ${thongBao(e)}`, loi: true });
          continue;
        }
      }
      const ghiChu: string[] = [];
      if (cache) ghiChu.push("kết quả STT lấy từ cache, không phát lại; không dùng để đo thời gian xử lý");
      if (coGiong && kq.giongBacSi === null) ghiChu.push("chưa có giọng bác sĩ đăng ký (backend không trả voice_match): nhánh có giọng thực chất giống nhánh không giọng, vai chỉ dựa vào nội dung; không phải lỗi STT");
      if (tocDo === "thuc" && kq.daChoBacklog) ghiChu.push(`đã chờ backlog ${kq.tongChoBacklogMs} ms: không dùng làm bằng chứng tương đương thời gian thực`);
      const sttDaCham = chamKichBan(kbHieuLuc, await chayKichBan(kbHieuLuc, { duongPii, ner: tuyChon.ner, vanBan: kq.chuDaGanVai }));
      const nhanh: NhanhSttDaCham = {
        coGiong, cache, giongBacSi: kq.giongBacSi, soDoan: kq.soDoan, thoiLuongAmThanhMs: kq.thoiLuongAmThanhMs,
        thoiGianXuLyMs: cache ? null : kq.thoiGianXuLyMs, chuDaGanVai: kq.chuDaGanVai, chuTheoNguoiNoi: kq.chuTheoNguoiNoi,
        cauHinhStt: { modelId: kq.cauHinh.modelId ?? null, revision: kq.cauHinh.revision ?? null, tocDo: kq.cauHinh.tocDo ?? tocDo },
        daChoBacklog: kq.daChoBacklog ?? false, tongChoBacklogMs: kq.tongChoBacklogMs ?? 0,
        stt: chamStt(dapAn.stt, chuChuan, kq.chuDaGanVai),
        vai: chamVai(kbHieuLuc, chuChuan, kq.chuDaGanVai),
        nguoiNoiTho: chamNguoiNoiTho(kbHieuLuc, chuChuan, kq.chuTheoNguoiNoi),
        ghiChu, kichBan: sttDaCham, tacDong: tinhTacDong(kqChuan, sttDaCham, duongPii),
      };
      ban.nhanh.push(nhanh);
    }
    ra.banThu.push(ban);
  }
  return ra;
}

/**
 * Mọi lý do làm lượt chạy WAV không đáng tin hoặc không đầy đủ; rỗng là sạch. Script thoát mã khác 0 khi không rỗng:
 * backend hỏng, nhánh phát lại lỗi, bản thu KHÔNG chấm (sha256 lệch, thiếu WAV...), lượt chữ chuẩn hoặc chữ STT có bước lỗi thật
 * (validator của sản phẩm từ chối kết quả không tính là lỗi).
 */
export function loiChayWav(kq: KetQuaChayWav): string[] {
  const ra: string[] = [];
  if (kq.backendHong) ra.push(`backend STT không sẵn sàng: ${kq.backendHong}`);
  for (const b of kq.banThu) {
    for (const x of b.nhanhBoQua) if (x.loi) ra.push(`${b.ma}/${b.lanThu} ${x.coGiong ? "có giọng" : "không giọng"}: ${x.lyDo}`);
    // Lượt chữ chuẩn lỗi thì mọi nhánh đều so với một lượt lỗi: báo một lần cho bản thu.
    for (const l of lyDoKhongCham(b.chuChuan)) ra.push(`${b.ma}/${b.lanThu}: lượt chữ chuẩn không chấm được: ${l}`);
    for (const n of b.nhanh) for (const l of lyDoKhongCham(n.kichBan)) ra.push(`${b.ma}/${b.lanThu} ${n.coGiong ? "có giọng" : "không giọng"}: lượt chữ STT không chấm được: ${l}`);
  }
  for (const k of kq.banThuKhongCham) ra.push(`bản thu KHÔNG chấm ${k.ma}${k.lanThu === null ? "" : `/${k.lanThu}`} (${k.file}): ${k.lyDo}`);
  return ra;
}

/** Mã thoát của script `--wav`: 1 khi có bất kỳ lỗi chạy nào (xem `loiChayWav`), 0 khi sạch. Tách ra để test được mà không chạy tiến trình. */
export function maThoatChayWav(kq: KetQuaChayWav): 0 | 1 {
  return loiChayWav(kq).length ? 1 : 0;
}

/** `--wav` đã chỉ đường dẫn cụ thể mà không tìm thấy manifest nào là lỗi (mã 1), khác `--chu-chuan` với thư mục kịch bản trống (mã 0). null là có manifest để chạy. */
export function maThoatKhongManifest(files: string[]): { ma: 1; thongBao: string } | null {
  return files.length ? null : { ma: 1, thongBao: "Không tìm thấy file *.manifest.json nào trong đường dẫn --wav: không có gì để chấm (kiểm tra lại đường dẫn)." };
}
