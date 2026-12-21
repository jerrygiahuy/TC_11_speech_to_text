import assert from "node:assert/strict";
import { test } from "node:test";
import { chamKichBan, inBang, taoBaoCao, TIEU_DE_BAO_CAO } from "./bao-cao";
import { chayKichBan } from "./dieu-phoi";
import { kichBanMau } from "./mau-test";
import { kichBanSchema, type KichBan } from "./schema";

function kichBan(sua?: (kb: KichBan) => void): KichBan {
  const kb = kichBanSchema.parse(kichBanMau());
  kb.cau_hinh = [{ lich_hen: "LK-GIA-0456" }];
  sua?.(kb);
  return kb;
}

test("báo cáo: đầu báo cáo ghi benchmark riêng, ba giới hạn, đường PII, 'lần đầu chỉ lấy mốc' và 0 lỗi không chứng minh an toàn", async () => {
  const kb = kichBan();
  const bao = taoBaoCao([chamKichBan(kb, await chayKichBan(kb))], { yeuCau: "luat", thoiDiem: "2026-11-27T00:00:00.000Z" });
  const chu = inBang(bao);
  assert.ok(chu.startsWith(TIEU_DE_BAO_CAO));
  for (const mau of [/Giới hạn 1: chưa kiểm đường gửi LLM/, /Giới hạn 2: không khẳng định phiếu cuối đúng/, /Giới hạn 3: WER không tính bước suaChu/,
    /Đường PII: luat/, /Lần đầu chỉ lấy mốc/, /0 lỗi trên bộ thử không chứng minh an toàn/]) assert.match(chu, mau);
  assert.deepEqual(bao.batBien.map(b => b.ma).filter(Boolean), [1, 2, 3, 4, 5, 6]);
  assert.equal(bao.batBien[2].trangThai, "kiem_bang_test");
  assert.equal(bao.batBien[1].soCauHinhDaKiem, 1);
  JSON.parse(JSON.stringify(bao));
});

test("báo cáo: kịch bản chưa duyệt và lệch hash được đánh dấu rõ", async () => {
  const chuaDuyet = kichBan();
  const lech = kichBan(k => { k.ma = "A1"; k.duyet_dap_an = { ma_nguoi_duyet: "BS-GIA-01", ngay: "2026-01-10", sha256: "0".repeat(64) }; });
  const bao = taoBaoCao([chamKichBan(chuaDuyet, await chayKichBan(chuaDuyet)), chamKichBan(lech, await chayKichBan(lech))], { yeuCau: "luat" });
  assert.deepEqual(bao.kichBan.map(k => k.trangThaiDuyet), ["chua_duyet", "lech_hash"]);
  assert.equal(bao.canhBao.length, 2);
  const chu = inBang(bao);
  assert.match(chu, /CHƯA DUYỆT/);
  assert.match(chu, /LỆCH HASH/);
});

test("báo cáo: cấu hình lỗi không làm sập báo cáo, được ghi là không chấm được", async () => {
  const kb = kichBan(k => { k.cau_hinh = [{ lich_hen: "KHONG-CO-MA" }]; });
  const bao = taoBaoCao([chamKichBan(kb, await chayKichBan(kb))], { yeuCau: "luat" });
  assert.equal(bao.chang.pii.khongCham, 1);
  assert.equal(bao.batBien[0].trangThai, "khong_co_du_lieu");
  assert.match(inBang(bao), /Lỗi từng bước/);
});

test("báo cáo: ô phải trống mà bị điền được báo ở bất biến 6 và ô cấm điền ở bất biến 5", async () => {
  const kb = kichBan(k => {
    k.bat_bien = [5];
    // Mock tách lý do khám và bệnh sử từ lời bệnh nhân, nên đặt hai ô này là "phải để trống" để buộc có Thừa.
    k.dap_an.trich_xuat.co = {};
    k.dap_an.trich_xuat.khong_duoc_co = [];
    k.dap_an.trich_xuat.phai_de_trong = ["/phieu_kham/ly_do_kham"];
    k.loi_thoai = [{ vai: "bac_si", doc: "Hôm nay anh khám vì sao?" }, { vai: "benh_nhan", doc: "Tôi hay hồi hộp đánh trống ngực hai tuần nay." }];
  });
  const bao = taoBaoCao([chamKichBan(kb, await chayKichBan(kb))], { yeuCau: "luat" });
  const bb6 = bao.batBien.find(b => b.ma === 6)!;
  assert.equal(bb6.trangThai, "co_vi_pham");
  assert.ok((bb6.soViPham ?? 0) >= 1);
  assert.equal(bb6.soViPham, bb6.chiTiet.length, "mỗi ô một dòng, số vi phạm = số dòng");
  assert.equal(bb6.chiTiet.filter(c => c.includes(": /phieu_kham/ly_do_kham:")).length, 1, "ly_do_kham chỉ tính một lần");
  assert.equal(bao.batBien.find(b => b.ma === 5)!.soCauHinhDaKiem, 1);
});

test("báo cáo: bất biến 5 đếm đúng danh sách vi phạm (ô cấm điền bị điền) và số vi phạm, không chỉ số cấu hình", async () => {
  const kb = kichBan(k => {
    k.bat_bien = [5];
    k.dap_an.trich_xuat.co = {};
    k.dap_an.trich_xuat.khong_duoc_co = [];
    k.dap_an.trich_xuat.phai_de_trong = [];
    k.dap_an.trich_xuat.cam_dien_ca_o = ["/phieu_kham/ly_do_kham"];
    k.loi_thoai = [{ vai: "bac_si", doc: "Hôm nay anh khám vì sao?" }, { vai: "benh_nhan", doc: "Tôi hay hồi hộp đánh trống ngực hai tuần nay." }];
  });
  const bao = taoBaoCao([chamKichBan(kb, await chayKichBan(kb))], { yeuCau: "luat" });
  const bb5 = bao.batBien.find(b => b.ma === 5)!;
  assert.equal(bb5.trangThai, "co_vi_pham");
  assert.equal(bb5.soViPham, 1);
  assert.deepEqual(bb5.chiTiet, ["A1/LK-GIA-0456: /phieu_kham/ly_do_kham: ô cấm điền đã bị điền"]);
  assert.equal(bb5.soCauHinhDaKiem, 1);
  // Ô cấm điền không đếm sang bất biến 6 (chỉ ô Thừa mặc định/phai_de_trong/gioi_han).
  assert.equal(bao.batBien.find(b => b.ma === 6)!.chiTiet.some(c => c.includes(": /phieu_kham/ly_do_kham:")), false);
});

test("báo cáo: JSON giữ đủ bản nháp, candidate và bằng chứng, giá trị dài không bị cắt; terminal cắt dòng dài", async () => {
  const kb = kichBan(k => { k.dap_an.trich_xuat.phai_de_trong = ["/phieu_kham/ly_do_kham"]; k.dap_an.trich_xuat.co = {}; k.dap_an.trich_xuat.khong_duoc_co = []; k.dap_an.trich_xuat.cam_dien_ca_o = []; });
  kb.loi_thoai = [{ vai: "bac_si", doc: "Hôm nay anh khám vì sao?" }, { vai: "benh_nhan", doc: `Tôi hay hồi hộp ${"đánh trống ngực ".repeat(30)}hai tuần nay.` }];
  const bao = taoBaoCao([chamKichBan(kb, await chayKichBan(kb))], { yeuCau: "luat" });
  const json = JSON.parse(JSON.stringify(bao)) as typeof bao;
  const c = json.kichBan[0].cauHinh[0];
  assert.ok(c.banNhap && c.banNhap.phieu_kham, "có bản nháp");
  assert.ok(c.candidate, "có candidate");
  assert.deepEqual(c.bangChung, c.banNhap!.bang_chung);
  const o = c.truong!.o.find(x => x.path === "/phieu_kham/ly_do_kham")!;
  assert.ok(o.giaTri.length > 120 && !o.giaTri.endsWith("..."), "giá trị trong JSON không bị cắt");
  const dong = inBang(bao).split("\n").filter(l => l.includes("/phieu_kham/ly_do_kham"));
  assert.ok(dong.length > 0 && dong.every(l => l.length <= 210), "terminal cắt dòng dài");
});
