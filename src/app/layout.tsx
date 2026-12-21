import type { Metadata } from "next";
import type { CSSProperties } from "react";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./globals.css";
import { Header } from "@/client/chung/Header";
import { getProviderName, loadTheme } from "@/server/du-lieu/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CardioNote",
  description: "CardioNote: prototype trợ lý điền bệnh án cho Trung tâm Tim mạch. Bác sĩ nói hoặc gõ tắt, AI điền nháp. Chỉ dùng dữ liệu giả.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Bơm biến màu trực tiếp lên <html> (:root) thay vì <head><style> để tránh lệch hydration khi extension chèn <style> vào <head>.
  const themeStyle = Object.fromEntries(
    Object.entries(loadTheme()).map(([name, value]) => [`--${name}`, value]),
  ) as CSSProperties;
  return (
    <html lang="vi" className="h-full antialiased" style={themeStyle}>
      <body className="flex min-h-full flex-col">
        <Header provider={getProviderName()} />
        {children}
      </body>
    </html>
  );
}
