"use client";

import { useEffect, useState } from "react";
import { bekleyenSayisi, kuyrukDinle, kuyrukHatasi, kuyruguBosalt } from "@/lib/cevrimdisi";
import { otoIndir } from "@/lib/gorselListesi";

/**
 * Servis çalışanını kaydeder (public/sw.js: görseller ve sayfalar tablette) ve internetsiz yapılmış
 * kayıtları bağlantı gelince gönderir; cihazda açıksa yeni görüntüleri arka planda indirir. Her sayfada çalışır.
 * Sunucuya gitmemiş cevap varsa ya da sayfa önbellekteki eski hâliyle açıldıysa görünür bir uyarı gösterir
 * (ilerleme sessizce eksik kalmasın, HATALAR D9).
 */
export default function CevrimdisiKayit() {
  const [bekleyen, setBekleyen] = useState(0);
  const [neden, setNeden] = useState<string | null>(null);
  const [eski, setEski] = useState(false);
  const [gonderiliyor, setGonderiliyor] = useState(false);

  useEffect(() => {
    const sw = "serviceWorker" in navigator ? navigator.serviceWorker : null;
    if (sw && location.hostname !== "localhost") sw.register("/sw.js").catch(() => {});
    // Bu sayfa önbellekten (internet yokken) mi açıldı?
    const mesaj = (e: MessageEvent) => {
      if (e.data?.tur === "sa-eski") setEski(Boolean(e.data.eski));
    };
    sw?.addEventListener("message", mesaj);
    sw?.controller?.postMessage("sa-eski-mi");

    const guncelle = () => {
      setBekleyen(bekleyenSayisi());
      setNeden(kuyrukHatasi());
    };
    guncelle();
    const kaldir = kuyrukDinle(guncelle);
    const gonder = () => void kuyruguBosalt().then(guncelle);
    gonder();
    window.addEventListener("online", gonder);
    // Bekleyen varsa ara ara yeniden dene (online olayı her tarayıcıda güvenilir değil)
    const yokla = setInterval(() => {
      if (bekleyenSayisi() > 0) gonder();
    }, 30000);
    // Bu cihazda açıksa: eksik/yeni görüntüleri arka planda indir (sayfa açılışını yavaşlatmasın diye gecikmeli)
    const t = setTimeout(() => void otoIndir(), 20000);
    return () => {
      sw?.removeEventListener("message", mesaj);
      kaldir();
      window.removeEventListener("online", gonder);
      clearInterval(yokla);
      clearTimeout(t);
    };
  }, []);

  if (!bekleyen && !eski) return null;
  return (
    <div className="sticky top-0 z-30 space-y-1 border-b border-orta/40 bg-[#2a2110] px-3 py-2 text-xs text-orta">
      {eski && (
        <p>
          İnternet yok: bu sayfanın tablette kayıtlı eski hâli gösteriliyor, ilerleme güncel olmayabilir.{" "}
          <button type="button" className="underline" onClick={() => location.reload()}>
            Yenile
          </button>
        </p>
      )}
      {bekleyen > 0 && (
        <p>
          {bekleyen} cevap henüz sunucuya kaydedilmedi (tablette duruyor
          {neden === "oturum"
            ? "; oturum süresi dolmuş: Çıkış yapıp yeniden gir, sonra kaydedilir"
            : neden === "sunucu"
              ? "; sunucu şu an yanıt vermiyor, kendiliğinden yeniden denenecek"
              : "; internet gelince kendiliğinden kaydedilecek"}
          ).{" "}
          <button
            type="button"
            className="underline"
            disabled={gonderiliyor}
            onClick={async () => {
              setGonderiliyor(true);
              await kuyruguBosalt();
              setBekleyen(bekleyenSayisi());
              setNeden(kuyrukHatasi());
              setGonderiliyor(false);
            }}
          >
            {gonderiliyor ? "Gönderiliyor…" : "Şimdi gönder"}
          </button>
        </p>
      )}
    </div>
  );
}
