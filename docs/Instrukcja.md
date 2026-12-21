# Instrukcja obsługi panelu administracyjnego WKF

## Logowanie

Do panelu zalogować się można pod adresem https://wkf.wroclaw.pl/admin.

Konto użytkownika zakłada administrator serwisu WWW dla każdego członka WKF. Po założeniu użytkownikowi konta dostaje on emaila z zaproszeniem do panelu admina, które zawiera linka do ustawienia pierwszego hasła.

Do logowania służy email podany przez Członka we wniosku o przystąpienie do Klubu oraz ustawione hasło. Jeśli Użytkownik poda nieprawidłowe hasło 5 razy z rzędu to konto zostaje zablokowane. W takim wypadku należy odczekać 30 minut albo skontaktować się z Administratorem.

### Ustawianie i zmiana hasła

Hasło musi się składać z 15-128 znaków. Można używać małych i dużych liter, polskich znaków, spacji i znaków specjalnych. Nie ma ścisłych wymagań używania poszczególnych klas znaków ale hasło musi być wystarczająco silne. Posługujemy się miernikiem siły hasła w zakresie od 0 do 4, widocznym na prawo od pola wprowadzania hasła. Aby hasło zostało zaakceptowane, musi mieć siłę co najmniej 3/4. Hasło należy powtórzyć w drugim polu.

Poniżej pól wpisywania haseł znajduje się część zawierająca wskazówki nt. siły hasła: orientacyjne czasy, w jakich można się spodziewać jego złamania (najlepiej by były >100 lat), znalezione w nim wzorce (najlepiej jakby nie było) oraz wskazówki, jak je wzmocnić.

Najlepszą praktyką jest używanie managera haseł - np. BitWarden lub Proton - i generowanie w nim losowych haseł o długości 16-32 znaki. Nie trzeba ich pamiętać - generator zapisuje je w sejfie, a wtyczka do przeglądarki wstawia do formularza logowania.

## Panel administracyjny

Po lewej stronie panelu administracyjnego znajduje się lista kolekcji i ustawień, jakie można edytować. Kolekcje to między innymi: Strony, Wpisy i Wydarzenia, inne ustawienia dotyczą np. zawartości strony głównej czy, konta użytkownika. Zawartość tej listy różni się w zależności od ról, jakie posiada użytkownik. Można ją schować za pomocą przycisku `<` znajdującego się ponad listą.

![Elementy panelu administracyjnego](img/panel.png)

Gdy w lewym panelu wybierze się jakąś pozycję, na pozostałej części strony pojawia się albo lista elementów kolekcji albo ustawienia.

W górnym prawym rogu ekranu znajduje się menu ustawień użytkownika, które umożliwia przejście do ustawień bieżącego użytkownika, jego wizytówki oraz wylogowanie z panelu.

### Elementy lewego panelu

Lista po lewej to niejako "spis treści" panelu administracyjnego. W zależności od ról użytkownika może zawierać następujące pozycje:

- **Strony** - stałe, tematyczne strony serwisu. Stanowią jego szkielet i najczęściej to one pojawiają się w menu i innych elementach nawigacyjnych serwisu.
- **Wpisy** - czyli posty na blogu. Datowane wpisy, które zwykle są zapowiedzią, ogłoszeniem albo relacją z jakiegoś wydarzenia.
- **Wydarzenia** i **Rodzaje wydarzeń** - ogłoszenia i opisy organizowanych przez Klub wydarzeń. Są jak Strony, ale dodatkowo mają przypisane daty i czasy rozpoczęcia i zakończenia, miejsce i inne właściwości charakterystyczne dla wydarzeń. Na stronie Klubu pokazują się również na stronie głównej jako karuzela i kalendarz Wydarzeń. Można je też zasubskrybować do swojego kalendarza. Rodzaje pozwalają przypisać danemu wydarzeniu ikonkę i kolor.
- **Cykle wydarzeń** - większość wydarzeń organizowanych przez Klub jest cykliczna i dla ich obsługi powstały Cykle. Stanowią jednocześnie stronę opisującą dany cykl i listującą poszczególne wydarzenia jak i szablon, z którego można tworzyć kolejne wydarzenia.
- **Tematy** - rodzaj kategorii, do którego można przypisywać Strony, Wpisy, Wydarzenia itd. Są hierarchiczne i mogą mieć pod-tematy. Mówią, o czym jest dana treść.
- **Tagi** i **Grupy tagów** - etykiety dla Stron, Wpisów, Wydarzeń itd. Opisują cechy danej treści. Mogą być zbierane w grupy, po których później można filtrować wyniki w wyszukiwarkach na stronie Klubu.
- **Media** - wszelkie pliki, które są wykorzystywane w serwisie: obrazki, filmy, PDF-y i inne dokumenty, archiwa itd.
- **Wizytówki klubowiczów** - ta sekcja pozwala administratorom i moderatorom na obsługę wizytówek wszystkich użytkowników.
- **Miejsca** - puby, kluby i inne lokacje, w których odbywają się wydarzenia. Zdefiniowane raz, mogą być wykorzystywane w wielu Wydarzeniach, bez potrzeby wprowadzania wszystkich danych ponownie.
- **Partnerzy** - firmy i organizacje, z którymi współpracujemy. Mogą to być współorganizatorami, właścicielami miejsc, patronami itd. naszych wydarzeń
- _**Strona główna**_ - te sekcje zarządzają wyglądem strony głównej oraz nagłówków i stopek wszystkich stron serwisu.
- **Szablony stron** definiują wygląd i treści poszczególnych rodzajów podstron serwisu, np. stron wydarzeń, bloga czy profilu klubowicza.
- **Szablony widoków listingu** - na stronie często wymienia się listy stron, wydarzeń, wpisów i innych rzeczy. Każda z tych rzeczy może być pokazana w różny sposób: jako linijka tekstu, kafelek z obrazkiem i napisem albo pełna karta z obrazkiem i szczegółami. Tu można zdefiniować często używane widoki tych rzeczy.
- **Aliasy adresów** - niektóre rzeczy możemy chcieć udostępniać pod innym adresem, niż wynikałoby to z mechanizmów serwisu. Zwykle chodzi o uproszczenie adresu ale czasem również o zapewnienie dostępu po przeniesieniu jakiejś treści pod nowy adres. Tu definiujemy te przekierowania.
- **Użytkownicy** - lista wszystkich użytkowników
- **Grupy użytkowników** pozwalają przypisać do strony, wpisu itd. wielu właścicieli, którzy mają uprawnienia do edycji danego elementu. Zwykle każda Sekcja Klubu ma swoją grupę.
- **Role** - każdy użytkownik może mieć wiele ról, które dają mu uprawnienia do poszczególnych elementów panelu administracyjnego.
- **Rejestr zmian treści** pokazuje kto i co zmienił w panelu administracyjnym
- **Rejestr zmian haseł** odnotowuje kto i kiedy zmieniał hasło. Nie zapisujemy na jakie :)
- **Powiadomienia administracyjne** pozwalają ustawić w panelu widoczną dla wszystkich zalogowanych wiadomość. Zwykle jest to ogłoszenie o pracach serwisowych.
- **Konto** - ustawienia konta użytkownika: wyświetlana nazwa, email, zmiana hasła a także motyw panelu (jasny/ciemny)
- **Wizytówka** - profil publiczny użytkownika. Pozwala m.in. się opisać, dodać fotkę, sposoby kontaktu.

### Uprawnienia

Każdy użytkownik serwisu ma przypisane role, które określają jego uprawnienia w panelu administracyjnym. Uprawnienie składa się z dwóch części: zasobu (czego dotyczy uprawnienie, np. Stron) i czynności (np. tworzenie). Zdefiniowane są następujące role:

- **Użytkownik** - ma ją każdy użytkownik serwisu. Daje dostęp do ustawień _własnego_ konta
- **Klubowicz** - mają ją aktywni członkowie Klubu. Daje dostęp do _własnej_ wizytówki
- **Autor** - pozwala dodawać Strony, Wpisy, Wydarzenia, Cykle, Partnerów i Media oraz edytować, usuwać i przywracać z kosza _własne_ - czyli te, w których użytkownik jest ustawiony jako właściciel - czy osobiście czy przez członkostwo w grupie użytkowników
- **Redaktor** - pozwana dodawać, edytować i usuwać wszystko to, co Autor, ale bez względu na właściciela. Dodatkowo może dodawać, edytować i usuwać Miejsca, Tematy, Tagi i Grupy tagów oraz edytować zawartość strony głównej
- **Moderator** - może edytować, usuwać i opróżniać kosz wszystkiego tego, do czego ma dostęp Redaktor
- **Administrator** - zarządza serwisem: Użytkownikami i ich Grupami, Rolami, Szablonami stron i elementów listingów

### Listy

Gdy w lewym menu klikniemy nazwę kolekcji, na środku strony pojawia się lista jej elementów. Oprócz możliwości przejrzenia elementów i przejścia do szczegółów każdego z nich lista daje możliwość wyszukiwania, filtrowania i operacji masowych.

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

Każda kolekcja ma nieco inne pola i ustawienia, ale ogólny schemat ich ułożenia i funkcjonalności całego widoku szczegółów są wspólne. Każdy taki widok zawiera: pasek statusu z przyciskami akcji, główny formularz z ustawieniami, właściwościami i treścią oraz prawy panel metadanych.

![Widok szczegółów Strony](img/details.png)

Rzuca się w oczy środkowy blok z formularzem zawierającym główne dane i treści, które pojawią się na stronie Klubu. Szczególnie ważna jest sekcja **Treści**, w której można wstawiać różne bloki treści (o tym niżej). Przy tworzeniu nowego elementu wstawiany jest pierwszy blok: Treść, który pozwala wpisać dłuższy tekst z formatowaniem. Następne bloki można dodawać za pomocą ikonki "+" znajdującej się pod ostatnim blokiem sekcji. Wszystkie bloki można zwijać i rozwijać za pomocą linków po prawej stronie kolumny treści.

#### Prawy panel

Po prawej stronie znajduje się zwijalny panel z metadanymi. Są to:

1. **Slug** - czyli słowny identyfikator strony. Może składać się z dużych i małych liter **bez polskich znaków**, cyfr i myślników. Jest o tyle ważny, że pojawia się w adresie URL strony i jest indeksowany przez wyszukiwarki - czytelny slug zgodny z tytułem i treścią polepsza więc szansę wyświetlenia naszej strony przy wyszukiwaniu w Internecie. Slug jest konstruowany automatycznie przy tworzeniu elementu ale można go zmienić.
2. **Element nadrzędny** - Strony, Wpisy i Cykle wydarzeń mogą mieć Stronę nadrzędną, dzięki czemu można ustalić hierarchię serwisu i np. listować wszystkie podstrony Strony "O nas".
3. **Tematy** i **Tagi** pozwalają skategoryzować element, co umożliwia jego łatwe wyszukanie. Tematy mówią **o czym** jest element a tagi określają jego właściwości.
4. **Autor** - użytkownik, który stworzył dany element. To uznanie autorstwa, nie określa uprawnień
5. **Właściciele** - użytkownicy i grupy, którzy mając rolę Autor mogą zarządzać elementem jak swoim

#### Status i akcje

Element kolekcji może mieć różny **status**: może być albo opublikowany albo być nieopublikowanym szkicem. Różnica nie polega tylko na tym, że szkiców nie widać na stronie Klubu ale również na tym, że szkic można zapisać zawsze a później do niego wrócić i kontynuować zapisaną pracę. Natomiast element kolekcji można opublikować tylko wtedy, gdy nie ma żadnych błędów - np. nie może być bloków treści bez treści.

Status publikacji wraz z datami publikacji i edycji pokazany jest pod tytułem. Po prawej od niego są przyciski umożliwiające podgląd, zapis szkicu i publikację elementu. Na samym końcu jest też przycisk z rzadziej używanymi akcjami, np. cofnięciem publikacji.

Przycisk podglądu jest jedną z ważniejszych funkcjonalności serwisu, który otwiera podgląd aktualnie edytowanego elementu w osobnej karcie przeglądarki. **Proszę o używanie go przed publikacją** ponieważ usprawnia to pracę (szybkość) serwisu i redukuje bałagan w wersjonowaniu. Użycie funkcji podglądu automatycznie zapisuje element jako szkic, co pozwala podjąć edycję po przerwie.

#### Wersje

Elementy kolekcji są wersjonowane, co oznacza, że w serwisie zapisywana jest każda opublikowana wersja oraz każdy szkic każdego elementu kolekcji. Przycisk **Wersje**, który znajduje się ponad przyciskami akcji, pozwala przejść do listy wersji aktualnego elementu.

![Lista wersji Strony](img/versions.png)

Kliknięcie na dacie dowolnej wersji pozwala ją porównać z inną (domyślnie - poprzedzającą ją) wersją.

![Porównanie wersji Strony](img/version-comparison.png)

Podczas przeglądania można zmienić wersję, z którą porównujemy, przywrócić wybraną wersję albo wrócić do edycji.

### Bloki

Panel administracyjny pozwala umieszczać na stronach serwisu różnorodne rodzaje treści w różny sposób. Aby to zrealizować serwis korzysta z bloków. Są ich trzy rodzaje:

![Selektor bloków](img/block-selector.png)

- **bloki treści** - prezentują różne rodzaje treści:
  - **Treść** - sformatowany tekst
  - **Listing** - lista elementów serwisu: Stron, Wpisów, Wydarzeń itd.
  - **Galeria mediów** - pokazuje galerię obrazków
  - **Załączniki** - pokazuje różne pliki, które można dołączyć do strony
- **bloki układu** - pozwalają ułożyć treści na stronie:
  - **Układ kolumnowy** - pozwala stworzyć 2-4 kolumn, w które można wstawić inne bloki
  - **Grupa sekcji** - pozwala połączyć kilka bloków pionowo. Później można dekorować lub ustawiać widoczność dla całej grupy
  - **Zakładki** - blok z zakładkami na górze, który tworzy widoki, które można przełączać
  - **Odstęp** - dodatkowy odstęp między innymi blokami
- **elementy** - bloki specjalistyczne:
  - **Tekst** - krótki tekst niesformatowany
  - **Ikona** - pozwala wstawić zdefiniowaną w serwisie ikonę
  - **Nagłówek** - wstawia dekoracyjny nagłówek z opcjonalną ikoną
  - **Odnośniki akcji** - pozwala wstawiać linki i przyciski
  - **Karta** - specyficzny blok prezentujący jeden temat i pozwalający dodać pod spodem linki
  - **Kalendarz** - pokazuje Wydarzenia
  - **Treści bieżącego elementu**, Pole bieżącego elementu** i **Wiersz pól** są stosowane do określania wyświetlanych treści w szablonach stron

#### ![50](img/block-content-icon.png) Blok treści

Wspólne części interfejsu bloków pokażemy na przykładzie bloku treści.

![Blok treści](img/block-content.png)

1. uchwyt, który można chwycić i przeciągnąć, by zmienić kolejność bloków
2. menu bloku
3. przycisk zwijania bloku. Ze zwiniętego bloku zostaje tylko belka tytułowa. W tej postaci najłatwiej zmieniać kolejność bloków. Blok można też zwinąć klikając w belkę tytułową
4. wybór: ramka jako złoty obrys wokół bloku lub jego brak
5. tło bloku:
   - przeźroczysta - zachowuje kolor zewnętrznego bloku albo bazowy, ciemnogranatowy kolor tła strony
   - domyślna - ciemnogranatowy kolor tła strony
   - subtelna - nieco jaśniejsze, niebieski tło
   - odwrócona - tło jest złote a tekst - ciemnogranatowy
   - obraz - można wstawić obraz z galerii

Najważniejszy w bloku treści jest jednak edytor tekstu. Oprócz standardowego formatowania (pogrubienie, kursywa itd.) można w nim ustawić: 6. wstawić elementy dodatkowe: relację (czyli link do innego elementu serwisu), poziomą linię i obrazek z galerii 7. styl tekstu: normalny, nagłówek, listy 8. wielkość tekstu - tekst wprowadzający jest większy a kompaktowy - mniejszy niż tekst podstawowy 9. wyrównanie tekstu 10. interlinię

#### ![50](img/block-listing-icon.png)Listing

Listing jest najbardziej skomplikowanym rodzajem bloku, ale daje największe możliwości. Pozwala wstawić na stronę listę elementów serwisu: Stron, Wpisów, Wydarzeń, Cykli, wydarzeń Partnerów, Miejsc i Wizytówek. Te źródła można ze sobą mieszać i w jednym listingu wymieniać np. Wpisy i Wydarzenia.

Blok listingu ma trzy zakładki: Treści, Wyszukiwanie i Prezentacja

#### Zakładka Treści

Tutaj ustawiamy, **co** się pojawi w listingu. Są dwa tryby: ręczny i filtry:

- **w trybie ręcznym** w sekcji Treści wybieramy poszczególne elementy do wyświetlenia.
  ![Tryb ręczny bloku Listing](img/block-listing-manual.png)
  Najpierw wybieramy pierwszy element: jego typ (kolekcję), np. Strona a później wybieramy element tej kolekcji, np. Stronę "O nas". Elementów w kolekcji może być dużo, więc żeby nie przewijać ich listy można wpisać część tytułu a lista zostanie przefiltrowana. Jeśli potrzebne jest więcej elementów to klikamy ikonkę "+" pod ostatnim wybranym elementem i powtarzamy proces.

- **w trybie filtrów** ustawiamy źródła treści (Strony, Wpisy...) i warunki, jakie muszą spełniać, żeby trafić na listę.
  ![](img/block-listing-filters.png)
  Po wybraniu trybu "filtry", w polu "Źródła" (1) wybieramy kolekcje, z których chcemy czerpać treści. Można wybrać kilka kolekcji np. Strony i Wpisy. Jeżeli nie wybierzemy warunków to na liście pojawią się **wszystkie** elementy tych kolekcji - czyli np. wszystkie Strony i wszystkie Wpisy.

  Najczęściej nie jest to to, o co nam chodzi więc w sekcji "Warunki". Klikamy ikonkę "+" w tej sekcji i w sekcji, która się pojawiła (2) ustawiamy które pole (Nazwa, Tag, Temat...) elementu kolekcji ma spełnić podany warunek ("to", "zawiera", "nie zawiera") przy wybranej wartości tego pola.

  > **Przykład**: jeśli jako źródła ustawimy Strony i Cykle wydarzeń a jako warunek:
  >
  > _Pole_ "Tag", _Operator_ "zawiera", _Wartość_ "Konwencja > Fantasy"
  >
  > to w listingu pojawią się wszystkie Strony i wszystkie Cykle wydarzeń, które są otagowane "Konwencja > Fantasy"

  Jeśli jeden warunek nie wystarczy to można dodać kolejne ale wszystkie warunki będą musiały być spełnione łącznie (ORAZ).
  ![Dwa warunki w filtrze bloku Listing](img/block-listing-multifilters.png)
  W sekcji warunków wyświetlane są objaśnienia i podsumowanie (niebieski kolor na zrzucie powyżej), które pokazują jak zostaną innterpretowane ich ustawienia.

Ta zakładka zawiera też ustawienia sortowania i paginacji listingu. Należy zwrócić uwagę, że jeśli w listingu byłoby normalnie np. 12 elementów wybrano 3 elementy na stronę to o rezultacie rozstrzyga przełącznik "Włącz paginację":

- **włączony** - na stronie pojawiają się kontrolki pozwalające przeglądać po 3 elementy naraz
- **wyłączony** - ilość wyświetlanych elementów jest efektywnie przycięta do 3 i nie ma możliwości zobaczenia kolejnych. To jest przydatne np. do wyświetlenia 3 najnowszych wpisów na blogu - trzeba tylko jeszcze ustawić sortowanie od najnowszych.

#### Zakładka Wyszukiwanie

W tej zakładce można włączyć przeszukiwanie elementów listingu na stronie serwisu. To umożliwia odwiedzającym stronę Klubu przefiltrowanie elementów według włączonych kryteriów.

![Wyszukiwanie w bloku Listingu - panel](img/block-listing-search.png)
Włączenie każdego z przełączników Fraza, Data, Tagi... dodaje na stronie kontrolkę pozwalającą użytkownikowi filtrować po danej rzeczy:

- **Fraza** - fragment tekstu w tytule lub zajawce
- **Data** - znacząca data elementu - data publikacji Wpisu, data rozpoczęcia Wydarzenia itd.)
- **Tagi** - wybór tagów z puli wszystkich dostępnych
- **Tematy** - tematy (kategorie) elementu
- **Dział serwisu** - wyznaczany przez "stronę nadrzędną" elementu
- **Autor** - osoba oznaczona jako autor w metadanych elementu - nie właściciel
- **Typ treści** - Strony, Wpisy, Wydarzenia...

![Wyszukiwanie w bloku Listingu - strona](img/block-listing-search-results.png)

#### Zakładka Prezentacja

Tutaj ustawiamy, jak będą **wyglądały** elementy listingu. W najprostszym trybie ustawia się tylko szablon widoku. Dostępne są opcje:

- **Karty**
  ![Widok kart](img/block-listing-presentation-card.png)
- **Siatka**
  ![Widok siatki](img/block-listing-presentation-grid.png)
- **Lista**
  ![Widok listy](img/block-listing-presentation-list.png)
- **Karuzela**
  ![Widok karuzeli](img/block-listing-presentation-carousel.png)
- **Kafelki**
  ![Widok kafelków](img/block-listing-presentation-tile.png)

Można też dostosować powyższe widoki za pomocą rozwijalnej sekcji "Dostosuj wygląd".

![Dostosowywanie wyglądu listingu](img/block-listing-presentation-custom.png)

Opcji jest dużo i jeśli jest potrzeba dostosowania istniejącego szablonu widoku to najlepiej poeksperymentować z ich ustawieniem, użyć przycisku Podgląd i ocenić efekt. Z mniej oczywistych rzeczy:

- opcje _Ramka_, _Powierzchnia_ i _Odstępy wokół elementów_ dotyczą całego listingu
- opcje _Obramowanie elementu_, _wypełnienie elementu_ i _Odstępy między elementami_ dotyczą każdego z elementów listingu
- opcja _Obraz zastępczy_ dotyczy tylko sytuacji, gdy na elemencie powinien pojawić się obrazek ale dany obrazek go nie ma
- przycisk _Przywróć ustawienia szablonu_ resetuje opcje do tych ustawionych na szablonie
- przycisk _Odłącz od szablonu_ przerywa związek listingu z szablonem widoku. Odtąd zmiany w szablonie nie będą zmieniały wyglądu listingu
