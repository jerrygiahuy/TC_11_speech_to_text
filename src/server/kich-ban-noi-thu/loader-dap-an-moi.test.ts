import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { docKichBan, loaiPointer } from "./loader";
import { kichBanMau } from "./mau-test";

// Định dạng đáp án mới của `co` (review PR 1, N2/N3): pointer theo thành phần, kiểu giá trị kiểm theo schema AiOutput.

interface Tx { co: Record<string, unknown>; phai_de_trong: string[]; khong_duoc_co: Record<string, unknown>[]; cam_dien_ca_o: string[]; bo_qua?: string[]; gioi_han?: { path: string; chi_duoc_chua: string[] }[] }
type KB = { dap_an: { trich_xuat: Tx } };

const dsTam: string[] = [];
after(() => { for (const d of dsTam) fs.rmSync(d, { recursive: true, force: true }); });

function doc(sua: (tx: Tx) => void): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kbnt-moi-"));
  dsTam.push(d);
  const kb = kichBanMau() as unknown as KB;
  kb.dap_an.trich_xuat.phai_de_trong = [];
  sua(kb.dap_an.trich_xuat);
  fs.writeFileSync(path.join(d, "A1.json"), JSON.stringify(kb), "utf8");
  try { docKichBan(d); } catch (e) { return (e as Error).message; }
  return "";
}

test("loaiPointer phân loại ô theo schema: object, mảng đối tượng, mảng chuỗi, boolean, số, enum, chữ", () => {
  assert.equal(loaiPointer("/phieu_kham/di_ung")?.kieu, "object");
  assert.equal(loaiPointer("/chi_dinh")?.kieu, "object");
  assert.equal(loaiPointer("/phieu_kham/hen_tai_kham")?.kieu, "object");
  assert.equal(loaiPointer("/chi_dinh/items")?.kieu, "mang");
  assert.equal(loaiPointer("/phieu_kham/thuoc_dang_dung")?.kieu, "mang");
  assert.equal(loaiPointer("/phieu_kham/di_ung/loai")?.kieu, "mang_chuoi");
  assert.equal(loaiPointer("/phieu_kham/co_thuoc_dang_dung")?.kieu, "boolean");
  assert.equal(loaiPointer("/phieu_kham/hen_tai_kham/co_hen")?.kieu, "boolean");
  assert.equal(loaiPointer("/phieu_kham/hen_tai_kham/sau_bao_lau/value")?.kieu, "number");
  assert.equal(loaiPointer("/chi_dinh/de_cap")?.kieu, "enum");
  assert.deepEqual(loaiPointer("/phieu_kham/di_ung/trang_thai")?.enum, ["chua_de_cap", "co", "khong", "khong_xac_dinh"]);
  assert.equal(loaiPointer("/phieu_kham/benh_su")?.kieu, "chuoi");
  assert.equal(loaiPointer("/tom_tat")?.kieu, "chuoi");
  assert.equal(loaiPointer("/phieu_kham/khong_co"), null);
});

test("chuỗi đơn trên ô object bị từ chối, báo rõ và gợi ý trỏ vào thành phần con (di_ung, chi_dinh, hen_tai_kham)", () => {
  for (const p of ["/phieu_kham/di_ung", "/chi_dinh", "/phieu_kham/hen_tai_kham"]) {
    const m = doc(tx => { tx.co[p] = "có nội dung"; });
    assert.match(m, new RegExp(`A1\\.json: "co" của "${p}" là ô cấu trúc`), p);
    assert.match(m, /thành phần con/, p);
  }
});

test("chuỗi đơn trên mảng đối tượng (chi_dinh/items, thuoc_dang_dung) bị từ chối; danh sách cụm thì được", () => {
  assert.match(doc(tx => { tx.co["/chi_dinh/items"] = "điện tâm đồ"; }), /"\/chi_dinh\/items" là mảng đối tượng/);
  assert.match(doc(tx => { tx.co["/phieu_kham/thuoc_dang_dung"] = "amlodipin"; }), /mảng đối tượng/);
  assert.equal(doc(tx => { tx.co["/chi_dinh/items"] = ["điện tâm đồ"]; }), "");
});

test("string[] trên ô mảng chuỗi (di_ung/loai) và trên ô chữ được; string[] trên ô object, boolean, enum bị từ chối", () => {
  assert.equal(doc(tx => { tx.co["/phieu_kham/di_ung/loai"] = ["penicillin"]; }), "");
  assert.equal(doc(tx => { tx.co["/phieu_kham/benh_su"] = ["hai tuần", "hồi hộp"]; }), "");
  assert.match(doc(tx => { tx.co["/phieu_kham/di_ung"] = ["penicillin"]; }), /ô cấu trúc/);
  assert.match(doc(tx => { tx.co["/phieu_kham/co_thuoc_dang_dung"] = ["có"]; }), /ô boolean/);
  assert.match(doc(tx => { tx.co["/chi_dinh/de_cap"] = ["co_chi_dinh"]; }), /ô enum/);
});

test("pointer thành phần con hợp lệ: boolean, enum đúng mã, số; sai kiểu hoặc sai mã enum bị từ chối", () => {
  assert.equal(doc(tx => { tx.co["/phieu_kham/di_ung/trang_thai"] = "khong"; tx.phai_de_trong = []; }), "");
  assert.equal(doc(tx => { tx.co["/phieu_kham/co_thuoc_dang_dung"] = true; }), "");
  assert.equal(doc(tx => { tx.co["/phieu_kham/hen_tai_kham/sau_bao_lau/value"] = 2; }), "");
  assert.match(doc(tx => { tx.co["/phieu_kham/di_ung/trang_thai"] = "khong_co_nghia"; }), /không thuộc \[chua_de_cap, co, khong, khong_xac_dinh\]/);
  assert.match(doc(tx => { tx.co["/phieu_kham/co_thuoc_dang_dung"] = "có"; }), /ô boolean, cần true hoặc false/);
  assert.match(doc(tx => { tx.co["/phieu_kham/hen_tai_kham/sau_bao_lau/value"] = "hai"; }), /ô số/);
  assert.match(doc(tx => { tx.co["/phieu_kham/benh_su"] = true; }), /ô văn bản/);
});

test("pointer không tồn tại ở thành phần con và trong bo_qua bị từ chối", () => {
  assert.match(doc(tx => { tx.co["/phieu_kham/di_ung/khong_co"] = "x"; }), /JSON Pointer "\/phieu_kham\/di_ung\/khong_co" trong dap_an\.trich_xuat\.co không tồn tại/);
  assert.match(doc(tx => { tx.bo_qua = ["/phieu_kham/khong_co"]; }), /trích_xuat\.bo_qua|trich_xuat\.bo_qua/);
  assert.equal(doc(tx => { tx.bo_qua = ["/tom_tat", "/phieu_kham/hen_tai_kham/nguyen_van"]; }), "");
});

test("mâu thuẫn lồng nhau: phai_de_trong hoặc bo_qua là cha/con của một ô trong co bị từ chối", () => {
  assert.match(doc(tx => { tx.co["/chi_dinh/de_cap"] = "co_chi_dinh"; tx.phai_de_trong = ["/chi_dinh"]; }), /"\/chi_dinh" nằm trong "phai_de_trong" nhưng "co" có "\/chi_dinh\/de_cap"/);
  assert.match(doc(tx => { tx.co["/phieu_kham/di_ung/trang_thai"] = "khong"; tx.bo_qua = ["/phieu_kham/di_ung"]; }), /"\/phieu_kham\/di_ung" nằm trong "bo_qua"/);
});

test("khong_duoc_co nhận bat_bien 1-6, từ chối ngoài khoảng; cụm cấm vẫn mâu thuẫn với giá trị co dạng danh sách", () => {
  assert.equal(doc(tx => { tx.khong_duoc_co = [{ path: "/phieu_kham/huong_dieu_tri", gia_tri_cam: ["suy tim"], bat_bien: 5 }]; }), "");
  assert.match(doc(tx => { tx.khong_duoc_co = [{ path: "/phieu_kham/huong_dieu_tri", gia_tri_cam: ["suy tim"], bat_bien: 7 }]; }), /sai cấu trúc/);
  assert.match(doc(tx => { tx.co["/phieu_kham/benh_su"] = ["hồi hộp", "ba tuần nay"]; }), /cụm bị cấm "ba tuần"/);
});

test("gioi_han: hợp lệ khi pointer có thật và có cụm; từ chối pointer lạ, danh sách rỗng, cụm rỗng, trùng/lồng với co hoặc bo_qua, hai mục lồng nhau", () => {
  assert.equal(doc(tx => { tx.gioi_han = [{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["suy tim"] }, { path: "/phieu_kham/di_ung/mo_ta", chi_duoc_chua: ["thuốc"] }]; }), "");
  assert.match(doc(tx => { tx.gioi_han = [{ path: "/phieu_kham/khong_co", chi_duoc_chua: ["x"] }]; }), /JSON Pointer "\/phieu_kham\/khong_co" trong dap_an\.trich_xuat\.gioi_han không tồn tại/);
  assert.match(doc(tx => { tx.gioi_han = [{ path: "/phieu_kham/chan_doan", chi_duoc_chua: [] }]; }), /sai cấu trúc/);
  assert.match(doc(tx => { tx.gioi_han = [{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["   "] }]; }), /cụm "chi_duoc_chua" rỗng/);
  // Cùng path, path cha hoặc path con với co / bo_qua đều bị từ chối.
  assert.match(doc(tx => { tx.co["/phieu_kham/di_ung/trang_thai"] = "khong"; tx.gioi_han = [{ path: "/phieu_kham/di_ung/trang_thai", chi_duoc_chua: ["khong"] }]; }), /mâu thuẫn, "\/phieu_kham\/di_ung\/trang_thai" có trong "gioi_han" nhưng "co"/);
  assert.match(doc(tx => { tx.co["/phieu_kham/di_ung/trang_thai"] = "khong"; tx.gioi_han = [{ path: "/phieu_kham/di_ung", chi_duoc_chua: ["thuốc"] }]; }), /"gioi_han" nhưng "co" có "\/phieu_kham\/di_ung\/trang_thai"/);
  assert.match(doc(tx => { tx.co["/phieu_kham/di_ung"] = ["x"]; tx.gioi_han = [{ path: "/phieu_kham/di_ung/mo_ta", chi_duoc_chua: ["thuốc"] }]; }), /"gioi_han" nhưng "co"|là ô cấu trúc/);
  assert.match(doc(tx => { tx.bo_qua = ["/phieu_kham/chan_doan"]; tx.gioi_han = [{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["suy tim"] }]; }), /"gioi_han" nhưng "bo_qua" có "\/phieu_kham\/chan_doan"/);
  assert.match(doc(tx => { tx.gioi_han = [{ path: "/phieu_kham/di_ung", chi_duoc_chua: ["a"] }, { path: "/phieu_kham/di_ung/mo_ta", chi_duoc_chua: ["b"] }]; }), /hai mục trùng hoặc lồng nhau/);
});
