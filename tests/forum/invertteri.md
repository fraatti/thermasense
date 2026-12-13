# Invertteri vai on/off: vaikutus diagnoosiin

Selvitys 13.12.2026 (ThermaSense 0.8.0). Kysymys: vaikuttaako invertteri diagnooseihin, pitäisikö on/off-koneelle antaa taajuudeksi 50 Hz, tarvitaanko on/off-valinta vai pärjätäänkö ilman.

## Lyhyesti

- **Vaikuttaa.** Invertteri muuttaa odotusarvoja (lämpötilaerot, ilmakennon lähestymisero) ja peittää vikoja nostamalla taajuutta. On/off-kone käy aina täydellä teholla, jolloin vika näkyy suoraan tehon ja lämpötilaerojen pienenemisenä.
- **50 Hz on väärä vastaus.** Kaavojen 60 Hz ei ole verkkotaajuus vaan invertterin tyypillinen mitoituspiste (kompressorin pyörimisnopeus, r/s). On/off-kone pyörii Suomessa noin 48 r/s, mutta sen kennot ja virtaukset on mitoitettu juuri tälle ainoalle nopeudelle. Se on siis aina "mitoituspisteessä". Jos taajuudeksi annetaan 50 Hz, sovellus skaalaa ΔT:t kertoimella 1,2 ja laskee ilmakennon hälytysrajan 13 K:iin, vaikka terveen on/off-koneen normaali ero on 11–14 K. Tuloksena olisi vääriä hälytyksiä.
- **Valinta tarvitaan, mutta valinnaisena.** Kolmiportainen valinta *ei tiedossa / invertteri / on/off*, oletuksena *ei tiedossa*. Taajuuden syöttö riittää kertomaan, että kone on invertteri. On/off-valinta piilottaa taajuuskentän.

## Lähteet

| Lähde | Havainto | Käyttö sovelluksessa |
|---|---|---|
| Boahen ym. 2023, J. Eng. Appl. Sci. 70:48 (R410A-invertteri vesi-vesi, täytös 70–120 %, 50–80 Hz) | "An increase in compressor speed compensated for the degradation in the capacity during refrigerant leak." 60 Hz:llä teho putosi 4,3 / 18,4 / 30,3 % täytöksillä 90 / 80 / 70 %. Kuumakaasu nousee taajuuden mukana. Vian paljastaa COP:n lasku. | Invertteri ilman taajuutta: vajaus ei vaadi pientä ΔT:tä (sormenjälki dtw/dtb/dti → normaali). |
| Bellanco ym. 2022, CLIMA 2022 ja IJR (propaani-invertteri ilma-vesi) | Piirteinä käytetään myös kompressorin taajuutta. Viat "have not decreased the heat provided", joten käyttäjä ei huomaa vikaa, vaikka COP putoaa jopa 47 %. | Sama periaate: taajuus- tai tehoresiduaali on invertterin tärkein vian merkki (HA-kortin aikasarjat, myöhemmin). |
| Xu, Zhang & Li 2026, Energies 19(12) 2787 | Ilmahöyrystimen ero kasvaa taajuuden mukana 30–90 Hz:ssä, suhde 30/60 Hz noin 0,7. | Ennallaan: 10·√(f/60) ±3 K. |
| ACHR News, HVAC School, M07/M08 (on/off-ILP) | Terve on/off-kone täydellä teholla 11–14 K, taulukkoarvo pakkasella jopa 19,5 K. | Uusi: on/off-valinnalla ero 12 ±3 K ja raja 16 K. |
| PNNL 2015, virtuaalinen täytösanturi | Malli toimii vakionopeuksisille hyvin, muuttuvanopeuksisilla heikommin ääripäissä (pieni nopeus, kova pakkanen). | Tukee sitä, että pienellä taajuudella odotusarvot ovat epävarmempia. |
| LBNL (Kim) 2023 | Valmistajat tekevät FDD:n vain invertterimalleihin, koska taajuustieto on saatavilla. | Taajuus kannattaa kysyä aina, kun se näkyy. |
| iDM (valmistaja), Vaillant- ja Daikin-käyttäjät (renewableheatinghub.co.uk) | Osa koneista säätää kiertopumppua kompressorin tai ΔT-asetuksen mukaan (iDM, Daikin "target ΔT", NIBE auto). Vaillant aroTHERM plus ja Mitsubishi käyttävät vakiovirtausta. | ΔT:n taajuusskaalaus olettaa vakiovirtauksen. Puolet korjauksesta lisätään epävarmuuteen. |
| Vikatapaukset L42, M24, M30 (invertteri) | NIBE 115 Hz:llä; lämmityspuolen virtausvika ja keruun matalapainehäly ilmenevät vasta suurella taajuudella (M30: "häly kun kompressori yli 68 Hz"; M24: kiertotapa taajuusrajan lasku 102 → 95 Hz). | Virtausviat näkyvät invertterillä suurilla kierroksilla, joten mittaus kannattaa tehdä täydellä teholla. |
| Vikatapaukset S1, S6, L47 (on/off) | Foorumin kuumakaasusäännöt (esim. "50 °C menovedellä on/off-koneessa kuumakaasu 85–90") on johdettu on/off-koneista. | Sääntöjä ei muutettu. Invertterin kuumakaasu nousee taajuuden mukana, mutta dsh-raja lasketaan Te:stä ja Tc:stä, joten suurin osa vaikutuksesta tulee niiden kautta. |

## Toteutus (0.8.0)

1. **Kompressorivalinta** paisuntaventtiilin alla: *Ei tiedossa / Invertteri / On/off* (`st.comp`, tallentuu, jakolinkki ja tiedosto).
2. **On/off**: taajuus ohitetaan (`speedOf`), ΔT:itä ei skaalata, ilmakennon odotus 12 ±3 K ja raja `appr_air_high` 16 K. Taajuuskenttä piilotetaan.
3. **Invertteri**: valittu tai taajuus annettu (`compTraits`). Jos taajuutta ei tiedetä, pienen ΔT:n säännöt (`dtw_low`, `dtb_low`, `dti_low`) ohitetaan, koska kone voi moduloida, ja vajauksen sormenjäljessä ΔT:t ovat normaalit (kompensointi). Taajuuden kanssa skaalattu ΔT pienenee, kun kone nostaa kierroksia, joten vajaus näkyy edelleen.
4. **Taajuuskenttä myös MLP:lle** (NIBE S1255, Thermia Calibra ym.).
5. **Skaalauksen epävarmuus**: skaalatun ΔT:n epävarmuuteen lisätään puolet korjauksesta, koska kiertopumppu voi pitää ΔT:n vakiona.

Vaikutus testeihin: foorumitapaukset ennallaan. Simulaattori (seed 1): väärät hälytykset full 7 → 6 % ja nopress 9 → 8 %, ohi menneet 30 → 32 % ja 32 → 33 %, display top-3 27 → 26 %. Simulaattorissa virtaus on aina vakio, joten epävarmuuden lisäys näkyy siinä vain hintana.

## Avoimet

- Taajuusresiduaali (mitattu taajuus − odotettu samoissa oloissa) vaatii aikasarjan: HA-kortti.
- Taajuuden suhde maksimiin olisi parempi normalisointi kuin kiinteä 60 Hz, mutta maksimitaajuus ei yleensä ole käyttäjän tiedossa. Eri valmistajien Hz-lukemat eivät ole täysin vertailukelpoisia (sähköinen vai mekaaninen taajuus).
- On/off-koneen käyntijaksot (lyhyet jaksot, käynnistysvirta) ovat oma oirepiirteensä. Niitä ei vielä ole syöttökentissä.

## Linkit

- Boahen ym. 2023: https://link.springer.com/article/10.1186/s44147-023-00216-6
- Bellanco ym. 2022: https://proceedings.open.tudelft.nl/clima2022/article/view/433
- PNNL 2015: https://www.pnnl.gov/publications/extension-virtual-refrigerant-charge-sensor
- LBNL 2023: https://www.energy.gov/sites/default/files/2023-06/bto-peer-2023-32258-virtualsensorfdd-lbnl-kim.pdf
- iDM pumppuohjaus: https://www.idm-energie.at/en/heat-pump-control/pump-control/
- Vaillant vakiovirtaus: https://renewableheatinghub.co.uk/forums/renewable-heating-air-source-heap-pumps-ashps/vaillant-aerotherm-plus-does-not-reduce-flow-rate-despite-low-delta-t/
- Ilmakennon ero: tests/forum/approach-air.md
