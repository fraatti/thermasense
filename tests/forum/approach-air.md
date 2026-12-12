# Ilmahöyrystimen lähestymisero (ulkoilma − Te)

Tämä dokumentti perustelee arvon `APPROACH.evapAir` (src/core/cycle.js) ja säännön `appr_air_high` (src/core/diagnose.js). Selvitys tehtiin 12.12.2026.

Ennen tätä arvo oli 8 K ±3 K (6…12 K). Se oli ensimmäisen version yleisarvio, eikä sillä ollut omaa lähdettä. Vianhakukoosteen kohdan 3.1 lähteet (Li & Braun) koskevat vain putken pintalämpöä, eivät lähestymiseroja.

## Aineisto

Projektin vikatapauksista etsittiin ilmalähteiset koneet lämmityskäytössä, joista on kerrottu sekä ulkolämpötila että höyrystymislämpötila tai matalapaine. Terveitä tai tavoitearvoja on vain vähän:

| Lähde | Kone | Ulkoilma | Te | Ero | Huom. |
|---|---|---|---|---|---|
| Vitocal 252-A (PyViCare-testidata, HA-kortin demo) | invertteri, R290, käynnissä | 3,3 °C | −4,8 °C (LP 4,09 bar(a)) | 8,1 K | yksi hetki, osateho; höyrystimen nesteanturi −1,3 °C antaisi 4,6 K |
| M08 (ACHR News, BTU Buddy) | on/off-ILP, R22 | 1,7 °C | tavoite −12,2 °C | 13,9 K | huoltajan tavoitearvo terveelle koneelle |
| M07 (ACHR News) | on/off-ILP, R410A | −2,2 °C | odotettu −21,7 °C | 19,5 K | valmistajan taulukon odotusarvo täydellä teholla |
| M17 (avoin, epäilty vajaus) | Panasonic Aquarea, R32 | 19–20 °C | putki 12–14 °C | 6–8 K | ei terve, vain suuntaa |

Lampopumput.info-tapauksissa (L-sarja) ei ole yhtään ilmalähteistä konetta, jossa olisi sekä ulkoilma että höyrystymislämpötila.

## Johtopäätös

- Invertterikone osateholla: noin 5–8 K. On/off-kone täydellä teholla: 14–20 K. Ero kasvaa teholla, koska puhaltimen ilmavirta pysyy samana.
- Aineisto ei riitä tarkkaan arvoon. Arvioksi valittiin 10 K ±5 K (5…15 K), joka kattaa molemmat ryhmät.
- Hälytysraja `appr_air_high` pidettiin 12 K:ssa. Simulaattorissa 15 K:n raja pudotti full-joukon top-1:n 45 %:sta 42 %:iin, eikä aineisto riitä perustelemaan muutosta. Raja voi antaa väärän hälytyksen vanhalle on/off-ILP:lle täydellä teholla.
- Muutos ei vaikuttanut simulaattorin tai foorumitapausten tuloksiin, koska arvio näkyy vain ilman höyrystimen mittausta, ja silloin epävarmuus on suuri.

Lisää aineistoa saisi valmistajien huolto-ohjeiden käyntiarvotaulukoista (esim. Mitsubishi Ecodan, Daikin Altherma) ja HA-kortin käyttäjien historiasta.
