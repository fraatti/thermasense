# Validointi oikeilla vikatapauksilla

Tavoite: olisiko ThermaSense tunnistanut vian oikein tapauksissa, joissa juurisyy tiedetään.

```
npm run cases     # osumataulukko, laukeavat säännöt ja oirehaun polut tapauksittain
npm test          # sisältää regressiotestin: nyt oikein menevä tapaus ei saa pudota
```

## Aineisto

| Joukko | Tapauksia | Lähde | Käytetty sääntöjen laatimiseen? |
|---|---|---|---|
| dev | 23 pisteytettävää (C/V) | maalampofoorumi.fi, projektin vikatapauskooste 12.12.2026 | **Kyllä.** Säännöt S1–S21 on kirjoitettu osin näistä samoista ketjuista, joten tulos on yläraja. |
| holdout | 2 (H01, H02) | maalampofoorumi.fi, ketjut luettu vasta moottorin valmistuttua | Ei |
| semi | 2 (L1, L2) | lampopumput.info-muistio | Luettu tutkimusmuistiota kirjoitettaessa |
| ext | 20 (L, M) | lampopumput.info sekä muunkieliset foorumit (`cases-ext.js`) | Ei |
| pilp + seen | 4 (L04, L29, L30, M07) | lampopumput.info ja muut-vikatapaukset | **Kyllä.** PILP-oirepuu ja -priori on kirjoitettu L04:n, L29:n ja L30:n pohjalta. M07:n valmistajataulukon arvo on yksi ilmahöyrystimen lähestymiseron lähteistä (approach-air.md), joten se ei ole enää held-out (13.12.2026). |
| anturiviat | 13 + kontrolli A04 | A01–A15, H02 | Osin (uskottavuustarkistukset) |
| avoimet | 8 | C08, C16, C25, C29, C32, V03–V05 | Ajetaan vain tiedoksi, ei pisteytetä |

Pois jätetty: tapaukset, joiden syy on avoin (A), ja tapaukset, joista ei ole yhtään mittausta eikä oiretta, jolla oirehaun voisi aloittaa (C22, C28, C31, V02). C03 (levylämmönsiirrin puhki) on mukana, mutta sille ei ole syyluokkaa, joten se on aina ohi.

Held-out-joukko jäi pieneksi: kymmenestä tuoreesta ketjusta vain kahdessa oli sekä lukuarvot että varmistettu tai mitattu syy. Foorumilla harva kertoo korjauksen lopputuloksen.

## Menetelmä

Jokaisesta tapauksesta on kirjattu vain ennen korjausta raportoidut havainnot (`cases.js`). Juurisyytä ei koskaan syötetä vastaukseksi.

1. **Mittausanalyysi, "reported"**: vain ketjussa kerrotut absoluuttiset lukemat.
2. **Mittausanalyysi, "completed"**: jos kierron sijoittamiseen tarvittava ankkuri puuttuu, käytetään tyypillistä toimintapistettä (meno 35 °C, liuos ulos 0 °C). Muuta ei lisätä. Suhteelliset tiedot (ΔT, kuumakaasu − meno, tulistus) muutetaan lukemiksi tämän pisteen ympärille. Sanallinen tieto muutettu luvuksi vain C13, C26 ja L1 (merkitty `qual`).
3. **Oirehaku**: sama kulku kuin käyttöliittymässä. Kysymykseen vastataan vain, jos ketjussa on siihen havainto. Muuten valitaan "Ei mittausta".

Osuma: oikea syyluokka ensimmäisenä (top-1) tai kolmen joukossa (top-3).

## Tulokset, versio 0.1.0

| Joukko | Polku | Top-1 | Top-3 | Ei tulosta |
|---|---|---|---|---|
| dev (23) | mittaukset, reported | 1 | 1 | 21 ei kiertoa, 1 "terve" |
| dev (23) | mittaukset, completed | 5 | 9 | 13 "terve" |
| dev (21 oirehakuun sopivaa) | oirehaku | 11 | 17 | – |
| holdout + semi (4) | mittaukset, completed | 2 | 3 | – |
| holdout + semi (3) | oirehaku | 2 | 2 | – |
| anturiviat (13) | uskottavuus merkitsee | 8 | | A04-kontrolli oikein ei-merkitty |

Oirehaun 11 osumasta 5 (C04, C05, C14, C23, V08) tulee pelkästä oireen lähtöjakaumasta, koska yhteenkään kysymykseen ei ollut vastausta. Ne kertovat, että "HP-häly johtuu yleensä lämmityspuolesta" pitää paikkansa, mutta eivät testaa erottelukykyä.

## Ohilyönnit ja syyt

| Tapaus | Odotettu | Tulos | Syy | Luokka |
|---|---|---|---|---|
| Lähes kaikki, reported | – | ei tulosta | Analyysi palauttaa tyhjän, jos menovesi tai liuos ulos (tai paine) puuttuu, vaikka ΔT tai kuumakaasu olisi tiedossa. H01:ssä keruu 3,2/−7,2 °C ei tuottanut mitään. | puuttuva logiikka |
| C02 | paisari | vaje > paisari | Suuri tulistus + normaali alijäähtyminen on oppikirjan paisarimerkki, mutta sääntö antaa vajeelle ja paisarille saman painon. | puuttuva sääntö |
| C09, C27 | paisari | nestettä kompuralle | Matala kuumakaasu tulkitaan aina tulvimiseksi. Jumissa kiinni oleva paisari antaa myös matalan kuumakaasun, koska massavirta lähes loppuu (C09: keruu-ΔT 0,8 K). | väärä sääntö |
| C10, C26 | kompressori | vaje > kompressori | Pelkkä korkea kuumakaasu ei erota väljää kompuraa vajeesta. Erotteluun tarvitaan virta, imupaine tai alijäähtyminen. | riittämätön data |
| C10 (oirehaku) | kompressori | anturi 60 % | Vastaus "yli 125 °C tai hyppii" painaa anturia, ja "Ei mittausta" seuraavassa kysymyksessä päättää haun anturihaaraan. | väärä puu |
| C11, C26 (oirehaku) | kompressori | vaje | Kuumakaasupuu ei kysy virrasta tai taajuudesta, joten kompressori ei voi nousta. | puuttuva kysymys |
| C15 | pressostaatti | lämmitysvirtaus > presso | Normaali lämmitys-ΔT HP-hälyssä viittaa pressostaattiin (S12), mutta vastaus siirtää painoa liian vähän. | painotus |
| C07, C17, C18, C24 | vaje | terve / pressostaatti / tasapeli | Vesi- ja liuospuolen lämpötilat ovat vajeessa usein normaalit. Ratkaisevat havainnot (kuumakaasu, näkölasi, toistuva vaje täytön jälkeen, punnittu täyttö) eivät ole kenttiä eivätkä kysymyksiä. | riittämätön data, puuttuva kysymys |
| C21 | pehmokäynnistin | – | Ei syyluokkaa. Oire "jurisee, kompura puoliksi kuurassa" (S15). | puuttuva syy |
| C03 | levari puhki | vaje | Ei syyluokkaa; harvinainen. | puuttuva syy |
| H02, A05 | anturi | liuosvirtaus | Liuoksen ΔT 23 K tai liuos sisään 19 °C on mahdollinen mutta hyvin epätodennäköinen. Mitään ei merkitä. | puuttuva uskottavuustarkistus |
| A10 | anturi | lämmitysvirtaus | Meno 50 / paluu 15 (ΔT 35 K) ei herätä epäilyä. | puuttuva uskottavuustarkistus |
| A01 vs. A04 | anturi / oikea | sama tulos | Kuumakaasu 41,6 °C (rikki) ja 47 °C (oikea, paisari) ovat yhdestä lukemasta erottamattomat. Vain vertailumittaus ratkaisee. | perusraja |
| A14 | laskennallinen arvo | terve | Vakio 2,0 K näyttää normaalilta. Tunnistus vaatisi aikasarjan. | perusraja |

## Ylisovitusriski

Dev-joukon säännöt on johdettu osin samoista ketjuista (esim. S2 ← C13, S7 ← C19, S8 ← C20, S12 ← C15). Siksi dev-luvut ovat optimistisia. Korjausehdotuksista on merkitty, mitkä nojaavat vain foorumitapauksiin. Luotettava arvio vaatii lisää held-out-tapauksia. Paras lähde olisi omien ja tuttujen koneiden mitattu data, joissa vika on korjattu ja varmistettu.

## Korjaukset, versio 0.1.1

| Korjaus | Vaikutus | Nojaa |
|---|---|---|
| ΔT:t ja kuumakaasu arvioidaan, vaikka kiertoa ei voi sijoittaa | reported: C05, C23, H01 top-1; C10, C26 top-3 | yleinen logiikka |
| Suuri tulistus + normaali alijäähtyminen → paisari, ei vaje | C02 top-1 | Sporlan 10-143 (oppikirja) |
| Matala kuumakaasu: tulvimisen lisäksi paisari kiinni ja anturi ehdokkaina. Yhdistelmä matala kuumakaasu + keruu-ΔT ≈ 0 → massavirta loppunut | C09 top-1, C27 top-3 | **foorumi (S4, C09, A01), ylisovitusriski** |
| Uskottavuusvaroitukset liuos sisään > 15 °C, liuos-ΔT > 12 K, lämmitys-ΔT > 20 K: pyytävät vertailumittauksen ja nostavat anturin ehdokkaaksi | A05, A10, H02 merkitään; H02 top-3 | foorumin tarkistuslista; **rajat osin tapauksista** |
| Oirehaku: kuumakaasu "yli 125 °C, vakaa" erotettu vastauksesta "hyppii"; ilman omaa mittausta haku jatkuu lämmityspuolelle | C10 anturi 60 % → vaje > kompressori | foorumi (C10, A02, A03) |
| Oirehaku: HP-häly + normaali lämmitys-ΔT → pressostaatti | C15 top-1 | **S12, joka on samasta ketjusta kuin C15** |

| Joukko | Polku | 0.1.0 top-1/top-3 | 0.1.1 top-1/top-3 |
|---|---|---|---|
| dev (23) | reported | 1 / 1 | 3 / 5 |
| dev (23) | completed | 5 / 9 | 7 / 10 |
| dev (21) | oirehaku | 11 / 17 | 12 / 18 |
| holdout + semi (4) | reported | 0 / 1 | 1 / 2 |
| holdout + semi (4) | completed | 2 / 3 | 2 / 4 |
| anturiviat (13) | merkitty | 8 | 11 (A04-kontrolli edelleen ei-merkitty) |

Kuumakaasun absoluuttinen raja on vähintään 115 °C ja nousee kylmäaineen terveen kuumakaasulämpötilan mukaan (Tc + dshRef + 10 K), jotta R32-kone ei hälytä turhaan. R407C:llä pelkkä 120 °C:n lukema (C23, C26) laukaisee säännön, mikä sopii myös Lämpöässän 120 °C:n katkaisurajaan.

### 0.2.0: vikamalli

Sääntöpisteytys korvattiin vikamallilla (sormenjäljet, lähdepainot, anturivika yhtenä hypoteesina). Osumat ovat samat kuin 0.1.1:ssä: reported top-1 4/28 ja top-3 7/28, completed 9/28 ja 14/28, oirehaku 14/25 ja 20/25, anturiviat 11 merkitty. Baseline pysyy ennallaan. Hyöty on selityksessä (montako havaintoa sopii, mikä on ristiriidassa) ja siinä, että muista poikkeava yksittäinen lukema nimetään anturiviaksi arvioidun virheen kanssa.

Ei korjattu, ehdotuksia:
- **Kompressori vs. vaje**: lisää kenttä kompressorin virralle tai tehon nousulle ja vie kuumakaasupuu kysymykseen "onko virta tai taajuus noussut" (cop3). Ilman tätä C10, C11 ja C26 jäävät korkeintaan top-3:een.
- **Näkölasi** (kuplii tai vaahtoaa): kysymys LP- ja kuumakaasupuuhun. Vahva vajeen merkki C23:ssa ja C24:ssä, mutta kaikissa koneissa ei ole näkölasia ja kosteusilmaisin vanhenee.
- **Toistuva vaje täytön jälkeen** (C17) ja **punnittu täyttö** (C18) historiatietona.
- **Syyluokat** pehmokäynnistimelle tai sähkövialle (C21, S15) ja vaihtoventtiilin vuodolle (C12, C22, S13).
- **Aikasarjat** (HA-kortti): laskennallinen vakioarvo (A14), lukema ei reagoi käynnistykseen (A05) ja hyppivä lukema (A02, A03) näkyvät vain historiasta.

## Ulkoinen held-out-joukko (ext), 12.12.2026

`cases-ext.js` sisältää projektin muiden säikeiden keräämät tapaukset (lampopumput.info sekä englannin-, ruotsin-,
norjan- ja saksankieliset foorumit). Niitä ei luettu sääntöjä kirjoitettaessa, eikä sääntöihin ole koskettu niiden
perusteella. Pisteytetään vain varmistetut (V) ja todennäköiset (T) syyt. Avoimet (A) tapaukset ajetaan vain
vertailuksi (`EXT_OPEN_CASES`). Pois jätetyt tapaukset perusteluineen ovat listassa `EXT_EXCLUDED`. Suurin ryhmä on
jäähdytystilan AC-laitteet ja R22, jotka moottori ei osaa käsitellä.

Harnessiin lisättiin ILP/VILP-kentät (ulko, ulkoout, huone, puhallus, teho, virtaus, taaj) sekä mittarin asteikolta
luetut kylläisyyslämpötilat te/tc. Täydennystila täyttää ILP:lle huonelämmön ja ilmalaitteille ulkolämmön. Liuoksen
lähtölämpö täydennetään arvolla liuos sisään − 3 K, jos tulolämpö on tiedossa, jotta täyttö ei keksi keruuvikaa
(L45). Foorumitapausten tulokset eivät muuttuneet.

| ext, 21 tapausta | top-1 | top-3 | huom. |
|---|---|---|---|
| Mittausanalyysi (16 tapausta, joissa vähintään yksi lukema) | 2 | 4 | 11 "terve" |
| Oirepolku (18 tapausta, joissa oire) | 8 (44 %) | 13 (72 %) | dev-joukossa 57 % / 86 % |
| Terveet ILP:t L66, L67 | ei vääriä hälytyksiä (2/2) | | |
| Anturiviat (7) | 5 liputettu | | LA01 ja LA08 eivät |

Mittausanalyysi osuu: L26 (vajaus, VILP), M28 (anturi) sekä top-3:ssa L36 (kulunut kompressori) ja M15 (vajaus, ILP,
höyrystyminen 33 K ulkoilman alla). Ohilyönnit johtuvat pääosin tästä:

- **Ilmalaitteiden vajaus ei näy ilman painetta** (L15, L63, M14). Ainoat lukemat ovat puhallus, huone, ulko ja
  teho, eikä yksikään sääntö vertaa puhalluslämpöä tai lämmityskykyä odotettuun. Sama heikkous näkyi simulaattorissa
  (ei dti- tai dta-sääntöä).
- **Ajoittaiset viat** (L06 HP-häly patteripumpun ollessa 90 %): mittaushetkellä kaikki on normaalia.
- **Ylitäyttö pelkillä veden ja imun lämpötiloilla** (L45): ilman nestelinjan lämpöä tai korkeapainetta
  alijäähtymistä ei näe.
- **Nelitieventtiilin läpivuoto** (M07): luokkaa ei ole, ja kuvio (LP korkea, HP matala, imu lämmin) menee
  vajaukselle, ei kompressorille.
- **M21**: meno < paluu, joten moottori ilmoittaa anturivian. Se on järkevä vastaus, mutta varsinainen vika
  (sihti) jää löytämättä.

Oirepolun ohilyönnit: L45 (HP-häly normaalilla ΔT:llä ohjaa pressostaattiin), M07 (ei luokkaa), M25 (EEV:n hitaus
käynnistyksessä), M26 ja M27 (magneettiventtiili: polku ei kysy näkölasia eikä nestelinjaa ilman lukemaa).

Avoimien vertailu: L40 (täyttö todettu oikeaksi) → terve, M22/M23 → lämmönjaon virtaus, M18 → vajaus ja L47 →
paisari auki vastaavat ketjun omaa epäilyä. M17 (R32, HP 21 bar(g), meno 47) saa anturivian, koska HP:n
lauhtumislämpö jää menoveden alle, mikä on ketjun "ristiriitainen kuvio". L58 ja L65 (epäilty vajaus, ILP) ovat
terveitä samasta syystä kuin L15.

Ext-tapaukset, jotka osuvat nyt, on lisätty `baseline.js`:ään regressiovahdiksi. Ne eivät ole viritystavoite.
Huom. 11 tapauksessa kylmäaine on oletettu (`refAssumed`), koska ketjussa sitä ei kerrottu.

## Muutokset, versio 0.7.0 (13.12.2026)

Lähtökohta oli vertailu alkuperäiseen aineistoon (`vianhaku/vertailu-aineisto-vs-sovellus.md` projektin tiedostoissa).

| Muutos | Lähde | Vaikutus tapauksiin |
|---|---|---|
| Anturihypoteesi vain mittauskentälle, jonka varassa jokin havaittu piirre on tai jonka tarkistus merkitsi (ei vaiheiden lukumäärälle, jännitteelle, taajuudelle) | virhe vertailussa | ei muutoksia; terveen koneen vaihtoehtoihin ei enää tule "Anturivika: vaiheet" |
| Tulistuksenpoiston "kuumakaasu tulistimen jälkeen" -varoitus painaa anturia 8× (aiemmin anturi voitti vain sanomattomien lukemien osuuksilla) | PR 23:n testi | ei muutoksia |
| Matala kuumakaasu: tukossa olevan venttiilin dsh "±" = [0,3; 0,15; 0,55] (aiemmin 0,2 / 0,65). Kun tukos ja tulva ovat kärjessä eikä tulistusta tai liuos-ΔT:tä ole, tulos pyytää mittaamaan ne | C09, C27/A04, LI 4, S4 | C27 completed top-3 → top-1, A04 → txv_starved |
| MLP:n kompressorin sormenjäljessä dsh "++" (foorumi) | S1, S14 | C10 ja C26 completed top-3 → top-1. C23 completed ja L1 top-1 → top-3 (pelkät paineet ja kuumakaasu, kompressori ja jumissa oleva venttiili näyttävät samalta) |
| Uudet syyt: väärä vaihejärjestys (sormenjälki, ei ILP:lle) ja sulatusvika (vain oirehaku: oire "Ulkoyksikkö jäätyy") | Danfoss DHP; VD 3.2–3.3 | ei pisteytettäviä tapauksia |
| HP-polku päättyy lepopainekysymykseen (lp7), ja lauhduttimen suuri lähestymisero tukee myös ei-lauhtuvia kaasuja | Sporlan P-T | ei muutoksia |
| M07 siirretty joukkoon "seen" (ei held-out) | approach-air.md käyttää sitä | ext-joukossa 20 tapausta |

Simulaattori (`npm run sim`), top-1 ennen → jälkeen: täysi 47 → 47 %, ilman paineita 46 → 46 %, näyttöarvot 18 → 18 %. Vioittain ilman paineita: kompressori 40 → 41 %, tukos 51 → 49 %, vajaus 31 → 31 %. MLP ilman paineita: kompressori 31 → 36 %.
