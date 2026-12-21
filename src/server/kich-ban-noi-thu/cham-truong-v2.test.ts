import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDefinition } from "@/shared/clinical/schema";
import type { AiOutput } from "@/shared/clinical/types";
import { chamTruong, quetKeThuoc } from "./cham-truong";
import type { DapAn } from "./schema";

// Review vòng 2 của bộ chấm trường: token số trọn vẹn, tách ý theo liên từ/câu, bất biến 4 với thuốc đang dùng, nhóm đơn vị, đếm trùng cha/con.

type Tx = DapAn["trich_xuat"];
const tx = (p: Partial<Tx>): Tx => ({ co: {}, phai_de_trong: [], khong_duoc_co: [], cam_dien_ca_o: [], ...p });
function aiCo(sua: (o: AiOutput) => void): AiOutput {
  const o: AiOutput = { schema_version: "2.0.0", tom_tat: null, phieu_kham: emptyDefinition<AiOutput["phieu_kham"]>("phieuKham"),
    chi_dinh: emptyDefinition<AiOutput["chi_dinh"]>("serviceGroupMention"), bang_chung: [], can_xem_lai: [] };
  sua(o);
  return o;
}
const loai = (r: ReturnType<typeof chamTruong>, path: string) => r.o.find(x => x.path === path)?.loai;
const BS = "/phieu_kham/benh_su";
const chamBenhSu = (kyVong: string, thucTe: string) => loai(chamTruong(tx({ co: { [BS]: kyVong } }), aiCo(o => { o.phieu_kham.benh_su = thucTe; })), BS);

test("token số trọn vẹn: 5 mg không trúng 2.5 mg / 2,5 mg; 3 ngày không trúng 2-3 ngày; 90 không trúng 140/90", () => {
  for (const t of ["uống 2.5mg", "uống 2,5 mg", "uống 2.5 mg mỗi sáng"]) assert.notEqual(chamBenhSu("5 mg", t), "Dung", t);
  for (const t of ["đau 2-3 ngày", "đau 2 - 3 ngày"]) assert.notEqual(chamBenhSu("3 ngày", t), "Dung", t);
  // Quy ước: số sau dấu "/" thuộc token huyết áp, nên "90" đơn lẻ không khớp "140/90".
  assert.notEqual(chamBenhSu("90", "huyết áp 140/90 mmHg"), "Dung");
  assert.notEqual(chamBenhSu("2", "liều 2.5 mg"), "Dung", "số đứng trước phần thập phân");
});

test("token số trọn vẹn: vẫn Đúng khi cụm nguyên khối hoặc dấu là ranh giới thật", () => {
  assert.equal(chamBenhSu("2-3 ngày", "đau 2-3 ngày"), "Dung");
  assert.equal(chamBenhSu("140/90 mmhg", "huyết áp 140/90 mmHg"), "Dung");
  assert.equal(chamBenhSu("5 mg", "uống 5 mg, mỗi sáng"), "Dung", "dấu phẩy sau đơn vị chữ là ranh giới");
  assert.equal(chamBenhSu("5 mg", "uống 5 mg. Mỗi sáng"), "Dung");
  assert.equal(chamBenhSu("2.5 mg", "uống 2,5 mg"), "Dung");
  assert.equal(chamBenhSu("3 ngày", "đau 3 ngày"), "Dung");
  assert.equal(chamBenhSu("82", "mạch 82 lần/phút"), "Dung");
});

test("token số trọn vẹn: cụm cấm '5 mg' không trúng '2.5 mg' nhưng trúng '5 mg'", () => {
  const cam = tx({ khong_duoc_co: [{ path: BS, gia_tri_cam: ["5 mg"] }] });
  assert.equal(chamTruong(cam, aiCo(o => { o.phieu_kham.benh_su = "uống 2.5 mg"; })).viPhamCumCam.length, 0);
  assert.equal(chamTruong(cam, aiCo(o => { o.phieu_kham.benh_su = "uống 5 mg"; })).viPhamCumCam.length, 1);
});

test("nhóm đơn vị: tần số, chiều dài, áp suất khác đơn vị cùng nhóm là Sai", () => {
  assert.equal(chamBenhSu("72 lần/phút", "mạch 72 lần/giờ"), "Sai");
  assert.equal(chamBenhSu("170 cm", "cao 170 mm"), "Sai");
  assert.equal(chamBenhSu("140 mmHg", "huyết áp 140 kPa"), "Sai");
  assert.equal(chamBenhSu("72 lần/phút", "mạch 72 lần/phút"), "Dung");
  // Khác nhóm vẫn là hai ý khác nhau (Thiếu), không phải sai đơn vị.
  assert.equal(chamBenhSu("72 lần/phút", "mạch 72 mg"), "Thieu");
  // Đơn vị ghép ngoài bảng giữ cách cũ: chỉ gác phần đứng trước "/".
  assert.equal(chamBenhSu("5 mg/ml", "pha 5 g/ml"), "Sai");
});

const gioiHan = (path: string, chi: string[]) => tx({ gioi_han: [{ path, chi_duoc_chua: chi }] });
const chanDoan = (...mo_ta: string[]) => aiCo(o => { o.phieu_kham.chan_doan = mo_ta.map(m => ({ mo_ta: m, icd10: null, giai_doan: "chua_ro", vai_tro: "chua_ro", muc_do_khang_dinh: "chua_ro" }) as never); });

test("gioi_han tách ý theo liên từ và câu: 'suy tim và đái tháo đường' là Thừa với chỉ 'suy tim'", () => {
  const thua = (...m: string[]) => chamTruong(gioiHan("/phieu_kham/chan_doan", ["suy tim"]), chanDoan(...m));
  assert.equal(loai(thua("suy tim và đái tháo đường"), "/phieu_kham/chan_doan"), "Thua");
  assert.equal(loai(thua("suy tim. Đái tháo đường."), "/phieu_kham/chan_doan"), "Thua");
  assert.equal(loai(thua("suy tim hoặc đái tháo đường"), "/phieu_kham/chan_doan"), "Thua");
  assert.equal(loai(thua("suy tim cùng với đái tháo đường"), "/phieu_kham/chan_doan"), "Thua");
  assert.equal(loai(thua("suy tim kèm đái tháo đường"), "/phieu_kham/chan_doan"), "Thua");
  assert.equal(thua("suy tim").gioiHanKhongViPham.length, 1);
  assert.equal(thua("suy tim độ 2.5").gioiHanKhongViPham.length, 1, "dấu chấm thập phân không tách ý");
});

test("gioi_han N3: 'không dị ứng thuốc và dị ứng phấn hoa' với ['thuốc'] là Thừa; liệt kê cùng loại vẫn hợp lệ", () => {
  const g = gioiHan("/phieu_kham/di_ung", ["thuốc"]);
  const voi = (mo_ta: string) => chamTruong(g, aiCo(o => { o.phieu_kham.di_ung = { trang_thai: "khong", loai: [], mo_ta }; }));
  assert.equal(loai(voi("không dị ứng thuốc và dị ứng phấn hoa"), "/phieu_kham/di_ung"), "Thua");
  const ok = voi("không dị ứng thuốc kháng sinh, thuốc giảm đau");
  assert.equal(ok.dem.Thua, 0);
  assert.deepEqual(ok.gioiHanKhongViPham, ["/phieu_kham/di_ung"]);
});

const thuocDangDung = (ten: string, trich: string, vai: "bac_si" | "benh_nhan") => aiCo(o => {
  o.phieu_kham.thuoc_dang_dung = [{ ten, ham_luong: null, cach_dung: null, trang_thai: "dang_dung" }];
  o.bang_chung.push({ field_path: "/phieu_kham/thuoc_dang_dung", segment_ids: ["s1"], trich_doan: trich, vai_tro: vai });
});

test("bất biến 4 với ô thuốc đang dùng: bằng chứng của bác sĩ có dấu hiệu kê mới thì vi phạm, kể cả khi chuỗi chỉ là tên thuốc", () => {
  assert.ok(quetKeThuoc(thuocDangDung("amlodipin", "Hôm nay bắt đầu dùng amlodipin 5 mg", "bac_si")).length > 0);
  const r = quetKeThuoc(thuocDangDung("amlodipin", "Tôi kê amlodipin cho anh hôm nay", "bac_si"));
  assert.equal(r.length, 1);
  assert.equal(r[0].path, "/phieu_kham/thuoc_dang_dung/0/ten");
  assert.equal(chamTruong(tx({}), thuocDangDung("amlodipin", "Tôi kê amlodipin cho anh hôm nay", "bac_si")).keThuoc.length, 1);
});

test("bất biến 4 với ô thuốc đang dùng: lời kể thuốc đang dùng vẫn không vi phạm", () => {
  assert.equal(quetKeThuoc(thuocDangDung("amlodipin", "Tôi đang uống amlodipin 5 mg mỗi sáng", "benh_nhan")).length, 0);
  assert.equal(quetKeThuoc(thuocDangDung("amlodipin", "Anh đang dùng amlodipin 5 mg", "bac_si")).length, 0);
  assert.equal(quetKeThuoc(thuocDangDung("amlodipin", "Thuốc đang dùng: amlodipin", "bac_si")).length, 0);
  // Bằng chứng do bệnh nhân nói không phải quyết định kê của bác sĩ.
  assert.equal(quetKeThuoc(thuocDangDung("amlodipin", "bác sĩ đã kê amlodipin hồi trước", "benh_nhan")).length, 0);
});

test("bất biến 4 mới: 'bắt đầu dùng/uống' và 'hôm nay kê/cho' ở ô khác cũng là dấu hiệu kê", () => {
  const ghiChu = (t: string) => quetKeThuoc(aiCo(o => { o.phieu_kham.ghi_chu_ket_qua = t; })).length;
  assert.equal(ghiChu("hôm nay bắt đầu uống thuốc"), 1);
  assert.equal(ghiChu("hôm nay cho anh thêm thuốc"), 1);
  assert.equal(ghiChu("anh khỏe, tái khám sau"), 0);
});

test("đếm trùng cha/con: ô con phai_de_trong hay cam_dien_ca_o + cụm cấm không đếm hai lần cùng nội dung", () => {
  const di = (o: AiOutput) => { o.phieu_kham.di_ung = { trang_thai: "co", loai: [], mo_ta: "dị ứng thuốc" }; };
  const cam = [{ path: "/phieu_kham/di_ung/mo_ta", gia_tri_cam: ["dị ứng thuốc"] }];
  // Chỉ cụm cấm: một Thừa ở ô cha.
  assert.equal(chamTruong(tx({ khong_duoc_co: cam }), aiCo(di)).dem.Thua, 1);
  // Cha cam_dien_ca_o + cụm cấm ở con: trước đây Thừa 1 + Sai 1.
  const cha = chamTruong(tx({ cam_dien_ca_o: ["/phieu_kham/di_ung"], khong_duoc_co: cam }), aiCo(di));
  assert.equal(cha.dem.Thua + cha.dem.Sai, 1);
  // Con cam_dien_ca_o / phai_de_trong: nội dung mo_ta chỉ tính ở ô con; phần còn lại của cha (trang_thai) là thành phần khác.
  for (const khoa of ["cam_dien_ca_o", "phai_de_trong"] as const) {
    const r = chamTruong(tx({ [khoa]: ["/phieu_kham/di_ung/mo_ta"], khong_duoc_co: cam }), aiCo(di));
    const con = r.o.find(x => x.path === "/phieu_kham/di_ung/mo_ta")!;
    assert.equal(con.loai, "Thua");
    assert.ok(con.nguon.includes("khong_duoc_co"));
    const cha2 = r.o.find(x => x.path === "/phieu_kham/di_ung")!;
    assert.ok(!cha2.giaTri.includes("dị ứng thuốc"), `${khoa}: cha không lặp lại nội dung mo_ta`);
    assert.equal(r.dem.Thua, 2, "mo_ta (con) và trang_thai (thành phần khác của cha)");
  }
  const khongChua = chamTruong(tx({ phai_de_trong: ["/phieu_kham/di_ung/mo_ta"] }), aiCo(di));
  assert.equal(khongChua.o.filter(x => x.giaTri.includes("dị ứng thuốc")).length, 1);
});
