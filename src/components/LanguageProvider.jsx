"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { translateBnTextToEn } from "@/lib/i18n/dictionary.js";

const LangContext = createContext({ lang: "bn", setLang: () => {} });

export function useLang() {
  return useContext(LangContext);
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA"]);

export default function LanguageProvider({ children }) {
  const pathname = usePathname() || "";
  const [lang, setLangState] = useState("bn");
  const [mounted, setMounted] = useState(false);
  const originalsRef = useRef(new WeakMap());
  const attrOriginalsRef = useRef(new WeakMap());

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.localStorage.getItem("diag_lang");
      if (saved === "en" || saved === "bn") setLangState(saved);
    } catch {}
  }, []);

  function setLang(next) {
    setLangState(next);
    try {
      window.localStorage.setItem("diag_lang", next);
      document.documentElement.lang = next;
    } catch {}
  }

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.lang = lang;
    const originals = originalsRef.current;
    const attrOriginals = attrOriginalsRef.current;

    function processNode(node) {
      if (!node) return;
      if (node.nodeType === Node.TEXT_NODE) {
        const parent = node.parentElement;
        if (!parent || SKIP_TAGS.has(parent.tagName) || parent.closest("[data-no-translate='true']")) return;
        const current = node.nodeValue || "";
        if (lang === "en") {
          if (/[\u0980-\u09FF]/.test(current)) {
            if (!originals.has(node)) originals.set(node, current);
            const translated = translateBnTextToEn(current);
            if (translated !== current) node.nodeValue = translated;
          }
        } else {
          if (originals.has(node)) {
            const orig = originals.get(node);
            if (node.nodeValue !== orig) node.nodeValue = orig;
            originals.delete(node);
          }
        }
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        if (SKIP_TAGS.has(node.tagName) || node.getAttribute("data-no-translate") === "true") return;

        // প্লেসহোল্ডার ও টাইটেল অ্যাট্রিবিউট অনুবাদ
        for (const attr of ["placeholder", "title"]) {
          const val = node.getAttribute(attr);
          if (!val) continue;
          let rec = attrOriginals.get(node);
          if (lang === "en") {
            if (/[\u0980-\u09FF]/.test(val)) {
              if (!rec) {
                rec = {};
                attrOriginals.set(node, rec);
              }
              if (!(attr in rec)) rec[attr] = val;
              const tr = translateBnTextToEn(val);
              if (tr !== val) node.setAttribute(attr, tr);
            }
          } else if (rec && attr in rec) {
            node.setAttribute(attr, rec[attr]);
            delete rec[attr];
          }
        }

        for (let child = node.firstChild; child; child = child.nextSibling) {
          processNode(child);
        }
      }
    }

    processNode(document.body);

    if (lang !== "en") return;

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "childList") {
          m.addedNodes.forEach((n) => processNode(n));
        } else if (m.type === "characterData") {
          processNode(m.target);
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [lang, mounted, pathname]);

  const inDashboard = pathname.startsWith("/dashboard");

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      {children}

      {/* ড্যাশবোর্ডের বাইরে (লগইন ও পাবলিক সাইটে) নিচে বামে ফ্লোটিং পিল */}
      {!inDashboard ? (
        <div
          data-no-translate="true"
          className="no-print fixed bottom-4 left-4 z-[9999] flex items-center gap-0.5 rounded-full border border-slate-300/80 bg-white/95 p-0.5 shadow-lg backdrop-blur-md"
          aria-label="Language Switcher"
        >
          <button
            type="button"
            onClick={() => setLang("bn")}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition ${
              lang === "bn" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => setLang("en")}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition ${
              lang === "en" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            EN
          </button>
        </div>
      ) : null}
    </LangContext.Provider>
  );
}
