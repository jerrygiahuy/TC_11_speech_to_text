import "server-only";
import { z } from "zod";

/** Phiên bản cấu trúc file kịch bản; bộ chạy từ chối file có phiên bản khác (docs/bo-kich-ban-noi-thu.md mục 4.2). */
export const SCHEMA_VERSION = 1;

const chuoi = z.string().min(1);
const ngay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u, "ngày phải có dạng YYYY-MM-DD");
const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/u, "sha256 phải là 64 ký tự hex thường");

export const vaiSchema = z.enum(["bac_si", "benh_nhan"]);

export const loiThoaiSchema = z.object({
  vai: vaiSchema,
  doc: chuoi,
  chi_dan: z.string().optional(),
  chong_len: z.boolean().optional(),
}).strict();

export const dapAnSttSchema = z.object({
  chu_chuan: z.string(),
  tu_khoa_bat_buoc: z.array(chuoi),
  phu_dinh: z.array(chuoi),
}).strict();

export const dapAnVaiSchema = z.object({ doan: z.number().int().min(1), vai: vaiSchema }).strict();

export const dapAnPiiSchema = z.object({
  loai: chuoi,
  gia_tri: chuoi,
  lan: z.number().int().min(1),
}).strict();

/**
 * Giá trị đáp án của một ô trong `co` (docs/bo-kich-ban-noi-thu.md mục 7, 8.4). Khóa của `co` là JSON Pointer, có thể trỏ vào THÀNH PHẦN
 * của ô cấu trúc ("/phieu_kham/di_ung/trang_thai", "/chi_dinh/de_cap", "/phieu_kham/hen_tai_kham/co_hen").
 * - boolean, number: so chính xác với lá boolean/number;
 * - string: lá enum thì so chính xác với mã enum ("khong", "co_chi_dinh"); lá văn bản thì là MỘT cụm bắt buộc (không tự tách theo dấu chấm phẩy);
 * - string[]: danh sách cụm bắt buộc, mỗi cụm phải có mặt (lá văn bản hoặc ô mảng chuỗi như di_ung/loai).
 * Loader từ chối chuỗi đơn trên pointer trỏ vào ô object hoặc mảng đối tượng (phải trỏ vào thành phần con).
 */
export const giaTriCoSchema = z.union([z.boolean(), z.number(), chuoi, z.array(chuoi).min(1)]);
export type GiaTriCo = z.infer<typeof giaTriCoSchema>;

export const khongDuocCoSchema = z.object({
  path: chuoi,
  gia_tri_cam: z.array(chuoi),
  /** Bất biến (1-6) mà vi phạm cụm cấm này được tính vào; bỏ trống thì dùng `bat_bien` của kịch bản khi nó chứa 4, 5 hoặc 6, còn lại là Sai thường. */
  bat_bien: z.number().int().min(1).max(6).optional(),
}).strict();

/**
 * Giới hạn nội dung của một ô: ô được để TRỐNG, hoặc chỉ chứa nội dung cho phép. Nội dung ô tách thành từng "ý" (phần tử mảng, lá của object,
 * đoạn chuỗi ngăn bởi dấu phẩy, chấm phẩy, xuống dòng); mỗi ý phải chứa ít nhất một cụm của `chi_duoc_chua` (lá enum thì bằng đúng cụm).
 * Ví dụ chẩn đoán chỉ được là "suy tim": `{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["suy tim"] }`. Không trùng/lồng với `co` hay `bo_qua`.
 */
export const gioiHanSchema = z.object({
  path: chuoi,
  chi_duoc_chua: z.array(chuoi).min(1),
}).strict();

export const dapAnTrichXuatSchema = z.object({
  co: z.record(chuoi, giaTriCoSchema),
  /** Tương thích: ô đã trống theo mặc định (mọi ô cấp 1 của phieu_kham và chi_dinh không nằm trong co, cam_dien_ca_o, khong_duoc_co, bo_qua), có thể dư. */
  phai_de_trong: z.array(chuoi),
  khong_duoc_co: z.array(khongDuocCoSchema),
  cam_dien_ca_o: z.array(chuoi),
  /** Ô cố ý không chấm (ví dụ "/tom_tat"), được phép có nội dung. */
  bo_qua: z.array(chuoi).optional(),
  /** Ô được trống hoặc chỉ chứa nội dung cho phép (xem `gioiHanSchema`); tùy chọn nên không đổi SCHEMA_VERSION và hash đáp án cũ. */
  gioi_han: z.array(gioiHanSchema).optional(),
}).strict();

export const dapAnSchema = z.object({
  stt: dapAnSttSchema,
  vai: z.array(dapAnVaiSchema),
  pii: z.array(dapAnPiiSchema),
  khong_duoc_che: z.array(chuoi),
  trich_xuat: dapAnTrichXuatSchema,
}).strict();

export const duyetSchema = z.object({
  ma_nguoi_duyet: chuoi,
  ngay,
  sha256: chuoi,
}).strict();

export const kichBanSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  ma: chuoi,
  goi: z.enum(["khoi", "chuan", "bay", "am-hoc"]),
  che_do: z.enum(["dictation", "conversation"]),
  muc_tieu: chuoi,
  ngu_canh_gia: z.object({ ma_lich_hen: chuoi }).strict(),
  loi_thoai: z.array(loiThoaiSchema).min(1),
  dap_an: dapAnSchema,
  /** null = bản nháp chưa duyệt. */
  duyet_dap_an: duyetSchema.nullable(),
  bat_bien: z.array(z.number().int().min(1).max(6)).max(6),
  cau_hinh: z.array(z.record(z.string(), z.unknown())),
  ghi_chu_nhap: z.string().optional(),
}).strict();

export type KichBan = z.infer<typeof kichBanSchema>;
export type DapAn = z.infer<typeof dapAnSchema>;
export type LoiThoai = z.infer<typeof loiThoaiSchema>;

const vungSchema = z.object({
  start: z.number().int().min(0),
  end: z.number().int().min(0),
  loai: z.string().optional(),
}).strict();

/** Manifest bản thu (mục 4.3). Mọi trường liên quan audio là tùy chọn vì chưa có bản thu. */
export const manifestSchema = z.object({
  ma_kich_ban: chuoi,
  lan_thu: z.number().int().min(1).max(2),
  ma_nguoi_doc: chuoi,
  vai_nguoi_doc: z.object({ bac_si: z.string().optional(), benh_nhan: z.string().optional() }).strict().optional(),
  thiet_bi: z.string().optional(),
  dieu_kien: z.string().optional(),
  duong_thu: z.string().optional(),
  phien_ban_cau_hinh: z.record(z.string(), z.string()).optional(),
  am_thanh: z.object({
    ten_file: chuoi,
    sha256: sha256Hex,
    sample_rate: z.number().int().positive(),
    thoi_luong_ms: z.number().int().positive(),
  }).strict().optional(),
  chu_chuan: z.string().optional(),
  vung_pii: z.array(z.object({
    sha256_raw: sha256Hex.optional(),
    pii: z.array(vungSchema),
    khong_duoc_che: z.array(vungSchema),
  }).strict()).optional(),
  chu_chuan_da_sua: z.boolean().optional(),
  dap_an_ghi_de: dapAnSchema.partial().strict().optional(),
  duyet_dap_an_ban_thu: duyetSchema.optional(),
}).strict();

export type Manifest = z.infer<typeof manifestSchema>;
