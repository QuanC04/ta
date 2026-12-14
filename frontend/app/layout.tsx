import type { Metadata } from "next";
import { Fraunces, Geist_Mono, Nunito } from "next/font/google";
import { Suspense } from "react";
import { AppNav } from "@/components/nav/AppNav";
import { NavTabs } from "@/components/nav/NavTabs";
import { ToastProvider } from "@/components/toast/ToastProvider";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "vietnamese"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin", "vietnamese"],
  axes: ["SOFT", "opsz"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TA – Luyện nghe tiếng Anh",
  description: "Nghe MP3, tua bằng phím tắt, lặp đoạn A-B để luyện nghe tiếng Anh.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${nunito.variable} ${fraunces.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink">
        {/* The open tab comes from the URL, which pages with an [id] only know at request time. */}
        <Suspense fallback={<NavTabs active={null} />}>
          <AppNav />
        </Suspense>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
