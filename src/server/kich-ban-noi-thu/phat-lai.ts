import "server-only";
import { readFile } from "node:fs/promises";
import { downmixChannels, StreamingPcm16Resampler } from "@/lib/stt/audio";
import { openContinuousSession, type SttResult } from "@/lib/stt/continuous";
import { taoBoGhepChu } from "@/lib/stt/ghep-chu";
import type { MicPipeline } from "@/lib/stt/microphone";
import { proxyStt, proxySttSession } from "@/lib/stt/proxy";
import { SpeakerSessionClient } from "@/lib/stt/speaker-client";
import { ganVaiTroChoDoan, noiChu, type KetQuaVaiTro } from "@/shared/clinical/vai-tro-nguoi-noi";
import { getDemoClinicalActor } from "@/server/clinical/encounter-context";
import { docWav, sha256Wav, type AmThanhWav } from "./doc-wav";

/**
 * Bộ phát lại WAV (docs/bo-kich-ban-noi-thu.md mục 10): đưa một file WAV qua đúng luồng STT của eForm
 * (DenoisedMic) nhưng chạy trong Node: health check, session Python có DeepFilterNet3 + độ trễ thấp,
 * cắt đoạn 40000 mẫu, ghép chữ, gán vai BS/BN. Phần không tái hiện được xem docblock của `taoMicTuWav`.
 */

export const SEGMENT_FRAMES = 40000;
const TAN_SO_DICH = 16000;
/**
 * Cỡ khối micro thật: AudioWorklet gom 2048 mẫu ở tần số của AudioContext (thường 44,1/48 kHz) rồi resample về 16 kHz
 * (khoảng 683-743 mẫu mỗi khối). Phát lại gom 2048 mẫu ở tần số của file: trùng micro thật khi file cùng tần số với context.
 */
export const CO_KHOI_NGUON = 2048;
/** Số đoạn đang chờ từ mức này trở lên thì ngừng đẩy khối tiếp (giới hạn của SegmentQueue là 12). */
export const NGUONG_CHO = 8;

export class LoiPhatLai extends Error {
  constructor(readonly ma: string) {
    super(ma);
    this.name = "LoiPhatLai";
  }
}

export interface TuyChonPhatLai {
  /** true: phiên xin so giọng bác sĩ (X-STT-Voice) như eForm; false: nhánh không giọng. Mặc định true. */
  coGiong?: boolean;
  /** "nhanh" (mặc định): đẩy ngay khi hàng đợi còn chỗ. "thuc": nhả từng khối đúng nhịp thời gian thực, gần trình duyệt hơn về độ trễ. */
  tocDo?: "thuc" | "nhanh";
  /** Gọi Python (mặc định fetch thật tới STT_BACKEND_URL, proxy tự đọc env); test truyền STT giả. */
  sendPython?: typeof fetch;
  signal?: AbortSignal;
  /** Ngưỡng chờ (backpressure); mặc định NGUONG_CHO. Infinity = không chờ (chỉ để test so ranh giới đoạn). */
  nguongCho?: number;
}

export interface KetQuaPhatLai {
  /**
   * Các phần kết quả STT thô đúng như `nhan()` nhận (kể cả kết quả chốt phiên), theo thứ tự. Chữ theo người nói, chữ đã gán vai
   * và `ketQuaVaiTro` đều dựng lại từ đây bằng `dungKetQuaTuPhan`: cache chỉ lưu phần thô này, không lưu chữ đã gán vai.
   */
  phanTho: SttResult[];
  chuTheoNguoiNoi: string;
  chuDaGanVai: string;
  ketQuaVaiTro: KetQuaVaiTro;
  giongBacSi: number | null;
  soDoan: number;
  thoiLuongAmThanhMs: number;
  thoiGianXuLyMs: number;
  cauHinh: {
    denoise: "deepfilternet3"; latency: "low"; coGiong: boolean; segmentFrames: number;
    /** Tốc độ phát đã dùng ("nhanh" hoặc "thuc"). */
    tocDo: "thuc" | "nhanh";
    /** `model_id` và `revision` backend báo ở `/health` lúc chạy; null khi backend không báo. */
    modelId: string | null;
    revision: string | null;
  };
  sha256: string;
  /**
   * true: có lúc phải chờ backlog (STT chậm hơn thời gian thực, hàng đợi đạt ngưỡng). Lượt đó không dùng làm bằng chứng
   * tương đương thời gian thực với micro eForm (nhịp đẩy khối đã bị chậm lại).
   */
  daChoBacklog: boolean;
  /** Tổng thời gian chờ backlog (ms); 0 khi không phải chờ. */
  tongChoBacklogMs: number;
}

/**
 * Dựng chữ từ các phần STT thô: ghép chữ (`taoBoGhepChu`, nối bằng `noiChu` như TroLyAi.appendInput), rồi gán vai BS/BN
 * (`ganVaiTroChoDoan`). Đường phát lại thật và đường trúng cache cùng gọi hàm này nên sửa logic ghép chữ hay gán vai thì cache
 * không trả chữ cũ. Cả file là một lần ghi: phần đầu mở lần ghi (cungLanGhi=false), các phần sau nối cùng lần (true).
 */
export function dungKetQuaTuPhan(phanTho: SttResult[], giongBacSi: number | null): Pick<KetQuaPhatLai, "chuTheoNguoiNoi" | "chuDaGanVai" | "ketQuaVaiTro"> {
  const boGhep = taoBoGhepChu();
  let chu = "";
  let daCoChu = false;
  for (const phan of phanTho) {
    const { chuChot } = boGhep.nhan(phan);
    if (chuChot === null) continue;
    chu = noiChu(chu, chuChot, daCoChu);
    daCoChu = true;
  }
  const { text, ketQua } = ganVaiTroChoDoan(chu, giongBacSi);
  return { chuTheoNguoiNoi: chu, chuDaGanVai: text, ketQuaVaiTro: ketQua };
}

const chuaDen = (ms: number) => new Promise<void>((xong) => setTimeout(xong, Math.max(0, ms)));
const nhuongVong = () => new Promise<void>((xong) => setImmediate(xong));

export interface MicWav extends MicPipeline {
  /** Đẩy lần lượt các khối đầy đủ; phần lẻ cuối để flush() đẩy (như micro thật). Kết thúc sớm khi dung(). */
  chay(): Promise<void>;
  /** Nối với onPending của openContinuousSession. */
  baoDangCho(soDoan: number): void;
  dung(): void;
  /** Có phải chờ backlog (SegmentQueue đầy) không và tổng thời gian chờ; xem `taoMicTuWav`. */
  thongKeChoBacklog(): { daChoBacklog: boolean; tongChoBacklogMs: number };
}

/**
 * Micro giả đọc từ WAV: downmix + resample bằng chính `downmixChannels`/`StreamingPcm16Resampler` như micro thật.
 *
 * Chống backlog mà không đổi cách cắt đoạn: micro thật đi theo thời gian thực nên SegmentQueue (giới hạn 12) ít khi đầy;
 * phát nhanh thì đầy ngay và báo STT_BACKLOG. Ta chờ (backpressure) trước khi đẩy khối tiếp khi số đoạn đang chờ >= ngưỡng.
 * `PcmSegmenter` cắt theo nội dung âm thanh (im lặng, 40000 mẫu), không theo thời điểm nhận khối, nên việc chờ chỉ đổi
 * thời điểm đẩy, không đổi ranh giới đoạn (có test chứng minh).
 *
 * Chế độ "thuc": lịch nhả khối tính từ một mốc. Sau mỗi lần phải chờ backlog, mốc được đặt lại về lúc hết chờ để không đẩy dồn
 * các khối đã trễ (micro thật không bao giờ đẩy dồn). Lượt có chờ backlog được đánh dấu (`thongKeChoBacklog`) là không
 * tương đương thời gian thực.
 *
 * Không tái hiện được: chống vọng/giảm ồn/tự chỉnh gain của trình duyệt (MIC_CONSTRAINTS), AudioWorklet thật và
 * tần số của AudioContext, jitter thời gian thực của micro.
 */
export function taoMicTuWav(wav: AmThanhWav, tuyChon: { tocDo?: "thuc" | "nhanh"; nguongCho?: number } = {}): MicWav {
  const tocDo = tuyChon.tocDo ?? "nhanh";
  const nguong = tuyChon.nguongCho ?? NGUONG_CHO;
  const mono = downmixChannels(wav.kenh);
  const resampler = new StreamingPcm16Resampler(wav.tanSo, TAN_SO_DICH);
  let daDay = 0;
  let dangCho = 0;
  let daDung = false;
  let daDong = false;
  let daChoBacklog = false;
  let tongChoBacklogMs = 0;
  const nguoiCho: (() => void)[] = [];
  const danhThuc = () => { for (const xong of nguoiCho.splice(0)) xong(); };
  const day = (mau: Float32Array) => {
    const pcm = resampler.push(mau);
    if (pcm.length > 0 && !daDong) pipeline.onChunk?.(pcm);
  };
  const pipeline: MicWav = {
    onChunk: null,
    onError: null,
    async chay() {
      let moc = Date.now();
      const khoiMs = (CO_KHOI_NGUON / wav.tanSo) * 1000;
      let soKhoi = 0;
      let soKhoiTuMoc = 0;
      while (daDay + CO_KHOI_NGUON <= mono.length && !daDung) {
        if (dangCho >= nguong) {
          const tuLuc = Date.now();
          while (dangCho >= nguong && !daDung) await new Promise<void>((xong) => nguoiCho.push(xong));
          daChoBacklog = true;
          tongChoBacklogMs += Date.now() - tuLuc;
          // Đặt lại mốc lịch: không đẩy dồn các khối đã trễ sau khi chờ.
          moc = Date.now();
          soKhoiTuMoc = 0;
        }
        if (daDung) return;
        if (tocDo === "thuc") await chuaDen(moc + (soKhoiTuMoc + 1) * khoiMs - Date.now());
        else if (soKhoi % 32 === 31) await nhuongVong();
        if (daDung) return;
        day(mono.subarray(daDay, daDay + CO_KHOI_NGUON));
        daDay += CO_KHOI_NGUON;
        soKhoi++;
        soKhoiTuMoc++;
      }
    },
    async flush() {
      if (daDay < mono.length && !daDung) { day(mono.subarray(daDay)); daDay = mono.length; }
    },
    close() { daDong = true; daDung = true; danhThuc(); },
    baoDangCho(soDoan) { dangCho = soDoan; if (soDoan < nguong) danhThuc(); },
    dung() { daDung = true; danhThuc(); },
    thongKeChoBacklog() { return { daChoBacklog, tongChoBacklogMs }; },
  };
  return pipeline;
}

const DICH = "http://noi-bo.local";

/**
 * Bọc `fetch` cho SpeakerSessionClient và health check: đổi URL tương đối `/api/stt...` sang gọi thẳng các hàm proxy
 * như route Next (src/app/api/stt/**) làm, không qua HTTP của Next. URL lạ thì ném lỗi.
 */
export function taoFetchNoiBo(sendPython: typeof fetch): typeof fetch {
  const doanId = /^\/api\/stt\/session\/([^/]+)$/;
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
    const duongDan = url.startsWith("/") ? url : new URL(url).pathname;
    const phuongThuc = (init?.method ?? "GET").toUpperCase();
    // keepalive chỉ có nghĩa trong trình duyệt khi trang đóng.
    const con: RequestInit = { ...init, method: phuongThuc };
    delete con.keepalive;
    const request = new Request(DICH + duongDan, con);
    if (duongDan === "/api/stt" && (phuongThuc === "GET" || phuongThuc === "POST")) return proxyStt(request, sendPython);
    if (duongDan === "/api/stt/session" && phuongThuc === "POST") {
      // Như route: mã bác sĩ do máy chủ xác định, chỉ khi client xin X-STT-Voice: bac-si.
      const voiceId = request.headers.get("X-STT-Voice") === "bac-si" ? getDemoClinicalActor().doctorId : undefined;
      return proxySttSession(request, undefined, sendPython, voiceId);
    }
    const id = doanId.exec(duongDan)?.[1];
    if (id && (phuongThuc === "POST" || phuongThuc === "DELETE")) return proxySttSession(request, id, sendPython);
    throw new Error(`URL STT không hỗ trợ khi phát lại: ${phuongThuc} ${duongDan}`);
  };
}

export async function phatLaiWav(nguon: string | Uint8Array, tuyChon: TuyChonPhatLai = {}): Promise<KetQuaPhatLai> {
  const batDau = Date.now();
  const coGiong = tuyChon.coGiong ?? true;
  const duLieu = typeof nguon === "string" ? await readFile(nguon) : nguon;
  const wav = docWav(duLieu);
  const sha256 = sha256Wav(duLieu);
  const send = taoFetchNoiBo(tuyChon.sendPython ?? fetch);
  const controller = new AbortController();
  const khiHuy = () => controller.abort();
  tuyChon.signal?.addEventListener("abort", khiHuy, { once: true });
  if (tuyChon.signal?.aborted) controller.abort();

  let session: SpeakerSessionClient | null = null;
  try {
    // Thứ tự và mã lỗi y như DenoisedMic.
    const phanHoi = await send("/api/stt", { cache: "no-store", signal: controller.signal });
    const health = await phanHoi.json();
    if (!phanHoi.ok) throw new LoiPhatLai(health.detail || "STT_BACKEND_UNAVAILABLE");
    if (!health.ready) throw new LoiPhatLai(health.detail || "STT_MODEL_MISSING");
    if (!health.denoise_ready) throw new LoiPhatLai("DENOISE_NOT_READY");
    if (!health.vad_ready) throw new LoiPhatLai("STT_VAD_MODEL_MISSING");
    if (!health.diarization_ready) throw new LoiPhatLai("DIARIZATION_MODEL_MISSING");
    session = await SpeakerSessionClient.create(controller.signal, send, "deepfilternet3", true, coGiong);
    const backend = session;

    const mic = taoMicTuWav(wav, { tocDo: tuyChon.tocDo, nguongCho: tuyChon.nguongCho });
    const phanTho: SttResult[] = [];
    let soDoan = 0;
    let giongBacSi: number | null = null;
    let loi: unknown = null;
    const nhan = (phan: SttResult) => { phanTho.push(phan); };
    let capture: Awaited<ReturnType<typeof openContinuousSession>> | null = null;
    const huy = (nguyenNhan: unknown) => {
      if (!loi) loi = nguyenNhan;
      mic.dung();
      capture?.cancel();
      controller.abort();
    };
    if (controller.signal.aborted) throw new LoiPhatLai("PHAT_LAI_BI_HUY");
    controller.signal.addEventListener("abort", () => {
      if (!loi) loi = new LoiPhatLai("PHAT_LAI_BI_HUY");
      mic.dung();
      capture?.cancel();
    }, { once: true });
    capture = await openContinuousSession({
      transcribe: (w) => { soDoan++; return backend.transcribe(w); },
      onResult: nhan,
      segmentFrames: SEGMENT_FRAMES,
      onElapsed: () => {},
      onPending: (n) => mic.baoDangCho(n),
      onStopping: () => {},
      onStopped: () => {},
      onError: (nguyenNhan) => huy(nguyenNhan),
      onFinish: async () => {
        const ket = await backend.finish();
        nhan(ket);
        giongBacSi = ket.voice_match?.speaker ?? null;
      },
      onCancel: () => { void backend.close(); },
    }, async () => mic);

    await mic.chay();
    if (!loi) await capture.stop().catch((nguyenNhan) => huy(nguyenNhan));
    if (loi) throw loi instanceof Error ? loi : new LoiPhatLai(String(loi));

    return {
      phanTho,
      ...dungKetQuaTuPhan(phanTho, giongBacSi),
      giongBacSi,
      soDoan,
      thoiLuongAmThanhMs: Math.round((wav.soMau / wav.tanSo) * 1000),
      thoiGianXuLyMs: Date.now() - batDau,
      cauHinh: {
        denoise: "deepfilternet3", latency: "low", coGiong, segmentFrames: SEGMENT_FRAMES, tocDo: tuyChon.tocDo ?? "nhanh",
        modelId: typeof health.model_id === "string" ? health.model_id : null,
        revision: typeof health.revision === "string" ? health.revision : null,
      },
      sha256,
      ...mic.thongKeChoBacklog(),
    };
  } finally {
    tuyChon.signal?.removeEventListener("abort", khiHuy);
    await session?.close();
  }
}
