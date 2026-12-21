import assert from "node:assert/strict";
import { after, test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chuanHoaCum, docKichBan, docManifest, hashDapAn, pointerHopLe, trangThaiDuyet } from "./loader";
import type { KichBan } from "./schema";
import { kichBanMau } from "./mau-test";

interface Mau {
  schema_version: number;
  ngu_canh_gia: { ma_lich_hen: string };
  dap_an: { trich_xuat: { co: Record<string, unknown>; phai_de_trong: string[]; khong_duoc_co: { path: string; gia_tri_cam: string[] }[]; cam_dien_ca_o: string[] } };
  [khoa: string]: unknown;
}
type Sua = (kb: Mau) => void;

const cacThuMucTam: string[] = [];
function thuMucTam(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kbnt-"));
  cacThuMucTam.push(d);
  return d;
}
after(() => { for (const d of cacThuMucTam) fs.rmSync(d, { recursive: true, force: true }); });

function ghi(thuMuc: string, ten: string, sua?: Sua): void {
  const kb = kichBanMau() as Mau;
  sua?.(kb);
  fs.writeFileSync(path.join(thuMuc, ten), JSON.stringify(kb), "utf8");
}

function loi(thuMuc: string): string {
  try { docKichBan(thuMuc); } catch (e) { return (e as Error).message; }
  return "";
}

test("đọc đúng ví dụ A1", () => {
  const d = thuMucTam();
  ghi(d, "A1.json");
  const ds = docKichBan(d);
  assert.equal(ds.length, 1);
  assert.equal(ds[0].ma, "A1");
});

test("thư mục rỗng trả mảng rỗng", () => {
  assert.deepEqual(docKichBan(thuMucTam()), []);
});

test("schema_version lạ bị từ chối, có tên file", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.schema_version = 9; });
  const m = loi(d);
  assert.match(m, /A1\.json/);
  assert.match(m, /schema_version lạ/);
});

test("trường lạ bị từ chối", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.la = 1; });
  assert.match(loi(d), /A1\.json: sai cấu trúc/);
});

test("tên file không trùng ma", () => {
  const d = thuMucTam();
  ghi(d, "B2.json");
  assert.match(loi(d), /B2\.json: tên file không trùng mã/);
});

test("ma trùng nhau giữa hai file", () => {
  const d = thuMucTam();
  ghi(d, "A1.json");
  ghi(d, "A1b.json");
  assert.match(loi(d), /A1b\.json: mã "A1" trùng với file A1\.json/);
});

test("ma_lich_hen không có trong appointments.json", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.ngu_canh_gia.ma_lich_hen = "LK-KHONG-CO"; });
  assert.match(loi(d), /A1\.json: ngu_canh_gia\.ma_lich_hen "LK-KHONG-CO" không có/);
});

/** Lịch hẹn có trong appointments.json nhưng không có ngữ cảnh lượt khám (như LK-GIA-0450, LK-GIA-0462). */
function dungFileRieng(): { fileLichHen: string; fileNguCanh: string } {
  const d = thuMucTam();
  const fileLichHen = path.join(d, "appointments.json");
  const fileNguCanh = path.join(d, "encounter-contexts.json");
  fs.writeFileSync(fileLichHen, JSON.stringify([{ id: "LK-A" }, { id: "LK-B" }]), "utf8");
  fs.writeFileSync(fileNguCanh, JSON.stringify({ contexts: [{ appointment_id: "LK-A" }] }), "utf8");
  return { fileLichHen, fileNguCanh };
}

test("ngu_canh_gia.ma_lich_hen có trong lịch hẹn nhưng không có ngữ cảnh lượt khám bị từ chối", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.ngu_canh_gia.ma_lich_hen = "LK-B"; kb.cau_hinh = [{ lich_hen: "LK-A" }]; });
  assert.throws(() => docKichBan(d, dungFileRieng()), /A1\.json: ngu_canh_gia\.ma_lich_hen "LK-B".*không có ngữ cảnh lượt khám trong .*encounter-contexts\.json/);
});

test("cau_hinh[].lich_hen không mở được bị từ chối, nêu vị trí", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.ngu_canh_gia.ma_lich_hen = "LK-A"; kb.cau_hinh = [{ lich_hen: "LK-A" }, { lich_hen: "LK-B" }]; });
  assert.throws(() => docKichBan(d, dungFileRieng()), /A1\.json: cau_hinh\[1\]\.lich_hen "LK-B".*không có ngữ cảnh lượt khám/);
});

test("lịch hẹn mở được ở cả ngu_canh_gia và cau_hinh thì đạt", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.ngu_canh_gia.ma_lich_hen = "LK-A"; kb.cau_hinh = [{ lich_hen: "LK-A" }, { ghi_chu: "không có lich_hen" }]; });
  assert.equal(docKichBan(d, dungFileRieng()).length, 1);
});

for (const [truong, sua] of [
  ["co", (kb: Mau) => { kb.dap_an.trich_xuat.co["/phieu_kham/khong_ton_tai"] = "x"; }],
  ["phai_de_trong", (kb: Mau) => { kb.dap_an.trich_xuat.phai_de_trong.push("/khong/co"); }],
  ["khong_duoc_co", (kb: Mau) => { kb.dap_an.trich_xuat.khong_duoc_co.push({ path: "/phieu_kham/sai", gia_tri_cam: ["x"] }); }],
  ["cam_dien_ca_o", (kb: Mau) => { kb.dap_an.trich_xuat.cam_dien_ca_o.push("phieu_kham/chan_doan"); }],
] as [string, Sua][]) {
  test(`JSON Pointer không tồn tại trong ${truong}`, () => {
    const d = thuMucTam();
    ghi(d, "A1.json", sua);
    const m = loi(d);
    assert.match(m, /A1\.json: JSON Pointer/);
    assert.ok(m.includes(truong));
  });
}

test("Pointer tới mảng như /chi_dinh/items hợp lệ, đi sâu vào phần tử thì không", () => {
  assert.equal(pointerHopLe("/chi_dinh/items"), true);
  assert.equal(pointerHopLe("/phieu_kham/hen_tai_kham/sau_bao_lau/value"), true);
  assert.equal(pointerHopLe("/chi_dinh/items/0/ten"), false);
  assert.equal(pointerHopLe("/phieu_kham/di_ung/trang_thai"), true, "thành phần con của ô cấu trúc");
  assert.equal(pointerHopLe("/chi_dinh/de_cap"), true);
  assert.equal(pointerHopLe("/phieu_kham/hen_tai_kham/co_hen"), true);
  assert.equal(pointerHopLe("/phieu_kham/di_ung/khong_co"), false);
  assert.equal(pointerHopLe("/"), false);
});

test("mâu thuẫn: path vừa có trong co vừa trong phai_de_trong", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.dap_an.trich_xuat.phai_de_trong.push("/phieu_kham/benh_su"); });
  assert.match(loi(d), /phai_de_trong/);
});

test("mâu thuẫn: path vừa có trong co vừa trong cam_dien_ca_o", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.dap_an.trich_xuat.cam_dien_ca_o.push("/phieu_kham/ly_do_kham"); });
  assert.match(loi(d), /cam_dien_ca_o/);
});

test("mâu thuẫn: giá trị co chứa cụm cấm (NFC, hoa thường, khoảng trắng)", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.dap_an.trich_xuat.co["/phieu_kham/benh_su"] = "Ba  tuần nay"; });
  assert.match(loi(d), /cụm bị cấm "ba tuần"/);
});

test("mâu thuẫn cả khi giá trị co viết số bằng chữ số còn cụm cấm viết bằng chữ ('3 tuần nay' và 'ba tuần'): bộ chấm coi là trúng", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => { kb.dap_an.trich_xuat.co["/phieu_kham/benh_su"] = "3 tuần nay"; });
  assert.match(loi(d), /cụm bị cấm "ba tuần"/);
});

test("chuanHoaCum gộp khoảng trắng, hạ chữ thường, NFC", () => {
  assert.equal(chuanHoaCum("  Ba \t TUẦN "), "ba tuần");
  assert.equal(chuanHoaCum("tuần"), chuanHoaCum("tuần"));
});

test("hashDapAn ổn định theo thứ tự khóa và trangThaiDuyet ba trạng thái", () => {
  const kb = kichBanMau() as unknown as KichBan;
  const dao = { ...kb, dap_an: JSON.parse(JSON.stringify(kb.dap_an, (_k, v) => v)) } as KichBan;
  const { stt, ...phan } = dao.dap_an;
  dao.dap_an = { ...phan, stt } as KichBan["dap_an"];
  assert.equal(hashDapAn(kb), hashDapAn(dao));
  assert.match(hashDapAn(kb), /^[0-9a-f]{64}$/u);

  assert.equal(trangThaiDuyet(kb), "chua_duyet");
  const duyet = { ma_nguoi_duyet: "BS-GIA-01", ngay: "2026-01-10", sha256: hashDapAn(kb) };
  assert.equal(trangThaiDuyet({ ...kb, duyet_dap_an: duyet }), "da_duyet");
  assert.equal(trangThaiDuyet({ ...kb, duyet_dap_an: { ...duyet, sha256: "sai" } }), "lech_hash");
  const doiDapAn = { ...kb, duyet_dap_an: duyet, dap_an: { ...kb.dap_an, khong_duoc_che: ["khác"] } };
  assert.equal(trangThaiDuyet(doiDapAn), "lech_hash");
});

test("docManifest đọc đúng và báo lỗi tiếng Việt khi sai", () => {
  const d = thuMucTam();
  const ok = path.join(d, "A1.NG01.1.manifest.json");
  fs.writeFileSync(ok, JSON.stringify({ ma_kich_ban: "A1", lan_thu: 1, ma_nguoi_doc: "NG01" }));
  assert.equal(docManifest(ok).ma_nguoi_doc, "NG01");
  const sai = path.join(d, "sai.manifest.json");
  fs.writeFileSync(sai, JSON.stringify({ ma_kich_ban: "A1", lan_thu: 5, ma_nguoi_doc: "NG01" }));
  assert.throws(() => docManifest(sai), /sai\.manifest\.json: sai cấu trúc manifest/);
});

test("loader dùng cùng phép xét phủ định với bộ chấm: đáp án 'không có đau ngực' với cụm cấm 'có đau ngực' không mâu thuẫn", () => {
  const d = thuMucTam();
  ghi(d, "A1.json", kb => {
    kb.dap_an.trich_xuat.co["/phieu_kham/benh_su"] = "không có đau ngực";
    kb.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["có đau ngực"] }];
  });
  assert.equal(docKichBan(d).length, 1);
});

test("loader vẫn từ chối mâu thuẫn thật: đáp án 'có đau ngực' với cụm cấm 'có đau ngực', và cụm cấm số trúng đáp án đọc bằng chữ", () => {
  const a = thuMucTam();
  ghi(a, "A1.json", kb => {
    kb.dap_an.trich_xuat.co["/phieu_kham/benh_su"] = "có đau ngực";
    kb.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["có đau ngực"] }];
  });
  assert.match(loi(a), /cụm bị cấm "có đau ngực"/);
  // "3 tuần nay" và cụm cấm "ba tuần": bộ chấm coi là trúng (số đọc bằng lời được chuẩn hóa), nên là mâu thuẫn thật.
  const b = thuMucTam();
  ghi(b, "A1.json", kb => { kb.dap_an.trich_xuat.co["/phieu_kham/benh_su"] = "3 tuần nay"; });
  assert.match(loi(b), /cụm bị cấm "ba tuần"/);
  // Cụm cấm "5 mg" không trúng đáp án "2.5 mg" (token số trọn vẹn) nên không mâu thuẫn.
  const c = thuMucTam();
  ghi(c, "A1.json", kb => {
    kb.dap_an.trich_xuat.co["/phieu_kham/benh_su"] = "uống 2.5 mg";
    kb.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/benh_su", gia_tri_cam: ["5 mg"] }];
  });
  assert.equal(docKichBan(c).length, 1);
});
