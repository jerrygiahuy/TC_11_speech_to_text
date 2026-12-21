"use client";

import { useEffect, useRef, useState } from "react";
import { BTN_NGOC, BTN_OUTLINE } from "@/client/eform/fields";

export interface PhanDuyet {
  scope: string;
  nhan: string;
  state: "unapproved" | "current" | "changed";
}

interface Props {
  /** "hoan_thanh": mở từ nút trạng thái Hoàn thành khám; "in": mở từ In ngay khi phiếu chưa duyệt đủ */
  mucDich: "hoan_thanh" | "in";
  phan: PhanDuyet[];
  revision: number | null;
  chuaLuu: boolean;
  conXem: number;
  /** Các mục server sẽ từ chối khi duyệt (422), tính trước ở trình duyệt */
  thieu: string[];
  busy: boolean;
  daHoanThanh: boolean;
  coTheIn: boolean;
  loi: string;
  onClose: () => void;
  onLuu: () => void;
  onDuyet: () => void;
  onHoanThanh: () => void;
  onIn: () => void;
  onVeLich: () => void;
}

const NHAN_DUYET = { unapproved: "Chưa duyệt", current: "Đã duyệt", changed: "Đã sửa sau khi duyệt" } as const;
const BTN_VANG_TO = "rounded-md bg-emr-vang px-4 py-2 text-sm font-semibold text-ef-chu hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50";

function Buoc({ so, xong, tieuDe, children }: { so: number; xong: boolean; tieuDe: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${xong ? "bg-ef-xanh text-white" : "bg-ef-nen text-ef-phu ring-1 ring-ef-vien"}`}>
        {xong ? "✓" : so}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-[13px] font-semibold text-ef-chu">{tieuDe}</p>
        {children}
      </div>
    </li>
  );
}

/**
 * Hộp kết thúc lượt khám: gom các bước đóng một phiếu vào một chỗ, theo đúng thứ tự
 * Lưu → Kiểm tra và duyệt → Hoàn thành khám → In ngay. Thay cho khung "Duyệt theo từng phần" và 3 nút trạng thái cũ ở đầu trang.
 */
export function KetThucLuotDialog(props: Props) {
  const { mucDich, phan, revision, chuaLuu, conXem, thieu, busy, daHoanThanh, coTheIn, loi } = props;
  // Ghi lại phiên bản đã xác nhận: lưu xong phiên bản mới thì phải xác nhận lại (tính ra, không setState trong effect)
  const [revKiemTra, setRevKiemTra] = useState<{ rev: number | null } | null>(null);
  const daKiemTra = revKiemTra !== null && revKiemTra.rev === revision;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Đóng qua dialog.close() để focus trả về nút đã mở; onClose của dialog gọi props.onClose
  const dong = () => ref.current?.close();
  const conPhanChuaDuyet = phan.filter((item) => item.state !== "current");
  const duyetDu = phan.length > 0 && conPhanChuaDuyet.length === 0;
  const canXacNhan = !duyetDu;
  const khoaNut = busy || chuaLuu || (canXacNhan && !daKiemTra) || (canXacNhan && thieu.length > 0);

  return (
    <dialog
      ref={ref}
      onClose={props.onClose}
      onCancel={(event) => { if (busy) event.preventDefault(); }}
      aria-labelledby="ket-thuc-tieu-de"
      className="m-auto w-[34rem] max-w-[95vw] rounded-lg border border-ef-vien p-0 text-ef-chu shadow-xl backdrop:bg-ef-dam/40"
    >
      <h2 id="ket-thuc-tieu-de" className="bg-emr-dai px-5 py-2.5 text-[15px] font-semibold text-white">
        {daHoanThanh ? "Lượt khám đã hoàn thành" : mucDich === "in" ? "Duyệt phiếu để in" : "Hoàn thành khám"}
      </h2>

      {daHoanThanh ? (
        <div className="space-y-3 p-5 text-sm">
          <p role="status">✓ Phiếu đã lưu, đã duyệt đủ các phần và đã khóa (chỉ đọc){revision ? `, phiên bản hồ sơ ${revision}` : ""}.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BTN_OUTLINE} onClick={dong}>Đóng</button>
            <button type="button" className={BTN_OUTLINE} onClick={props.onVeLich}>← Về lịch khám</button>
            <button type="button" className={`${BTN_NGOC} px-4 py-2 text-sm`} onClick={props.onIn} disabled={!coTheIn}>🖨 In ngay</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 p-5">
          <ol className="space-y-4">
            <Buoc so={1} xong={!chuaLuu && revision !== null} tieuDe="Lưu phiếu và chỉ định">
              {chuaLuu ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-xem">⚠ Còn thay đổi chưa lưu.</span>
                  <button type="button" className={BTN_OUTLINE} onClick={props.onLuu} disabled={busy}>{busy ? "Đang lưu…" : "Lưu ngay"}</button>
                </div>
              ) : (
                <p className="text-xs text-ef-phu">Đã lưu{revision ? ` · phiên bản ${revision}` : ""}.</p>
              )}
            </Buoc>

            <Buoc so={2} xong={duyetDu} tieuDe="Kiểm tra và duyệt">
              <ul className="space-y-1">
                {phan.map((item) => (
                  <li key={item.scope} className="flex items-center justify-between gap-2 text-[13px]">
                    <span>{item.nhan}</span>
                    <span className={`rounded-full px-2 text-[11px] ${item.state === "current" ? "bg-ef-xanh/10 text-ef-xanh" : "bg-xem-nhat text-xem"}`}>{NHAN_DUYET[item.state]}</span>
                  </li>
                ))}
              </ul>
              {conXem > 0 && <p className="text-xs text-xem">⚠ Còn {conXem} chỗ AI chưa chắc trên phiếu. Nên xem lại trước khi duyệt.</p>}
              {canXacNhan && thieu.length > 0 && (
                <div role="status" className="rounded-md border border-xem bg-xem-nhat px-3 py-2 text-xs text-xem">
                  <p className="font-semibold">Còn thiếu:</p>
                  <ul className="list-disc pl-5">{thieu.map((muc) => <li key={muc}>{muc}</li>)}</ul>
                </div>
              )}
              {canXacNhan && (
                <label className="flex items-start gap-2 text-xs">
                  <input type="checkbox" checked={daKiemTra} onChange={(event) => setRevKiemTra(event.target.checked ? { rev: revision } : null)} disabled={busy || chuaLuu} className="mt-0.5 accent-ef-xanh" />
                  Tôi đã kiểm tra nội dung các phần trên và các điểm AI đánh dấu.
                </label>
              )}
            </Buoc>

            <Buoc so={3} xong={false} tieuDe={mucDich === "in" ? "In phiếu" : "Hoàn thành khám rồi in"}>
              <p className="text-xs text-ef-phu">
                {mucDich === "in"
                  ? "Duyệt xong thì In ngay. Lượt khám vẫn ở trạng thái hiện tại, có thể sửa tiếp."
                  : "Hoàn thành khám sẽ khóa phiếu (chỉ đọc). Sau đó có thể In ngay."}
              </p>
            </Buoc>
          </ol>

          {loi && <p role="alert" className="rounded-md border border-ef-do bg-ef-do-nhat px-3 py-2 text-xs text-ef-do">{loi}</p>}

          <div className="flex flex-wrap justify-end gap-2 border-t border-ef-vien pt-3">
            <button type="button" className={BTN_OUTLINE} onClick={dong} disabled={busy}>Hủy</button>
            {mucDich === "in" ? (
              <button type="button" className={`${BTN_NGOC} px-4 py-2 text-sm`} onClick={duyetDu ? props.onIn : props.onDuyet} disabled={duyetDu ? !coTheIn : khoaNut}>
                {duyetDu ? "🖨 In ngay" : "Duyệt để in"}
              </button>
            ) : (
              <>
                {!duyetDu && (
                  <button type="button" className={BTN_OUTLINE} onClick={props.onDuyet} disabled={khoaNut} title="Duyệt nhưng chưa khóa phiếu, ví dụ để in trước rồi chờ kết quả">
                    Chỉ duyệt
                  </button>
                )}
                <button type="button" className={BTN_VANG_TO} onClick={props.onHoanThanh} disabled={khoaNut}>
                  {busy ? "Đang xử lý…" : duyetDu ? "Hoàn thành khám" : "Duyệt và hoàn thành khám"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
