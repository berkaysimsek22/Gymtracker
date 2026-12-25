// Besin listesi ve arama. Değerler 100 gram (~ ile başlayanlarda 100 ml) içindir.
// Satır: ad|kcal|protein|karbonhidrat|yağ|ölçüler|başka adlar|alkol (gram)
// Ölçü: kod + gram ya da ml. İlk ölçü, besin seçilince gelen birimdir.
(function(root){
'use strict';
const OLCU={a:'adet',d:'dilim',p:'porsiyon',b:'su bardağı',k:'kadeh',t:'kutu',s:'şişe',y:'yemek kaşığı',c:'tatlı kaşığı',v:'avuç',f:'fincan',o:'ölçek',e:'kase',i:'tek',u:'duble',q:'paket',z:'çay bardağı'};
const GRUP={
'Alkollü içecek':`
~Kırmızı şarap|85|0.1|2.6|0|k150,s750|şarap,red wine|10.3
~Beyaz şarap|82|0.1|2.6|0|k150,s750|şarap,white wine|9.9
~Roze şarap|83|0.1|3.8|0|k150,s750|şarap,pembe şarap,rose|9.5
~Köpüklü şarap|77|0.2|3|0|k125,s750|şampanya,prosecco,şarap|9.1
~Tatlı şarap|160|0.1|13.7|0|k75|porto,likör şarabı|15
~Sıcak şarap|98|0.1|12|0|k200|glühwein,baharatlı şarap|7.1
~Sangria|86|0.2|10|0|k200||6.5
~Bira|43|0.5|3.6|0|s330,t500,b200|lager,pilsen,fıçı bira,efes,tuborg|3.9
~Light bira|29|0.2|1.6|0|s330,t500|düşük kalorili bira|3.1
~Buğday birası|47|0.5|4|0|s500,s500|weissbier|4.1
~Güçlü bira (IPA)|56|0.6|4.5|0|s330|ipa,craft bira,ale|5.1
~Alkolsüz bira|24|0.3|5.2|0|s330,t500|malt içeceği|0.3
~Rakı|249|0|0|0|i40,u80|yeni rakı|35.5
~Viski|221|0|0|0|i40,u80|whisky,whiskey,bourbon|31.6
~Votka|221|0|0|0|i40,u80|vodka|31.6
~Cin|221|0|0|0|i40,u80|gin|31.6
~Rom|221|0|0|0|i40,u80|rum|31.6
~Tekila|221|0|0|0|i40,u80|tequila,shot|31.6
~Konyak|221|0|0|0|i40,u80|brandy,kanyak|31.6
~Kahve likörü|296|0.1|39|0.1|i40|likör,kahlua|20
~Kremalı likör|328|3|25|13.6|i40|baileys,irish cream,likör|13.5
~Meyve likörü|260|0|32|0|i40|likör,limoncello,vişne likörü|18.9
~Vermut|144|0|14|0|k75|martini,vermouth|12.6
~Aperol|161|0|25|0|i40||8.7
~Aperol Spritz|82|0.1|9|0|k200|spritz,kokteyl|6.5
~Cin tonik|72|0|7|0|k220|gin tonic,kokteyl|6.3
~Votka enerji|73|0.2|9|0|k220|kokteyl,vodka redbull|5.3
~Viski kola|72|0|8.8|0|k220|kokteyl,cuba libre,rom kola|5.3
~Mojito|67|0.1|7|0|k250|kokteyl|5.5
~Margarita|147|0.1|12|0.1|k150|kokteyl|14
~Piña Colada|177|0.4|22.7|1.9|k200|pina colada,kokteyl|9.9
~Long Island Iced Tea|109|0.1|8|0|k250|kokteyl|11
~Negroni|181|0|12|0|k90|kokteyl|19`,
'Soğuk içecek':`
~Su|0|0|0|0|b200,s500|içme suyu
~Maden suyu|0|0|0|0|s200,b200|soda,sade soda
~Meyveli soda|28|0|7|0|s200|limonlu soda,aromalı maden suyu
~Kola|42|0|10.6|0|t330,b200,s1000|coca cola,pepsi,cola
~Şekersiz kola|0|0|0|0|t330,b200|kola zero,cola zero,diyet kola,light kola,pepsi max
~Portakallı gazoz|44|0|11|0|t330,b200|fanta
~Gazoz|40|0|10|0|s250,t330,b200|sprite,uludağ,yedigün
~Tonik|34|0|8.8|0|t250,b200|tonic
~Soğuk çay|30|0|7.4|0|t330,b200|ice tea,lipton,fuse tea,buzlu çay
~Şekersiz soğuk çay|1|0|0.1|0|t330|ice tea zero
~Enerji içeceği|46|0.3|11.2|0|t250,t250|red bull,monster,burn
~Şekersiz enerji içeceği|3|0.3|0.4|0|t250|monster zero,red bull sugarfree
~Spor içeceği|26|0|6.4|0|s500|gatorade,powerade,izotonik
~Limonata|42|0.1|10.5|0|b200|ev yapımı limonata
~Churchill|3|0.1|0.7|0|b200|limonlu tuzlu soda
~Ayran|35|1.8|2.9|1.8|b200,t200
~Kefir|56|3.3|4.5|2.7|b200
~Meyveli kefir|72|2.8|11|1.9|b200
~Şalgam suyu|10|0.4|2|0|b200|şalgam
~Turşu suyu|8|0.2|1.6|0|b200
~Meyve suyu|48|0.3|11.5|0.1|b200,t200|karışık meyve suyu
~Portakal suyu|45|0.7|10.4|0.2|b200|taze sıkılmış portakal suyu
~Elma suyu|46|0.1|11.3|0.1|b200
~Vişne suyu|54|0.2|13.2|0|b200|vişne nektarı
~Şeftali suyu|54|0.3|13.3|0|b200|şeftali nektarı
~Kayısı suyu|56|0.4|14|0|b200|kayısı nektarı
~Nar suyu|54|0.2|13.1|0.3|b200
~Üzüm suyu|60|0.4|14.8|0.1|b200
~Ananas suyu|53|0.4|12.9|0.1|b200
~Greyfurt suyu|39|0.5|9.2|0.1|b200
~Domates suyu|17|0.8|3.5|0.1|b200
~Havuç suyu|40|0.9|9.3|0.1|b200
~Limon suyu|22|0.4|6.9|0.2|y15|sıkılmış limon
~Hindistan cevizi suyu|19|0.7|3.7|0.2|b200|coconut water
~Yeşil smoothie|45|1|10|0.3|b250|detoks,detox
~Muzlu smoothie|62|1.6|12.5|0.7|b250|smoothie
~Meyveli smoothie|55|0.8|12.6|0.3|b250|smoothie
~Çikolatalı milkshake|119|3.2|20|3|b300|milkshake
~Vanilyalı milkshake|112|3.8|17.8|3|b300|milkshake
~Muzlu süt|68|2.8|10.8|1.7|b200,t200
~Kakaolu süt|76|3.2|11|2.1|b200,t200|çikolatalı süt
~Çilekli süt|70|3|11|1.6|b200,t200
~Kombucha|18|0|4.4|0|s330
~Boza|80|1|18.2|0.3|b200
~Şerbet|62|0|15.5|0|b200|demirhindi,lohusa şerbeti
~Şıra|58|0.3|14|0|b200`,
'Kahve ve çay':`
~Çay|1|0|0.3|0|z100,b200|siyah çay,demli çay
~Şekerli çay (1 küp)|13|0|3.2|0|z100|çay şekerli
~Yeşil çay|1|0|0|0|f200
~Bitki çayı|1|0|0.2|0|f200|ıhlamur,adaçayı,papatya çayı,kuşburnu
~Filtre kahve|1|0.1|0|0|f200|kahve,sade kahve
~Americano|2|0.1|0.3|0|f250|kahve
~Espresso|9|0.1|1.7|0.2|f30|kahve
~Türk kahvesi|7|0.3|1|0.1|f70|sade türk kahvesi,kahve
~Şekerli Türk kahvesi|31|0.3|7|0.1|f70|orta kahve,kahve
~Hazır kahve (sade)|2|0.1|0.3|0|f200|nescafe,granül kahve
~3'ü 1 arada|38|0.2|6.8|1.1|f200|nescafe 3ü1,hazır kahve
~2'si 1 arada|28|0.2|3.7|1.4|f200|nescafe 2si1
~Latte|43|2.3|3.6|2.2|f300|sütlü kahve,kahve
~Buzlu latte|35|1.9|2.9|1.8|b350|ice latte
~Cappuccino|38|2|3.2|1.9|f200|kapuçino
~Flat white|47|2.6|3.8|2.4|f180
~Cortado|34|1.8|2.8|1.8|f100
~Mocha|76|2.5|10.5|2.7|f300|moka
~White chocolate mocha|95|3|13|3.5|f300|beyaz çikolatalı mocha
~Caramel macchiato|64|2.2|9.2|2|f300|karamel macchiato
~Soğuk demleme kahve|2|0.1|0.2|0|b250|cold brew
~Frappe|58|1.3|10|1.4|b300|soğuk kahve
~Frappuccino|85|1.8|15|2|b350
~Chai latte|63|2.1|9.6|1.8|f300
~Matcha latte|56|2.3|7.4|1.9|f300
~Sıcak çikolata|80|3.3|11|2.5|f200
~Salep|91|2.8|14.5|2.5|f200`,
'Süt ve kahvaltılık':`
~Süt|61|3.2|4.8|3.3|b200|tam yağlı süt,inek sütü
~Yarım yağlı süt|47|3.3|4.9|1.6|b200
~Yağsız süt|35|3.4|5|0.1|b200|light süt
~Laktozsuz süt|47|3.3|4.8|1.6|b200
~Keçi sütü|69|3.6|4.5|4.1|b200
~Soya sütü|43|3.3|3.2|1.8|b200
~Yulaf sütü|46|1|7.4|1.5|b200
~Badem sütü|17|0.6|0.6|1.3|b200|şekersiz badem sütü
~Hindistan cevizi sütü|205|2|3.3|21|b200|konserve hindistan cevizi sütü
~Protein süt|58|6|5.5|1.4|t250,b200|proteinli süt
Yumurta|143|12.6|0.7|9.5|a50|haşlanmış yumurta,tam yumurta
Beyaz yumurta|52|10.9|0.7|0.2|a33|yumurta akı,yumurta beyazı
Yumurta sarısı|322|15.9|3.6|26.5|a17
Yağda yumurta|196|13.6|0.8|15|a46|sahanda yumurta,göz yumurta
Omlet|154|10.6|0.8|12|p120
Peynirli omlet|195|13.5|1|15.2|p150
Menemen|100|5.2|4.3|7.1|p200
Çılbır|118|7.5|3.2|8.3|p200
Yoğurt|61|3.5|4.7|3.3|e200,y20|tam yağlı yoğurt
Yoğurt (light)|43|4.3|5.5|0.4|e200,y20|yağsız yoğurt,light yoğurt
Süzme yoğurt|97|8.5|4|5.2|e200,y25|yunan yoğurdu,greek yogurt
Yağsız süzme yoğurt|59|10|3.6|0.4|e200|0 yağ yunan yoğurdu,skyr
Protein yoğurt|66|9.5|4.5|1|t200|proteinli yoğurt
Meyveli yoğurt|94|3.6|15|2.2|t125
Lor peyniri|98|11|3.3|4.3|y20,p60|lor
Cottage cheese|98|11|3.4|4.3|y30,t200|çökelek,cottage
Beyaz peynir|264|16|2.5|21.3|d30|peynir,feta,ezine
Light beyaz peynir|165|18|3|9|d30|yarım yağlı peynir
Kaşar|356|25|2.2|27.5|d20|kaşar peyniri,taze kaşar
Eski kaşar|400|28|1.5|31.5|d20
Light kaşar|255|29|2|14.5|d20
Hellim|320|22|2.2|25|d35|halloumi
Tulum peyniri|363|21|2|30|y20
Dil peyniri|300|22.5|2.2|22.4|d25
Örgü peynir|312|23|2|23.6|d25
Labne|200|6|4.5|17.5|y20
Krem peynir|342|6|4|34|y20|philadelphia
Eritme peynir|295|16|6|23|a17|üçgen peynir
Mozzarella|280|22|2.2|20.5|d25
Parmesan|392|35.8|3.2|25.8|y5
Cheddar|403|23|3.1|33|d20
Gouda|356|25|2.2|27.4|d20
Rokfor|353|21.4|2.3|28.7|d20|küflü peynir,blue cheese
Kaymak|480|2.5|3|51|y20
Krema|340|2.1|2.8|36|y15|sıvı krema,çiğ krema
Tereyağı|717|0.9|0.1|81|c7,y14
Margarin|717|0.2|0.7|80|c7,y14
Bal|304|0.3|82|0|c10,y21
Reçel|260|0.4|67|0.1|c10,y20|çilek reçeli,vişne reçeli,marmelat
Pekmez|290|0.8|72|0.1|y20|üzüm pekmezi
Tahin|595|17|21|54|y15
Tahin pekmez|440|8.5|47|26|y20
Zeytin|145|1|3.8|14.5|a4|siyah zeytin,yeşil zeytin
Müsli|370|10|66|6.5|e50
Granola|471|10|64|20|e50
Mısır gevreği|375|7.5|84|0.9|e30|corn flakes,kahvaltılık gevrek
Çikolatalı gevrek|385|6.5|80|4|e30|nesquik,coco pops
Yulaf|379|13.2|67.7|6.5|y10,e40|kuru yulaf,yulaf ezmesi kuru
Yulaf ezmesi|71|2.5|12|1.5|e250|pişmiş yulaf,yulaf lapası,porridge
Kahvaltı tabağı (serpme)|215|10|13|13.8|p350|serpme kahvaltı,karışık kahvaltı`,
'Ekmek ve hamur işi':`
Ekmek|265|9|50|3.2|d25|beyaz ekmek,somun ekmek
Tam buğday ekmeği|247|13|41|3.4|d25
Esmer ekmek|250|9|46|2.5|d25|kepekli ekmek
Çavdar ekmeği|259|8.5|48|3.3|d30
Ekşi mayalı ekmek|258|8.9|51|1.8|d40|sourdough
Tost ekmeği|270|8.5|49|3.8|d25
Bazlama|262|8.2|53|1.6|a120
Lavaş|275|8.5|56|1.4|a60|dürüm ekmeği
Yufka|290|8.5|60|1.3|a80
Pide ekmeği|268|8.8|54|1.5|d50|ramazan pidesi
Tortilla|300|8|50|7.5|a60|wrap ekmeği
Hamburger ekmeği|275|9|49|4.5|a60
Bagel|264|10.5|52|1.4|a95
Simit|310|9.5|56|5|a110
Açma|360|7.5|47|15.5|a90
Poğaça|375|8|42|19|a75|pogaça
Peynirli poğaça|355|9.5|38|18|a80
Kruvasan|406|8.2|46|21|a60|croissant
Çikolatalı kruvasan|430|7.5|48|23.5|a75
Boyoz|420|7|44|24|a60
Galeta|400|11.5|75|6|a10
Grissini|412|12|69|9.5|a6
Etimek|390|12|73|5.5|a9|kızarmış ekmek
Pirinç patlağı|387|8|81.5|2.8|a9|rice cake
Kraker|480|8.5|64|21|a4,q40
Börek|290|8.5|28|16|d120|kıymalı börek,peynirli börek,tepsi böreği
Su böreği|255|9|24|13.6|d150
Sigara böreği|315|9.5|29|18|a30
Kol böreği|300|8|31|16|d120
Kıymalı börek|295|10|27|16.5|d120
Ispanaklı börek|245|7|27|12|d120
Çiğ börek|320|9.5|30|18|a100
Gözleme|235|8.5|29|9.5|a200|peynirli gözleme,ıspanaklı gözleme,patatesli gözleme
Katmer|390|6.5|45|20.5|a150
Pişi|350|7|46|15.5|a50|lokma hamuru
Mantı|185|8|25|5.8|p250|yoğurtlu mantı
Tost (kaşarlı)|305|13.5|33|13|a120|kaşarlı tost,tost
Karışık tost|310|14.5|31|14|a150|sucuklu kaşarlı tost
Ayvalık tostu|265|10|27|13|a300
Sandviç|240|11|28|9|a180|sandwich,soğuk sandviç
Kumru|270|11.5|28|12.5|a250
Kadayıf hamuru|275|8|57|1|p50
Un|364|10.3|76|1|y10,b120|buğday unu
Tam buğday unu|340|13.2|72|2.5|y10,b120
Mısır unu|362|8.1|77|3.6|y10
Nişasta|381|0.3|91|0.1|y10|mısır nişastası
Galeta unu|395|13.4|72|5.3|y8`,
'Tahıl ve makarna':`
Pirinç pilavı|165|2.8|30|3.6|p150,y20|pilav,tereyağlı pilav
Pirinç|130|2.7|28|0.3|p150,y20|haşlanmış pirinç,sade pirinç,yağsız pilav
Çiğ pirinç|360|6.8|79|0.6|b185|kuru pirinç
Basmati pirinç|121|3.5|25|0.4|p150|yasemin pirinci
Esmer pirinç|123|2.7|25.6|1|p150
Bulgur|83|3.1|18.6|0.2|p150|haşlanmış bulgur
Bulgur pilavı|125|3.4|21|3.2|p150,y20
Çiğ bulgur|342|12.3|75.9|1.3|b170|kuru bulgur
Makarna|158|5.8|31|0.9|p200|haşlanmış makarna,spagetti,penne
Çiğ makarna|371|13|75|1.5|p80|kuru makarna
Tam buğday makarna|149|6|30|1.7|p200
Bolonez makarna|150|7.5|18|5.2|p300|kıymalı makarna,spagetti bolonez
Domates soslu makarna|130|4.3|23.5|2.2|p300|napoliten makarna
Kremalı makarna|190|6.5|22.5|8.2|p300|alfredo,fettuccine
Pesto makarna|210|6.3|25|9.6|p300
Fırın makarna|185|7.8|20|8.2|p250
Mac and cheese|190|7.5|20|8.8|p250|peynirli makarna
Lazanya|145|8.3|12.5|6.9|p300
Erişte|180|5.8|30|3.8|p200|ev eriştesi
Noodle|138|4.5|25|2.1|p200|haşlanmış noodle
Hazır noodle (kuru)|450|9.5|62|18|q75|indomie,ramen
Kuskus|112|3.8|23.2|0.2|p150|kuskus makarna
Kinoa|120|4.4|21.3|1.9|p150|haşlanmış kinoa
Çiğ kinoa|368|14.1|64.2|6.1|y12
Karabuğday|92|3.4|20|0.6|p150|greçka
Siyez bulguru|85|3.6|17.5|0.4|p150
İç pilav|185|3.4|29|6.2|p150
Nohutlu pilav|165|4.2|28.5|3.8|p200
Risotto|150|3.8|21|5.4|p250
Mısır|96|3.4|21|1.5|a150|haşlanmış mısır,koçan mısır,közde mısır
Tatlı mısır|86|3|18.7|1.2|y15|konserve mısır
Popcorn|387|12.9|77.8|4.5|e25|patlamış mısır
Yağlı popcorn|500|9|57|28|e40|sinema mısırı,tereyağlı patlamış mısır`,
'Et ve tavuk':`
Tavuk göğsü|165|31|0|3.6|p150|tavuk,ızgara tavuk,piliç göğüs,piliç
Çiğ tavuk göğsü|120|22.5|0|2.6|p150
Tavuk but|209|26|0|10.9|p150|derisiz tavuk but
Derili tavuk but|247|25.9|0|15.5|p150
Tavuk kanat|254|23.8|0|16.9|a35|ızgara kanat
Tavuk baget|185|26.5|0|8.2|a75
Tavuk şiş|160|26|1.5|5.4|p150|tavuk şiş kebap
Tavuk pirzola|195|26|0.5|9.8|p150
Bütün tavuk|237|27|0|13.6|p150|fırında tavuk,çevirme tavuk
Tavuk sote|140|18|4|5.7|p200
Tavuk şnitzel|255|19.5|14.5|13|a130|schnitzel,pane tavuk
Tavuk nugget|290|15|16.5|18.3|a18|nugget
Kızarmış tavuk|290|21.5|10.5|17.8|p150|kfc,çıtır tavuk
Tavuk ciğeri|167|24.5|0.9|6.5|p120
Hindi göğsü|135|29|0|1.7|p150|hindi
Hindi füme|105|18.5|2.5|2.2|d15|füme hindi,hindi jambon
Dana eti|217|26|0|12|p150|sığır eti,kırmızı et
Dana bonfile|195|29|0|8|p150|bonfile,yağsız biftek
Biftek|250|26|0|16|p180|steak,dana biftek
Antrikot|271|25|0|18.5|p200|ribeye
Kontrfile|230|27|0|13|p180|sirloin
Dana pirzola|240|26|0|14.8|p180|t-bone
Dana kuşbaşı|205|28|0|9.8|p150|kuşbaşı,haşlama et
Dana rosto|190|28|1|7.8|p120|rosto
Dana füme|130|21|2|4.2|d15|füme et,kuru et
Kıyma|254|17.2|0|20|p100|dana kıyma,orta yağlı kıyma
Yağsız kıyma|152|20.8|0|7|p100|az yağlı kıyma
Köfte|245|18|6|16.5|a30|ızgara köfte,ev köftesi
İnegöl köfte|255|19|4|18|a25
Kadınbudu köfte|250|14|14|15.5|a60
İçli köfte|240|9.5|26|11|a80
Çiğ köfte|180|4.8|32|4.2|a20,p150|etsiz çiğ köfte
Çiğ köfte dürüm|205|5.4|36|4.3|a180
Kuzu eti|258|25.6|0|16.5|p150
Kuzu pirzola|290|24.5|0|20.8|a60|pirzola
Kuzu tandır|250|26|0|16|p150|tandır
Kuzu incik|215|27|0|11.5|p200
Kavurma|330|24|0|26|p100|et kavurma
Çöp şiş|215|24|0.5|13|a30,p150
Et sote|165|18|4|8.5|p200
Et döner|255|18.5|4|18.2|p120|döner,yaprak döner
Tavuk döner|190|20|4|10.3|p120
Şiş kebap|205|24|1.5|11.2|p150|kuzu şiş,dana şiş
Adana kebap|265|18.5|2|20.3|p150|urfa kebap,acılı kebap
Beyti|230|12|15|13.5|p300|beyti sarma
İskender|190|10.5|12|11|p400|iskender kebap
Ali Nazik|150|9|6|10|p350
Dana ciğer|175|26.5|5.1|4.7|p120|ciğer,arnavut ciğeri
Kokoreç|280|14|3|23.5|p120
Dana dil|278|19|0|22.3|p100|söğüş dil
İşkembe|94|11.7|2|4.1|p150
Sucuk|430|21|2|37.5|d8,p50|dana sucuk
Pastırma|230|32|1.5|10.5|d8
Sosis|290|12|3.5|25.5|a40|dana sosis
Tavuk sosis|215|13|5|15.8|a40
Salam|250|13|3|20.6|d12|dana salam
Jambon|145|21|1.5|6|d20
Bacon|541|37|1.4|42|d8|domuz pastırması
Domuz pirzola|231|25.7|0|13.9|p150
Ördek|337|19|0|28.4|p150
Kaz eti|305|25|0|22|p150
Tavşan eti|173|33|0|3.5|p150
Geyik eti|158|30.2|0|3.2|p150`,
'Balık ve deniz ürünü':`
Somon|208|20.4|0|13.4|p150|norveç somonu,ızgara somon
Füme somon|117|18.3|0|4.3|d20
Ton balığı|116|26|0|0.8|t120|light ton balığı,suda ton balığı
Yağlı ton balığı|190|27|0|8.7|t120|yağda ton balığı
Levrek|124|23.6|0|2.6|p200|ızgara levrek
Çipura|135|22|0|4.9|p200|ızgara çipura
Hamsi|131|20.4|0|4.8|p150
Hamsi tava|230|18.5|11|12.4|p150|kızarmış hamsi
Uskumru|205|18.6|0|13.9|p150
Sardalya|208|24.6|0|11.5|p120
Palamut|168|24|0|7.5|p150
Lüfer|159|25.7|0|5.4|p150
İstavrit|142|20.5|0|6.5|p150
Mezgit|110|22.8|0|1.5|p150
Alabalık|150|22.5|0|6.2|a200
Barbun|155|22|0|7|p150|barbunya balığı
Kalkan|122|20.6|0|3.8|p200
Morina|105|22.8|0|0.9|p150|cod
Balık|120|22|0|3.2|p150|ızgara balık,fırında balık
Balık ekmek|215|13.5|22|8|a250
Fish and chips|230|10|21|12|p300
Karides|99|24|0.2|0.3|a10,p100|karidesler,jumbo karides
Karides güveç|105|13|4|4.1|p200
Kalamar tava|175|18|7.8|7.5|p150|kalamar
Ahtapot|164|29.8|4.4|2.1|p120|ahtapot salatası
Midye|172|23.8|7.4|4.5|a10|haşlanmış midye
Midye dolma|175|6|24|6|a25
Midye tava|240|12|19|13|a12
Istakoz|89|19|0|0.9|p150
Yengeç|97|19.4|0|1.5|p100|crab
Surimi|95|8|14|0.6|a17|yengeç çubuğu
Havyar|264|24.6|4|17.9|y16
Sushi|145|5.5|26|2|a30|suşi,maki,california roll
Sashimi|160|22|0|7.5|d20`,
'Baklagil ve ev yemeği':`
Mercimek|116|9|20|0.4|p200,y20|haşlanmış yeşil mercimek
Kırmızı mercimek (kuru)|358|23.9|63|2.2|b190|çiğ mercimek
Nohut|164|8.9|27.4|2.6|p150,y20|haşlanmış nohut
Fasulye|127|8.7|22.8|0.5|p150|haşlanmış kuru fasulye
Kuru fasulye yemeği|115|6|14.5|3.6|p250|kuru fasulye,etsiz kuru fasulye
Etli kuru fasulye|135|8.5|13|5.4|p250
Nohut yemeği|125|6|16|4.1|p250|etli nohut
Yeşil mercimek yemeği|100|5.5|13|3|p250|mercimek yemeği
Barbunya pilaki|120|5|16|4|p200|barbunya,fasulye pilaki
Kırmızı fasulye|127|8.7|22.8|0.5|p150|meksika fasulyesi,kidney beans
Siyah fasulye|132|8.9|23.7|0.5|p150
Börülce|116|7.7|20.8|0.5|p150
Bakla|110|7.6|19.7|0.4|p150
Fava|125|6|15|4.8|p100
Bezelye|81|5.4|14.5|0.4|p150,y15
Bezelye yemeği|90|4|10|3.9|p250
Edamame|121|11.9|8.9|5.2|p100|soya fasulyesi
Tofu|144|17.3|2.8|8.7|p100
Tempeh|192|20.3|7.6|10.8|p100
Falafel|333|13.3|31.8|17.8|a17
Humus|166|7.9|14.3|9.6|y30
Mercimek köftesi|165|6|27|4|a25
Taze fasulye|31|1.8|7|0.2|p150|haşlanmış taze fasulye
Zeytinyağlı taze fasulye|80|1.8|7.5|5|p200
Zeytinyağlı sebze|80|1.8|8|5|p200|zeytinyağlı pırasa,zeytinyağlı kereviz
Zeytinyağlı enginar|85|2.4|9|4.8|p200
Zeytinyağlı barbunya|125|5.2|16.5|4.3|p200
Zeytinyağlı yaprak sarma|175|2.8|25|7.4|a20|yaprak sarma,sarma
Etli yaprak sarma|155|6.5|13|8.6|a25|etli sarma
Biber dolması|125|3|17.5|4.9|a120|dolma
Etli biber dolması|130|6|11|7|a130|etli dolma
Lahana sarması|110|4.5|11|5.4|a40
Karnıyarık|125|5.5|7|8.5|a200
İmam bayıldı|100|1.5|8.5|7|a200
Musakka|130|6.5|8|8.2|p250
Türlü|75|2.8|7.5|4|p250|etli türlü
Güveç|110|8|6|6.2|p300|etli güveç
Tas kebabı|140|12|6|7.6|p250|orman kebabı
Hünkar beğendi|160|10|7|10.4|p300
Etli pırasa|80|4|7|4.2|p250
Etli bamya|75|5|5|4|p250|bamya
Kabak yemeği|60|1.4|6|3.6|p250|zeytinyağlı kabak
Mücver|190|6|14|12.5|a50|kabak mücver
Ispanak yemeği|75|3.2|6|4.3|p250|ıspanak kavurma
Karnabahar yemeği|75|3|6|4.4|p250
Patates yemeği|95|2.2|13|3.8|p250
Izgara sebze|70|1.8|8|3.6|p200|közlenmiş sebze
Tavuklu salata|110|12|4|5.2|p300|ızgara tavuklu salata
Sezar salata|155|9.5|7|10|p300|caesar salad
Ton balıklı salata|105|10|4|5.5|p300
Çoban salata|60|1.1|4.5|4.4|p200|salata,mevsim salata
Yeşil salata|45|1.2|3.5|3|p150
Gavurdağı salatası|125|2.6|7|10|p200
Kısır|165|3.8|24|6|p150
Patates salatası|125|2|16|5.9|p200
Rus salatası|185|2.6|10|15|p100|amerikan salatası
Makarna salatası|180|4.5|20|9|p200
Kinoa salatası|140|4|18|5.8|p200
Cacık|48|2.4|3.4|2.7|e200
Haydari|140|5.5|5|10.8|p60
Acılı ezme|75|1.6|8|4.2|p60
Babagannuş|85|1.8|8|5.2|p100|patlıcan salatası
Şakşuka|95|1.6|8|6.4|p150`,
'Çorba':`
Mercimek çorbası|60|3.3|8.6|1.4|e250|süzme mercimek
Çorba|50|2|6.5|1.8|e250|sebze çorbası
Ezogelin çorbası|62|2.7|9.6|1.5|e250
Tarhana çorbası|55|2.2|8.2|1.5|e250|tarhana
Yayla çorbası|58|2.4|7|2.2|e250|yoğurt çorbası
Domates çorbası|55|1.4|7.5|2.2|e250
Tavuk suyu çorba|42|3.4|4.2|1.3|e250|tavuk çorbası,şehriyeli tavuk çorbası
Kremalı mantar çorbası|65|1.8|5.8|3.9|e250|mantar çorbası
Brokoli çorbası|50|2|5|2.6|e250
Kelle paça|75|8|1.5|4.1|e300|paça çorbası
İşkembe çorbası|60|5|3|3.1|e300
Beyran|95|7|5|5.2|e350
Düğün çorbası|72|5|4.5|3.8|e250
Balık çorbası|50|5|3|2|e250
Şehriye çorbası|45|1.5|7.5|1|e250
Kemik suyu|18|3.5|0.3|0.3|b200`,
'Fast food':`
Hamburger|255|13|24|11.8|a150|burger,whopper
Cheeseburger|265|14|23|13|a165|çizburger
Double cheeseburger|270|16|19|14.6|a220|big mac,duble burger
Tavuk burger|255|12.5|26|11.2|a180
Vejetaryen burger|205|9|28|6.3|a180|vegan burger
Islak hamburger|250|10|28|10.8|a90
Patates kızartması|312|3.4|41|15|p120|cips patates,french fries,kızarmış patates
Elma dilim patates|215|3|30|9|p150|baharatlı patates
Soğan halkası|332|4.5|37|18.5|a12|onion rings
Pizza|266|11|33|10|d107|karışık pizza
Margarita pizza|250|10.5|33|8.4|d100
Sucuklu pizza|290|12|31|13|d110|pepperoni pizza
Ton balıklı pizza|245|12|30|8.4|d110
Lahmacun|205|9|28|6.2|a130
Pide|250|11|32|8.5|d60,a250|kıymalı pide,kaşarlı pide,kuşbaşılı pide
Kaşarlı pide|275|12|33|10.4|d60,a250
Döner dürüm|225|12|22|9.8|a250|et döner dürüm,dürüm
Tavuk dürüm|205|12|21.5|7.7|a250|tavuk döner dürüm
Döner ekmek|235|12.5|25|9.2|a250|et döner ekmek
Tavuk döner ekmek|210|12|25|6.8|a250
Adana dürüm|230|11.5|21|11|a250
Tantuni|215|12|20|9.6|a200
Kokoreç ekmek|265|12|23|13.8|a250|yarım kokoreç
Hot dog|270|10|22|15.4|a110|sosisli sandviç
Kumpir|155|4.2|20|6.6|a450
Tavuklu wrap|215|13|21|8.6|a220|wrap,tavuk wrap
Taco|215|10|20|10.4|a100
Burrito|190|8.5|24|6.6|a300
Quesadilla|290|13.5|25|15|p180
Nachos|345|8|36|18.8|p150
Bowl (tavuklu)|140|10.5|15|4.2|p400|buddha bowl,poke bowl
Çin usulü tavuk|165|13|11|7.7|p250|tatlı ekşi tavuk,kung pao
Çin böreği|230|6|27|11|a60|spring roll
Tavuklu noodle|145|8|18|4.6|p300|wok noodle
Pad thai|155|7.5|20|5|p350
Tavuk köri|125|11|5|6.8|p300|curry
Sebzeli kızarmış pilav|165|4.2|27|4.4|p250|fried rice`,
'Sebze':`
Domates|18|0.9|3.9|0.2|a120|çeri domates
Salatalık|15|0.7|3.6|0.1|a120|hıyar
Biber|26|1|6|0.2|a60|yeşil biber,kapya biber,sivri biber
Marul|15|1.4|2.9|0.2|p80|kıvırcık,göbek marul
Roka|25|2.6|3.7|0.7|p40
Maydanoz|36|3|6.3|0.8|y4
Dereotu|43|3.5|7|1.1|y4
Nane|57|3.5|12|0.8|y4|taze nane
Tere|22|2.2|3.3|0.4|p40
Soğan|40|1.1|9.3|0.1|a110|kuru soğan
Taze soğan|32|1.8|7.3|0.2|a15|yeşil soğan
Sarımsak|149|6.4|33|0.5|a4|diş sarımsak
Havuç|41|0.9|9.6|0.2|a60
Patates|87|1.9|20|0.1|a150|haşlanmış patates
Fırın patates|93|2.5|21|0.1|a170
Patates püresi|113|2|16.9|4.2|p200|püre
Tatlı patates|86|1.6|20|0.1|a130
Brokoli|34|2.8|6.6|0.4|p100
Karnabahar|25|1.9|5|0.3|p100
Ispanak|23|2.9|3.6|0.4|p100
Semizotu|20|2|3.4|0.4|p100
Pazı|19|1.8|3.7|0.2|p100
Kabak|17|1.2|3.1|0.3|a200|sakız kabağı
Balkabağı|26|1|6.5|0.1|p150
Patlıcan|25|1|5.9|0.2|a250
Mantar|22|3.1|3.3|0.3|p100|kültür mantarı
Lahana|25|1.3|5.8|0.1|p100|beyaz lahana
Kırmızı lahana|31|1.4|7.4|0.2|p100|mor lahana
Brüksel lahanası|43|3.4|9|0.3|p100
Pırasa|61|1.5|14|0.3|p100
Kereviz|42|1.5|9.2|0.3|p100
Kereviz sapı|14|0.7|3|0.2|a40
Enginar|47|3.3|10.5|0.2|a120
Kuşkonmaz|20|2.2|3.9|0.1|a15
Pancar|43|1.6|9.6|0.2|a80
Turp|16|0.7|3.4|0.1|a20
Yer elması|73|2|17.4|0|p100
Bamya (çiğ)|33|1.9|7.5|0.2|p100
Turşu|12|0.5|2.3|0.2|p50|salatalık turşusu,karışık turşu
Lahana turşusu|19|0.9|4.3|0.1|p60|kimchi
Közlenmiş biber|35|1|7|0.4|p60
Kurutulmuş domates|258|14|56|3|a5`,
'Meyve':`
Muz|89|1.1|22.8|0.3|a120
Elma|52|0.3|13.8|0.2|a170|yeşil elma
Armut|57|0.4|15|0.1|a175
Portakal|47|0.9|11.8|0.1|a150
Mandalina|53|0.8|13.3|0.3|a80
Greyfurt|42|0.8|10.7|0.1|a250
Limon|29|1.1|9.3|0.3|a70
Çilek|32|0.7|7.7|0.3|a12,e150
Kiraz|63|1.1|16|0.2|a8,e150
Vişne|50|1|12.2|0.3|e150
Üzüm|69|0.7|18|0.2|a5,e150
Karpuz|30|0.6|7.6|0.2|d280
Kavun|34|0.8|8.2|0.2|d200
Şeftali|39|0.9|9.5|0.3|a150
Nektarin|44|1.1|10.6|0.3|a140
Kayısı|48|1.4|11.1|0.4|a35
Erik|46|0.7|11.4|0.3|a40|yeşil erik,mürdüm eriği
İncir|74|0.8|19.2|0.3|a50
Nar|83|1.7|18.7|1.2|a200,e150
Kivi|61|1.1|14.7|0.5|a75
Ananas|50|0.5|13.1|0.1|d80
Mango|60|0.8|15|0.4|a200
Papaya|43|0.5|10.8|0.3|p150
Avokado|160|2|8.5|14.7|a150
Yaban mersini|57|0.7|14.5|0.3|e100|blueberry
Ahududu|52|1.2|11.9|0.7|e100|frambuaz
Böğürtlen|43|1.4|9.6|0.5|e100
Dut|43|1.4|9.8|0.4|e100|karadut
Ayva|57|0.4|15.3|0.1|a200
Trabzon hurması|70|0.6|18.6|0.2|a170|cennet hurması
Hindistan cevizi|354|3.3|15.2|33.5|p40
Çarkıfelek|97|2.2|23.4|0.7|a18|passion fruit
Ejder meyvesi|57|0.4|13|0.4|a200|pitaya
Hurma|277|1.8|75|0.2|a20|medine hurması
Kuru kayısı|241|3.4|62.6|0.5|a8|gün kurusu
Kuru incir|249|3.3|63.9|0.9|a18
Kuru üzüm|299|3.1|79.2|0.5|y10,v30
Kuru erik|240|2.2|63.9|0.4|a9
Kuru yaban mersini|308|0.5|80|1.1|y10|cranberry,turna yemişi
Kuru dut|320|9|73|1.5|v30
Meyve salatası|52|0.7|13|0.2|e200`,
'Kuruyemiş ve tohum':`
Badem|579|21.2|21.6|49.9|a1.2,v30|çiğ badem
Ceviz|654|15.2|13.7|65.2|a5,v30|ceviz içi
Fındık|628|15|16.7|60.8|a1.2,v30
Kaju|553|18.2|30.2|43.9|a1.5,v30
Antep fıstığı|560|20.2|27.2|45.3|a0.7,v30|şam fıstığı,pistachio
Yer fıstığı|585|24|21|49.7|v30|tuzlu fıstık
Ay çekirdeği|584|20.8|20|51.5|v30|çekirdek,ay çiçeği çekirdeği
Kabak çekirdeği|559|30.2|10.7|49|v30
Leblebi|369|20|58|6|v30|sarı leblebi,beyaz leblebi
Karışık kuruyemiş|600|19|24|51|v30|kuruyemiş,çerez
Kestane|213|2.4|45|1.4|a10|kestane kebap,kavrulmuş kestane
Çam fıstığı|673|13.7|13.1|68.4|y10|dolmalık fıstık
Pikan cevizi|691|9.2|13.9|72|a2
Brezilya cevizi|659|14.3|11.7|67.1|a5
Makademya|718|7.9|13.8|75.8|a2.5
Chia tohumu|486|16.5|42.1|30.7|y12|chia
Keten tohumu|534|18.3|28.9|42.2|y10
Susam|573|17.7|23.4|49.7|y9
Kenevir tohumu|553|31.6|8.7|48.8|y10
Fıstık ezmesi|588|25|20|50|y16|yer fıstığı ezmesi,peanut butter
Badem ezmesi|614|21|18.8|55.5|y16
Fındık ezmesi|640|14|20|58|y16`,
'Yağ ve sos':`
Zeytinyağı|884|0|0|100|y13,c5
Ayçiçek yağı|884|0|0|100|y13,c5|sıvı yağ,mısırözü yağı
Hindistan cevizi yağı|892|0|0|99|y13,c5
Avokado yağı|884|0|0|100|y13
Mayonez|680|1|1.5|75|y14
Light mayonez|270|0.8|9|25.5|y15
Ketçap|101|1|25.8|0.1|y15
Hardal|66|4|5.8|3.7|c5
Barbekü sos|165|0.8|40|0.6|y17
Acı sos|18|0.9|3.5|0.4|c5|sriracha,tabasco
Ranch sos|440|1.3|6|46|y15
Sezar sos|430|2|5|45|y15
Soya sosu|53|8.1|4.9|0.6|y16
Nar ekşisi|270|0.5|67|0.1|y15
Balzamik sirke|88|0.5|17|0|y15
Sirke|18|0|0.5|0|y15|elma sirkesi
Pesto sos|460|5|6|46.5|y15
Beşamel sos|130|3.8|9|8.8|y20
Domates sosu|40|1.4|7|0.9|y20|makarna sosu
Salça|82|4.3|17|0.5|y18|domates salçası,biber salçası
Sarımsaklı yoğurt|65|3.6|5.2|3.3|y20
Guacamole|155|1.9|8.5|13.8|y30
Tatlı ekşi sos|155|0.3|38|0.2|y18`,
'Tatlı ve atıştırmalık':`
Şeker|387|0|100|0|a4,c4,y12|toz şeker,küp şeker
Esmer şeker|380|0.1|98|0|c4
Çikolata|546|6|59|31|d10,p30|sütlü çikolata
Bitter çikolata|560|7.5|46|40|d10,p30|dark chocolate,yüzde 70 bitter
Beyaz çikolata|539|5.9|59|32|d10,p30
Fındıklı çikolata|560|8|50|37|p30
Çikolatalı gofret|520|6.5|61|28|a35|gofret,kit kat,ülker çikolatalı gofret
Çikolata bar|485|6|62|24|a50|snickers,mars,twix
Nutella|539|6.3|57.5|30.9|y20|kakaolu fındık kreması,çikolata kreması,sarelle
Şekerleme|390|0.5|96|0.5|a5|bonbon,akide şekeri
Jelibon|335|6.5|77|0.2|a3,p30|jelly,yumuşak şeker
Marshmallow|318|1.8|81|0.2|a7
Lokum|355|0.3|87|0.5|a15|türk lokumu
Pişmaniye|430|4|70|15|p30
Sakız|250|0|62|0|a2
Şekersiz sakız|150|0|62|0|a1.5
Bisküvi|450|7|70|15.5|a7,q80|petibör,burçak
Kakaolu bisküvi|480|6|69|20|a11|oreo
Yulaflı bisküvi|450|7|64|18|a15|digestive
Kurabiye|480|6|63|23|a20|cookie,un kurabiyesi
Çikolatalı kurabiye|490|5.5|62|24.5|a30|chocolate chip cookie
Kek|365|5.5|51|15.5|d60|sade kek,meyveli kek
Çikolatalı kek|375|5|50|18|d70
Muffin|380|5.5|49|18|a80
Browni|430|5|54|22|d60|brownie
Cheesecake|321|5.5|25.5|22.5|d120|limonlu cheesecake,san sebastian
Tiramisu|285|5|29|16.5|p120
Profiterol|290|5.5|28|17.5|p150
Ekler|265|6|25|16|a60|éclair
Yaş pasta|300|4|37|15|d120|pasta,doğum günü pastası
Mozaik pasta|440|5.5|57|21.5|d60
Trileçe|235|5.5|33|9|d150
Sufle|360|6|38|21|a100|çikolatalı sufle
Magnolia|210|3.5|28|9.5|p180
Waffle|291|7.9|33|14|a75
Waffle (çikolatalı meyveli)|300|5|39|14|a300
Krep|215|6.5|27|9|a60
Pankek|227|6.4|28.3|9.7|a40|pancake
Donut|420|5|50|22.5|a60|çörek
Baklava|430|6.5|48|24|a40|fıstıklı baklava,cevizli baklava
Soğuk baklava|370|6|42|20|a60
Künefe|330|7.5|37|17|p150
Kadayıf|370|5|52|16.5|p100|tel kadayıf
Ekmek kadayıfı|300|3.5|50|10|p150
Şekerpare|375|5|55|16|a40
Revani|300|4.5|48|10.5|d80
Tulumba|370|3.5|50|18|a25|tulumba tatlısı
Lokma|330|4|47|14.5|a15|izmir lokması
Halka tatlı|375|3.8|50|18.5|a50
Helva|516|12.5|50|32|d30|tahin helvası
İrmik helvası|330|4|42|16.5|p100
Un helvası|430|4.5|48|25|p60
Aşure|155|3|32|2|e200
Sütlaç|135|3.5|23.5|3.2|e180|fırın sütlaç
Muhallebi|125|3.3|20.5|3.4|e180
Kazandibi|155|4.2|25|4.3|p150
Keşkül|150|4|21|5.7|e150
Puding|125|3|20.5|3.5|e150|çikolatalı puding
Güllaç|155|4|27|3.7|p150
Tavuk göğsü tatlısı|150|4.5|25|3.6|p150
Supangle|180|4|25|7.4|e150
Jöle|65|1.2|15|0|e120
Dondurma|207|3.5|23.6|11|a60,e120|vanilyalı dondurma,top dondurma
Çikolatalı dondurma|216|3.8|28|11|a60
Maraş dondurması|195|4|27|8|a70
Çubuk dondurma|310|3.5|29|20|a75|magnum
Sorbe|120|0.4|30|0.1|a60|meyveli buz,buzlu dondurma
Cips|536|7|53|34.6|q50,v20|patates cipsi,lays,ruffles
Mısır cipsi|495|6.5|62|24|q50|doritos,çerezza
Tuzlu kraker|430|10|72|11|q40|çubuk kraker
Kestane şekeri|310|1.5|74|0.8|a20
Cezerye|390|4|68|11.5|a20
Kuruyemişli bar|480|11|48|27|a35|granola bar,meyve bar`,
'Protein ve takviye':`
Protein tozu|390|78|9|5|o30|whey protein,whey,protein
İzole protein tozu|370|88|2.5|0.8|o30|whey isolate,isolate
Kazein|360|80|6|1.8|o30|casein
Vegan protein tozu|385|73|9|6|o30|bezelye proteini
Kütle kazandırıcı|380|20|72|3|o100|mass gainer,gainer
~Protein shake (sütle)|90|9.5|5|3.5|b300|protein karışımı
Protein bar|350|33|33|11.5|a60
Protein puding|85|10|7|1.7|t200
Kreatin|0|0|0|0|o5|creatine
BCAA|0|0|0|0|o7|amino asit
Kolajen|360|90|0|0|o10|collagen
Spirulina|290|57.5|23.9|7.7|c3
Zerdeçal|312|9.7|67|3.3|c3
Kakao|228|19.6|57.9|13.7|y6|kakao tozu,şekersiz kakao
Tarçın|247|4|80.6|1.2|c3`
};

// Ekrandaki sekme sırası
const SIRA=['Süt ve kahvaltılık','Ekmek ve hamur işi','Et ve tavuk','Balık ve deniz ürünü','Tahıl ve makarna','Baklagil ve ev yemeği','Çorba','Sebze','Meyve','Kahve ve çay','Soğuk içecek','Alkollü içecek','Kuruyemiş ve tohum','Protein ve takviye','Yağ ve sos','Tatlı ve atıştırmalık','Fast food'];
const TR={'ş':'s','ı':'i','ğ':'g','ü':'u','ö':'o','ç':'c','â':'a','î':'i','û':'u','é':'e','ñ':'n'};
// Büyük küçük harf ve Türkçe karakter farkını siler: "ŞARAP", "sarap" ve "şarap" aynıdır.
function sade(s){return String(s||'').toLocaleLowerCase('tr').replace(/[şığüöçâîûéñ]/g,c=>TR[c]).normalize('NFD').replace(/[\u0300-\u036f']/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
const LISTE=[];
Object.entries(GRUP).forEach(([grup,metin])=>metin.trim().split('\n').forEach(satir=>{
  const sivi=satir[0]==='~',[ad,kcal,p,k,y,ol,es,alk]=(sivi?satir.slice(1):satir).split('|'),olcu={};
  (ol||'').split(',').filter(Boolean).forEach(o=>{const n=OLCU[o[0]];if(!(n in olcu))olcu[n]=parseFloat(o.slice(1));});
  LISTE.push({ad,grup,kcal:+kcal,protein:+p,carb:+k,fat:+y,per:100,unit:sivi?'ml':'gram',olcu,es:(es||'').split(',').filter(Boolean),alkol:+alk||0});
}));
const DIZIN=new Map();
LISTE.forEach(b=>{if(!DIZIN.has(sade(b.ad)))DIZIN.set(sade(b.ad),b);});
LISTE.forEach(b=>b.es.forEach(e=>{if(!DIZIN.has(sade(e)))DIZIN.set(sade(e),b);}));

function uzaklik(a,b){ // tek harf hatası yeter; fazlası yanlış besin getirir
  if(Math.abs(a.length-b.length)>1) return 2;
  let i=0;while(i<a.length&&a[i]===b[i])i++;
  if(i===a.length&&i===b.length) return 0;
  const x=a.slice(i),y=b.slice(i);
  if(x.slice(1)===y.slice(1)||x===y.slice(1)||x.slice(1)===y) return 1;
  return x[0]===y[1]&&x[1]===y[0]&&x.slice(2)===y.slice(2)?1:2;
}
// Her sorgu kelimesi bir kelimenin başıyla eşleşmeli. Küçük puan önde.
function puan(metin,q,kelimeler){
  if(metin===q) return 0;
  const w=metin.split(' ');
  if(!kelimeler.every(k=>w.some(x=>x.startsWith(k)))) return metin.includes(q)&&q.length>2?6:99;
  return metin.startsWith(q+' ')?1:metin.startsWith(q)?2:w.includes(kelimeler[0])?3:4;
}
// ozel: [{ad,...}] kullanıcının kendi besinleri; aynı puanda listeden önce gelir.
function ara(sorgu,{ozel=[],grup='',sinir=40}={}){
  const q=sade(sorgu), hepsi=[...ozel,...LISTE].filter(b=>!grup||b.grup===grup);
  if(!q) return grup?hepsi.slice(0,200):[];
  const kelimeler=q.split(' ');
  const dizi=hepsi.map((b,i)=>({b,i,p:Math.min(puan(sade(b.ad),q,kelimeler),...(b.es||[]).map(e=>puan(sade(e),q,kelimeler)+.5))})).filter(x=>x.p<99);
  if(!dizi.length&&q.length>3) hepsi.forEach((b,i)=>{
    const w=[b.ad,...(b.es||[])].flatMap(m=>sade(m).split(' '));
    if(kelimeler.every(k=>w.some(x=>x.startsWith(k)||(k.length>3&&uzaklik(k,x)<2)))) dizi.push({b,i,p:9});
  });
  return dizi.sort((a,b)=>a.p-b.p||a.i-b.i).slice(0,sinir).map(x=>x.b);
}
function bul(ad){return DIZIN.get(sade(ad))||null;}
// Besinde kullanılabilen birimler: ad -> 1 birimin "per" cinsinden katı.
function birimler(b){
  if(!b) return {};
  const per=b.per||100,u=b.unit||'gram',ana=u.includes('ml')?'ml':u.includes('adet')?'adet':u.includes('dilim')?'dilim':u.includes('porsiyon')?'porsiyon':'gram',sonuc={};
  Object.entries(b.olcu||{}).forEach(([ad,g])=>{sonuc[ad]=g/per;});
  if(!(ana in sonuc)) sonuc[ana]=1/per;
  return sonuc;
}
function varsayilan(b){const [birim,kat]=Object.entries(birimler(b))[0];return {birim,miktar:birim==='gram'||birim==='ml'?Math.round(1/kat):1};}
function hesapla(b,birim,miktar){
  const kat=birimler(b)[birim]; if(kat===undefined) return null;
  const r=kat*miktar,y=x=>Math.round(x*r*10)/10;
  return {kcal:Math.round(b.kcal*r),protein:y(b.protein),carb:y(b.carb),fat:y(b.fat||0)};
}
// Dışarıdan (internet, yapay zekâ, elle giriş) gelen 100 g/ml ya da 1 adet değeri makul mü?
function makul(b){
  const n=x=>typeof x==='number'&&isFinite(x)&&x>=0;
  if(![b.kcal,b.protein,b.carb,b.fat].every(n)) return false;
  if(b.per!==100) return b.kcal<=3000;
  return b.kcal<=900&&b.protein+b.carb+b.fat<=101;
}
root.FoodDB={LISTE,GRUPLAR:SIRA,sade,ara,bul,birimler,varsayilan,hesapla,makul};
if(typeof module!=='undefined'&&module.exports) module.exports=root.FoodDB;
})(typeof window!=='undefined'?window:globalThis);
