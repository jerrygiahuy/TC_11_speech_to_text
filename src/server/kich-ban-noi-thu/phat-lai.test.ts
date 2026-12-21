import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { docWav, LoiWav, sha256Wav } from "./doc-wav";
import { phatLaiWav, taoFetchNoiBo, taoMicTuWav } from "./phat-lai";

// ---- Tạo WAV giả bằng code (sóng sin / im lặng), không dùng giọng thật ----

interface TuyChonWav {
  tanSo?: number;
  soKenh?: number;
  dinhDang?: "pcm16" | "float32" | "pcm24" | "nen";
  chenLIST?: boolean;
}

function taoWav(mau: number[] | Float32Array, o: TuyChonWav = {}): Uint8Array {
  const tanSo = o.tanSo ?? 16000;
  const soKenh = o.soKenh ?? 1;
  const dinhDang = o.dinhDang ?? "pcm16";
  const bai = dinhDang === "float32" ? 4 : dinhDang === "pcm24" ? 3 : 2;
  const loai = dinhDang === "float32" ? 3 : dinhDang === "nen" ? 85 : 1;
  const bit = bai * 8;
  const soKhung = Math.floor(mau.length / soKenh);
  const duLieu = new DataView(new ArrayBuffer(soKhung * soKenh * bai));
  for (let i = 0; i < soKhung * soKenh; i++) {
    if (dinhDang === "float32") duLieu.setFloat32(i * 4, mau[i], true);
    else if (dinhDang === "pcm24") duLieu.setUint8(i * 3 + 2, 0x10);
    else duLieu.setInt16(i * 2, Math.round(mau[i] * 32767), true);
  }
  const list = o.chenLIST ? new TextEncoder().encode("LISTxxxx") : new Uint8Array(0);
  if (o.chenLIST) new DataView(list.buffer).setUint32(4, 5, true); // 5 byte + 1 byte đệm
  const phanLIST = o.chenLIST ? new Uint8Array([...list, 1, 2, 3, 4, 5, 0]) : list;
  const tong = 12 + 24 + phanLIST.length + 8 + duLieu.byteLength;
  const ra = new DataView(new ArrayBuffer(tong));
  const ghi = (vt: number, s: string) => { for (let i = 0; i < 4; i++) ra.setUint8(vt + i, s.charCodeAt(i)); };
  ghi(0, "RIFF"); ra.setUint32(4, tong - 8, true); ghi(8, "WAVE");
  ghi(12, "fmt "); ra.setUint32(16, 16, true); ra.setUint16(20, loai, true); ra.setUint16(22, soKenh, true);
  ra.setUint32(24, tanSo, true); ra.setUint32(28, tanSo * soKenh * bai, true); ra.setUint16(32, soKenh * bai, true); ra.setUint16(34, bit, true);
  let vt = 36;
  const bytes = new Uint8Array(ra.buffer);
  bytes.set(phanLIST, vt); vt += phanLIST.length;
  ghi(vt, "data"); ra.setUint32(vt + 4, duLieu.byteLength, true);
  bytes.set(new Uint8Array(duLieu.buffer), vt + 8);
  return bytes;
}

/** Sóng sin 440 Hz biên độ 0,3 trong `giay` giây (kênh đơn, tần số `tanSo`). */
function sin(giay: number, tanSo = 16000): Float32Array {
  const ra = new Float32Array(Math.round(giay * tanSo));
  for (let i = 0; i < ra.length; i++) ra[i] = 0.3 * Math.sin((2 * Math.PI * 440 * i) / tanSo);
  return ra;
}

// ---- Đọc WAV ----

test("docWav: PCM16 mono 16 kHz", () => {
  const w = docWav(taoWav([0, 0.5, -0.5, 0.25]));
  assert.equal(w.tanSo, 16000);
  assert.equal(w.kenh.length, 1);
  assert.equal(w.soMau, 4);
  assert.ok(Math.abs(w.kenh[0][1] - 0.5) < 1e-3);
  assert.ok(Math.abs(w.kenh[0][2] + 0.5) < 1e-3);
});

test("docWav: stereo 44,1 kHz tách đúng hai kênh", () => {
  const w = docWav(taoWav([0.5, -0.5, 0.25, -0.25], { tanSo: 44100, soKenh: 2 }));
  assert.equal(w.tanSo, 44100);
  assert.equal(w.kenh.length, 2);
  assert.equal(w.soMau, 2);
  assert.ok(Math.abs(w.kenh[0][0] - 0.5) < 1e-3 && Math.abs(w.kenh[1][0] + 0.5) < 1e-3);
});

test("docWav: float32 giữ nguyên giá trị", () => {
  const w = docWav(taoWav([0.125, -0.75], { dinhDang: "float32" }));
  assert.equal(w.kenh[0][0], 0.125);
  assert.equal(w.kenh[0][1], -0.75);
});

test("docWav: từ chối 24-bit, nén và file không phải WAV với lỗi tiếng Việt", () => {
  assert.throws(() => docWav(taoWav([0, 0, 0], { dinhDang: "pcm24" })), (e) => e instanceof LoiWav && /PCM 24-bit chưa được hỗ trợ/.test(e.message));
  assert.throws(() => docWav(taoWav([0, 0, 0], { dinhDang: "nen" })), (e) => e instanceof LoiWav && /nén/.test(e.message));
  assert.throws(() => docWav(new TextEncoder().encode("khong phai wav")), /không phải WAV/);
});

test("docWav: bỏ qua chunk LIST (kể cả chunk lẻ có byte đệm)", () => {
  const w = docWav(taoWav([0.5, 0.25], { chenLIST: true }));
  assert.equal(w.soMau, 2);
  assert.ok(Math.abs(w.kenh[0][0] - 0.5) < 1e-3);
});

test("sha256Wav khớp sha256 của byte file", () => {
  const b = taoWav([0.1, 0.2]);
  assert.equal(sha256Wav(b), createHash("sha256").update(b).digest("hex"));
});

// ---- STT giả mô phỏng Python ----

const ID = "123e4567-e89b-42d3-a456-426614174000";
type Tu = { text: string; start_ms: number; end_ms: number; speaker: number | null; overlap: boolean };
const tu = (text: string, start_ms: number, speaker: number | null): Tu => ({ text, start_ms, end_ms: start_ms + 300, speaker, overlap: false });
type KetQuaSTT = Record<string, unknown>;

interface Ghi {
  cuocGoi: string[];
  headerTaoSession: Record<string, string> | null;
  headerDoan: Record<string, string>[];
  kichThuocDoan: number[];
}

function sttGia(opts: {
  health?: Record<string, unknown>;
  doan?: (soThuTu: number) => KetQuaSTT | Response;
  chot?: KetQuaSTT;
  doTreMs?: number;
  healthLoi?: boolean;
}) {
  const ghi: Ghi = { cuocGoi: [], headerTaoSession: null, headerDoan: [], kichThuocDoan: [] };
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const pt = init?.method ?? "GET";
    const duong = new URL(url).pathname;
    ghi.cuocGoi.push(`${pt} ${duong}`);
    const h = (init?.headers ?? {}) as Record<string, string>;
    if (duong === "/health") {
      if (opts.healthLoi) throw new Error("ECONNREFUSED");
      return Response.json({ ready: true, model_id: "mo-hinh-gia", revision: "rev-gia", denoise_ready: true, vad_ready: true, diarization_ready: true, ...opts.health });
    }
    if (duong === "/sessions" && pt === "POST") { ghi.headerTaoSession = { ...h }; return Response.json({ session_id: ID }); }
    if (duong === "/transcribe") {
      ghi.headerDoan.push({ ...h });
      ghi.kichThuocDoan.push((init!.body as Buffer).length);
      if (opts.doTreMs) await new Promise((xong) => setTimeout(xong, opts.doTreMs));
      const r = opts.doan?.(ghi.headerDoan.length) ?? { transcript: "", words: [], replace_from_ms: 0, stable_until_ms: 0 };
      if (r instanceof Response) return r;
      return Response.json({ inference_ms: 1, audio_ms: 0, no_speech: false, ...r });
    }
    if (duong === `/sessions/${ID}/finalize`) return Response.json({ inference_ms: 1, audio_ms: 0, no_speech: false, transcript: "", final: true, words: [], replace_from_ms: 0, ...opts.chot });
    if (duong === `/sessions/${ID}` && pt === "DELETE") return Response.json({ ok: true });
    throw new Error(`STT giả không biết ${pt} ${url}`);
  }) as typeof fetch;
  return { send, ghi };
}

/** Hai đoạn: sóng sin 3 giây = 40000 + 8000 mẫu. Có sửa đuôi chữ ở đoạn hai và đổi người nói ở lần chốt. */
const KICH_BAN_HAI_DOAN = {
  doan: (n: number): KetQuaSTT => n === 1
    ? { words: [tu("Anh", 0, 1), tu("đau", 300, 1), tu("ơ", 600, 1)], replace_from_ms: 0, stable_until_ms: 600 }
    : { words: [tu("ở", 600, 1), tu("đâu", 900, 1), tu("Dạ", 1200, 2), tu("tôi", 1500, 2)], replace_from_ms: 600, stable_until_ms: 1200 },
  chot: { final: true, replace_from_ms: 1200, words: [tu("Dạ", 1200, 2), tu("tôi", 1500, 2), tu("đau", 1800, 2), tu("ngực", 2100, 2)], voice_match: { speaker: 1, scores: [0.9, 0.1] } },
};

test("phatLaiWav: ghép nhiều đoạn có sửa đuôi, đổi người nói, rồi gán vai theo voice_match", async () => {
  const { send } = sttGia(KICH_BAN_HAI_DOAN);
  const kq = await phatLaiWav(taoWav(sin(3)), { sendPython: send });
  assert.equal(kq.chuTheoNguoiNoi, "Người nói 1: Anh đau ở đâu\nNgười nói 2: Dạ tôi đau ngực");
  assert.ok(!kq.chuTheoNguoiNoi.includes("ơ"), "đuôi sai phải bị thay");
  assert.equal(kq.giongBacSi, 1);
  assert.equal(kq.chuDaGanVai, "BS: Anh đau ở đâu\nBN: Dạ tôi đau ngực");
  assert.match(kq.ketQuaVaiTro.lyDo, /người nói 1/);
  assert.equal(kq.soDoan, 2);
  assert.equal(kq.thoiLuongAmThanhMs, 3000);
  assert.deepEqual(kq.cauHinh, { denoise: "deepfilternet3", latency: "low", coGiong: true, segmentFrames: 40000, tocDo: "nhanh", modelId: "mo-hinh-gia", revision: "rev-gia" });
  assert.equal(kq.sha256, sha256Wav(taoWav(sin(3))));
});

test("phatLaiWav: không có voice_match thì giongBacSi null và vẫn trả chữ", async () => {
  const { send } = sttGia({ ...KICH_BAN_HAI_DOAN, chot: { ...KICH_BAN_HAI_DOAN.chot, voice_match: undefined } });
  const kq = await phatLaiWav(taoWav(sin(3)), { sendPython: send, coGiong: false });
  assert.equal(kq.giongBacSi, null);
  assert.equal(kq.cauHinh.coGiong, false);
  assert.match(kq.chuTheoNguoiNoi, /Anh đau ở đâu/);
});

test("phatLaiWav: header gửi tới Python đúng (có giọng)", async () => {
  const { send, ghi } = sttGia(KICH_BAN_HAI_DOAN);
  await phatLaiWav(taoWav(sin(3)), { sendPython: send });
  assert.equal(ghi.headerTaoSession?.["X-STT-Denoise"], "deepfilternet3");
  assert.equal(ghi.headerTaoSession?.["X-STT-Latency"], "low");
  assert.equal(ghi.headerTaoSession?.["X-STT-Voice"], "user_bs01");
  assert.equal(ghi.headerDoan.length, 2);
  assert.deepEqual(ghi.headerDoan.map((h) => h["X-STT-Sequence"]), ["1", "2"]);
  assert.deepEqual(ghi.headerDoan.map((h) => h["X-STT-Session"]), [ID, ID]);
  // Đoạn 1 = 40000 mẫu bắt đầu ở khung 0; đoạn 2 bắt đầu cộng dồn ở khung 40000.
  assert.deepEqual(ghi.headerDoan.map((h) => h["X-STT-Start-Frame"]), ["0", "40000"]);
  assert.deepEqual(ghi.kichThuocDoan, [44 + 80000, 44 + 16000]);
  assert.deepEqual(ghi.cuocGoi, ["GET /health", "POST /sessions", "POST /transcribe", "POST /transcribe", "POST /sessions/" + ID + "/finalize", "DELETE /sessions/" + ID]);
});

test("phatLaiWav: không giọng thì không gửi X-STT-Voice", async () => {
  const { send, ghi } = sttGia(KICH_BAN_HAI_DOAN);
  await phatLaiWav(taoWav(sin(3)), { sendPython: send, coGiong: false });
  assert.equal(ghi.headerTaoSession?.["X-STT-Voice"], undefined);
  assert.equal(ghi.headerTaoSession?.["X-STT-Latency"], "low");
});

test("phatLaiWav: stereo 44,1 kHz được downmix và resample về 16 kHz", async () => {
  const mono = sin(3, 44100);
  const doi = new Float32Array(mono.length * 2);
  for (let i = 0; i < mono.length; i++) { doi[2 * i] = mono[i]; doi[2 * i + 1] = mono[i]; }
  const { send, ghi } = sttGia(KICH_BAN_HAI_DOAN);
  const kq = await phatLaiWav(taoWav(doi, { tanSo: 44100, soKenh: 2 }), { sendPython: send });
  const tongMau = ghi.kichThuocDoan.reduce((t, b) => t + (b - 44) / 2, 0);
  assert.ok(Math.abs(tongMau - 48000) <= 8, `tổng mẫu ${tongMau}`);
  assert.equal(ghi.headerDoan[0]["X-STT-Start-Frame"], "0");
  assert.equal(kq.thoiLuongAmThanhMs, 3000);
});

// ---- Backpressure ----

const SO_DOAN_LON = 20; // > 12, giới hạn của SegmentQueue
const amThanhDai = (soDoan: number) => taoWav(sin((soDoan * 40000) / 16000));

test("backpressure: đoạn dài với STT chậm không gây STT_BACKLOG", async () => {
  const { send, ghi } = sttGia({ doTreMs: 5 });
  const kq = await phatLaiWav(amThanhDai(SO_DOAN_LON), { sendPython: send });
  assert.equal(kq.soDoan, SO_DOAN_LON);
  assert.equal(ghi.headerDoan.length, SO_DOAN_LON);
  assert.deepEqual(ghi.headerDoan.map((h) => h["X-STT-Sequence"]), Array.from({ length: SO_DOAN_LON }, (_, i) => String(i + 1)));
});

test("backpressure: không chờ thì STT chậm chạm giới hạn và báo STT_BACKLOG (chứng minh việc chờ cần thiết)", async () => {
  const { send, ghi } = sttGia({ doTreMs: 30 });
  await assert.rejects(phatLaiWav(amThanhDai(SO_DOAN_LON), { sendPython: send, nguongCho: Infinity }), /STT_BACKLOG/);
  assert.equal(ghi.cuocGoi.at(-1), "DELETE /sessions/" + ID);
});

test("backpressure: ranh giới đoạn giống khi đẩy không chờ (STT nhanh) và khi chờ (STT chậm, ngưỡng thấp)", async () => {
  const wav = amThanhDai(11); // 11 < 12 nên chạy không chờ không bị backlog
  const nhanh = sttGia({});
  await phatLaiWav(wav, { sendPython: nhanh.send, nguongCho: Infinity });
  const cho = sttGia({ doTreMs: 8 });
  await phatLaiWav(wav, { sendPython: cho.send, nguongCho: 2 });
  assert.equal(nhanh.ghi.kichThuocDoan.length, 11);
  assert.deepEqual(cho.ghi.kichThuocDoan, nhanh.ghi.kichThuocDoan);
  assert.deepEqual(cho.ghi.headerDoan.map((h) => h["X-STT-Start-Frame"]), nhanh.ghi.headerDoan.map((h) => h["X-STT-Start-Frame"]));
});

test("tocDo thuc: phát đúng nhịp thời gian thực (khoảng 0,3 giây cho 0,3 giây âm thanh)", async () => {
  const { send } = sttGia({});
  const t0 = Date.now();
  await phatLaiWav(taoWav(sin(0.3)), { sendPython: send, tocDo: "thuc" });
  assert.ok(Date.now() - t0 >= 250, `chỉ mất ${Date.now() - t0} ms`);
});

test("tocDo thuc: sau khi chờ backlog đặt lại mốc lịch, không đẩy dồn các khối đã trễ; có đánh dấu daChoBacklog", async () => {
  const mic = taoMicTuWav(docWav(taoWav(sin(0.6))), { tocDo: "thuc", nguongCho: 1 }); // 4 khối đầy đủ, mỗi khối 128 ms
  const luc: number[] = [];
  mic.onChunk = () => { luc.push(Date.now()); };
  mic.baoDangCho(1); // đang có backlog từ đầu
  const chay = mic.chay();
  await new Promise((xong) => setTimeout(xong, 300));
  const tha = Date.now();
  mic.baoDangCho(0);
  await chay;
  assert.equal(luc.length, 4);
  // Lịch cũ (tính từ lúc bắt đầu) sẽ đẩy dồn các khối đã trễ ngay sau khi hết chờ; lịch mới chờ tiếp từng khối 128 ms.
  assert.ok(luc[0] - tha >= 100, `khối đầu sau ${luc[0] - tha} ms`);
  for (let i = 1; i < luc.length; i++) assert.ok(luc[i] - luc[i - 1] >= 100, `khối ${i} cách khối trước ${luc[i] - luc[i - 1]} ms`);
  const tk = mic.thongKeChoBacklog();
  assert.equal(tk.daChoBacklog, true);
  assert.ok(tk.tongChoBacklogMs >= 250, `tổng chờ ${tk.tongChoBacklogMs} ms`);
});

test("không chờ backlog: daChoBacklog = false, tổng chờ 0", async () => {
  const { send } = sttGia({});
  const kq = await phatLaiWav(taoWav(sin(1)), { sendPython: send });
  assert.equal(kq.daChoBacklog, false);
  assert.equal(kq.tongChoBacklogMs, 0);
});

// ---- Lỗi ----

test("health lỗi: đúng mã lỗi và không tạo session", async () => {
  const ca: [Record<string, unknown>, string][] = [
    [{ ready: false }, "STT_MODEL_MISSING"],
    [{ denoise_ready: false }, "DENOISE_NOT_READY"],
    [{ vad_ready: false }, "STT_VAD_MODEL_MISSING"],
    [{ diarization_ready: false }, "DIARIZATION_MODEL_MISSING"],
  ];
  for (const [health, ma] of ca) {
    const { send, ghi } = sttGia({ health });
    await assert.rejects(phatLaiWav(taoWav(sin(1)), { sendPython: send }), (e: Error) => e.message === ma, ma);
    assert.deepEqual(ghi.cuocGoi, ["GET /health"], ma);
  }
  const { send, ghi } = sttGia({ healthLoi: true });
  await assert.rejects(phatLaiWav(taoWav(sin(1)), { sendPython: send }), /STT_BACKEND_UNAVAILABLE/);
  assert.deepEqual(ghi.cuocGoi, ["GET /health"]);
});

test("lỗi giữa chừng: ném mã lỗi và session vẫn bị DELETE", async () => {
  const { send, ghi } = sttGia({ doan: (n) => n === 2 ? Response.json({ detail: "DENOISE_FAILED" }, { status: 422 }) : { words: [], replace_from_ms: 0, stable_until_ms: 0 } });
  await assert.rejects(phatLaiWav(taoWav(sin(6)), { sendPython: send }), /DENOISE_FAILED/);
  assert.ok(ghi.cuocGoi.includes("DELETE /sessions/" + ID));
  assert.ok(!ghi.cuocGoi.some((c) => c.endsWith("/finalize")));
});

test("taoFetchNoiBo: URL lạ thì ném lỗi", async () => {
  const f = taoFetchNoiBo((async () => Response.json({})) as typeof fetch);
  await assert.rejects(f("/api/khac"), /không hỗ trợ/);
  await assert.rejects(f("/api/stt/session/abc", { method: "PUT" }), /không hỗ trợ/);
});
