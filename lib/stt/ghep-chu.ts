import { ghepTheoNguoiNoi } from "@/shared/clinical/vai-tro-nguoi-noi";
import type { SttResult } from "./continuous";
import { reviseWords, type SpeakerWord } from "./speakers";

/**
 * Bộ ghép chữ của micro eForm, tách khỏi React để script Node phát lại WAV dùng đúng logic này.
 * Mỗi lần ghi âm tạo một bộ mới; gọi nhan() theo từng kết quả STT (kể cả kết quả chốt phiên).
 * Trả chữ chốt (null nếu chưa có từ nào chốt) và chữ tạm còn sửa được.
 */
export function taoBoGhepChu() {
  let words: SpeakerWord[] = [];
  let emittedUntil = 0;
  let lastSpeaker: number | null | undefined;
  return {
    nhan(part: SttResult): { chuChot: string | null; chuTam: string } {
      words = reviseWords(words, { replace_from_ms: part.replace_from_ms ?? 0, words: part.words ?? [] });
      const boundary = part.final ? Infinity : (part.stable_until_ms ?? 0);
      const committed = words.filter((word) => word.start_ms >= emittedUntil && word.start_ms < boundary);
      let chuChot: string | null = null;
      // Chữ theo lượt kèm nhãn tạm "Người nói N:"; dừng ghi thì TroLyAi đổi nhãn thành BS/BN theo nội dung.
      if (committed.length) {
        const ghep = ghepTheoNguoiNoi(committed, lastSpeaker);
        lastSpeaker = ghep.cuoi;
        chuChot = ghep.text;
      }
      // The server replaces words by start_ms; using end_ms would lose words crossing the boundary.
      emittedUntil = Math.max(emittedUntil, boundary);
      words = words.filter((word) => word.start_ms >= boundary);
      return { chuChot, chuTam: ghepTheoNguoiNoi(words, lastSpeaker).text };
    },
  };
}
