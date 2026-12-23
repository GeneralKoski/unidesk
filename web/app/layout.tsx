import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import { ConfigProvider } from "antd";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import AppShell from "./AppShell";
import ServiceWorker from "./ServiceWorker";
import "./globals.css";

const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600"] });

const theme = {
  token: {
    colorPrimary: "#005eb8",
    colorLink: "#005eb8",
    colorTextBase: "#10203a",
    colorBgLayout: "#f3f5f9",
    colorTextDescription: "#56647a",
    fontFamily: poppins.style.fontFamily,
    fontWeightStrong: 600,
    borderRadius: 10,
  },
};

export const metadata: Metadata = {
  title: "Unidesk",
  description: "Esse3 ed Elly da un'unica interfaccia.",
  manifest: "/manifest.webmanifest",
  applicationName: "Unidesk",
  appleWebApp: { capable: true, title: "Unidesk", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/unipr.svg", type: "image/svg+xml" }, { url: "/icon-192.png" }],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#005eb8",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body className={poppins.className} style={{ margin: 0 }}>
        <AntdRegistry>
          <ConfigProvider theme={theme}>
            <AppShell>{children}</AppShell>
          </ConfigProvider>
        </AntdRegistry>
        <ServiceWorker />
      </body>
    </html>
  );
}
