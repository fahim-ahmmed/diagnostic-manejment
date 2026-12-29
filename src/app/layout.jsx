import { Hind_Siliguri, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers.jsx";

const bengali = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bengali",
  display: "swap",
});

const latin = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-latin",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata = {
  title: "ডায়াগনস্টিক সেন্টার ম্যানেজমেন্ট",
  description: "ক্লিনিক ও ডায়াগনস্টিক সেন্টারের জন্য আধুনিক মাল্টি-টেন্যান্ট ম্যানেজমেন্ট সিস্টেম",
};

export default function RootLayout({ children }) {
  return (
    <html lang="bn" className={`${bengali.variable} ${latin.variable} ${mono.variable}`}>
      <body className="antialiased selection:bg-teal-600/20 selection:text-teal-950">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
