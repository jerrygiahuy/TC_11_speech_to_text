import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import aiOutputSchema from "../../../config/clinical/ai-output.schema.json";
import { resolveClinicalSchema } from "@/shared/clinical/schema";
import { chuanHoaCum, cumCamTrung } from "./chuan-hoa-so";
import { kichBanSchema, manifestSchema, SCHEMA_VERSION, type DapAn, type GiaTriCo, type KichBan, type Manifest } from "./schema";

export const THU_MUC_KICH_BAN = "data/kich-ban-noi-thu/kich-ban";
export const FILE_LICH_HEN = "data/clinic/appointments.json";
export const FILE_NGU_CANH_LUOT_KHAM = "data/eform/encounter-contexts.json";

export type TrangThaiDuyet = "da_duyet" | "chua_duyet" | "lech_hash";

// `chuanHoaCum` (mục 4.2) nay nằm ở chuan-hoa-so.ts cùng phép so cụm dùng chung; export lại ở đây để nơi gọi cũ không đổi.
export { chuanHoaCum };

function sapXepKhoa(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sapXepKhoa);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, sapXepKhoa((v as Record<string, unknown>)[k])]));
  }
  return v;
}

/** sha256 hex của `dap_an` sau khi chuẩn hóa JSON (khóa sắp xếp ổn định, không khoảng trắng). Nhận cả kịch bản lẫn một đối tượng đáp án. */
export function hashDapAn(kichBan: Pick<KichBan, "dap_an"> | DapAn): string {
  const dapAn = "dap_an" in kichBan ? kichBan.dap_an : kichBan;
  return createHash("sha256").update(JSON.stringify(sapXepKhoa(dapAn)), "utf8").digest("hex");
}

export function trangThaiDuyet(kichBan: KichBan): TrangThaiDuyet {
  if (!kichBan.duyet_dap_an) return "chua_duyet";
  return kichBan.duyet_dap_an.sha256 === hashDapAn(kichBan) ? "da_duyet" : "lech_hash";
}

type NutSchema = { [khoa: string]: unknown; properties?: Record<string, NutSchema>; type?: string | string[]; enum?: unknown[]; anyOf?: NutSchema[]; items?: NutSchema };

/** Kiểu của một ô AiOutput theo schema: object, mảng đối tượng, mảng chuỗi, hoặc lá. */
export interface LoaiO { kieu: "object" | "mang" | "mang_chuoi" | "boolean" | "number" | "enum" | "chuoi"; enum?: string[] }

let schemaAi: NutSchema | null = null;
function goc(): NutSchema {
  schemaAi ??= resolveClinicalSchema(aiOutputSchema) as NutSchema;
  return schemaAi;
}

const dsKieu = (n: NutSchema): string[] => (Array.isArray(n.type) ? n.type : n.type ? [n.type] : []);

function phanLoaiNut(n: NutSchema): LoaiO {
  if (n.properties) return { kieu: "object" };
  if (n.anyOf) {
    const con = n.anyOf.map(phanLoaiNut);
    return con.find(c => c.kieu !== "chuoi") ?? con[0];
  }
  const kieu = dsKieu(n);
  if (kieu.includes("array")) return n.items && dsKieu(n.items).includes("string") ? { kieu: "mang_chuoi" } : { kieu: "mang" };
  if (n.enum) return { kieu: "enum", enum: n.enum.filter((x): x is string => typeof x === "string") };
  if (kieu.includes("boolean")) return { kieu: "boolean" };
  if (kieu.includes("number") || kieu.includes("integer")) return { kieu: "number" };
  return { kieu: "chuoi" };
}

/**
 * Kiểu của ô mà JSON Pointer trỏ tới trong AiOutput (theo schema, không theo bản rỗng); null khi pointer không tồn tại.
 * Dừng ở mảng thì hợp lệ, không đi vào phần tử mảng.
 */
export function loaiPointer(pointer: string): LoaiO | null {
  if (!pointer.startsWith("/") || pointer === "/") return null;
  let cur: NutSchema = goc();
  for (const raw of pointer.slice(1).split("/")) {
    const khoa = raw.replace(/~1/gu, "/").replace(/~0/gu, "~");
    if (!cur.properties || !Object.hasOwn(cur.properties, khoa)) return null;
    cur = cur.properties[khoa];
  }
  return phanLoaiNut(cur);
}

/**
 * Kiểu của LÁ mà đường dẫn trỏ tới, đi được cả vào phần tử mảng (chỉ số số như "/phieu_kham/chan_doan/0/giai_doan"); null khi không có.
 * Khác `loaiPointer` (dừng ở mảng): dùng cho đường dẫn lá sinh từ đầu ra thật, để biết lá có phải enum không.
 */
export function loaiLa(pointer: string): LoaiO | null {
  if (!pointer.startsWith("/") || pointer === "/") return null;
  let cur: NutSchema = goc();
  for (const raw of pointer.slice(1).split("/")) {
    if (/^\d+$/u.test(raw)) {
      if (!cur.items) return null;
      cur = cur.items;
      continue;
    }
    const khoa = raw.replace(/~1/gu, "/").replace(/~0/gu, "~");
    if (!cur.properties || !Object.hasOwn(cur.properties, khoa)) return null;
    cur = cur.properties[khoa];
  }
  return phanLoaiNut(cur);
}

/** True khi pointer trỏ tới khóa có thật trong AiOutput (dừng ở mảng thì hợp lệ, không đi vào phần tử). */
export function pointerHopLe(pointer: string): boolean {
  return loaiPointer(pointer) !== null;
}

const chongNhau = (a: string, b: string) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);

function loiZod(err: { issues: { path: PropertyKey[]; message: string }[] }): string {
  return err.issues.map(i => `${i.path.map(String).join(".") || "(gốc)"}: ${i.message}`).join("; ");
}

/** Danh sách cụm của một giá trị `co` dạng chữ (một cụm hoặc nhiều cụm); rỗng với boolean và number. */
export function cumCuaCo(v: GiaTriCo): string[] {
  return typeof v === "string" ? [v] : Array.isArray(v) ? v : [];
}

/** Lỗi nếu kiểu giá trị `co` không hợp với ô; null nếu hợp. */
function loiKieuCo(p: string, v: GiaTriCo, loai: LoaiO): string | null {
  const chiVao = "trỏ vào thành phần con của ô (ví dụ /phieu_kham/di_ung/trang_thai, /chi_dinh/de_cap)";
  const dang = typeof v === "string" ? "chuỗi" : Array.isArray(v) ? "danh sách chuỗi" : typeof v === "boolean" ? "boolean" : "số";
  switch (loai.kieu) {
    case "mang":
      // Mảng đối tượng (items, thuoc_dang_dung, chan_doan): chỉ nhận DANH SÁCH cụm, so với chữ nối của mọi phần tử; chuỗi đơn bị từ chối.
      if (Array.isArray(v)) return null;
      return `"co" của "${p}" là mảng đối tượng, không nhận giá trị ${dang}: dùng danh sách cụm (string[]) hoặc ${chiVao}`;
    case "object":
      return `"co" của "${p}" là ô cấu trúc (${loai.kieu === "object" ? "object" : "mảng đối tượng"}), không nhận giá trị ${dang}: hãy ${chiVao}`;
    case "mang_chuoi":
      return typeof v === "string" || Array.isArray(v) ? null : `"co" của "${p}" là mảng chuỗi, chỉ nhận chuỗi hoặc danh sách chuỗi (nhận ${dang})`;
    case "boolean":
      return typeof v === "boolean" ? null : `"co" của "${p}" là ô boolean, cần true hoặc false (nhận ${dang})`;
    case "number":
      return typeof v === "number" ? null : `"co" của "${p}" là ô số, cần một số (nhận ${dang})`;
    case "enum":
      if (typeof v !== "string") return `"co" của "${p}" là ô enum, cần một mã duy nhất (nhận ${dang})`;
      return loai.enum?.includes(v) ? null : `"co" của "${p}" là ô enum, "${v}" không thuộc [${(loai.enum ?? []).join(", ")}]`;
    default:
      return typeof v === "string" || Array.isArray(v) ? null : `"co" của "${p}" là ô văn bản, cần chuỗi hoặc danh sách cụm (nhận ${dang})`;
  }
}

function kiemTrichXuat(kb: KichBan, tenFile: string): void {
  const tx = kb.dap_an.trich_xuat;
  const diem: [string, string][] = [
    ...Object.keys(tx.co).map(p => ["co", p] as [string, string]),
    ...tx.phai_de_trong.map(p => ["phai_de_trong", p] as [string, string]),
    ...tx.khong_duoc_co.map(k => ["khong_duoc_co", k.path] as [string, string]),
    ...tx.cam_dien_ca_o.map(p => ["cam_dien_ca_o", p] as [string, string]),
    ...(tx.bo_qua ?? []).map(p => ["bo_qua", p] as [string, string]),
    ...(tx.gioi_han ?? []).map(g => ["gioi_han", g.path] as [string, string]),
  ];
  for (const [truong, p] of diem) {
    if (!pointerHopLe(p)) throw new Error(`${tenFile}: JSON Pointer "${p}" trong dap_an.trich_xuat.${truong} không tồn tại trong cấu trúc AiOutput`);
  }
  for (const [p, v] of Object.entries(tx.co)) {
    const loi = loiKieuCo(p, v, loaiPointer(p)!);
    if (loi) throw new Error(`${tenFile}: ${loi}`);
  }
  const coKhoa = Object.keys(tx.co);
  for (const [truong, ds] of [["phai_de_trong", tx.phai_de_trong], ["cam_dien_ca_o", tx.cam_dien_ca_o], ["bo_qua", tx.bo_qua ?? []]] as [string, string[]][]) {
    for (const p of ds) {
      const trung = coKhoa.find(c => chongNhau(c, p));
      if (trung) throw new Error(`${tenFile}: mâu thuẫn, "${p}" nằm trong "${truong}" nhưng "co" có "${trung}" (trùng hoặc lồng nhau)`);
    }
  }
  for (const { path: p, chi_duoc_chua } of tx.gioi_han ?? []) {
    if (chi_duoc_chua.some(c => chuanHoaCum(c) === "")) throw new Error(`${tenFile}: "gioi_han" của "${p}" có cụm "chi_duoc_chua" rỗng (chỉ có khoảng trắng)`);
    for (const [truong, ds] of [["co", coKhoa], ["bo_qua", tx.bo_qua ?? []]] as [string, string[]][]) {
      const trung = ds.find(c => chongNhau(c, p));
      if (trung) throw new Error(`${tenFile}: mâu thuẫn, "${p}" có trong "gioi_han" nhưng "${truong}" có "${trung}" (trùng hoặc lồng nhau): mỗi ô chỉ chấm theo một cách`);
    }
  }
  const gh = tx.gioi_han ?? [];
  for (const [i, g] of gh.entries()) {
    const trung = gh.slice(i + 1).find(h => chongNhau(h.path, g.path));
    if (trung) throw new Error(`${tenFile}: "gioi_han" có hai mục trùng hoặc lồng nhau: "${g.path}" và "${trung.path}"`);
  }
  for (const { path: p, gia_tri_cam } of tx.khong_duoc_co) {
    const giaTri = tx.co[p];
    if (giaTri === undefined) continue;
    for (const cum of cumCuaCo(giaTri)) {
      for (const cam of gia_tri_cam) {
        // Dùng đúng phép xét của bộ chấm: cụm cấm chỉ "chứa trong" đáp án khi bộ chấm thật sự coi nó trúng (ranh giới token, có xét phủ định).
        if (cumCamTrung(cum, cam)) throw new Error(`${tenFile}: mâu thuẫn, giá trị "co" của "${p}" chứa cụm bị cấm "${cam}"`);
      }
    }
  }
}

function docIdLichHen(file: string): Set<string> {
  const ds = JSON.parse(fs.readFileSync(file, "utf8")) as { id: string }[];
  return new Set(ds.map(l => l.id));
}

function docIdNguCanhLuotKham(file: string): Set<string> {
  const ds = (JSON.parse(fs.readFileSync(file, "utf8")) as { contexts: { appointment_id: string }[] }).contexts;
  return new Set(ds.map(c => c.appointment_id));
}

/** Đọc và kiểm mọi `*.json` trong thư mục kịch bản; ném Error tiếng Việt có tên file khi sai. */
export function docKichBan(thuMuc: string = THU_MUC_KICH_BAN, tuyChon: { fileLichHen?: string; fileNguCanh?: string } = {}): KichBan[] {
  const fileLichHen = tuyChon.fileLichHen ?? FILE_LICH_HEN;
  const fileNguCanh = tuyChon.fileNguCanh ?? FILE_NGU_CANH_LUOT_KHAM;
  const lichHen = docIdLichHen(fileLichHen);
  const moDuoc = docIdNguCanhLuotKham(fileNguCanh);
  const files = fs.readdirSync(thuMuc).filter(f => f.endsWith(".json")).sort();
  const ketQua: KichBan[] = [];
  const daThay = new Map<string, string>();
  for (const f of files) {
    let tho: unknown;
    try { tho = JSON.parse(fs.readFileSync(path.join(thuMuc, f), "utf8")); }
    catch (e) { throw new Error(`${f}: không đọc được JSON (${e instanceof Error ? e.message : String(e)})`); }
    const version = (tho as { schema_version?: unknown } | null)?.schema_version;
    if (version !== SCHEMA_VERSION) throw new Error(`${f}: schema_version lạ (${JSON.stringify(version)}), chỉ hỗ trợ ${SCHEMA_VERSION}`);
    const kq = kichBanSchema.safeParse(tho);
    if (!kq.success) throw new Error(`${f}: sai cấu trúc kịch bản: ${loiZod(kq.error)}`);
    const kb = kq.data;
    const truoc = daThay.get(kb.ma);
    if (truoc) throw new Error(`${f}: mã "${kb.ma}" trùng với file ${truoc}`);
    daThay.set(kb.ma, f);
    if (f !== `${kb.ma}.json`) throw new Error(`${f}: tên file không trùng mã kịch bản "${kb.ma}" (cần ${kb.ma}.json)`);
    const lichDung = [
      { truong: "ngu_canh_gia.ma_lich_hen", ma: kb.ngu_canh_gia.ma_lich_hen },
      ...kb.cau_hinh.flatMap((c, i) => (typeof c.lich_hen === "string" ? [{ truong: `cau_hinh[${i}].lich_hen`, ma: c.lich_hen }] : [])),
    ];
    for (const { truong, ma } of lichDung) {
      if (!lichHen.has(ma)) throw new Error(`${f}: ${truong} "${ma}" không có trong ${fileLichHen}`);
      if (!moDuoc.has(ma)) throw new Error(`${f}: ${truong} "${ma}" có trong ${fileLichHen} nhưng không có ngữ cảnh lượt khám trong ${fileNguCanh}, không mở được lịch hẹn này`);
    }
    kiemTrichXuat(kb, f);
    ketQua.push(kb);
  }
  return ketQua;
}

/** Đọc một manifest bản thu. */
export function docManifest(file: string): Manifest {
  const ten = path.basename(file);
  let tho: unknown;
  try { tho = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { throw new Error(`${ten}: không đọc được JSON (${e instanceof Error ? e.message : String(e)})`); }
  const kq = manifestSchema.safeParse(tho);
  if (!kq.success) throw new Error(`${ten}: sai cấu trúc manifest: ${loiZod(kq.error)}`);
  return kq.data;
}
