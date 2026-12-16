import type { Metadata, Viewport } from "next";
import { Fraunces, Geist_Mono, Nunito } from "next/font/google";
import { Suspense } from "react";
import { SignInGate } from "@/components/auth/SignInGate";
import { ServerWakeBanner } from "@/components/layout/ServerWakeBanner";
import { AppNav } from "@/components/nav/AppNav";
import { NavTabs } from "@/components/nav/NavTabs";
import { ToastProvider } from "@/components/toast/ToastProvider";
import { APP_COLORS, APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME } from "@/lib/pwa";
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
  title: APP_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_SHORT_NAME,
  // Added to an iPhone's home screen, it opens full screen under this name.
  appleWebApp: { title: APP_SHORT_NAME, statusBarStyle: "default" },
  // Numbers in transcripts ("It's 0772…") must not turn into phone links on iOS.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // The browser bar (and the installed app's title bar) takes the page background.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: APP_COLORS.canvas },
    { media: "(prefers-color-scheme: dark)", color: APP_COLORS.canvasDark },
  ],
  // The on-screen keyboard shrinks the page instead of covering the box being typed in.
  interactiveWidget: "resizes-content",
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
        <ServerWakeBanner />
        <ToastProvider>{children}</ToastProvider>
        {/* Opens over the page when a locked backend asks for its password. */}
        <SignInGate />
      </body>
    </html>
  );
}
