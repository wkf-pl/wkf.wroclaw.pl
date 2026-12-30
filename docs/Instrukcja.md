# Instrukcja obsługi panelu administracyjnego WKF

## Logowanie

Otwórz [panel administracyjny WKF](https://wkf.wroclaw.pl/admin).

Konto zakłada administrator serwisu. Po założeniu konta otrzymasz e-mail z zaproszeniem do panelu i linkiem do ustawienia pierwszego hasła. Link jest ważny przez 24 godziny. Po jego wygaśnięciu poproś administratora o ponowne wysłanie zaproszenia.

Zaloguj się adresem e-mail przypisanym do konta i ustawionym hasłem. Jeśli masz aktywne konto i nie pamiętasz hasła, kliknij **Nie pamiętasz hasła?** i podaj ten sam adres. Po pięciu nieudanych próbach logowania z rzędu odczekaj 10 minut lub skontaktuj się z administratorem.

### Ustawianie i zmiana hasła

Ustaw hasło o długości 15–128 znaków i powtórz je w drugim polu. Możesz używać małych i dużych liter, polskich znaków, spacji i znaków specjalnych. Miernik obok pola hasła musi wskazać co najmniej 3 z 4 punktów. Panel odrzuca m.in. hasła znalezione w bazie wycieków lub złożone w całości z powtórzeń typu `abcabc…`. Przy zmianie hasła wybierz hasło inne niż dotychczasowe.

Pod polami hasła znajdziesz rozpoznane wzorce, wskazówki, jak wzmocnić hasło, oraz orientacyjne czasy jego odgadnięcia w różnych scenariuszach. Najwyższa wyświetlana wartość to **Co najmniej 100 lat**.

Możesz wygenerować losowe hasło o długości 16–32 znaków w menedżerze haseł, np. Bitwarden lub Proton Pass. Zapisz je w sejfie menedżera, a przy kolejnym logowaniu skorzystaj z automatycznego uzupełniania.

## Panel administracyjny

Po lewej stronie panelu administracyjnego znajdziesz kolekcje, np. **Strony**, **Wpisy** i **Wydarzenia**, oraz ustawienia, np. strony głównej czy własnego konta. Zawartość listy zależy od przypisanych ról. Aby ją schować, kliknij przycisk `<` nad listą.

![Elementy panelu administracyjnego](img/panel.png)

Kliknij pozycję w lewym panelu, aby otworzyć listę elementów kolekcji lub formularz ustawień.

Kliknij swoją nazwę w prawym górnym rogu, aby otworzyć **Konto** lub się wylogować. Jeśli masz rolę **Klubowicz**, znajdziesz tam też własną **Wizytówkę**.

### Elementy lewego panelu

Lista po lewej to niejako "spis treści" panelu administracyjnego. W zależności od ról użytkownika może zawierać następujące pozycje:

- **Strony** - stałe, tematyczne strony serwisu. Stanowią jego szkielet i najczęściej to one pojawiają się w menu i innych elementach nawigacyjnych serwisu.
- **Wpisy** - czyli posty na blogu. Datowane wpisy, które zwykle są zapowiedzią, ogłoszeniem albo relacją z jakiegoś wydarzenia.
- **Wydarzenia** i **Rodzaje wydarzeń** - ogłoszenia i opisy organizowanych przez Klub wydarzeń. Są jak Strony, ale dodatkowo mają przypisane daty i czasy rozpoczęcia i zakończenia, miejsce i inne właściwości charakterystyczne dla wydarzeń. Na stronie Klubu pokazują się również na stronie głównej jako karuzela i kalendarz Wydarzeń. Można je też zasubskrybować do swojego kalendarza. Rodzaje pozwalają przypisać danemu wydarzeniu ikonkę i kolor.
- **Cykle wydarzeń** - większość wydarzeń organizowanych przez Klub jest cykliczna i dla ich obsługi powstały Cykle. Stanowią jednocześnie stronę opisującą dany cykl i listującą poszczególne wydarzenia jak i szablon, z którego można tworzyć kolejne wydarzenia.
- **Tematy** - hierarchiczne kategorie przypisywane m.in. Stronom, Wpisom i Wydarzeniom. Mogą mieć podtematy i określają, czego dotyczy treść.
- **Tagi** i **Grupy tagów** - etykiety dla Stron, Wpisów, Wydarzeń itd. Opisują cechy danej treści. Mogą być zbierane w grupy, po których później można filtrować wyniki w wyszukiwarkach na stronie Klubu.
- **Media** - biblioteka obrazów, plików PDF, innych obsługiwanych dokumentów i archiwów ZIP.
- **Wizytówki klubowiczów** - lista wizytówek dostępna dla osób z uprawnieniem do odczytu wszystkich wizytówek, np. dla Moderatorów i Administratorów.
- **Miejsca** - puby, kluby i inne lokacje, w których odbywają się wydarzenia. Zdefiniowane raz, mogą być wykorzystywane w wielu Wydarzeniach, bez potrzeby wprowadzania wszystkich danych ponownie.
- **Partnerzy** - firmy i organizacje, z którymi współpracujemy, np. współorganizatorzy i patroni wydarzeń lub właściciele miejsc.
- _**Strona główna**_ - te sekcje zarządzają wyglądem strony głównej oraz nagłówków i stopek wszystkich stron serwisu.
- **Szablony stron** definiują wygląd i treści poszczególnych rodzajów podstron serwisu, np. stron wydarzeń, bloga czy profilu klubowicza.
- **Szablony widoków listingu** - na stronie często wymienia się listy stron, wydarzeń, wpisów i innych rzeczy. Każda z tych rzeczy może być pokazana w różny sposób: jako linijka tekstu, kafelek z obrazkiem i napisem albo pełna karta z obrazkiem i szczegółami. Tu można zdefiniować często używane widoki tych rzeczy.
- **Aliasy adresów** - niektóre rzeczy możemy chcieć udostępniać pod innym adresem, niż wynikałoby to z mechanizmów serwisu. Zwykle chodzi o uproszczenie adresu ale czasem również o zapewnienie dostępu po przeniesieniu jakiejś treści pod nowy adres. Tu definiujemy te przekierowania.
- **Użytkownicy** - lista kont użytkowników.
- **Grupy użytkowników** pozwalają przypisać treść całemu zespołowi. Członek grupy przypisanej jako właściciel może edytować treść, jeśli jego rola daje mu prawo do edycji własnych elementów. Zwykle każda sekcja Klubu ma swoją grupę.
- **Role** - każdy użytkownik może mieć wiele ról, które dają mu uprawnienia do poszczególnych elementów panelu administracyjnego.
- **Rejestr zmian treści** pokazuje, kto i co zmienił w panelu administracyjnym.
- **Rejestr zmian haseł** odnotowuje, kto nałożył wymóg zmiany hasła, których kont dotyczył i jaki wyznaczono termin.
- **Powiadomienia administracyjne** pozwalają ustawić w panelu widoczną dla wszystkich zalogowanych wiadomość. Zwykle jest to ogłoszenie o pracach serwisowych.
- **Konto** - ustawienia konta użytkownika, w tym nazwa wyświetlana, adres e-mail, hasło i motyw panelu.
- **Wizytówka** - profil publiczny klubowicza z opisem, zdjęciem i wybranymi sposobami kontaktu.

### Uprawnienia

Uprawnienia ról są konfigurowalne. Określają, jakie czynności możesz wykonać w poszczególnych sekcjach panelu, np. czy możesz dodawać Strony albo edytować tylko własne. Jeśli masz kilka ról, ich uprawnienia się sumują. Przeniesienie do kosza, przywrócenie z kosza i trwałe usunięcie to osobne czynności.

Poniższy opis przedstawia konfigurację ról według kopii z 30 listopada 2026 r.

- **Użytkownik** - rola przypisywana domyślnie, gdy administrator zakłada konto bez wskazania innej roli. Każdy zalogowany użytkownik ma dostęp do ustawień własnego konta.
- **Klubowicz** - pozwala utworzyć i edytować własną wizytówkę.
- **Autor** - może dodawać Strony, Wpisy, Wydarzenia, Cykle wydarzeń, Partnerów i Media. Może edytować i usuwać własne pozycje w tych kolekcjach, również te przypisane grupie, do której należy. Może przywracać z kosza Strony, Wpisy, Wydarzenia, Cykle i Partnerów. W **Rodzajach wydarzeń** może dodawać i edytować pozycje.
- **Redaktor** - może dodawać, edytować i usuwać Strony, Wpisy, Wydarzenia, Cykle, Partnerów i Media niezależnie od właściciela. Może przywracać z kosza Strony, Wpisy, Wydarzenia, Cykle i Partnerów. Zarządza też Miejscami, Tematami, Tagami, Grupami tagów i Rodzajami wydarzeń oraz edytuje stronę główną, nagłówek i stopkę.
- **Moderator** - może edytować i usuwać Strony, Wpisy, Wydarzenia, Cykle, Partnerów, Media i wizytówki klubowiczów. Może przywracać z kosza pozycje z tych kolekcji, które go obsługują. Ma wgląd w **Rejestr zmian treści** oraz dostęp do edycji strony głównej, nagłówka i stopki.
- **Administrator** - zarządza kontami, grupami użytkowników, rolami, wizytówkami klubowiczów, aliasami adresów oraz szablonami stron i widoków listingu. Może trwale usuwać wizytówki oraz zarządzać powiadomieniami administracyjnymi i wymogami zmiany hasła.

### Listy

Kliknij nazwę kolekcji w lewym menu, aby otworzyć listę jej elementów. Możesz wyszukiwać i filtrować pozycje, otwierać ich szczegóły lub zaznaczyć kilka pozycji i wykonać dostępną operację masową.

![Lista elementów kolekcji Wpisy](img/list.png)

Wyszukiwanie
![Wyszukiwanie](img/list-search.png)

Filtrowanie
![Filtrowanie po autorze](img/list-filters.png)

Operacje masowe
![Operacje masowe](img/list-multiselect.png)

Można także wybierać kolumny do wyświetlenia.
![Wybór kolumn do wyświetlenia](img/list-columns.png)

### Szczegóły elementu kolekcji

W kolekcjach takich jak **Strony**, **Wpisy**, **Wydarzenia** i **Cykle wydarzeń** formularz ma pasek statusu z przyciskami akcji, główną część z polami i blokami oraz prawy panel metadanych. W kolekcjach takich jak **Media** i **Tagi** użyj przycisku **Zapisz**, aby od razu wprowadzić zmiany.

![Widok szczegółów Strony](img/details.png)

W sekcji **Treści** nowej Strony, Wpisu, Wydarzenia lub Cyklu panel wstawia blok **Treść** na tekst z formatowaniem. Kolejne bloki dodasz przyciskiem **Dodaj blok treści** pod ostatnim blokiem. Aby zwinąć albo rozwinąć wszystkie bloki, użyj poleceń **Zwiń wszystko** i **Pokaż wszystkie** nad listą bloków.

#### Prawy panel

Pola w zwijanym panelu po prawej zależą od kolekcji.

1. **Slug** - część adresu URL, zapisywana małymi literami od `a` do `z`, cyframi i myślnikami. Panel może wygenerować slug z tytułu. Możesz go zmienić, ale zmieni się wtedy także adres treści.
2. **Element nadrzędny** - umieszcza treść w hierarchii serwisu. Dla Strony, Wpisu, Cyklu i samodzielnego Wydarzenia możesz wskazać Stronę nadrzędną. W przypadku Wydarzenia przypisanego do cyklu to cykl jest elementem nadrzędnym.
3. **Tematy** i **Tagi** pomagają wyszukiwać treści. Tematy mówią, **o czym** jest dana treść, a tagi opisują jej cechy.
4. **Autor** - osoba, której przypisujesz autorstwo treści. Domyślnie panel podstawia bieżącego użytkownika. Możesz wskazać inną osobę.
5. **Właściciele** - użytkownicy i grupy, dla których ta treść jest własna. Pole ma znaczenie przy uprawnieniach ograniczonych do własnych treści.
6. **Data publikacji** - pole uzupełniane automatycznie przy pierwszej publikacji.

#### Status i akcje

W kolekcjach ze szkicami kliknij **Zapisz szkic**, aby zachować pracę i wrócić do niej później. Czytelnicy nadal widzą ostatnią opublikowaną wersję treści. Kliknij **Opublikuj zmiany**, aby udostępnić nową wersję. Jeżeli panel zaznaczy pola z błędami, np. pusty blok **Treść**, uzupełnij je i ponów publikację.

Pod tytułem formularza widać status oraz daty **Ostatnio zmodyfikowany** i **Utworzono**. Przyciski po prawej pozwalają zapisać szkic, opublikować zmiany lub otworzyć podgląd, jeśli jest dostępny. W menu dodatkowych akcji znajdziesz m.in. **Cofnij publikację**. Pole **Data publikacji** znajduje się w prawym panelu.

Przed publikacją użyj przycisku **Podgląd**, aby sprawdzić, jak treść będzie wyglądała na stronie. Przy pierwszej edycji nowego elementu najpierw zapisz szkic. Jeśli formularz zawiera niezapisane zmiany, panel sprawdzi pola i zapisze zmiany jako szkic przed otwarciem podglądu w nowej karcie. Gdy wszystkie zmiany są już zapisane, podgląd otworzy się od razu.

#### Wersje

W kolekcjach z historią kliknij **Wersje** nad przyciskami akcji, aby przejrzeć zachowane szkice i wcześniejsze publikacje. Panel przechowuje do 50 wersji na dokument m.in. dla Stron, Wpisów, Wydarzeń i Cykli, a dla wizytówek do 20.

![Lista wersji Strony](img/versions.png)

Kliknij datę wersji, aby porównać ją z poprzednią. W widoku porównania możesz wybrać inną wersję jako punkt odniesienia.

![Porównanie wersji Strony](img/version-comparison.png)

Możesz przywrócić wybraną wersję albo wrócić do edycji. Jeśli wybierzesz **Przywróć jako szkic**, kliknij **Opublikuj zmiany** dopiero po sprawdzeniu przywróconej treści.

### Bloki

Panel administracyjny pozwala umieszczać na stronach serwisu różnorodne rodzaje treści w różny sposób. Aby to zrealizować serwis korzysta z bloków. Są ich trzy rodzaje:

![Selektor bloków](img/block-selector.png)

- **bloki treści** - prezentują różne rodzaje treści:
  - **Treść** - sformatowany tekst
  - **Listing** - lista elementów serwisu: Stron, Wpisów, Wydarzeń itd.
  - **Galeria mediów** - pokazuje galerię obrazków
  - **Załączniki** - pokazuje różne pliki, które można dołączyć do strony
- **bloki układu** - pozwalają ułożyć treści na stronie:
  - **Układ kolumnowy** - dzieli miejsce na 2–4 kolumny, w które można wstawić inne bloki
  - **Grupa sekcji** - pozwala połączyć kilka bloków pionowo. Później można dekorować lub ustawiać widoczność dla całej grupy
  - **Zakładki** - blok z zakładkami na górze, który tworzy widoki, które można przełączać
  - **Odstęp** - dodatkowy odstęp między innymi blokami
- **elementy** - bloki specjalistyczne:
  - **Tekst** - krótki tekst z podstawowym formatowaniem, np. pogrubieniem, kursywą i podkreśleniem
  - **Nagłówek** - wstawia dekoracyjny nagłówek z opcjonalną ikoną
  - **Odnośniki akcji** - pozwala wstawiać linki i przyciski
  - **Karta** - specyficzny blok prezentujący jeden temat i pozwalający dodać pod spodem linki
  - **Kalendarz** - pokazuje Wydarzenia, Wpisy lub oba typy treści według dat
  - W szablonach stron można dodatkowo użyć bloków **Ikona**, **Treści bieżącego elementu**, **Pole bieżącego elementu** i **Wiersz pól**. Ich dostępność zależy od szablonu i miejsca, w którym dodajesz blok.

#### ![Ikona bloku Treść](img/block-content-icon.png) Blok treści

Wspólne części interfejsu bloków pokażemy na przykładzie bloku treści.

![Blok treści](img/block-content.png)

1. **Uchwyt** pozwala przeciągnąć blok w inne miejsce.
2. **Menu bloku** zawiera m.in. polecenia przesuwania, kopiowania i usuwania.
3. **Przycisk zwijania** zostawia widoczną tylko belkę tytułową, co ułatwia zmianę kolejności bloków. Blok możesz zwinąć także kliknięciem belki.
4. **Ramka** pozwala wybrać złoty **Obrys** lub **Brak**.
5. **Powierzchnia** określa tło bloku.
   - **Przezroczysta** pokazuje tło otaczającego bloku albo strony.
   - **Domyślna** daje ciemnogranatowy kolor tła.
   - **Subtelna** daje nieco jaśniejsze, niebieskie tło.
   - **Odwrócona** daje złote tło i ciemnogranatowy tekst.
   - **Obraz** pozwala wybrać tło z biblioteki Mediów.

Edytor tekstu ma podstawowe narzędzia formatowania, np. pogrubienie i kursywę. Pozostałe oznaczenia na zrzucie wskazują następujące opcje.

6. Wstawienie relacji do innego elementu serwisu, poziomej linii lub obrazu z biblioteki Mediów.
7. Wybór rodzaju tekstu, np. akapitu, nagłówka lub listy.
8. Wybór wielkości tekstu. Wprowadzający jest większy, a kompaktowy mniejszy od podstawowego.
9. Wyrównanie tekstu.
10. Ustawienie interlinii.

#### ![Ikona bloku Listing](img/block-listing-icon.png) Listing

Listing pozwala wstawić na stronę listę Stron, Wpisów, Wydarzeń, Cykli wydarzeń, Partnerów, Miejsc lub Wizytówek. W jednym bloku możesz połączyć kilka źródeł, np. Wpisy i Wydarzenia.

Blok ma trzy zakładki: **Treści**, **Wyszukiwanie** i **Prezentacja**.

##### Zakładka Treści

W tej zakładce ustawiasz, **co** pojawi się w listingu. Wybierz **Ręczny** albo **Filtry** w polu **Tryb wyboru**. W szablonie obsługującym powiązania możesz też wybrać **Relacja bieżącego elementu**, a następnie wskazać np. **Partnerzy bieżącego wydarzenia**.

- **W trybie ręcznym** wybierasz konkretne opublikowane pozycje.
  ![Tryb ręczny bloku Listing](img/block-listing-manual.png)
  Kliknij **Dodaj Treść**, wybierz typ, np. **Strona**, a potem pozycję z tej kolekcji, np. „O nas”. Możesz wpisać fragment nazwy lub tytułu, aby zawęzić listę. Powtórz te kroki dla kolejnych pozycji i ustaw ich kolejność.

- **W trybie filtrów** określasz źródła i warunki, według których listing dobiera pozycje.
  ![Tryb Filtry z polami Źródła i Warunki](img/block-listing-filters.png)
  W polu **Źródła** (1) wybierz jedną lub więcej kolekcji. Bez dodatkowych warunków listing dobiera opublikowane treści z wybranych źródeł z uwzględnieniem limitu wyświetlania. Miejsca nieaktywne pojawią się po włączeniu opcji **Uwzględnij nieaktywne miejsca**.

  Aby zawęzić wyniki, kliknij **Dodaj Warunek**. W nowym wierszu (2) wybierz **Pole**, np. **Tytuł**, **Tag** lub **Temat**. Następnie wybierz **Operator** dostępny dla tego pola, np. **zawiera** dla tagu, i podaj wartość, jeśli operator jej wymaga.

  > Aby pokazać Strony i Cykle wydarzeń oznaczone tagiem „Konwencja › Fantasy”, wybierz te dwie kolekcje w polu **Źródła**, a następnie ustaw warunek **Tag → zawiera → Konwencja › Fantasy**.

  Gdy dodasz kolejny warunek, **ORAZ** połączy warunki mające zastosowanie do danego źródła. Na poniższym zrzucie zarówno Cykle wydarzeń, jak i Wpisy muszą mieć tag „Fantasy”. Ograniczenie do ostatnich 30 dni dotyczy tylko Wpisów.
  ![Dwa warunki w filtrze bloku Listing](img/block-listing-multifilters.png)
  Przy każdym warunku panel pokazuje, których źródeł dotyczy. W podsumowaniu **Jak zadziała ten filtr** możesz sprawdzić, jakie kryteria musi spełnić każde źródło.

W trybie **Filtry** możesz wybrać **Sortowanie**. Jeśli listing ma 12 wyników, a w polu **Elementy na stronę** wpiszesz 3, przełącznik **Włącz paginację** wpłynie na to, ile pozycji czytelnik może zobaczyć.

- **Włączony** - czytelnik może przechodzić między stronami po trzy pozycje.
- **Wyłączony** - listing pokazuje tylko trzy pierwsze pozycje. Aby wyświetlić trzy najnowsze wpisy, ustaw też **Sortowanie → Najnowsze**.

Karuzela działa bez paginacji. Pole **Elementy na stronę**, w niektórych widokach nazwane **Limit wyników karuzeli**, ogranicza liczbę pozycji w całej karuzeli.

##### Zakładka Wyszukiwanie

W trybie **Filtry** przejdź do tej zakładki i włącz **Pozwól czytelnikowi przeszukiwać listę**, aby odwiedzający mogli zawężać wyniki na stronie.

![Wyszukiwanie w bloku Listing – panel](img/block-listing-search.png)

Dostępne przełączniki zależą od źródeł wybranych w listingu.

- **Fraza** - fragment tytułu lub streszczenia.
- **Data** - data treści, np. publikacji Wpisu lub rozpoczęcia Wydarzenia.
- **Tagi** - tagi przypisane do treści objętych listingiem. W polu **Grupy tagów** możesz dodać osobne filtry dla wybranych grup.
- **Tematy** - tematy przypisane do treści. Wybór tematu uwzględnia również jego podtematy.
- **Dział serwisu** - gałąź treści pod wybraną Stroną lub Cyklem wydarzeń.
- **Autor** - osoba wskazana w polu **Autor** danej treści.
- **Typ treści** - rodzaj elementu, np. Strona, Wpis lub Wydarzenie.

![Wyszukiwanie w bloku Listing – strona](img/block-listing-search-results.png)

##### Zakładka Prezentacja

Tutaj ustawiasz, jak będą **wyglądały** elementy listingu. W polu **Szablon widoku** wybierz jeden z dostępnych, opublikowanych szablonów z biblioteki. Poniżej pokazano przykładowe widoki.

- **Karty**
  ![Widok kart](img/block-listing-presentation-card.png)
- **Siatka**
  ![Widok siatki](img/block-listing-presentation-grid.png)
- **Lista kompaktowa**
  ![Widok listy kompaktowej](img/block-listing-presentation-list.png)
- **Karuzela**
  ![Widok karuzeli](img/block-listing-presentation-carousel.png)
- **Kafelki**
  ![Widok kafelków](img/block-listing-presentation-tile.png)

Rozwiń **Dostosuj wygląd**, aby zmienić ustawienia wybranego szablonu w tym listingu.

![Dostosowywanie wyglądu listingu](img/block-listing-presentation-custom.png)

Po zmianie ustawień użyj **Podglądu**, aby zobaczyć listing na stronie.

- **Ramka**, **Powierzchnia** i **Odstępy wokół elementów** dotyczą całego listingu. **Odstępy między elementami** określają przerwy między pozycjami.
- **Obramowanie elementu** i **Wypełnienie elementu** dotyczą każdej pozycji z osobna.
- **Obraz zastępczy** określa, co pojawi się w miejscu obrazu, gdy wybrany widok pokazuje obraz, a dany element go nie ma.
- **Przywróć ustawienia szablonu** pojawia się po zmianie ustawień listingu. Kliknij, aby wrócić do ustawień szablonu.
- **Odłącz od szablonu** zachowuje bieżący wygląd listingu jako **Ustawienia własne**. Od tej pory listing jest niezależny od późniejszych zmian szablonu.

#### ![Ikona bloku Galeria mediów](img/block-media-gallery-icon.png) Galeria mediów

Galeria pokazuje obrazy z biblioteki **Media**. Czytelnik może kliknąć miniaturę, aby powiększyć obraz. Tekst z pola **Opis** w Mediach pojawia się pod miniaturą.

- **Tryb Ręczny** przydaje się, gdy chcesz wybrać konkretne zdjęcia i ustawić ich kolejność. W sekcji **Pliki** kliknij **Dodaj Plik**. W polu **Plik** użyj **Wybierz z istniejących**, aby wskazać zdjęcie z Mediów, albo **Dodaj**, aby przesłać nowe. Przeciągnij pozycje za uchwyty, aby je uporządkować.
  ![Galeria mediów w trybie Ręczny z polem Plik i przyciskiem Dodaj Plik](img/block-media-gallery-manual.png)
- **Tryb Filtry** dobiera obrazy według oznaczeń w Mediach. Wybierz **Temat**, **Tag** lub oba pola. Temat obejmuje również jego podtematy. Jeśli ustawisz oba pola, obraz musi spełniać oba warunki. Przy pustych polach galeria dobiera obrazy z całej biblioteki, z uwzględnieniem limitu wyświetlania. Wybierz **Sortowanie** według czasu dodania lub nazwy pliku. W polu **Komunikat pustego wyniku** możesz wpisać tekst na wypadek, gdy żaden obraz nie pasuje.
  ![Galeria mediów w trybie Filtry z polami Temat, Tag i Sortowanie](img/block-media-gallery-filters.png)

W polu **Widok** wybierz **Siatka**, **Karty** albo **Lista**. Pole **Elementy na stronę** określa, ile obrazów widać naraz. Przełącz **Włącz paginację** na **Tak**, jeśli czytelnik ma móc przejść do następnych obrazów. Przy wyłączonej paginacji wyświetlą się tylko pierwsze obrazy, do ustawionego limitu.

#### ![Ikona bloku Załączniki](img/block-attachments-icon.png) Załączniki

Użyj tego bloku, aby udostępnić pliki z Mediów, np. regulamin w PDF, kartę postaci albo archiwum ZIP. W standardowym widoku pozycja zawiera odnośnik do pliku, jego nazwę i typ oraz rozmiar i opis, jeśli są dostępne.

W **Trybie wyboru** ustaw **Ręczny**, aby wskazać konkretne pliki. Użyj **Dodaj Plik** i wybierz plik z biblioteki lub prześlij nowy. Ustaw kolejność tak samo jak w galerii.

![Załączniki w trybie Ręczny z wybranym plikiem PDF i ustawieniami widoku](img/block-attachments-manual.png)

Wybierz **Filtry**, jeśli lista ma uzupełniać się automatycznie. Przykładowo oznacz pliki w Mediach tagiem „Materiały dla uczestników”, a w bloku wybierz ten sam **Tag**. Możesz także ustawić **Temat**, **Sortowanie** i **Komunikat pustego wyniku**. Przy pustych polach **Temat** i **Tag** blok dobiera pliki z całej biblioteki, więc sprawdź wyniki przed publikacją. **Elementy na stronę** i **Włącz paginację** działają tak samo jak w galerii. W układzie karuzeli paginacja jest wyłączona.

W polu **Szablon widoku** zostaw **Widok Załączników**, aby wybrać prosty układ **Lista**, **Karty** lub **Siatka** w polu **Widok**. Jeśli potrzebujesz innej prezentacji, wybierz szablon z biblioteki i rozwiń **Dostosuj wygląd**, tak jak w listingu. W podglądzie strony sprawdź, czy odnośniki otwierają właściwe pliki.

![Załączniki z wybranym szablonem widoku i rozwiniętą sekcją Dostosuj wygląd](img/block-attachments-presentation.png)

#### ![Ikona bloku Układ kolumnowy](img/block-column-layout-icon.png) Układ kolumnowy

Układ kolumnowy pozwala umieścić bloki obok siebie, np. opis w szerszej kolumnie i zdjęcie w węższej. Nowy układ ma dwie równe kolumny. Możesz użyć od dwóch do czterech.

![Układ kolumnowy z otwartą zakładką Prezentacja i ustawieniami całego układu](img/block-columns.png)

1. W zakładce **Prezentacja** ustaw **Ramkę** i **Powierzchnię** całego układu. W polu **Nazwa** możesz nadać blokowi etykietę ułatwiającą rozpoznanie go w panelu.
2. Kliknij zakładkę kolumny, aby ją edytować. Przeciągnij jej uchwyt, aby zmienić kolejność kolumn.
3. Kliknij **Dodaj kolumnę**, aby rozbudować układ.
4. Użyj **Wyrównania w pionie**, aby dosunąć zawartość kolumn do góry, środka lub dołu.
5. W polu **Separatory kolumn** wybierz **Pomiędzy kolumnami**, aby rozdzielić je pionowymi liniami.

![Pierwsza kolumna z polem Szerokość i przyciskiem Dodaj blok w kolumnie](img/block-columns2.png)

1. W polu **Szerokość** każdej kolumny wpisz liczbę całkowitą od 2 do 10. Suma szerokości musi wynosić 12. Dla dwóch równych kolumn ustaw 6 i 6, a dla szerszej kolumny po lewej 8 i 4. Sumę widać nad zakładkami.
2. Użyj **Dodaj blok w kolumnie**, aby wstawić treść do wybranej kolumny. Możesz też ustawić osobną **Ramkę** i **Powierzchnię** tej kolumny.

Sprawdź układ w podglądzie na szerokim i wąskim ekranie. Na węższych ekranach kolumny układają się jedna pod drugą.

#### ![Ikona bloku Grupa sekcji](img/block-section-group-icon.png) Grupa sekcji

Grupa sekcji układa od jednej do ośmiu sekcji jedna pod drugą, np. opis wydarzenia, galerię i pliki do pobrania. Możesz nadać im wspólną ramkę lub tło.

![Grupa sekcji z otwartą zakładką Prezentacja i ustawieniem widoczności](img/block-group.png)

- W zakładce **Prezentacja** ustaw **Ramkę** i **Powierzchnię** całej grupy. W polu **Nazwa** możesz nadać grupie etykietę widoczną w panelu.
- Ustawienie **Gdy blok zasilany treścią jest pusty** dotyczy Listingu, Galerii mediów i Załączników. Obejmuje także te bloki w Układzie kolumnowym oraz Listing w widoku karuzeli. Wybierz **Ukryj całą grupę**, aby grupa zniknęła, gdy którykolwiek z tych bloków nie ma wyników. Wybierz **Pokaż grupę**, aby zachować jej pozostałą treść.
- Kliknij **Dodaj sekcję**, aby dołożyć część grupy. Ustaw kolejność sekcji, przeciągając uchwyty ich zakładek.

![Pojedyncza sekcja z własną ramką, powierzchnią i przyciskiem Dodaj blok sekcji](img/block-group2.png)

Otwórz zakładkę sekcji i użyj **Dodaj blok sekcji**, aby wstawić co najmniej jeden blok. W tej samej zakładce możesz osobno ustawić **Ramkę** i **Powierzchnię** sekcji.

#### ![Ikona bloku Zakładki](img/block-tabbed-content-icon.png) Zakładki

Zakładki pozwalają przełączać treści w tym samym miejscu strony, np. między listą nadchodzących wydarzeń a kalendarzem. Blok mieści od dwóch do ośmiu zakładek.

![Zakładka Prezentacja bloku Zakładki z polami menu nagłówka i stopki](img/block-tabbed-content.png)

W zakładce **Prezentacja** możesz nadać blokowi **Nazwę** używaną w panelu. Jeśli potrzebujesz odnośników wspólnych dla wszystkich zakładek, dodaj je w polach **Menu po lewej stronie nagłówka**, **Menu po prawej stronie nagłówka** lub **Menu w stopce**. Odnośniki pojawią się obok przełączników zakładek lub pod ich treścią. Po dodaniu pozycji w stopce możesz ustawić **Wyrównanie menu w stopce**.

![Edycja pojedynczej zakładki z polem Nazwa zakładki i dodawaniem bloków treści](img/block-tabbed-content-tab.png)

1. Kliknij istniejącą zakładkę lub użyj **Dodaj zakładkę**.
2. Wpisz **Nazwę zakładki**. Tak będzie podpisana na stronie.
3. W części **Treść zakładki** kliknij **Dodaj blok treści** i wstaw bloki przeznaczone dla tej zakładki.
4. Ustaw kolejność zakładek, przeciągając je za uchwyty. Pierwsza zakładka otwiera się domyślnie.

#### ![Ikona bloku Odstęp](img/block-spacer-icon.png) Odstęp

Wstaw **Odstęp** pomiędzy blokami, jeśli potrzebujesz więcej pustego miejsca w pionie, np. nad galerią albo w jednej kolumnie.

![Blok Odstęp z wybraną wielkością Średni](img/block-spacer.png)

W polu **Wielkość** wybierz jedną z pięciu opcji od **Bardzo mały** do **Bardzo duży**. Domyślna wielkość to **Średni**. Przeciągnij blok w miejsce, w którym ma powstać przerwa, i sprawdź efekt w podglądzie.
