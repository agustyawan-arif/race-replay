import "@fontsource/knewave/latin-400.css";
import "./globals.css";

export const metadata = {
  title: "Race Replay by Nomadiction",
  description: "Buat video replay dari aktivitas FIT, dengan atau tanpa foto dan video.",
};

export default function RootLayout({ children }) {
  return <html lang="id"><body>{children}</body></html>;
}
