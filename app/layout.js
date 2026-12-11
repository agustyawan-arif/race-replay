import "@fontsource/knewave/latin-400.css";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";

export const metadata = {
  title: "Race Replay by Nomadiction",
  description: "Buat video Instagram Story dari rekaman aktivitas FIT. File FIT, foto, dan video tetap di perangkatmu.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
