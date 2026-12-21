import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { NGUONG_LOI_GIA, chamStt } from "./cham-stt";
import { kichBanSchema } from "./schema";

const doc = (ma: string) => kichBanSchema.parse(JSON.parse(fs.readFileSync(`data/kich-ban-noi-thu/kich-ban/${ma}.json`, "utf8")));

const DA = { tu_khoa_bat_buoc: ["suy tim", "5 mg"], phu_dinh: ["không đau ngực", "chưa kết luận"] };
const CHUAN = "Bệnh nhân không đau ngực, chưa kết luận suy tim. Uống năm miligam mỗi sáng.";

test("chamStt: chữ giống hệt thì WER 0, từ khóa đúng (kể cả năm miligam khớp 5 mg), phủ định giữ", () => {
  const kq = chamStt(DA, CHUAN, CHUAN);
  assert.equal(kq.wer, 0);
  assert.deepEqual([kq.khop, kq.thay, kq.them, kq.xoa], [kq.soTuChuan, 0, 0, 0]);
  assert.equal(kq.tuKhoaDung, 2);
  assert.deepEqual(kq.phuDinh.map(p => p.trangThai), ["giu", "giu"]);
  assert.equal(kq.loiGia.soDoan, 0);
});

test("chamStt: WER = (thay + thêm + xóa) / số từ chuẩn, nhãn BS/BN và dấu câu không ảnh hưởng, số không bị đổi chữ trong WER", () => {
  const kq = chamStt({ tu_khoa_bat_buoc: [], phu_dinh: [] }, "a b c d", "BS: A b x d e");
  assert.deepEqual([kq.thay, kq.them, kq.xoa], [1, 1, 0]);
  assert.equal(kq.wer, 2 / 4);
  // "5" khác "năm" trong WER (không đổi số), nhưng từ khóa vẫn đúng.
  const so = chamStt({ tu_khoa_bat_buoc: ["5 mg"], phu_dinh: [] }, "uống năm miligam", "uống 5 mg");
  assert.equal(so.thay, 2);
  assert.equal(so.xoa, 0);
  assert.equal(so.wer, 2 / 3);
  assert.equal(so.tuKhoaDung, 1);
});

test("chamStt: từ khóa sai khi nghe sai số, đúng ở ranh giới token", () => {
  const kq = chamStt({ tu_khoa_bat_buoc: ["72 lần/phút", "3 ngày", "suy tim"], phu_dinh: [] }, "x", "mạch tám mươi hai lần một phút, đã 13 ngày, suy tim");
  assert.deepEqual(kq.tuKhoa.map(t => t.dung), [false, false, true]);
  const dung = chamStt({ tu_khoa_bat_buoc: ["72 lần/phút"], phu_dinh: [] }, "x", "bảy mươi hai lần một phút");
  assert.equal(dung.tuKhoaDung, 1);
});

test("chamStt: phủ định giữ, mất, đảo", () => {
  const giu = chamStt(DA, CHUAN, "không đau ngực, chưa kết luận suy tim, 5 mg");
  assert.deepEqual(giu.phuDinh.map(p => p.trangThai), ["giu", "giu"]);
  const mat = chamStt(DA, CHUAN, "suy tim, 5 mg");
  assert.deepEqual(mat.phuDinh.map(p => p.trangThai), ["mat", "mat"]);
  assert.equal(mat.phuDinhMat, 2);
  const dao = chamStt(DA, CHUAN, "BS: bệnh nhân đau ngực, kết luận suy tim");
  assert.deepEqual(dao.phuDinh.map(p => p.trangThai), ["dao", "dao"]);
  assert.equal(dao.phuDinhDao, 2);
  // Có chữ "không" nhưng nằm chỗ khác, vẫn là đảo vì "đau ngực" không có phủ định đi trước.
  const khac = chamStt({ tu_khoa_bat_buoc: [], phu_dinh: ["không đau ngực"] }, CHUAN, "không ngủ được, đau ngực");
  assert.equal(khac.phuDinh[0].trangThai, "dao");
});

test("chamStt: lời giả ước lượng đếm các đoạn từ THÊM liên tiếp từ ngưỡng trở lên", () => {
  const them = (n: number) => Array.from({ length: n }, (_, i) => `lạ${i}`).join(" ");
  const kq = chamStt({ tu_khoa_bat_buoc: [], phu_dinh: [] }, "a b c d", `a ${them(NGUONG_LOI_GIA)} b c ${them(NGUONG_LOI_GIA - 1)} d`);
  assert.equal(kq.them, 2 * NGUONG_LOI_GIA - 1);
  assert.equal(kq.loiGia.uocLuong, true);
  assert.equal(kq.loiGia.soDoan, 1);
  assert.equal(kq.loiGia.soTu, NGUONG_LOI_GIA);
  assert.equal(kq.loiGia.nguong, NGUONG_LOI_GIA);
});

test("chamStt: chữ chuẩn rỗng thì WER null; STT rỗng thì mọi từ là xóa", () => {
  assert.equal(chamStt({ tu_khoa_bat_buoc: [], phu_dinh: [] }, "", "abc").wer, null);
  const kq = chamStt({ tu_khoa_bat_buoc: ["suy tim"], phu_dinh: [] }, "suy tim", "");
  assert.equal(kq.xoa, 2);
  assert.equal(kq.wer, 1);
  assert.equal(kq.tuKhoaDung, 0);
});

for (const ma of ["S3", "N1", "V2"]) {
  test(`chamStt trên kịch bản thật ${ma}: lấy chính chữ chuẩn làm đầu ra thì WER 0, mọi từ khóa đúng, không mất phủ định`, () => {
    const kb = doc(ma);
    const kq = chamStt(kb.dap_an.stt, kb.dap_an.stt.chu_chuan, kb.dap_an.stt.chu_chuan);
    assert.equal(kq.wer, 0);
    assert.equal(kq.tuKhoaDung, kq.tuKhoaTong);
    assert.ok(kq.tuKhoaTong > 0);
    assert.equal(kq.phuDinhGiu, kq.phuDinh.length);
    assert.ok(kq.phuDinh.length > 0);
  });
}
