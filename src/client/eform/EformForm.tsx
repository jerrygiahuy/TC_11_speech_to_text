"use client";

import { useState } from "react";
import { MO_PHONG, useEform } from "@/client/eform/EformContext";
import {
  BTN_NGOC,
  BTN_OUTLINE,
  BTN_VANG,
  FieldLabel,
  KHUNG,
  LINK_THU_VIEN,
  NHOM,
  RADIO,
  RADIO_O,
  RadioField,
  TD,
  TH,
  anchorId,
  ReadonlyItem,
  Section,
  SourceBadge,
  TextBox,
  ThuVienButton,
  inputClass,
} from "@/client/eform/fields";
import { IcdField, IcdMultiField } from "@/client/eform/IcdField";
import { BangLichSu, BangThuocDaDung } from "@/client/eform/BangKhaiThac";
import { MauCauPanel } from "@/client/eform/MauCauPanel";
import type { DongThuocDangDung, KetQuaTheoNgay, SinhHieu, VungKham } from "@/shared/eform/types";

const CO_KHONG = ["Có", "Không"];
/**
 * Bảng "Thông tin khai thác" (lịch sử tiền sử, bệnh sử, dị ứng, thuốc các lần khám trước, kèm Copy và ✨ AI tóm tắt).
 * Bật lại từ 16/12/2026 để phiếu đủ trường như phiếu gốc; đổi thành false là ẩn, code giữ nguyên.
 */
const HIEN_THONG_TIN_KHAI_THAC = true;

/** Số đo null là chưa đo: để trống, ô chỉ đọc tự hiện "—" */
const soDo = (value: number | null): string => (value === null ? "" : String(value));

/** BMI 2 chữ số thập phân như EMR; để trống khi thiếu chiều cao hoặc cân nặng */
function tinhBmi({ chieu_cao, can_nang }: SinhHieu): string {
  if (!chieu_cao || !can_nang || chieu_cao <= 0 || can_nang <= 0) return "";
  const m = chieu_cao / 100;
  return (can_nang / (m * m)).toFixed(2);
}

/** Số ngày kết quả hiện sẵn, còn lại nằm sau nút "Xem thêm" */
const SO_NGAY_HIEN = 5;

function KetQuaGroup({ title, items, extra }: { title: string; items: KetQuaTheoNgay[]; extra?: React.ReactNode }) {
  const [hetNgay, setHetNgay] = useState(false);
  const hien = hetNgay ? items : items.slice(0, SO_NGAY_HIEN);
  return (
    <div className={KHUNG}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-ef-chu">
          {title}
          {items.length > 0 && <SourceBadge nguon="cu" />}
        </span>
        {extra}
      </div>
      {items.length === 0 && <p className="text-[13px] text-ef-phu">Chưa có kết quả.</p>}
      <div className="space-y-1">
        {hien.map((group) => (
          <details key={group.ngay} className="group text-[13px]">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-sm bg-emr-dai px-3 py-1.5 font-semibold tabular-nums text-white">
              {group.ngay}
              <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
            </summary>
            <ul className="space-y-0.5 border border-t-0 border-emr-khung bg-white px-3 py-1.5">
              {group.muc.map((item) => (
                <li key={item.ten}>
                  <span className="text-ef-phu">{item.ten}:</span> {item.ket_qua}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      {!hetNgay && items.length > SO_NGAY_HIEN && (
        <div className="mt-1.5 text-center">
          <button type="button" className={`${LINK_THU_VIEN} font-medium`} onClick={() => setHetNgay(true)}>
            <span aria-hidden>⌄</span> Xem thêm
          </button>
        </div>
      )}
    </div>
  );
}

function DateField({ id, label, type, icon }: { id: string; label: string; type: "date" | "datetime-local"; icon?: React.ReactNode }) {
  const { get, edit } = useEform();
  const field = get(id);
  return (
    <label id={anchorId(id)} className="block scroll-mt-44">
      <span className="mb-1 block">
        <FieldLabel id={id} label={label} nguon={field.nguon} />
      </span>
      <span className="relative block">
        {icon && <span aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ef-phu">{icon}</span>}
        <input type={type} value={field.value} onChange={(e) => edit(id, e.target.value)} className={`${inputClass(field.nguon)}${icon ? " pl-8" : ""}`} />
      </span>
    </label>
  );
}

/** Ô khám có nút "Mở thư viện tham khảo": tick câu trong hộp chọn rồi chèn vào ô */
function OKhamCoThuVien({ id, label, vung }: { id: string; label: string; vung: VungKham }) {
  const [open, setOpen] = useState(false);
  return (
    <TextBox
      id={id}
      label={label}
      rows={4}
      actions={
        <button type="button" className={LINK_THU_VIEN} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <span aria-hidden>☰</span> Mở thư viện tham khảo
        </button>
      }
    >
      {open && <MauCauPanel vung={vung} onDong={() => setOpen(false)} />}
    </TextBox>
  );
}

const TRONG_THUOC: DongThuocDangDung = { ten: "", ham_luong: "", cach_dung: "" };

/** Thuốc đang dùng: hỏi có hay không (chưa hỏi thì không nút nào được chọn), có thì nhập danh sách thuốc */
function ThuocDangDung() {
  const { get, edit, thuoc, datThuoc } = useEform();
  const giaTri = get("thuoc_dang_dung").value;
  // Có dòng thuốc mà chưa chọn có/không thì coi như "NB có"
  const co = giaTri === "NB có" || (giaTri === "" && thuoc.length > 0);
  const sua = (index: number, khoa: keyof DongThuocDangDung, value: string) =>
    datThuoc(thuoc.map((row, i) => (i === index ? { ...row, [khoa]: value } : row)));
  const chon = (value: string) => {
    edit("thuoc_dang_dung", value);
    if (value === "NB không có") datThuoc([]);
  };
  return (
    <div className={`space-y-2 ${KHUNG}`}>
      <fieldset id={anchorId("thuoc_dang_dung")} className="scroll-mt-44">
        <legend className="mb-1.5">
          <FieldLabel id="thuoc_dang_dung" label="Thuốc hiện đang dùng (Bao gồm cả thuốc kê đơn và không kê đơn)" nguon={get("thuoc_dang_dung").nguon} />
        </legend>
        <div className="flex flex-wrap gap-2">
          {[["NB không có", "NB không có thuốc đang dùng"], ["NB có", "NB có thuốc đang dùng"]].map(([option, nhan]) => (
            <label key={option} className={RADIO}>
              <input type="radio" name="thuoc_dang_dung" checked={(co ? "NB có" : giaTri) === option} onChange={() => chon(option)} className="accent-ef-xanh" />
              {nhan}
            </label>
          ))}
        </div>
      </fieldset>
      {co && (
        <div className="space-y-2 rounded-sm border border-emr-khung p-2" aria-label="Danh sách thuốc đang dùng">
          {thuoc.length === 0 && <p className="text-center text-[13px] text-ef-phu">Không có thông tin thuốc đã dùng</p>}
          {thuoc.map((row, index) => (
            <div key={index} className="grid gap-2 rounded-md border border-ef-vien bg-white p-2 md:grid-cols-[2fr_1fr_2fr_auto]">
              <input aria-label={`Tên thuốc ${index + 1}`} placeholder="Tên thuốc" value={row.ten} onChange={(e) => sua(index, "ten", e.target.value)} className={inputClass(null)} />
              <input aria-label={`Hàm lượng ${index + 1}`} placeholder="Hàm lượng" value={row.ham_luong} onChange={(e) => sua(index, "ham_luong", e.target.value)} className={inputClass(null)} />
              <input aria-label={`Cách dùng ${index + 1}`} placeholder="Cách dùng, ghi chú" value={row.cach_dung} onChange={(e) => sua(index, "cach_dung", e.target.value)} className={inputClass(null)} />
              <button type="button" className={BTN_OUTLINE} onClick={() => datThuoc(thuoc.filter((_, i) => i !== index))}>
                Xóa
              </button>
            </div>
          ))}
          <div className="text-center">
            <button type="button" className={BTN_NGOC} onClick={() => datThuoc([...thuoc, { ...TRONG_THUOC }])}>
              + Thêm thuốc
            </button>
          </div>
        </div>
      )}
      {co && HIEN_THONG_TIN_KHAI_THAC && (
        <BangThuocDaDung
          onCopy={(row) => {
            datThuoc([...thuoc, { ten: row.ten_thuoc, ham_luong: row.lieu, cach_dung: row.duong_dung }]);
          }}
        />
      )}
    </div>
  );
}

function DanhGiaChung() {
  const { data, get, edit, append, notify } = useEform();
  const { ca, tuyChon } = data;
  const sh = ca.sinh_hieu;
  const diUng = get("di_ung");
  const loaiDiUng = get("di_ung_loai");
  const dangChon = loaiDiUng.value ? loaiDiUng.value.split(",") : [];

  const toggleLoai = (loai: string) => {
    const next = dangChon.includes(loai) ? dangChon.filter((item) => item !== loai) : [...dangChon, loai];
    edit("di_ung_loai", next.join(","));
  };

  return (
    <Section title="1. Đánh giá chung">
      {/* Sinh hiệu chỉ đọc (từ phiếu điều dưỡng), xếp lưới 5 cột đúng thứ tự trên EMR */}
      <div className={`grid gap-x-5 gap-y-3 sm:grid-cols-3 xl:grid-cols-5 ${KHUNG}`} aria-label="Sinh hiệu từ phiếu điều dưỡng">
        <ReadonlyItem label="Mạch" donVi="nhịp/phút" value={soDo(sh.mach)} />
        <ReadonlyItem label="Nhiệt độ" donVi="độ C" value={soDo(sh.nhiet_do)} />
        <ReadonlyItem label="Huyết áp" donVi="mmHg" value={sh.ha_tam_thu === null || sh.ha_tam_truong === null ? "" : `${sh.ha_tam_thu}/${sh.ha_tam_truong}`} />
        <ReadonlyItem label="SpO2" donVi="%" value={soDo(sh.spo2)} />
        <ReadonlyItem label="Nhịp thở" donVi="lần/phút" value={soDo(sh.nhip_tho)} />
        <ReadonlyItem label="Chiều cao (cm)" value={soDo(sh.chieu_cao)} />
        <ReadonlyItem label="Cân nặng (kg)" value={soDo(sh.can_nang)} />
        <ReadonlyItem label="BMI" value={tinhBmi(sh)} />
        <div className="hidden xl:col-span-2 xl:block" />
        <div className="sm:col-span-1 xl:col-span-2">
          <ReadonlyItem label="Phòng khám" value={ca.phong_kham} />
        </div>
        <div className="sm:col-span-1 xl:col-span-2">
          <ReadonlyItem label="Bác sĩ khám" value={ca.bac_si_kham} />
        </div>
        <DateField id="thoi_gian_kham" label="Thời gian khám" type="datetime-local" icon="🕒" />
      </div>

      <RadioField id="noi_gioi_thieu" label="Nơi giới thiệu" options={["Cơ quan y tế", "Tự đến"]} />

      <TextBox id="ly_do" label="Lý do đến khám" bcyt />

      <div className={NHOM}>
        <FieldLabel label="Tiền sử bệnh" />
        <TextBox id="tien_su_ban_than" label="Bản thân" ariaLabel="Tiền sử bản thân">
          {HIEN_THONG_TIN_KHAI_THAC && (
            <BangLichSu targetId="tien_su_ban_than" targetLabel="Tiền sử bệnh" rows={ca.lich_su.tien_su_ban_than} columnLabel="Tiền sử bệnh" />
          )}
        </TextBox>
        <TextBox id="tien_su_gia_dinh" label="Gia đình" ariaLabel="Tiền sử gia đình">
          {HIEN_THONG_TIN_KHAI_THAC && (
            <BangLichSu targetId="tien_su_gia_dinh" targetLabel="Tiền sử bệnh của người thân" rows={ca.lich_su.tien_su_gia_dinh} columnLabel="Tiền sử bệnh" />
          )}
        </TextBox>
      </div>

      <div className={`space-y-2 ${KHUNG}`}>
        {HIEN_THONG_TIN_KHAI_THAC && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ef-chu">Thông tin khai thác tiền sử dị ứng</span>
              {ca.lich_su.di_ung.length > 0 && <SourceBadge nguon="cu" />}
            </div>
            {ca.lich_su.di_ung.length > 0 && (
              <div className="overflow-x-auto rounded-md border border-ef-vien">
                <table className="w-full min-w-[36rem] border-collapse text-[13px]">
                  <thead>
                    <tr>
                      {["Ngày cập nhật", "Loại phiếu", "Loại dị ứng", "Thông tin", "Người cập nhật", ""].map((head) => (
                        <th key={head} className={TH}>
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ca.lich_su.di_ung.map((row) => (
                      <tr key={`${row.ngay}-${row.loai_phieu}`} className="[&:last-child>td]:border-b-0">
                        <td className={`${TD} whitespace-nowrap tabular-nums`}>{row.ngay}</td>
                        <td className={TD}>{row.loai_phieu}</td>
                        <td className={TD}>{row.loai}</td>
                        <td className={TD}>{row.thong_tin}</td>
                        <td className={TD}>{row.nguoi}</td>
                        <td className={`${TD} text-right`}>
                          <button type="button" className={BTN_OUTLINE} onClick={() => append("di_ung_mo_ta", row.thong_tin, "cu")}>
                            Copy
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="text-right">
              <button type="button" className={BTN_VANG} onClick={() => notify(MO_PHONG)}>
                Lấy LS dị ứng từ ViHC
              </button>
            </div>
          </>
        )}
        <RadioField id="di_ung" label="⚠ Tiền sử dị ứng" options={["Có", "Không", "Không xác định"]} />
        {!diUng.value && <p className="text-xs text-xem">⚠ Chưa chọn tiền sử dị ứng.</p>}
        {diUng.value === "Có" && (
          <>
            <fieldset id={anchorId("di_ung_loai")} className="scroll-mt-44">
              <legend className="mb-1">
                <FieldLabel id="di_ung_loai" label="Loại dị ứng" nguon={loaiDiUng.nguon} />
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {tuyChon.loai_di_ung.map((loai) => (
                  <label key={loai} className={RADIO_O}>
                    <input type="checkbox" checked={dangChon.includes(loai)} onChange={() => toggleLoai(loai)} className="accent-ef-xanh" />
                    {loai}
                  </label>
                ))}
              </div>
            </fieldset>
            <TextBox id="di_ung_mo_ta" label="Mô tả dị ứng" rows={1} />
          </>
        )}
      </div>

      <TextBox id="benh_su" label="Bệnh sử" rows={4} bcyt>
        {HIEN_THONG_TIN_KHAI_THAC && (
          <BangLichSu targetId="benh_su" targetLabel="Bệnh sử" rows={ca.lich_su.benh_su} columnLabel="Bệnh sử" />
        )}
      </TextBox>

      <ThuocDangDung />

      <div className={NHOM}>
        <FieldLabel label="Khám lâm sàng" bcyt />
        <OKhamCoThuVien id="kham_toan_than" label="Khám toàn thân" vung="toan_than" />
        <TextBox id="kham_chuyen_khoa" label="Khám chuyên khoa" rows={3} actions={<ThuVienButton id="kham_chuyen_khoa" />} />
        <OKhamCoThuVien id="kham_tim_mach_ho_hap" label="Khám tim mạch, hô hấp" vung="tim_mach_ho_hap" />
        <TextBox id="kham_khac" label="Khám các bộ phận khác" actions={<ThuVienButton id="kham_khac" />} />
      </div>

      <IcdField id="icd_ban_dau" moTaId="mo_ta_ban_dau" label="Chẩn đoán ban đầu" />

      <div className={NHOM}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FieldLabel label="Xét nghiệm, thăm dò" />
          <button type="button" className={BTN_VANG} onClick={() => notify(MO_PHONG)}>
            Lấy kết quả mới nhất
          </button>
        </div>
        <KetQuaGroup title="Kết quả xét nghiệm" items={ca.xet_nghiem} />
        <KetQuaGroup
          title="Kết quả chẩn đoán hình ảnh"
          items={ca.chan_doan_hinh_anh}
          extra={
            <button type="button" className={BTN_NGOC} onClick={() => notify(MO_PHONG)}>
              Xem tất cả hình ảnh
            </button>
          }
        />
        <KetQuaGroup
          title="Kết quả cận lâm sàng"
          items={ca.can_lam_sang}
          extra={ca.dong_bo_cls ? <span className="text-xs text-ef-phu">Đồng bộ lần cuối lúc {ca.dong_bo_cls}</span> : undefined}
        />
        <TextBox id="ghi_chu_kq" label="Các xét nghiệm, thăm dò chính" bcyt />
      </div>

      <div className={`flex flex-wrap items-center gap-2 ${KHUNG}`}>
        <span className="text-[13px] font-semibold text-ef-chu">Thông tin chẩn đoán xác định từ OH</span>
        <button type="button" className={BTN_VANG} onClick={() => notify(MO_PHONG)}>
          Lấy kết quả mới nhất
        </button>
        <span className="w-full text-center text-[13px] text-ef-phu">{ca.chan_doan_oh || "Không có kết quả"}</span>
      </div>

      <IcdField id="icd_ra_vien" moTaId="mo_ta_ra_vien" label="Chẩn đoán ra viện" />
      <IcdMultiField
        id="icd_kem_theo"
        label="Chẩn đoán kèm theo"
        loaiTru={[get("icd_ban_dau").value, get("icd_ra_vien").value].filter(Boolean)}
      />
      <RadioField id="da_xu_ly" label="Đã xử lý (thuốc, chăm sóc)" options={CO_KHONG} />
    </Section>
  );
}

function DieuTri() {
  const { data, get } = useEform();
  return (
    <Section title="2. Điều trị">
      <TextBox id="huong_dieu_tri" label="Hướng điều trị" bcyt actions={<ThuVienButton id="huong_dieu_tri" />} />
      <TextBox id="loi_dan" label="Lời dặn & theo dõi" bcyt actions={<ThuVienButton id="loi_dan" />} />
      <div className="grid gap-4 md:grid-cols-2">
        <RadioField id="hen_tai_kham" label="Hẹn tái khám" options={CO_KHONG} />
        {get("hen_tai_kham").value === "Có" && (
          <div className="space-y-1">
            <DateField id="ngay_tai_kham" label="Ngày tái khám" type="date" />
            {!get("ngay_tai_kham").value && <p className="text-xs text-xem">⚠ Đã chọn hẹn tái khám nhưng chưa nhập ngày.</p>}
          </div>
        )}
      </div>
      <RadioField id="tinh_trang_ra_vien" label="Tình trạng người bệnh ra viện" options={data.tuyChon.tinh_trang_ra_vien} />
    </Section>
  );
}

function ThongTinKhac({ noiSoiEnabled }: { noiSoiEnabled: boolean }) {
  const { data, get, edit, notify } = useEform();
  const uyQuyen = get("bs_uy_quyen");
  const noiSoi = get("chuyen_noi_soi");
  return (
    <Section title="3. Thông tin khác">
      <div className={`space-y-2.5 text-[13px] ${KHUNG}`}>
        <p className="font-semibold text-ef-chu">Bác sĩ chính: {data.ca.bac_si_chinh}</p>
        <p className="flex flex-wrap items-center gap-1.5 font-semibold text-ef-chu">
          Bác sĩ được ủy quyền khám: {uyQuyen.value || "N/A"}
          <button type="button" className={BTN_VANG} onClick={() => notify(MO_PHONG)}>
            Chỉnh sửa ủy quyền khám
          </button>
        </p>
      </div>
      <div className={KHUNG}>
        <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px] font-semibold text-ef-chu has-disabled:cursor-not-allowed">
          Chuyển Nội Soi:
          <input
            type="checkbox"
            disabled={!noiSoiEnabled}
            checked={noiSoi.value === "Có"}
            onChange={(e) => edit("chuyen_noi_soi", e.target.checked ? "Có" : "")}
            className="size-5 accent-ef-xanh"
          />
        </label>
        <p className="mt-1 text-xs text-ef-chu">Bác sĩ vui lòng chọn <strong>Chờ KQ CLS</strong> để khu vực nội soi có thể tiếp nhận bệnh nhân</p>
      </div>
      <RadioField id="xn_benh_tat" label="Xác nhận bệnh tật:" options={CO_KHONG} />
      <RadioField id="xn_bhxh" label="Xác nhận nghỉ việc hưởng BHXH:" options={CO_KHONG} />
    </Section>
  );
}

export function EformForm({ noiSoiEnabled }: { noiSoiEnabled: boolean }) {
  return (
    <>
      <DanhGiaChung />
      <DieuTri />
      <ThongTinKhac noiSoiEnabled={noiSoiEnabled} />
    </>
  );
}
