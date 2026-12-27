# Polar Activity Analytics – versio 2.4

Androidille soveltuva suomenkielinen PWA. Päiväyhteenveto, arkiliikunta, harjoitushistoria, kuukausi- ja vuosiraportit sekä pitkän aikavälin kehitys. Uutta: paikallinen Polar-historiatiedostojen tarkistus ja tuonti. Versiossa 2.3 lisätty salattu IndexedDB, lukitus ja salatut varmuuskopiot säilyvät.

## Päivitä nykyinen GitHub Pages -sovellus
1. Jos vanhassa sovelluksessa on omia tietoja, tee ensin Omat tiedot → Lataa salattu varmuuskopio. Säilytä kopio turvallisesti, älä julkaise GitHubissa. Jos käytössä on vielä 2.2, vanha JSON-varmuuskopio on salaamaton.
2. Pura päivityksen ZIP Androidin Tiedostot/Samsung Omat tiedostot -sovelluksessa.
3. Avaa oma olemassa oleva GitHub-projekti Chrome-selaimessa. Valitse Code → Add file → Upload files. Tarvittaessa käytä Chromen tietokonesivustoa.
4. Valitse ZIP-paketin sisältä kaikki kymmenen tiedostoa (ei ZIP-tiedostoa eikä ylimääräistä kansiota). Lataa ne projektin juureen main-haaraan, jossa vanhat tiedostot jo ovat. Vanhat samannimiset tiedostot korvautuvat.
5. Commit changes. Odota Pages-julkaisua.
6. Sulje vanhan sovelluksen kaikki ikkunat ja välilehdet. Avaa sama GitHub Pages -osoite uudelleen verkkoyhteydellä. Jos vanha versio näkyy, päivitä sivu, sulje sovellus ja avaa jälleen. Älä tyhjennä sivustotietoja, vaihda osoitetta tai poista sovellusta ilman varmuuskopiota. Lukitusnäytössä pitäisi lukea Versio 2.4.
7. Avaa sovellus nykyisellä sovelluksen salasanallasi. Jos käytössä on versio 2.3, salattu tietokanta ja salasana pysyvät samoina. Luo uusi salalause vain, jos salattua tietokantaa ei ole aiemmin luotu.
8. Tarkista omat tiedot, raportit ja Kehitys. Valitse Omat tiedot → Lataa salattu varmuuskopio. Säilytä se turvallisesti. Vanhan salaamattoman varmuuskopion voit poistaa tarkistettuasi tietojen siirtymisen ja salatun kopion toimivuuden. Älä palaa versioon 2.2 siirron jälkeen, sillä se ei osaa lukea salattua tietokantaa.

## Tietoturva
- AES-256-GCM, salasanasta johdettu ei-vietävä avain (PBKDF2-HMAC-SHA-256, 600 000 kierrosta, satunnainen suola), satunnainen 96-bittinen nonce joka salaukselle. Salaus tarkistaa myös eheyden.
- Sama IndexedDB-tietokannan nimi, versio 2. Vanha sisältö salataan, tarkistetaan avaamalla ja salattu versio tallennetaan samassa atomisessa tapahtumassa, jossa vanhat tietueet tyhjennetään. Epäonnistuessa niitä ei poisteta. Tämä ei takaa vanhojen levyjälkien oikeuslääketieteellistä poistamista.
- Automaattinen lukitus 3 minuutin käyttämättömyydestä ja sivulta poistuttaessa; voit lukita heti Lukitse-painikkeesta. Avaaminen edellyttää sovelluksen salasanaa. Avain ja tietojen viitteet poistetaan sovelluksen aktiivisesta tilasta lukittaessa; selaimen muistista ei voida taata fyysistä pyyhintää.
- Salattu .polarbackup-varmuuskopio avautuu sen luomishetken salasanalla. Tuonti yhdistää tiedot ja tallentaa ne nykyisen tietokannan salauksella. Salaamatonta vanhaa JSON-varmuuskopiota voi tuoda erillisen vahvistuksen jälkeen. Uudet tuonnit hyväksyvät vain tuetut päivä- ja harjoitusyhteenvedon kentät; ei GPS-reittejä, tarkkoja kellonaikoja, profiilia tai jatkuvia mittauksia. Vanhat tietueet siirtyvät kokonaisina salattuun tietokantaan tietohävikin välttämiseksi.
- Salaus vaatii HTTPS:n ja Web Crypto -tuen. Ei ulkoisia kirjastoja, analytiikkaa tai datan lähettämistä; sisällön suojauskäytäntö estää sovelluksen verkkopyynnöt. Sivuston ohjelmatiedostot ladataan GitHub Pagesista. Palvelutyöntekijä välimuistittaa vain julkisen sovelluskuoren, ei käyttäjän tietoja.
- Salasanaa ei voi palauttaa. Salasanan unohtuessa tiedot voi palauttaa vain tiedossa olevalla salasanalla avattavasta varmuuskopiosta, tai aloittaa tyhjästä vahvistamalla tietokannan poiston. Salattu varmuuskopio ei poista heikon tai unohtuneen salasanan riskiä. Säilytä erillinen varmuuskopio, koska selain voi poistaa paikallisen tallennuksen.
- Suojaus vähentää paikallisen tietovuodon riskiä, mutta ei suojaa haittaohjelmilta, vaarantuneelta ohjelmakoodilta tai tiedoilta sovelluksen ollessa avattuna. GitHub-tilille kaksivaiheinen tunnistautuminen on edelleen tärkeä.

## Raportit
- Askeleet, aktiivinen aika, kokonaiskalorit ja aktiiviset kalorit: summat, keskiarvot ja kuvaajat.
- Harjoitusten määrä ja kesto, myös lajeittain.
- Kuukausiraportti näyttää päiväkohtaisen kehityksen, vuosiraportti kuukausikohtaisen.
- Valitse vapaasti kaksi kuukautta tai kaksi vuotta tallennetun historian ajalta. Valitse vertailujakso pudotusvalikosta: automaattinen edelliseen jaksoon vertailu poistuu silloin käytöstä. Rastita automaattinen vertailu uudelleen halutessasi. Molemmat jaksot nimetään taulukoissa, kuvaajissa sekä selitteissä. Vihreä = valittu, sininen = vertailu. Muutos lasketaan valitusta miinus vertailu.
- Oletuksena keskeneräisen jakson vertailu rajataan molemmissa jaksoissa samaan kalenterikohtaan (lyhyempi kuukausi ja karkauspäivä huomioidaan). Voit valita myös kaikki käytettävissä olevat päivät. Nykyinen päivä voi olla vajaa.
- Päiväkeskiarvot lasketaan vain kyseisen mittarin tunnetuista arvoista. Mittauspäivien kattavuus näkyy. Puuttuva arvo ei ole nolla. Harjoitusten määrät ovat vain tallennettujen harjoitusten lukumäärät.
- Kuvitteellinen esimerkkihistoria on erotettu omista tuoduista tiedoista. Esimerkkihistoriaa ei tallenneta omana datana.

## Pitkän aikavälin kehitys
- Kehitys-välilehdellä valitaan kaikki vuodet tai kaikki kuukaudet. Näytetään historia vanhimmasta uusimpaan, mukaan lukien tyhjät välijaksot.
- Harjoitusten määrä, harjoitusten kesto, askeleet, aktiivinen aika, kokonaiskalorit ja aktiiviset kalorit omissa graafeissaan ja samassa yhteenvetotaulukossa.
- Päiväkeskiarvon valinta muuttaa neljä päivämittaria päiväkeskiarvoiksi. Harjoitusten lukumäärä ja kesto pysyvät kokonaismäärinä.
- Nykyinen jakso ja vajaat mittaukset merkitään oranssilla. Tyhjä jakso on aukko; jos jaksolla on päivätietoja mutta ei kirjattuja harjoituksia, määrä on nolla kirjattua, ei vahvistettu nolla liikuntaa. Aikaa ei arvioida puuttuvista mittauksista.
- Kuvaaja näyttää oletuksena koko historian. Leveät kuvaajat -valinnalla voit vierittää yksittäisiä kuukausia. Tarkat arvot ja kattavuus ovat kunkin kuvaajan avattavassa taulukossa.
- Esimerkkihistoria kattaa viisi kalenterivuotta, on kuvitteellista eikä sekoitu omaan dataan.

## Tietojen tuonti
Tuettu JSON-rakenne: daily-taulukko (date YYYY-MM-DD, steps, activeMinutes, totalCalories, activeCalories) ja workouts-taulukko (id, date, sport, durationMin, distanceKm, avgHr, maxHr). Mittarit numeroina tai null/puuttuvina; minuutteina ja kilokaloreina. Harjoitustunnisteet yksilöllisiä. Alkuperäisen calories-kentän merkitys ei ole täsmällisesti määritelty, joten sitä ei automaattisesti lasketa kokonais- eikä aktiivisiin kaloreihin. Lähde sample/demo merkitsee esimerkkitietoa.
Polarin varsinaista AccessLink-yhteyttä ei ole vielä toteutettu. Polar Flow -historiatuonti tukee alla kuvattuja tunnettuja JSON-rakenteita. Tuotujen tietojen alkuperää ei varmenneta. Älä lisää GitHubiin henkilötietoja, API-avaimia tai minkäänlaisia varmuuskopioita.


## Uutta versiossa 2.4: Polar Flow -historiatuonti (ensimmäinen, kokeiltava versio)
1. Avaa sovellus entisellä salasanalla.
2. Omat tiedot → Tuo Polar-historiatiedot → Valitse Polar ZIP / JSON.
3. Valitse alkuperäinen Polarin ZIP-tiedosto tai puretut JSON-tiedostot. ZIP-paketissa saa olla enintään 30 000 tiedostoa; rajat riippuvat formaatista (tavallinen ZIP, ei ZIP64, yksittäinen tiedosto enintään 40 MiB purettuna/pakattuna). Käytä ajantasaista Chromea, jossa DecompressionStream deflate-raw on käytettävissä. Älä lähetä pakettia GitHubiin.
4. Paina Tarkista tiedostot. Pidä sovellus auki ja kosketa näyttöä tarvittaessa, sillä 3 minuutin käyttämättömyyslukitus toimii. Tarkistus voidaan keskeyttää tallentamatta.
5. Tarkista yhteenvedossa päivät, harjoitukset, mittarien kattavuus, tuntemattomat tiedostot ja virheet. Tallenna vasta kun tulos on järkevä. Älä oleta, että kaikki 5 165 tiedostoa sisältävät tietoja, joita sovellus tarvitsee.
6. Paina Tallenna salattuun tietokantaan. Vasta vahvistuksen jälkeen tietokanta kirjoitetaan salattuna. Tee salattu varmuuskopio.

Tiedoston nimen alku määrittää käsittelyn:
- training-session: tunnistetaan harjoitusrakenne exercises ja startTime tai tiedoston päivämäärä. Yksi tiedosto on yksi harjoituskerta; monilajisessio raportoidaan yhdistettynä lajina. ISO 8601 -kesto, yksiselitteisesti nimetyt millisekunnit ja mittarit muunnetaan. Säilytetään vain yhteenvedot; ei raakaa syke- tai GPS-dataa eikä tarkkoja kellonaikoja.
- activity: ainoastaan tunnistetut, yksiselitteiset päiväsummat (askeleet, aktiivinen aika, erikseen nimetyt kokonaiskalorit ja aktiiviset kalorit). Tuntemattomia kenttiä ja raakanäytteitä ei lasketa arvioiksi; puuttuva tieto jää puuttuvaksi. Polarin virallisen ohjeen mukaan vienti ei sisällä kaikkia algoritmien laskemia aktiivisuusmittareita.
- training-target: ei tuoda toteutuneena harjoituksena.
- fitness-test: ohitetaan tässä versiossa.
- Muut tiedostot: ohitetaan. Ei tallenneta nimiä, profiileja tai yksittäisiä mittausarvoja.
- Päivät yhdistetään päivämäärällä. Harjoitusten tunniste on tiiviste alkuperäisestä tunnisteesta tai tiedoston nimestä. Sama tunniste ei kerrytä uutta harjoitusta. Tunnisteen muuttuminen toisessa viennissä voi aiheuttaa kaksoiskappaleita. Ristiriitainen aiempi arvo säilyy, puuttuvat kentät täydennetään.
- Tietoja ei siirretä verkkoon. Tiedostot puretaan muistissa yksi kerrallaan, salattu IndexedDB säilyy ennallaan. Alkuperäinen Polarin ZIP-paketti on salaamaton erillinen tiedosto puhelimessa; suojaa se.

Testattu synteettisellä ZIP-aineistolla ja vanhojen raporttien testeillä, ei käyttäjän todellisella Polar-paketilla eikä Androidin fyysisellä laitteella. Siksi todellinen yhteensopivuus tarkistetaan ensin tuonnin esikatselussa.
