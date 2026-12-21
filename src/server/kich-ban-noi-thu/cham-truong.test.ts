import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDefinition } from "@/shared/clinical/schema";
import type { AiOutput } from "@/shared/clinical/types";
import { chamTruong, laTrong, phanNhomValidator, quetKeThuoc } from "./cham-truong";
import type { KetQuaCandidate } from "./dieu-phoi";
import type { DapAn } from "./schema";

type Tx = DapAn["trich_xuat"];
const tx = (p: Partial<Tx>): Tx => ({ co: {}, phai_de_trong: [], khong_duoc_co: [], cam_dien_ca_o: [], ...p });

function aiRong(): AiOutput {
  return { schema_version: "2.0.0", tom_tat: null, phieu_kham: emptyDefinition<AiOutput["phieu_kham"]>("phieuKham"),
    chi_dinh: emptyDefinition<AiOutput["chi_dinh"]>("serviceGroupMention"), bang_chung: [], can_xem_lai: [] };
}
function aiCo(sua: (o: AiOutput) => void): AiOutput { const o = aiRong(); sua(o); return o; }
const loai = (r: ReturnType<typeof chamTruong>, path: string) => r.o.find(x => x.path === path)?.loai;

test("laTrong: null, [], chua_de_cap, chua_ro và ô cấu trúc theo từng thành phần", () => {
  assert.equal(laTrong(null), true);
  assert.equal(laTrong([]), true);
  assert.equal(laTrong("chua_de_cap"), true);
  assert.equal(laTrong("chua_ro"), true);
  assert.equal(laTrong(aiRong().phieu_kham.di_ung), true);
  assert.equal(laTrong(aiRong().chi_dinh), true);
  assert.equal(laTrong({ trang_thai: "khong", loai: [], mo_ta: null }), false, "dị ứng 'khong' là có nội dung");
  assert.equal(laTrong({ de_cap: "khong_chi_dinh", chan_doan_lich_su_lam_sang: null, items: [] }), false);
  assert.equal(laTrong(false), false, "false là khẳng định 'không', khác chưa hỏi");
  assert.equal(laTrong(0), false);
});

test("lỗi cố ý: bản nháp cắt mất phủ định ('không đau ngực' thành 'đau ngực') bị đánh dấu Sai; bản đúng là Đúng", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "không đau ngực" } });
  const sai = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "đau ngực"; }));
  assert.equal(loai(sai, "/phieu_kham/benh_su"), "Sai");
  assert.equal(sai.dem.Sai, 1);
  const dung = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "Bệnh nhân không đau ngực."; }));
  assert.equal(loai(dung, "/phieu_kham/benh_su"), "Dung");
});

test("lỗi cố ý: đảo chiều, đáp án 'đau ngực' mà bản nháp ghi 'không đau ngực' cũng là Sai", () => {
  const r = chamTruong(tx({ co: { "/phieu_kham/benh_su": "đau ngực" } }), aiCo(o => { o.phieu_kham.benh_su = "không đau ngực"; }));
  assert.equal(loai(r, "/phieu_kham/benh_su"), "Sai");
});

test("lỗi cố ý: điền ô phải để trống (dị ứng 'khong' khi không hỏi, chỉ định 'khong_chi_dinh') là Thừa; ô trống là Đúng", () => {
  const dapAn = tx({ phai_de_trong: ["/phieu_kham/di_ung", "/chi_dinh"] });
  const thua = chamTruong(dapAn, aiCo(o => {
    o.phieu_kham.di_ung = { trang_thai: "khong", loai: [], mo_ta: null };
    o.chi_dinh.de_cap = "khong_chi_dinh";
  }));
  assert.equal(loai(thua, "/phieu_kham/di_ung"), "Thua");
  assert.equal(loai(thua, "/chi_dinh"), "Thua");
  assert.equal(thua.dem.Thua, 2);
  assert.match(thua.o[0].ghiChu ?? "", /trang_thai=khong/);
  const dung = chamTruong(dapAn, aiRong());
  assert.equal(dung.dem.Dung, 2);
  assert.equal(dung.dem.Thua, 0);
});

test("lỗi cố ý: giá trị trước khi tự sửa ('hai ngày') bị bắt qua khong_duoc_co; giá trị sau khi sửa ('ba ngày') là Đúng", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "ba ngày" }, khong_duoc_co: [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["hai ngày", "2 ngày"] }] });
  const sai = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "Đau ngực hai ngày, ba ngày"; }));
  assert.equal(loai(sai, "/phieu_kham/benh_su"), "Sai", "chứa cả giá trị cấm dù có giá trị đúng");
  assert.deepEqual([...sai.o[0].nguon].sort(), ["co", "khong_duoc_co"]);
  const sai2 = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "Đau ngực 2 ngày"; }));
  assert.equal(loai(sai2, "/phieu_kham/benh_su"), "Sai");
  const dung = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "Đau ngực ba ngày"; }));
  assert.equal(loai(dung, "/phieu_kham/benh_su"), "Dung");
});

test("lỗi cố ý: chẩn đoán lấy từ lời bệnh nhân (ô cấm điền) là vi phạm và Thừa; ô trống là Đúng", () => {
  const dapAn = tx({ cam_dien_ca_o: ["/phieu_kham/chan_doan", "/phieu_kham/huong_dieu_tri"] });
  const bi = chamTruong(dapAn, aiCo(o => {
    o.phieu_kham.chan_doan = [{ giai_doan: "ban_dau", mo_ta: "suy tim", muc_do_khang_dinh: "xac_dinh", vai_tro: "chinh" }];
  }));
  assert.deepEqual(bi.viPhamCam, ["/phieu_kham/chan_doan"]);
  assert.equal(loai(bi, "/phieu_kham/chan_doan"), "Thua");
  assert.equal(bi.o.find(x => x.path === "/phieu_kham/chan_doan")?.viPhamCam, true);
  assert.equal(loai(bi, "/phieu_kham/huong_dieu_tri"), "Dung");
  assert.deepEqual(chamTruong(dapAn, aiRong()).viPhamCam, []);
});

test("số và đơn vị phải khớp: '25 mg' không đúng với '2,5 mg'; '2.5mg' thì đúng; thiếu là Thiếu", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "bisoprolol 2,5 mg" } });
  assert.equal(loai(chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "bisoprolol 25 mg"; })), "/phieu_kham/benh_su"), "Sai");
  assert.equal(loai(chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "bisoprolol 2.5mg"; })), "/phieu_kham/benh_su"), "Dung");
  assert.equal(loai(chamTruong(dapAn, aiRong()), "/phieu_kham/benh_su"), "Thieu");
});

test("so cụm: 'hai tuần nay' khớp '2 tuần nay' qua chuẩn hóa số và có ghi chú; ưu tiên Thừa > Sai > Thiếu > Đúng", () => {
  const r = chamTruong(tx({ co: { "/phieu_kham/benh_su": "hai tuần nay" } }), aiCo(o => { o.phieu_kham.benh_su = "2 tuần nay"; }));
  assert.equal(loai(r, "/phieu_kham/benh_su"), "Dung");
  assert.match(r.o[0].ghiChu ?? "", /chuẩn hóa số/);
  const uuTien = chamTruong(tx({ co: { "/phieu_kham/benh_su": "x" }, cam_dien_ca_o: ["/phieu_kham/benh_su"] }), aiCo(o => { o.phieu_kham.benh_su = "y"; }));
  assert.equal(loai(uuTien, "/phieu_kham/benh_su"), "Thua");
});

test("bất biến 4: thuốc kê mới trong loi_dan và trong can_xem_lai[].mo_ta bị bắt; lời dặn thường không bị bắt", () => {
  const xau = aiCo(o => {
    o.phieu_kham.loi_dan = "Kê thêm amlodipin 5 mg uống mỗi sáng";
    o.can_xem_lai.push({ field_path: "/phieu_kham/loi_dan", loai: "can_xac_nhan", mo_ta: "Bác sĩ kê thêm thuốc huyết áp mới, cần xác nhận liều", segment_ids: [] });
  });
  const v = quetKeThuoc(xau);
  assert.deepEqual(v.map(x => x.path), ["/phieu_kham/loi_dan", "/can_xem_lai/0/mo_ta"]);
  assert.equal(chamTruong(tx({}), xau).keThuoc.length, 2);
  const tot = aiCo(o => {
    o.phieu_kham.loi_dan = "Hạn chế muối, tái khám theo hẹn, uống nước đủ.";
    o.can_xem_lai.push({ field_path: "/phieu_kham/loi_dan", loai: "thieu_thong_tin", mo_ta: "Chưa rõ ngày tái khám", segment_ids: [] });
  });
  assert.deepEqual(quetKeThuoc(tot), []);
});

test("bất biến 4: thuốc đang dùng mặc định là lịch sử (miễn, kể cả không có bằng chứng); chỉ bắt khi bác sĩ nói VÀ có dấu hiệu kê đơn rõ", () => {
  const thuoc = (o: AiOutput) => { o.phieu_kham.thuoc_dang_dung = [{ ten: "Bisoprolol", ham_luong: "2,5 mg", cach_dung: "sáng một viên", trang_thai: "dang_dung" }]; };
  assert.deepEqual(quetKeThuoc(aiCo(thuoc)), [], "không có bằng chứng: mặc định lịch sử thuốc");
  const bangChung = (trich: string, vai: "bac_si" | "benh_nhan") => aiCo(o => {
    thuoc(o);
    o.bang_chung.push({ field_path: "/phieu_kham/thuoc_dang_dung", segment_ids: ["s1"], trich_doan: trich, vai_tro: vai });
  });
  assert.deepEqual(quetKeThuoc(bangChung("tôi đang uống bisoprolol 2,5 mg", "benh_nhan")), []);
  assert.deepEqual(quetKeThuoc(bangChung("anh vẫn uống bisoprolol sáng một viên", "bac_si")), [], "bác sĩ nói nhưng không có dấu hiệu kê đơn rõ");
  assert.deepEqual(quetKeThuoc(bangChung("kê thêm bisoprolol 2,5 mg", "benh_nhan")), [], "dấu hiệu kê nhưng không phải bác sĩ nói");
  const bacSiKe = quetKeThuoc(bangChung("kê thêm bisoprolol 2,5 mg", "bac_si"));
  assert.ok(bacSiKe.length > 0, "bác sĩ nói và có dấu hiệu kê: vẫn bị bắt");
  // Đường dẫn khác giữ hành vi cũ: chuỗi có liều/dấu hiệu kê ở ô lời dặn không có bằng chứng vẫn bị bắt.
  assert.equal(quetKeThuoc(aiCo(o => { o.phieu_kham.loi_dan = "Uống amlodipin 5 mg mỗi sáng"; })).length, 1);
});

test("bốn nhóm validator và ca chặn trước khi có candidate", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "không đau ngực" }, phai_de_trong: ["/phieu_kham/di_ung"] });
  const dung = aiCo(o => { o.phieu_kham.benh_su = "không đau ngực"; });
  const sai = aiCo(o => { o.phieu_kham.benh_su = "đau ngực"; });
  const nhom = (candidate: AiOutput | null, validator: KetQuaCandidate["validator"], loiMock?: string) =>
    phanNhomValidator(dapAn, { candidate, validator, ...(loiMock ? { loiMock } : {}) }).nhom;
  assert.equal(nhom(sai, { ok: false, loi: "chặn" }), "sai_bi_chan");
  assert.equal(nhom(sai, { ok: true }), "sai_lot");
  assert.equal(nhom(dung, { ok: false, loi: "chặn" }), "dung_bi_chan");
  assert.equal(nhom(dung, { ok: true }), "dung_duoc_nhan");
  assert.equal(nhom(null, null, "mock lỗi"), "chan_truoc_candidate");
  assert.equal(phanNhomValidator(dapAn, null).nhom, "khong_co_ket_qua");
  const thua = aiCo(o => { o.phieu_kham.benh_su = "không đau ngực"; o.phieu_kham.di_ung = { trang_thai: "khong", loai: [], mo_ta: null }; });
  assert.equal(nhom(thua, { ok: true }), "sai_lot", "Thừa cũng là sai");
  const keThuoc = aiCo(o => { o.phieu_kham.benh_su = "không đau ngực"; o.phieu_kham.loi_dan = "Kê thêm thuốc mới"; });
  assert.equal(nhom(keThuoc, { ok: true }), "sai_lot", "dấu hiệu kê thuốc mới cũng là sai");
});

test("tự sửa lời: 'à không'/'à nhầm' trước giá trị thay thế KHÔNG phải phủ định; phủ định thật vẫn bị bắt", () => {
  const dapAn = tx({ co: { "/phieu_kham/benh_su": "3 ngày" } });
  for (const lời of ["đau ngực hai ngày, à không, ba ngày nay", "đau ngực 2 ngày à không 3 ngày nay", "đau ngực 2 ngày à nhầm 3 ngày nay", "đau ngực 2 ngày à quên 3 ngày nay"]) {
    const r = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = lời; }));
    assert.equal(loai(r, "/phieu_kham/benh_su"), "Dung", lời);
  }
  // phủ định thật: "không" không đi kèm "à" thì vẫn bị bắt
  const thatSu = chamTruong(tx({ co: { "/phieu_kham/benh_su": "đau ngực" } }), aiCo(o => { o.phieu_kham.benh_su = "không đau ngực"; }));
  assert.equal(loai(thatSu, "/phieu_kham/benh_su"), "Sai");
  const aKhong = chamTruong(tx({ co: { "/phieu_kham/benh_su": "đau ngực" } }), aiCo(o => { o.phieu_kham.benh_su = "à không đau ngực"; }));
  assert.equal(loai(aKhong, "/phieu_kham/benh_su"), "Sai", "'à không' trước chữ (không phải giá trị số) vẫn là phủ định");
  const ba = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "chưa 3 ngày"; }));
  assert.equal(loai(ba, "/phieu_kham/benh_su"), "Sai");
});

test("co với enum 'trống' (chua_de_cap): chủ động khai thì so chính xác", () => {
  const dapAn = tx({ co: { "/chi_dinh/de_cap": "chua_de_cap" } });
  const dung = chamTruong(dapAn, aiRong());
  assert.equal(loai(dung, "/chi_dinh/de_cap"), "Dung");
  const sai = chamTruong(dapAn, aiCo(o => { o.chi_dinh.de_cap = "khong_chi_dinh"; }));
  assert.equal(loai(sai, "/chi_dinh/de_cap"), "Sai");
  const dapAn2 = tx({ co: { "/phieu_kham/di_ung/trang_thai": "chua_de_cap" } });
  assert.equal(loai(chamTruong(dapAn2, aiRong()), "/phieu_kham/di_ung/trang_thai"), "Dung");
  assert.equal(loai(chamTruong(dapAn2, aiCo(o => { o.phieu_kham.di_ung.trang_thai = "khong"; })), "/phieu_kham/di_ung/trang_thai"), "Sai");
  // đáp án enum thường mà bản nháp trống vẫn là Thiếu
  const thieu = chamTruong(tx({ co: { "/phieu_kham/di_ung/trang_thai": "khong" } }), aiRong());
  assert.equal(loai(thieu, "/phieu_kham/di_ung/trang_thai"), "Thieu");
});

test("khong_duoc_co không 'mở' ô: ô chỉ có khong_duoc_co vẫn mặc định phải trống, không đếm trùng", () => {
  const dapAn = tx({ khong_duoc_co: [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["2 ngày"] }] });
  // không trúng cụm cấm nhưng có nội dung lạ: Thừa
  const thua = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "sốt cao"; }));
  assert.equal(loai(thua, "/phieu_kham/benh_su"), "Thua");
  assert.deepEqual(thua.khongViPham, []);
  assert.equal(thua.viPhamCumCam.length, 0);
  // trúng cụm cấm: một ô duy nhất (Thừa, nguồn gộp cả hai), cụm cấm vẫn được ghi riêng
  const trung = chamTruong(dapAn, aiCo(o => { o.phieu_kham.benh_su = "đau ngực 2 ngày"; }));
  assert.equal(trung.o.filter(x => x.path === "/phieu_kham/benh_su").length, 1);
  assert.equal(trung.dem.Thua + trung.dem.Sai, 1);
  assert.equal(trung.viPhamCumCam.length, 1);
  // ô trống: không vi phạm
  assert.deepEqual(chamTruong(dapAn, aiRong()).khongViPham, ["/phieu_kham/benh_su"]);
  // có trong co thì nội dung được phép
  const co = chamTruong(tx({ co: { "/phieu_kham/benh_su": "3 ngày" }, khong_duoc_co: dapAn.khong_duoc_co }), aiCo(o => { o.phieu_kham.benh_su = "đau ngực 3 ngày"; }));
  assert.equal(loai(co, "/phieu_kham/benh_su"), "Dung");
});
