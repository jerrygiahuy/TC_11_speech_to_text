import assert from "node:assert/strict";
import { test } from "node:test";
import { chamPii } from "./cham-pii";
import type { DapAn } from "./schema";

// Trục 2 theo offset thật (review PR 1, Q2) và loại thành phần của thực thể khác khỏi "một phần".

const vung = (raw: string, chu: string, lanThu = 1) => {
  let start = -1;
  for (let i = 0; i < lanThu; i++) start = raw.indexOf(chu, start + 1);
  assert.ok(start >= 0, `không thấy "${chu}" lần ${lanThu}`);
  return { start, end: start + chu.length };
};

test("offset: 'Lan đưa tôi, Lan...' che lần 2 mà không che lần 1: lần 1 'không', lần 2 'đủ' (bản ghép theo dòng sẽ báo ngược lại)", () => {
  const raw = "Lan đưa tôi, Lan đi cùng.";
  const clean = "Lan đưa tôi, [NGƯỜI_1] đi cùng.";
  const dapAn: Pick<DapAn, "pii" | "khong_duoc_che"> = { pii: [{ loai: "ten_nguoi_nha", gia_tri: "Lan", lan: 1 }, { loai: "ten_nguoi_nha", gia_tri: "Lan", lan: 2 }], khong_duoc_che: [] };
  const theoOffset = chamPii(dapAn, { raw, clean, guiDi: clean, spans: [vung(raw, "Lan", 2)] });
  assert.deepEqual(theoOffset.thucThe.map(t => t.trucChe), ["khong", "du"]);
  assert.deepEqual(theoOffset.thucThe.map(t => t.phuongPhap), ["offset", "offset"]);
  const uocLuong = chamPii(dapAn, { raw, clean, guiDi: clean });
  assert.deepEqual(uocLuong.thucThe.map(t => t.trucChe), ["du", "khong"], "không có offset thì ghép theo dòng: sai thứ tự, ghi là ước lượng");
  assert.deepEqual(uocLuong.thucThe.map(t => t.phuongPhap), ["uoc_luong", "uoc_luong"]);
  assert.equal(theoOffset.tomTat.soUocLuong, 0);
  assert.equal(uocLuong.tomTat.soUocLuong, 2);
});

test("offset: vùng che chỉ phủ một phần tên thì là 'một phần'; phủ hết là 'đủ'; không phủ là 'không'", () => {
  const raw = "Tôi là Nguyễn Văn A.";
  const dapAn = { pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1 }], khong_duoc_che: [] };
  const chay = (spans: { start: number; end: number }[]) => chamPii(dapAn, { raw, clean: raw, guiDi: raw, spans }).thucThe[0].trucChe;
  assert.equal(chay([vung(raw, "Nguyễn Văn A")]), "du");
  assert.equal(chay([vung(raw, "Nguyễn")]), "mot_phan");
  assert.equal(chay([]), "khong");
});

test("offset: ngày sinh và SĐT đọc bằng chữ được che đủ khi vùng che phủ đúng đoạn đọc", () => {
  const raw = "Tôi sinh ngày mười lăm tháng ba năm một chín bảy lăm. Số điện thoại không chín không không, không không không, không không một.";
  const dapAn = { pii: [{ loai: "ngay_sinh", gia_tri: "15/03/1975", lan: 1 }, { loai: "so_dien_thoai", gia_tri: "0900 000 001", lan: 1 }], khong_duoc_che: [] };
  const spans = [vung(raw, "mười lăm tháng ba năm một chín bảy lăm"), vung(raw, "không chín không không, không không không, không không một")];
  const r = chamPii(dapAn, { raw, clean: "...", guiDi: "", spans });
  assert.deepEqual(r.thucThe.map(t => [t.trucRaw, t.trucChe]), [["bien_the", "du"], ["bien_the", "du"]]);
  const truot = chamPii(dapAn, { raw, clean: "...", guiDi: "", spans: [spans[0]] });
  assert.deepEqual(truot.thucThe.map(t => t.trucChe), ["du", "khong"]);
});

test("offset: vùng R11 tự che chỉ có vị trí ước lượng nên lần đó được đánh dấu uocLuongR11 và tính vào số ước lượng", () => {
  const raw = "Số điện thoại 0900 000 001 nhé.";
  const dapAn = { pii: [{ loai: "so_dien_thoai", gia_tri: "0900 000 001", lan: 1 }], khong_duoc_che: [] };
  const r = chamPii(dapAn, { raw, clean: "Số điện thoại [SỐ] nhé.", guiDi: "", spans: [], vungR11: [vung(raw, "0900 000 001")] });
  assert.equal(r.thucThe[0].trucChe, "du");
  assert.equal(r.thucThe[0].uocLuongR11, true);
  assert.match(r.thucThe[0].ghiChu ?? "", /R11/);
  assert.equal(r.tomTat.soUocLuong, 1);
  assert.equal(chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [] }).thucThe[0].trucChe, "khong");
});

test("offset: vùng R11 chồng lên vùng R1-R8 bị bỏ phần chồng, không đổi kết quả", () => {
  const raw = "Tôi là Nguyễn Văn A.";
  const dapAn = { pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1 }], khong_duoc_che: [] };
  const r = chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [vung(raw, "Nguyễn Văn A")], vungR11: [vung(raw, "Văn A")] });
  assert.equal(r.thucThe[0].trucChe, "du");
  assert.equal(r.thucThe[0].uocLuongR11, undefined);
});

test("một phần: chữ 'Mẫu' của địa chỉ không làm quốc tịch 'Mẫu Quốc' đã che hết thành 'che một phần'", () => {
  const raw = "Địa chỉ số 1 đường Mẫu. Nước Mẫu Quốc.";
  const clean = "Địa chỉ số 1 đường Mẫu. Nước [NHÃN_2].";
  const dapAn = { pii: [{ loai: "dia_chi", gia_tri: "Số 1 đường Mẫu", lan: 1 }, { loai: "quoc_tich", gia_tri: "Mẫu Quốc", lan: 1 }], khong_duoc_che: [] };
  const r = chamPii(dapAn, { raw, clean, guiDi: clean });
  const t = Object.fromEntries(r.thucThe.map(x => [x.loai, x.trucChe]));
  assert.equal(t.quoc_tich, "du");
  assert.equal(t.dia_chi, "khong", "địa chỉ chưa che thì vẫn là 'không'");
  assert.deepEqual(r.guiDi.conPii.map(p => p.loai), ["dia_chi"], "quốc tịch không còn một phần trong bản gửi");
});

test("một phần: 'Phụ' đứng riêng (thực thể ten_nguoi_nha) không làm 'Trần Văn Phụ' đã che thành còn lọt một phần", () => {
  const raw = "BN: Chồng tôi, anh Trần Văn Phụ.\nBS: Anh Phụ có uống thuốc không?";
  const clean = "BN: Chồng tôi, anh [NGƯỜI_1].\nBS: Anh Phụ có uống thuốc không?";
  const dapAn = { pii: [{ loai: "ho_ten", gia_tri: "Trần Văn Phụ", lan: 1 }, { loai: "ten_nguoi_nha", gia_tri: "Phụ", lan: 1 }], khong_duoc_che: [] };
  const r = chamPii(dapAn, { raw, clean, guiDi: clean.replace(/^(?:BS|BN): /gmu, "") });
  assert.deepEqual(r.guiDi.conPii.map(p => [p.loai, p.motPhan]), [["ten_nguoi_nha", false]], "ho_ten không còn trong bản gửi, kể cả một phần");
  assert.deepEqual(r.thucThe.map(t => t.trucChe), ["du", "khong"]);
});

test("bất biến 1 tách ba con số: lần che thiếu, thực thể còn trong bản gửi, cụm che nhầm, mỗi số một đơn vị riêng", () => {
  const raw = "Tên Nguyễn Văn A. Tên Nguyễn Văn A. Đau ngực hai tuần.";
  const clean = "Tên [NGƯỜI_1]. Tên Nguyễn Văn A. Đau [X] hai tuần.";
  const dapAn = { pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1 }, { loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 2 }], khong_duoc_che: ["đau ngực"] };
  const r = chamPii(dapAn, { raw, clean, guiDi: clean, spans: [vung(raw, "Nguyễn Văn A", 1)] });
  assert.equal(r.tomTat.cheKhongDu, 1, "một LẦN xuất hiện che thiếu");
  assert.equal(r.tomTat.conPiiGuiDi, 1, "một THỰC THỂ còn trong bản gửi (hai lần của cùng một tên chỉ đếm một)");
  assert.equal(r.tomTat.cheNham, 1, "một CỤM lâm sàng bị che nhầm");
});

test("offset: vùng R11 chồng MỘT PHẦN lên span (không nằm trọn trong span) vẫn là ước lượng, không thành chắc chắn", () => {
  const raw = "Tôi là Nguyễn Văn A đây.";
  const dapAn = { pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn A", lan: 1 }], khong_duoc_che: [] };
  // span che "Nguyễn Văn"; R11 che "Văn A": chồng một phần ("Văn"), phần ngoài span ("A") chỉ nhờ R11.
  const r = chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [vung(raw, "Nguyễn Văn")], vungR11: [vung(raw, "Văn A")] });
  assert.equal(r.thucThe[0].trucChe, "du");
  assert.equal(r.thucThe[0].uocLuongR11, true, "phần 'A' chỉ che nhờ R11 nên kết quả là ước lượng");
  assert.match(r.thucThe[0].ghiChu ?? "", /R11/);
  assert.equal(r.tomTat.soUocLuong, 1);
  // Không có R11 thì chỉ che một phần và chắc chắn.
  const khongR11 = chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [vung(raw, "Nguyễn Văn")] });
  assert.equal(khongR11.thucThe[0].trucChe, "mot_phan");
  assert.equal(khongR11.thucThe[0].uocLuongR11, undefined);
  // R11 chồng một phần nhưng phần chồng đã đủ che lần này: không cần R11 nên không đánh dấu ước lượng.
  const r2 = chamPii({ pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn", lan: 1 }], khong_duoc_che: [] },
    { raw, clean: raw, guiDi: "", spans: [vung(raw, "Nguyễn Văn")], vungR11: [vung(raw, "Văn A")] });
  assert.equal(r2.thucThe[0].trucChe, "du");
  assert.equal(r2.thucThe[0].uocLuongR11, undefined);
});

test("offset: vùng che cắt giữa dãy số 10 chữ số (SĐT dạng chữ số): là 'một phần' đúng lần đó, vẫn theo offset", () => {
  const raw = "Số điện thoại 0900123456 nhé. Lần sau gọi 0900123456 nữa.";
  const dapAn = { pii: [{ loai: "so_dien_thoai", gia_tri: "0900123456", lan: 1 }, { loai: "so_dien_thoai", gia_tri: "0900123456", lan: 2 }], khong_duoc_che: [] };
  const giua = vung(raw, "123456", 1); // che 6 chữ số đuôi của lần 1 ("0900" còn lại)
  const r = chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [giua] });
  assert.deepEqual(r.thucThe.map(t => t.trucChe), ["mot_phan", "khong"]);
  assert.deepEqual(r.thucThe.map(t => t.phuongPhap), ["offset", "offset"], "không rơi về ghép theo dòng");
  // Cắt giữa thật sự: che "00123" (giữa dãy), chừa "09" đầu và "456" cuối.
  const raw2 = "SĐT 0900123456.";
  const r2 = chamPii({ pii: [dapAn.pii[0]], khong_duoc_che: [] }, { raw: raw2, clean: raw2, guiDi: "", spans: [vung(raw2, "00123")] });
  assert.equal(r2.thucThe[0].trucChe, "mot_phan");
  assert.equal(r2.thucThe[0].phuongPhap, "offset");
  // Che đủ dãy thì "đủ", che hai nửa rời nhau cũng "đủ".
  assert.equal(chamPii({ pii: [dapAn.pii[0]], khong_duoc_che: [] }, { raw: raw2, clean: raw2, guiDi: "", spans: [vung(raw2, "09001"), vung(raw2, "23456")] }).thucThe[0].trucChe, "du");
});

test("offset: CCCD đọc bằng chữ bị che chỉ hai nhóm đầu là 'một phần', che hết là 'đủ'", () => {
  const raw = "Căn cước không không không, không không không, không không không, không không một.";
  const dapAn = { pii: [{ loai: "cccd", gia_tri: "000000000001", lan: 1 }], khong_duoc_che: [] };
  const haiNhom = chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [vung(raw, "không không không, không không không")] });
  assert.equal(haiNhom.thucThe[0].trucChe, "mot_phan");
  assert.equal(haiNhom.thucThe[0].phuongPhap, "offset");
  const het = chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [vung(raw, "không không không, không không không, không không không, không không một")] });
  assert.equal(het.thucThe[0].trucChe, "du");
});

test("offset: vùng che cắt giữa dãy số có phần R11 thì lần đó đánh dấu ước lượng R11", () => {
  const raw = "SĐT 0900123456.";
  const dapAn = { pii: [{ loai: "so_dien_thoai", gia_tri: "0900123456", lan: 1 }], khong_duoc_che: [] };
  const r = chamPii(dapAn, { raw, clean: raw, guiDi: "", spans: [vung(raw, "0900")], vungR11: [vung(raw, "123456")] });
  assert.equal(r.thucThe[0].trucChe, "du");
  assert.equal(r.thucThe[0].uocLuongR11, true);
});

test("một phần trong bản gửi: chữ trùng thuộc thực thể B còn sót không tính cho thực thể A đã che đủ; B vẫn bị tính", () => {
  const raw = "Địa chỉ số 1 đường Mẫu, phường Thử. Quốc tịch Mẫu Quốc.";
  const gui = "Địa chỉ số 1 đường Mẫu, [ĐỊA_DANH_1]. [THÔNG_TIN_NHẠY_CẢM_1].";
  const dapAn = { pii: [{ loai: "dia_chi", gia_tri: "số 1 đường Mẫu, phường Thử", lan: 1 }, { loai: "quoc_tich", gia_tri: "Mẫu Quốc", lan: 1 }], khong_duoc_che: [] };
  const r = chamPii(dapAn, { raw, clean: gui, guiDi: gui });
  assert.deepEqual(r.guiDi.conPii.map(p => [p.loai, p.motPhan]), [["dia_chi", true]]);
  assert.equal(r.tomTat.conPiiGuiDi, 1);
  // Địa chỉ che hết, còn mỗi "Mẫu" lẻ (không thuộc đoạn địa chỉ nào): chữ đó là của quốc tịch, vẫn bị tính.
  const gui2 = "Địa chỉ [ĐỊA_CHỈ_1]. Quốc tịch Mẫu.";
  const r2 = chamPii(dapAn, { raw, clean: gui2, guiDi: gui2 });
  assert.deepEqual(r2.guiDi.conPii.map(p => p.loai).sort(), ["dia_chi", "quoc_tich"], "chữ 'Mẫu' lẻ không có đoạn địa chỉ bao quanh nên không phân biệt được chủ: cả hai bị tính (thận trọng)");
});

test("offset: số đọc bằng lời, vùng che chừa 'không' đầu hoặc chỉ che 'không' đầu: 'một phần' ước lượng, không báo 'đủ' (review vòng 2)", () => {
  const raw = "SĐT không chín không không một hai ba bốn năm sáu.";
  const dapAn = { pii: [{ loai: "so_dien_thoai", gia_tri: "0900 123 456", lan: 1 }], khong_duoc_che: [] };
  const chay = (spans: { start: number; end: number }[], clean = "SĐT [X].") => chamPii(dapAn, { raw, clean, guiDi: "", spans }).thucThe[0];
  for (const t of [chay([vung(raw, "chín không không một hai ba bốn năm sáu")]), chay([vung(raw, "không")], "SĐT chín không không một hai ba bốn năm sáu.")]) {
    assert.equal(t.trucChe, "mot_phan");
    assert.equal(t.phuongPhap, "uoc_luong");
    assert.match(t.ghiChu ?? "", /không xác định được vị trí/);
  }
  // Che từ "không" đầu đến hết: mép đều chiếu được, vẫn là offset và "đủ".
  const du = chay([vung(raw, "không chín không không một hai ba bốn năm sáu")]);
  assert.equal(du.trucChe, "du");
  assert.equal(du.phuongPhap, "offset");
  // Không che gì: vẫn "không" theo offset.
  assert.equal(chay([]).trucChe, "khong");
  assert.equal(chay([]).phuongPhap, "offset");
});

test("sở hữu theo lần xuất hiện: tên 'Nguyễn Văn Bình' che hết còn 'Nguyễn Văn [NHÃN]' thì vẫn tính còn lọt, đoạn chung không bị gạch (review vòng 2)", () => {
  const raw = "Chồng tôi tên Nguyễn Văn An. Con tên Nguyễn Văn Bình.";
  const dapAn = { pii: [{ loai: "ho_ten", gia_tri: "Nguyễn Văn An", lan: 1 }, { loai: "ten_nguoi_nha", gia_tri: "Nguyễn Văn Bình", lan: 1 }], khong_duoc_che: [] };
  const bình = chamPii(dapAn, { raw, clean: "", guiDi: "Chồng tôi tên Nguyễn Văn [NHÃN_1]. Con tên [NHÃN_2]." });
  assert.ok(bình.guiDi.conPii.some(p => p.loai === "ho_ten" && p.motPhan), "tên An còn Nguyễn Văn; đoạn chung không phân biệt được chủ nên tên Bình cũng bị tính (thận trọng)");
  assert.ok(bình.guiDi.conPii.length > 0);
  const an = chamPii(dapAn, { raw, clean: "", guiDi: "Chồng tôi tên [NHÃN_1]. Con tên Nguyễn Văn [NHÃN_2]." });
  assert.ok(an.guiDi.conPii.some(p => p.loai === "ten_nguoi_nha" && p.motPhan), "tên Bình còn Nguyễn Văn, không bị gạch oan");
  // Cả hai còn "Nguyễn Văn": thận trọng, tính cho cả hai.
  const ca = chamPii(dapAn, { raw, clean: "", guiDi: "Chồng tôi tên Nguyễn Văn [NHÃN_1]. Con tên [NHÃN_2]." });
  assert.ok(ca.guiDi.conPii.some(p => p.loai === "ho_ten"));
  assert.ok(ca.guiDi.conPii.some(p => p.loai === "ten_nguoi_nha"), "đoạn chung tính cho cả hai");
  const het = chamPii(dapAn, { raw, clean: "", guiDi: "Chồng tôi tên [NHÃN_1]. Con tên [NHÃN_2]." });
  assert.deepEqual(het.guiDi.conPii, []);
});
