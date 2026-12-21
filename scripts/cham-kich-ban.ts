/**
 * Chấm bộ kịch bản nói thử (docs/bo-kich-ban-noi-thu.md). Provider luôn là mock, không tốn phí, không gọi LLM.
 *
 *   npm run cham-kich-ban -- --chu-chuan
 *   npm run cham-kich-ban -- --chu-chuan --ma=A1,N2 --ner --out=.tmp/ket-qua.json
 *   npm run cham-kich-ban -- --wav=data/kich-ban-noi-thu/ban-thu --thu-muc-wav=temp-1 --giong=ca-hai --toc-do=nhanh
 *
 * `--wav=<manifest hoặc thư mục ban-thu>` phát lại WAV qua backend STT thật (cổng 8765; chạy `npm run stt:start` hoặc
 * `python -m uvicorn stt.api:app --port 8765`), chấm STT, vai, rồi PII và trích xuất trên chữ STT. `--thu-muc-wav=` (mặc định temp-1 rồi
 * data/giong-noi, phân cách bằng dấu phẩy), `--giong=co|khong|ca-hai` (nhánh có/không xin so giọng bác sĩ, mặc định ca-hai), `--toc-do=nhanh|thuc` (phát nhanh, mặc định; hoặc đúng nhịp thời gian thực),
 * `--bo-cache` (bỏ qua cache STT trong .tmp/). Cache chỉ lưu kết quả STT thô (không audio, không chữ đã ghép hay gán vai: dựng lại khi đọc); khóa gồm sha256 audio,
 * cấu hình STT (denoise, latency, có giọng, đoạn, tốc độ phát), `model_id` và `revision` lấy từ `/health`, `phien_ban_cau_hinh` của manifest, sha256 file hotword
 * (`STT_HOTWORDS_FILE` hoặc config/stt-hotwords.json) và dấu vết giọng bác sĩ đã đăng ký (nhánh có giọng); không xác minh được một trong các thành phần đó thì không dùng cache.
 * Mã thoát: 0 sạch; 1 khi có lỗi chạy (backend STT hỏng, nhánh phát lại lỗi, bản thu KHÔNG chấm như thiếu WAV hoặc sai sha256, lượt chữ chuẩn hoặc chữ STT có bước lỗi thật,
 * không đọc được manifest hoặc bộ kịch bản, `--wav` không tìm thấy manifest nào); 2 khi tham số sai. Validator của sản phẩm từ chối kết quả (như N5) không phải lỗi chạy.
 * Mặc định ghi JSON vào .tmp/cham-kich-ban/<thời điểm>.json. Store, ticket, run và audit nằm trong thư mục tạm của hệ điều hành,
 * xóa sau khi chạy; không ghi vào data/clinical/. Không bao giờ ghi audio vào repo hay .tmp/.
 */
import fs from "node:fs";
import path from "node:path";
import { goiNer } from "@/server/clinical/ner-client";
import { chamKichBan, inBang, taoBaoCao, type BanThuDaCham, type BanThuKhongCham, type KichBanDaCham } from "@/server/kich-ban-noi-thu/bao-cao";
import { chayTheoManifest, lietKeManifest, loiChayWav, maThoatChayWav, maThoatKhongManifest, type GiongChon } from "@/server/kich-ban-noi-thu/chay-wav";
import { chayKichBan, type DuongPii } from "@/server/kich-ban-noi-thu/dieu-phoi";
import { docKichBan } from "@/server/kich-ban-noi-thu/loader";
import type { KichBan } from "@/server/kich-ban-noi-thu/schema";

const args = process.argv.slice(2);
const giaTri = (ten: string) => args.find(a => a.startsWith(`--${ten}=`))?.slice(ten.length + 3);
const GOI_Y_BACKEND = "Backend STT chưa chạy hoặc chưa sẵn sàng. Bật bằng `npm run stt:start` hoặc `python -m uvicorn stt.api:app --port 8765`, rồi chạy lại (kết quả đã phát lại được cache trong .tmp/cham-kich-ban/cache-stt/, thêm --bo-cache để bỏ qua).";

function ghiJson(baoCao: unknown): void {
  const out = giaTri("out") ?? path.join(".tmp", "cham-kich-ban", `${new Date().toISOString().replace(/[:.]/gu, "-")}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(baoCao, null, 2), "utf8");
  console.log(`\nĐã ghi báo cáo JSON: ${out}`);
}

async function chayWav(duongPii: DuongPii): Promise<number> {
  const giong = (giaTri("giong") ?? "ca-hai") as GiongChon;
  if (!["co", "khong", "ca-hai"].includes(giong)) { console.error(`--giong phải là co, khong hoặc ca-hai (nhận "${giong}").`); return 2; }
  const tocDo = (giaTri("toc-do") ?? "nhanh") as "nhanh" | "thuc";
  if (!["nhanh", "thuc"].includes(tocDo)) { console.error(`--toc-do phải là nhanh hoặc thuc (nhận "${tocDo}").`); return 2; }
  const dsWav = (giaTri("wav") ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (!dsWav.length) { console.error("--wav cần một manifest hoặc thư mục ban-thu."); return 2; }
  let files: string[] = [];
  try { files = dsWav.flatMap(lietKeManifest); }
  catch (e) { console.error(`Không đọc được --wav: ${e instanceof Error ? e.message : String(e)}`); return 1; }
  const khongManifest = maThoatKhongManifest(files);
  if (khongManifest) { console.error(khongManifest.thongBao); return khongManifest.ma; }
  let kichBan: KichBan[];
  try { kichBan = docKichBan(); }
  catch (e) { console.error(`Không đọc được bộ kịch bản: ${e instanceof Error ? e.message : String(e)}`); return 1; }
  const thuMucWav = giaTri("thu-muc-wav")?.split(",").map(s => s.trim()).filter(Boolean);
  const kq = await chayTheoManifest(files, { kichBan, giong, tocDo, boCache: args.includes("--bo-cache"), duongPii, ner: goiNer, ...(thuMucWav ? { thuMucWav } : {}) });
  const ds: KichBanDaCham[] = kq.banThu.map((b: BanThuDaCham) => b.chuChuan);
  const baoCao = taoBaoCao(ds, { yeuCau: duongPii, banThu: kq.banThu, banThuKhongCham: kq.banThuKhongCham as BanThuKhongCham[] });
  console.log(inBang(baoCao));
  ghiJson(baoCao);
  if (kq.backendHong) console.error(`\n${GOI_Y_BACKEND}\nChi tiết: ${kq.backendHong}`);
  // Mọi lỗi chạy (backend hỏng, nhánh phát lại lỗi, bản thu KHÔNG chấm, bước lỗi ở lượt chữ chuẩn hoặc chữ STT) là mã thoát khác 0, kể cả khi có bản thu khác được chấm.
  const loi = loiChayWav(kq);
  if (loi.length) { console.error(`\nLượt chạy có ${loi.length} lỗi nên thoát mã 1 (số liệu ở trên chỉ đúng cho phần chấm được):\n${loi.map(l => `  ! ${l}`).join("\n")}`); }
  return maThoatChayWav(kq);
}

async function main(): Promise<number> {
  if (giaTri("nhanh") !== undefined) { console.error("Cờ --nhanh đã đổi tên thành --giong=co|khong|ca-hai (nhánh có/không xin so giọng bác sĩ); --toc-do=nhanh|thuc chọn tốc độ phát."); return 2; }
  if (!args.includes("--chu-chuan") && giaTri("wav") === undefined) {
    console.error("Cần --chu-chuan (chấm trên chữ chuẩn) hoặc --wav=<manifest|thư mục ban-thu> (phát lại WAV qua STT).");
    return 2;
  }
  let duongPii: DuongPii = "luat";
  if (args.includes("--ner")) {
    const thu = await goiNer(["kiểm tra NER"]).catch(() => null);
    if (thu?.trang_thai === "chay") duongPii = "luat+ner";
    else console.log("NER không sẵn sàng (backend tắt hoặc không chạy): chạy chỉ luật.");
  }
  if (giaTri("wav") !== undefined) return chayWav(duongPii);

  let kichBan: KichBan[];
  try { kichBan = docKichBan(); }
  catch (e) {
    const loi = e as NodeJS.ErrnoException;
    if (loi.code === "ENOENT") { console.log("Chưa có thư mục kịch bản data/kich-ban-noi-thu/kich-ban/: không có gì để chấm."); return 0; }
    console.error(`Không đọc được bộ kịch bản: ${loi.message}`);
    return 1;
  }
  const loc = giaTri("ma")?.split(",").map(s => s.trim()).filter(Boolean);
  if (loc) {
    const thieu = loc.filter(m => !kichBan.some(k => k.ma === m));
    if (thieu.length) console.error(`Không có kịch bản: ${thieu.join(", ")}`);
    kichBan = kichBan.filter(k => loc.includes(k.ma));
  }
  if (!kichBan.length) { console.log("Thư mục kịch bản trống (hoặc bộ lọc --ma không khớp): không có gì để chấm."); return 0; }

  const ds: KichBanDaCham[] = [];
  for (const kb of kichBan) ds.push(chamKichBan(kb, await chayKichBan(kb, { duongPii, ner: goiNer })));
  const baoCao = taoBaoCao(ds, { yeuCau: duongPii });
  console.log(inBang(baoCao));
  ghiJson(baoCao);
  return 0;
}

main().then(code => { process.exitCode = code; }, e => { console.error(e instanceof Error ? e.message : String(e)); process.exitCode = 1; });
