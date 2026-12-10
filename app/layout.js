import "@fontsource/knewave/latin-400.css";
import "./globals.css";

export const metadata = {
  title: "Race Replay by Nomadiction",
  description: "Buat Instagram Story dari rekaman Siksorogo Lawu Ultra. File FIT, foto, dan video diproses langsung di browser.",
};

export default function RootLayout({ children }) {
  return <html lang="id"><body>{children}</body></html>;
}
