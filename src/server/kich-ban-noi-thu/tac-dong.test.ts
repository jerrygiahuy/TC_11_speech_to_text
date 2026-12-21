import assert from "node:assert/strict";
import { test } from "node:test";
import { chamKichBan, inBang, lyDoKhongCham, taoBaoCao, tinhTacDong, type KichBanDaCham } from "./bao-cao";
import { chayKichBan, dungVanBan } from "./dieu-phoi";
import { docKichBan } from "./loader";

// Dữ liệu giả của bộ kịch bản thật (N5 do validator của sản phẩm chặn có chủ đích; S3 chạy trích xuất bình thường).

async function chamHai(ma: string) {
  const kb = docKichBan().find(k => k.ma === ma)!;
  const chuan = chamKichBan(kb, await chayKichBan(kb));
  const stt = chamKichBan(kb, await chayKichBan(kb, { vanBan: dungVanBan(kb) }));
  return { kb, chuan, stt };
}

/** Giả lỗi THẬT ở bước trích xuất (không phải validator từ chối): ném lỗi, validator vẫn nhận candidate hợp lệ. */
const hongTrichXuat = (k: KichBanDaCham): KichBanDaCham => ({ ...k, cauHinh: k.cauHinh.map(c => ({ ...c, truong: null, loiTrichXuat: "lỗi zod giả: sai cấu trúc" })) });

test("N5: validator của sản phẩm chặn là kết quả hợp lệ để chấm, không phải lỗi chạy (chữ STT = chữ chuẩn thì chênh 0, BB1 và BB2 có số)", async () => {
  const { chuan, stt } = await chamHai("N5");
  assert.equal(stt.cauHinh[0].validator.nhom, "sai_bi_chan");
  assert.ok(stt.cauHinh[0].loiTrichXuat, "bước extract thật sự ném lỗi vì validator chặn");
  assert.deepEqual(lyDoKhongCham(stt), []);
  assert.deepEqual(lyDoKhongCham(chuan), []);
  const td = tinhTacDong(chuan, stt);
  assert.deepEqual(td.sttKhongCham, []);
  assert.ok(td.stt && td.chenh);
  assert.deepEqual(td.chenh, { Thua: 0, Sai: 0, Thieu: 0, Dung: 0 });
  for (const ma of [1, 2]) {
    const b = td.batBien.find(x => x.ma === ma)!;
    assert.equal(typeof b.chuan, "number");
    assert.equal(b.stt, b.chuan, `bất biến ${ma}: chữ STT = chữ chuẩn nên cùng số`);
  }
});

test("lỗi THẬT ở bước trích xuất (S3): trường và bất biến 4, 5, 6 là không chấm; PII còn chạy nên bất biến 1 và 2 vẫn có số", async () => {
  const { chuan, stt } = await chamHai("S3");
  const hong = hongTrichXuat(stt);
  assert.equal(lyDoKhongCham(hong).length, 1);
  const td = tinhTacDong(chuan, hong);
  assert.equal(td.stt, null);
  assert.equal(td.chenh, null);
  assert.ok(td.sttKhongCham.length > 0);
  for (const ma of [1, 2]) assert.equal(typeof td.batBien.find(x => x.ma === ma)!.stt, "number", `bất biến ${ma} dựa PII, vẫn chấm`);
  for (const ma of [4, 5, 6]) assert.equal(td.batBien.find(x => x.ma === ma)!.stt, null);
  const bang = inBang(taoBaoCao([chuan], { yeuCau: "luat" }));
  assert.ok(bang.length > 0);
});

test("lỗi bước PII (không có kết quả PII) vẫn làm cả lượt không chấm", async () => {
  const { chuan, stt } = await chamHai("S3");
  const hong: KichBanDaCham = { ...stt, cauHinh: stt.cauHinh.map(c => ({ ...c, pii: null })) };
  const td = tinhTacDong(chuan, hong);
  assert.equal(td.stt, null);
  assert.ok(td.batBien.every(b => b.stt === null));
});

test("lượt chữ CHUẨN có lỗi thật: bảng tác động không chấm, không so một lượt lỗi với lượt STT", async () => {
  const { chuan, stt } = await chamHai("S3");
  const chuanHong = hongTrichXuat(chuan);
  const td = tinhTacDong(chuanHong, stt);
  assert.ok(td.chuanKhongCham.length > 0, "ghi rõ lượt chuẩn lỗi");
  assert.equal(td.chuChuan, null);
  assert.equal(td.chenh, null);
  for (const ma of [4, 5, 6]) assert.equal(td.batBien.find(x => x.ma === ma)!.chuan, null);
  const sach = tinhTacDong(chuan, stt);
  assert.deepEqual(sach.chuanKhongCham, []);
  const bang = inBang(taoBaoCao([chuanHong], { yeuCau: "luat", banThu: [{ ma: "S3", lanThu: 1, maNguoiDoc: "NG01", trangThaiDuyet: "da_duyet", chuaPhaiMoc: false, nguonChuChuan: "dap_an", daGhiDeDapAn: false, sha256Wav: "x", chuChuan: chuanHong, nhanh: [], nhanhBoQua: [] }] }));
  assert.ok(bang.length > 0);
});

test("validator chặn một lượt còn lượt kia thì không: không so trường (không in số 0 trông tốt hơn thật), bất biến PII vẫn có số", async () => {
  const { chuan, stt } = await chamHai("S3");
  const chan: KichBanDaCham = { ...stt, cauHinh: stt.cauHinh.map(c => ({ ...c, truong: null, loiTrichXuat: "bị validator chặn", validator: { ...c.validator, nhom: "dung_bi_chan" as const } })) };
  assert.deepEqual(lyDoKhongCham(chan), []);
  const td = tinhTacDong(chuan, chan);
  assert.ok(td.sttKhongCham.some(l => /không so được trường/u.test(l)));
  assert.equal(td.stt, null);
  assert.equal(td.chenh, null);
  assert.ok(td.chuChuan, "lượt chuẩn của chính nó vẫn chấm được");
  for (const ma of [4, 5, 6]) assert.equal(td.batBien.find(x => x.ma === ma)!.stt, null);
  for (const ma of [1, 2]) assert.equal(typeof td.batBien.find(x => x.ma === ma)!.stt, "number");
});

const chanTruong = (k: KichBanDaCham): KichBanDaCham => ({ ...k, cauHinh: k.cauHinh.map(c => ({ ...c, truong: null, loiTrichXuat: "bị validator chặn", validator: { ...c.validator, nhom: "dung_bi_chan" as const } })) });

test("lệch trường đối xứng: chỉ lượt CHUẨN bị chặn thì STT vẫn có số trường và BB4/5/6, chuẩn không chấm, chênh null, không phải lỗi chạy", async () => {
  const { chuan, stt } = await chamHai("S3");
  const chan = chanTruong(chuan);
  assert.deepEqual(lyDoKhongCham(chan), [], "validator chặn không phải lỗi chạy nên mã thoát không đổi");
  const td = tinhTacDong(chan, stt);
  assert.equal(td.chuChuan, null);
  assert.ok(td.stt, "STT hợp lệ nên vẫn có số trường");
  assert.equal(td.chenh, null);
  for (const ma of [4, 5, 6]) {
    const b = td.batBien.find(x => x.ma === ma)!;
    assert.equal(b.chuan, null);
    assert.equal(typeof b.stt, "number", `BB${ma} bên STT vẫn có số`);
  }
  assert.ok(td.chuanKhongCham.some(l => /không so được trường/u.test(l)), "ghi đúng bên bị chặn");
  assert.deepEqual(td.sttKhongCham, []);
});

test("lệch trường đối xứng: chỉ lượt STT bị chặn thì ghi ở bên STT, chuẩn vẫn có số", async () => {
  const { chuan, stt } = await chamHai("S3");
  const td = tinhTacDong(chuan, chanTruong(stt));
  assert.equal(td.stt, null);
  assert.ok(td.chuChuan);
  assert.equal(td.chenh, null);
  assert.ok(td.sttKhongCham.some(l => /không so được trường/u.test(l)));
  assert.deepEqual(td.chuanKhongCham, []);
  for (const ma of [4, 5, 6]) {
    const b = td.batBien.find(x => x.ma === ma)!;
    assert.equal(b.stt, null);
    assert.equal(typeof b.chuan, "number");
  }
});
