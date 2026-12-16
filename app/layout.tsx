import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "react-day-picker/style.css";
import "./theme.css";
import "./styles.css";
import "./archive.css";
import "./components.css";
import "./newsroom.css";
import "./dashboard.css";
import "./preferences.css";
import "./masthead.css";
import "./scrollbars.css";
const title = "হালচাল - দেশ ও বিশ্বের দৈনিক আর্কাইভ";
const description =
  "তারিখ ধরে দেশ ও বিশ্বের সংবাদ, বাজারদর, ঘটনার প্রভাব ও আবহাওয়ার প্রকাশিত দৈনিক আর্কাইভ।";
export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL("https://halchal.abdullahalmaksud.com"),
  openGraph: {
    title,
    description,
    siteName: "হালচাল",
    locale: "bn_BD",
    type: "website",
  },
  twitter: { card: "summary", title, description },
  icons: {
    icon: [{ url: "/halchal.svg", type: "image/svg+xml", sizes: "any" }],
  },
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
