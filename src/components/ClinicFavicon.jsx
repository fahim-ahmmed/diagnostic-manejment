"use client";
import { useEffect } from "react";

export default function ClinicFavicon({ logo, title }) {
  useEffect(() => {
    if (!logo) return;
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = logo;
  }, [logo]);

  useEffect(() => {
    if (title && !document.title.includes(title)) {
      document.title = `${document.title} — ${title}`;
    }
  }, [title]);

  return null;
}
