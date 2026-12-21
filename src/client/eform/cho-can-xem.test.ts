import assert from "node:assert/strict";
import test from "node:test";
import { demChoCanXem, lapDanhSachChoCanXem } from "@/client/eform/cho-can-xem";
import type { DongChiDinh } from "@/shared/eform/dien-phieu";
import type { Truong } from "@/shared/eform/types";

const dong = (ten: string, nguon: DongChiDinh["nguon"]): DongChiDinh => ({ ma: "X", ten, so_luong: "1", ghi_chu: "", nguon, ung_vien: [] });
const f = (value: string, nguon: Truong["nguon"]): Truong => ({ value, nguon });

test("dem truong xem co khoi hien thi va dong chi dinh xem", () => {
  const fields = { loi_dan: f("a", "xem"), benh_su: f("b", "ai"), hen_tai_kham: f("Có", "xem"), ngay_tai_kham: f("", "xem") };
  const ds = lapDanhSachChoCanXem(fields, [dong("Điện tim", "xem"), dong("Siêu âm", "ai")]);
  assert.deepEqual(ds.map((x) => x.khoa), ["truong:loi_dan", "truong:hen_tai_kham", "truong:ngay_tai_kham", "chi_dinh:0"]);
  assert.equal(ds.at(-1)?.tab, "chi_dinh");
  assert.equal(ds[0].nhan, "Lời dặn và theo dõi");
});

test("khong dem truong khong hien thi", () => {
  const fields = { truong_la: f("x", "xem"), ngay_tai_kham: f("", "xem"), hen_tai_kham: f("Không", "ai"), di_ung_loai: f("x", "xem"), di_ung: f("Không", "ai") };
  assert.equal(demChoCanXem(fields, []), 0);
});

test("khong co gi can xem", () => {
  assert.equal(demChoCanXem({ loi_dan: f("a", "sua") }, [dong("Điện tim", "bs")]), 0);
});
