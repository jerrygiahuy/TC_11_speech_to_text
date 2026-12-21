import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { inNguoiNoiTho } from "./bao-cao";
import { chamNguoiNoiTho, chamVai } from "./cham-vai";
import { dungVanBan } from "./dieu-phoi";
import { kichBanSchema } from "./schema";
import type { KichBan } from "./schema";

const doc = (ma: string) => kichBanSchema.parse(JSON.parse(fs.readFileSync(`data/kich-ban-noi-thu/kich-ban/${ma}.json`, "utf8")));

type DauVao = Pick<KichBan, "che_do" | "loi_thoai">;
const HT: DauVao = {
  che_do: "conversation",
  loi_thoai: [
    { vai: "bac_si", doc: "Anh đau ở đâu?" },
    { vai: "benh_nhan", doc: "Dạ tôi đau ngực." },
    { vai: "bac_si", doc: "Nghỉ ngơi nhé." },
  ],
};
const CHUAN = "Anh đau ở đâu? Dạ tôi đau ngực. Nghỉ ngơi nhé."; // 4 + 4 + 3 = 11 từ

test("chamVai: gán đúng hết thì độ đúng 1, không đảo vai, không chưa rõ", () => {
  const kq = chamVai(HT, CHUAN, "BS: Anh đau ở đâu?\nBN: Dạ tôi đau ngực.\nBS: Nghỉ ngơi nhé.");
  assert.equal(kq.soTuXet, 11);
  assert.equal(kq.soTuBsXet, 7);
  assert.equal(kq.soTuBnXet, 4);
  assert.equal(kq.tiLeDuocGan, 1);
  assert.equal(kq.doChinhXac, 1);
  assert.equal(kq.bnThanhBs, 0);
  assert.equal(kq.bsThanhBn, 0);
  assert.equal(kq.tiLeChuaRo, 0);
});

test("chamVai: đảo vai một dòng, tách BN→BS và BS→BN, đếm thay/thêm/xóa riêng", () => {
  // Dòng BN gán nhầm BS (4 từ); dòng cuối gán nhầm BN (3 từ) và mất "nhé", thêm "ạ".
  const kq = chamVai(HT, CHUAN, "BS: Anh đau ở đâu?\nBS: Dạ tôi đau ngực.\nBN: Nghỉ ngơi ạ");
  assert.equal(kq.soTuXet, 11);
  assert.equal(kq.xoa, 0);
  assert.equal(kq.them, 0);
  assert.equal(kq.bnThanhBs, 4);
  assert.equal(kq.tiLeBnThanhBs, 1);
  assert.equal(kq.bsThanhBn, 3);
  assert.equal(kq.tiLeBsThanhBn, 3 / 7);
  assert.equal(kq.dung, 4);
  assert.equal(kq.doChinhXac, 4 / 11);
});

test("chamVai: Người nói N và hội thoại không nhãn là chưa rõ; tỉ lệ được gán tính trên từ được xét", () => {
  const kq = chamVai(HT, CHUAN, "BS: Anh đau ở đâu?\nNgười nói 2: Dạ tôi đau ngực.\nNghỉ ngơi nhé.");
  assert.equal(kq.soTuXet, 11);
  assert.equal(kq.duocGan, 4);
  assert.equal(kq.tiLeDuocGan, 4 / 11);
  assert.equal(kq.chuaRo, 7);
  assert.equal(kq.tiLeChuaRo, 7 / 11);
  assert.equal(kq.doChinhXac, 1);
});

test("chamVai: từ THÊM và XÓA không tính vào độ đúng, chỉ đếm riêng", () => {
  const kq = chamVai(HT, CHUAN, "BS: Anh đau ở đâu? ừm rất nhiều\nBN: Dạ tôi đau.\nBS: Nghỉ ngơi nhé.");
  assert.equal(kq.them, 3);
  assert.equal(kq.xoa, 1);
  assert.equal(kq.soTuXet, 10);
  assert.equal(kq.doChinhXac, 1);
});

test("chamVai: dictation, mọi từ chuẩn là bac_si; dòng không nhãn tính là bac_si, Người nói N là chưa rõ", () => {
  const dt: DauVao = { che_do: "dictation", loi_thoai: [{ vai: "bac_si", doc: "Lý do khám: đau ngực." }, { vai: "bac_si", doc: "Không sốt." }] };
  const chuan = "Lý do khám: đau ngực.\nKhông sốt.";
  const a = chamVai(dt, chuan, chuan);
  assert.equal(a.soTuXet, 7);
  assert.equal(a.tiLeDuocGan, 1);
  assert.equal(a.doChinhXac, 1);
  const b = chamVai(dt, chuan, "Người nói 1: Lý do khám: đau ngực.\nBN: Không sốt.");
  assert.equal(b.chuaRo, 5);
  assert.equal(b.bsThanhBn, 2);
  assert.equal(b.tiLeBsThanhBn, 2 / 7);
  assert.equal(b.tiLeBnThanhBs, null);
});

test("chamVai: dòng chong_len không tính vào độ đúng, báo số từ và số dòng; chi_dan không ảnh hưởng", () => {
  const kb: DauVao = {
    che_do: "conversation",
    loi_thoai: [
      { vai: "bac_si", doc: "Anh đau ở đâu?", chi_dan: "đọc chậm" },
      { vai: "benh_nhan", doc: "Dạ tôi đau ngực.", chong_len: true },
    ],
  };
  const kq = chamVai(kb, "Anh đau ở đâu? Dạ tôi đau ngực.", "BS: Anh đau ở đâu?\nBS: Dạ tôi đau ngực.");
  assert.equal(kq.soTuChongLen, 4);
  assert.equal(kq.soDongChongLen, 1);
  assert.equal(kq.soTuXet, 4);
  assert.equal(kq.bnThanhBs, 0);
  assert.equal(kq.doChinhXac, 1);
});

test("chamVai: chữ chuẩn khác loi_thoai vẫn ánh xạ được vai; từ không ánh xạ được báo riêng", () => {
  const kq = chamVai(HT, "Anh đau ở đâu? Dạ tôi đau ngực. Nghỉ ngơi nhé. Thêm câu mới lạ hoắc.", "BS: Anh đau ở đâu?\nBN: Dạ tôi đau ngực.\nBS: Nghỉ ngơi nhé. Thêm câu mới lạ hoắc.");
  assert.equal(kq.soTuKhongCoVaiChuan, 5);
  assert.equal(kq.soTuXet, 11);
  assert.equal(kq.doChinhXac, 1);
});

test("chamNguoiNoiTho: chọn phép ánh xạ cho độ khớp cao nhất, kể cả khi người nói 1 là bệnh nhân", () => {
  const dung = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nNgười nói 2: Dạ tôi đau ngực.\nNgười nói 1: Nghỉ ngơi nhé.");
  assert.deepEqual(dung.anhXa, [{ nguoiNoi: 1, vai: "bac_si" }, { nguoiNoi: 2, vai: "benh_nhan" }]);
  assert.equal(dung.doKhop, 1);
  const doi = chamNguoiNoiTho(HT, CHUAN, "Người nói 2: Anh đau ở đâu?\nNgười nói 1: Dạ tôi đau ngực.\nNgười nói 2: Nghỉ ngơi nhé.");
  assert.deepEqual(doi.anhXa, [{ nguoiNoi: 1, vai: "benh_nhan" }, { nguoiNoi: 2, vai: "bac_si" }]);
  assert.equal(doi.doKhop, 1);
  assert.equal(doi.soNguoiNoi, 2);
});

test("chamNguoiNoiTho: tách sai một dòng thì độ khớp giảm; dòng không nhãn thô bị bỏ qua; một người nói", () => {
  const sai = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nNgười nói 1: Dạ tôi đau ngực.\nNgười nói 2: Nghỉ ngơi nhé.");
  assert.equal(sai.soTuXet, 11);
  // Tốt nhất: 1 là BS (4 + 0 đúng) hoặc 2 là BN... ánh xạ 1→bac_si, 2→benh_nhan khớp 4 + 0 = 4; đổi lại khớp 4 + 3 = 7.
  assert.equal(sai.khop, 7);
  assert.equal(sai.doKhop, 7 / 11);
  assert.deepEqual(sai.anhXa, [{ nguoiNoi: 1, vai: "benh_nhan" }, { nguoiNoi: 2, vai: "bac_si" }]);
  const lan = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nBN: Dạ tôi đau ngực.\nNghỉ ngơi nhé.");
  assert.equal(lan.soTuXet, 4);
  assert.equal(lan.soTuBoQua, 7);
  const mot = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu? Dạ tôi đau ngực. Nghỉ ngơi nhé.");
  assert.equal(mot.soNguoiNoi, 1);
  assert.equal(mot.khop, 7);
  assert.deepEqual(mot.anhXa, [{ nguoiNoi: 1, vai: "bac_si" }]);
  const khong = chamNguoiNoiTho(HT, CHUAN, "BS: a");
  assert.equal(khong.doKhop, null);
  assert.deepEqual(khong.anhXa, []);
});

for (const ma of ["S3", "N1", "V2"]) {
  test(`chamVai trên kịch bản thật ${ma}: văn bản dựng từ loi_thoai (dungVanBan) cho vai đúng 100%`, () => {
    const kb = doc(ma);
    const kq = chamVai(kb, kb.dap_an.stt.chu_chuan, dungVanBan(kb));
    assert.ok(kq.soTuXet > 0);
    assert.equal(kq.tiLeDuocGan, 1);
    assert.equal(kq.doChinhXac, 1);
    assert.equal(kq.bnThanhBs, 0);
    assert.equal(kq.bsThanhBn, 0);
    assert.equal(kq.them + kq.xoa, 0);
  });
}

test("chamNguoiNoiTho: chỉ một người nói thì không đưa tỉ lệ (khongTachDuoc), không phải 67%", () => {
  const mot = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu? Dạ tôi đau ngực. Nghỉ ngơi nhé.");
  assert.equal(mot.khongTachDuoc, true);
  assert.equal(mot.doKhop, null);
  assert.equal(mot.anhXaDaSo, false);
});

test("chamNguoiNoiTho: từ ba người nói trở lên gắn cờ ánh xạ đa số (mỗi dòng một người nói không phải là tách đúng)", () => {
  const ba = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nNgười nói 2: Dạ tôi đau ngực.\nNgười nói 3: Nghỉ ngơi nhé.");
  assert.equal(ba.soNguoiNoi, 3);
  assert.equal(ba.anhXaDaSo, true);
  assert.equal(ba.khongTachDuoc, false);
  assert.equal(ba.doKhop, 1, "vẫn là 100% theo ánh xạ đa số nhưng có cờ");
  const hai = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nNgười nói 2: Dạ tôi đau ngực.\nNgười nói 1: Nghỉ ngơi nhé.");
  assert.equal(hai.anhXaDaSo, false);
});

test("chamNguoiNoiTho: từ không nhãn tính vào mẫu số, không được bỏ khỏi tỉ lệ", () => {
  const kq = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nNgười nói 2: Dạ tôi đau ngực.\nNghỉ ngơi nhé.");
  assert.equal(kq.soTuXet, 8);
  assert.equal(kq.soTuBoQua, 3);
  assert.equal(kq.khop, 8);
  assert.equal(kq.doKhop, 8 / 11, "mẫu số 11 gồm 3 từ không nhãn, không phải 100%");
});

test("chamNguoiNoiTho: một từ bị gán người nói 2 là tách suy biến, kèm mức nền (độ khớp nếu gán cả bài một vai) thấp hơn độ khớp", () => {
  const kq = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu? Dạ tôi đau\nNgười nói 2: ngực.\nNgười nói 1: Nghỉ ngơi nhé.");
  assert.equal(kq.soNguoiNoi, 2);
  assert.equal(kq.doKhop, 8 / 11);
  assert.equal(kq.mucNen, 7 / 11, "gán cả bài cho bác sĩ đã khớp 7/11 từ");
  assert.equal(kq.tachSuyBien, true);
  assert.match(inNguoiNoiTho(kq), /tách người nói suy biến: độ khớp không đáng tin/u);
  assert.match(inNguoiNoiTho(kq), /mức nền 63\.6%/u);
});

test("chamNguoiNoiTho: hai người nói chia đều thì không suy biến; từ ba người nói báo mức nền và cờ đa số", () => {
  const hai = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nNgười nói 2: Dạ tôi đau ngực.\nNgười nói 1: Nghỉ ngơi nhé.");
  assert.equal(hai.tachSuyBien, false);
  assert.equal(hai.mucNen, 7 / 11);
  assert.doesNotMatch(inNguoiNoiTho(hai), /suy biến/u);
  const ba = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu?\nNgười nói 2: Dạ tôi đau ngực.\nNgười nói 3: Nghỉ ngơi nhé.");
  assert.equal(ba.mucNen, 7 / 11);
  assert.match(inNguoiNoiTho(ba), /mức nền.*≥3 người nói.*không đáng tin/u);
  const baSuyBien = chamNguoiNoiTho(HT, CHUAN, "Người nói 1: Anh đau ở đâu? Dạ tôi đau ngực.\nNgười nói 2: Nghỉ ngơi\nNgười nói 3: nhé.");
  assert.equal(baSuyBien.tachSuyBien, true, "một người nói chiếm 1 từ trong 11");
});

test("chamNguoiNoiTho: không có từ nhãn thì mức nền là null", () => {
  const kq = chamNguoiNoiTho(HT, CHUAN, "Anh đau ở đâu?");
  assert.equal(kq.mucNen, null);
  assert.equal(kq.tachSuyBien, false);
});
