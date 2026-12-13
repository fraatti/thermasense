# Lauhduttimen ja höyrystimen lähestymiserot (Tc ja Te väliaineesta)

Tämä dokumentti perustelee arvot `APPROACH.condSupply*`, `evapBrine*`, `condRoom*` ja `condAir*` sekä funktion `roomApproach` (src/core/cycle.js). Ilmahöyrystin on erikseen: [approach-air.md](approach-air.md). Poistoilmahöyrystin (PILP) perustuu Shirani ym. 2021:een (cycle.js:n kommentit). Katsaus tehtiin 13.12.2026 (0.5.3).

Määritelmät: Tc on lauhtumisen keskilämpötila (`pMid`), Te höyrystymisen kastepiste (`pDew`). Zeotrooppisilla seoksilla (R407C, R454C) ero kastepisteeseen on eri kuin keskilämpötilaan, joten lähteiden luvut on muunnettu samaan määritelmään.

## Nykyiset arvot (0.5.3)

| Kohta | Arvio | Epävarmuus | Muutos |
|---|---|---|---|
| Levylauhdutin, Tc − menovesi | 3 K | ±2 K (oli ±3) | tarkennettu |
| Liuoshöyrystin, liuos ulos − Te | 4 K | ±3 K | ennallaan |
| ILP sisäyksikkö, Tc − puhallusilma | 6 K | ±4 K | uusi, ensisijainen ILP:llä |
| ILP sisäyksikkö, Tc − huoneilma | 20 · √(f/60 Hz) K, ilman taajuutta 20 K | ±5 K | taajuusskaalaus uusi |

Hälytysrajat `appr_cond_high` (6 K) ja `appr_evap_high` (8 K) pysyvät: ne ovat noin odotus + 1,5 × epävarmuus ja kattavat alla olevan käyntidatan.

## Lauhdutin: Tc − menovesi (levylämmönsiirrin)

| Lähde | Kone | Tc − meno | Huom. |
|---|---|---|---|
| Vitocal 300-G (PyViCare-testidata, Viessmannin API) | MLP on/off, R410A, käynnissä 100 % | 2,3 K | HP 28,1 bar(a) → Tc 46,3 °C, meno 44,0 °C, paluu 35,8 °C (ΔT 8,2 K). Paineet ovat absoluuttisia: LP 8,7 bar(a) antaa Te 2,7 °C, ja tulistus 4 K + Te ≈ imukaasu 7,1 °C. |
| Thermian säätöpöytäkirja (maalampofoorumi S19, sam68) | MLP on/off, R407C | 2,7 K keskilämpötilaan (0,5 K kuplapisteeseen, 5,0 K kastepisteeseen) | meno/paluu 49/42, nesteputki 42,5 °C ja alijäähdytys 7 K → kuplapiste 49,5 °C |
| 42watt.de (energie-experten.org 2019) | yleinen | 2–5 K vesi, 5–10 K ilma | "Grädigkeit" levy- ja koaksiaalilauhduttimelle |
| Kunz: Wärmepumpen und Kältetechnik III (2007) | oppimateriaali | 5 K | vesi 27 → 32 °C, lauhtuminen 37 °C (kesämitoitus) |
| Abuasbeh 2016 (KTH, Danfoss/Thermia-yhteistyö) | MLP, R407C, BPHE | ei lukuja tekstissä | mallin ja kokeen ero ΔTcond 0,1–1,4 K, ja vikakynnys 2,1–2,5 K. Lauhduttimen likaantuminen ja pieni vesivirta nostavat ΔTcond:ia, vajaus ei juuri muuta sitä (vasta 25 %:n vajauksella laskee). |

Fysiikka: kun koko lauhdutin olisi kaksifaasinen, Tc − meno = ΔTw / (e^NTU − 1). Ero kasvaa siis kuorman mukana (ΔTw) ja pienenee, kun vesivirta kasvaa. Invertterikone osateholla jää alarajalle (1–2 K), on/off-kone ja käyttövesi ylärajalle (3–5 K). Kalkki tai lika kasvattaa eroa ajan mittaan.

## Höyrystin: liuos ulos − Te (levyhöyrystin)

| Lähde | Kone | liuos ulos − Te (kastepiste) | Huom. |
|---|---|---|---|
| Vitocal 300-G (PyViCare) | EEV, R410A | 2,2 K (liuos sisään − Te 6,0 K) | liuos 8,7/4,9 °C (ΔT 3,8 K), tulistus 4 K |
| Thermian säätöpöytäkirja (S19) | TXV, R407C | 7,6 K (keskilämpötilaan 10,8 K) | LP 3,5 bar(a) → kastepiste −7,6 °C, imu −3,3 °C (tulistus 4,3 K), keruu 3/0 °C |
| Abuasbeh 2016 (KTH) | R407C, BPHE, TXV | ei lukuja tekstissä | höyrystimen likaantuminen ja pieni liuosvirta pienentävät ΔTevapia (eli Te laskee) |
| Ericsson 2013 (KTH, kandityö) | MLP | ei lukuja tiivistelmässä | COP kasvaa lähes lineaarisesti liuosvirran mukana: virta vaikuttaa lähestymiseroon |
| Schenk (HM München, OTTI 2014) | MLP-kenttäkohteet | – | liuoksen ΔT 3–6 K on tehokas, alle 4 K viittaa alimitoitukseen. 2 K:n pudotus höyrystimessä heikentää COP:ta noin 7 %. |

Johtopäätös: hajonta on suuri, koska tulistusvyöhyke vie osan levystä (TXV-koneilla enemmän kuin EEV-koneilla) ja koska kastepisteen ja keskilämpötilan ero on R407C:llä noin 3 K. 4 ±3 K kattaa molemmat mittaukset. Tc-arvion tapaan ero kasvaa liuoksen ΔT:n mukana, mutta kahdella pisteellä skaalausta ei voi sovittaa.

## ILP sisäyksikkö lämmityksellä: Tc − huoneilma ja Tc − puhallusilma

| Lähde | Ero | Huom. |
|---|---|---|
| HVAC School: Checking charge on a heat pump in winter | Tc = sisäilma + 30–40 °F (17–22 K) | kanavoitu ILP, täysi teho |
| Huoltoarvo (muut-vikatapaukset, techno-fandom-loki) | sisäkenno 40–43 °C, kun huone noin 20 °C (20–23 K) | vajauskoneessa sisäkenno vain 27 °C |
| 42watt.de | ilmalauhdutin 5–10 K lähtevään ilmaan | |
| Kunz 2007 | 5 K (ilma 32 → 45 °C, lauhtuminen 50 °C) | ilmalauhdutin |
| ACHR News, rules of thumb | lauhduttimen ilman lämpeneminen enintään 30 °F (17 K) | |

Uutta 0.5.3:ssa:
1. **Puhallusilma ensin.** Kun puhallusilma on mitattu, Tc ≈ puhallus + 6 ±4 K. Se seuraa myös vikoja (pieni ilmavirta nostaa puhallusta ja Tc:tä), toisin kuin huoneilmasta tehty arvio.
2. **Taajuusskaalaus.** Huoneilmasta Tc ≈ huone + 20 · √(f/60) K. Sisäpuhallin ei seuraa kuormaa suoraan, aivan kuten ulkopuhallin, joten sama neliöjuurimalli kuin ulkokennolla (Xu ym. 2026). Tämä on analogia, ei sisäyksiköstä mitattu sovitus.

## ILP jäähdytystila (ei toteutettu)

Jäähdytystilaa ei vielä analysoida. Plausibility-tarkistus `air_reversed` huomauttaa, jos puhallusilma on huoneilmaa kylmempää. Kun jäähdytys toteutetaan, lähtöarvot ovat:

| Kohta | Arvo | Lähde |
|---|---|---|
| Sisäyksikkö (höyrystin): huoneilma − Te | 35 °F ±5 °F eli noin 19 ±3 K (400 cfm/ton); pienellä ilmavirralla 38–40 °F eli 21–22 K | HVAC School: The 5 pillars of residential AC refrigerant circuit diagnosis |
| Sisäyksikön ilman jäähtyminen | 18–20 °F eli 10–11 K | ACHR News: Rules of thumb for troubleshooting |
| Ulkoyksikkö (lauhdutin): Tc − ulkoilma | 15–20 °F eli 8–11 K nykyaikaisilla (SEER 13+), 25–30 °F eli 14–17 K vanhoilla | HVAC School, sama artikkeli (CTOA) |
| Ulkoyksikön ilman lämpeneminen | enintään 30 °F eli 17 K | ACHR News |
| Ilmalauhdutin, Tc − lähtevä ilma | noin 5 K | Kunz 2007 (ilma 32 → 45 °C, lauhtuminen 50 °C) |

Invertteri-ILP:llä osateholla erot ovat pienempiä samalla tavalla kuin lämmityksellä. VILP:n jäähdytyksellä levylämmönsiirrin toimii höyrystimenä: Te ≈ menovesi − 2…5 K (sama levy, sama fysiikka) ja Tc ≈ ulkoilma + 8…15 K.

## Lähteet

- Abuasbeh M. (2016): Fault Detection and Diagnosis for Brine to Water Heat Pump Systems. KTH, DiVA diva2:913448. https://www.diva-portal.org/smash/record.jsf?pid=diva2:913448
- Ericsson M. (2013): Flödesoptimering av bergvärmepumpar. KTH, DiVA diva2:690338. https://www.diva-portal.org/smash/record.jsf?pid=diva2:690338
- PyViCare-testidata (Viessmannin API:n vastauksia käynnissä olevista koneista): https://github.com/openviess/PyViCare/tree/master/tests/response (Vitocal300G_CU401B.json, Vitocal250A_NoiseReduction.json, Vitocal252A.json)
- Thermian säätöpöytäkirjan referenssipiste: maalampofoorumi.fi, sam68 (projektin kooste S19)
- 42watt: Wärmepumpe Verflüssiger. https://42watt.de/magazin/warmepumpe-verflussiger
- Kunz: Wärmepumpen und Kältetechnik III, Bauteile (2007). https://kunz-beratungen.ch/wordpress/wp-content/uploads/2015/05/WP-_und_Kaeltetechnik_III.pdf
- Schenk: Optimierung der Jahresarbeitszahl bei bestehenden Erdwärmesonden-Wärmepumpenanlagen (OTTI 2014). https://mediapool.hm.edu/mediapool/media/fk05/fk05_lokal_1/fk05vs/forschung_und_entwicklung/publikationenprofschenk/OTTI_2014Optimierung_der_Jahresarbeitszahl_bei_bestehenden_Erd-waermesonden-Waermepumpenanlagen.pdf
- HVAC School: Checking charge on a heat pump in winter. https://hvacrschool.com/checking-charge-heat-pump-winter/
- HVAC School: The 5 pillars of residential AC refrigerant circuit diagnosis. https://hvacrschool.com/the-5-pillars-of-residential-ac-refrigerant-circuit-diagnosis/
- ACHR News: Rules of thumb for troubleshooting. https://www.achrnews.com/articles/86221-rules-of-thumb-for-troubleshooting

## Vaikutus testeihin (0.5.3)

- `npm test` 37/37.
- Foorumitapaukset: vain L63 (ILP, vajaus, ext) muuttui: kierto saadaan nyt piirrettyä puhallusilmasta, mutta tulos on edelleen "terve" eli ohi kuten ennenkin. Ext-joukko: reported top-1 9 → 10 kpl.
- Simulaattori (seed 1): ILP display -joukon väärät hälytykset 36 → 8 %, nopress top-1 45 → 46 %, display väärät hälytykset kaikkiaan 14 → 7 %.

## Lisäaineistoa saisi

- Valmistajien huolto-ohjeiden "normal pressure and outlet air temperature" -taulukot (Panasonic, Daikin) sisäyksikön lämmitykselle ja jäähdytykselle eri taajuuksilla. Kopiot ovat taloon.comissa ja panasonicproclub.comissa, mutta niitä ei saatu tekstinä luettua.
- HA-kortin käyttäjien Vitocal-historia (HP, LP, meno, liuos, taajuus), josta levylämmönsiirtimien erot voisi sovittaa kuorman mukaan.
