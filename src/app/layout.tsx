import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, Playfair_Display } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "Ergane HRIS Solutions",
  description: "Simplify HR. Empower People.",
};

export const instant = false;

// The default theme is light. The stored value wins when set; anything
// else (including a blocked localStorage) falls back to light, so the
// page is never left without a theme.
const themeScript = `try{var t=localStorage.getItem("ergane-color-scheme");if(t!=="light"&&t!=="dark"){t="light"}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="color-scheme"]');if(!m){m=document.createElement("meta");m.name="color-scheme";document.head.appendChild(m)}m.content=t;var c=document.querySelector('meta[name="theme-color"]');if(c){c.content=t==="dark"?"#172C4B":"#FAF6F2"}}catch(e){document.documentElement.dataset.theme="light"}`;

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${inter.variable} ${playfair.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <meta name="theme-color" content="#FAF6F2" />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
