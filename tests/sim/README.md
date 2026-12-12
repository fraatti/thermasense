# Simuloidut vikatilanteet

Testityökalu, joka simuloi terveen lämpöpumpun ja sen viat eri vakavuusasteilla. Simuloidut lukemat ajetaan diagnoosimoottorin läpi, ja tuloksena saadaan sekaannusmatriisi. Työkalun tarkoitus on mitata, ei virittää: sääntöjä ei pidä säätää tätä mallia vastaan, koska malli on itsekin yksinkertaistus.

```
npm run sim                                         # nykyinen moottori (src/core/diagnose.js)
node tests/sim/run.mjs --engine polku/uusi.js       # toinen moottori, sama rajapinta
node tests/sim/run.mjs --seed 2 --per 5 --noise 2 --json tulos.json --confusion full,display
npm test                                            # tests/sim.test.mjs: mallin fysiikan tarkistukset
```

Moottorin rajapinta: moduuli vie funktion `analyse(th, m, ctx)`, joka palauttaa `{ causes: [{ id }], healthy }`. Mittausmuoto on sama kuin `src/core/cycle.js`:ssä. Syy-id:t ovat `CAUSES`-taulukon id:t. Jos uusi vikamalli käyttää eri id:itä, hyväksytyt vastaukset ovat `scenarios.js`:n `FAULTS`-taulukossa.

## Malli (`model.js`)

Kiinteän tilan kiertoprosessimalli, joka käyttää samoja kylmäainetaulukoita kuin sovellus (`thermo.js`):

- **Kompressori**: m = ηvol·V·ρ1, ηvol = 1 − 0,04·(p2/p1 − 1), h2 isentrooppihyötysuhteella.
- **Höyrystin ja lauhdutin**: ε-NTU. Tulistus ja alijäähtyminen vievät osan pinta-alasta.
- **Paisuntaventtiili**: pitää tulistuksen asetusarvossa niin kauan kuin suurin aukko riittää (venttiilivakio √Δp:n kautta, flash-kaasu pienentää virtausta). Sen jälkeen höyrystin nälkiintyy ja tulistus nousee.
- **Täyttö**: alijäähtyminen seuraa täyttömäärää. Vajaa täyttö tuottaa flash-kaasua venttiilille, ylitäyttö nostaa nestettä lauhduttimeen.
- **Mitoitus**: jokainen yksikkö mitoitetaan suunnittelupisteeseen (lämmitys-ΔT 6 K, liuos-ΔT 3 K, SH 5 K, SC 4 K). Yksiköiden välillä vaihtelevat ηis (0,58–0,72), tulistuksen asetusarvo (3,5–7 K), alijäähtyminen (2,5–6 K) ja venttiilin varmuus (1,3–1,8).

| Vika | Mallissa (vakavuus 1 / 2 / 3) |
|---|---|
| Vajaus / ylitäyttö | täyttö −8/−15/−25 % / +10/+20/+30 % |
| Paisari kiinni / auki | venttiilin suurin aukko 55/40/28 % / imukaasun kuiva-aste 0,98/0,95/0,90 |
| Nestelinjan tukos | Δp 1,5/3/5 bar ennen venttiiliä, neste kertyy lauhduttimeen |
| Väljä kompressori | ηvol × 0,85/0,72/0,60, ηis × 0,88/0,78/0,68 |
| Lauhdutin likainen / höyrystin likainen tai jäässä | UA × 0,60/0,42/0,28 |
| Lämmityksen virtaus / liuos- tai ulkoilmavirtaus | virtaus × 0,55/0,35/0,22 |
| Ei-lauhtuvat kaasut | osapaine 1,2/2,5/4 bar, lauhduttimen UA pienenee |
| Anturivika: offset / jumi / vaihtuneet | ±4/8/15 K / lukema 40/70/100 % kohti seisonta-arvoa / pari ristiin |

Ajon sisältö: R407C, R410A, R32 ja R290; MLP, VILP, ILP ja PILP; kolme lämmönlähteen ja kolme lämmönjaon lämpötilaa. PILP (poistoilmalämpöpumppu): lähde on huoneilma 18–23 °C, joka jäähtyy höyrystimessä noin 22 K (Shirani ym. 2021), teho noin 2,5 kW. Kosteuden lauhtumista kennoon ei mallinneta. `--types PILP` ajaa vain yhden tyypin. Mittausjoukot: `full` (myös paineet), `nopress` (pintamittaukset, ei paineita), `display` (koneen tavalliset anturit) ja `minimal`. Kohina: anturit ±0,3 K, pintamittaukset ±0,6 K, paineet 1 %, teho ja virtaus 3 %.

Rajoitukset: mallissa ei ole nesteruiskutusta eikä invertterin kierrosten säätöä, joten R32:n kuumakaasu nousee kovalla pakkasella yli 150 °C:n. Sulatusta tai käynnistystransientteja ei ole. Vakavuusasteet ovat mallin omia, eivät mitattuja.

## Tulokset, ThermaSense 0.1.1 + PR #4 (seed 1, 1 296 simulaatiota, 9 072 diagnoosia)

| Mittausjoukko | Top-1 | Top-3 | Vika jäi huomaamatta | Väärä hälytys terveellä | Anturivika top-3 |
|---|---|---|---|---|---|
| full | 53 % | 68 % | 21 % | 19 % | 49 % |
| nopress | 47 % | 61 % | 21 % | 16 % | 48 % |
| display | 14 % | 27 % | 46 % | 31 % | 54 % |
| minimal | 8 % | 9 % | 80 % | 7 % (28 % ei tulosta) | 48 % |

| Vika (top-1 / top-3) | full | nopress | display |
|---|---|---|---|
| vajaus | 99 / 100 | 88 / 96 | 47 / 48 |
| ylitäyttö | 80 / 85 | 74 / 82 | 0 / 0 |
| paisari kiinni | 64 / 74 | 58 / 74 | 0 / 57 |
| paisari auki | 94 / 97 | 91 / 95 | 11 / 11 |
| nestelinjan tukos | 7 / 39 | 7 / 33 | 0 / 0 |
| kompressori | 3 / 74 | 2 / 70 | 0 / 70 |
| lauhdutin | 45 / 54 | 0 / 0 | 0 / 0 |
| lämmityksen virtaus | 55 / 55 | 56 / 56 | 57 / 57 |
| liuos- tai ilmavirtaus | 45 / 48 | 47 / 49 | 27 / 27 |
| höyrystin | 40 / 54 | 45 / 56 | 0 / 0 |
| ei-lauhtuvat | ei syyluokkaa | | |

Top-3 vakavuuden mukaan (full): lievä 46 %, keskivaikea 71 %, vakava 86 %.

## Heikot kohdat

1. **Väärät vajaushälytykset terveellä koneella (16–33 %).** `dsh_high` laukeaa, kun kuumakaasun ylilämpö on vain muutaman kelvinin yli referenssin (raja ref + 5 K). Kompressorien hyötysuhde vaihtelee jo uusilla koneilla ±8 K:n verran. Lisäksi kun Tc arvioidaan menovedestä (±3 K), sääntö laukeaa puolella painolla, vaikka ylitys olisi epävarmuuden sisällä.
2. **ILP:n sisäpuhallin tai suodatin (heat_flow ILP:ssä).** Puhallusilman ΔT nousee 50–75 K:iin, mutta sääntöä `dti_high` ei ole, ja tulos on "terve" tai "anturi".
3. **VILP:n ja ILP:n ulkopuhallin.** Ulkoilman ΔT nousee 7–16 K:iin, mutta sääntöä `dta_high` ei ole (vain `dta_low`). Vika löytyy vasta lähestymiserosta (`appr_air_high`).
4. **Lauhdutin ilman paineita: 0 %.** Kun Tc arvioidaan menovedestä, likainen lauhdutin näkyy vain korkeana kuumakaasuna ja tulkitaan vajaukseksi. Ilman korkeapainetta tai lauhduttimen keskikohdan lämpötilaa vikaa ei voi erottaa.
5. **Kompressori on top-1:nä vain 2–3 %.** Se on lähes aina toisena vajauksen jälkeen. Erottava tieto (teho tai virta suhteessa odotettuun, COP) on mallissa, mutta sääntö `eta_low` laukeaa harvoin.
6. **Nestelinjan tukos on sama kuin ylitäyttö,** kun tulistus ei nouse: molemmissa näkyy vain suuri alijäähtyminen (50/50). Lievä tukos jää huomaamatta.
7. **Ei-lauhtuvat kaasut** tulkitaan lauhduttimen likaantumiseksi (paineiden kanssa) tai vajaukseksi (ilman). Syyluokkaa ei ole. Merkki on korkeapaine, joka on suurempi kuin nesteen ja lauhtumisen lämpötila antaisi.
8. **Anturien offset ja jumi.** 15 K:n virhe löytyy menosta, paluusta ja liuoksesta lähes aina, mutta **kuumakaasusta 0/21** ja ulkoilman poistoanturista 0/16. Kuumakaasun virhe tulkitaan vajaukseksi tai tulvimiseksi. Vaihtuneet anturit löytyvät 81–100 %:sti. Imu- ja nesteputken vaihto näyttää nestelinjan tukokselta, mutta anturi on silti top-3:ssa.
9. **Vähäiset mittaukset.** `display`-joukolla (meno, paluu, liuos tai ulko, kuumakaasu) ylitäyttö, lauhdutin ja höyrystin eivät erotu lainkaan. `minimal`-joukolla 28 % jää ilman tulosta, mikä on oikein. Tämä tukee oirehaun ja omien pintamittausten ohjeiden painoarvoa.
10. **R407C-koneissa lähellä terveen rajaa:** imukaasu on lähes liuoksen tulolämpötilassa (Thermian referenssissäkin), joten S5:n 1 K:n raja (`suc_above_brine`) on kohinan rajoilla.

## PILP, ThermaSense 0.5.0 (seed 1, `--types PILP`, 432 simulaatiota)

| Mittausjoukko | Top-1 | Top-3 | Väärä hälytys terveellä |
|---|---|---|---|
| full | 56 % | 68 % | 0 % |
| nopress | 55 % | 68 % | 3 % |
| display (meno, paluu, poisto, jäte, kuumakaasu, taajuus) | 25 % | 37 % | 3 % |
| minimal | 9 % | 11 % | 0 % |

Ilmavirtavika (suodatin tai puhallin, luokka `brine_flow`) löytyy top-1:nä full 58 %, nopress 81 % ja display 81 %. Poistoilman jäähtymistä ei skaalata taajuudella, koska höyrystin jäähdyttää pienen ilmavirran lähelle höyrystymislämpötilaa kaikilla nopeuksilla.
