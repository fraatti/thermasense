# Ilmahöyrystimen lähestymisero (ulkoilma − Te)

Tämä dokumentti perustelee funktion `airApproach` ja arvot `APPROACH.evapAir*` (src/core/cycle.js) sekä säännön `appr_air_high` (src/core/diagnose.js). Ensimmäinen selvitys tehtiin vikatapauksista 12.12.2026 (0.5.0), ja se täydennettiin kirjallisuudella samana päivänä (0.5.2).

Te on höyrystymisen kastepiste (`pDew`). Ero lasketaan ulkoilmasta, joka tulee kennolle.

## Nykyiset arvot (0.5.2)

| Tilanne | Odotettu ero | Epävarmuus | Hälytysraja `appr_air_high` |
|---|---|---|---|
| Taajuus tuntematon | 10 K | ±5 K | 14 K |
| Taajuus f tiedossa | 10 · √(f / 60 Hz) K | ±3 K | odotus + 4 K |
| 30 Hz | 7,1 K | ±3 K | 11,1 K |
| 60 Hz | 10 K | ±3 K | 14 K |
| 90 Hz | 12,2 K | ±3 K | 16,2 K |

Taajuus rajataan 20–120 Hz:iin kuten muissa taajuusskaalauksissa (`directFeatures`).

## Kirjallisuus ja mittaukset

| Lähde | Kone | Ero ulkoilma − Te | Huom. |
|---|---|---|---|
| Xu, Zhang & Li 2026, Energies 19(12) 2787, taulukot 6–8 | 3 HP DC-invertteri, R410A, ilma-vesi, 85 % RH | 30 Hz: 8,6–12,2 K; 45 Hz: 10,2–12,8 K; 60 Hz: 12,9–14,7 K; 76 Hz: 13,7–16,7 K; 90 Hz: 13,7–18,3 K | arvot hetkeltä, jolloin COP on huurteen takia laskenut 10 %, eli kenno on jo hieman huurteessa. Puhtaalla kennolla −3 °C / 76 Hz noin 10 K (0,1 mm huurre), täydessä huurteessa 14,5 K ja ennen sulatusta 18,5 K. 0 °C:ssa ero kasvoi 50 minuutissa 10,8 K:sta 18,1 K:een. Ero kasvaa taajuuden mukana, ja suhde 30/60 Hz on 0,67–0,70, eli eksponentti noin 0,5. |
| OpenEnergyMonitor-foorumi (Andre_K) | Vaillant aroTHERM plus 10 kW | 5 K sekä 30 että 50 rps | kalibroimaton lukema, osateho |
| OpenEnergyMonitor-foorumi (John Cantor) | yleissääntö | noin 6 K | asentajan nyrkkisääntö |
| OpenEnergyMonitor heatpump-simulaattori | malli | 8 K · tehosuhde | oletus, ei mittaus |
| renewableheatinghub.co.uk (asiantuntijan arvio) | yleinen R32-ILP/VILP | 5–10 K, kun ulkona −10 °C | nyrkkisääntö |
| renewableheatinghub.co.uk (käyttäjä) | aroTHERM plus 3,5 kW | 19 K juuri ennen sulatusta (−4 °C ulkona) | huurre, sulatus 46 min välein |
| ACHR News ja HVAC School (huoltoala, USA) | on/off-ILP, R410A | 20–25 °F eli 11–14 K | terveen koneen nyrkkisääntö lämmityksellä täydellä teholla |
| Vitocal 252-A (PyViCare-testidata) | invertteri, R290 | 8,1 K (ulko 3,3 °C) | yksi hetki, osateho |
| Vitocal 250-A (PyViCare-testidata, lisätty 13.12.2026) | invertteri, R290, 26 Hz | 4,3 K (ulko −0,6 °C, LP 4,08 bar(a) → Te −4,9 °C) | yksi hetki, pieni taajuus; kaava antaa 6,6 ±3 K |
| M08 (ACHR News, BTU Buddy) | on/off-ILP, R22 | 13,9 K | huoltajan tavoitearvo |
| M07 (ACHR News) | on/off-ILP, R410A | 19,5 K | valmistajan taulukon odotusarvo täydellä teholla −2 °C:ssa |
| ORNL, ECM-moduloitu ILP | säätöoptimointi | – | optimaalisessa säädössä puhallin hidastuu kompressorin mukana (kompressori 28 % → puhallin 45 %), joten ero ei pienene suoraan kuorman suhteessa |
| Payne & O'Neal 1994 (ASHRAE) | 10,6 kW ILP | – | ero (ulkoilma − kennon jälkeinen kylmäaine) seuraa ilmavirran pienenemistä huurteessa; käytetty sulatuksen ohjaukseen |

## Johtopäätökset

1. **Puhdas kenno, suunnittelunopeus**: noin 10 K. Matalilla kierroksilla 5–7 K, suurilla 12–14 K.
2. **Kuorma tai taajuus** on suurin selittäjä. Puhaltimen ilmavirta seuraa kuormaa vain osittain, joten ero kasvaa noin taajuuden neliöjuuren mukaan, eikä suoraan. Eri valmistajien Hz-lukemat eivät ole täysin vertailukelpoisia (sähköinen vs. mekaaninen taajuus, kompressorin koko), joten epävarmuudeksi jätetään ±3 K.
3. **Ulkolämpötila** vaikuttaa vähän. Samalla taajuudella ero on kylmässä hieman pienempi (Xu: 90 Hz 18,3 K 6 °C:ssa ja 13,7 K −12 °C:ssa), koska imukaasun tiheys ja massavirta pienenevät. Vaikutusta ei mallinneta.
4. **Huurre** kasvattaa eroa 5–8 K ennen sulatusta, ja kosteassa nollakelissä se tapahtuu alle tunnissa. Siksi raja-arvon ylitys ei yksin ole vika, jos kone on lähellä sulatusta. Mittaus kannattaa tehdä 10–20 min sulatuksen jälkeen.
5. **On/off-kone** käy aina täydellä teholla: 11–14 K on normaali, 19 K taulukkoarvo on mahdollinen pakkasella. Ilman taajuutta raja 14 K hyväksyy on/off-koneiden normaalialueen ylärajan.
6. Vanha 12 K:n raja olisi antanut väärän hälytyksen terveelle on/off-koneelle ja invertterille suurella taajuudella. Toisaalta 30 Hz:llä yli 11 K on jo epäilyttävä, minkä taajuusriippuva raja nyt huomioi.

## Vaikutus testeihin (0.5.2)

- Foorumitapausten tulokset eivät muuttuneet.
- Simulaattori (seed 1): full top-1 48 → 47 %, nopress 46 → 45 %, väärät hälytykset 8 → 7 % ja 10 → 9 %. Lievä ilmavirran tai höyrystimen likaantumisen vika (UA × 0,6, ilmavirta × 0,55) jää VILP- ja ILP-koneilla useammin alle rajan. Simulaattorissa terve kone on aina 60 Hz:llä ja ilman huurretta, joten se ei näytä väärien hälytysten hintaa todellisilla koneilla. Simulaattorin README:n mukaan sääntöjä ei viritetä mallia vastaan.

## Lisäaineistoa saisi

- Yousaf, Tanveer & Bradshaw 2026 (Int. J. Refrigeration, 14 kW muuttuvanopeuksinen R410A-ILP): taulukoissa kennon kylmäaine- ja ilmalämpötilat eri kompressori- ja puhallinnopeuksilla. Maksumuurin takana.
- Valmistajien huolto-ohjeiden käyntiarvotaulukot (Mitsubishi Ecodan, Daikin Altherma) ja HA-kortin käyttäjien historia (Vitocal-taajuus + LP + ulkolämpötila).

## Lähteet

- Xu X., Zhang T., Li D. (2026): A Dual-Factor Defrosting Model for Air-Source Heat Pumps Considering Ambient Temperature and Compressor Frequency. Energies 19(12), 2787. https://www.mdpi.com/1996-1073/19/12/2787
- OpenEnergyMonitor: Is anyone monitoring condenser and evaporator temperatures? https://community.openenergymonitor.org/t/is-anyone-monitoring-condenser-and-evaporator-temperatures/29204
- Renewable Heating Hub: Evaporator temperature. https://renewableheatinghub.co.uk/forums/renewable-heating-air-source-heap-pumps-ashps/evaporator-temperature/
- ACHR News: Checking the charge on a heat pump in the winter. https://achrnews.com/articles/140125-checking-the-charge-on-a-heat-pump-in-the-winter
- HVAC School: Checking charge on a heat pump in winter. https://hvacrschool.com/checking-charge-heat-pump-winter/
- ORNL: Benchmark performance analysis of an ECM-modulated air-to-air heat pump with a reciprocating compressor. https://web.ornl.gov/~jacksonwl/hpdm/ECM_92_Paper_51358.pdf
- Payne W. V., O'Neal D. L. (1994): A temperature-based variable for monitoring outdoor coil airflow in an air-source heat pump during frost-forming conditions. https://scispace.com/papers/a-temperature-based-variable-for-monitoring-outdoor-coil-1sh5l5tuh4
- Yousaf S., Tanveer M. M., Bradshaw C. R. (2026): Experimental investigation of steady and transient heating performance of a variable-speed air-source heat pump. https://doi.org/10.1016/j.ijrefrig.2026.106988
