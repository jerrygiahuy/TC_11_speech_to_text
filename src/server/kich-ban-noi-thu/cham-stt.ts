import "server-only";
import { PHU_DINH_DAU, DANG_SO, chuanHoaCum, chuanHoaSo, coCum, timCum } from "./chuan-hoa-so";
import type { DapAn } from "./schema";
import { boNhan, giongTu, tachTu } from "./giong-tu";

/**
 * Bộ chấm STT (docs/bo-kich-ban-noi-thu.md mục 8.1): so chữ ra của STT với chữ chuẩn.
 * - WER tính trên chữ KHÔNG đổi số (không áp `chuanHoaSo`, không áp `suaChu`) để không che lỗi nghe số.
 * - Từ khóa bắt buộc và phủ định so theo ranh giới token qua `viTriCum`, cả dạng chữ lẫn dạng sau `chuanHoaSo` ("năm miligam" và "5 mg" cùng đúng).
 * Hàm chỉ nhận chuỗi; `chuChuan` có thể lấy từ `dap_an.stt.chu_chuan` hoặc manifest bản thu.
 */

/** Ngưỡng số từ THÊM liên tiếp để coi là một đoạn "lời giả" ước lượng. 5 từ: ngắn hơn thường chỉ là lỗi nghe lẻ hoặc tiếng đệm. */
export const NGUONG_LOI_GIA = 5;

export type TrangThaiPhuDinh = "giu" | "mat" | "dao";

export interface KetQuaTuKhoa {
  cum: string;
  dung: boolean;
}

export interface KetQuaPhuDinh {
  cum: string;
  /** giu: thấy đúng cụm phủ định; dao: thấy dạng khẳng định mà không có phủ định đi trước; mat: không thấy cả hai. */
  trangThai: TrangThaiPhuDinh;
}

export interface KetQuaLoiGia {
  /** Luôn true: chỉ có chữ, không có mốc thời gian, nên chưa đo được "lời trong đoạn không có lời nói" (xem giới hạn mục 8.5). */
  uocLuong: true;
  nguong: number;
  soDoan: number;
  /** Tổng số từ nằm trong các đoạn THÊM liên tiếp dài từ `nguong` trở lên. */
  soTu: number;
}

export interface KetQuaChamStt {
  soTuChuan: number;
  soTuStt: number;
  khop: number;
  thay: number;
  them: number;
  xoa: number;
  /** (thay + thêm + xóa) / số từ chuẩn; null khi chữ chuẩn rỗng. */
  wer: number | null;
  tuKhoa: KetQuaTuKhoa[];
  tuKhoaDung: number;
  tuKhoaTong: number;
  phuDinh: KetQuaPhuDinh[];
  phuDinhGiu: number;
  phuDinhMat: number;
  phuDinhDao: number;
  loiGia: KetQuaLoiGia;
}

interface DangVan { van: string; vanSo: string }

/**
 * `chuanHoaSo` đổi "bảy mươi hai lần một phút" thành "72 lần 1 phút" chứ không về "72 lần/phút" như từ khóa đáp án; bổ sung ở đây (không sửa
 * chuan-hoa-so.ts) phép gộp "lần/nhịp + một/1/trên/mỗi + phút/giờ/giây" thành "lần/phút" cho cả chữ STT lẫn cụm đáp án.
 */
const nhipTheoThoiGian = (s: string) => s.replace(/(?<![\p{L}\p{N}])(lần|nhịp)\s+(?:một|1|trên|mỗi)\s+(phút|giờ|giây)(?![\p{L}\p{N}])/gu, "$1/$2");
const soHoa = (s: string) => nhipTheoThoiGian(chuanHoaSo(s));

/** Chữ tìm cụm: bỏ nhãn đầu dòng; dạng chữ (như `chuanHoaCum`) và dạng đã chuẩn hóa số. */
function dangVan(chu: string): DangVan {
  const g = boNhan(chu);
  return { van: chuanHoaCum(g), vanSo: soHoa(g) };
}

/** Cụm có mặt (theo ranh giới token, không xét phủ định) ở dạng chữ hoặc dạng đã chuẩn hóa số; so cả dạng dính số-đơn vị ("5mg") lẫn thường. */
function coMat(v: DangVan, cum: string): boolean {
  const k = chuanHoaCum(cum), kSo = soHoa(cum);
  return !!k && DANG_SO.some(f => coCum(f(v.van), f(k)) || coCum(f(v.vanSo), f(kSo)));
}

/** Cụm khẳng định có mặt ở chỗ KHÔNG bị phủ định ngay trước (dùng `timCum`). */
function coMatKhongPhuDinh(v: DangVan, cum: string): boolean {
  const k = chuanHoaCum(cum), kSo = soHoa(cum);
  return !!k && DANG_SO.some(f => timCum(f(v.van), f(k)) || timCum(f(v.vanSo), f(kSo)));
}

export function chamStt(dapAn: Pick<DapAn["stt"], "tu_khoa_bat_buoc" | "phu_dinh">, chuChuan: string, chuStt: string): KetQuaChamStt {
  const tuChuan = tachTu(boNhan(chuChuan)), tuStt = tachTu(boNhan(chuStt));
  const giong = giongTu(tuChuan, tuStt);
  const dem = { khop: 0, thay: 0, them: 0, xoa: 0 };
  let doan = 0, tuTrongDoan = 0, chay = 0;
  const dongDoan = () => { if (chay >= NGUONG_LOI_GIA) { doan++; tuTrongDoan += chay; } chay = 0; };
  for (const c of giong) {
    dem[c.loai]++;
    if (c.loai === "them") chay++; else dongDoan();
  }
  dongDoan();

  const v = dangVan(chuStt);
  const tuKhoa = dapAn.tu_khoa_bat_buoc.map(cum => ({ cum, dung: coMat(v, cum) }));
  const phuDinh = dapAn.phu_dinh.map((cum): KetQuaPhuDinh => {
    if (coMat(v, cum)) return { cum, trangThai: "giu" };
    const thuong = cum.normalize("NFC").toLocaleLowerCase("vi").trim();
    const khangDinh = thuong.replace(PHU_DINH_DAU, "");
    // Dạng khẳng định có mặt mà không có phủ định đi trước: phủ định đã bị đảo thành khẳng định.
    if (khangDinh && khangDinh !== thuong && coMatKhongPhuDinh(v, khangDinh)) return { cum, trangThai: "dao" };
    return { cum, trangThai: "mat" };
  });
  const demPd = (t: TrangThaiPhuDinh) => phuDinh.filter(p => p.trangThai === t).length;

  return {
    soTuChuan: tuChuan.length, soTuStt: tuStt.length, ...dem,
    wer: tuChuan.length ? (dem.thay + dem.them + dem.xoa) / tuChuan.length : null,
    tuKhoa, tuKhoaDung: tuKhoa.filter(t => t.dung).length, tuKhoaTong: tuKhoa.length,
    phuDinh, phuDinhGiu: demPd("giu"), phuDinhMat: demPd("mat"), phuDinhDao: demPd("dao"),
    loiGia: { uocLuong: true, nguong: NGUONG_LOI_GIA, soDoan: doan, soTu: tuTrongDoan },
  };
}
