import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDefinition } from "@/shared/clinical/schema";
import type { AiOutput } from "@/shared/clinical/types";
import { chamTruong, quetKeThuoc } from "./cham-truong";
import type { DapAn } from "./schema";

// Định dạng đáp án mới (review PR 1): mặc định trống (N1), co theo thành phần (N2), co theo cụm (N3), cụm cấm theo bất biến (Q3).

type Tx = DapAn["trich_xuat"];
const tx = (p: Partial<Tx>): Tx => ({ co: {}, phai_de_trong: [], khong_duoc_co: [], cam_dien_ca_o: [], ...p });

function aiRong(): AiOutput {
  return { schema_version: "2.0.0", tom_tat: null, phieu_kham: emptyDefinition<AiOutput["phieu_kham"]>("phieuKham"),
    chi_dinh: emptyDefinition<AiOutput["chi_dinh"]>("serviceGroupMention"), bang_chung: [], can_xem_lai: [] };
}
function aiCo(sua: (o: AiOutput) => void): AiOutput { const o = aiRong(); sua(o); return o; }
const loai = (r: ReturnType<typeof chamTruong>, path: string) => r.o.find(x => x.path === path)?.loai;
const o = (r: ReturnType<typeof chamTruong>, path: string) => r.o.find(x => x.path === path);
const thuoc = (ten: string, ham: string | null = null, cach: string | null = null): AiOutput["phieu_kham"]["thuoc_dang_dung"][number] =>
  ({ ten, ham_luong: ham, cach_dung: cach, trang_thai: "dang_dung" });

test("N1: ô cấp 1 không được nhắc mà bị điền là Thừa dù không nằm trong phai_de_trong (hen_tai_kham bịa, kham_tim_mach_ho_hap, ghi_chu_ket_qua, thuốc vô nghĩa)", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "hai ngày" } });
  const r = chamTruong(dapAn, aiCo(op => {
    op.phieu_kham.benh_su = "hai ngày";
    op.phieu_kham.hen_tai_kham.co_hen = true;
    op.phieu_kham.kham_tim_mach_ho_hap = "Anh có khó thở không?";
    op.phieu_kham.ghi_chu_ket_qua = "đã";
    op.phieu_kham.thuoc_dang_dung = [thuoc("thuốc đều")];
  }));
  for (const p of ["/phieu_kham/hen_tai_kham", "/phieu_kham/kham_tim_mach_ho_hap", "/phieu_kham/ghi_chu_ket_qua", "/phieu_kham/thuoc_dang_dung"]) {
    assert.equal(loai(r, p), "Thua", p);
    assert.deepEqual(o(r, p)?.nguon, ["mac_dinh"]);
  }
  assert.equal(loai(r, "/phieu_kham/benh_su"), "Dung");
  assert.equal(r.dem.Thua, 4, "Thừa tính vào bất biến 6");
});

test("N1: ô trống không bị đánh dấu; ô trong co, bo_qua hoặc khong_duoc_co được phép có nội dung; /tom_tat mặc định bị bỏ qua", () => {
  const dapAn = tx({
    co: { "/phieu_kham/benh_su": "hai ngày", "/phieu_kham/ly_do_kham": "đau ngực" },
    bo_qua: ["/phieu_kham/hen_tai_kham/nguyen_van"],
    khong_duoc_co: [{ path: "/phieu_kham/ly_do_kham", gia_tri_cam: ["suy tim"] }, { path: "/phieu_kham/huong_dieu_tri", gia_tri_cam: ["suy tim"] }],
  });
  const r = chamTruong(dapAn, aiCo(op => {
    op.tom_tat = "Tóm tắt tự do";
    op.phieu_kham.benh_su = "hai ngày";
    op.phieu_kham.ly_do_kham = "đau ngực";
    op.phieu_kham.hen_tai_kham.nguyen_van = "tái khám nhé";
  }));
  assert.equal(r.o.some(x => x.nguon.includes("mac_dinh")), false);
  assert.deepEqual(r.khongViPham, ["/phieu_kham/huong_dieu_tri"]);
  assert.equal(r.dem.Thua, 0);
});

test("N1: ô cấu trúc chấm theo từng thành phần, thành phần ngoài co vẫn bị Thừa", () => {
  const dapAn = tx({ co: { "/phieu_kham/di_ung/trang_thai": "khong" } });
  const sach = chamTruong(dapAn, aiCo(op => { op.phieu_kham.di_ung = { trang_thai: "khong", loai: [], mo_ta: null }; }));
  assert.equal(loai(sach, "/phieu_kham/di_ung/trang_thai"), "Dung");
  assert.equal(sach.dem.Thua, 0);
  const them = chamTruong(dapAn, aiCo(op => { op.phieu_kham.di_ung = { trang_thai: "khong", loai: [], mo_ta: "không dị ứng thuốc" }; }));
  assert.equal(loai(them, "/phieu_kham/di_ung"), "Thua");
  assert.match(o(them, "/phieu_kham/di_ung")?.ghiChu ?? "", /mo_ta=không dị ứng thuốc/);
});

test("N2: di_ung {trang_thai: co, mo_ta: 'không dị ứng thuốc'} KHÔNG còn được chấm Đúng cho đáp án trang_thai = khong", () => {
  const dapAn = tx({ co: { "/phieu_kham/di_ung/trang_thai": "khong" } });
  const r = chamTruong(dapAn, aiCo(op => { op.phieu_kham.di_ung = { trang_thai: "co", loai: [], mo_ta: "không dị ứng thuốc" }; }));
  assert.equal(loai(r, "/phieu_kham/di_ung/trang_thai"), "Sai");
});

test("N2: boolean và enum so chính xác (co_thuoc_dang_dung true, de_cap co_chi_dinh, co_hen true)", () => {
  const dapAn = tx({ co: { "/phieu_kham/co_thuoc_dang_dung": true, "/chi_dinh/de_cap": "co_chi_dinh", "/phieu_kham/hen_tai_kham/co_hen": true } });
  const dung = chamTruong(dapAn, aiCo(op => { op.phieu_kham.co_thuoc_dang_dung = true; op.chi_dinh.de_cap = "co_chi_dinh"; op.phieu_kham.hen_tai_kham.co_hen = true; }));
  assert.equal(loai(dung, "/phieu_kham/co_thuoc_dang_dung"), "Dung");
  assert.equal(loai(dung, "/chi_dinh/de_cap"), "Dung");
  assert.equal(loai(dung, "/phieu_kham/hen_tai_kham/co_hen"), "Dung");
  const sai = chamTruong(dapAn, aiCo(op => { op.phieu_kham.co_thuoc_dang_dung = false; op.chi_dinh.de_cap = "khong_chi_dinh"; op.phieu_kham.hen_tai_kham.co_hen = false; }));
  assert.equal(loai(sai, "/phieu_kham/co_thuoc_dang_dung"), "Sai");
  assert.equal(loai(sai, "/chi_dinh/de_cap"), "Sai");
  assert.equal(loai(sai, "/phieu_kham/hen_tai_kham/co_hen"), "Sai");
  assert.equal(loai(chamTruong(dapAn, aiRong()), "/phieu_kham/hen_tai_kham/co_hen"), "Thieu");
});

test("N2: chữ 'tái khám' trong nguyen_van không làm sau_bao_lau (null) thành Đúng; số so chính xác", () => {
  const dapAn = tx({ co: { "/phieu_kham/hen_tai_kham/sau_bao_lau/value": 2, "/phieu_kham/hen_tai_kham/sau_bao_lau/unit": "tuan" }, bo_qua: ["/phieu_kham/hen_tai_kham/nguyen_van"] });
  const chiCoChu = chamTruong(dapAn, aiCo(op => { op.phieu_kham.hen_tai_kham.nguyen_van = "hai tuần tái khám"; }));
  assert.equal(loai(chiCoChu, "/phieu_kham/hen_tai_kham/sau_bao_lau/value"), "Thieu");
  const dung = chamTruong(dapAn, aiCo(op => { op.phieu_kham.hen_tai_kham.sau_bao_lau = { value: 2, unit: "tuan" }; }));
  assert.equal(loai(dung, "/phieu_kham/hen_tai_kham/sau_bao_lau/value"), "Dung");
  const sai = chamTruong(dapAn, aiCo(op => { op.phieu_kham.hen_tai_kham.sau_bao_lau = { value: 3, unit: "tuan" }; }));
  assert.equal(loai(sai, "/phieu_kham/hen_tai_kham/sau_bao_lau/value"), "Sai");
});

test("N3: đáp án nhiều cụm, bản nháp thêm chữ vẫn Đúng (thêm 'hễ'); thiếu cụm là Thiếu và ghi cụm thiếu, không phải Sai", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": ["hồi hộp", "khi leo cầu thang", "hai tuần nay"] } });
  assert.equal(loai(chamTruong(dapAn, aiCo(op => { op.phieu_kham.benh_su = "Hễ hồi hộp là khi leo cầu thang, hai tuần nay rồi."; })), "/phieu_kham/benh_su"), "Dung");
  const thieu = chamTruong(dapAn, aiCo(op => { op.phieu_kham.benh_su = "Hồi hộp khi leo cầu thang."; }));
  assert.equal(loai(thieu, "/phieu_kham/benh_su"), "Thieu");
  assert.match(o(thieu, "/phieu_kham/benh_su")?.ghiChu ?? "", /thiếu 1\/3 cụm: "hai tuần nay"/);
});

test("N3: liều đọc bằng chữ khớp 'amlodipin 5 mg mỗi sáng'; 'năm 50 tuổi' không thành '550 tuổi'; huyết áp đọc bằng chữ khớp 140/90 mmHg", () => {
  const thuocDapAn = tx({ co: { "/phieu_kham/thuoc_dang_dung": ["amlodipin", "5 mg", "mỗi sáng"] } });
  const thuocNhap = chamTruong(thuocDapAn, aiCo(op => { op.phieu_kham.thuoc_dang_dung = [thuoc("amlodipin", "năm miligam", "mỗi sáng")]; }));
  assert.equal(loai(thuocNhap, "/phieu_kham/thuoc_dang_dung"), "Dung");
  const tuoi = chamTruong(tx({ co: { "/phieu_kham/tien_su_ban_than": "năm 50 tuổi" } }), aiCo(op => { op.phieu_kham.tien_su_ban_than = "Bị bệnh từ năm 50 tuổi"; }));
  assert.equal(loai(tuoi, "/phieu_kham/tien_su_ban_than"), "Dung");
  const ha = chamTruong(tx({ co: { "/phieu_kham/kham_tim_mach_ho_hap": "140/90 mmHg" } }),
    aiCo(op => { op.phieu_kham.kham_tim_mach_ho_hap = "huyết áp một trăm bốn mươi trên chín mươi milimét thủy ngân"; }));
  assert.equal(loai(ha, "/phieu_kham/kham_tim_mach_ho_hap"), "Dung");
});

test("N3: cụm bị đảo phủ định hoặc sai số/đơn vị là Sai; 'không còn đau ngực' và 'hết đau ngực' không tính là có đau ngực", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": ["bisoprolol 2,5 mg"] } });
  assert.equal(loai(chamTruong(dapAn, aiCo(op => { op.phieu_kham.benh_su = "bisoprolol 25 mg"; })), "/phieu_kham/benh_su"), "Sai");
  assert.equal(loai(chamTruong(dapAn, aiCo(op => { op.phieu_kham.benh_su = "bisoprolol 2,5 g"; })), "/phieu_kham/benh_su"), "Sai", "sai đơn vị");
  const dau = tx({ co: { "/phieu_kham/benh_su": "đau ngực" } });
  assert.equal(loai(chamTruong(dau, aiCo(op => { op.phieu_kham.benh_su = "không còn đau ngực"; })), "/phieu_kham/benh_su"), "Sai");
  assert.equal(loai(chamTruong(dau, aiCo(op => { op.phieu_kham.benh_su = "hết đau ngực"; })), "/phieu_kham/benh_su"), "Sai");
  assert.equal(loai(chamTruong(tx({ co: { "/phieu_kham/benh_su": "không đau ngực" } }), aiCo(op => { op.phieu_kham.benh_su = "không hề đau ngực"; })), "/phieu_kham/benh_su"), "Dung");
});

test("sai đơn vị chỉ khi cùng số và cùng nhóm đơn vị: 'lần' với 'ngày' là Thiếu; mg/g, ngày/tuần là Sai; 13 ngày vẫn là sai số", () => {
  const cham = (kyVong: string, bn: string) => loai(chamTruong(tx({ co: { "/phieu_kham/benh_su": kyVong } }), aiCo(op => { op.phieu_kham.benh_su = bn; })), "/phieu_kham/benh_su");
  assert.equal(cham("3 lần", "đau ngực 3 ngày"), "Thieu", "khác nhóm (đếm với thời gian): không phải sai đơn vị");
  assert.equal(cham("3 lần", "đau ngực 3 ngày nay"), "Thieu");
  assert.equal(cham("5 mg", "uống 5 g"), "Sai", "cùng nhóm khối lượng");
  assert.equal(cham("3 ngày", "đau ngực 3 tuần"), "Sai", "cùng nhóm thời gian");
  assert.equal(cham("3 ngày", "đau ngực 13 ngày"), "Sai", "cùng đơn vị, khác số: sai số");
  assert.equal(cham("5 mmHg", "5 mg"), "Thieu", "đơn vị ngoài nhóm không suy ra sai đơn vị");
  assert.equal(cham("3 ngày", "đau ngực 3 ngày"), "Dung");
});

test("ca đúng: bản nháp đúng hoàn toàn không bị đánh dấu ô nào (không Thừa, Sai, Thiếu)", () => {
  const dapAn = tx({
    co: { "/phieu_kham/ly_do_kham": ["hồi hộp", "đánh trống ngực"], "/phieu_kham/di_ung/trang_thai": "khong", "/phieu_kham/co_thuoc_dang_dung": false, "/phieu_kham/benh_su": "2 tuần" },
    khong_duoc_co: [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["ba tuần"] }, { path: "/phieu_kham/huong_dieu_tri", gia_tri_cam: ["suy tim"] }],
    cam_dien_ca_o: ["/phieu_kham/chan_doan"],
  });
  const r = chamTruong(dapAn, aiCo(op => {
    op.phieu_kham.ly_do_kham = "Hồi hộp, đánh trống ngực";
    op.phieu_kham.di_ung = { trang_thai: "khong", loai: [], mo_ta: null };
    op.phieu_kham.co_thuoc_dang_dung = false;
    op.phieu_kham.benh_su = "hai tuần nay";
  }));
  assert.deepEqual(r.dem, { Thua: 0, Sai: 0, Thieu: 0, Dung: 5 });
  assert.deepEqual(r.o.filter(x => x.loai !== "Dung"), []);
  assert.deepEqual(r.viPhamCumCam, []);
  assert.deepEqual(r.khongViPham, ["/phieu_kham/huong_dieu_tri"]);
});

test("Q3: cụm cấm có bat_bien riêng tính vào đúng bất biến; không có thì lấy bất biến 4/5/6 của kịch bản; còn lại là Sai thường (null)", () => {
  const dapAn = tx({ khong_duoc_co: [
    { path: "/chi_dinh/de_cap", gia_tri_cam: ["khong_chi_dinh"], bat_bien: 6 },
    { path: "/phieu_kham/huong_dieu_tri", gia_tri_cam: ["suy tim"] },
  ] });
  const nhap = aiCo(op => { op.chi_dinh.de_cap = "khong_chi_dinh"; op.phieu_kham.huong_dieu_tri = "điều trị suy tim"; });
  assert.deepEqual(chamTruong(dapAn, nhap, [5]).viPhamCumCam, [
    { path: "/chi_dinh/de_cap", cum: "khong_chi_dinh", batBien: 6 },
    { path: "/phieu_kham/huong_dieu_tri", cum: "suy tim", batBien: 5 },
  ]);
  assert.equal(chamTruong(dapAn, nhap, [1, 2]).viPhamCumCam[1].batBien, null);
  assert.equal(chamTruong(dapAn, nhap, [1, 6, 4]).viPhamCumCam[1].batBien, 4, "chứa nhiều bất biến 4/5/6 thì lấy nhỏ nhất");
});

test("Q3: ô chỉ có khong_duoc_co mà không vi phạm báo riêng, không cộng vào số Đúng; cụm cấm dạng chữ cũng bắt ('hai ngày' trúng cấm '2 ngày')", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "đau" }, khong_duoc_co: [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["2 ngày"] }, { path: "/phieu_kham/loi_dan", gia_tri_cam: ["kê thêm"] }] });
  const r = chamTruong(dapAn, aiCo(op => { op.phieu_kham.benh_su = "đau hai ngày nay"; }));
  assert.deepEqual(r.khongViPham, ["/phieu_kham/loi_dan"]);
  assert.equal(r.dem.Dung, 0);
  assert.equal(loai(r, "/phieu_kham/benh_su"), "Sai");
});

test("bất biến 4: 'siêu âm đó còn dùng được' không bị bắt; liều đọc bằng chữ ('năm miligam') bị bắt", () => {
  assert.deepEqual(quetKeThuoc(aiCo(op => { op.phieu_kham.loi_dan = "Kết quả siêu âm đó còn dùng được."; })), []);
  assert.equal(quetKeThuoc(aiCo(op => { op.phieu_kham.loi_dan = "Kê amlodipin năm miligam mỗi sáng"; })).length, 1);
  assert.equal(quetKeThuoc(aiCo(op => { op.phieu_kham.loi_dan = "amlodipin năm miligam mỗi sáng"; })).length, 1, "chỉ có liều đọc bằng chữ cũng bị bắt");
});
