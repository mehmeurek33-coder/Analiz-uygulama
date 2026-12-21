"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Sınav tarihi ve günlük hedef. */
export default function PlanAyarlari({
  sinavTarihi,
  gunlukHedef,
  sinavlar,
}: {
  sinavTarihi: string;
  gunlukHedef: number;
  sinavlar: { ad: string; tarih: string }[];
}) {
  const router = useRouter();
  const [tarih, setTarih] = useState(sinavTarihi);
  const [hedef, setHedef] = useState(String(gunlukHedef));
  const [durum, setDurum] = useState<"bos" | "suruyor" | "tamam">("bos");
  const [hata, setHata] = useState<string | null>(null);

  async function kaydet(e: React.FormEvent) {
    e.preventDefault();
    setDurum("suruyor");
    setHata(null);
    try {
      const cevap = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sinavTarihi: tarih, gunlukHedef: Number(hedef) }),
      });
      const veri = await cevap.json().catch(() => null);
      if (!cevap.ok) throw new Error(veri?.hata || "Kaydedilemedi.");
      setDurum("tamam");
      router.refresh();
    } catch (x) {
      setHata(x instanceof Error && x.name !== "TypeError" ? x.message : "Kaydedilemedi, bağlantını kontrol et.");
      setDurum("bos");
    }
  }

  return (
    <form onSubmit={kaydet} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {sinavlar.map((s) => (
          <button
            key={s.tarih}
            type="button"
            aria-pressed={tarih === s.tarih}
            onClick={() => {
              setTarih(s.tarih);
              setDurum("bos");
            }}
            className={`rounded-xl border px-3 py-2 text-sm transition ${
              tarih === s.tarih ? "border-vurgu bg-vurgu/15 text-vurgu" : "border-cizgi bg-kart2 text-silik hover:text-metin"
            }`}
          >
            {s.ad}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className="etiket">Sınav tarihi</span>
          <input
            type="date"
            className="giris-alani [color-scheme:dark]"
            value={tarih}
            required
            onChange={(e) => {
              setTarih(e.target.value);
              setDurum("bos");
            }}
          />
        </label>
        <label>
          <span className="etiket">Günlük hedef (soru)</span>
          <input
            type="number"
            inputMode="numeric"
            min={10}
            max={200}
            className="giris-alani"
            value={hedef}
            required
            onChange={(e) => {
              setHedef(e.target.value);
              setDurum("bos");
            }}
          />
        </label>
      </div>
      <button type="submit" className="btn-ikincil w-full sm:w-auto" disabled={durum === "suruyor"}>
        {durum === "suruyor" ? "Kaydediliyor..." : durum === "tamam" ? "✓ Kaydedildi" : "Kaydet"}
      </button>
      {hata && <p className="text-xs text-kotu">{hata}</p>}
    </form>
  );
}
