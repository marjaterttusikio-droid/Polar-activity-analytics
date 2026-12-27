# Polar Activity Analytics – ensimmäinen prototyyppi

Tämä on Android-puhelimeen sopiva PWA-prototyyppi. Se sisältää:
- mobiiliystävällisen käyttöliittymän
- IndexedDB-paikallistietokannan
- esimerkkidataa
- JSON-varmuuskopioinnin ja tuonnin
- PWA-manifestin ja service workerin

## Tärkeää
Tämä versio **ei vielä yhdisty Polar Flow'hun eikä sisällä oikeita Polar-mittauksia**. Näytettävät luvut ovat esimerkkidataa. Polar AccessLink -yhteys toteutetaan erikseen turvallisella OAuth-ratkaisulla.

## Käynnistäminen
PWA-ominaisuudet (asennus ja offline-välimuisti) vaativat HTTPS-yhteyden tai localhostin. Voit julkaista nämä tiedostot esimerkiksi GitHub Pagesissa:
1. Luo GitHubiin uusi julkinen tai yksityinen repository.
2. Lataa tämän kansion tiedostot repositoryn juureen.
3. Avaa Settings → Pages.
4. Valitse Deploy from a branch, branch `main`, folder `/ (root)`.
5. Tallenna ja odota julkaisua.
6. Avaa GitHub Pagesin antama HTTPS-osoite Androidin Chromella.
7. Valitse Chromen valikosta "Lisää aloitusnäyttöön" tai "Asenna sovellus".

## Paikallinen tallennus
Tietokanta on selainkohtainen ja sidottu julkaistuun verkkotunnukseen. Älä tyhjennä selaimen sivustotietoja ilman varmuuskopiota. Vie tiedot JSON-tiedostoksi säännöllisesti ja säilytä tiedosto turvallisesti.

## Seuraavat kehitysvaiheet
1. Polar AccessLink -OAuth-kirjautuminen.
2. Päivittäisen aktiivisuuden ja harjoitusten tuonti.
3. Mittausnäytteiden, sykealueiden ja trendien tarkempi analyysi.
4. Varmuuskopion salaus.
