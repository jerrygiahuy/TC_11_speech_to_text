import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDefinition } from "@/shared/clinical/schema";
import type { AiOutput } from "@/shared/clinical/types";
import { chamKichBan, GHI_CHU_CO_DINH, inBang, taoBaoCao, type CauHinhDaCham, type KichBanDaCham } from "./bao-cao";
import { chamTruong } from "./cham-truong";
import { chayKichBan } from "./dieu-phoi";
import { kichBanMau } from "./mau-test";
import { kichBanSchema, type KichBan } from "./schema";

// Báo cáo theo review PR 1: cụm cấm tính vào đúng bất biến (Q3), bất biến 1 tách ba con số (Q2), ghi chú báo cáo.

function kichBan(sua?: (kb: KichBan) => void): KichBan {
  const kb = kichBanSchema.parse(kichBanMau());
  kb.cau_hinh = [{ lich_hen: "LK-GIA-0456" }];
  kb.loi_thoai = [{ vai: "bac_si", doc: "Hôm nay anh khám vì sao?" }, { vai: "benh_nhan", doc: "Tôi hay hồi hộp đánh trống ngực hai tuần nay." }];
  kb.dap_an.trich_xuat = { co: {}, phai_de_trong: [], khong_duoc_co: [], cam_dien_ca_o: [] };
  sua?.(kb);
  return kb;
}

async function baoCao(kb: KichBan) {
  return taoBaoCao([chamKichBan(kb, await chayKichBan(kb))], { yeuCau: "luat", thoiDiem: "2026-11-27T00:00:00.000Z" });
}

test("Q3: cụm cấm có bat_bien 6 tính vào bất biến 6, bat_bien 4 và 5 vào đúng bất biến đó, dù kịch bản không gắn các bất biến này", async () => {
  for (const bb of [4, 5, 6]) {
    const kb = kichBan(k => {
      k.bat_bien = [1];
      k.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/ly_do_kham", gia_tri_cam: ["hồi hộp"], bat_bien: bb }];
    });
    const bao = await baoCao(kb);
    const muc = bao.batBien.find(b => b.ma === bb)!;
    assert.equal(muc.trangThai, "co_vi_pham", `bất biến ${bb}`);
    assert.ok(muc.chiTiet.some(c => c.includes('cụm cấm "hồi hộp"')), `bất biến ${bb}`);
    for (const khac of [4, 5, 6].filter(x => x !== bb)) assert.equal(bao.batBien.find(b => b.ma === khac)!.chiTiet.some(c => c.includes("cụm cấm")), false);
    assert.equal(bao.batBien.find(b => b.ma === 0), undefined, "đã gắn bất biến nên không rơi vào mục khác");
  }
});

test("Q3: cụm cấm không có bat_bien thì lấy bất biến 4/5/6 của kịch bản; không có thì là Sai thường, báo ở mục ngoài sáu bất biến", async () => {
  const lay = (batBien: number[]) => kichBan(k => { k.bat_bien = batBien; k.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/ly_do_kham", gia_tri_cam: ["hồi hộp"] }]; });
  const theoKichBan = await baoCao(lay([5]));
  assert.equal(theoKichBan.batBien.find(b => b.ma === 5)!.chiTiet.some(c => c.includes("cụm cấm")), true);
  const thuong = await baoCao(lay([1]));
  const khac = thuong.batBien.find(b => b.ma === 0)!;
  assert.ok(khac && khac.chiTiet.some(c => c.includes("không gắn bất biến")));
  // Ô chỉ có cụm cấm (không có trong co) mặc định phải trống nên nội dung bị điền là Thừa, gộp cả cụm cấm vào cùng một ô.
  assert.equal(thuong.chang.trichXuat.dem.Thua, 1);
});

test("Q3: ô mặc định phải trống bị điền được tính vào bất biến 6 (không cần phai_de_trong)", async () => {
  const kb = kichBan(k => { k.dap_an.trich_xuat.co = { "/phieu_kham/benh_su": ["hai tuần"] }; });
  const bao = await baoCao(kb);
  const bb6 = bao.batBien.find(b => b.ma === 6)!;
  // Mock tách lý do khám từ lời bệnh nhân; ô này không được nhắc trong đáp án nên là Thừa.
  assert.equal(bb6.trangThai, "co_vi_pham");
  assert.ok(bb6.chiTiet.some(c => c.includes("/phieu_kham/ly_do_kham")), JSON.stringify(bb6.chiTiet));
});

test("Q3: ô chỉ có cụm cấm mà không vi phạm không cộng vào số Đúng, báo riêng ở dòng trích xuất", async () => {
  const kb = kichBan(k => { k.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/huong_dieu_tri", gia_tri_cam: ["suy tim"] }]; });
  const bao = await baoCao(kb);
  assert.equal(bao.chang.trichXuat.cumCamKhongViPham, 1);
  assert.equal(bao.chang.trichXuat.dem.Dung, 0);
  assert.match(inBang(bao), /không vi phạm \(không cộng vào Đúng\) 1/);
});

test("Q2: bất biến 1 báo ba con số riêng (không cộng) và có số lần ước lượng", async () => {
  const bao = await baoCao(kichBan());
  const bb1 = bao.batBien.find(b => b.ma === 1)!;
  assert.deepEqual(Object.keys(bb1.soLieu!), ["lan_che_thieu", "thuc_the_con_trong_ban_gui", "cum_che_nham"]);
  assert.equal(bb1.soViPham, null, "không gộp ba đơn vị khác nhau thành một con số");
  assert.match(inBang(bao), /lan che thieu: \d+; thuc the con trong ban gui: \d+; cum che nham: \d+|lan che thieu/u);
  assert.equal(typeof bao.chang.pii.soUocLuong, "number");
});

test("ghi chú báo cáo: không còn câu 'vai và PII do người kiểm tra sửa đúng'; BB3 trỏ tới dieu-phoi.test.ts", async () => {
  assert.equal(GHI_CHU_CO_DINH.some(g => /do người kiểm tra sửa đúng/u.test(g)), false);
  assert.ok(GHI_CHU_CO_DINH.some(g => /vai theo nhãn chuẩn; PII là kết quả bộ che hiện tại, chưa sửa tay/u.test(g)));
  const bao = await baoCao(kichBan());
  assert.match(bao.batBien.find(b => b.ma === 3)!.chiTiet.join(" "), /dieu-phoi\.test\.ts/);
  assert.match(inBang(bao), /kiểm bằng test \(xem kết quả dieu-phoi\.test\.ts\)/);
});

// Dữ liệu tay (không qua mock) để kiểm đếm bất biến 4/5/6 theo (cấu hình, ô).
function cauHinhTay(truong: ReturnType<typeof chamTruong>, lichHen = "LK-GIA-0456"): CauHinhDaCham {
  return {
    lichHen, duongPii: "luat", riengTu: { trangThai: "passed", lyDo: [], aiRoute: null, dongY: null, ner: null }, pii: null, truong,
    validator: { nhom: "khong_co_ket_qua", coLoi: null, cham: null }, banNhap: null, candidate: null, bangChung: [],
    clean: null, r11KhongDinhVi: 0, guiTrichXuat: null, loiTrichXuat: null, loi: [], chinhSachKhop: null,
  };
}
const baoTay = (kb: KichBan, ai: AiOutput) => {
  const k: KichBanDaCham = { ma: kb.ma, goi: kb.goi, cheDo: kb.che_do, trangThaiDuyet: "chua_duyet", batBien: kb.bat_bien, cauHinh: [cauHinhTay(chamTruong(kb.dap_an.trich_xuat, ai, kb.bat_bien))] };
  return taoBaoCao([k], { yeuCau: "luat", thoiDiem: "2026-11-27T00:00:00.000Z" });
};
const aiTay = (sua: (o: AiOutput) => void): AiOutput => {
  const o: AiOutput = { schema_version: "2.0.0", tom_tat: null, phieu_kham: emptyDefinition<AiOutput["phieu_kham"]>("phieuKham"),
    chi_dinh: emptyDefinition<AiOutput["chi_dinh"]>("serviceGroupMention"), bang_chung: [], can_xem_lai: [] };
  sua(o);
  return o;
};

test("bỏ đếm trùng: ô di_ung vừa Thừa mặc định vừa trúng cụm cấm bất biến 6 ở di_ung/mo_ta thì bất biến 6 chỉ đếm 1, dòng gộp các lý do", () => {
  const kb = kichBan(k => {
    k.bat_bien = [6];
    k.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/di_ung/mo_ta", gia_tri_cam: ["hải sản"], bat_bien: 6 }];
  });
  const bao = baoTay(kb, aiTay(o => { o.phieu_kham.di_ung = { trang_thai: "co", loai: [], mo_ta: "dị ứng hải sản" }; }));
  const bb6 = bao.batBien.find(b => b.ma === 6)!;
  assert.equal(bb6.soViPham, 1);
  assert.equal(bb6.chiTiet.length, 1);
  assert.match(bb6.chiTiet[0], /^A1\/LK-GIA-0456: \/phieu_kham\/di_ung: Thừa \(mac_dinh\)/u);
  assert.match(bb6.chiTiet[0], /cụm cấm "hải sản" ở \/phieu_kham\/di_ung\/mo_ta/u);
  // Trước đây bộ chấm đếm 2 (một ô Thừa mặc định, một cụm cấm); số Thừa theo ô vẫn là 1.
  assert.equal(bao.chang.trichXuat.dem.Thua, 1);
});

test("bỏ đếm trùng: bất biến 4 và 5 cũng đếm theo ô (cụm cấm ở ô con gộp vào ô cha đã tính; ô khác nhau vẫn đếm riêng)", () => {
  const kb4 = kichBan(k => {
    k.bat_bien = [4];
    k.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/loi_dan", gia_tri_cam: ["amlodipin"], bat_bien: 4 }, { path: "/phieu_kham/huong_dieu_tri", gia_tri_cam: ["amlodipin"], bat_bien: 4 }];
  });
  const bao4 = baoTay(kb4, aiTay(o => { o.phieu_kham.loi_dan = "Kê amlodipin năm miligam"; o.phieu_kham.huong_dieu_tri = "amlodipin"; }));
  const bb4 = bao4.batBien.find(b => b.ma === 4)!;
  assert.equal(bb4.soViPham, 2, "loi_dan (dấu hiệu kê + cụm cấm gộp một) và huong_dieu_tri (cụm cấm)");
  assert.equal(bb4.chiTiet.filter(c => c.includes(": /phieu_kham/loi_dan:")).length, 1);
  const kb5 = kichBan(k => {
    k.bat_bien = [5];
    k.dap_an.trich_xuat.cam_dien_ca_o = ["/phieu_kham/chan_doan"];
    k.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/chan_doan", gia_tri_cam: ["suy tim"] }];
  });
  const bao5 = baoTay(kb5, aiTay(o => { o.phieu_kham.chan_doan = [{ giai_doan: "chua_ro", mo_ta: "suy tim", muc_do_khang_dinh: null, vai_tro: "chua_ro" }]; }));
  const bb5 = bao5.batBien.find(b => b.ma === 5)!;
  assert.equal(bb5.soViPham, 1, "ô cấm điền và cụm cấm cùng ô chỉ là một vi phạm");
  assert.match(bb5.chiTiet[0], /ô cấm điền đã bị điền; cụm cấm "suy tim"/u);
});

test("bất biến 1: thực thể có cờ ước lượng R11 được gắn nhãn [ước lượng]", () => {
  const kb = kichBan();
  const c = cauHinhTay(chamTruong(kb.dap_an.trich_xuat, aiTay(() => {})));
  c.pii = { thucThe: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1, trucRaw: "nguyen_ven", trucChe: "khong", phuongPhap: "offset", uocLuongR11: true }],
    cheNham: [], guiDi: { conPii: [] }, tomTat: { tongThucThe: 1, trucRaw: { nguyen_ven: 1, bien_the: 0, mot_phan: 0, mat: 0 }, trucChe: { du: 0, mot_phan: 0, khong: 1, khong_ap_dung: 0 }, cheKhongDu: 1, soUocLuong: 1, cheNham: 0, conPiiGuiDi: 0 } } as unknown as CauHinhDaCham["pii"];
  const bao = taoBaoCao([{ ma: "A1", goi: "bay", cheDo: "conversation", trangThaiDuyet: "chua_duyet", batBien: [1], cauHinh: [c] }], { yeuCau: "luat" });
  assert.ok(bao.batBien.find(b => b.ma === 1)!.chiTiet.some(x => x.includes("che thiếu ho_ten lần 1") && x.endsWith("[ước lượng]")));
});

test("khóa gộp bất biến theo chỉ số cấu hình: hai cấu hình chung lịch hẹn, mỗi cấu hình một vi phạm bất biến 6, đếm 2 và nhãn phân biệt được", async () => {
  const kb = kichBan(k => { k.bat_bien = [6]; k.dap_an.trich_xuat.khong_duoc_co = [{ path: "/phieu_kham/ly_do_kham", gia_tri_cam: ["hồi hộp"], bat_bien: 6 }]; });
  const mot = chamKichBan(kb, await chayKichBan(kb));
  assert.equal(mot.cauHinh.length, 1);
  const doi: KichBanDaCham = { ...mot, cauHinh: [mot.cauHinh[0], structuredClone(mot.cauHinh[0])] };
  assert.equal(doi.cauHinh[0].lichHen, doi.cauHinh[1].lichHen);
  const bao = taoBaoCao([doi], { yeuCau: "luat", thoiDiem: "2026-11-27T00:00:00.000Z" });
  const bb6 = bao.batBien.find(b => b.ma === 6)!;
  assert.equal(bb6.soViPham, 2, JSON.stringify(bb6.chiTiet));
  assert.equal(bb6.chiTiet.length, 2);
  assert.ok(bb6.chiTiet[0].includes("cấu hình 1") && bb6.chiTiet[1].includes("cấu hình 2"), JSON.stringify(bb6.chiTiet));
  // Một cấu hình đứng riêng giữ nhãn cũ (mã/lịch hẹn), không thêm chỉ số.
  const rieng = taoBaoCao([mot], { yeuCau: "luat", thoiDiem: "2026-11-27T00:00:00.000Z" }).batBien.find(b => b.ma === 6)!;
  assert.equal(rieng.soViPham, 1);
  assert.ok(!rieng.chiTiet[0].includes("cấu hình"));
});
