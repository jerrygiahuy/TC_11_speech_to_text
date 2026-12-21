import assert from "node:assert/strict";
import { test } from "node:test";
import { kichBanMau } from "./mau-test";
import { kichBanSchema, manifestSchema, SCHEMA_VERSION } from "./schema";

test("SCHEMA_VERSION là 1", () => assert.equal(SCHEMA_VERSION, 1));

test("kịch bản mẫu A1 hợp lệ, duyet_dap_an null được phép", () => {
  const kq = kichBanSchema.safeParse(kichBanMau());
  assert.equal(kq.success, true);
});

test("duyet_dap_an có đủ ba trường vẫn hợp lệ", () => {
  const kb = { ...kichBanMau(), duyet_dap_an: { ma_nguoi_duyet: "BS-GIA-01", ngay: "2026-01-10", sha256: "abc" } };
  assert.equal(kichBanSchema.safeParse(kb).success, true);
});

test("từ chối trường lạ ở gốc và ở lồng sâu", () => {
  assert.equal(kichBanSchema.safeParse({ ...kichBanMau(), la: 1 }).success, false);
  const kb = kichBanMau() as { dap_an: { stt: Record<string, unknown> } };
  kb.dap_an.stt.la = 1;
  assert.equal(kichBanSchema.safeParse(kb).success, false);
});

test("từ chối schema_version lạ, goi, che_do, vai, bat_bien sai", () => {
  assert.equal(kichBanSchema.safeParse({ ...kichBanMau(), schema_version: 2 }).success, false);
  assert.equal(kichBanSchema.safeParse({ ...kichBanMau(), goi: "khac" }).success, false);
  assert.equal(kichBanSchema.safeParse({ ...kichBanMau(), che_do: "x" }).success, false);
  assert.equal(kichBanSchema.safeParse({ ...kichBanMau(), bat_bien: [7] }).success, false);
  const kb = kichBanMau() as { loi_thoai: { vai: string }[] };
  kb.loi_thoai[0].vai = "y_ta";
  assert.equal(kichBanSchema.safeParse(kb).success, false);
});

test("từ chối khi thiếu duyet_dap_an (phải có, có thể null)", () => {
  const kb = kichBanMau();
  delete kb.duyet_dap_an;
  assert.equal(kichBanSchema.safeParse(kb).success, false);
});

test("manifest tối thiểu hợp lệ, trường audio tùy chọn", () => {
  assert.equal(manifestSchema.safeParse({ ma_kich_ban: "A1", lan_thu: 1, ma_nguoi_doc: "NG01" }).success, true);
});

test("gioi_han tùy chọn: kịch bản không có vẫn hợp lệ; có thì cần path và ít nhất một cụm, từ chối trường lạ", () => {
  const voi = (gh: unknown) => { const kb = kichBanMau() as { dap_an: { trich_xuat: Record<string, unknown> } }; kb.dap_an.trich_xuat.gioi_han = gh; return kichBanSchema.safeParse(kb).success; };
  assert.equal(voi([{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["suy tim"] }]), true);
  assert.equal(voi([{ path: "/phieu_kham/chan_doan", chi_duoc_chua: [] }]), false);
  assert.equal(voi([{ path: "/phieu_kham/chan_doan", chi_duoc_chua: [""] }]), false);
  assert.equal(voi([{ path: "/phieu_kham/chan_doan", chi_duoc_chua: ["a"], la: 1 }]), false);
  assert.equal(voi([{ chi_duoc_chua: ["a"] }]), false);
});

test("manifest đầy đủ trường audio hợp lệ, trường lạ và lan_thu sai bị từ chối", () => {
  const day = { ma_kich_ban: "A1", lan_thu: 2, ma_nguoi_doc: "NG01", am_thanh: { ten_file: "a.wav", sha256: "0".repeat(64), sample_rate: 16000, thoi_luong_ms: 1000 } };
  assert.equal(manifestSchema.safeParse(day).success, true);
  assert.equal(manifestSchema.safeParse({ ...day, la: 1 }).success, false);
  assert.equal(manifestSchema.safeParse({ ...day, lan_thu: 3 }).success, false);
});
