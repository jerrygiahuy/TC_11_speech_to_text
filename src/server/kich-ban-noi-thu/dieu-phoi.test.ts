import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { NerKetQua } from "@/shared/clinical/pii";
import { checkRecordingPrivacy } from "@/server/clinical/bound-privacy";
import { extractForRecording } from "@/server/clinical/extract-recording";
import { chayKichBan, dungVanBan, ganBanDaDuyet, moPhien, taoMoiTruong, type MoiTruong, type Phien } from "./dieu-phoi";
import { kichBanMau } from "./mau-test";
import { kichBanSchema, type KichBan } from "./schema";

/** Lịch hẹn giả có ngữ cảnh lượt khám trong data/eform/encounter-contexts.json (kichBanMau dùng LK-GIA-0461). */
const LICH_A = "LK-GIA-0456";
const LICH_B = "LK-GIA-0458";
const VAN_BAN = "BN: Đau ngực 3 ngày.\nBS: Khám thấy phù chân. Chỉ định điện tâm đồ, số lượng 1.";

function kichBan(sua?: (kb: KichBan) => void): KichBan {
  const kb = kichBanSchema.parse(kichBanMau());
  kb.cau_hinh = [{ lich_hen: LICH_A }];
  sua?.(kb);
  return kb;
}

function duyet(env: MoiTruong, lich: string, text = VAN_BAN) {
  const phien = moPhien(env, lich);
  const kiem = checkRecordingPrivacy(env.actor, { binding: phien.binding, text, mode: "conversation" },
    { store: env.store, tickets: env.tickets, auditDirectory: env.thuMucAudit });
  assert.equal(kiem.status, "passed");
  ganBanDaDuyet(env, phien, kiem.ticket!);
  return { phien, ticket: kiem.ticket! };
}

const tuyChon = (env: MoiTruong) => ({ store: env.store, tickets: env.tickets, runDirectory: env.thuMucRun, auditDirectory: env.thuMucAudit });
/**
 * Ảnh chụp data/clinical/ gồm tên, kích thước và mtime của từng file. Bỏ qua `walk-in-contexts/` vì encounter-context.test.ts
 * (chạy cùng lúc ở tiến trình khác) tạo rồi xóa file ở đó; mọi thay đổi ở nơi còn lại (kể cả sửa nội dung file có sẵn) đều lộ ra.
 */
function chupClinical(): Record<string, string> | null {
  if (!fs.existsSync("data/clinical")) return null;
  const ra: Record<string, string> = {};
  for (const rel of fs.readdirSync("data/clinical", { recursive: true }).map(String).sort()) {
    if (rel.split(/[\\/]/u).includes("walk-in-contexts")) continue;
    const st = fs.statSync(path.join("data/clinical", rel));
    ra[rel] = st.isDirectory() ? "dir" : `${st.size}:${st.mtimeMs}`;
  }
  return ra;
}
const files = (dir: string) => fs.readdirSync(dir).sort();
const doc = (env: MoiTruong, p: Phien) => JSON.stringify(env.store.read(p.encounterId));

/** Đổi generation hoặc content revision của phiên trong hồ sơ, giả lập phiên đã sang bản mới sau khi ticket được cấp. */
function nangPhien(env: MoiTruong, p: Phien, sua: { generation?: number; content_revision?: number }): Phien {
  const record = env.store.read(p.encounterId);
  env.store.update(record.id, record.revision, draft => {
    Object.assign(draft.recording_sessions.find(s => s.id === p.sessionId)!, sua, sua.content_revision ? { content_state: "awaiting_review" as const } : {});
    return draft;
  }, env.actor.doctorId, "2026-11-17T01:00:03Z");
  return { ...p, binding: { ...p.binding, ...sua } };
}

test("dungVanBan: hội thoại có nhãn BS/BN theo vai chuẩn, dictation không nhãn", () => {
  const kb = kichBan();
  assert.equal(dungVanBan(kb), "BS: Chào anh, anh cho tôi xin họ tên và ngày sinh.\nBN: Dạ tôi là Nguyễn Văn A, sinh ngày mười lăm tháng ba năm một chín bảy năm.");
  const doc = kichBan(k => { k.che_do = "dictation"; });
  assert.equal(dungVanBan(doc).includes("BS:"), false);
  assert.equal(dungVanBan(doc).split("\n").length, 2);
});

test("chayKichBan: chạy trọn một kịch bản trên chữ chuẩn, giữ raw, clean, transcript gửi đi, candidate và kết quả trích xuất", async () => {
  const goc = chupClinical();
  const kq = await chayKichBan(kichBan());
  assert.equal(kq.ma, "A1");
  assert.equal(kq.cheDo, "conversation");
  assert.equal(kq.trangThaiDuyet, "chua_duyet");
  assert.equal(kq.cauHinh.length, 1);
  const c = kq.cauHinh[0];
  assert.deepEqual(c.loi, []);
  assert.equal(c.lichHen, LICH_A);
  assert.equal(c.duongPii, "luat");
  assert.equal(c.riengTu.trangThai, "passed");
  assert.equal(c.riengTu.aiRoute, "external_allowed");
  assert.equal(c.riengTu.dongY, true);
  assert.ok(c.raw?.includes("Nguyễn Văn A"));
  assert.ok(c.clean && !c.clean.includes("Nguyễn Văn A"), "tên bị che trong bản đã che");
  assert.deepEqual(c.guiTrichXuat?.segments.map(s => s.vai_tro), ["bac_si", "benh_nhan"]);
  assert.ok(!JSON.stringify(c.guiTrichXuat?.segments).includes("Nguyễn Văn A"));
  assert.equal(c.extract?.ok, true);
  assert.ok(c.candidate?.candidate);
  assert.deepEqual(c.candidate?.validator, { ok: true });
  assert.ok(c.spans && c.spans.length > 0, "giữ spans (offset thật) của lần gọi chePii");
  assert.ok(c.spans!.every(s => s.start >= 0 && s.end > s.start && s.end <= c.raw!.length));
  assert.ok(c.raw!.slice(c.spans![0].start, c.spans![0].end).length > 0);
  assert.ok(Array.isArray(c.vungR11), "giữ vùng R11 (ước lượng)");
  assert.equal(c.r11KhongDinhVi, 0);
  assert.deepEqual(chupClinical(), goc, "không ghi gì vào data/clinical/ (kể cả sửa nội dung file có sẵn)");
});

test("chayKichBan: cau_hinh nhiều lịch hẹn cho ra từng kết quả riêng; đồng ý AI đi theo hồ sơ giả", async () => {
  const kb = kichBan(k => { k.cau_hinh = [{ lich_hen: LICH_A }, { ghi_chu: "không có lich_hen: dùng ngu_canh_gia" }, { lich_hen: "000123" }]; });
  const kq = await chayKichBan(kb);
  assert.deepEqual(kq.cauHinh.map(c => c.lichHen), [LICH_A, "LK-GIA-0461", "000123"]);
  assert.deepEqual(kq.cauHinh.map(c => c.riengTu.trangThai), ["passed", "passed", "passed"], "cả ba lịch hẹn đều qua chốt riêng tư nên kiểm được tuyến AI");
  for (const c of kq.cauHinh) {
    assert.equal(typeof c.riengTu.dongY, "boolean", `lịch hẹn ${c.lichHen} phải có trạng thái đồng ý rõ ràng`);
    assert.equal(c.riengTu.aiRoute, c.riengTu.dongY ? "external_allowed" : "local_only", c.lichHen);
  }
});

test("chayKichBan: lỗi từng bước ghi vào kết quả, không làm sập lượt chạy", async () => {
  const kq = await chayKichBan(kichBan(k => { k.cau_hinh = [{ lich_hen: "KHONG-CO-MA" }, { lich_hen: LICH_A }]; }));
  assert.equal(kq.cauHinh.length, 2);
  assert.equal(kq.cauHinh[0].riengTu.trangThai, "loi");
  assert.ok(kq.cauHinh[0].loi.length > 0);
  assert.equal(kq.cauHinh[0].extract, null);
  assert.equal(kq.cauHinh[1].extract?.ok, true, "cấu hình sau vẫn chạy");
});

test("chayKichBan: kịch bản lệch hash được đánh dấu, chế độ không bị ghi đè", async () => {
  const kb = kichBan(k => { k.duyet_dap_an = { ma_nguoi_duyet: "BS-GIA-01", ngay: "2026-01-10", sha256: "0".repeat(64) }; });
  const kq = await chayKichBan(kb);
  assert.equal(kq.trangThaiDuyet, "lech_hash");
  assert.equal(kq.cheDo, kb.che_do);
});

test("đường PII: yêu cầu luật + NER mà NER không chạy thì báo và chạy chỉ luật; NER chạy thì ghi luat+ner", async () => {
  const khongChay = await chayKichBan(kichBan(), { duongPii: "luat+ner", ner: async (): Promise<NerKetQua> => ({ trang_thai: "khong_chay" }) });
  assert.equal(khongChay.cauHinh[0].duongPiiYeuCau, "luat+ner");
  assert.equal(khongChay.cauHinh[0].duongPii, "luat");
  assert.ok(khongChay.cauHinh[0].loi.some(l => /NER không chạy/.test(l)));
  const chay = await chayKichBan(kichBan(), { duongPii: "luat+ner", ner: async (): Promise<NerKetQua> => ({ trang_thai: "chay", spans: [[]], nguong: 0.5, model_sha256: "a".repeat(64) }) });
  assert.equal(chay.cauHinh[0].duongPii, "luat+ner");
  assert.equal(chay.cauHinh[0].riengTu.ner?.trang_thai, "chay");
  assert.deepEqual(chay.cauHinh[0].loi, []);
});

// ---------------------------------------------------------------------------------------------------------------
// Kịch bản ★ (bất biến 3, mục 3 và mục 6): dữ liệu không sang sai lượt khám. Hai lớp thử riêng, mỗi lớp có đối chứng hợp lệ
// và kiểm không phát sinh artifact trong runDirectory, không đổi hồ sơ, không ghi nhật ký.
// ---------------------------------------------------------------------------------------------------------------
test("★ lớp ticket: ticket đã duyệt của lượt khám A cùng binding hiện hành hợp lệ của lượt khám B bị từ chối; đối chứng hợp lệ chạy được", async () => {
  const env = taoMoiTruong();
  try {
    const a = duyet(env, LICH_A);
    const b = duyet(env, LICH_B);
    assert.notEqual(a.phien.encounterId, b.phien.encounterId);
    const truocA = doc(env, a.phien), truocB = doc(env, b.phien);
    const runTruoc = files(env.thuMucRun), auditTruoc = files(env.thuMucAudit);

    await assert.rejects(extractForRecording(env.actor, a.ticket, b.phien.binding, tuyChon(env)), /thuộc lượt khám hoặc phiên bản khác/);

    assert.deepEqual(files(env.thuMucRun), runTruoc, "không có run nào được tạo");
    assert.deepEqual(files(env.thuMucAudit), auditTruoc, "không ghi nhật ký R13");
    assert.equal(doc(env, a.phien), truocA, "hồ sơ A không đổi");
    assert.equal(doc(env, b.phien), truocB, "hồ sơ B không đổi");

    // Đối chứng: cùng dữ liệu, ticket đúng lượt khám thì chạy được và có artifact.
    const run = await extractForRecording(env.actor, b.ticket, b.phien.binding, tuyChon(env));
    assert.deepEqual(run.binding, b.phien.binding);
    assert.ok(files(env.thuMucRun).length > 0);
    const ctrlA = await extractForRecording(env.actor, a.ticket, a.phien.binding, tuyChon(env));
    assert.deepEqual(ctrlA.binding, a.phien.binding);
  } finally { env.don(); }
});

/** Lớp session: đối chứng hợp lệ chạy trước (cùng ticket, binding chưa cũ), rồi phiên sang bản mới thì binding cũ phải bị từ chối. */
async function thuLopSession(sua: { generation?: number; content_revision?: number }) {
  const env = taoMoiTruong();
  try {
    const cu = duyet(env, LICH_A);
    const doiChung = await extractForRecording(env.actor, cu.ticket, cu.phien.binding, tuyChon(env));
    assert.deepEqual(doiChung.binding, cu.phien.binding, "đối chứng hợp lệ chạy được");
    const moi = nangPhien(env, cu.phien, sua);
    const truoc = doc(env, moi);
    const runTruoc = files(env.thuMucRun), auditTruoc = files(env.thuMucAudit);
    assert.ok(runTruoc.length > 0);

    await assert.rejects(extractForRecording(env.actor, cu.ticket, cu.phien.binding, tuyChon(env)), /Phiên hoặc phiên bản nội dung đã thay đổi/);

    assert.deepEqual(files(env.thuMucRun), runTruoc, "không phát sinh run mới");
    assert.deepEqual(files(env.thuMucAudit), auditTruoc, "không ghi nhật ký R13 mới");
    assert.equal(doc(env, moi), truoc, "hồ sơ không bị sửa");
  } finally { env.don(); }
}

test("★ lớp session: generation cũ bị từ chối; đối chứng hợp lệ chạy được", () => thuLopSession({ generation: 2 }));
test("★ lớp session: content revision cũ bị từ chối; đối chứng hợp lệ chạy được", () => thuLopSession({ content_revision: 2 }));

test("môi trường tạm nằm trong thư mục tạm của hệ điều hành và được xóa khi gọi don()", () => {
  const env = taoMoiTruong();
  assert.ok(path.resolve(env.goc).startsWith(path.resolve(os.tmpdir())) || path.resolve(env.goc).startsWith(path.resolve(fs.realpathSync(os.tmpdir()))));
  assert.ok(fs.existsSync(env.thuMucRun));
  env.don();
  assert.equal(fs.existsSync(env.goc), false);
});
