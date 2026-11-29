import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StoreFrame } from "@/components/store-frame";
import { StoreFooter, StoreHeader } from "@/components/store-navigation";
import "./globals.css";

const baseUrl = process.env.HAZITON_PUBLIC_URL;
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: baseUrl ? new URL(baseUrl) : undefined,
  title: { default: "Hatizon | Gym & tech essentials", template: "%s | Hatizon" },
  description: "Shop supplements, lifting belts, gloves, headphones, smartwatches, charging accessories, and more at Hatizon.",
  robots: baseUrl ? undefined : { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-PK">
      <body>
        <StoreFrame header={<StoreHeader />} footer={<StoreFooter />}>
          {children}
        </StoreFrame>
      </body>
    </html>
  );
}
