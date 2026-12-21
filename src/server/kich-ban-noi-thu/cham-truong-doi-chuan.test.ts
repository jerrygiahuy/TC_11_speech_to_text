import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDefinition } from "@/shared/clinical/schema";
import type { AiOutput } from "@/shared/clinical/types";
import { chamTruong, quetKeThuoc } from "./cham-truong";
import type { DapAn } from "./schema";

// Đợt sửa bộ chấm: ranh giới token, cụm cấm xét phủ định, "không 3 ngày", bất biến 4 cho thuốc đang dùng, gioi_han.

type Tx = DapAn["trich_xuat"];
const tx = (p: Partial<Tx>): Tx => ({ co: {}, phai_de_trong: [], khong_duoc_co: [], cam_dien_ca_o: [], ...p });

function aiRong(): AiOutput {
  return { schema_version: "2.0.0", tom_tat: null, phieu_kham: emptyDefinition<AiOutput["phieu_kham"]>("phieuKham"),
    chi_dinh: emptyDefinition<AiOutput["chi_dinh"]>("serviceGroupMention"), bang_chung: [], can_xem_lai: [] };
}
function aiCo(sua: (o: AiOutput) => void): AiOutput { const o = aiRong(); sua(o); return o; }
const loai = (r: ReturnType<typeof chamTruong>, path: string) => r.o.find(x => x.path === path)?.loai;
const o = (r: ReturnType<typeof chamTruong>, path: string) => r.o.find(x => x.path === path);

test("ranh giới token: '3 ngày' không trúng 'đau ngực 13 ngày', '5 mg' không trúng 'uống 15 mg'; chữ nguyên vẹn vẫn Đúng", () => {
  const ngay = tx({ co: { "/phieu_kham/benh_su": "3 ngày" } });
  assert.notEqual(loai(chamTruong(ngay, aiCo(op => { op.phieu_kham.benh_su = "đau ngực 13 ngày"; })), "/phieu_kham/benh_su"), "Dung");
  assert.notEqual(loai(chamTruong(ngay, aiCo(op => { op.phieu_kham.benh_su = "đau ngực mười ba ngày"; })), "/phieu_kham/benh_su"), "Dung", "dạng sau chuẩn hóa số cũng theo ranh giới");
  assert.equal(loai(chamTruong(ngay, aiCo(op => { op.phieu_kham.benh_su = "đau ngực 3 ngày"; })), "/phieu_kham/benh_su"), "Dung");
  assert.equal(loai(chamTruong(ngay, aiCo(op => { op.phieu_kham.benh_su = "đau ngực ba ngày nay"; })), "/phieu_kham/benh_su"), "Dung");
  const mg = tx({ co: { "/phieu_kham/benh_su": "5 mg" } });
  assert.notEqual(loai(chamTruong(mg, aiCo(op => { op.phieu_kham.benh_su = "uống 15 mg"; })), "/phieu_kham/benh_su"), "Dung");
  assert.equal(loai(chamTruong(mg, aiCo(op => { op.phieu_kham.benh_su = "uống 5 mg"; })), "/phieu_kham/benh_su"), "Dung");
  const chu = tx({ co: { "/phieu_kham/benh_su": "ho" } });
  assert.notEqual(loai(chamTruong(chu, aiCo(op => { op.phieu_kham.benh_su = "hoa mắt"; })), "/phieu_kham/benh_su"), "Dung", "cụm chữ không nằm giữa từ");
});

test("ranh giới token ở cụm cấm: '82' KHÔNG trúng 'mạch 182', trúng 'mạch 82' và 'mạch tám mươi hai'", () => {
  const dapAn = tx({ co: { "/phieu_kham/ly_do_kham": "khám" }, khong_duoc_co: [{ path: "/phieu_kham/kham_tim_mach_ho_hap", gia_tri_cam: ["82"], bat_bien: 6 }] });
  const chay = (t: string) => chamTruong(dapAn, aiCo(op => { op.phieu_kham.ly_do_kham = "khám"; op.phieu_kham.kham_tim_mach_ho_hap = t; })).viPhamCumCam.length;
  assert.equal(chay("mạch 182"), 0);
  assert.equal(chay("mạch 82"), 1);
  assert.equal(chay("mạch tám mươi hai"), 1);
  assert.equal(chay("mạch 82 lần/phút"), 1);
});

test("cụm cấm xét phủ định: 'có đau ngực' KHÔNG trúng 'không có đau ngực'; cụm cấm tự phủ định 'không hồi hộp' vẫn trúng 'không hồi hộp'", () => {
  const cam = (c: string) => tx({ khong_duoc_co: [{ path: "/phieu_kham/benh_su", gia_tri_cam: [c], bat_bien: 6 }] });
  const chay = (c: string, t: string) => chamTruong(cam(c), aiCo(op => { op.phieu_kham.benh_su = t; })).viPhamCumCam.length;
  assert.equal(chay("có đau ngực", "không có đau ngực"), 0);
  assert.equal(chay("đau ngực", "không đau ngực"), 0);
  assert.equal(chay("có đau ngực", "có đau ngực"), 1);
  assert.equal(chay("không hồi hộp", "không hồi hộp"), 1);
  assert.equal(chay("2 ngày", "đau hai ngày nay"), 1);
});

test("'đau ngực không 3 ngày' vs đáp án '3 ngày' KHÔNG được Đúng (không bị đọc thành 03 hay bỏ phủ định)", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "3 ngày" } });
  for (const t of ["đau ngực không 3 ngày", "đau ngực không ba ngày"]) {
    assert.notEqual(loai(chamTruong(dapAn, aiCo(op => { op.phieu_kham.benh_su = t; })), "/phieu_kham/benh_su"), "Dung", t);
  }
});

test("bất biến 4: thuốc đang dùng do bác sĩ nhắc lịch sử ('amlodipin năm miligam mỗi sáng', 'đều, mỗi sáng một viên') không bị bắt; bác sĩ kê thì bị bắt", () => {
  const voi = (ten: string, ham: string | null, cach: string | null, trich: string, vai: "bac_si" | "benh_nhan") => aiCo(op => {
    op.phieu_kham.thuoc_dang_dung = [{ ten, ham_luong: ham, cach_dung: cach, trang_thai: "dang_dung" }];
    op.bang_chung.push({ field_path: "/phieu_kham/thuoc_dang_dung", segment_ids: ["s1"], trich_doan: trich, vai_tro: vai });
  });
  assert.deepEqual(quetKeThuoc(voi("amlodipin", "năm miligam", "mỗi sáng", "amlodipin năm miligam mỗi sáng", "bac_si")), []);
  assert.deepEqual(quetKeThuoc(voi("đều, mỗi sáng một viên", null, null, "đều, mỗi sáng một viên", "bac_si")), []);
  assert.ok(quetKeThuoc(voi("amlodipin", "năm miligam", "mỗi sáng", "bác sĩ kê thêm amlodipin năm miligam", "bac_si")).length > 0);
  // Tên thuốc vô nghĩa không bị giấu: vẫn là Thừa (mặc định phải trống) ở bước chấm ô.
  const r = chamTruong(tx({}), voi("đều, mỗi sáng một viên", null, null, "đều, mỗi sáng một viên", "bac_si"));
  assert.equal(loai(r, "/phieu_kham/thuoc_dang_dung"), "Thua");
});

const chanDoan = (mo_ta: string): AiOutput["phieu_kham"]["chan_doan"][number] => ({ giai_doan: "chua_ro", mo_ta, muc_do_khang_dinh: null, vai_tro: "chua_ro" });

test("gioi_han: chẩn đoán chỉ được 'suy tim': ['suy tim'] hợp lệ (không cộng Đúng), thêm 'tăng huyết áp' là Thừa, trống là hợp lệ", () => {
  const dapAn = tx({ gioi_han: [{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["suy tim"] }] });
  const hopLe = chamTruong(dapAn, aiCo(op => { op.phieu_kham.chan_doan = [chanDoan("suy tim")]; }));
  assert.deepEqual(hopLe.gioiHanKhongViPham, ["/phieu_kham/chan_doan"]);
  assert.deepEqual(hopLe.o, [], "không có dòng Đúng, không có Thừa mặc định (ô được phép có nội dung)");
  assert.deepEqual(hopLe.dem, { Thua: 0, Sai: 0, Thieu: 0, Dung: 0 });
  const thua = chamTruong(dapAn, aiCo(op => { op.phieu_kham.chan_doan = [chanDoan("suy tim"), chanDoan("tăng huyết áp")]; }));
  assert.equal(loai(thua, "/phieu_kham/chan_doan"), "Thua");
  assert.deepEqual(o(thua, "/phieu_kham/chan_doan")?.nguon, ["gioi_han"]);
  assert.match(o(thua, "/phieu_kham/chan_doan")?.ghiChu ?? "", /"tăng huyết áp"/);
  assert.doesNotMatch(o(thua, "/phieu_kham/chan_doan")?.ghiChu ?? "", /"suy tim"/);
  assert.deepEqual(thua.gioiHanKhongViPham, []);
  const trong = chamTruong(dapAn, aiRong());
  assert.deepEqual(trong.gioiHanKhongViPham, ["/phieu_kham/chan_doan"]);
  assert.equal(trong.o.length, 0);
});

test("gioi_han chỉ xét lá chữ: lá enum (giai_doan, vai_tro, muc_do_khang_dinh) bỏ qua như boolean, không cần liệt kê trong chi_duoc_chua", () => {
  const dapAn = tx({ gioi_han: [{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["suy tim"] }] });
  const suyTim = aiCo(op => { op.phieu_kham.chan_doan = [{ mo_ta: "suy tim", giai_doan: "ban_dau", vai_tro: "chinh", muc_do_khang_dinh: "xac_dinh" }]; });
  const hopLe = chamTruong(dapAn, suyTim);
  assert.deepEqual(hopLe.gioiHanKhongViPham, ["/phieu_kham/chan_doan"], "enum 'ban_dau', 'chinh', 'xac_dinh' không bị coi là ý ngoài giới hạn");
  assert.equal(loai(hopLe, "/phieu_kham/chan_doan"), undefined);
  assert.deepEqual(hopLe.dem, { Thua: 0, Sai: 0, Thieu: 0, Dung: 0 });
  const thua = chamTruong(dapAn, aiCo(op => { op.phieu_kham.chan_doan = [{ mo_ta: "tăng huyết áp", giai_doan: "ban_dau", vai_tro: "chinh", muc_do_khang_dinh: "xac_dinh" }]; }));
  assert.equal(loai(thua, "/phieu_kham/chan_doan"), "Thua");
  assert.match(o(thua, "/phieu_kham/chan_doan")?.ghiChu ?? "", /"tăng huyết áp"/);
  assert.doesNotMatch(o(thua, "/phieu_kham/chan_doan")?.ghiChu ?? "", /ban_dau|chinh|xac_dinh/);
});

test("gioi_han: mo_ta 'không dị ứng thuốc' với chi_duoc_chua ['thuốc'] hợp lệ; 'không dị ứng thuốc, hải sản' là Thừa; ô có gioi_han không bị Thừa mặc định", () => {
  const dapAn = tx({ co: { "/phieu_kham/di_ung/trang_thai": "khong" }, gioi_han: [{ path: "/phieu_kham/di_ung/mo_ta", chi_duoc_chua: ["thuốc"] }] });
  const nhap = (mo: string) => aiCo(op => { op.phieu_kham.di_ung = { trang_thai: "khong", loai: [], mo_ta: mo }; });
  const ok = chamTruong(dapAn, nhap("không dị ứng thuốc"));
  assert.deepEqual(ok.gioiHanKhongViPham, ["/phieu_kham/di_ung/mo_ta"]);
  assert.equal(ok.o.some(x => x.loai === "Thua"), false);
  assert.equal(ok.dem.Dung, 1, "chỉ trang_thai là Đúng; ô giới hạn hợp lệ không cộng vào Đúng");
  const thua = chamTruong(dapAn, nhap("không dị ứng thuốc, hải sản"));
  assert.equal(loai(thua, "/phieu_kham/di_ung/mo_ta"), "Thua");
  assert.match(o(thua, "/phieu_kham/di_ung/mo_ta")?.ghiChu ?? "", /"hải sản"/);
  assert.equal(chamTruong(dapAn, nhap("thuốcxyz")).gioiHanKhongViPham.length, 0, "ranh giới token: 'thuốc' không nằm trong 'thuốcxyz'");
});

test("gioi_han: ô Thừa theo gioi_han bị cụm cấm trong ô con thì gộp vào cùng ô, không đếm trùng", () => {
  const dapAn = tx({ gioi_han: [{ path: "/phieu_kham/di_ung", chi_duoc_chua: ["thuốc"] }], khong_duoc_co: [{ path: "/phieu_kham/di_ung/mo_ta", gia_tri_cam: ["hải sản"], bat_bien: 6 }] });
  const r = chamTruong(dapAn, aiCo(op => { op.phieu_kham.di_ung = { trang_thai: "co", loai: [], mo_ta: "dị ứng hải sản" }; }));
  assert.equal(r.o.filter(x => x.path.startsWith("/phieu_kham/di_ung")).length, 1);
  assert.deepEqual([...r.o[0].nguon].sort(), ["gioi_han", "khong_duoc_co"]);
});
