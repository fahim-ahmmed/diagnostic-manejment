"use client";
import { HeroUIProvider } from "@heroui/react";
import LanguageProvider from "@/components/LanguageProvider.jsx";

export default function Providers({ children }) {
  return (
    <HeroUIProvider locale="bn-BD">
      <LanguageProvider>{children}</LanguageProvider>
    </HeroUIProvider>
  );
}
