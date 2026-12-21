"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { luuLuotThu } from "@/client/api";
import { approveScopes, docHoSo, luuHoSo, transitionEncounter, type ClinicalResponse } from "@/client/clinical-api";
import { BanIn } from "@/client/eform/BanIn";
import { BaoCaoDialog } from "@/client/eform/BaoCaoDialog";
import { ChiDinhTab } from "@/client/eform/ChiDinhTab";
import type { EncounterBridge } from "@/client/eform/encounter-bridge";
import { EformContext, type EformApi } from "@/client/eform/EformContext";
import { EformForm } from "@/client/eform/EformForm";
import { EformHeader } from "@/client/eform/EformHeader";
import { BTN_NGOC, BTN_OUTLINE, BcytTag, SourceBadge, anchorId } from "@/client/eform/fields";
import { splitCodes } from "@/client/eform/IcdField";
import { KetThucLuotDialog } from "@/client/eform/KetThucLuotDialog";
import { thieuKhiDuyet } from "@/client/eform/thieu-khi-duyet";
import { RecordingSessions } from "@/client/eform/RecordingSessions";
import { anchorChiDinh, lapDanhSachChoCanXem, type DichDen } from "@/client/eform/cho-can-xem";
import { TroLyAi, type TabId } from "@/client/eform/TroLyAi";
import type { DongChiDinh, DongThuoc, KetQuaDien } from "@/shared/eform/dien-phieu";
import { demLuot } from "@/shared/eform/do-luong";
import { ghepGoiY } from "@/shared/eform/thoi-quen";
import { ghepAiKhongGhiDe } from "@/shared/eform/ghep-ai";
import type { DongThuocDangDung, EformData, KichBan, Nguon, Truong } from "@/shared/eform/types";
import { approvalState, requiredApprovalScopes, type ApprovalScope } from "@/shared/clinical/approvals";
import { projectEform } from "@/shared/clinical/eform";
import type { Encounter } from "@/shared/clinical/types";
import type { ClinicalExtraction } from "@/shared/clinical/api";
import type { InputMode } from "@/shared/metrics";

const TRANG_THAI_NOI_SOI = "Chờ KQ CLS";
const TRANG_THAI_DANG_KHAM = "Đang khám";
/** Trạng thái này khóa phiếu (chỉ đọc). Chỉ vào được qua hộp Hoàn thành khám, sau khi các phần cần duyệt đều đã duyệt */
const TRANG_THAI_HOAN_THANH = "Hoàn thành khám";
const KHONG_CHI_DINH: DongChiDinh[] = [];
const KHONG_THUOC: DongThuoc[] = [];
const KHONG_THUOC_DANG_DUNG: DongThuocDangDung[] = [];
/** Nút trắng chữ đậm trên nền xanh đậm của thanh đáy */
const BTN_TRANG = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-white px-4 py-1.5 text-[13px] font-medium text-ef-chu hover:bg-ef-nen disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
/** Nút vàng to của hàng trên thanh đáy (Lưu, lên đầu trang) */
const BTN_VANG_LON = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emr-vang px-4 py-2 text-sm font-bold text-ef-chu hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const EMPTY: Truong = { value: "", nguon: null };
/** Chiều cao header và thanh dưới đáy (màn rộng): giá trị mặc định, được đo lại bằng ResizeObserver rồi ghi đè trên khung, để cột Trợ lý AI ghim vừa khoảng giữa */
const KHUNG = { "--cao-dau": "5.75rem", "--cao-day": "6.5rem" } as CSSProperties;

const TABS: { id: TabId; nhan: string }[] = [
  { id: "phieu", nhan: "Phiếu khám" },
  { id: "chi_dinh", nhan: "Chỉ định dịch vụ" },
];

type TrangThai = ReturnType<typeof projectEform>["trangThai"];

function scopeLabel(record: Encounter, scope: ApprovalScope): string {
  if (scope === "initial_note") return "Phiếu khám ban đầu";
  if (scope === "conclusion") return "Kết luận";
  if (scope === "summary") return "Tóm tắt buổi khám";
  const item = record.chi_dinh.items.find((row) => `service_order:${row.id}` === scope);
  return `Chỉ định: ${item?.danh_muc.display || item?.noi_dung.ten_dich_vu || "dịch vụ"}`;
}

/** Số dòng chỉ định, thuốc AI đã thêm và số dòng khớp chắc danh mục lúc thêm (chỉ còn dùng cho trang trình diễn) */
interface DongAi {
  tong: number;
  khop: number;
}

/** Một lượt thử: từ lúc bắt đầu nói, gõ hoặc nạp câu mẫu đến lần bấm Lưu đầu tiên sau khi AI điền */
interface Luot {
  batDau: number | null;
  kieuNhap: InputMode;
  tuCaMau: boolean;
  provider: string;
  /** Phiếu mẫu đã gọi gần nhất trong lượt */
  mauId: string | null;
  /** Đã ghi số đo; muốn thử lượt mới thì tải lại trang */
  daGhi: boolean;
}

function initFields(values: Record<string, string>): Record<string, Truong> {
  return Object.fromEntries(
    Object.entries(values).map(([id, value]) => [id, { value, nguon: value ? ("cu" as const) : null }]),
  );
}

/** Sửa tay vào dữ liệu cũ hoặc phần AI thêm thì chuyển thành "Đã sửa" */
function afterEdit(nguon: Nguon | null | undefined): Nguon {
  return nguon === "cu" || nguon === "ai" || nguon === "xem" || nguon === "sua" ? "sua" : "bs";
}

function nowText(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/**
 * Trạng thái lúc mở phiếu. Trang /trinh-dien truyền kichBan: kiểu 1 mở ra đã có nháp AI (server đổ sẵn),
 * kiểu 2 và 3 đã chọn sẵn chẩn đoán; kiểu 2 mở thẳng tab Đơn thuốc.
 */
function trangThaiDau(data: EformData, kichBan?: KichBan) {
  const fields = initFields(data.ca.gia_tri);
  const td = data.trinhDien;
  if (td && (kichBan === 2 || kichBan === 3)) {
    const ten = data.icd10.find((item) => item.ma === td.icd)?.ten ?? "";
    fields.icd_ra_vien = { value: td.icd, nguon: "bs" };
    fields.mo_ta_ra_vien = { value: ten, nguon: "bs" };
  }
  if (td && kichBan === 1) {
    const kq = { ...td.phieuMau, donThuoc: [] };
    const them = [...kq.chiDinh, ...kq.donThuoc];
    return {
      fields: ghepAiKhongGhiDe(fields, kq.truong),
      chiDinh: kq.chiDinh,
      donThuoc: kq.donThuoc,
      ketQua: kq,
      dongAi: { tong: them.length, khop: them.filter((row) => row.nguon === "ai").length },
      tab: "phieu" as TabId,
    };
  }
  return { fields, chiDinh: KHONG_CHI_DINH, donThuoc: KHONG_THUOC, ketQua: null, dongAi: { tong: 0, khop: 0 }, tab: "phieu" as TabId };
}

/**
 * Màn phiếu khám. Trong một lượt khám thật, `bridge` do EncounterWorkspace cấp: hồ sơ, phiên bản và điều phối ghi âm đều ở đó.
 * Không có `bridge` (trang /trinh-dien) thì màn chỉ để trình diễn, không ghi hồ sơ.
 */
export function EformScreen({ data, kichBan, bridge, returnTo }: { data: EformData; kichBan?: KichBan; bridge?: EncounterBridge; returnTo?: string }) {
  const [dau] = useState(() => trangThaiDau(data, kichBan));
  const record = bridge?.response.record ?? null;
  const clinical = record ? { id: record.id, revision: record.revision } : null;
  const [clinicalError, setClinicalError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const saveLock = useRef(false);
  const [summary, setSummary] = useState("");
  const [lastExtraction, setLastExtraction] = useState<ClinicalExtraction | null>(null);
  const [clinicalInfo, setClinicalInfo] = useState("");
  const [noServices, setNoServices] = useState(false);
  // Phiếu AI nhắc chỉ định nhưng chưa nêu dịch vụ: `co_chi_dinh` với danh sách trống, giữ nguyên khi lưu (04, ca 013).
  const [coChiDinhTrong, setCoChiDinhTrong] = useState(false);
  const [fields, setFields] = useState(dau.fields);
  const [chiDinh, setChiDinh] = useState(dau.chiDinh);
  const [donThuoc] = useState(dau.donThuoc);
  const [thuoc, setThuoc] = useState<DongThuocDangDung[]>(KHONG_THUOC_DANG_DUNG);
  // Dữ liệu lúc Lưu gần nhất (ban đầu là lúc mở phiếu); khác tham chiếu nghĩa là có thay đổi chưa Lưu
  const [banLuu, setBanLuu] = useState(() => ({ fields, chiDinh, donThuoc, thuoc, trangThai: data.ca.trang_thai, summary: "", noServices: false, clinicalInfo: "" }));
  const [ketQua, setKetQua] = useState<KetQuaDien | null>(dau.ketQua);
  const [dongAi, setDongAi] = useState<DongAi>(dau.dongAi);
  const [luot, setLuot] = useState<Luot>({
    batDau: null,
    kieuNhap: "go",
    tuCaMau: false,
    provider: data.provider,
    mauId: null,
    daGhi: false,
  });
  const [tab, setTab] = useState<TabId>(dau.tab);
  const [trangThai, setTrangThai] = useState(data.ca.trang_thai);
  const [lastEdit, setLastEdit] = useState(data.ca.chinh_sua_cuoi);
  const [expanded, setExpanded] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [ketThuc, setKetThuc] = useState<null | "hoan_thanh" | "in">(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hydrated = useRef(false);

  const khungRef = useRef<HTMLDivElement>(null);
  const dayRef = useRef<HTMLDivElement>(null);
  // Đo header ghim và thanh đáy thật rồi ghi vào biến CSS trên khung
  useEffect(() => {
    const khung = khungRef.current;
    if (!khung || typeof ResizeObserver === "undefined") return;
    const dau = khung.querySelector<HTMLElement>("[data-ghim-dau]");
    const day = dayRef.current;
    const quan = new ResizeObserver(() => {
      if (dau) khung.style.setProperty("--cao-dau", `${dau.getBoundingClientRect().height}px`);
      if (day) khung.style.setProperty("--cao-day", `${day.getBoundingClientRect().height}px`);
    });
    if (dau) quan.observe(dau);
    if (day) quan.observe(day);
    return () => quan.disconnect();
  }, []);

  const router = useRouter();
  const notify = useCallback((message: string) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  }, []);

  /** Đặt lại toàn bộ phiếu theo bản hồ sơ từ server (lúc mở, sau khi duyệt, đổi trạng thái hoặc quyết định đề xuất AI). */
  const applyLoaded = useCallback((response: ClinicalResponse) => {
    setFields(response.snapshot.fields);
    setSummary(response.record.tom_tat ?? "");
    setLastExtraction(response.latest_ai ?? null);
    setNoServices(response.record.chi_dinh.de_cap === "khong_chi_dinh");
    setCoChiDinhTrong(response.record.chi_dinh.de_cap === "co_chi_dinh");
    setClinicalInfo(response.snapshot.chiDinhLyDo ?? "");
    setChiDinh(response.snapshot.chiDinh);
    setThuoc(response.snapshot.thuocDangDung ?? KHONG_THUOC_DANG_DUNG);
    setTrangThai(response.snapshot.trangThai);
    setBanLuu({ fields: response.snapshot.fields, chiDinh: response.snapshot.chiDinh, donThuoc: [], thuoc: response.snapshot.thuocDangDung ?? KHONG_THUOC_DANG_DUNG, trangThai: response.snapshot.trangThai, summary: response.record.tom_tat ?? "", noServices: response.record.chi_dinh.de_cap === "khong_chi_dinh", clinicalInfo: response.snapshot.chiDinhLyDo ?? "" });
    setKetQua(null);
    setDongAi({ tong: 0, khop: 0 });
    setLastEdit({ nguoi: response.record.audit.updated_by, luc: new Date(response.record.audit.updated_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) });
    setClinicalError("");
  }, []);

  // Lúc mở lượt khám: đổ hồ sơ server vào phiếu một lần. Sau đó phiếu là của bác sĩ; ghi âm làm đổi phiên bản hồ sơ nhưng không đè các ô đang sửa.
  useEffect(() => {
    if (!bridge || hydrated.current) return;
    hydrated.current = true;
    applyLoaded(bridge.response);
  }, [bridge, applyLoaded]);

  const finish = (response: ClinicalResponse) => {
    bridge?.publish(response);
    applyLoaded(response);
  };

  const reloadSaved = async () => {
    if (!clinical || loadingRecord || saving) return;
    setLoadingRecord(true);
    try { finish(await docHoSo(clinical.id)); }
    catch (error) { setClinicalError(error instanceof Error ? error.message : "Không đọc được hồ sơ."); }
    finally { setLoadingRecord(false); }
  };

  const api = useMemo<EformApi>(
    () => ({
      data,
      notify,
      thuoc,
      datThuoc: setThuoc,
      get: (id) => fields[id] ?? EMPTY,
      edit: (id, value) =>
        setFields((prev) => ({ ...prev, [id]: { value, nguon: afterEdit(prev[id]?.nguon) } })),
      put: (id, value, nguon) => setFields((prev) => ({ ...prev, [id]: { value, nguon } })),
      append: (id, text, nguon) =>
        setFields((prev) => {
          const current = prev[id]?.value ?? "";
          return {
            ...prev,
            [id]: { value: current ? `${current}\n${text}` : text, nguon: nguon ?? afterEdit(prev[id]?.nguon) },
          };
        }),
    }),
    [data, fields, notify, thuoc],
  );

  /** Chuyển tab, cuộn tới khối, đặt con trỏ vào ô và nháy viền vài giây để bác sĩ thấy chỗ vừa tới */
  const goToDen = (den: DichDen) => {
    const chiDinhDen = den.loai === "chi_dinh";
    setTab(chiDinhDen ? "chi_dinh" : "phieu");
    // Đợi tab hiện ra rồi mới cuộn và đặt con trỏ vào ô
    setTimeout(() => {
      const el = document.getElementById(chiDinhDen ? anchorChiDinh(den.index) : anchorId(den.id));
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const o = chiDinhDen ? (el.querySelector<HTMLElement>('input[aria-label^="Chọn lại dịch vụ"]') ?? el.querySelector<HTMLElement>("input, select")) : el.querySelector<HTMLElement>("textarea, select, input");
      o?.focus({ preventScroll: true });
      const nhay = ["ring-4", "ring-xem", "ring-offset-2", "rounded-md"];
      el.classList.add(...nhay);
      setTimeout(() => el.classList.remove(...nhay), 3000);
    }, 50);
  };
  const goTo = (id: string) => goToDen({ loai: "truong", id });

  const chuaLuu = fields !== banLuu.fields || thuoc !== banLuu.thuoc || chiDinh !== banLuu.chiDinh || trangThai !== banLuu.trangThai || summary !== banLuu.summary || noServices !== banLuu.noServices || clinicalInfo !== banLuu.clinicalInfo;
  const bridgeSetDirty = bridge?.setDirty;
  useEffect(() => { bridgeSetDirty?.(chuaLuu); }, [chuaLuu, bridgeSetDirty]);
  const khoa = trangThai === TRANG_THAI_HOAN_THANH || record?.status === "hoan_thanh_kham";

  const required = record ? requiredApprovalScopes(record) : [];
  const duyet = record ? required.map((scope) => ({ scope, state: approvalState(record, scope) })) : [];
  const duyetDu = duyet.length > 0 && duyet.every((item) => item.state === "current");
  const printable = record && duyetDu && !chuaLuu ? record : null;
  const banInSnapshot = useMemo(() => (printable ? projectEform(printable) : null), [printable]);
  const printApi = useMemo<EformApi>(() => (banInSnapshot ? { ...api, thuoc: banInSnapshot.thuocDangDung ?? KHONG_THUOC_DANG_DUNG, get: (id) => banInSnapshot.fields[id] ?? EMPTY } : api), [api, banInSnapshot]);

  /** Thao tác ghi lên server: chạy một lần, cập nhật phiên bản hồ sơ và đổ lại phiếu theo kết quả. */
  const runAction = async (fallback: string, action: (current: Encounter) => Promise<ClinicalResponse>, done: string) => {
    if (!bridge || saving || loadingRecord) return;
    setSaving(true); setClinicalError("");
    try {
      finish(await action(bridge.latest().record));
      notify(done);
    } catch (error) { setClinicalError(error instanceof Error ? error.message : fallback); }
    finally { setSaving(false); }
  };

  /** Duyệt mọi phần bắt buộc chưa ở trạng thái "đã duyệt" trên bản hồ sơ mới nhất. */
  const duyetHet = async (): Promise<Encounter | null> => {
    let current = bridge?.latest().record ?? null;
    if (!bridge || !current) return null;
    const can = requiredApprovalScopes(current).filter((scope) => approvalState(current!, scope) !== "current");
    if (can.length) {
      const response = await approveScopes({ id: current.id, expected_revision: current.revision, scopes: can, acknowledged_issues: true });
      finish(response);
      current = response.record;
    }
    return current;
  };

  /** Chạy một chuỗi thao tác của hộp kết thúc lượt khám; lỗi hiện trong hộp. */
  const chayKetThuc = async (fallback: string, work: () => Promise<void>) => {
    if (!bridge || saving || loadingRecord) return;
    setSaving(true); setClinicalError("");
    try { await work(); }
    catch (error) { setClinicalError(error instanceof Error ? error.message : fallback); }
    finally { setSaving(false); }
  };

  const chiDuyet = () => {
    void chayKetThuc("Không duyệt được hồ sơ.", async () => {
      await duyetHet();
      notify("Bác sĩ đã duyệt các phần của phiếu.");
    });
  };

  const hoanThanhKham = () => {
    void chayKetThuc("Không hoàn thành được lượt khám.", async () => {
      const current = await duyetHet();
      if (!current) return;
      finish(await transitionEncounter({ id: current.id, expected_revision: current.revision, action: "complete" }));
      notify("Đã hoàn tất lượt khám.");
    });
  };

  /** Về lịch khám (giữ ngày/kiểu xem qua return_to). Chặn khi còn thay đổi chưa lưu hoặc đang ghi âm, giống lúc đổi trạng thái. */
  const goBack = () => {
    if (chuaLuu) { notify("Phiếu còn thay đổi chưa Lưu. Bấm Lưu trước khi quay lại lịch khám."); return; }
    if (bridge?.recordingActive) { notify("Hãy dừng ghi âm trước khi quay lại lịch khám."); return; }
    if (bridge?.hasUnsavedText?.()) { notify("Còn nội dung nhập chưa che và lưu. Hãy tạo bản nháp hoặc xóa trước khi quay lại."); return; }
    router.push(returnTo ?? "/dashboard");
  };

  const transition = (action: "wait" | "resume") => {
    if (chuaLuu) { notify("Phiếu còn thay đổi chưa Lưu. Bấm Lưu trước khi đổi trạng thái lượt khám."); return; }
    if (bridge?.recordingActive) { notify("Hãy dừng ghi âm trước khi đổi trạng thái lượt khám."); return; }
    if (action === "resume" && fields.chuyen_noi_soi?.value) {
      api.put("chuyen_noi_soi", "", null);
      notify("Đã xóa mục chuyển nội soi vì lượt khám không còn chờ kết quả. Bấm Lưu rồi bấm lại viên “Đang khám”.");
      return;
    }
    const done = { wait: "Lượt khám chuyển sang chờ kết quả. Có thể chuyển sang bệnh nhân khác.", resume: "Đã tiếp tục khám." }[action];
    void runAction("Không đổi được trạng thái lượt khám.", (current) => transitionEncounter({ id: current.id, expected_revision: current.revision, action }), done);
  };

  /** Mở hộp kết thúc lượt khám: xóa lỗi cũ để hộp không hiện lại lỗi của thao tác trước */
  const moKetThuc = (mucDich: "hoan_thanh" | "in") => {
    setClinicalError("");
    setKetThuc(mucDich);
  };

  const changeStatus = (next: string) => {
    if (next === TRANG_THAI_HOAN_THANH) { if (bridge) moKetThuc("hoan_thanh"); return; }
    if (next === TRANG_THAI_NOI_SOI) { if (bridge) transition("wait"); return; }
    if (next === TRANG_THAI_DANG_KHAM && bridge && (record?.status === "cho_kq_cls" || record?.status === "hoan_thanh_kham")) { transition("resume"); return; }
    setTrangThai(next);
    if (fields.chuyen_noi_soi?.value) api.put("chuyen_noi_soi", "", null);
  };

  // Chỉ đếm chỗ bác sĩ thấy và sửa được; tab Đơn thuốc đang ẩn nên không đếm đơn thuốc
  const choCanXem = useMemo(() => lapDanhSachChoCanXem(fields, chiDinh), [fields, chiDinh]);
  const conXem = choCanXem.length;
  const [moDanhSachXem, setMoDanhSachXem] = useState(false);
  const xemRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moDanhSachXem) return;
    const dong = (e: MouseEvent) => { if (!xemRef.current?.contains(e.target as Node)) setMoDanhSachXem(false); };
    document.addEventListener("mousedown", dong);
    return () => document.removeEventListener("mousedown", dong);
  }, [moDanhSachXem]);

  const batDauNhap = (kieuNhap: InputMode, tuCaMau: boolean) =>
    setLuot((prev) =>
      prev.daGhi
        ? prev
        : {
            ...prev,
            batDau: prev.batDau ?? Date.now(),
            kieuNhap: prev.kieuNhap === "noi" ? "noi" : kieuNhap,
            tuCaMau: prev.tuCaMau || tuCaMau,
          },
    );

  /** Ghi số đo lượt thử vào data/sessions/ (chỉ số đếm), hiện ở trang Kết quả thử nghiệm. Trả câu báo thêm */
  const ghiLuot = async (): Promise<string> => {
    if (!ketQua) return "";
    if (luot.daGhi) return "";
    try {
      await luuLuotThu({
        kieu_nhap: luot.kieuNhap,
        tu_ca_mau: luot.tuCaMau,
        ca_mau_id: luot.tuCaMau ? data.cauMau.id : null,
        mau_id: luot.mauId,
        provider: luot.provider,
        thoi_gian_giay: luot.batDau === null ? 0 : Math.round((Date.now() - luot.batDau) / 100) / 10,
        ...demLuot(fields, ketQua.daDien, dongAi.tong, chiDinh, donThuoc, data.danhMuc.thuoc, data.ca.canh_bao_di_ung),
        so_muc_danh_muc: dongAi.tong,
        so_muc_khop: dongAi.khop,
        so_muc_khong_khop: dongAi.tong - dongAi.khop,
      });
      setLuot((prev) => ({ ...prev, daGhi: true }));
      return "";
    } catch {
      return " Chưa ghi được số đo lượt thử, hãy bấm Lưu lại.";
    }
  };

  const save = async (): Promise<boolean> => {
    if (saveLock.current || loadingRecord) return false;
    if (data.trinhDien) {
      notify("Trang trình diễn không ghi hồ sơ. Mở trang chính để lưu phiếu và chỉ định.");
      return false;
    }
    if (!bridge || !clinical) {
      setClinicalError("Chưa mở lượt khám để lưu phiếu.");
      return false;
    }
    saveLock.current = true;
    setSaving(true);
    setClinicalError("");
    const thuocLuu = thuoc.filter((row) => row.ten.trim() || row.ham_luong.trim() || row.cach_dung.trim());
    const snapshot = { fields, thuocDangDung: thuocLuu, chiDinh, chiDinhLyDo: clinicalInfo, chiDinhDeCap: noServices ? "khong_chi_dinh" as const : coChiDinhTrong ? "co_chi_dinh" as const : "chua_de_cap" as const, trangThai: trangThai as TrangThai };
    try {
      const current = bridge.latest().record;
      const response = await luuHoSo(snapshot, { id: current.id, revision: current.revision }, summary || null);
      bridge.publish(response);
      const savedRows = response.snapshot.chiDinh;
      setChiDinh(rows => rows === snapshot.chiDinh ? savedRows : rows);
      const thuocDaLuu = response.snapshot.thuocDangDung ?? thuocLuu;
      setThuoc((rows) => (rows === thuoc ? thuocDaLuu : rows));
      setBanLuu({ fields: snapshot.fields, chiDinh: savedRows, donThuoc, thuoc: thuocDaLuu, trangThai: snapshot.trangThai, summary, noServices, clinicalInfo });
      setLastEdit({ nguoi: response.record.audit.updated_by, luc: nowText() });
      const ghiChu = await ghiLuot();
      notify(`Đã lưu phiếu và chỉ định, phiên bản ${response.record.revision}.` + ghiChu);
      return true;
    } catch (error) {
      setClinicalError(error instanceof Error ? error.message : "Không lưu được hồ sơ.");
      return false;
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const soDong = { chi_dinh: chiDinh.length, don_thuoc: donThuoc.length, phieu: 0 };
  // Có gợi ý khớp chẩn đoán (đơn đã kê hoặc bộ mẫu) thì đánh dấu ✨ trên tab, để bác sĩ đang ở phiếu khám biết
  const boMau = ghepGoiY(
    [...new Set(["icd_ra_vien", "icd_ban_dau", "icd_kem_theo"].flatMap((id) => splitCodes(api.get(id).value)))],
    data,
  ).map((item) => item.mau);
  const coGoiY = {
    phieu: false,
    chi_dinh: boMau.some((mau) => mau.chiDinh.length > 0),
    don_thuoc: false,
  };
  const duyetMoiNhat = record?.approval_versions.at(-1)?.approved_at;

  return (
    <EformContext.Provider value={api}>
      <div ref={khungRef} className="flex flex-1 flex-col bg-ef-nen text-sm text-ef-chu print:hidden" style={KHUNG}>
        <EformHeader lastEdit={lastEdit} expanded={expanded} onToggleExpand={() => setExpanded((open) => !open)} />

        <div className={`mx-auto grid w-full flex-1 items-start gap-5 px-4 pb-8 pt-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_23rem] ${expanded ? "" : "max-w-[90rem]"}`}>
          <main className="min-w-0 space-y-4">
            <h1 className="pt-1 text-center text-[26px] font-semibold leading-tight text-ef-dam">Phiếu khám ngoại trú</h1>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-ef-vien">
              <div>
                <div role="tablist" className="flex flex-wrap gap-1">
                  {TABS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === item.id}
                      onClick={() => setTab(item.id)}
                      className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ef-xanh ${
                        tab === item.id ? "border-ef-xanh font-semibold text-ef-dam" : "border-transparent text-ef-phu hover:text-ef-dam"
                      }`}
                    >
                      {item.nhan}
                      {coGoiY[item.id] && (
                        <span className="text-tim" title="Có gợi ý theo chẩn đoán">
                          ✨
                        </span>
                      )}
                      {item.id !== "phieu" && soDong[item.id] > 0 && (
                        <span className="rounded-full bg-tim px-1.5 text-[11px] font-semibold leading-[18px] text-white">{soDong[item.id]}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
              {tab === "phieu" && (
                <div className="flex flex-wrap items-center gap-1.5 pb-2.5 text-xs text-ef-phu">
                  <span>Chú giải:</span>
                  <SourceBadge nguon="ai" />
                  <SourceBadge nguon="xem" />
                  <SourceBadge nguon="sua" />
                  <BcytTag />
                </div>
              )}
            </div>

            <div className="rounded-lg border border-ef-vien bg-white px-4 py-3 text-[13px] text-ef-phu">
              <p>Phiếu khám và chỉ định dịch vụ · {clinical ? `Bản lưu ${clinical.revision}` : "Chưa có bản lưu"}</p>
              <p>Bác sĩ kê đơn thuốc bằng quy trình riêng.</p>
              {clinical && <button type="button" className={`${BTN_OUTLINE} mt-2`} onClick={reloadSaved} disabled={saving || loadingRecord}>{loadingRecord ? "Đang tải…" : chuaLuu ? "Tải bản lưu (bỏ thay đổi trên màn)" : "Tải bản lưu"}</button>}
            </div>
            {bridge && record && <RecordingSessions sessions={record.recording_sessions} busy={saving || bridge.busy} onDiscard={(session) => { void bridge.discardSession(session).catch((error) => setClinicalError(error instanceof Error ? error.message : "Không bỏ được phần chưa duyệt.")); }} />}
            <div className="space-y-2 rounded-lg border border-ef-vien bg-white px-4 py-3">
              <label className="block text-sm font-semibold" htmlFor="clinical-summary">Tóm tắt buổi khám</label>
              <textarea id="clinical-summary" aria-label="Tóm tắt buổi khám" className="w-full rounded border border-ef-vien p-2" rows={3} value={summary} onChange={event => setSummary(event.target.value)} disabled={saving || loadingRecord} />
              {lastExtraction && <details className="text-xs"><summary>Nguồn và điểm cần kiểm tra của lượt AI gần nhất</summary>
                <ul className="list-disc pl-5">{lastExtraction.draft.can_xem_lai.map((issue, i) => <li key={i}>{issue.mo_ta}</li>)}</ul>
                <ul className="mt-2 list-disc pl-5">{lastExtraction.draft.bang_chung.map((item, i) => <li key={i}>{item.field_path}: “{item.trich_doan}”</li>)}</ul>
              </details>}
            </div>
            {clinicalError && !ketThuc && <p role="alert" className="rounded-lg border border-ef-do bg-ef-do-nhat px-4 py-3 text-ef-do">{clinicalError}</p>}

            {khoa && (
              <p role="status" className="rounded-lg border border-ef-vien bg-white px-4 py-2.5 text-[13px] text-ef-chu">
                🔒 Lượt khám đã <strong>Hoàn tất</strong>, phiếu chỉ đọc.
              </p>
            )}

            {/* fieldset disabled khóa mọi ô nhập và nút bên trong khi phiếu đã hoàn thành */}
            <fieldset disabled={khoa || saving || loadingRecord} className="contents">
              {tab === "phieu" && <EformForm noiSoiEnabled={trangThai === TRANG_THAI_NOI_SOI} />}
              {tab === "chi_dinh" && <ChiDinhTab rows={chiDinh} onChange={setChiDinh} onSave={() => { void save(); }} saving={saving} noServices={noServices} onNoServices={setNoServices} chuaNeuDichVu={coChiDinhTrong} clinicalInfo={clinicalInfo} onClinicalInfo={setClinicalInfo} />}
            </fieldset>
          </main>

          <fieldset disabled={khoa || saving || loadingRecord} className="contents">
            <TroLyAi
              bridge={bridge ?? null}
              dirty={chuaLuu}
              onDecided={(response) => { finish(response); notify("Đã lưu quyết định về các đề xuất AI. Hãy xem lại phiếu trước khi duyệt."); }}
              onBatDau={batDauNhap}
              onGoTo={goTo}
              onOpenTab={setTab}
              soChiDinh={chiDinh.length}
              vanBanDau={kichBan === 3 ? data.trinhDien?.lenh : undefined}
              hoiThoai={kichBan === 4 ? data.trinhDien?.hoiThoai : undefined}
            />
          </fieldset>
        </div>

        {toast && (
          // popover là lớp trên cùng: hiện được cả khi hộp dialog modal đang mở
          <div
            ref={(el) => {
              try { if (el && !el.matches(":popover-open")) el.showPopover(); } catch { /* trình duyệt cũ: toast vẫn hiện như thẻ thường */ }
            }}
            popover="manual"
            role="status"
            className="fixed inset-auto bottom-[calc(var(--cao-day)+0.5rem)] left-1/2 z-40 m-0 max-w-[90vw] -translate-x-1/2 overflow-visible rounded-lg border-0 bg-ef-dam px-4 py-2.5 text-sm text-white shadow-lg"
          >
            {toast}
          </div>
        )}

        {/* Thanh đáy 2 tầng như phiếu gốc, cả hai hàng nền xanh đậm: hàng 1 viên trạng thái + Lưu, hàng 2 Quay lại / Báo cáo y tế / In ngay. Ghim ở mọi khổ màn */}
        <div ref={dayRef} className="sticky bottom-0 z-30 bg-emr-dai shadow-[0_-2px_8px_rgba(26,37,51,0.12)]">
          <div className="mx-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 pb-1.5 pt-2 sm:px-6">
            <div role="radiogroup" aria-label="Trạng thái lượt khám" className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto sm:flex-wrap">
              {data.tuyChon.trang_thai.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={trangThai === item}
                  onClick={() => changeStatus(item)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold text-ef-chu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    trangThai === item ? "bg-emr-vang" : "bg-white hover:bg-ef-nen"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-1 sm:max-w-md">
              {conXem > 0 && (
                <div
                  ref={xemRef}
                  className="relative shrink-0"
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && moDanhSachXem) { e.stopPropagation(); setMoDanhSachXem(false); (xemRef.current?.querySelector("button[aria-expanded]") as HTMLElement | null)?.focus(); }
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={moDanhSachXem}
                    aria-controls="ds-cho-can-xem"
                    title="Số chỗ AI chưa chắc mà bác sĩ nên xem lại trước khi Lưu. Bấm để mở danh sách và đi tới từng chỗ."
                    onClick={() => setMoDanhSachXem((mo) => !mo)}
                    className="rounded-full bg-xem-nhat px-3 py-2 text-xs font-semibold text-xem focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    ⚠ {conXem} cần xem lại
                  </button>
                  {moDanhSachXem && (
                    <div id="ds-cho-can-xem" role="dialog" aria-label="Chỗ AI chưa chắc" className="absolute bottom-full left-0 z-40 mb-2 w-72 max-w-[85vw] rounded-lg border border-xem/50 bg-white p-2 text-ef-chu shadow-lg">
                      <h2 className="px-2 pb-1 text-xs font-semibold text-xem">Chỗ AI chưa chắc</h2>
                      <ul className="max-h-64 overflow-y-auto">
                        {choCanXem.map((cho) => (
                          <li key={cho.khoa}>
                            <button
                              type="button"
                              onClick={() => { setMoDanhSachXem(false); goToDen(cho.den); }}
                              className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-xem-nhat focus-visible:outline-2 focus-visible:outline-ef-xanh"
                            >
                              <span className="font-medium">{cho.nhan}</span>
                              <span className="shrink-0 text-[11px] text-ef-phu">{cho.tenTab}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
              <button type="button" className={`${BTN_VANG_LON} flex-1`} onClick={() => { void save(); }} disabled={saving || loadingRecord || khoa}>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><path d="M17 21v-8H7v8M7 3v5h8" /></svg>
                {saving ? "Đang lưu…" : "Lưu"}
              </button>
              <button type="button" aria-label="Lên đầu trang" title="Lên đầu trang" className={`${BTN_VANG_LON} px-3`} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
                ↑
              </button>
            </div>
          </div>

          <div className="mx-auto flex items-center gap-2 px-4 pb-2 pt-0.5 sm:px-6">
            <button type="button" aria-label="Quay lại" className={BTN_TRANG} onClick={goBack}>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
              Quay lại
            </button>
            <button type="button" className={BTN_TRANG} onClick={() => setShowReport(true)}>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></svg>
              Báo cáo y tế
            </button>
            <button type="button" className={`${BTN_NGOC} inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-1.5`} onClick={() => { if (printable) window.print(); else if (record) moKetThuc("in"); else notify("Cần mở lượt khám để duyệt và in phiếu. Trang trình diễn không in được."); }} disabled={saving}>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><path d="M6 14h12v7H6z" /></svg>
              In ngay
            </button>
          </div>
        </div>

        {ketThuc && record && (
          <KetThucLuotDialog
            mucDich={ketThuc}
            phan={duyet.map(({ scope, state }) => ({ scope, state, nhan: scopeLabel(record, scope) }))}
            revision={record.revision}
            chuaLuu={chuaLuu}
            conXem={conXem}
            thieu={thieuKhiDuyet(record, duyet.filter((item) => item.state !== "current").map((item) => item.scope))}
            busy={saving || loadingRecord}
            daHoanThanh={khoa}
            coTheIn={!!printable}
            loi={clinicalError}
            onClose={() => setKetThuc(null)}
            onLuu={() => { void save(); }}
            onDuyet={chiDuyet}
            onHoanThanh={hoanThanhKham}
            onIn={() => { if (printable) window.print(); }}
            onVeLich={goBack}
          />
        )}

        {showReport && <BaoCaoDialog onClose={() => setShowReport(false)} />}
      </div>

      {printable && banInSnapshot ? (
        <EformContext.Provider value={printApi}>
          <BanIn chiDinh={banInSnapshot.chiDinh} donThuoc={[]} trangThai={banInSnapshot.trangThai} summary={printable.tom_tat ?? ""} followUpText={printable.phieu_kham.hen_tai_kham.nguyen_van ?? undefined} duyet={`Bản đã duyệt đủ các phần · phiên bản hồ sơ ${printable.revision}${duyetMoiNhat ? ` · duyệt lúc ${new Date(duyetMoiNhat).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}` : ""}`} />
        </EformContext.Provider>
      ) : <p className="hidden print:block">Hồ sơ đang là bản nháp hoặc còn phần chưa duyệt. Hãy lưu và duyệt đủ các phần trước khi in.</p>}
    </EformContext.Provider>
  );
}
