"use client";

import { useState } from "react";
import { MO_PHONG, useEform } from "@/client/eform/EformContext";

interface Props {
  lastEdit: { nguoi: string; luc: string };
  expanded: boolean;
  onToggleExpand: () => void;
}

const KY_HIEU_GIOI: Record<string, string> = { Nam: "♂", Nữ: "♀" };

/**
 * Header ghim trên cùng, bố cục theo phiếu gốc: hàng trên là đơn vị và nút Menu cam, người dùng, cơ sở;
 * hàng dưới là "PID / (mã lượt) - Họ tên" kèm thẻ đỏ cảnh báo, thẻ giới tính xanh, nút Xem LSKB xanh ngọc và Mở rộng.
 * Sinh hiệu đã chuyển vào mục "1. Đánh giá chung" như phiếu gốc.
 */
export function EformHeader({ lastEdit, expanded, onToggleExpand }: Props) {
  const { data, notify } = useEform();
  const { ca } = data;
  const [showAllergy, setShowAllergy] = useState(false);

  return (
    <header className="contents">
      {/* Ghim 2 hàng (logo, PID) ở màn rộng; màn hẹp chỉ ghim hàng PID để nội dung còn chỗ */}
      <div data-ghim-dau className="contents lg:sticky lg:top-0 lg:z-30 lg:block lg:border-b-2 lg:border-emr-cam/70 lg:bg-white">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 bg-white px-5 pt-2">
        <span className="block leading-tight">
          <span className="block text-[15px] font-bold tracking-wide text-ef-dam">CardioNote</span>
          <span className="block w-fit rounded-sm bg-emr-vang px-1 text-[9px] font-bold uppercase text-ef-dam">Bệnh án điện tử</span>
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-[13px]">
          <button type="button" onClick={() => notify(MO_PHONG)} className="rounded-sm bg-emr-cam px-3 py-1 font-semibold text-ef-dam hover:brightness-95">
            ⋮ Menu
          </button>
          <span className="text-ef-chu">👤 {ca.dang_nhap}</span>
          <button
            type="button"
            aria-label="Thông báo, 5 thông báo mới"
            onClick={() => notify(MO_PHONG)}
            className="inline-flex min-w-5 items-center justify-center rounded-full bg-ef-do px-1.5 text-[11px] font-semibold leading-5 text-white hover:brightness-95"
          >
            5
          </button>
          <span className="text-ef-chu">📍 {ca.co_so}</span>
          <button type="button" aria-label="Ngôn ngữ: Tiếng Việt" title="Tiếng Việt" onClick={() => notify(MO_PHONG)} className="text-base leading-none hover:opacity-80">
            🇻🇳
          </button>
          <button type="button" aria-label="Đăng xuất" title="Đăng xuất" onClick={() => notify(MO_PHONG)} className="rounded-sm px-1 text-base leading-none text-ef-chu hover:bg-ef-nen">
            <span aria-hidden>⎋</span>
          </button>
        </div>
      </div>

      <div className="sticky top-0 z-30 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b-2 border-emr-cam/70 bg-white px-5 py-1.5 lg:static lg:border-b-0">
        <span className="text-[15px] text-ef-chu">
          PID: <span className="font-semibold tabular-nums">{ca.pid}</span>
          <span className="italic text-ef-phu"> / ({ca.ma_luot_kham})</span>
          <span className="text-ef-xanh"> - {ca.ho_ten}</span>
        </span>
        <span className="hidden rounded-sm bg-ef-do px-1.5 py-px text-[11px] font-semibold text-white sm:inline">Đây là ca bệnh ngoại trú phức tạp</span>
        {ca.canh_bao_di_ung && (
          <span className="relative">
            <button
              type="button"
              aria-label={`Dị ứng ${ca.canh_bao_di_ung}, xem chi tiết`}
              aria-expanded={showAllergy}
              onClick={() => setShowAllergy((open) => !open)}
              className="rounded-sm bg-ef-do px-1.5 py-px text-[11px] font-semibold text-white hover:bg-ef-do/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ef-do"
            >
              Dị ứng: {ca.canh_bao_di_ung}
            </button>
            {showAllergy && (
              <span className="absolute left-0 top-full z-10 mt-1.5 w-80 max-w-[80vw] rounded-lg border border-ef-vien bg-white p-3 text-xs text-ef-chu shadow-lg">
                {ca.lich_su.di_ung.map((row) => (
                  <span key={`${row.ngay}-${row.loai_phieu}`} className="block py-0.5">
                    <span className="tabular-nums text-ef-phu">{row.ngay}</span> {row.loai}: {row.thong_tin}
                  </span>
                ))}
              </span>
            )}
          </span>
        )}
        <button type="button" aria-label="Thao tác khác" onClick={() => notify(MO_PHONG)} className="rounded-sm px-1.5 text-[15px] font-bold leading-5 text-ef-chu hover:bg-ef-nen">
          ⋮
        </button>
        <span className="rounded-sm bg-ef-xanh px-1.5 py-px text-[11px] font-semibold text-white">
          {KY_HIEU_GIOI[ca.gioi_tinh] ?? ""} {ca.gioi_tinh}
        </span>
        <button type="button" aria-label="Sửa thông tin hành chính" title="Sửa" onClick={() => notify(MO_PHONG)} className="rounded-sm px-1 text-[15px] leading-5 text-ef-xanh hover:bg-ef-nen">
          <span aria-hidden>✎</span>
        </button>

        <div className="ml-auto flex items-center gap-3">
          <button type="button" onClick={() => notify(MO_PHONG)} className="rounded-sm bg-emr-ngoc px-2.5 py-1 text-xs font-medium text-ef-dam hover:brightness-95">
            Xem LSKB
          </button>
          <button type="button" aria-pressed={expanded} onClick={onToggleExpand} className="text-xs italic text-ef-xanh underline">
            {expanded ? "Thu hẹp ⌃" : "Mở rộng ⌄"}
          </button>
        </div>
      </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-emr-khung bg-white px-5 py-1 text-[12px]">
        <details className="relative">
          <summary className="cursor-pointer list-none text-ef-chu hover:underline [&::-webkit-details-marker]:hidden">▸ Đánh giá ban đầu người bệnh ngoại trú thông thường</summary>
          <div className="absolute left-0 top-full z-10 mt-1.5 w-[36rem] max-w-[85vw] rounded-lg border border-ef-vien bg-white p-3 text-xs shadow-lg">
            <dl className="grid max-h-60 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-2">
              {ca.danh_gia_ban_dau.map((item) => (
                <div key={item.nhan} className="flex gap-1">
                  <dt className="text-ef-phu">{item.nhan}:</dt>
                  <dd className="text-ef-chu">{item.gia_tri}</dd>
                </div>
              ))}
            </dl>
          </div>
        </details>
        <span className="ml-auto text-ef-phu">
          Chỉnh sửa lần cuối bởi {lastEdit.nguoi} lúc <span className="tabular-nums">{lastEdit.luc}</span>
        </span>
      </div>
    </header>
  );
}
