"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Geri tuşuyla dönülen sayfa tarayıcının sakladığı ESKİ hâliyle gelir (Next istemci önbelleği): bölüm bitirilip geri
 * dönülünce ilerleme eski görünüyordu (HATALAR D9). Sunucu her çizimde yeni bir `damga` verir; aynı damga ikinci kez
 * görülürse sayfa önbellekten gelmiştir, sunucudan tazelenir. Saat farkından etkilenmez, döngüye girmez.
 */
export default function TazeTut({ damga }: { damga: string }) {
  const router = useRouter();
  useEffect(() => {
    try {
      const gorulen = JSON.parse(sessionStorage.getItem("sa-damga") || "[]") as string[];
      if (gorulen.includes(damga)) {
        router.refresh();
        return;
      }
      sessionStorage.setItem("sa-damga", JSON.stringify([...gorulen.slice(-50), damga]));
    } catch {
      /* depolama yok */
    }
  }, [damga, router]);
  return null;
}
