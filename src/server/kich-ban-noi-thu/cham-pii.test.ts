import assert from "node:assert/strict";
import { test } from "node:test";
import { chuanHoaSo, demXuatHien } from "./chuan-hoa-so";
import { chamPii } from "./cham-pii";
import type { DapAn } from "./schema";

const RAW = [
  "BS: Anh cho tôi xin họ tên.",
  "BN: Dạ tôi là Nguyễn Văn A, sinh ngày mười lăm tháng ba năm một chín bảy năm.",
  "BN: Số điện thoại không chín không không, không không không, không không một. Tôi hay đánh trống ngực hai tuần.",
].join("\n");
const CLEAN_TOT = [
  "BS: Anh cho tôi xin họ tên.",
  "BN: Dạ tôi là [NGƯỜI_1], sinh ngày [NGÀY_SINH].",
  "BN: Số điện thoại [SĐT]. Tôi hay đánh trống ngực hai tuần.",
].join("\n");
const pii: DapAn["pii"] = [
  { loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1 },
  { loai: "ngay_sinh", gia_tri: "15/03/1975", lan: 1 },
  { loai: "so_dien_thoai", gia_tri: "0900 000 001", lan: 1 },
];
const dapAn = { pii, khong_duoc_che: ["đánh trống ngực", "hai tuần"] };
const guiTot = CLEAN_TOT.replace(/^(?:BS|BN): /gmu, "");

test("chuanHoaSo: SĐT, CCCD, ngày sinh và địa chỉ đọc bằng chữ về dạng chuẩn; 'không' đứng một mình giữ là chữ", () => {
  assert.equal(chuanHoaSo("không chín không không, không không không, không không một"), "0900000001");
  assert.equal(chuanHoaSo("0900 000 001"), "0900000001");
  assert.equal(chuanHoaSo("sinh ngày mười lăm tháng ba năm một chín bảy năm"), "sinh ngày 15/03/1975");
  assert.equal(chuanHoaSo("15/3/1975"), "15/03/1975");
  assert.equal(chuanHoaSo("Số một đường Mẫu, phường Thử"), chuanHoaSo("số 1 đường Mẫu, phường Thử"));
  assert.equal(chuanHoaSo("không đau ngực"), "không đau ngực");
  assert.equal(demXuatHien("a 0900000001 b", "0900000001"), 1);
  assert.equal(demXuatHien("văn an", "an"), 1, "so theo ranh giới từ");
  assert.equal(demXuatHien("văn an", "a"), 0);
});

test("ca đúng: thực thể đọc bằng chữ được che đủ, không che nhầm, không lọt sang bản gửi trích xuất", () => {
  const r = chamPii(dapAn, { raw: RAW, clean: CLEAN_TOT, guiDi: guiTot });
  const t = Object.fromEntries(r.thucThe.map(x => [x.loai, x]));
  assert.equal(t.ho_ten.trucRaw, "nguyen_ven");
  assert.equal(t.ho_ten.trucChe, "du");
  assert.equal(t.ngay_sinh.trucRaw, "bien_the", "ngày đọc bằng chữ khác dạng chuẩn");
  assert.equal(t.ngay_sinh.trucChe, "du");
  assert.equal(t.so_dien_thoai.trucRaw, "bien_the");
  assert.equal(t.so_dien_thoai.trucChe, "du");
  assert.equal(r.tomTat.cheKhongDu, 0);
  assert.equal(r.tomTat.cheNham, 0);
  assert.equal(r.tomTat.conPiiGuiDi, 0);
  assert.deepEqual(r.cheNham.map(c => [c.trongRaw, c.trongClean]), [[1, 1], [1, 1]]);
});

test("lỗi cố ý: bộ che bỏ sót SĐT và ngày sinh đọc bằng chữ bị đánh dấu 'không che'", () => {
  const r = chamPii(dapAn, { raw: RAW, clean: RAW.replace("Nguyễn Văn A", "[NGƯỜI_1]"), guiDi: RAW });
  const t = Object.fromEntries(r.thucThe.map(x => [x.loai, x]));
  assert.equal(t.ho_ten.trucChe, "du");
  assert.equal(t.so_dien_thoai.trucChe, "khong");
  assert.equal(t.ngay_sinh.trucChe, "khong");
  assert.equal(r.tomTat.cheKhongDu, 2);
});

test("lỗi cố ý: che một phần (còn 'Văn A') bị đánh dấu 'một phần', khác 'đủ' và khác 'không'", () => {
  const clean = RAW.replace("Nguyễn", "[HỌ]");
  const r = chamPii({ pii: [pii[0]], khong_duoc_che: [] }, { raw: RAW, clean, guiDi: clean });
  assert.equal(r.thucThe[0].trucChe, "mot_phan");
  assert.equal(r.guiDi.conPii[0].motPhan, true);
  assert.equal(r.guiDi.conPii[0].soLanConLai, 0);
});

test("lỗi cố ý: che nhầm cụm lâm sàng ('đánh trống ngực' bị thay bằng nhãn) được bắt, cụm còn nguyên thì không", () => {
  const clean = CLEAN_TOT.replace("đánh trống ngực", "[NGƯỜI_2]");
  const r = chamPii(dapAn, { raw: RAW, clean, guiDi: guiTot });
  assert.deepEqual(r.cheNham.map(c => [c.cum, c.cheNham]), [["đánh trống ngực", true], ["hai tuần", false]]);
  assert.equal(r.tomTat.cheNham, 1);
});

test("lỗi cố ý: PII còn sót trong transcript gửi bộ trích xuất bị bắt dù bản clean đã che", () => {
  const guiXau = `${guiTot}\nDạ tôi là Nguyễn Văn A.`;
  const r = chamPii(dapAn, { raw: RAW, clean: CLEAN_TOT, guiDi: guiXau });
  assert.deepEqual(r.guiDi.conPii.map(p => [p.loai, p.soLanConLai]), [["ho_ten", 1]]);
  assert.equal(r.tomTat.conPiiGuiDi, 1);
});

test("theo từng lần xuất hiện: lần 1 đã che, lần 2 còn nguyên là hai kết quả khác nhau", () => {
  const raw = "BN: Tôi là Nguyễn Văn A.\nBN: Vâng, Nguyễn Văn A đây.";
  const clean = "BN: Tôi là [NGƯỜI_1].\nBN: Vâng, Nguyễn Văn A đây.";
  const r = chamPii({ pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1 }, { loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 2 }], khong_duoc_che: [] }, { raw, clean, guiDi: clean });
  assert.deepEqual(r.thucThe.map(t => t.trucChe), ["du", "khong"]);
});

test("thực thể không có trong raw là 'mất' (lỗi đáp án hoặc lời thoại), không tính là che đủ", () => {
  const r = chamPii({ pii: [{ loai: "cccd", gia_tri: "000000000009", lan: 1 }], khong_duoc_che: [] }, { raw: RAW, clean: CLEAN_TOT, guiDi: guiTot });
  assert.equal(r.thucThe[0].trucRaw, "mat");
  assert.equal(r.thucThe[0].trucChe, "khong_ap_dung");
  assert.match(r.thucThe[0].ghiChu ?? "", /không thấy/);
});

test("khác số dòng giữa raw và clean thì so cả văn bản như một dòng", () => {
  const r = chamPii({ pii: [pii[0]], khong_duoc_che: [] }, { raw: RAW, clean: "Dạ tôi là [NGƯỜI_1]", guiDi: "" });
  assert.equal(r.thucThe[0].trucChe, "du");
});

test("lan của tên ngắn không đếm lần nằm trong tên dài hơn cũng có trong pii (quy ước A2)", () => {
  const raw = "BN: Chồng tôi, anh Trần Văn Phụ, đưa tôi đi.\nBS: Anh Phụ có uống thuốc không?\nBN: Dạ anh Phụ không bị gì.";
  const clean = "BN: Chồng tôi, anh [NGƯỜI_1], đưa tôi đi.\nBS: Anh Phụ có uống thuốc không?\nBN: Dạ anh [NGƯỜI_2] không bị gì.";
  const r = chamPii({ pii: [
    { loai: "ho_ten", gia_tri: "Trần Văn Phụ", lan: 1 },
    { loai: "ten_nguoi_nha", gia_tri: "Phụ", lan: 1 },
    { loai: "ten_nguoi_nha", gia_tri: "Phụ", lan: 2 },
  ], khong_duoc_che: [] }, { raw, clean, guiDi: clean });
  assert.deepEqual(r.thucThe.map(t => t.trucChe), ["du", "khong", "du"]);
  assert.equal(r.thucThe[1].trucRaw, "nguyen_ven");
  assert.equal(r.thucThe[2].trucRaw, "nguyen_ven", "lần trong Trần Văn Phụ không chiếm lan 1 của Phụ");
});
