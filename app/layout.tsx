import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "react-day-picker/style.css";
import "@fontsource-variable/noto-sans-bengali";
import "./styles.css";
import "./archive.css";
export const metadata: Metadata = {
  title: "হালচাল | দেশ ও বিশ্বের দৈনিক আর্কাইভ",
  description:
    "তারিখ ধরে দেশ ও বিশ্বের সংবাদ, বাজারদর, ঘটনার প্রভাব ও আবহাওয়ার প্রকাশিত দৈনিক আর্কাইভ।",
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
