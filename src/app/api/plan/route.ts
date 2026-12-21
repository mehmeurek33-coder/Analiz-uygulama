import { NextResponse } from "next/server";
import { bugunTR } from "@/lib/plan";
import { oturumKullanicisi, sunucuIstemcisi } from "@/lib/supabase/server";

/** Sınav tarihi ve günlük soru hedefini kaydeder. */
export async function POST(request: Request) {
  const user = await oturumKullanicisi();
  if (!user) return NextResponse.json({ hata: "Oturum yok." }, { status: 401 });

  const { sinavTarihi, gunlukHedef } = await request.json().catch(() => ({}));
  const tarih = String(sinavTarihi ?? "");
  const hedef = Math.round(Number(gunlukHedef));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih) || Number.isNaN(Date.parse(tarih)) || tarih < bugunTR())
    return NextResponse.json({ hata: "Bugünden sonraki bir sınav tarihi seç." }, { status: 400 });
  if (!(hedef >= 10 && hedef <= 200))
    return NextResponse.json({ hata: "Günlük hedef 10 ile 200 arasında olmalı." }, { status: 400 });

  const supabase = await sunucuIstemcisi();
  const { error } = await supabase
    .from("calisma_plani")
    .upsert(
      { user_id: user.id, sinav_tarihi: tarih, gunluk_hedef: hedef, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  if (error) return NextResponse.json({ hata: error.message }, { status: 500 });
  return NextResponse.json({ tamam: true });
}
