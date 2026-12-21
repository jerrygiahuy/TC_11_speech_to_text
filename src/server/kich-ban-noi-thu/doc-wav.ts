import "server-only";
import { createHash } from "node:crypto";

/**
 * Đọc file WAV cho bộ phát lại (docs/bo-kich-ban-noi-thu.md mục 10).
 * Chỉ nhận RIFF/WAVE PCM 16-bit (format 1) và float 32-bit (format 3), mono hoặc nhiều kênh, tần số bất kỳ.
 * Định dạng khác báo lỗi rõ ràng, không tự đoán. Chunk lạ (LIST, fact...) được bỏ qua.
 */

export interface AmThanhWav {
  /** Mẫu theo kênh, chuẩn hóa về [-1, 1] */
  kenh: Float32Array[];
  tanSo: number;
  soMau: number;
}

export class LoiWav extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoiWav";
  }
}

export function sha256Wav(duLieu: Uint8Array): string {
  return createHash("sha256").update(duLieu).digest("hex");
}

export function docWav(duLieu: Uint8Array): AmThanhWav {
  const view = new DataView(duLieu.buffer, duLieu.byteOffset, duLieu.byteLength);
  const chu = (viTri: number) => String.fromCharCode(...duLieu.subarray(viTri, viTri + 4));
  if (duLieu.length < 12 || chu(0) !== "RIFF" || chu(8) !== "WAVE") {
    throw new LoiWav("File không phải WAV (thiếu tiêu đề RIFF/WAVE).");
  }
  let dinhDang: { loai: number; soKenh: number; tanSo: number; bit: number } | null = null;
  let viTriMau = -1;
  let doDaiMau = 0;
  for (let vt = 12; vt + 8 <= duLieu.length;) {
    const ten = chu(vt);
    const kichThuoc = view.getUint32(vt + 4, true);
    const batDau = vt + 8;
    if (ten === "fmt ") {
      if (kichThuoc < 16 || batDau + 16 > duLieu.length) throw new LoiWav("Chunk fmt của WAV bị hỏng.");
      dinhDang = {
        loai: view.getUint16(batDau, true), soKenh: view.getUint16(batDau + 2, true),
        tanSo: view.getUint32(batDau + 4, true), bit: view.getUint16(batDau + 14, true),
      };
    } else if (ten === "data") {
      viTriMau = batDau;
      // File cắt cụt hoặc ghi dở: lấy phần có thật.
      doDaiMau = Math.min(kichThuoc, duLieu.length - batDau);
      break;
    }
    vt = batDau + kichThuoc + (kichThuoc % 2);
  }
  if (!dinhDang) throw new LoiWav("WAV thiếu chunk fmt.");
  if (viTriMau < 0) throw new LoiWav("WAV thiếu chunk data.");
  const { loai, soKenh, tanSo, bit } = dinhDang;
  if (loai === 0xfffe) throw new LoiWav("WAV dạng EXTENSIBLE chưa được hỗ trợ; chuyển về PCM 16-bit hoặc float 32-bit.");
  const laPcm16 = loai === 1 && bit === 16;
  const laFloat32 = loai === 3 && bit === 32;
  if (!laPcm16 && !laFloat32) {
    const ten = loai === 1 ? `PCM ${bit}-bit` : loai === 3 ? `float ${bit}-bit` : `định dạng nén/lạ (mã ${loai})`;
    throw new LoiWav(`WAV ${ten} chưa được hỗ trợ; chỉ nhận PCM 16-bit và float 32-bit.`);
  }
  if (soKenh < 1) throw new LoiWav("WAV có số kênh không hợp lệ.");
  if (tanSo < 1) throw new LoiWav("WAV có tần số lấy mẫu không hợp lệ.");
  const baiMau = bit / 8;
  const soMau = Math.floor(doDaiMau / (baiMau * soKenh));
  if (soMau === 0) throw new LoiWav("WAV không có mẫu âm thanh nào.");
  const kenh = Array.from({ length: soKenh }, () => new Float32Array(soMau));
  for (let i = 0; i < soMau; i++) {
    for (let k = 0; k < soKenh; k++) {
      const vt = viTriMau + (i * soKenh + k) * baiMau;
      kenh[k][i] = laPcm16 ? view.getInt16(vt, true) / 32768 : view.getFloat32(vt, true);
    }
  }
  return { kenh, tanSo, soMau };
}
