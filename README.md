# Polar Activity Analytics 2.16.2

Androidin selaimessa toimivan PWA:n päivitys versioon 2.16.2. Olemassa oleva
IndexedDB, salaus, salasana ja 15 minuutin automaattinen lukitus säilyvät.

## Päivitä GitHub Pages Androidilla

1. Tee nykyisessä sovelluksessa salattu varmuuskopio Omat tiedot -sivulta.
2. Pura päivityksen ZIP Androidin Omat tiedostot -sovelluksella.
3. Avaa GitHubissa nykyisen varsinaisen Polar Activity Analytics -sovelluksen
   repository (ei polar-v4-test). Valitse Code → Add file → Upload files.
4. Valitse puretun kansion kaikki 12 tiedostoa ja Commit changes.
5. Odota julkaisua. Avaa vanha sovellusosoite uudelleen; tarkista versio 2.16.2.
   Älä tyhjennä selaimen sivustotietoja, koska silloin paikallinen data voi kadota.

## Uutta 2.16.2 – vuosiyhteenvedon tavoitteet

- Aktiivisuustavoitteen ja askelten päiväkeskiarvon laatikoissa näkyy
  nykyinen oma tavoite. Vaaleanvihreä tausta, kun näytetty kokonaisluku
  saavuttaa tavoitteen. Puuttuva arvo pysyy neutraalina; kattavuustiedot
  ja varoitukset säilyvät. Vuosien vertailu käyttää nykyisiä tavoiteasetuksia.
- Painon ja BMI:n laatikoissa näkyy nykyinen tavoite neutraalina
  vertailutietona. Luokitteluvärejä ei muuteta.
- Kehon mittauksissa näytetään viimeisin arvo ja vuoden keskiarvo.
  Muutosluku ja sen vertailupäivä poistetaan vain vuosiyhteenvedosta.
- Muut näkymät, tallennus sekä laskentaperusteet säilyvät.

## Uutta 2.16.1 – tiiviimpi vuosiyhteenveto

- Vuoden nuoli- ja pyyhkäisyselaus säilyvät, näkyvä pyyhkäisyohje poistuu.
- Aktiivisuus, askeleet ja harjoittelu esitetään lukuarvolaatikoissa.
  Laskenta- ja kattavuustiedot avataan nuolesta; vajaa aineisto näkyy edelleen.
- Sykealueiden jakauma, prosentit ja kestot säilyvät.
- Kuusi yleisintä lajia näkyvät ensin, muut avautuvat nuolesta. Palkkiosuudet
  lasketaan kaikista kirjatuista harjoituksista.
- Kehon mittaukset: kaksi laatikkoa rinnakkain, viimeisin arvo, keskiarvo ja
  muutos; BMI:n ja painon väri sama, vyötärö-pituussuhde nykyisellä
  luokituksella silloin kun BMI on tiedossa ja alle 35. Vanhan mittauksen
  päivämäärä näkyy suoraan, tarkemmat tiedot avautuvat nuolesta.
- Kuukausiyhteenveto, muut näkymät, laskentakaavat ja salattu tietokanta
  säilyvät ennallaan. Tietoja ei tarvitse tuoda uudelleen.

## Uutta 2.16.0 – energiatiheyden viisi luokkaa

- Sovelluksen oma kuvaileva luokitus (kcal/100 g): alle 100 hyvin pieni
  (sininen), 100–alle 150 kohtuullinen (vihreä), 150–alle 300 suuri
  (keltainen), 300–alle 500 hyvin suuri (oranssi), 500 tai yli erittäin
  suuri (punainen, BMI-paletin punainen). Luokitus käyttää tarkkaa arvoa.
- Luokitus ei kuvaa elintarvikkeen terveellisyyttä tai ruokavalion
  riittävyyttä. Tilavuuspohjainen energiatiheys pysyy neutraalina.
- Laskentakaava, proteiiniluokat, annospainoarviot, tietokanta ja muut
  toiminnot säilyvät ennallaan. CSV-tietoja ei tarvitse tuoda uudelleen.

## Uutta 2.15.9 – kappalemäärät ja annospainoarviot

- Banaani: pieni 101 g, keskikokoinen 118 g, suuri 136 g (Health Canada CNF
  1704). Keitetty kananmuna: pieni 37 g, keskikokoinen 44 g, suuri 50 g
  (FatSecretin yleisen keitetyn kananmunan annoskokojen mukaiset arviot).
  Painot ovat kuorittuja syötäviä osuuksia. Tunnettu paino tai tilavuus
  syrjäyttää arvion. Tuntemattomasta koosta ei arvata painoa.
- Samannimiset elintarvikkeet yhdistetään yhteen päiväkohtaiseen korttiin.
  Eri yksiköt pidetään erillisinä määrinä; jos kaikkien määrät eivät ole
  yhteensopivia, energiatiheys jätetään näyttämättä. Puuttuvat ravinto-
  aineet eivät muutu nolliksi eikä vajaita summia esitetä täydellisinä.
- Alkuperäiset kirjaukset sekä päiväkohtaiset ravintoainesummat säilyvät
  ennallaan. Uudelleentuontia ei tarvita.

## Uutta 2.15.8 – tiiviimpi ravitsemusnäkymä

- Muut ravintoaineet näytetään mobiiliin sopivana taulukkona. Viitearvojen
  valinta toimii kuten aiemmin.
- Ruokapäiväkirja on yksi päiväkohtainen elintarvikeluettelo ilman
  ateriaotsikoita tai päivä- ja ateriakohtaisia suhde- ja tiheyslaatikoita.
- Saman nimiset tuotteet yhdistetään näkymässä vain, jos määrän yksikkö
  ja saatavilla olevat ravintoainesarakkeet täsmäävät. Epäselvät määrät
  säilyvät erillisinä. Alkuperäisiä tallennettuja kirjauksia ei muuteta.
- Elintarvikkeiden proteiini-energiasuhteesta näytetään g/100 kcal ilman
  E%-lukemaa. Väriluokittelu, energiatiheys ja muut tiedot säilyvät.
- Aiemmin tuotuja CSV-aineistoja ei tarvitse tuoda tämän muutoksen vuoksi uudelleen.

## Uutta 2.15.7 – FatSecretin annosmäärät

- Tunnistetaan myös yksisarakkeiset annosrivit FatSecretin yksityiskohtaisesta
  raportista. Aiempi, tyhjillä ravintoainesarakkeilla täydennetty muoto toimii yhä.
- Jos samalla annosrivillä on sekä massa että tilavuus, käytetään massaa.
  Pelkistä kappalemääristä ei arvioida grammoja tai millilitroja.
- Tuo aiemmin ladatut yksityiskohtaiset CSV-raportit uudelleen, jotta
  puuttuvat annosmäärät tallentuvat. Päivätason summat eivät monistu.

## Uutta 2.15.6 – ruokapäiväkirja

- Ravitsemuksen nykyisten tietojen alle lisätään päivä- ja ateriakohtaiset
  proteiini-energiasuhteet sekä grammoina ja millilitroina kirjattujen
  elintarvikkeiden määrät ja paino- tai tilavuuspohjainen energiatiheys.
- Yksittäisille elintarvikkeille näytetään annos, kirjatut ravintoaineet
  ja sovitut BMI-värisävyt (EU:n proteiiniluokat ja energiatiheysluokat).
  Värit kuvaavat koostumusta eivätkä ruokavalion riittävyyttä.
- Päivätason summat luetaan edelleen CSV:n päiväyhteenvedosta.
  Ateria- ja elintarvikerivit eivät monista niitä.
- Tiedot tallennetaan nykyisen salatun ravitsemuspäivän yhteydessä.
  Vanhempi päivä ilman ruokapäiväkirjaa toimii edelleen; tuo CSV
  uudestaan, jos tarvitset elintarviketiedot myös historialle.
  Samat päiväsummat eivät estä uusien yksityiskohtien tallentamista.
- Energiatiheys lasketaan tunnetuilta määriltä; grammoja ja millilitroja
  ei yhdistetä. Ruokapäiväkirjan yksityiskohdat kasvattavat salattua
  tietokantaa. Ei uusia rajapintoja tai automaattista hakua.
- Aiemmat kuvaajat säilyvät ennallaan.

## Uutta 2.15.5 – aktiivisuusprosentin vertailuväri

- Päiväyhteenvedon aktiivisuusprosentin taustaväri perustuu näytettyyn
  kokonaislukuun. Esimerkiksi 149,79 % näkyy arvona 150 %, joka saavuttaa
  asetetun 150 %:n tavoitteen. Puuttuva arvo pysyy neutraalina.
- Tarkka arvo, tavoite, muut vertailuvärit, tietokanta ja raportit säilyvät.

## Uutta 2.15.4 – ravitsemuksen päivän merkintä

- Vain kuluvan päivän ravitsemustiedoissa näytetään päivän tunniste.
  Tila päätellään aina valitusta päivämäärästä ja nykyisestä päivämäärästä.
- Vanhat Kesken-merkinnät eivät enää vaikuta päiväyhteenvetoon,
  ravitsemusnäkymään, kuvaajiin tai tiedontuonnin kattavuusraporttiin.
  Aikaisempi päivä ei silti tarkoita varmennettua täydellistä ruokapäiväkirjaa.
- Uusi CSV-tuonti ei tallenna keskeneräisyystietoa. Vanha tieto
  hyväksytään yhteensopivuuden vuoksi. Ei tietokantamuutosta tai uutta tuontia.
- Nykyisen päivän energian vertailuväri säilyy neutraalina.
  Aikaisempien päivien vertailu käyttää samoja sääntöjä kuin muutoin.

## Uutta 2.15.3 – yhtenäinen ajallinen navigointi

- Vasen nuoli tai pyyhkäisy oikealle siirtää vanhempaan; oikea nuoli
  tai pyyhkäisy vasemmalle uudempaan. Näppäimistön nuolet vastaavat painikkeita.
- Päiväyhteenveto ja testiympäristön päiväselaus: yksi kalenteripäivä.
- Ravitsemus: tallennettu päivä; harjoitukset: yksi tallennettu harjoitus.
- Kehon mittaukset: edellinen/seuraava tallennettu mittauspäivä.
  Lomakkeen vaihtaminen tai näkymästä poistuminen pyytää vahvistuksen,
  jos mittauksissa on tallentamattomia muutoksia.
- Kuukausi- ja vuosiyhteenvedot: yksi kalenterikuukausi tai -vuosi.
  Päivä- ja jaksovalitsimet säilyvät. Rajalla nuoli poistuu käytöstä.
- Pystysuuntainen vieritys, monikosketus ja lomakekentistä aloitettu
  ele eivät vaihda ajanjaksoa. Ei muutoksia tietokantaan tai laskentaan.

## Uutta 2.15.2 – viimeisin paino ja BMI päiväyhteenvedossa

- Päiväyhteenveto näyttää viimeisimmän painon valittuna päivänä tai
  aiemmin, ja ilmoittaa mittauspäivän, jos se eroaa valitusta päivästä.
- BMI lasketaan viimeisimmästä painosta ja pituudesta valittuun
  päivään mennessä. Painon ja pituuden päivät näkyvät tarvittaessa.
  Tulevien päivien tietoja ei käytetä.
- Värit vastaavat edelleen BMI:n viiteluokkaa. Puuttuva mittaustieto
  näkyy viivana. Aiemman painon näyttäminen ei luo uutta mittausta.
- Aktiivisuus- ja ravitsemustiedot koskevat edelleen valittua päivää.
  Kehityskuvaajat, tuonti ja tietokanta säilyvät ennallaan.

## Uutta 2.15.1 – päiväyhteenvedon värit

- Päivän aktiivisuustavoite, askeleet ja proteiinit saavat vaaleanvihreän
  taustan, kun käyttäjän oma tavoite saavutetaan tai ylitetään.
- Kirjatun energian vertailuväri on vaaleanvihreä, kun päättyneen,
  ei-keskeneräisen päivän positiivinen kirjattu energiamäärä alittaa
  oman vertailuarvon. Nolla, puuttuva ja keskeneräinen päivä ovat
  neutraaleja; ei ravitsemuksen riittävyysarviota.
- Painon ja BMI:n taustaväri on sama, suoraan BMI-kuvaajan viiteluokasta
  pyöristämättömän BMI-arvon perusteella.
  Jos BMI:tä ei voi laskea, molempien tausta on neutraali.
- Kussakin laatikossa näkyy oma tavoite. Tallennetut tavoitemuutokset
  päivittävät vertailun. Tietokanta, tiedontuonti ja kuvaajat ennallaan.

## Uutta 2.15.0 – päiväyhteenveto ja omat tavoitteet

- Etusivun päiväyhteenveto: aktiivisuusprosentti, askeleet, paino, BMI,
  kirjattu energia ja proteiinit. Oletus eilinen, päivävalitsin ja nuolet.
  Vain kyseisen päivän painomittaus näytetään; BMI käyttää viimeisintä
  siihen päivään mennessä mitattua pituutta. Puuttuva tieto = viiva.
- BMI:n yksikkö poistettu näkyvistä kaikkialta. Laskenta säilyy ennallaan.
- Kehon mittausten kuvaajien oletus viimeiset 14 vuorokautta.
- Omat tiedot → Omat tavoitteet: muokattavat henkilökohtaiset vertailuarvot
  150 %, 10 000 askelta, 2 200 kcal, 130 g, 70 kg ja BMI 25.
  Ei ravitsemuksen riittävyysarvioita tai energiansaantiohjeita.
  Tavoitteet tallentuvat salattuna ja sisältyvät salattuun varmuuskopioon.
  Vanhempi varmuuskopio ilman tavoitteita ei poista nykyisiä.
- Kuvaajissa omat tavoiteviivat: aktiivisuustavoite ja askelkeskiarvo,
  paino, BMI, kirjattu energia ja proteiinit.
- Päivätason ravitsemuskuvaajat (14, 30 tai 90 vuorokautta);
  kesken tuotu päivä oranssilla, puuttuvat päivät aukkoina.
- Ei uusia rajapintoja, automaattista hakua tai tietokantaskeeman muutosta.
  V4 ja CSV-tuonti ennallaan.

## Uutta 2.14.0 – päiväkohtainen ravitsemusnäkymä

- Etusivun Ravitsemus avaa viimeisimmän tallennetun päivän.
- Selaa pyyhkäisemällä kuten harjoituksia, nuolilla tai päivämäärävalikosta.
- Näytetään kaikki 10 FatSecretin CSV-arvoa, laskennalliset E%-osuudet ja
  natriumista johdettu suola. Puuttuva arvo ei tarkoita nollaa.
- Yleiset aikuisten ravitsemusviitteet voi piilottaa valintaruudusta.
  Ei energiatavoitetta, ravitsemuksen pisteytystä eikä kuukausi- tai vuosiraportteja.
- Kuluvan tai kesken tuodun päivän merkintä näkyy, eikä yhdestä päivästä
  päätellä ravitsemuksen riittävyyttä. Ei uusia tietokantakenttiä tai verkkohakuja.
- Aiemmin tuodut tiedot näkyvät ilman uutta tuontia. Polar V4 1.3.3 säilyy.

Viitelähde: Valtion ravitsemusneuvottelukunta ja THL, Kestävää terveyttä ruoasta –
kansalliset ravitsemussuositukset 2024:
https://www.ruokavirasto.fi/globalassets/teemat/terveytta-edistava-ruokavalio/ravitsemus--ja-ruokasuositukset/kestavaa-terveytta-ruoasta---kansalliset-ravitsemussuositukset-2024-.pdf

## Uutta 2.13.1 – FatSecretin CSV-tuonti

Tämä korvaa Android-yhteyssovelluksen suunnitelman. Ei APK:ta, Health Connect
-lukuoikeuksia, FatSecret-API:a, uusia palvelimia eikä Cloudflare-muutoksia.
Polar V4 1.3.3 säilyy toimivana; vanha salattu siirtomuoto on edelleen tuettu
taaksepäin yhteensopivuutta varten.

1. FatSecretin ruokapäiväkirjasta valitse vienti, ajanjakso ja yksityiskohtainen
   raportti (Food Diary Report - Detailed Report), tiedostomuodoksi CSV.
2. Tallenna tiedosto paikallisesti puhelimeen. CSV ei itsessään ole salattu.
3. Polar Activity → Omat tiedot → Ravitsemustiedot – FatSecret.
4. Valitse CSV (enintään 1 MiB) ja paina Tarkista ja tuo ravitsemustiedot.
5. Tarkista päiväkohtaiset arvot ja vahvista salattu tallennus.
   Erillistä siirtosalasanaa ei tarvita CSV-tiedostolle.
6. Tuonnin jälkeen tiedoston voi poistaa paikallisesta kansiosta, jos haluaa.

Luetaan Food Diary Reportin Report Details -osan päiväyhteenvedot.
Saatavilla olevat kymmenen kenttää: kokonaisenergia, rasva, tyydyttynyt rasva,
hiilihydraatit, kuitu, sokerit, proteiini, natrium, kolesteroli ja kalium.
Ei lasketa aterioita tai ruokia yhteen uudelleen; päivä-, ateria- ja
raporttisummat eivät monistu. Elintarvikkeiden nimet ja annoskoot eivät
tallennu. Tyhjä arvo ei ole nolla. Täysin tyhjä tai kokonaan nollaksi
merkitty päivä on epäselvä ja jätetään tallentamatta, jotta puuttuvat
kirjaukset eivät korvaa historiaa. Kuluva päivä merkitään keskeneräiseksi.
CSV:ssä ei ole varmennettua muodostamisaikaa, joten ennen muuttuneen
päivän korvaamista käyttäjän pitää varmistaa, että tuodaan uusin raportti.
Identtistä päivää ei tallenneta uudelleen, vanhat tuomatta jääneet päivät
säilyvät. Uusi hyväksytty yhteenveto korvaa aiemman saman päivän arvot
kokonaisuutena, puuttuvia kenttiä ei täytetä vanhoista arvoista.
Keskeneräisyydestä ei voi päätellä, että aikaisemman päivämäärän raportti
sisältää kaikki ruoka-annokset. Kattavuus on kirjattujen tietojen kattavuus.

Testattu käyttäjän yhden päivän (29.12.2026) CSV:n rakenteella sekä
keinotekoisilla monipäiväisillä tiedostoilla; ei vielä varmennettua
FatSecretin todellista viikko- tai kuukausitiedostoa. Yksityiskohtaisen
raportin suomenkielinen päivämäärämääritys on varmennettu.
Aito pidempi raportti testataan, kun sellainen on saatavilla.
Tuonnin jälkeen Omat tiedot -kohdassa näkyvä kattavuus ja salattu
varmuuskopio sisältävät ravitsemustiedot. Ei vielä ravitsemuksen
kuukausiyhteenvetoja, kuvaajia eikä energiataseanalytiikkaa.

## Aiempi 2.13.0 – ravitsemustietojen suojattu testituonti (korvattu 2.13.1 CSV-tuonnilla)

- Omat tiedot → Ravitsemustiedot – Health Connect (testituonti).
- Android-yhteyssovellus (erillinen lähdekoodipaketti) lukee vain FatSecretin
  ravitsemustietueita Health Connectista. Android 14 tai uudempi; APK on
  rakennettava ja puhelimella testattava erikseen.
- Vain käyttäjän käynnistämä 7, 14 tai 30 kokonaisen päivän haku, oletus 7;
  kuluvaa päivää ei lueta. Päivärajat Suomen aikavyöhykkeellä.
- Päivätason summat; enintään 42 ravintoainetietoa, jos niitä on Health
  Connectissa. Tietueiden lukumäärä ja kunkin kentän kattavuus näkyvät.
  Puuttuva tieto ei ole nolla. Ruokalistojen nimiä tai raakatietueita ei tuoda.
- Siirto ainoastaan salattuna .polarnutrition-tiedostona. Anna erillinen
  20–128 ASCII-merkin salasana (suosi salasanahallinnan satunnaista salasanaa).
  Älä käytä pääsovelluksen salasanaa. AES-256-GCM, satunnainen suola ja IV,
  PBKDF2-SHA256 600 000 kierrosta. Siirron purku tapahtuu paikallisesti.
- Tarkista tuonnin yhteenveto ja vahvista tallennus. Sama päivä ei monistu;
  uudempi ei-tyhjä päivä korvaa aiemman ja vanhempi ei ylikirjoita uutta.
  Tyhjä haku ei poista vanhoja merkintöjä. Aidosti poistettuja päiviä ei vielä
  synkronoida; tämä on tarkoituksellinen historian säilytys.
- Ravitsemustiedot ovat samassa salatussa paikallistietokannassa ja
  varmuuskopiossa. Ravitsemusanalyysejä, energiataseita tai tavoitteita
  ei vielä lisätty. Vanhat Polar- ja kehomittaustiedot säilyvät.
- V4-tuonti hyväksyy entiset JSON-tiedostot ja uuden salatun .polarv4-muodon.
  Worker 1.4.0 on erillinen valinnainen päivitys: salattu lataus ja
  kirjautumisyritysten nopeusrajoitus. Worker 1.3.3 toimii edelleen.

Testaa ensin pääsovelluksen päivitys, vanha historia, varmuuskopio ja V4-tuonti.
Kun Android-APK on rakennettu, testaa oikea/väärä salasana, hakuajan 7/14/30
päivän täsmäys, sama tiedosto uudestaan, päivitetty päivä ja tiedot lukituksen
jälkeen. Vertaa päiväkohtaisia arvoja FatSecretiin. Älä lähetä raakadataa
tai salasanoja GitHubiin, Cloudflareen tai keskusteluun. Raportoi vain
tietueiden määrät ja poikkeamat, joita haluat jakaa.

## Uutta 2.12.3 – harjoituksen lajin käsinkorjaus

Harjoitteluanalytiikassa valitse Tuntematon laji, halutessasi vuosi ja kuukausi.
Valitse harjoitus ja avaa Korjaa harjoituksen laji. Valitse oikea laji tai
kirjoita nimi, tallenna ja vahvista. Korjattu nimi säilyy V4-, datadumppi- ja
varmuuskopiotoinneissa. Nykyinen käsin korjattu laji voittaa myös varmuuskopion
eri lajimerkinnän samalle harjoitustunnisteelle. Muut harjoitustiedot säilyvät.

Sovellus tarkistaa avatessa paikallisesti koko historian tunnistettavissa olevat
lajit. Tunnista tallennetut lajit -painikkeella voi toistaa tarkistuksen.
Tuntemattomia koodeja ei arvata, eikä puuttuvia tunnisteita voi palauttaa ilman
alkuperäistä tietoa. V4-työkalu säilyy versiossa 1.3.3; ei automaattista hakua.

## Uutta 2.12.2 – BODYATTACK ja lajiluettelon korjaus

Polarin lajitunniste 129 tunnistetaan LES MILLS BODYATTACKiksi käyttäjän
16.12.2026 aineiston perusteella. Aiemman 14 päivän V4-tiedoston voi tuoda
uudelleen, jolloin sama harjoitus päivittyy. Uusi V4-työkalu 1.3.3 tukee
useampia lajiluettelon vastausrakenteita ja antaa tarkemman, rakenteellisen
virheilmoituksen, jos haku epäonnistuu. BODYBALANCEn numerotunnistetta ei
arvata. Se tunnistetaan luettelosta tai erikseen varmistettavasta aineistosta.

## Uutta 2.12.1 – Polarin lajiluettelo

Päivitä pääsovellus ja V4-yhteystyökalu (käytä nyt 1.3.3). V4 pyytää uuden sports:read
-lukuoikeuden ja hakee Polarin yleisen lajiluettelon samalla manuaalisella
haulla. Vain lajitunnisteet ja näyttönimet tuodaan, ei henkilökohtaisia
lajiprofiileja. Suomenkielinen nimi on ensisijainen, englanti varalla.
Vanhojen tunnistettujen lajien vakiintuneet nimet säilyvät. LES MILLS
BODYCOMBAT (130) tunnistetaan myös aiemmasta V4-tiedostosta ilman uutta hakua.
Muiden LES MILLS -lajien tekstinimet ovat tuettuja; numerotunnisteet saadaan
Polarin lajiluettelosta. Luettelo tallennetaan salattuna ja tuntemattomat
lajit korjaantuvat, jos alkuperäinen tunniste on tallessa. Jos vanhassa
harjoituksessa ei ole tunnistetta, tuo sen sisältävä aiempi V4-JSON tai
Polar-historiatiedosto uudelleen. Samalla harjoitustunnisteella oleva
harjoitus päivittyy, eikä lisätä toista kappaletta. Vanhoja tiedostoja
ei tarvitse poistaa. Lajiluettelon virhe ei estä muiden tietojen tuontia.

## Uutta 2.12.0 – harjoitusten manuaalinen V4-haku

Tämä ominaisuus tuli alun perin V4-työkaluun 1.3.0 (käytä nyt 1.3.3). Käytä samaa yhteystyökalua ja 7/14/30 päivän valintaa.
Polarin OAuth-kirjautuminen pyytää nyt myös training_sessions:read-oikeuden.
Jos Polar ei myönnä oikeutta tai harjoitushaku antaa HTTP 403, tarkista
AccessLink-sovelluksen V4-lukuoikeudet ja anna suostumus uudelleen.

- Yksi manuaalinen haku ja JSON-tiedosto sisältää aktiivisuustiedot sekä
  harjoitusten perustiedot: päivämäärä, laji, kesto, matka ja sykkeet,
  jos saatavilla, ja Polarin alkuperäisten sykealueiden kestot.
- Sama SHA-256-harjoitustunniste kuin aiemmassa Flow-arkistotuonnissa.
  Sama Polar-tunniste päivitetään, ei lisätä toista kertaa. Eri tunnisteita
  ei yhdistetä arvaamalla. Ei poisteta harjoituksia, joita ei saatu haussa.
- Uudempi haku päivittää saatavilla olevat tiedot, vanha dump ei korvaa
  uudemman haun arvoja. Puuttuvat sykealueajat eivät poista aiempia.
- Aktiivisuus- ja harjoitushakujen tulokset ilmoitetaan erikseen.
  Onnistuneet tiedot voi tuoda vaikka toinen haku epäonnistuu.
- Cloudflare Free -pyyntörajan vuoksi 30 päivän haku hakee kaikki
  harjoitusten perustiedot yhdellä pyynnöllä ja tarkentaa sykealueita
  enintään 17 uusimmalta harjoituspäivältä tarvittaessa. 7/14 päivän
  haussa kaikkien harjoituspäivien tarkennus mahtuu pyyntöbudjettiin.
  Hakematta jääneet päivät ilmoitetaan. Ei tallenneta ajallisia sykesarjoja,
  GPS-reittejä, henkilöprofiileja tai harjoitusmuistiinpanoja. Uudelle
  harjoitukselle oma sykerajalaskenta ei ole mahdollinen ilman aiemmin
  tallennettua sykehistogrammia; näytetään Polarin alkuperäiset alueet.
- Vanha V4-tiedosto, salattu varmuuskopio ja kehon mittaukset säilyvät
  yhteensopivina. Uuden formaatin tuonti edellyttää versiota 2.12.0.

## Uutta 2.11.0 – yksittäisten harjoitusten selaus

- Etusivun Harjoitteluanalytiikka avaa uusimman tallennetun harjoituksen.
- Oletuksena kaikki lajit, vuodet ja kuukaudet. Valinnaiset laji-, vuosi-
  ja kuukausisuodattimet yhdistyvät; tyhjä valinta ei rajaa tuloksia.
- Vasemmalle pyyhkäisemällä vanhempi, oikealle pyyhkäisemällä uudempi.
  Nuolipainikkeet ja harjoitusvalikko toimivat myös ilman kosketusnäyttöä.
  Saman päivän harjoitukset säilyvät erillisinä; kellonaikaa ei tallenneta.
- Yksittäisessä harjoituksessa näytetään kesto, matka, keskisyke,
  maksimisyke ja sykealueajat sekä prosentit. Jos kesto ja matka ovat
  positiivisia, näytetään niistä laskettu keskinopeus ja keskivauhti.
  Mahdollisesta sykehistogrammista näytetään aika 10 bpm:n ryhmissä.
- Ajallista sykekäyrää, nopeus- tai korkeuskäyrää ja GPS-reittiä ei
  rakenneta yhteenvetotiedoista. Nykyinen aineisto ei sisällä niitä.
- Ei uusia lajikohtaisia kehityskuvaajia eikä vertailua. Aikaisempi
  harjoitushistoria, muut näkymät, tietokanta, tiedonhaku ja varmuuskopiot
  säilyvät. V4-hakuohjelmaan ei tarvita muutoksia eikä uudelleentuontia.

## Uutta 2.10.0 – kehon mittaukset

- Etusivun Kehon mittaukset -kortin kautta lisätään paino, vyötärön ympärys
  ja pituus päivämääräkohtaisesti. Kaikki kentät ovat toisistaan riippumattomia.
  Valitse päivämäärä tai Muokkaa historiassa; tyhjennetyn aiemman kentän
  poistaminen vaatii vahvistuksen. Poista poistaa valitun päivän mittaukset.
- Pituus syötetään kerran (päivämäärällä, josta se on tiedossa), muutokset
  tallennetaan tarvittaessa uudelle päivälle. Ei ikäryhmäjaottelua.
- BMI = kg / m² ja vyötärö-pituussuhde = cm / cm. Laskenta käyttää vain
  viimeisimpiä mittauksia kyseiseen ajankohtaan mennessä. Alkuperäisiä
  mittauksia ei täydennetä keinotekoisesti. Lähtötietojen päivät näytetään.
- Kehityskuvaajissa neljä lisäkuvaajaa: paino, vyötärö, BMI, vyötärö-pituussuhde.
  Oma aikavalinta: 30 päivää, 3/6/12 kuukautta, valittu vuosi, koko historia.
  BMI:n ja vyötärö-pituussuhteen viitealueet voi piilottaa. Luokittelu
  pyöristämättömistä arvoista. NICE:n riskiluokittelu koskee BMI:tä alle 35;
  muualla selite rajoittaa tulkintaa. BMI:n yleinen aikuisten luokittelu
  ei huomioi ikää tai lihasmassaa. Ei diagnoosia tai henkilökohtaista tavoitetta.
- Kuukausi- ja vuosiyhteenvedoissa viimeisin jakson loppuun mennessä,
  todellisten mittauspäivien keskiarvo, mittausten määrä, muutos edeltävään
  mittaukseen tai jakson ensimmäiseen. BMI-keskiarvo painopäiviltä,
  vyötärö-pituussuhteen keskiarvo vyötäröpäiviltä. Jos pituus ei ollut
  tiedossa mittauspäivänä, arvoa ei lasketa jälkikäteen tulevalla pituudella.
- Kehon mittaukset ovat salatun tietokannan päivämääräkohtaisia asetusrivejä.
  Varmuuskopio sisältää ne. Vanhemmat varmuuskopiot ja Polar-datadumpit voi
  tuoda edelleen; kehon mittaukset säilyvät. Varmuuskopiosta yhdistettäessä
  saman päivän mukana olevat mittauskentät päivitetään, puuttuvat säilyvät.
- Ei muutosta kalorikulutuksen erilliseen vertailupainoon, Polarin
  korjauskertoimiin tai manuaaliseen V4-hakuun. V4-työkalu 1.2.0 säilyy
  ennallaan. Päivitä vain pääsovelluksen kaikki 11 tiedostoa.
- Lähteet: Duodecim https://www.terveyskirjasto.fi/dlk01001 ja NICE NG246
  https://www.nice.org.uk/guidance/ng246/chapter/identifying-and-assessing-overweight-obesity-and-central-adiposity

## Uutta 2.9.0 – manuaalinen Polar V4 -haku

- Päivitä ensin pääsovellus, sitten polar-v4-test-repon worker.mjs versioon 1.2.0.
- Avaa entinen V4-yhteystyökalu ja valitse 7 (oletus), 14 tai 30 päivää.
  Mukaan otetaan vain päättyneet kalenteripäivät Suomen ajassa.
- Haku käynnistyy vain käyttäjän painikkeesta ja OAuth-kirjautumisen jälkeen.
  Ei ajoitusta, automaattista Polar-hakua eikä palvelimelle tallennettavia tietoja.
- Lataa tuloksen JSON ja tuo se kohdasta Omat tiedot. Myös vanhat kuukausi-JSONit
  ja salatut varmuuskopiot toimivat edelleen. Säilytä alkuperäiset datadumpit.
- Jokainen päivämäärä säilytetään kerran. Uudempi haku voi korjata yhtä kattavan
  mittaussarjan. Vajaa haku ei korvaa kattavampaa; vanhempi haku ei ohita
  uudempaa. Aiemmat kuukausitiedostot täydentävät puuttuvaa tai kattavampaa dataa.
  Hakuaika tallennetaan mittausryhmittäin. Identtisen tiedoston uudelleentuonti
  ei lisää eikä muuta päivätietoja.
- Päivittyvät V4-askelarviot korvaavat aiemmat V4-arviot (myös vanhan arvion,
  jos se vastaa täsmälleen vanhaa V4-askelarvoa). Flow-, manuaalisia tai
  tarkistettuja askelmääriä ja harjoituksia ei korvata.
- Hakutyökalu näyttää etenemisen sekä tyhjät, virheelliset ja hakematta
  jääneet päivät. Tuontinäkymä näyttää uudet, päivitetyt ja ennallaan olevat.
- Etusivu, yhteenvedot, seitsemän kehityskuvaajaa, korjauskertoimet,
  tietokannan salaus ja kehitysympäristö säilyvät.

Myöhemmin: harjoitteluanalytiikka, FatSecret-ravitsemustiedot Android Health
Connectin kautta, manuaalinen paino/pituus/vyötärö sekä BMI ja vyötärö–pituussuhde,
yhdistetty analytiikka. Ei Samsung Healthia, FatSecretin suoraa API:a eikä
painotietojen tuontia FatSecretistä. Ei toteutettu tässä versiossa.

## Korjaus 2.8.2 – ohjelmatiedostojen päivittyminen

- Ohjelmatiedostot ja tyylit ladataan yksilöllisellä versioparametrilla,
  ja palvelutyöntekijä pyytää uuden välimuistin tiedostot uudelleen verkosta.
- Etusivu → Kehityskuvaajat näyttää "Kuvaajakoodi 2.9.0 · 7 mittaria".
  Jos selain näyttää uuden HTML-version mutta vanhan kuvaajakoodin tai
  raporttilaskennan, tarkista, että kaikki 11 tiedostoa on julkaistu.
- Sulje sovellus ja avaa uudelleen. Tarvittaessa avaa tavallinen sovellusosoite
  selaimessa lisäten osoitteen loppuun ?v=2.9.0 ja päivitä sivu.
  Älä poista sivustotietoja tai asenna tietokantaa uudelleen.
- MET-laskentaa, tietokantaa ja korjauskertoimia ei muutettu.

## Uusi käyttöliittymä (2.8.0–2.8.2)

- Sovellus avautuu lukituksen jälkeen uudelle etusivulle. Kuukauden kortti
  näyttää uusimman aineistoa sisältävän kuukauden päiväkeskiarvot.
- Kuukausiyhteenveto näyttää aktiivisuustavoitteen, aktiivisen ajan, askeleet,
  harjoitusmäärän ja -keston, sykealueet sekä lajit. Neljälle sovitulle
  mittarille näytetään rinnakkain edellinen kuukausi ja kolmen edellisen
  kuukauden keskiarvo. Keskeneräinen kuukausi vertautuu vastaaviin
  kalenteripäiviin (lyhyempi kuukausi päättyy kuukauden viimeiseen päivään).
  Päiväkeskiarvot painotetaan tunnetuilla päivillä, harjoitusmäärät ja kestot
  ovat kuukausikeskiarvoja. Jos jonkin vertailukuukauden mittari puuttuu,
  koko kolmen kuukauden vertailu jää näyttämättä. Vajaita harjoituskestoja
  ei vertailla. Muutokset lasketaan pyöristämättömistä arvoista.
- Vuosiyhteenveto näyttää aktiivisen ajan ja askeleiden summat ja päiväkeskiarvot,
  aktiivisuustavoitteen, harjoitusmäärän ja keston sekä sykealue- ja lajijakauman.
- Kehityskuvaajissa on seitsemän sovittua mittaria, yhteinen 6/12/24 kuukauden
  aikaväli tai kaikki kuukaudet/vuodet. Aikaväli päättyy uusimpaan tallennettuun
  jaksoon. Ei tietoa = aukko; kuvaajien tarkat arvot voi avata.
- 2.8.1 lisää MET-aktiivisuuden prosenttijakauman (kevyt > 1,5–<3,
  kohtalainen 3–<6, rasittava ≥6 MET), pinottuina pylväinä, sekä
  mitatun ajan kestolla painotetun keskimääräisen MET-arvon viivana.
  Jakauma suhteutetaan ainoastaan aktiiviseen MET-aikaan; puuttuva tai
  nolla-aktiivinen jakso ei muodosta jakaumaa. MET-kattavuus näkyy
  arvojen taulukossa, vajaat jaksot oranssilla. Ei uutta V4-tuontia,
  ei muutosta tietokantaan eikä kuukausi- tai vuosiyhteenvetoihin.
- Sykealuejakauma painotetaan viidelle sykealueelle tallennettujen kestojen
  mukaan, ei harjoitusten lukumäärän tai harjoituskohtaisten prosenttien mukaan.
  Mahdollisia alueiden ulkopuolisia aikoja ei lasketa mukaan prosenttijakaumaan.
  Omat sykerajat käytetään, jos sykehistogrammi on saatavilla, muuten käytetään
  Polarin alueita. Eri sykerajoista ja puutteellisista aineistoista ilmoitetaan.
- Testi- ja kehitysympäristö säilyttää version 2.7.5 yksityiskohtaiset päivä-,
  viikko-, harjoitus-, kuukausi-, vuosi- ja historiaraportit. Omat tiedot
  löytyvät myös etusivulta. Molemmat näkymät käyttävät samaa salattua
  tietokantaa. Ei tietokantamuutosta, uusia tallennettavia tietoja,
  esimerkkiaineistoa tai muutoksia kertoimiin. Lukitus tyhjentää myös uusien
  näkymien sisällöt selaimen näkyvästä käyttöliittymästä.
- V4-tietoja ei tarvitse tuoda uudelleen. Jos sykealuetietoa ei ole tallennettu,
  se voidaan tarvittaessa täydentää nykyisellä Polar-historiatuonnin toiminnolla
  "Täydennä harjoitusten laji- ja syketiedot".

## Tuo V4-kuukaudet

Omat tiedot → Tuo Polar V4 -aktiivisuustiedot → Valitse V4-tiedostot →
valitse Polar_V4_YYYY-MM.json -tiedostot → Tuo V4-tiedot → vahvista.
Samanaikaisesti voi tuoda useita kuukausia. Laskenta tehdään puhelimessa.
V4-tuonti säilyttää aiemmat askeleet ja harjoitukset, täydentää vain puuttuvia
askelpäiviä ja tallentaa päiväkohtaiset V4-yhteenvedot salattuna.
Jos olet jo tuonut V4-kuukaudet versiossa 2.7.2, niitä ei tarvitse tuoda uudelleen. Jos Polar-luokkia puuttuu, aiemmat JSON-tiedostot voi tuoda uudelleen ilman kaksoiskirjauksia. 
Älä laita henkilökohtaisia JSON-tiedostoja GitHubiin. Ne ovat latauskansiossa
salaamattomia. Säilytä ne turvallisesti, kunnes olet tarkistanut tuonnin ja
tehnyt salatun varmuuskopion.

## V4-tarkistus

Omat tiedot -kohdassa näkyy pysyvä kuukausittainen V4-kattavuus, myös jos
MET-tietoja ei ole. Tuo V4-tiedot -painikkeen jälkeen näkyy rakennetarkistus
josta käyvät ilmi tiedoston sisältämät ja laskettavissa olevat askel- ja
MET-päivät, Polar-luokkapäivät, luokkien laskettu aika sekä mittausvälit. Se näkyy myös kun tiedot ovat jo tallennettu.
Raaka-arvoja, henkilötunnisteita tai tiedostonimiä ei näytetä tarkistuksessa.
Kopioi tarvittaessa tarkistusraportti; älä jaa alkuperäistä tiedostoa.
Vanhat V4-kuukausitiedostot ja uudet 7/14/30 päivän tiedostot voi tuoda uudelleen.
Versio 2.9.0 edellyttää uuden latausvalikon saamiseksi workerin 1.2.0 päivitystä. 

## Mittarit

MET-arvio perustuu mittausjakson kestolla painotettuun MET-sarjaan.
Myös muut kuin 60 sekunnin mittausvälit hyväksytään.
Oletus: sarjan arvo kuvaa kyseisen mittausjakson MET-tasoa. Jaksot eivät
ole hetkellisiä sykemittauksia; aktiivisuusaika voi olla likimääräinen. Aktiivinen aika on MET > 1,5,
kevyt > 1,5 ja < 3, kohtalainen 3–<6, rasittava vähintään 6.
Keskimääräinen MET painotetaan mitattujen minuuttien mukaan.
Päällekkäisistä laitemittauksista identtiset poistetaan ja ristiriitaiset
mittausjaksot jätetään laskematta. Polar-luokat lasketaan luokanvaihdoista
saman mittausjakson käytettävissä olevan MET-mittausajan rajoissa. Lepo ja
istuminen eivät ole aktiivisia tasoja; tuntematon, ei mittausta ja ei
käytössä jätetään luokkalaskennan ulkopuolelle. Päällekkäiset identtiset
luokat lasketaan kerran; ristiriidat jätetään pois. Mittausaukkojen yli
ei jatketa luokkaa. Polar-luokkien kestot ovat laskettuja, eivät valmiita
Flow-yhteenvetolukuja. Jos valituilla jaksoilla on luokkia, näytetään
Polar-luokkamittarit erikseen ja aiempien jaksojen puuttuvat luokat
jäävät puuttuviksi. Jos niitä ei ole, näytetään aiempi MET-arvio. 
Aktiivinen kokonaisaika ja MET-arvioiden päiväyhteenvedot säilyvät.
Puuttuvia minuutteja ei täytetä arvioilla. Päiväkeskiarvot voivat vääristyä
eri kattavuuden vuoksi. MET-pohjaisille summille säilyy 97,5 % ajallinen kattavuusraja ja vaatimus kaikista päivistä. Polar-luokkien rekisteröityjä summia verrataan ilman aikakattavuusrajaa, kun molemmilta jaksoilta on luokkamittauksia. Yli 5 prosenttiyksikön kattavuusero tai puuttuvat mittauspäivät aiheuttavat huomautuksen. Luokkien kattavuus näkyy edelleen. Puuttuvia minuutteja ei täytetä. Vanhoja Polarin yhteenvetoja ei korvata.
Kaloriarviot näkyvät vain jos valinnainen vertailupaino on tallennettu.
Kokonaiskalorien laskenta: MET × kg × tuntia × korjauskerroin.
Oletuskerroin 0,8443 on 575952 / 682162,6 pyöristettynä (kuusi vertailukuukautta).
Yhteinen kerroin voidaan säätää Omat tiedot -sivulla; vanhat julkaistut
päiväarviot lasketaan automaattisesti uudelleen. Vain kokonaiskulutus näytetään, kokonaislukuina; erillisiä osakulutuksia ei enää lasketa. Vanhat tallenteet säilyvät, ja aiemmat varmuuskopiot ovat yhteensopivia.
Sama vertailupaino kaikille vuosille. Arviot kattavat vain mitatun ajan,
eivät vastaa Polarin virallisia kalori- tai aktiivisuusaikatietoja.

## Aktiivisuustavoite (korjattu arvio)

Päivän tavoitteen MET-arvo saadaan V4-lataustyökalulla 1.1.2.
Jos tavoitteen MET-arvo ja mittaukset ovat jo tallennettuina, V4-tietoja ei
tarvitse tuoda uudelleen. Lataustyökalua ei muuteta tässä päivityksessä.
Tavoiteprosentti näkyy päivä- ja 7 päivän näkymissä sekä kuukausi- ja
vuosivertailussa ja kehityskuvaajassa kokonaisina prosentteina.
100 % on kuvaajan tavoiteviiva.
Arvio = mitatut lepokulutuksen ylittävät MET-minuutit / Polarin minDailyMetGoal × 100 × 0,3323.
Jos suora Polar-tavoiteprosentti on saatavana, sitä ei korjata.
Yhteinen kerroin 0,3323 on neljän kuukausikohtaisen suhdeluvun aritmeettinen
keskiarvo (Polar / alkuperäinen MET-arvio), pyöristettynä neljään desimaaliin.
Tämä ei ole Polarin virallinen laskentakaava eikä riippumattomasti varmennettu arvio.
Vajaat mittauspäivät ilmoitetaan; puuttuvaa tavoitetta tai mittausta ei tulkita nollaksi.
Yli 100 % arvot säilyvät. Jaksot ovat päiväprosenttien keskiarvoja.
Raaka-arvot, kalorikerroin 0,8443, salaus ja varmuuskopiot säilyvät ennallaan.

## Jatkokehitys

- Toteutettu 2.8.0–2.8.1: etusivu, kuukausi- ja vuosiyhteenvedot, seitsemän kehityskuvaajaa
  sekä erillinen testi- ja kehitysympäristö. Seuraavaksi puhelinkäyttötestaus,
  visuaalisen ulkoasun ja käytettävyyden hienosäätö. Mahdollinen lisäominaisuus:
  kolmen kuukauden liukuva keskiarvoviiva kehityskuvaajiin.
- Aktiivisuustavoitteen kertoimen 0,3323 tarkentaminen useampien Flow-kuukausien
  perusteella. Säilytetään yhteinen kerroin kaikille vuosille. Validoidaan
  arvio myös kuukausilla, joita ei käytetä kertoimen sovitukseen. Tutkitaan
  mahdollisuutta hyödyntää Polarin virallista tavoiteprosenttia tai parantaa
  MET-laskentamallia. Nykyinen kerroin ei takaa tarkkaa kuukausikohtaista tulosta.

Kalibroinnin lähtöarvot (käyttäjän vertailuluvut):

| Kuukausi | Alkuperäinen MET-arvio % | Polar % | Korjattu arvio % |
| --- | ---: | ---: | ---: |
| Elokuu | 489,5 | 156 | 163 |
| Syyskuu | 478 | 154 | 159 |
| Lokakuu 2026 | 579,8 | 208 | 193 |
| Marraskuu 2026 | 528 | 174 | 175 |

Suurin suhteellinen poikkeama sovitusaineistossa on noin 7,4 % (lokakuu).
