import type { Metadata } from "next";
import { safeReturnTo } from "@/shared/clinic/links";
import { EncounterWorkspace } from "@/client/eform/EncounterWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "eForm ngoại trú – CardioNote",
  description: "Mô phỏng phiếu khám ngoại trú có điểm AI hỗ trợ. Chỉ dùng dữ liệu giả.",
};

/**
 * Lượt khám chọn theo mã khám ở thanh trên cùng; ?ho_so=<mã hồ sơ> mở lại đúng hồ sơ đó.
 * Danh tính bác sĩ và dữ liệu bệnh nhân do server quyết định theo từng mã khám, không lấy từ đường dẫn.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { ho_so, return_to } = await searchParams;
  // Nút "Quay lại" của phiếu về lịch khám (giữ ngày và kiểu xem); không hợp lệ thì về /dashboard.
  const returnTo = safeReturnTo(typeof return_to === "string" ? return_to : undefined);
  return <EncounterWorkspace initialRecordId={typeof ho_so === "string" ? ho_so : undefined} returnTo={returnTo} />;
}
