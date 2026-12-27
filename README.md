# Polar Activity Analytics – versio 2.2

Androidille soveltuva suomenkielinen PWA. Päiväyhteenveto, arkiliikunta, harjoitushistoria, kuukausi- ja vuosiraportit, JSON-varmuuskopiointi, IndexedDB ja offline-sovelluskuori.

## Päivitä nykyinen GitHub Pages -sovellus
1. Avaa vanha sovellus ja Omat tiedot → Vie omat tiedot. Pidä JSON-varmuuskopio vain omassa turvallisessa tallennustilassa. Se EI ole salattu eikä sitä saa julkaista GitHubissa.
2. Pura päivityksen ZIP Androidin Tiedostot/Samsung Omat tiedostot -sovelluksessa.
3. Avaa oma olemassa oleva GitHub-projekti Chrome-selaimessa. Valitse Code → Add file → Upload files. Tarvittaessa käytä Chromen tietokonesivustoa.
4. Valitse ZIP-paketin sisältä kaikki kahdeksan tiedostoa (ei ZIP-tiedostoa eikä ylimääräistä kansiota). Lataa ne projektin juureen main-haaraan, jossa vanhat tiedostot jo ovat. Vanhat samannimiset tiedostot korvautuvat.
5. Commit changes. Odota Pages-julkaisua.
6. Sulje vanha sovellus ja avaa sama GitHub Pages -osoite uudelleen verkkoyhteydellä. Jos vanha versio näkyy, päivitä sivu, sulje sovellus ja avaa jälleen. Älä tyhjennä sivustotietoja tai poista sovellusta ilman varmuuskopiota. Sivun alatunnisteessa pitäisi lukea Versio 2.2.
7. Avaa Raportit ja kokeile Kuukausi ja Vuosi. Avaa myös uusi Kehitys-välilehti.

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

## Tietojen tuonti ja tietosuoja
Samaa tietokantaa (polar-activity-analytics, versio 1) ja samoja tauluja käytetään kuin alkuperäisessä sovelluksessa. GitHub Pages -osoitteen on pysyttävä samana. JSON-tuonti yhdistää tiedot ja korvaa saman päiväavaimen tai harjoitustunnisteen vanhan tietueen; tee varmuuskopio ennen tuontia. Vanhoja demotietueita ei näytetä omana datana.
Tuettu JSON-rakenne: daily-taulukko (date YYYY-MM-DD, steps, activeMinutes, totalCalories, activeCalories) ja workouts-taulukko (id, date, sport, durationMin, distanceKm, avgHr, maxHr). Mittarit numeroina tai null/puuttuvina; minuutteina ja kilokaloreina. Harjoitustunnisteet yksilöllisiä. Alkuperäisen calories-kentän merkitys ei ole täsmällisesti määritelty, joten sitä ei automaattisesti lasketa kokonais- eikä aktiivisiin kaloreihin. Lähde sample/demo merkitsee esimerkkitietoa.
Polarin varsinaista AccessLink-yhteyttä tai Polar Flow -tiedostomuodon automaattista muunnosta ei ole vielä toteutettu. Tuotujen tietojen alkuperää ei varmenneta. Varmuuskopio on edelleen salaamaton. Älä lisää GitHubiin henkilötietoja, API-avaimia tai varmuuskopioita.
