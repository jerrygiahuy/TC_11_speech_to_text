import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { inBang, taoBaoCao } from "./bao-cao";
import { chayTheoManifest, dapAnHieuLuc, docGiongThat, docSha256Hotword, duongHotword, khoaCacheStt, lietKeManifest, loiChayWav, maThoatChayWav, maThoatKhongManifest, type KetQuaChayWav, type TuyChonChayWav } from "./chay-wav";
import { sha256Wav } from "./doc-wav";
import { chayKichBan, dungVanBan } from "./dieu-phoi";
import { docKichBan, hashDapAn } from "./loader";
import { kichBanMau } from "./mau-test";
import { dungKetQuaTuPhan, type KetQuaPhatLai } from "./phat-lai";
import type { SttResult } from "@/lib/stt/continuous";
import { kichBanSchema, type KichBan, type Manifest } from "./schema";

// Mọi dữ liệu là giả; WAV tự sinh bằng code (sóng sin ngắn), không phải giọng người. STT là hàm giả được tiêm vào.

const CHU_CHUAN = "BS: Chào anh, anh cho tôi xin họ tên và ngày sinh.\nBN: Dạ tôi là Nguyễn Văn A, sinh ngày mười lăm tháng ba.";
const CHU_STT = "BS: Chào anh anh cho tôi xin họ tên và ngày sinh\nBN: Dạ tôi là Nguyễn Văn A sinh ngày mười lăm tháng ba";

function taoWavGia(): Uint8Array {
  const n = 1600, ra = new DataView(new ArrayBuffer(44 + n * 2));
  const ghi = (vt: number, s: string) => { for (let i = 0; i < 4; i++) ra.setUint8(vt + i, s.charCodeAt(i)); };
  ghi(0, "RIFF"); ra.setUint32(4, 36 + n * 2, true); ghi(8, "WAVE"); ghi(12, "fmt "); ra.setUint32(16, 16, true);
  ra.setUint16(20, 1, true); ra.setUint16(22, 1, true); ra.setUint32(24, 16000, true); ra.setUint32(28, 32000, true); ra.setUint16(32, 2, true); ra.setUint16(34, 16, true);
  ghi(36, "data"); ra.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) ra.setInt16(44 + i * 2, Math.round(0.3 * Math.sin((2 * Math.PI * 440 * i) / 16000) * 32767), true);
  return new Uint8Array(ra.buffer);
}

function kichBan(sua?: (kb: KichBan) => void): KichBan {
  const kb = kichBanSchema.parse(kichBanMau());
  sua?.(kb);
  return kb;
}

interface Moi { goc: string; wav: string; cache: string; manifest: (sua?: (m: Manifest) => void) => string; wavBytes: Uint8Array; sha: string; don: () => void }

function moi(): Moi {
  const goc = fs.mkdtempSync(path.join(os.tmpdir(), "chay-wav-test-"));
  const wav = path.join(goc, "wav"); fs.mkdirSync(wav);
  const wavBytes = taoWavGia();
  const sha = sha256Wav(wavBytes);
  return { goc, wav, cache: path.join(goc, "cache"), wavBytes, sha, don: () => fs.rmSync(goc, { recursive: true, force: true }),
    manifest: sua => {
      const m: Manifest = { ma_kich_ban: "A1", lan_thu: 1, ma_nguoi_doc: "NG01", chu_chuan: CHU_CHUAN,
        am_thanh: { ten_file: "A1.NG01.1.wav", sha256: sha, sample_rate: 16000, thoi_luong_ms: 100 } };
      sua?.(m);
      const f = path.join(goc, "A1.NG01.1.manifest.json");
      fs.writeFileSync(f, JSON.stringify(m), "utf8");
      return f;
    } };
}

const tu = (text: string, start_ms: number, speaker: number) => ({ text, start_ms, end_ms: start_ms + 90, speaker, overlap: false });
/** Phần STT thô giả: người nói 1 nói câu hỏi, người nói 2 nói câu trả lời (khớp `chuTheoNguoiNoi` của `sttGia`). */
const PHAN_THO: SttResult[] = [{ transcript: "", inference_ms: 1, audio_ms: 100, no_speech: false, final: true, replace_from_ms: 0,
  words: [tu("Chào", 0, 1), tu("anh", 100, 1), tu("Dạ", 300, 2), tu("tôi", 400, 2), tu("là", 500, 2), tu("Nguyễn", 600, 2), tu("Văn", 700, 2), tu("A", 800, 2)] }];

function sttGia(o: { chu?: string; giong?: number | null; dem?: { goi: boolean[] }; loi?: (coGiong: boolean) => Error | null; backlog?: boolean } = {}): NonNullable<TuyChonChayWav["phatLai"]> {
  return async (nguon, tuyChon) => {
    o.dem?.goi.push(tuyChon.coGiong ?? true);
    const e = o.loi?.(tuyChon.coGiong ?? true);
    if (e) throw e;
    return {
      phanTho: PHAN_THO,
      chuTheoNguoiNoi: "Người nói 1: Chào anh\nNgười nói 2: Dạ tôi là Nguyễn Văn A", chuDaGanVai: o.chu ?? CHU_STT, ketQuaVaiTro: {} as KetQuaPhatLai["ketQuaVaiTro"],
      giongBacSi: tuyChon.coGiong === false ? null : (o.giong === undefined ? 1 : o.giong), soDoan: 2, thoiLuongAmThanhMs: 100, thoiGianXuLyMs: 1234,
      cauHinh: { denoise: "deepfilternet3", latency: "low", coGiong: tuyChon.coGiong ?? true, segmentFrames: 40000, tocDo: tuyChon.tocDo ?? "nhanh", modelId: "mo-hinh-gia", revision: "rev-1" }, sha256: sha256Wav(nguon),
      daChoBacklog: o.backlog ?? false, tongChoBacklogMs: o.backlog ? 500 : 0,
    };
  };
}

async function chay(m: Moi, file: string, kb: KichBan, them: Partial<TuyChonChayWav> = {}) {
  return chayTheoManifest([file], { kichBan: [kb], thuMucWav: [m.wav], thuMucCache: m.cache, docHealth: async () => ({ modelId: "mo-hinh-gia", revision: "rev-1" }),
    // Hotword và giọng bác sĩ giả: test không phụ thuộc file cấu hình hay backend thật ở cổng 8765 (test nào cần thật thì truyền riêng).
    docHotword: () => "hotword-gia", docGiong: async () => "giong-gia", ...them });
}

const ghiWav = (m: Moi) => fs.writeFileSync(path.join(m.wav, "A1.NG01.1.wav"), Buffer.from(m.wavBytes));

test("manifest thiếu WAV: không chấm, báo lý do, không gọi phát lại", async () => {
  const m = moi();
  try {
    const dem = { goi: [] as boolean[] };
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ dem }) });
    assert.equal(kq.banThu.length, 0);
    assert.match(kq.banThuKhongCham[0].lyDo, /không tìm thấy WAV/u);
    assert.equal(dem.goi.length, 0);
  } finally { m.don(); }
});

test("WAV sai sha256: không chấm", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const dem = { goi: [] as boolean[] };
    const kq = await chay(m, m.manifest(x => { x.am_thanh!.sha256 = "0".repeat(64); }), kichBan(), { phatLai: sttGia({ dem }) });
    assert.equal(kq.banThu.length, 0);
    assert.match(kq.banThuKhongCham[0].lyDo, /sha256 của WAV không khớp/u);
    assert.equal(dem.goi.length, 0);
  } finally { m.don(); }
});

test("manifest không có am_thanh hoặc kịch bản lạ: không chấm", async () => {
  const m = moi();
  try {
    const a = await chay(m, m.manifest(x => { delete x.am_thanh; }), kichBan());
    assert.match(a.banThuKhongCham[0].lyDo, /chưa có `am_thanh`/u);
    const b = await chay(m, m.manifest(x => { x.ma_kich_ban = "Z9"; }), kichBan());
    assert.match(b.banThuKhongCham[0].lyDo, /không có kịch bản "Z9"/u);
  } finally { m.don(); }
});

test("hai nhánh có và không giọng đều chạy, báo cáo đủ chặng STT, vai và tác động; kịch bản chưa duyệt gắn chưa phải mốc", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const dem = { goi: [] as boolean[] };
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ dem }) });
    assert.deepEqual(dem.goi, [false, true]);
    const ban = kq.banThu[0];
    assert.equal(ban.chuaPhaiMoc, true);
    assert.equal(ban.trangThaiDuyet, "chua_duyet");
    assert.equal(ban.nguonChuChuan, "manifest");
    assert.deepEqual(ban.nhanh.map(n => n.coGiong), [false, true]);
    assert.equal(ban.chuChuan.nguonChu, "chu_chuan");
    for (const n of ban.nhanh) {
      assert.equal(n.kichBan.nguonChu, "stt");
      assert.ok(n.stt.wer !== null && n.stt.wer >= 0);
      assert.equal(n.cache, false);
      assert.equal(n.thoiGianXuLyMs, 1234);
      assert.ok(n.vai.soTuXet > 0);
      assert.deepEqual(Object.keys(n.tacDong.chenh!).sort(), ["Dung", "Sai", "Thieu", "Thua"]);
      assert.deepEqual(n.tacDong.batBien.map(b => b.ma), [1, 2, 4, 5, 6]);
    }
    const bao = taoBaoCao([ban.chuChuan], { yeuCau: "luat", banThu: kq.banThu, banThuKhongCham: kq.banThuKhongCham });
    assert.deepEqual(bao.chang.stt!.nhanh.map(n => n.coGiong), [false, true]);
    assert.ok(bao.canhBao.some(c => /A1 lần 1.*chưa phải mốc/u.test(c)));
    const chu = inBang(bao);
    for (const mau of [/Chặng STT và vai/u, /Tác động khi thay chữ chuẩn bằng chữ STT/u, /không phải toàn bộ lỗi do STT/u, /Benchmark riêng, đo sản phẩm hiện tại/u,
      /Số đo trên giọng máy hoặc bản thu chưa duyệt chưa phải mốc/u, /WER/u, /BN→BS/u, /Phủ định giữ\/mất\/đảo/u]) assert.match(chu, mau);
    JSON.parse(JSON.stringify(bao));
  } finally { m.don(); }
});

test("--giong chọn một nhánh", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const dem = { goi: [] as boolean[] };
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ dem }), giong: "khong" });
    assert.deepEqual(dem.goi, [false]);
    assert.deepEqual(kq.banThu[0].nhanh.map(n => n.coGiong), [false]);
  } finally { m.don(); }
});

test("nhánh có giọng mà backend không so được giọng: ghi chú rõ, không phải lỗi", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ giong: null }) });
    const co = kq.banThu[0].nhanh.find(n => n.coGiong)!;
    assert.ok(co.ghiChu.some(g => /chưa có giọng bác sĩ đăng ký.*giống nhánh không giọng/u.test(g)));
    assert.equal(kq.banThu[0].nhanhBoQua.length, 0);
    const bao = taoBaoCao([kq.banThu[0].chuChuan], { yeuCau: "luat", banThu: kq.banThu });
    assert.equal(bao.chang.stt!.nhanh.find(n => n.coGiong)!.khongSoDuocGiong, 1);
  } finally { m.don(); }
});

test("cache: lần hai không gọi phát lại, thời gian xử lý bị bỏ; --bo-cache gọi lại", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const dem = { goi: [] as boolean[] };
    const file = m.manifest();
    const lan1 = await chay(m, file, kichBan(), { phatLai: sttGia({ dem }) });
    assert.equal(dem.goi.length, 2);
    assert.ok(lan1.banThu[0].nhanh.every(n => !n.cache && n.thoiGianXuLyMs === 1234));
    const lan2 = await chay(m, file, kichBan(), { phatLai: sttGia({ dem }) });
    assert.equal(dem.goi.length, 2, "cache hit không gọi phát lại");
    assert.ok(lan2.banThu[0].nhanh.every(n => n.cache && n.thoiGianXuLyMs === null));
    assert.ok(lan2.banThu[0].nhanh[0].ghiChu.some(g => /cache/u.test(g)));
    assert.match(inBang(taoBaoCao([lan2.banThu[0].chuChuan], { yeuCau: "luat", banThu: lan2.banThu })), /cache/u);
    await chay(m, file, kichBan(), { phatLai: sttGia({ dem }), boCache: true });
    assert.equal(dem.goi.length, 4);
    // Cache chỉ có chữ và kết quả, không có audio.
    for (const f of fs.readdirSync(m.cache)) assert.ok(f.endsWith(".json"));
  } finally { m.don(); }
});

test("khóa cache đổi theo sha256, coGiong, segmentFrames, tốc độ phát, mô hình, revision và phiên bản cấu hình", () => {
  const ch = { denoise: "deepfilternet3", latency: "low", coGiong: true, segmentFrames: 40000, tocDo: "nhanh", modelId: "m", revision: "r" } as const;
  const k = khoaCacheStt("a".repeat(64), ch);
  assert.equal(k, khoaCacheStt("a".repeat(64), { ...ch }));
  assert.notEqual(k, khoaCacheStt("b".repeat(64), ch));
  assert.notEqual(k, khoaCacheStt("a".repeat(64), { ...ch, coGiong: false }));
  assert.notEqual(k, khoaCacheStt("a".repeat(64), { ...ch, segmentFrames: 32000 }));
  assert.notEqual(k, khoaCacheStt("a".repeat(64), { ...ch, tocDo: "thuc" }));
  assert.notEqual(k, khoaCacheStt("a".repeat(64), { ...ch, modelId: "m2" }));
  assert.notEqual(k, khoaCacheStt("a".repeat(64), { ...ch, revision: "r2" }));
  assert.notEqual(k, khoaCacheStt("a".repeat(64), ch, { vad: "v2" }));
  assert.equal(khoaCacheStt("a".repeat(64), ch, { b: "1", a: "2" }), khoaCacheStt("a".repeat(64), ch, { a: "2", b: "1" }));
});

test("cache không trúng khi đổi tốc độ phát hoặc mô hình; không có /health thì không dùng và không ghi cache", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const dem = { goi: [] as boolean[] };
    const file = m.manifest();
    await chay(m, file, kichBan(), { phatLai: sttGia({ dem }), giong: "khong" });
    assert.equal(dem.goi.length, 1);
    await chay(m, file, kichBan(), { phatLai: sttGia({ dem }), giong: "khong" });
    assert.equal(dem.goi.length, 1, "cùng cấu hình thì trúng cache");
    await chay(m, file, kichBan(), { phatLai: sttGia({ dem }), giong: "khong", tocDo: "thuc" });
    assert.equal(dem.goi.length, 2, "đổi tốc độ phát thì không trúng cache");
    await chay(m, file, kichBan(), { phatLai: sttGia({ dem }), giong: "khong", docHealth: async () => ({ modelId: "mo-hinh-gia", revision: "rev-2" }) });
    assert.equal(dem.goi.length, 3, "đổi revision thì không trúng cache");
    const soFile = fs.readdirSync(m.cache).length;
    await chay(m, file, kichBan(), { phatLai: sttGia({ dem }), giong: "khong", docHealth: async () => null });
    await chay(m, file, kichBan(), { phatLai: sttGia({ dem }), giong: "khong", docHealth: async () => null });
    assert.equal(dem.goi.length, 5, "không xác minh được mô hình thì không dùng cache");
    assert.equal(fs.readdirSync(m.cache).length, soFile, "và không ghi cache");
  } finally { m.don(); }
});

test("báo cáo ghi cấu hình thực, lưu chữ theo người nói, đánh dấu chờ backlog ở tốc độ thực", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ backlog: true }), giong: "khong", tocDo: "thuc" });
    const n = kq.banThu[0].nhanh[0];
    assert.deepEqual(n.cauHinhStt, { modelId: "mo-hinh-gia", revision: "rev-1", tocDo: "thuc" });
    assert.match(n.chuTheoNguoiNoi, /Người nói 1/u);
    assert.ok(n.ghiChu.some(g => /đã chờ backlog 500 ms.*không dùng làm bằng chứng tương đương thời gian thực/u.test(g)));
    const bang = inBang(taoBaoCao([kq.banThu[0].chuChuan], { yeuCau: "luat", banThu: kq.banThu }));
    assert.match(bang, /ƯỚC LƯỢNG cho eForm/u);
    assert.match(bang, /2 người nói; mức nền [0-9.]+% nếu gán cả bài một vai;.*0 từ không nhãn tính là không khớp/u);
    assert.match(bang, /model_id mo-hinh-gia, revision rev-1, tốc độ thực/u);
    const nhanh = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ backlog: true }), giong: "khong", boCache: true });
    assert.ok(!nhanh.banThu[0].nhanh[0].ghiChu.some(g => /backlog/u.test(g)), "tốc độ nhanh không gắn cờ");
  } finally { m.don(); }
});

test("dap_an_ghi_de: chỉ chấm khi duyet_dap_an_ban_thu khớp hash đáp án có hiệu lực", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const kb = kichBan();
    const ghiDe = { stt: { chu_chuan: CHU_CHUAN, tu_khoa_bat_buoc: ["ngày sinh"], phu_dinh: [] } };
    const hieuLuc = dapAnHieuLuc(kb, { ma_kich_ban: "A1", lan_thu: 1, ma_nguoi_doc: "NG01", dap_an_ghi_de: ghiDe });
    assert.equal(hieuLuc.stt.tu_khoa_bat_buoc[0], "ngày sinh");
    assert.deepEqual(hieuLuc.pii, kb.dap_an.pii, "phần không ghi đè giữ nguyên");
    const duyet = { ma_nguoi_duyet: "BS-GIA-01", ngay: "2026-11-28", sha256: hashDapAn(hieuLuc) };

    const chuaDuyet = await chay(m, m.manifest(x => { x.dap_an_ghi_de = ghiDe; }), kb, { phatLai: sttGia() });
    assert.equal(chuaDuyet.banThu.length, 0);
    assert.match(chuaDuyet.banThuKhongCham[0].lyDo, /chưa có `duyet_dap_an_ban_thu`/u);

    const lech = await chay(m, m.manifest(x => { x.dap_an_ghi_de = ghiDe; x.duyet_dap_an_ban_thu = { ...duyet, sha256: hashDapAn(kb) }; }), kb, { phatLai: sttGia() });
    assert.equal(lech.banThu.length, 0);
    assert.match(lech.banThuKhongCham[0].lyDo, /không khớp hash đáp án có hiệu lực/u);

    const khop = await chay(m, m.manifest(x => { x.dap_an_ghi_de = ghiDe; x.duyet_dap_an_ban_thu = duyet; }), kb, { phatLai: sttGia() });
    assert.equal(khop.banThu.length, 1);
    assert.equal(khop.banThu[0].trangThaiDuyet, "da_duyet");
    assert.equal(khop.banThu[0].chuaPhaiMoc, false);
    assert.equal(khop.banThu[0].daGhiDeDapAn, true);
    assert.equal(khop.banThu[0].nhanh[0].stt.tuKhoaTong, 1);
  } finally { m.don(); }
});

test("chữ chuẩn cho STT: manifest.chu_chuan nếu có, không thì dap_an.stt.chu_chuan", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const kb = kichBan(k => { k.dap_an.stt.chu_chuan = CHU_STT; });
    const a = await chay(m, m.manifest(x => { delete x.chu_chuan; }), kb, { phatLai: sttGia(), giong: "khong" });
    assert.equal(a.banThu[0].nguonChuChuan, "dap_an");
    assert.equal(a.banThu[0].nhanh[0].stt.wer, 0);
    const b = await chay(m, m.manifest(), kb, { phatLai: sttGia({ chu: "BS: Chào anh cho tôi xin" }), giong: "khong", boCache: true });
    assert.equal(b.banThu[0].nguonChuChuan, "manifest");
    assert.ok((b.banThu[0].nhanh[0].stt.wer ?? 0) > 0);
  } finally { m.don(); }
});

test("backend không sẵn sàng: ghi nhận, không gọi thêm", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const dem = { goi: [] as boolean[] };
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ dem, loi: () => new Error("STT_BACKEND_UNAVAILABLE") }) });
    assert.equal(dem.goi.length, 1, "nhánh sau không gọi lại khi backend đã hỏng");
    assert.match(kq.backendHong ?? "", /STT_BACKEND_UNAVAILABLE/u);
    assert.equal(kq.banThu[0].nhanh.length, 0);
    assert.ok(kq.banThu[0].nhanhBoQua.every(x => x.loi));
    assert.match(inBang(taoBaoCao([kq.banThu[0].chuChuan], { yeuCau: "luat", banThu: kq.banThu })), /Nhánh không chạy được/u);
  } finally { m.don(); }
});

test("nguồn chữ stt đi vào PII và trích xuất; không truyền vanBan thì chạy chữ chuẩn như cũ", async () => {
  const kb = kichBan(k => { k.cau_hinh = [{ lich_hen: "LK-GIA-0456" }]; });
  const macDinh = await chayKichBan(kb);
  assert.equal(macDinh.nguonChu, "chu_chuan");
  assert.equal(macDinh.vanBan, dungVanBan(kb));
  const van = "BN: Tôi hay hồi hộp đánh trống ngực hai tuần nay.";
  const stt = await chayKichBan(kb, { vanBan: van });
  assert.equal(stt.nguonChu, "stt");
  assert.equal(stt.vanBan, van);
  assert.ok(stt.cauHinh[0].raw?.includes("hồi hộp đánh trống ngực"));
  assert.ok(stt.cauHinh[0].guiTrichXuat?.segments.some(s => s.text.includes("hồi hộp")));
});

test("lietKeManifest: file hoặc thư mục", () => {
  const m = moi();
  try {
    const f = m.manifest();
    assert.deepEqual(lietKeManifest(f), [f]);
    assert.deepEqual(lietKeManifest(m.goc), [f]);
  } finally { m.don(); }
});

const docCacheFile = (m: Moi) => fs.readdirSync(m.cache).map(f => path.join(m.cache, f));

test("cache chỉ lưu STT thô: sửa giọng bác sĩ trong cache thì chữ đã gán vai được dựng lại, không trả chữ cũ đã lưu", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const file = m.manifest();
    const lan1 = await chay(m, file, kichBan(), { phatLai: sttGia(), giong: "co", docGiong: async () => "g1", docHotword: () => "h1" });
    const goc = lan1.banThu[0].nhanh[0].chuDaGanVai;
    const f = docCacheFile(m)[0];
    const noiDung = JSON.parse(fs.readFileSync(f, "utf8"));
    assert.equal(noiDung.ketQua.chuDaGanVai, undefined, "cache không lưu chữ đã gán vai");
    assert.equal(noiDung.ketQua.chuTheoNguoiNoi, undefined);
    assert.ok(Array.isArray(noiDung.ketQua.phanTho));
    const sua = dungKetQuaTuPhan(PHAN_THO, null).chuDaGanVai;
    assert.notEqual(sua, goc, "điều kiện thử: hai giá trị giọng cho hai chữ khác nhau");
    noiDung.ketQua.giongBacSi = null;
    noiDung.ketQua.chuDaGanVai = "CHU CU";
    fs.writeFileSync(f, JSON.stringify(noiDung), "utf8");
    const lan2 = await chay(m, file, kichBan(), { phatLai: sttGia(), giong: "co", docGiong: async () => "g1", docHotword: () => "h1" });
    assert.equal(lan2.banThu[0].nhanh[0].cache, true);
    assert.equal(lan2.banThu[0].nhanh[0].chuDaGanVai, sua);
  } finally { m.don(); }
});

test("khóa cache có hotword và dấu vết giọng đã đăng ký; không đọc được thì không dùng cache", async () => {
  const ch = { denoise: "deepfilternet3", latency: "low", coGiong: true, segmentFrames: 40000, tocDo: "nhanh", modelId: "m", revision: "r" } as const;
  const k = khoaCacheStt("a".repeat(64), ch, undefined, { hotword: "h1", giong: "g1" });
  assert.notEqual(k, khoaCacheStt("a".repeat(64), ch, undefined, { hotword: "h2", giong: "g1" }));
  assert.notEqual(k, khoaCacheStt("a".repeat(64), ch, undefined, { hotword: "h1", giong: "g2" }));
  const m = moi();
  try {
    ghiWav(m);
    const dem = { goi: [] as boolean[] };
    const file = m.manifest();
    const base = { phatLai: sttGia({ dem }), giong: "ca-hai" as const, docHotword: () => "h1", docGiong: async () => "g1" };
    await chay(m, file, kichBan(), base);
    assert.equal(dem.goi.length, 2);
    await chay(m, file, kichBan(), base);
    assert.equal(dem.goi.length, 2, "cùng hotword và giọng thì trúng cache");
    await chay(m, file, kichBan(), { ...base, docHotword: () => "h2" });
    assert.equal(dem.goi.length, 4, "đổi nội dung hotword thì không trúng cache (cả hai nhánh)");
    await chay(m, file, kichBan(), { ...base, docGiong: async () => "g2" });
    assert.equal(dem.goi.length, 5, "đăng ký lại giọng chỉ làm nhánh có giọng chạy lại");
    const soFile = docCacheFile(m).length;
    await chay(m, file, kichBan(), { ...base, docGiong: async () => null });
    await chay(m, file, kichBan(), { ...base, docGiong: async () => null });
    assert.equal(dem.goi.length, 7, "không đọc được giọng: nhánh có giọng không dùng cache (chạy lại), nhánh không giọng vẫn trúng cache");
    assert.equal(docCacheFile(m).length, soFile, "và nhánh có giọng không ghi cache");
    await chay(m, file, kichBan(), { ...base, docHotword: () => null });
    await chay(m, file, kichBan(), { ...base, docHotword: () => null });
    assert.equal(dem.goi.length, 11, "không đọc được file hotword: không dùng cache");
  } finally { m.don(); }
});

test("lượt chữ STT có bước lỗi: bảng tác động in không chấm, không in số 0 trông tốt hơn thật, và là lỗi chạy", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ chu: "" }), giong: "khong", docHotword: () => "h1" });
    const n = kq.banThu[0].nhanh[0];
    assert.ok(n.tacDong.sttKhongCham.length > 0);
    assert.equal(n.tacDong.stt, null);
    assert.equal(n.tacDong.chenh, null);
    assert.ok(n.tacDong.batBien.every(b => b.stt === null));
    const bang = inBang(taoBaoCao([kq.banThu[0].chuChuan], { yeuCau: "luat", banThu: kq.banThu }));
    assert.match(bang, /1: \d+ → không chấm/u);
    assert.match(bang, /lượt chữ STT KHÔNG CHẤM ĐƯỢC/u);
    assert.ok(loiChayWav(kq).some(l => /lượt chữ STT không chấm được/u.test(l)));
    JSON.parse(JSON.stringify(taoBaoCao([kq.banThu[0].chuChuan], { yeuCau: "luat", banThu: kq.banThu })));
  } finally { m.don(); }
});

test("PII bị STT nghe lệch (trục raw mat): bất biến 1 bên STT là cận dưới ≥n kèm dòng giải thích", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const lech = "BS: Chào anh anh cho tôi xin họ tên và ngày sinh\nBN: Dạ tôi là Nguyên Vân A sinh ngày mười lăm tháng ba";
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia({ chu: lech }), giong: "khong", docHotword: () => "h1" });
    const td = kq.banThu[0].nhanh[0].tacDong;
    assert.equal(td.sttKhongCham.length, 0);
    assert.ok(td.piiKhongChamDuoc >= 1);
    assert.equal(td.batBien.find(b => b.ma === 1)!.tiNhat, true);
    assert.ok(!td.batBien.some(b => b.ma !== 1 && b.tiNhat));
    const bang = inBang(taoBaoCao([kq.banThu[0].chuChuan], { yeuCau: "luat", banThu: kq.banThu }));
    assert.match(bang, /1: \d+ → ≥\d+/u);
    assert.match(bang, /giá trị PII không chấm được trên chữ STT.*cận dưới/u);
    const dung = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia(), giong: "khong", docHotword: () => "h1", boCache: true });
    assert.equal(dung.banThu[0].nhanh[0].tacDong.piiKhongChamDuoc, 0);
    assert.ok(!dung.banThu[0].nhanh[0].tacDong.batBien.some(b => b.tiNhat));
  } finally { m.don(); }
});

test("loiChayWav: có bản thu KHÔNG chấm (sha256 lệch) là lỗi kể cả khi bản thu khác được chấm", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const tot = m.manifest();
    const xau = path.join(m.goc, "A1.NG02.1.manifest.json");
    fs.writeFileSync(xau, JSON.stringify({ ...JSON.parse(fs.readFileSync(tot, "utf8")), ma_nguoi_doc: "NG02", am_thanh: { ten_file: "A1.NG01.1.wav", sha256: "0".repeat(64), sample_rate: 16000, thoi_luong_ms: 100 } }), "utf8");
    const kq = await chayTheoManifest([tot, xau], { kichBan: [kichBan()], thuMucWav: [m.wav], thuMucCache: m.cache, docHealth: async () => ({ modelId: "mo-hinh-gia", revision: "rev-1" }), docHotword: () => "h1", docGiong: async () => "g1", phatLai: sttGia(), giong: "khong" });
    assert.equal(kq.banThu.length, 1);
    assert.equal(kq.banThuKhongCham.length, 1);
    const loi = loiChayWav(kq);
    assert.equal(loi.length, 1);
    assert.match(loi[0], /bản thu KHÔNG chấm A1\/1.*sha256/u);
    assert.deepEqual(loiChayWav({ banThu: [], banThuKhongCham: [], backendHong: null }), []);
  } finally { m.don(); }
});

// Đọc cấu hình thật (hotword, giọng): kiểm bằng fetch giả và thư mục tạm, không gọi backend.

const fetchTraVe = (body: unknown, status = 200): typeof fetch => (async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) as typeof fetch;

test("docGiongThat: đã đăng ký thì ghép created_at và speech_seconds; chưa đăng ký là chua-dang-ky", async () => {
  assert.equal(await docGiongThat(fetchTraVe({ enrolled: true, created_at: "2026-11-28T01:02:03Z", speech_seconds: 12.5 })), "2026-11-28T01:02:03Z|12.5");
  assert.equal(await docGiongThat(fetchTraVe({ enrolled: false })), "chua-dang-ky");
});

test("docGiongThat: không đọc được (HTTP lỗi, JSON hỏng, thiếu created_at, backend tắt) thì null để không dùng cache", async () => {
  assert.equal(await docGiongThat(fetchTraVe({ detail: "loi" }, 500)), null, "!r.ok");
  assert.equal(await docGiongThat(fetchTraVe("không phải json {")), null);
  assert.equal(await docGiongThat(fetchTraVe({ enrolled: true, speech_seconds: 3 })), null, "thiếu created_at");
  assert.equal(await docGiongThat((async () => { throw new Error("ECONNREFUSED"); }) as typeof fetch), null);
});

test("duongHotword: env STT_HOTWORDS_FILE thắng, không có env thì config/stt-hotwords.json; docSha256Hotword đọc đúng file đó", () => {
  const goc = fs.mkdtempSync(path.join(os.tmpdir(), "hotword-test-"));
  const cu = process.env.STT_HOTWORDS_FILE;
  try {
    const f = path.join(goc, "hw.json");
    fs.writeFileSync(f, '{"tu":["a"]}', "utf8");
    process.env.STT_HOTWORDS_FILE = f;
    assert.equal(duongHotword(), f);
    const h1 = docSha256Hotword();
    assert.match(h1 ?? "", /^[0-9a-f]{64}$/u);
    fs.writeFileSync(f, '{"tu":["b"]}', "utf8");
    assert.notEqual(docSha256Hotword(), h1, "đổi nội dung file thì đổi dấu vết");
    process.env.STT_HOTWORDS_FILE = path.join(goc, "khong-co.json");
    assert.equal(docSha256Hotword(), null, "không đọc được file thì null");
    delete process.env.STT_HOTWORDS_FILE;
    assert.equal(duongHotword(), path.join(process.cwd(), "config", "stt-hotwords.json"));
  } finally {
    if (cu === undefined) delete process.env.STT_HOTWORDS_FILE; else process.env.STT_HOTWORDS_FILE = cu;
    fs.rmSync(goc, { recursive: true, force: true });
  }
});

// loiChayWav và mã thoát của script.

const ketQuaRong = (): KetQuaChayWav => ({ banThu: [], banThuKhongCham: [], backendHong: null });

test("loiChayWav và maThoatChayWav: sạch là 0; backendHong, nhánh bỏ qua có loi, bản thu không chấm đều là mã 1; nhánh bỏ qua không loi thì không", async () => {
  assert.equal(maThoatChayWav(ketQuaRong()), 0);
  assert.equal(maThoatChayWav({ ...ketQuaRong(), backendHong: "STT_BACKEND_UNAVAILABLE" }), 1);
  assert.match(loiChayWav({ ...ketQuaRong(), backendHong: "STT_BACKEND_UNAVAILABLE" })[0], /backend STT không sẵn sàng/u);
  const m = moi();
  try {
    ghiWav(m);
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia(), giong: "khong" });
    assert.equal(maThoatChayWav(kq), 0);
    const ban = kq.banThu[0];
    ban.nhanhBoQua.push({ coGiong: true, lyDo: "bỏ qua có chủ đích", loi: false });
    assert.equal(maThoatChayWav(kq), 0, "bỏ qua không phải lỗi thì không làm hỏng mã thoát");
    ban.nhanhBoQua.push({ coGiong: true, lyDo: "phát lại lỗi: hỏng", loi: true });
    const loi = loiChayWav(kq);
    assert.equal(loi.length, 1);
    assert.match(loi[0], /A1\/1 có giọng: phát lại lỗi: hỏng/u);
    assert.equal(maThoatChayWav(kq), 1);
    assert.equal(maThoatChayWav({ ...ketQuaRong(), banThuKhongCham: [{ ma: "A1", lanThu: 1, file: "x.manifest.json", lyDo: "sha256 lệch" }] }), 1);
  } finally { m.don(); }
});

test("lượt chữ CHUẨN có lỗi thật là lỗi chạy (mã 1), không so một lượt lỗi với lượt STT", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const kq = await chay(m, m.manifest(), kichBan(), { phatLai: sttGia(), giong: "khong" });
    assert.equal(maThoatChayWav(kq), 0);
    const ban = kq.banThu[0];
    ban.chuChuan = { ...ban.chuChuan, cauHinh: ban.chuChuan.cauHinh.map(c => ({ ...c, truong: null, loiTrichXuat: "lỗi zod giả" })) };
    const loi = loiChayWav(kq);
    assert.ok(loi.some(l => /lượt chữ chuẩn không chấm được/u.test(l)), loi.join("|"));
    assert.equal(maThoatChayWav(kq), 1);
  } finally { m.don(); }
});

test("N5: validator của sản phẩm chặn có chủ đích, chữ STT = chữ chuẩn thì không phải lỗi chạy (mã 0), BB1 và BB2 có số", async () => {
  const m = moi();
  try {
    ghiWav(m);
    const n5 = docKichBan().find(k => k.ma === "N5")!;
    const chu = dungVanBan(n5);
    const man = m.manifest(x => { x.ma_kich_ban = "N5"; x.chu_chuan = chu; });
    const kq = await chay(m, man, n5, { kichBan: undefined, phatLai: sttGia({ chu }), giong: "khong" });
    assert.equal(kq.banThu.length, 1, JSON.stringify(kq.banThuKhongCham));
    const n = kq.banThu[0].nhanh[0];
    assert.equal(n.kichBan.cauHinh[0].validator.nhom, "sai_bi_chan");
    assert.deepEqual(n.tacDong.sttKhongCham, []);
    for (const ma of [1, 2]) assert.equal(typeof n.tacDong.batBien.find(b => b.ma === ma)!.stt, "number");
    assert.deepEqual(loiChayWav(kq), []);
    assert.equal(maThoatChayWav(kq), 0);
  } finally { m.don(); }
});

test("maThoatKhongManifest: --wav không tìm thấy manifest nào là mã 1 kèm thông báo; có manifest thì không chặn", () => {
  const r = maThoatKhongManifest([]);
  assert.equal(r?.ma, 1);
  assert.match(r!.thongBao, /manifest/u);
  assert.equal(maThoatKhongManifest(["a.manifest.json"]), null);
});
