import assert from "node:assert/strict";
import { test } from "node:test";
import { chuanHoaSo } from "./chuan-hoa-so";

// Mỗi assert là một ca của review (Q1), với giá trị mong đợi viết rõ.

test("'năm' là chữ khi theo sau là nay/ngoái/tuổi hoặc đứng trước một số", () => {
  assert.equal(chuanHoaSo("ba năm nay"), "3 năm nay");
  assert.equal(chuanHoaSo("mười năm nay"), "10 năm nay");
  assert.equal(chuanHoaSo("10 năm nay"), "10 năm nay");
  assert.equal(chuanHoaSo("năm 2020"), "năm 2020");
  assert.equal(chuanHoaSo("tháng ba năm ngoái"), "tháng 3 năm ngoái");
  assert.equal(chuanHoaSo("năm 50 tuổi"), "năm 50 tuổi");
});

test("'năm' vẫn là số 5 khi là chữ số thật", () => {
  assert.equal(chuanHoaSo("năm mươi tuổi"), "50 tuổi");
  assert.equal(chuanHoaSo("amlodipin năm miligam mỗi sáng"), "amlodipin 5 mg mỗi sáng");
  assert.equal(chuanHoaSo("năm không chín không không không không một"), "50900001", "đầu một dãy số điện thoại đọc từng chữ số");
});

test("dãy chữ số đọc từng chữ: lăm = 5, mốt = 1", () => {
  assert.equal(chuanHoaSo("một chín bảy lăm"), "1975");
  assert.equal(chuanHoaSo("không chín không mốt"), "0901");
});

test("ngày sinh đọc bằng chữ thành dd/mm/yyyy, kể cả năm cuối là 'lăm' hoặc 'năm'", () => {
  assert.equal(chuanHoaSo("mười lăm tháng ba năm một chín bảy lăm"), "15/03/1975");
  assert.equal(chuanHoaSo("sinh ngày mười lăm tháng ba năm một chín bảy năm"), "sinh ngày 15/03/1975");
  assert.equal(chuanHoaSo("15/3/1975"), "15/03/1975");
});

test("'phẩy' thành dấu thập phân", () => {
  assert.equal(chuanHoaSo("bốn phẩy hai"), "4.2");
  assert.equal(chuanHoaSo("bisoprolol 2,5 mg"), "bisoprolol 2.5 mg");
});

test("'trên' giữa hai số thành '/' và đơn vị đọc bằng chữ thành ký hiệu", () => {
  assert.equal(chuanHoaSo("một trăm bốn mươi trên chín mươi"), "140/90");
  assert.equal(chuanHoaSo("một trăm bốn mươi trên chín mươi milimét thủy ngân"), "140/90 mmhg");
  assert.equal(chuanHoaSo("huyết áp 140/90 mmHg"), "huyết áp 140/90 mmhg");
  assert.equal(chuanHoaSo("năm mươi phần trăm"), "50%");
  assert.equal(chuanHoaSo("hai phẩy năm miligam"), "2.5 mg");
});

test("số ghép không gộp qua dấu câu: 'một trăm bốn mươi, chín mươi' là hai số, không phải 230", () => {
  assert.equal(chuanHoaSo("một trăm bốn mươi, chín mươi"), "140 90");
});

test("phủ định 'không' đứng một mình không bị nuốt thành số 0 khi liền sau là câu khác", () => {
  assert.equal(chuanHoaSo("Dạ không. Ba ngày nay"), "dạ không 3 ngày nay");
  assert.equal(chuanHoaSo("không đau ngực"), "không đau ngực");
});

test("'hai ba ngày' là khoảng ước lượng 2-3 ngày, không phải 23 ngày", () => {
  assert.equal(chuanHoaSo("hai ba ngày"), "2-3 ngày");
});

test("số điện thoại đọc từng nhóm qua dấu phẩy vẫn nối lại; số ghép đọc đúng", () => {
  assert.equal(chuanHoaSo("không chín không không, không không không, không không một"), "0900000001");
  assert.equal(chuanHoaSo("0900 000 001"), "0900000001");
  assert.equal(chuanHoaSo("hai mươi mốt tuổi"), "21 tuổi");
  assert.equal(chuanHoaSo("một trăm linh năm"), "105");
});

// Đợt sửa quy tắc chuẩn hóa số: "không" chỉ là 0 trong dãy chữ số/"không phẩy"; "năm" là danh từ; khoảng ước lượng.

test("'không' giữ là chữ khi không nằm trong dãy đọc từng chữ số: 'không 3 ngày', 'đau ngực không ba ngày'", () => {
  assert.equal(chuanHoaSo("không 3 ngày"), "không 3 ngày");
  assert.equal(chuanHoaSo("đau ngực không ba ngày"), "đau ngực không 3 ngày");
  assert.equal(chuanHoaSo("đau ngực không 3 ngày"), "đau ngực không 3 ngày");
  assert.equal(chuanHoaSo("Dạ không, ba ngày nay"), "dạ không 3 ngày nay");
  assert.equal(chuanHoaSo("không hai ba ngày"), "không 2 3 ngày", "dãy ngắn có 'không': giữ chữ, các số tách riêng (không thành 023)");
});

test("'không' thành 0 trong dãy từ 4 chữ số (SĐT, CCCD, năm) và trong 'không phẩy'", () => {
  assert.equal(chuanHoaSo("không chín không mốt"), "0901");
  assert.equal(chuanHoaSo("hai không hai năm"), "2025");
  assert.equal(chuanHoaSo("không chín không không, không không không, không không một"), "0900000001");
  assert.equal(chuanHoaSo("không không một hai ba bốn lăm sáu bảy tám chín không"), "001234567890");
  assert.equal(chuanHoaSo("không phẩy năm miligam"), "0.5 mg");
  assert.equal(chuanHoaSo("uống không phẩy hai lăm miligam"), "uống 0.25 mg");
});

test("'năm' là danh từ: ba năm, ba năm nay, mười năm nay, năm năm, năm 2020; năm mươi là 50", () => {
  assert.equal(chuanHoaSo("ba năm"), "3 năm");
  assert.equal(chuanHoaSo("ba năm nay"), "3 năm nay");
  assert.equal(chuanHoaSo("mười năm nay"), "10 năm nay");
  assert.equal(chuanHoaSo("năm năm"), "5 năm");
  assert.equal(chuanHoaSo("năm năm nay"), "5 năm nay");
  assert.equal(chuanHoaSo("năm 2020"), "năm 2020");
  assert.equal(chuanHoaSo("năm mươi"), "50");
  assert.equal(chuanHoaSo("hai mươi lăm năm"), "25 năm");
  assert.equal(chuanHoaSo("hai mươi năm miligam"), "25 mg", "'năm' trước đơn vị liều là số 5");
  assert.equal(chuanHoaSo("một trăm linh năm"), "105");
});

test("số ghép: hai mươi tư, hai mươi mốt, mười lăm", () => {
  assert.equal(chuanHoaSo("hai mươi tư"), "24");
  assert.equal(chuanHoaSo("hai mươi mốt"), "21");
  assert.equal(chuanHoaSo("mười lăm"), "15");
  assert.equal(chuanHoaSo("tư vấn"), "tư vấn", "'tư' không sau 'mươi' giữ nguyên");
});

test("khoảng ước lượng: hai ba ngày, hai ba năm nay; '2-3 ngày' giữ nguyên; dãy dài không phải khoảng", () => {
  assert.equal(chuanHoaSo("hai ba ngày"), "2-3 ngày");
  assert.equal(chuanHoaSo("hai ba năm nay"), "2-3 năm nay");
  assert.equal(chuanHoaSo("2-3 ngày"), "2-3 ngày");
  assert.equal(chuanHoaSo("2 - 3 ngày"), "2-3 ngày");
  assert.equal(chuanHoaSo("hai ba bốn ngày"), "234 ngày", "ba chữ số liền nhau không phải khoảng");
  assert.equal(chuanHoaSo("một hai viên"), "1-2 viên");
  assert.equal(chuanHoaSo("hai bốn ngày"), "24 ngày", "số sau không hơn số trước đúng 1: không phải khoảng");
});

test("giữ kết quả cũ: huyết áp, ngày sinh đọc chữ", () => {
  assert.equal(chuanHoaSo("một trăm bốn mươi trên chín mươi milimét thủy ngân"), "140/90 mmhg");
  assert.equal(chuanHoaSo("sinh ngày mười lăm tháng ba năm một chín bảy lăm"), "sinh ngày 15/03/1975");
});

test("phần thập phân sau 'phẩy' đọc từng chữ số, kể cả 'không'", () => {
  assert.equal(chuanHoaSo("không phẩy không năm miligam"), "0.05 mg");
  assert.equal(chuanHoaSo("hai phẩy không năm miligam"), "2.05 mg");
  assert.equal(chuanHoaSo("bốn phẩy hai"), "4.2");
  assert.equal(chuanHoaSo("không phẩy năm"), "0.5");
  assert.equal(chuanHoaSo("hai phẩy không năm"), "2.05");
  assert.equal(chuanHoaSo("không phẩy không một"), "0.01");
});

test("giới hạn đã biết: dãy chữ số đọc liền không có từ nối vẫn nối lại ('một hai ba bốn lần' thành '1234 lần')", () => {
  assert.equal(chuanHoaSo("một hai ba bốn lần"), "1234 lần");
});
