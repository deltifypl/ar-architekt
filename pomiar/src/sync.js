// Wymiana pomiarów między przeglądarką a kontem. Zasada: nic nie ginie. Gdy ten sam pomiar zmienił się w dwóch miejscach,
// zostaje wersja z konta, a ta z urządzenia staje się osobną kopią.
export class Sync {
  constructor({ pamiec, chmura, zajmij, nowyId }) { Object.assign(this, { pamiec, chmura, zajmij, nowyId }); }

  /** Jedna pełna wymiana. Rzuca pierwszy błąd dopiero po próbie z pozostałymi pomiarami. */
  async raz(kto) {
    const { pamiec, chmura } = this, bledy = [], naglowki = await chmura.naglowki();
    const kolejka = (await pamiec.lista(kto)).filter((r) => r.usun || r.brudny);
    for (const r of kolejka) try {
      if (r.usun) { if (r.wersja || r.wyslany) await chmura.usun(kto, r.id); await pamiec.skasuj(r.id); }
      else { const kopia = await this.wyslij(kto, r); if (kopia) kolejka.push(kopia); }
    } catch (e) { bledy.push(e); if (e.siec) break; }
    const zmienione = [];
    for (const h of naglowki) {
      const l = await pamiec.daj(h.id);
      if (l ? !l.brudny && !l.usun && l.wersja < h.wersja : !h.usuniety) zmienione.push(h);
    }
    const tresc = new Map((await chmura.pobierz(zmienione.filter((h) => !h.usuniety).map((h) => h.id))).map((s) => [s.id, s]));
    for (const h of zmienione) {
      const pusc = await this.zajmij(h.id); if (!pusc) continue; // otwarty: poczeka do zamknięcia
      try {
        const s = tresc.get(h.id);
        if (h.usuniety) { const l = await pamiec.daj(h.id); if (l && !l.brudny) await pamiec.skasuj(h.id); }
        else if (s && !s.usuniety) await pamiec.zmien(h.id, (l) => (l && (l.brudny || l.usun || l.wersja >= s.wersja) ? undefined : this.zKonta(kto, s)));
      } finally { pusc(); }
    }
    if (bledy.length) throw bledy[0];
  }
  zKonta(kto, s) { const { zapis, zmieniono, ...P } = s.dane; return { id: s.id, kto, wersja: s.wersja, brudny: false, zapis, wyslany: zapis, zmieniono, foto: P.zdjecia.map((f) => f.id), P }; }

  /** Zwraca kopię do wysłania, jeśli trzeba było rozdzielić dwie wersje. */
  async wyslij(kto, r, ponownie = false) {
    const { pamiec, chmura } = this, { id, P, zapis } = r;
    for (const f of P.zdjecia) if (!r.foto.includes(f.id)) {
      const plik = await pamiec.foto(id, f.id); if (!plik) continue;
      await chmura.wyslijFoto(kto, id, f.id, plik);
      await pamiec.zmien(id, (x) => x && { ...x, foto: [...new Set([...x.foto, f.id])] });
    }
    await pamiec.zmien(id, (x) => x && { ...x, wyslany: zapis });
    const odp = await chmura.zapisz(id, r.wersja, { ...P, zapis, zmieniono: r.zmieniono });
    if (odp) {
      const x = await pamiec.zmien(id, (y) => y && { ...y, wersja: odp.wersja, brudny: y.zapis !== zapis });
      const zywe = new Set([...P.zdjecia, ...(x?.P.zdjecia ?? [])].map((f) => f.id)), zbedne = (x?.foto ?? []).filter((f) => !zywe.has(f));
      if (zbedne.length) { await chmura.usunFoto(kto, id, zbedne); for (const f of zbedne) await pamiec.usunFoto(id, f); await pamiec.zmien(id, (y) => y && { ...y, foto: y.foto.filter((f) => !zbedne.includes(f)) }); }
      return;
    }
    const [s] = await chmura.pobierz([id]);
    if (s && !s.usuniety && r.wyslany && s.dane.zapis === r.wyslany && !ponownie) { // poprzednio doszło, tylko odpowiedź przepadła
      const x = await pamiec.zmien(id, (y) => y && { ...y, wersja: s.wersja, brudny: y.zapis !== s.dane.zapis });
      return x?.brudny ? this.wyslij(kto, x, true) : undefined;
    }
    const pusc = await this.zajmij(id); if (!pusc) return; // otwarty: rozdzielimy po zamknięciu
    try {
      const x = await pamiec.daj(id); if (!x || x.usun) return;
      const n = this.nowyId(); for (const f of x.P.zdjecia) { const plik = await pamiec.foto(id, f.id); if (plik) await pamiec.zapiszFoto(n, f.id, plik); }
      const kopia = await pamiec.zmien(n, () => ({ id: n, kto, wersja: 0, brudny: true, zapis: this.nowyId(), zmieniono: x.zmieniono, foto: [], P: { ...x.P, nazwa: `${x.P.nazwa || 'Pomiar'} (kopia)` } }));
      if (s && !s.usuniety) await pamiec.zmien(id, () => this.zKonta(kto, s)); else await pamiec.skasuj(id);
      return kopia;
    } finally { pusc(); }
  }
}
