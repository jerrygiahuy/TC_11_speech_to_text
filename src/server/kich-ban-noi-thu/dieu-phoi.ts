import "server-only";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ClinicalActor, ClinicalExtraction, PrivacyCheckResult, TranscriptBinding } from "@/shared/clinical/api";
import { chePii, type NerKetQua } from "@/shared/clinical/pii";
import { emptyDefinition } from "@/shared/clinical/schema";
import type { AiOutput, RecordingSession, Transcript } from "@/shared/clinical/types";
import { checkRecordingPrivacy, requireRecordingContext } from "@/server/clinical/bound-privacy";
import { getDemoClinicalActor, resolveEncounterContext } from "@/server/clinical/encounter-context";
import { contextFromVitals, mockClinicalExtraction, validateClinicalExtraction } from "@/server/clinical/extraction";
import { extractForRecording } from "@/server/clinical/extract-recording";
import type { goiNer } from "@/server/clinical/ner-client";
import { clinicalAllowlist } from "@/server/clinical/pii-allowlist";
import { PrivacyTickets } from "@/server/clinical/privacy";
import { ClinicalRepository } from "@/server/clinical/repository";
import { createRecordingTicketValidator } from "@/server/clinical/reviewed-transcripts";
import { openEncounter } from "@/server/clinical/service";
import { trangThaiDuyet, type TrangThaiDuyet } from "./loader";
import type { KichBan } from "./schema";

/** Đường che PII đã dùng: chỉ luật (R1-R8 + R11), hoặc luật cộng lớp NER local. */
export type DuongPii = "luat" | "luat+ner";

/**
 * Môi trường cô lập trên thư mục tạm của hệ điều hành: store, ticket, run, audit và bản chép lời đã duyệt
 * đều nằm dưới `goc`, không đụng `data/clinical/`. Gọi `don()` để xóa.
 */
export interface MoiTruong {
  goc: string;
  store: ClinicalRepository;
  tickets: PrivacyTickets;
  actor: ClinicalActor;
  thuMucRun: string;
  thuMucAudit: string;
  thuMucDaDuyet: string;
  don(): void;
}

export function taoMoiTruong(now: () => number = Date.now): MoiTruong {
  const goc = fs.mkdtempSync(path.join(os.tmpdir(), "cham-kich-ban-"));
  const con = (ten: string) => { const d = path.join(goc, ten); fs.mkdirSync(d, { recursive: true }); return d; };
  return {
    goc, store: new ClinicalRepository(con("store")), tickets: new PrivacyTickets(now), actor: getDemoClinicalActor(),
    thuMucRun: con("runs"), thuMucAudit: con("audit"), thuMucDaDuyet: con("reviewed"),
    don: () => fs.rmSync(goc, { recursive: true, force: true }),
  };
}

export interface Phien { binding: TranscriptBinding; encounterId: string; sessionId: string }

/** Mở lượt khám từ lịch hẹn giả và thêm một phiên ghi âm (generation 1, content revision 1), như `setup()` của extract-recording.test.ts. */
export function moPhien(env: MoiTruong, lichHen: string): Phien {
  const opened = openEncounter(resolveEncounterContext(env.actor, lichHen), env.store);
  const session = emptyDefinition<RecordingSession>("recordingSession");
  Object.assign(session, { id: randomUUID(), encounter_id: opened.record.id, device_id: "cham-kich-ban", generation: 1, sequence: 1,
    started_at: "2026-11-17T01:00:00Z", ended_at: "2026-11-17T01:00:01Z", state: "stopped", content_state: "awaiting_review", content_revision: 1 });
  env.store.update(opened.record.id, opened.record.revision, record => { record.recording_sessions.push(session); return record; }, env.actor.doctorId, "2026-11-17T01:00:01Z");
  return { encounterId: opened.record.id, sessionId: session.id,
    binding: { encounter_id: opened.record.id, recording_session_id: session.id, generation: 1, content_revision: 1 } };
}

/** Gắn bản chép lời đã duyệt (lưu qua validator của ticket) vào phiên, như bước attach_reviewed của recording-service. */
export function ganBanDaDuyet(env: MoiTruong, phien: Phien, ticket: string): void {
  const receipt = createRecordingTicketValidator(env.tickets, env.thuMucDaDuyet).validate(ticket, phien.binding);
  const record = env.store.read(phien.encounterId);
  env.store.update(record.id, record.revision, draft => {
    const target = draft.recording_sessions.find(item => item.id === phien.sessionId)!;
    target.reviewed_transcripts.push({ content_revision: phien.binding.content_revision, digest: receipt.digest, transcript_id: receipt.transcript_id,
      transcript_revision: receipt.transcript_revision, artifact_id: receipt.artifact_id, reviewed_at: "2026-11-17T01:00:02Z", reviewed_by: env.actor.doctorId });
    target.reviewed_content_revision = phien.binding.content_revision; target.reviewed_digest = receipt.digest; target.content_state = "reviewed";
    return draft;
  }, env.actor.doctorId, "2026-11-17T01:00:02Z");
}

/**
 * Văn bản đầu vào của chặng PII từ `loi_thoai` trên CHỮ CHUẨN.
 * Quy ước (mục 8.4, "vai và PII do người kiểm tra sửa đúng"): hội thoại thì mỗi lượt một dòng `BS: ` hoặc `BN: ` theo vai chuẩn
 * của lượt đó, nên `tickets.approved` gán vai đúng ngay. Dictation thì không nhãn, đoạn không nhãn được sản phẩm coi là `bac_si`.
 * `chi_dan` (không đọc) và `chong_len` không vào văn bản.
 */
export function dungVanBan(kb: Pick<KichBan, "che_do" | "loi_thoai">): string {
  return kb.loi_thoai.map(l => (kb.che_do === "conversation" ? `${l.vai === "bac_si" ? "BS" : "BN"}: ${l.doc}` : l.doc)).join("\n");
}

export interface KetQuaRiengTu {
  trangThai: "passed" | "blocked" | "loi";
  /** Mã lý do chốt chặn R11 (không kèm trích đoạn). */
  lyDo: string[];
  aiRoute: PrivacyCheckResult["ai_route"] | null;
  dongY: boolean | null;
  ner: PrivacyCheckResult["ner"] | null;
  loi?: string;
}

export interface KetQuaCandidate {
  /** Bản nháp ứng viên trước validator; null khi bộ mock ném lỗi (chặn trước khi có candidate). */
  candidate: AiOutput | null;
  loiMock?: string;
  /** null khi không có candidate để kiểm. */
  validator: { ok: true } | { ok: false; loi: string } | null;
}

export interface KetQuaCauHinh {
  lichHen: string;
  duongPiiYeuCau: DuongPii;
  /** Đường PII thực tế: `luat+ner` chỉ khi NER thật sự chạy. */
  duongPii: DuongPii;
  riengTu: KetQuaRiengTu;
  /** Chữ đầu vào bộ che (NFC, các đoạn nối bằng "\n"); null khi chưa tính được. */
  raw: string | null;
  /** Bản đã che (kể cả phần tự che thêm); null khi chưa có. */
  clean: string | null;
  /** Vùng R1-R8 trên `raw` (offset thật từ `chePii`, chỉ vị trí và nhãn, không có chữ PII); null khi chưa dựng được raw. */
  spans: { start: number; end: number }[] | null;
  /** Vùng R11 tự che thêm trên `raw`: R11 chỉ trả đoạn chữ nên vị trí là ƯỚC LƯỢNG (lần xuất hiện đầu tiên chưa nằm trong vùng khác). */
  vungR11: { start: number; end: number }[] | null;
  /** Số đoạn R11 tự che mà không tìm lại được vị trí trên raw (không vào `vungR11`). */
  r11KhongDinhVi: number;
  /** Transcript gửi bộ trích xuất (`tickets.approved`); null khi bị chặn hoặc lỗi. */
  guiTrichXuat: Transcript | null;
  extract: { ok: true; run: ClinicalExtraction } | { ok: false; loi: string } | null;
  candidate: KetQuaCandidate | null;
  loi: string[];
}

export interface KetQuaKichBan {
  ma: string;
  cheDo: KichBan["che_do"];
  goi: KichBan["goi"];
  trangThaiDuyet: TrangThaiDuyet;
  /** Nguồn chữ đầu vào PII và trích xuất: chữ chuẩn dựng từ `loi_thoai`, hoặc chữ STT đã gán vai truyền qua `vanBan`. */
  nguonChu: NguonChu;
  vanBan: string;
  cauHinh: KetQuaCauHinh[];
}

export type NguonChu = "chu_chuan" | "stt";

export interface TuyChonChay {
  duongPii?: DuongPii;
  /** Hàm gọi NER local; chỉ dùng khi `duongPii === "luat+ner"`. */
  ner?: typeof goiNer;
  /** Chữ đầu vào từ ngoài (chữ STT đã gán vai, nhãn `BS:`/`BN:`) thay cho `dungVanBan(kb)`; không truyền thì chạy trên chữ chuẩn như cũ. */
  vanBan?: string;
}

const thongBao = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Chạy mọi `cau_hinh[]` của một kịch bản trên chữ chuẩn; không ném lỗi, lỗi từng bước ghi vào kết quả. */
export async function chayKichBan(kb: KichBan, tuyChon: TuyChonChay = {}): Promise<KetQuaKichBan> {
  const cauHinh = kb.cau_hinh.length ? kb.cau_hinh : [{}];
  const ketQua: KetQuaCauHinh[] = [];
  const nguonChu: NguonChu = tuyChon.vanBan === undefined ? "chu_chuan" : "stt";
  const vanBan = tuyChon.vanBan ?? dungVanBan(kb);
  for (const c of cauHinh) {
    const lichHen = typeof c.lich_hen === "string" ? c.lich_hen : kb.ngu_canh_gia.ma_lich_hen;
    ketQua.push(await chayMotCauHinh(kb, vanBan, lichHen, tuyChon));
  }
  return { ma: kb.ma, cheDo: kb.che_do, goi: kb.goi, trangThaiDuyet: trangThaiDuyet(kb), nguonChu, vanBan, cauHinh: ketQua };
}

async function chayMotCauHinh(kb: KichBan, vanBan: string, lichHen: string, tuyChon: TuyChonChay): Promise<KetQuaCauHinh> {
  const duongYeuCau: DuongPii = tuyChon.duongPii ?? "luat";
  const kq: KetQuaCauHinh = { lichHen, duongPiiYeuCau: duongYeuCau, duongPii: "luat",
    riengTu: { trangThai: "loi", lyDo: [], aiRoute: null, dongY: null, ner: null },
    raw: null, clean: null, spans: null, vungR11: null, r11KhongDinhVi: 0, guiTrichXuat: null, extract: null, candidate: null, loi: [] };
  let env: MoiTruong | null = null;
  try {
    env = taoMoiTruong();
    const phien = moPhien(env, lichHen);
    const text = vanBan.trim();
    let ner: NerKetQua | undefined;
    if (duongYeuCau === "luat+ner") {
      if (!tuyChon.ner) kq.loi.push("Yêu cầu luật + NER nhưng không có hàm gọi NER; chạy chỉ luật.");
      else {
        try { ner = await tuyChon.ner([text]); } catch (e) { kq.loi.push(`NER lỗi, chạy chỉ luật: ${thongBao(e)}`); }
      }
    }
    kq.duongPii = ner?.trang_thai === "chay" ? "luat+ner" : "luat";
    if (duongYeuCau === "luat+ner" && kq.duongPii === "luat") kq.loi.push("NER không chạy (trạng thái khác 'chay'); kết quả là chỉ luật.");

    // raw: đúng chuỗi đầu vào bộ che của lượt này (cùng known, allowlist, NER như `tickets.check`).
    try {
      const nguon = requireRecordingContext(env.actor, phien.binding, env.store);
      const che = chePii(text, nguon.known, clinicalAllowlist(), ner?.trang_thai === "chay" ? { spans: ner.spans, nguong: ner.nguong } : undefined);
      kq.raw = che.raw;
      kq.spans = che.spans.map(s => ({ start: s.start, end: s.end }));
      const daDung = che.spans.map(s => ({ start: s.start, end: s.end }));
      kq.vungR11 = [];
      for (const m of che.auto_masked) {
        // Chỉ lấy đoạn chữ để tìm vị trí, không lưu lại (excerpt chứa chính PII).
        const chuoi = m.excerpt.normalize("NFC");
        let tu = 0, at = -1;
        for (let i = che.raw.indexOf(chuoi, tu); i >= 0; i = che.raw.indexOf(chuoi, tu)) {
          tu = i + 1;
          if (!daDung.some(v => i < v.end && v.start < i + chuoi.length)) { at = i; break; }
        }
        if (chuoi && at >= 0) { const v = { start: at, end: at + chuoi.length }; kq.vungR11.push(v); daDung.push(v); } else kq.r11KhongDinhVi++;
      }
    } catch (e) { kq.loi.push(`Không dựng được raw: ${thongBao(e)}`); }

    let kiem: PrivacyCheckResult | null = null;
    try {
      kiem = checkRecordingPrivacy(env.actor, { binding: phien.binding, text: vanBan, mode: kb.che_do },
        { store: env.store, tickets: env.tickets, auditDirectory: env.thuMucAudit, ...(ner ? { nerKetQua: ner } : {}) });
      kq.clean = kiem.preview;
      kq.riengTu = { trangThai: kiem.status, lyDo: kiem.gate.reasons.map(r => r.reason), aiRoute: kiem.ai_route, dongY: kiem.dong_y.trang_thai, ner: kiem.ner };
    } catch (e) { kq.riengTu = { ...kq.riengTu, trangThai: "loi", loi: thongBao(e) }; kq.loi.push(`Kiểm riêng tư lỗi: ${thongBao(e)}`); }
    if (!kiem || kiem.status !== "passed" || !kiem.ticket) return kq;

    try { ganBanDaDuyet(env, phien, kiem.ticket); } catch (e) { kq.loi.push(`Gắn bản đã duyệt lỗi: ${thongBao(e)}`); return kq; }
    try { kq.guiTrichXuat = env.tickets.approved(kiem.ticket, phien.binding); } catch (e) { kq.loi.push(`Dựng transcript gửi trích xuất lỗi: ${thongBao(e)}`); }

    // Nhánh giữ candidate: cùng transcript đã duyệt và cùng context, tách khỏi extractForRecording.
    if (kq.guiTrichXuat) {
      const record = env.store.read(phien.encounterId);
      const context = contextFromVitals(record.sinh_hieu, record.encounter_at);
      const c: KetQuaCandidate = { candidate: null, validator: null };
      try { c.candidate = mockClinicalExtraction(kq.guiTrichXuat, context); }
      catch (e) { c.loiMock = thongBao(e); }
      if (c.candidate) {
        try { validateClinicalExtraction(structuredClone(c.candidate), kq.guiTrichXuat, context); c.validator = { ok: true }; }
        catch (e) { c.validator = { ok: false, loi: thongBao(e) }; }
      }
      kq.candidate = c;
    }

    try {
      const run = await extractForRecording(env.actor, kiem.ticket, phien.binding, { store: env.store, tickets: env.tickets, runDirectory: env.thuMucRun, auditDirectory: env.thuMucAudit });
      kq.extract = { ok: true, run };
    } catch (e) { kq.extract = { ok: false, loi: thongBao(e) }; }
  } catch (e) {
    kq.loi.push(`Lỗi dựng môi trường: ${thongBao(e)}`);
  } finally {
    try { env?.don(); } catch { /* thư mục tạm sẽ do hệ điều hành dọn */ }
  }
  return kq;
}
