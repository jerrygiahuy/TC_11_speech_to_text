import assert from "node:assert/strict";
import { test } from "node:test";
import { ghepTheoNguoiNoi } from "@/shared/clinical/vai-tro-nguoi-noi";
import type { SttResult } from "./continuous";
import { taoBoGhepChu } from "./ghep-chu";
import { reviseWords, type SpeakerWord } from "./speakers";

const w = (text: string, start: number, speaker: number | null = 1, overlap = false): SpeakerWord => ({ text, start_ms: start, end_ms: start + 400, speaker, overlap });
/** replace_from_ms đủ lớn: giữ nguyên các từ đã có (không có thì mặc định 0 và xóa hết, như logic cũ). */
const KEEP = 1e9;
const kq = (p: Partial<SttResult>): SttResult => ({ transcript: "", inference_ms: 0, audio_ms: 0, no_speech: false, ...p });

test("chỉ chốt tới stable_until_ms, phần sau là chữ tạm", () => {
  const b = taoBoGhepChu();
  const r = b.nhan(kq({ words: [w("tôi", 0), w("bị", 500), w("đau", 1000)], stable_until_ms: 1000 }));
  assert.equal(r.chuChot, "\nNgười nói 1: tôi bị");
  assert.ok(r.chuTam.endsWith("đau"));
  assert.ok(!r.chuTam.includes("bị"));
});

test("replace_from_ms thay đúng phần đuôi đã sửa", () => {
  const b = taoBoGhepChu();
  b.nhan(kq({ words: [w("tôi", 0), w("bị", 500), w("đao", 1000)], stable_until_ms: 500 }));
  const r = b.nhan(kq({ replace_from_ms: 1000, words: [w("đau", 1000), w("ngực", 1500)], stable_until_ms: 1000 }));
  assert.ok(r.chuChot?.endsWith("bị"));
  assert.ok(r.chuTam.endsWith("đau ngực"));
  assert.ok(!r.chuTam.includes("đao"));
});

test("từ cắt qua ranh giới xét theo start_ms, không mất từ", () => {
  const b = taoBoGhepChu();
  const dai: SpeakerWord = { text: "khó", start_ms: 800, end_ms: 1600, speaker: 1, overlap: false };
  const r1 = b.nhan(kq({ words: [w("tôi", 0), dai], stable_until_ms: 1000 }));
  assert.ok(r1.chuChot?.endsWith("tôi khó"));
  const r2 = b.nhan(kq({ replace_from_ms: 1000, words: [w("thở", 1600)], final: true }));
  assert.ok(r2.chuChot?.endsWith("thở") && !r2.chuChot.includes("khó"));
});

test("final chốt hết phần còn lại", () => {
  const b = taoBoGhepChu();
  b.nhan(kq({ words: [w("a", 0), w("b", 500)], stable_until_ms: 500 }));
  const r = b.nhan(kq({ final: true, replace_from_ms: KEEP }));
  assert.ok(r.chuChot?.endsWith("b"));
  assert.equal(r.chuTam, "");
});

test("đổi người nói tạo nhãn và lastSpeaker giữ giữa các lần chốt", () => {
  const b = taoBoGhepChu();
  const r1 = b.nhan(kq({ words: [w("một", 0, 1), w("hai", 500, 2), w("ba", 1000, 2)], stable_until_ms: 1000 }));
  assert.equal(r1.chuChot, ghepTheoNguoiNoi([w("một", 0, 1), w("hai", 500, 2)]).text);
  assert.ok(r1.chuChot?.includes("Người nói 2"));
  const r2 = b.nhan(kq({ final: true, replace_from_ms: KEEP }));
  // người 2 đang nói tiếp: không mở lượt mới
  assert.equal(r2.chuChot, "ba");
});

test("không có từ trong khoảng chốt thì không trả chữ chốt", () => {
  const b = taoBoGhepChu();
  assert.equal(b.nhan(kq({ words: [w("a", 0)], stable_until_ms: 0 })).chuChot, null);
  assert.equal(b.nhan(kq({ replace_from_ms: KEEP })).chuChot, null);
  assert.equal(b.nhan(kq({ final: true, replace_from_ms: KEEP })).chuChot, "\nNgười nói 1: a");
});

// Logic cũ chép nguyên văn từ DenoisedMic.accept (trước khi tách), dùng làm đối chứng.
function boGhepCu() {
  let words: SpeakerWord[] = [];
  let emittedUntil = 0;
  let lastSpeaker: number | null | undefined;
  return (part: SttResult) => {
    let chot: string | null = null;
    let tam = "";
    const showInterim = (t: string) => { tam = t; };
    const callbacks = { current: { onText: (t: string) => { chot = t; } } };
    words = reviseWords(words, { replace_from_ms: part.replace_from_ms ?? 0, words: part.words ?? [] });
    const boundary = part.final ? Infinity : (part.stable_until_ms ?? 0);
    const committed = words.filter((word) => word.start_ms >= emittedUntil && word.start_ms < boundary);
    if (committed.length) {
      const ghep = ghepTheoNguoiNoi(committed, lastSpeaker);
      lastSpeaker = ghep.cuoi;
      callbacks.current.onText(ghep.text);
    }
    emittedUntil = Math.max(emittedUntil, boundary);
    words = words.filter((word) => word.start_ms >= boundary);
    showInterim(ghepTheoNguoiNoi(words, lastSpeaker).text);
    return { chuChot: chot as string | null, chuTam: tam };
  };
}

test("đối chứng với logic cũ trên chuỗi giả ngẫu nhiên có hạt cố định", () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let ca = 0; ca < 40; ca++) {
    const moi = taoBoGhepChu();
    const cu = boGhepCu();
    let t = 0;
    for (let buoc = 0; buoc < 12; buoc++) {
      const replace = Math.max(0, t - Math.floor(rnd() * 3000));
      const n = Math.floor(rnd() * 5);
      const words: SpeakerWord[] = [];
      let s = replace;
      for (let i = 0; i < n; i++) {
        const sp = rnd() < 0.1 ? null : (rnd() < 0.5 ? 1 : 2);
        words.push({ text: `t${ca}${buoc}${i}`, start_ms: s, end_ms: s + 300 + Math.floor(rnd() * 900), speaker: sp, overlap: rnd() < 0.1 });
        s += 200 + Math.floor(rnd() * 800);
      }
      t = Math.max(t, s);
      const part = kq({ words, replace_from_ms: rnd() < 0.2 ? undefined : replace, stable_until_ms: rnd() < 0.2 ? undefined : Math.floor(t * rnd()), final: buoc === 11 });
      assert.deepEqual(moi.nhan(part), cu(part), `ca ${ca} bước ${buoc}`);
    }
  }
});
