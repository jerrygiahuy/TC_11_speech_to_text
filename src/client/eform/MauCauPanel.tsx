"use client";

import { useEffect, useRef, useState } from "react";
import { useEform } from "@/client/eform/EformContext";
import { BTN_OUTLINE, inputClass } from "@/client/eform/fields";
import { VUNG_KHAM, chenMauCau } from "@/shared/eform/mau-cau";
import type { VungKham } from "@/shared/eform/types";

/**
 * Hộp nổi (dialog modal) chọn mẫu câu khám, như phiếu gốc: Esc đóng, focus trả về liên kết đã mở. Tick câu rồi bấm Chọn: các câu thành dòng "- …" cuối ô khám.
 * Thư viện chỉ gợi ý câu thường gặp, bác sĩ tự quyết câu nào đúng với người bệnh.
 */
export function MauCauPanel({ vung, onDong }: { vung: VungKham; onDong: () => void }) {
  const { data, get, put, notify } = useEform();
  const [chon, setChon] = useState<Set<number>>(new Set());
  const [tim, setTim] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  // Đóng qua dialog.close() để trình duyệt trả focus về nút đã mở; onClose của dialog mới gọi onDong
  const dongHop = () => ref.current?.close();
  const info = VUNG_KHAM.find((item) => item.id === vung);
  const cau = data.mauCau.theoVung[vung];
  if (!info) return null;
  const tuKhoa = tim.trim().toLowerCase();
  const hienIdx = cau.flatMap((text, index) => (tuKhoa === "" || text.toLowerCase().includes(tuKhoa) ? [index] : []));
  const tatCa = hienIdx.length > 0 && hienIdx.every((index) => chon.has(index));

  const toggle = (index: number) =>
    setChon((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const chenVao = () => {
    const dong = cau.filter((_, index) => chon.has(index));
    if (dong.length === 0) return;
    const hienCo = get(info.truong);
    // Câu do bác sĩ tick và chèn nên là "Bác sĩ nhập"; ô đã có dữ liệu AI hoặc dữ liệu cũ thì thành "Đã sửa"
    const daCoGiaTri = hienCo.value.trim() !== "";
    put(info.truong, chenMauCau(hienCo.value, dong), daCoGiaTri && hienCo.nguon ? "sua" : "bs");
    notify(`Đã chèn ${dong.length} câu vào ${info.nhan}.`);
    setChon(new Set());
    dongHop();
  };

  const daChon = cau.filter((_, index) => chon.has(index));

  return (
    <dialog
      ref={ref}
      onClose={onDong}
      aria-labelledby="mau-cau-tieu-de"
      className="m-auto w-[40rem] max-w-[95vw] rounded-lg border border-ef-vien p-0 text-ef-chu shadow-xl backdrop:bg-ef-dam/40"
    >
      <h2 id="mau-cau-tieu-de" className="bg-emr-dai px-4 py-2.5 text-[15px] font-semibold text-white">Thư viện câu: {info.nhan}</h2>
      <div className="p-3">
      {/* Các câu đã chọn hiện thành chip phía trên, bấm × để bỏ */}
      <div className="mb-2 flex min-h-9 flex-wrap items-center gap-1.5 rounded-sm border border-emr-khung bg-ef-nen px-2 py-1" aria-label="Các câu đã chọn">
        {daChon.length === 0 && <span className="text-[13px] text-ef-phu">Chưa chọn câu nào</span>}
        {cau.map((text, index) =>
          chon.has(index) ? (
            <span key={`${index}-${text}`} className="inline-flex max-w-full items-center gap-1 rounded-full bg-emr-dai px-2.5 py-0.5 text-xs text-white">
              <span className="truncate">{text}</span>
              <button type="button" aria-label={`Bỏ chọn: ${text}`} onClick={() => toggle(index)} className="font-bold hover:opacity-80">
                ×
              </button>
            </span>
          ) : null,
        )}
      </div>
      <input
        type="search"
        aria-label="Tìm câu"
        placeholder="Tìm câu..."
        value={tim}
        onChange={(e) => setTim(e.target.value)}
        className={`${inputClass(null)} mb-2`}
      />
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[13px] font-semibold text-ef-chu">
          <input type="checkbox" checked={tatCa} onChange={() =>
              setChon((prev) => {
                const next = new Set(prev);
                for (const index of hienIdx) {
                  if (tatCa) next.delete(index);
                  else next.add(index);
                }
                return next;
              })
            } className="accent-ef-xanh" />
          Chọn tất cả
        </label>
        <span className="text-xs text-ef-phu">{chon.size}/{cau.length} câu</span>
      </div>
      <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
        {hienIdx.length === 0 && <li className="text-[13px] text-ef-phu">Không có câu phù hợp.</li>}
        {hienIdx.map((index) => (
          <li key={`${index}-${cau[index]}`}>
            <label className="flex cursor-pointer items-start gap-1.5 rounded border border-ef-vien bg-white p-1.5 text-[13px] leading-5">
              <input type="checkbox" checked={chon.has(index)} onChange={() => toggle(index)} className="mt-0.5 accent-ef-xanh" />
              <span>{cau[index]}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-end gap-1.5">
        <button
          type="button"
          className="rounded-md bg-emr-cam px-4 py-1 text-[13px] font-semibold text-ef-dam hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={chon.size === 0}
          onClick={chenVao}
        >
          Chọn
        </button>
        <button type="button" className={BTN_OUTLINE} onClick={dongHop}>
          Hủy
        </button>
      </div>
      </div>
    </dialog>
  );
}
