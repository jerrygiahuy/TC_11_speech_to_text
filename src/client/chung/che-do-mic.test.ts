import assert from "node:assert/strict";
import test from "node:test";
import { cheDoMic, cheDoMicTuPhanHoi, GHI_CHU_CHINH_SACH, GHI_CHU_LOI_KIEM_TRA } from "./che-do-mic";

const base = { thuMucModel: "models/stt/zipformer-vi" };

test("zipformer thiếu model Node vẫn hiện micro (DenoisedMic tự báo khi bấm)", () => {
  assert.deepEqual(cheDoMic({ ...base, provider: "zipformer", sanSang: false, thieu: ["models/silero_vad.onnx"] }), { mode: "zipformer" });
});

test("zipformer đủ model hiện micro", () => {
  assert.deepEqual(cheDoMic({ ...base, provider: "zipformer", sanSang: true, thieu: [] }), { mode: "zipformer" });
});

test("provider khác zipformer bị chặn theo chính sách", () => {
  assert.deepEqual(cheDoMic({ ...base, provider: "openai", sanSang: false, thieu: [] }), { mode: "blocked", note: GHI_CHU_CHINH_SACH });
});

test("gọi /api/asr lỗi thì chặn với ghi chú lỗi kiểm tra", () => {
  assert.deepEqual(cheDoMic(null), { mode: "blocked", note: GHI_CHU_LOI_KIEM_TRA });
});

const loi = { mode: "blocked", note: GHI_CHU_LOI_KIEM_TRA };

test("phản hồi 403 kèm provider zipformer vẫn chặn", () => {
  assert.deepEqual(cheDoMicTuPhanHoi(false, { provider: "zipformer", sanSang: false, thieu: [] }), loi);
});

test("phản hồi 500 kèm provider zipformer vẫn chặn", () => {
  assert.deepEqual(cheDoMicTuPhanHoi(false, { provider: "zipformer", sanSang: true, thieu: [] }), loi);
});

test("200 nhưng JSON thiếu provider thì chặn với ghi chú lỗi kiểm tra", () => {
  assert.deepEqual(cheDoMicTuPhanHoi(true, { sanSang: true }), loi);
});

test("200 nhưng JSON là null hoặc không phải object thì chặn", () => {
  assert.deepEqual(cheDoMicTuPhanHoi(true, null), loi);
  assert.deepEqual(cheDoMicTuPhanHoi(true, "zipformer"), loi);
  assert.deepEqual(cheDoMicTuPhanHoi(true, ["zipformer"]), loi);
});

test("200 với provider web thì chặn theo chính sách", () => {
  assert.deepEqual(cheDoMicTuPhanHoi(true, { provider: "web" }), { mode: "blocked", note: GHI_CHU_CHINH_SACH });
});

test("200 với provider zipformer, sanSang false, thiếu VAD vẫn hiện micro", () => {
  assert.deepEqual(cheDoMicTuPhanHoi(true, { provider: "zipformer", sanSang: false, thieu: ["models/silero_vad.onnx"] }), { mode: "zipformer" });
});
