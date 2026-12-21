"use client";

import { useState } from "react";
import { useEform } from "@/client/eform/EformContext";
import { BTN_AI, BTN_OUTLINE, SourceBadge, TD, TH, inputClass } from "@/client/eform/fields";
import { tomTatLichSu, type KetQuaTomTat } from "@/shared/eform/tom-tat";
import type { DongLichSu, DongThuocLichSu } from "@/shared/eform/types";

/** Đổi "dd/mm/yyyy" hoặc "HH:mm dd/mm/yyyy" thành số để xếp dòng mới nhất lên trên; không đọc được thì coi như 0 */
function thoiDiem(ngay: string): number {
  const m = ngay.match(/(?:(\d{1,2}):(\d{2})\s+)?(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return 0;
  return new Date(Number(m[5]), Number(m[4]) - 1, Number(m[3]), Number(m[1] ?? 0), Number(m[2] ?? 0)).getTime();
}

const moiNhatTruoc = <T extends { ngay: string }>(rows: T[]): T[] => [...rows].sort((a, b) => thoiDiem(b.ngay) - thoiDiem(a.ngay));

/** Bảng nằm trong khung viền bo, đầu bảng xám nhạt */
const KHUNG_BANG = "overflow-x-auto rounded-lg border border-emr-khung";
const NUT_COPY =
  "rounded-sm border border-ef-vien bg-white px-2 py-0.5 text-xs font-medium text-ef-chu hover:bg-ef-nen focus-visible:outline-2 focus-visible:outline-ef-xanh";

interface Props {
  targetId: string;
  targetLabel: string;
  rows: DongLichSu[];
  columnLabel?: string;
}

/** Bảng "Thông tin khai thác" tiền sử, bệnh sử: mỗi dòng một nút Copy, dòng mới nhất ở trên, kèm ✨ AI tóm tắt */
export function BangLichSu({ targetId, targetLabel, rows, columnLabel = "Nội dung" }: Props) {
  const { data, append, notify } = useEform();
  const [ketQua, setKetQua] = useState<KetQuaTomTat | null>(null);
  const [draft, setDraft] = useState("");

  if (rows.length === 0) return null;

  const summarize = () => {
    const result = tomTatLichSu(rows, data.quyTac.tom_tat);
    if (!result) {
      notify("Lịch sử không có nội dung để tóm tắt.");
      return;
    }
    setKetQua(result);
    setDraft(result.text);
  };

  const insert = () => {
    if (!ketQua || !draft.trim()) return;
    // Bác sĩ đã sửa đoạn tóm tắt trước khi chèn thì ghi nhận là "Đã sửa"
    append(targetId, draft.trim(), draft === ketQua.text ? "ai" : "sua");
    setKetQua(null);
  };

  return (
    <div className="mt-3">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ef-phu">Thông tin khai thác {targetLabel.toLowerCase()}</span>
        <button type="button" className={BTN_AI} onClick={summarize}>
          ✨ AI tóm tắt
        </button>
      </div>

      {ketQua && (
        <div className="mb-2 rounded-lg border border-tim-vien bg-tim-nhat p-3">
          <div className="mb-1">
            <SourceBadge nguon="ai" />
          </div>
          <textarea
            aria-label={`Bản nháp tóm tắt ${targetLabel.toLowerCase()}`}
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className={inputClass(null)}
          />
          <div className="mt-1.5 flex gap-1.5">
            <button type="button" className={BTN_AI} onClick={insert}>
              Chèn vào ô {targetLabel}
            </button>
            <button type="button" className={BTN_OUTLINE} onClick={() => setKetQua(null)}>
              Bỏ
            </button>
          </div>
        </div>
      )}

      <div className={KHUNG_BANG}>
        <table className="w-full min-w-[34rem] border-collapse text-[13px]">
          <thead>
            <tr>
              <th className={`${TH} whitespace-nowrap`}>Ngày khám</th>
              <th className={`${TH} whitespace-nowrap`}>Bác sĩ khám</th>
              <th className={`${TH} whitespace-nowrap`}>Khoa</th>
              <th className={TH}>{columnLabel}</th>
              <th className={`${TH} text-center`}><span className="sr-only">Sao chép</span></th>
            </tr>
          </thead>
          <tbody>
            {moiNhatTruoc(rows).map((row) => (
              <tr key={`${row.ngay}-${row.noi_dung}`} className="[&:last-child>td]:border-b-0">
                <td className={`${TD} whitespace-nowrap tabular-nums`}>{row.ngay}</td>
                <td className={`${TD} whitespace-nowrap`}>
                  {row.bac_si} <span aria-hidden title="Thông tin bác sĩ khám" className="text-ef-xanh">ⓘ</span>
                </td>
                <td className={`${TD} whitespace-nowrap`}>{row.khoa}</td>
                <td className={TD}>{row.noi_dung}</td>
                <td className={`${TD} text-center`}>
                  <button type="button" aria-label={`Copy ${row.ngay}`} className={NUT_COPY} onClick={() => append(targetId, row.noi_dung, "cu")}>
                    Copy
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Thông tin khai thác các thuốc đã dùng trên hệ thống: vùng cuộn dọc riêng (cao tối đa khoảng 6 dòng). Copy thêm dòng vào danh sách thuốc đang dùng. */
export function BangThuocDaDung({ onCopy }: { onCopy: (row: DongThuocLichSu) => void }) {
  const { data } = useEform();
  const rows = data.ca.lich_su.thuoc;
  if (rows.length === 0) return null;
  return (
    <div className="mt-1">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ef-phu">Thông tin khai thác các thuốc đã dùng trên hệ thống</span>
        <SourceBadge nguon="cu" />
      </div>
      <div className={`${KHUNG_BANG} max-h-64 overflow-y-auto`}>
        <table className="w-full min-w-[32rem] border-collapse text-[13px]">
          <thead className="sticky top-0">
            <tr>
              <th className={TH}>Tên thuốc</th>
              <th className={TH}>Liều</th>
              <th className={TH}>Đường dùng</th>
              <th className={`${TH} whitespace-nowrap`}>Ngày</th>
              <th className={`${TH} text-center`}><span className="sr-only">Sao chép</span></th>
            </tr>
          </thead>
          <tbody>
            {moiNhatTruoc(rows).map((row) => (
              <tr key={`${row.ngay}-${row.ten_thuoc}`} className="[&:last-child>td]:border-b-0">
                <td className={TD}>{row.ten_thuoc}</td>
                <td className={TD}>{row.lieu}</td>
                <td className={TD}>{row.duong_dung}</td>
                <td className={`${TD} whitespace-nowrap tabular-nums`}>{row.ngay}</td>
                <td className={`${TD} text-center`}>
                  <button type="button" aria-label={`Copy ${row.ten_thuoc} ${row.ngay}`} className={NUT_COPY} onClick={() => onCopy(row)}>
                    Copy
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
