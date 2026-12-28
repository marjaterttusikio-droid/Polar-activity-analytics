# Polar Activity Analytics 2.7.4

Androidin selaimessa toimivan PWA:n päivitys versioon 2.7.4. Olemassa oleva
IndexedDB, salaus, salasana ja 15 minuutin automaattinen lukitus säilyvät.

## Päivitä GitHub Pages Androidilla

1. Tee nykyisessä sovelluksessa salattu varmuuskopio Omat tiedot -sivulta.
2. Pura päivityksen ZIP Androidin Omat tiedostot -sovelluksella.
3. Avaa GitHubissa nykyisen varsinaisen Polar Activity Analytics -sovelluksen
   repository (ei polar-v4-test). Valitse Code → Add file → Upload files.
4. Valitse puretun kansion kaikki 11 tiedostoa ja Commit changes.
5. Odota julkaisua. Avaa vanha sovellusosoite uudelleen; tarkista versio 2.7.4.
   Älä tyhjennä selaimen sivustotietoja, koska silloin paikallinen data voi kadota.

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
Sama V4-kuukausitiedosto voidaan käyttää uudelleen. Cloudflareen ei tehdä
muutoksia. 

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

## Uusi: aktiivisuustavoite
Päivän tavoitteen MET-arvo saadaan uudella V4-lataustyökalulla 1.1.1.
Tuo tuore JSON samalta kuukaudelta; vanhoja tietoja ei tarvitse poistaa.
Tavoiteprosentti näkyy päivä- ja 7 päivän näkymissä sekä kuukausi- ja
vuosivertailussa ja kehityskuvaajassa. 100 % on kuvaajan tavoiteviiva.
Arvio = mitatut lepokulutuksen ylittävät MET-minuutit / Polarin minDailyMetGoal × 100.
Tämä alustava laskentatapa ei ole varmennettu Polar Flow -prosentiksi.
Vajaat mittauspäivät ilmoitetaan; puuttuvaa tavoitetta tai mittausta ei tulkita nollaksi.
Yli 100 % arvot säilyvät. Jaksot ovat päiväprosenttien keskiarvoja.
Polarin tunnuksiin ei tehdä muutoksia. Päivitä erikseen lataustyökalun worker.mjs.

