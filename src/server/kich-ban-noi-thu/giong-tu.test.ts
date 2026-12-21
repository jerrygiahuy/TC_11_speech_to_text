import assert from "node:assert/strict";
import { test } from "node:test";
import { boNhan, chuanHoaChu, giongTu, tachDong, tachTu, tachTuTheoDong } from "./giong-tu";

test("tachDong: nhãn BS/BN/Người nói N chỉ nhận ở đầu dòng, dòng trống bỏ, dòng không nhãn giữ nhãn null", () => {
  const d = tachDong("BS: Chào anh.\n\nBN: Dạ chào bác sĩ.\nNgười nói 2: Tôi đau ngực.\nKhông nhãn BS: giữa dòng");
  assert.deepEqual(d.map(x => x.nhan), ["BS", "BN", "nguoi_noi", null]);
  assert.equal(d[2].soNguoiNoi, 2);
  assert.equal(d[2].noiDung, "Tôi đau ngực.");
  assert.equal(d[3].noiDung, "Không nhãn BS: giữa dòng");
});

test("chuanHoaChu: chữ thường, bỏ dấu câu, giữ số thập phân, 140/90 và %; không đổi số chữ thành số", () => {
  assert.equal(chuanHoaChu("  Huyết áp 140/90, nhịp 2,5%!  Tám mươi  "), "huyết áp 140/90 nhịp 2.5% tám mươi");
  assert.deepEqual(tachTu("Đau ngực, hai ngày."), ["đau", "ngực", "hai", "ngày"]);
  assert.deepEqual(tachTu("..."), []);
});

test("tachTuTheoDong: nhãn không thành từ, mỗi từ mang nhãn và số dòng", () => {
  const t = tachTuTheoDong("BS: Chào anh\nNgười nói 1: dạ");
  assert.deepEqual(t.map(x => [x.tu, x.dong, x.nhan, x.soNguoiNoi]), [["chào", 0, "BS", null], ["anh", 0, "BS", null], ["dạ", 1, "nguoi_noi", 1]]);
  assert.equal(boNhan("BS: a\nBN: b"), "a\nb");
});

test("giongTu: khớp, thay, thêm, xóa và truy vết đúng chỉ số", () => {
  const g = giongTu(["a", "b", "c", "d"], ["a", "x", "c", "e", "d"]);
  assert.deepEqual(g.map(c => c.loai), ["khop", "thay", "khop", "them", "khop"]);
  assert.deepEqual(g[1], { loai: "thay", i: 1, j: 1 });
  assert.deepEqual(g[3], { loai: "them", i: null, j: 3 });
  const x = giongTu(["a", "b", "c"], ["a", "c"]);
  assert.deepEqual(x.map(c => c.loai), ["khop", "xoa", "khop"]);
  assert.deepEqual(x[1], { loai: "xoa", i: 1, j: null });
  assert.deepEqual(giongTu([], ["a"]).map(c => c.loai), ["them"]);
  assert.deepEqual(giongTu(["a"], []).map(c => c.loai), ["xoa"]);
  assert.deepEqual(giongTu([], []), []);
});
