import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { ClinicalError } from "./repository";
import { tomTatLoi } from "./tom-tat-loi";

const CAU_CU = "Không lưu hoặc đọc được hồ sơ. Kiểm tra dữ liệu, số lượng, danh mục rồi thử lại.";
const DUONG_DAN = "C:\\x\\data\\clinical\\recording-leases\\a.tmp";

function loiFs() {
  return Object.assign(
    new Error(`EPERM: operation not permitted, rename '${DUONG_DAN}' -> 'C:\\x\\data\\clinical\\recording-leases\\a.json'`),
    { code: "EPERM", syscall: "rename", errno: -4048, path: DUONG_DAN, dest: "C:\\x\\data\\clinical\\recording-leases\\a.json" },
  );
}

async function bat(fn: () => Promise<void> | void): Promise<unknown[][]> {
  const dong = console.error;
  const goi: unknown[][] = [];
  console.error = (...args: unknown[]) => { goi.push(args); };
  try { await fn(); } finally { console.error = dong; }
  return goi;
}

test("lỗi fs EPERM: log có code/syscall/errno, không lộ đường dẫn, vẫn 422 câu cũ", async () => {
  const { clinicalResponse } = await import("./service");
  let response!: Response;
  const goi = await bat(() => { response = clinicalResponse(loiFs()); });
  assert.equal(response.status, 422);
  assert.deepEqual(await response.json(), { error: CAU_CU });
  assert.equal(goi.length, 1);
  const chuoi = JSON.stringify(goi);
  console.log("Ví dụ log:", goi[0][0], JSON.stringify(goi[0][1]));
  assert.match(String(goi[0][0]), /^\[clinical\] /u);
  const t = goi[0][1] as { code: string; syscall: string; errno: number };
  assert.equal(t.code, "EPERM");
  assert.equal(t.syscall, "rename");
  assert.equal(t.errno, -4048);
  for (const cam of ["data\\clinical", "data\\\\clinical", "recording-leases", ".tmp", "C:\\", "C:\\\\", "operation not permitted"]) assert.ok(!chuoi.includes(cam), `không được chứa ${cam}`);
});

test("ClinicalError và ZodError: không log, mã như cũ", async () => {
  const { clinicalResponse } = await import("./service");
  const rs: Response[] = [];
  const goi = await bat(() => {
    rs.push(clinicalResponse(new ClinicalError("abc", 409)));
    rs.push(clinicalResponse(z.string().safeParse(1).error, "recording:heartbeat"));
  });
  assert.equal(goi.length, 0);
  assert.deepEqual(rs.map(r => r.status), [409, 400]);
});

test("có nguCanh thì log có ngu_canh; không có thì không có trường", async () => {
  const { clinicalResponse } = await import("./service");
  const co = await bat(() => { clinicalResponse(loiFs(), "recording:heartbeat"); });
  assert.equal((co[0][1] as { ngu_canh?: string }).ngu_canh, "recording:heartbeat");
  const khong = await bat(() => { clinicalResponse(loiFs()); });
  assert.ok(!("ngu_canh" in (khong[0][1] as object)));
});

test("lỗi không phải Error không làm crash, vẫn 422", async () => {
  const { clinicalResponse } = await import("./service");
  for (const gia of ["chuỗi bí mật", null, undefined, 42, { message: "C:\\data\\clinical" }]) {
    let response!: Response;
    const goi = await bat(() => { response = clinicalResponse(gia); });
    assert.equal(response.status, 422);
    assert.ok(!JSON.stringify(goi).includes("bí mật"));
    assert.ok(!JSON.stringify(goi).includes("data"));
  }
});

// Test "tên hàm từ stack" đã bỏ cùng trường `ham` (không còn đọc stack/message).
test("tomTatLoi: không đọc stack/message; primitive trả typeof", () => {
  let doc = 0;
  const loi = { name: "Error", get stack() { doc++; return "x"; }, get message() { doc++; return "y"; } };
  assert.deepEqual(tomTatLoi(loi), { name: "Error" });
  assert.equal(doc, 0);
  assert.deepEqual(tomTatLoi("x"), { name: "string" });
});

// Các test dưới đây thêm sau review Codex.
const cauHaiLoi = (e: unknown) => e as Error;

test("Codex 1: name/code/syscall và stack giả không làm lọt dữ liệu vào log", async () => {
  const { clinicalResponse } = await import("./service");
  const dauVao: unknown[] = [
    { name: "Nguyen_Van_A", code: "550e8400-e29b-41d4-a716-446655440000", syscall: "sk_live_ABC123" },
    Object.assign(new Error(), { stack: "Error\n    at Nguyen_Van_A.dai_thao_duong (local.ts:1:1)" }),
    new Error("patient info\n    at session_SECRET123 (local.ts:1:1)"),
    Object.assign(new Error("x"), { stack: "Error: x\n    at dai_thao_duong (C:\\x\\node_modules\\a.js:1:1)" }),
  ];
  for (const e of dauVao) {
    const goi = await bat(() => { assert.equal(clinicalResponse(e).status, 422); });
    const chuoi = JSON.stringify(goi);
    for (const cam of ["Nguyen_Van_A", "550e8400", "sk_live", "dai_thao_duong", "session_SECRET123", "patient info"]) assert.ok(!chuoi.includes(cam), `không được chứa ${cam}`);
  }
  assert.deepEqual(tomTatLoi(dauVao[0]), { name: "khac" });
});

test("Codex 2: getter đổi giá trị không lọt vào log (mỗi thuộc tính đọc một lần)", async () => {
  const { clinicalResponse } = await import("./service");
  let n = 0;
  const loi = { get code() { return ++n <= 2 ? "EPERM" : "C:\\data\\clinical\\patient.json: token=SECRET"; } };
  const goi = await bat(() => { clinicalResponse(loi); });
  const chuoi = JSON.stringify(goi);
  for (const cam of ["token=SECRET", "patient.json", "C:\\"]) assert.ok(!chuoi.includes(cam), `không được chứa ${cam}`);
  assert.equal(n, 1);
});

test("Codex 3: getter ném lỗi ở từng thuộc tính: tomTatLoi an toàn, clinicalResponse vẫn 422", async () => {
  const { clinicalResponse } = await import("./service");
  for (const k of ["name", "code", "syscall", "errno"]) {
    const loi = Object.defineProperty({}, k, { get() { throw new Error("getter failed"); }, enumerable: true });
    assert.deepEqual(tomTatLoi(loi), { name: "khong_doc_duoc" }, k);
    let response!: Response;
    await bat(() => { response = clinicalResponse(loi); });
    assert.equal(response.status, 422, k);
    assert.deepEqual(await response.json(), { error: CAU_CU }, k);
  }
});

test("Proxy ném ở mọi thao tác: clinicalResponse không ném do phần log", async () => {
  const { clinicalResponse } = await import("./service");
  const ne = () => { throw new Error("proxy"); };
  // `instanceof z.ZodError` của zod đọc `_zod` qua proxy; với proxy ném ở mọi thao tác thì chính nhánh cũ
  // (giống origin/dev) đã ném trước khi tới phần log, nên ở đây chỉ ném ở các khóa mà tomTatLoi đọc.
  const khoa = new Set(["name", "code", "syscall", "errno"]);
  const proxy = new Proxy({}, { get: (_t, k) => (khoa.has(String(k)) ? ne() : undefined), getPrototypeOf: () => Object.prototype });
  const proxyNem = new Proxy({}, { get: ne, has: ne, ownKeys: ne, getOwnPropertyDescriptor: ne, getPrototypeOf: ne });
  assert.deepEqual(tomTatLoi(proxyNem), { name: "khong_doc_duoc" });
  assert.deepEqual(tomTatLoi(proxy), { name: "khong_doc_duoc" });
  let response!: Response;
  await bat(() => { response = clinicalResponse(proxy); });
  assert.equal(response.status, 422);
});

test("console.error ném lỗi: clinicalResponse vẫn trả 422", async () => {
  const { clinicalResponse } = await import("./service");
  const dong = console.error;
  console.error = () => { throw new Error("log hỏng"); };
  try {
    const response = clinicalResponse(loiFs());
    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), { error: CAU_CU });
  } finally { console.error = dong; }
});

test("lỗi fs thật (ENOENT từ rename/open): có code/syscall/errno, không lộ đường dẫn tạm", async () => {
  const { clinicalResponse } = await import("./service");
  const goc = fs.mkdtempSync(path.join(os.tmpdir(), "tom-tat-loi-"));
  const tuDau = path.join(goc, "khong-ton-tai.tmp");
  const loi: Record<string, unknown> = {};
  try {
    try { fs.renameSync(tuDau, path.join(goc, "dich.json")); } catch (e) { loi.rename = e; }
    try { fs.openSync(tuDau, "r"); } catch (e) { loi.open = e; }
  } finally { fs.rmSync(goc, { recursive: true, force: true }); }
  for (const syscall of ["rename", "open"]) {
    const t = tomTatLoi(cauHaiLoi(loi[syscall]));
    assert.equal(t.code, "ENOENT");
    assert.equal(t.syscall, syscall);
    assert.equal(typeof t.errno, "number");
    const goi = await bat(() => { clinicalResponse(loi[syscall], "recording:heartbeat"); });
    console.log("Log thật:", goi[0][0], JSON.stringify(goi[0][1]));
    assert.deepEqual(Object.keys(goi[0][1] as object).sort(), ["code", "errno", "name", "ngu_canh", "syscall"]);
    const chuoi = JSON.stringify(goi);
    assert.ok(!chuoi.includes("tom-tat-loi-") && !chuoi.includes("khong-ton-tai") && !chuoi.includes("dich.json") && !chuoi.includes("Temp"));
  }
  // EPERM thật khi rename đè lên thư mục chỉ ổn định trên Windows (Linux/macOS trả EISDIR/ENOTEMPTY), nên không đưa vào test.
});

test("Codex vòng 2: stack/prototype/code giả không lọt vào log; code lạ ra E_khac/ERR_khac", async () => {
  const { clinicalResponse } = await import("./service");
  const viTri = ["https://outside.invalid/src/a.ts", "C:/repo/src/server/a.ts", "node:fs/anything", "C:/repo/.next/server/chunks/a.js", ".next/server/chunks/a.js"];
  const dauVao: unknown[] = viTri.map(v => ({ name: "Error", message: "x", stack: `Error: x\n    at Nguyen_Van_A.token_SECRET123 (${v}:1:1)` }));
  dauVao.push(Object.create({ name: "Error", stack: "Error: x\n    at Nguyen_Van_A.token_SECRET123 (C:/repo/src/a.ts:1:1)", code: "ESECRET123" }));
  dauVao.push({ code: "ERR_NGUYEN_VAN_A_SESSION_SECRET123" }, { code: "ESECRET123" });
  const khoaChoPhep = ["name", "code", "syscall", "errno", "ngu_canh"];
  const code: unknown[] = [];
  for (const e of dauVao) {
    let response!: Response;
    const goi = await bat(() => { response = clinicalResponse(e, "recording:heartbeat"); });
    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), { error: CAU_CU });
    const chuoi = JSON.stringify(goi);
    for (const cam of ["Nguyen", "NGUYEN", "SECRET", "token", "outside", "repo", "patient"]) assert.ok(!chuoi.includes(cam), `không được chứa ${cam}`);
    const ct = goi[0][1] as Record<string, unknown>;
    for (const k of Object.keys(ct)) assert.ok(khoaChoPhep.includes(k), `khóa lạ ${k}`);
    code.push(ct.code);
  }
  assert.deepEqual(code.slice(5), ["E_khac", "ERR_khac", "E_khac"]);
  assert.deepEqual(tomTatLoi({ code: "lowercase" }), { name: "khac" });
});
