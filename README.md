# ThermaSense

Lämpöpumpun vianmääritys selaimessa. ThermaSense päättelee maalämpö-, ilma-vesi- ja ilmalämpöpumpun todennäköisen vian mittausarvoista ja näyttää kylmäpiirin log p-h -kaaviossa. Painemittauksia ei tarvita.

*Heat pump fault finder in the browser (ground source, air to water, air to air). Works without refrigerant pressures. English UI included.*

**Sovellus:** https://fraatti.github.io/thermasense/

## Mitä se tekee

- **Analyysi.** Valitse kylmäaine ja laitetyyppi ja syötä mittaukset. Kierto piirtyy log p-h -kaavioon, jonka pisteitä 1–4 napauttamalla syötetään arvoja. Arvioidut arvot näkyvät katkoviivalla ja niiden epävarmuus vyönä, odotettu terve kierto harmaana taustalla.
- **Ilman paineita.** Höyrystymis- ja lauhtumislämpötila saadaan kaksifaasikohdan putken pintalämpötilasta (±1 K) tai arvioidaan vesi-, liuos- tai ilmapuolelta (±3 K). Seoskylmäaineiden liukuma huomioidaan.
- **Anturivikojen tunnistus.** Fysikaalisesti mahdottomat lukemat (vaihtuneet anturit, irronnut kuumakaasuanturi, katkos, paineanturin virhe) merkitään, ja epäilty anturi jätetään pois päättelystä.
- **Oirehaku.** LP- tai HP-hälytys, huono COP, ei lämmitä, kompressori kuuma: muutama erotteleva kysymys ja todennäköisin syy.
- **Mittausohjeet.** Jokaiselle puuttuvalle arvolle ohje omaan pintamittaukseen.
- **PWA.** Asennettavissa puhelimeen, toimii ilman verkkoa.

## Rakenne

```
index.html, css/, icons/, manifest.webmanifest, sw.js   sovelluksen kuori (ei build-vaihetta)
src/core/thermo.js        kylmäaineiden ominaisuudet taulukoista (CoolProp, IIR)
src/core/cycle.js         kierto mittauksista, Te/Tc-arviot ja epävarmuudet
src/core/plausibility.js  anturien uskottavuus
src/core/diagnose.js      vikamalli: vikojen sormenjäljet, anturiviat ja todennäköisyydet
src/data/                 kylmäainetaulukot, kentät, esimerkit, oirehakupuut
src/i18n/                 käännökset (fi, en)
src/ui/                   käyttöliittymä ja p-h-kaavio
tools/                    kylmäainetaulukoiden generointi (CoolProp): make_sat → make_mixtures → make_iso → make_ph_extras
tests/                    node --test
```

Laskentaydin (`src/core`) ei riipu käyttöliittymästä, joten sama ydin voidaan käyttää myöhemmin Home Assistant -kortissa.

## Kehitys

```
python3 -m http.server   # http://localhost:8000
npm test                 # Node 20+
```

Uusi kieli: kopioi `src/i18n/en.js`, käännä ja lisää se `src/i18n/i18n.js`:n `DICTS`-listaan. Testi tarkistaa, että avaimet vastaavat suomenkielistä.

Kun julkaiset uuden version, nosta `VERSION` sekä `src/ui/app.js`:ssä että `sw.js`:ssä.

## Lähteet

Säännöt perustuvat valmistajien huolto-ohjeisiin (Danfoss DHP, Nibe, Thermia, Mitsubishi, Daikin, Panasonic), kylmätekniikan vianhakuoppaisiin (Danfoss Ref Tools, Sporlan 10-143), vikadiagnostiikan tutkimukseen (NIST SP 1087, Rossi & Braun, Li & Braun) ja maalampofoorumi.fi:n korjattuihin vikatapauksiin. Normaalialueet ovat `src/core/diagnose.js`:n `RULES`-taulukossa ja vikojen sormenjäljet lähteineen `FAULTS`-taulukossa.

Diagnoosi on vikamalli. Jokaisella vialla on sormenjälki eli odotettu tila (matala, normaali, korkea) jokaiselle tunnusluvulle. Kaikkia havaintoja verrataan kaikkiin vikoihin kerralla (naiivi Bayes, mittausepävarmuus huomioiden). Sopiva havainto vahvistaa vikaa, ristiriitainen heikentää ja puuttuva ei vaikuta. Lähteen laji painottaa merkkiä: fysiikka, valmistaja ja usean lähteen vahvistama 1,0, tutkimus 0,9, yleinen päättely 0,8 ja yksittäinen foorumihavainto 0,6. Anturivika on oma hypoteesinsa jokaiselle lukemalle: sen alla lukeman varassa olevat tunnusluvut eivät kerro mitään, ja muiden odotetaan näyttävän tervettä. Yksi muista poikkeava lukema viittaa siis anturiin, ja useat yhdessä sormenjäljen mukaan liikkuvat lukemat prosessivikaan.

Kylmäainetaulukot ja niiden generointi ovat peräisin [ViCare Heat Pump Card](https://github.com/fraatti/vicare-heatpump-card) -kortista (MIT).

Tulokset ovat suuntaa antavia. Kylmäpiirin työt kuuluvat F-kaasupätevälle ammattilaiselle.
