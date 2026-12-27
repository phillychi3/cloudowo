// 電台主持人：介紹部落格最新的文章。
// 標籤：# post:N　走到布告欄並打開第 N 篇（1 是最新）

VAR visits = 1
VAR met = 0
VAR modern = false
VAR night = false
VAR posts = 0
VAR fresh = false
VAR post1 = ""
VAR post2 = ""
VAR post3 = ""
VAR date1 = ""
VAR about1 = ""
VAR record = 0
VAR sky = ""
VAR degrees = 0
VAR rain = false
VAR fog = false
VAR windy = false

{ met == 0: -> first }
{ rain: 外面在下雨，往屋簷裡站一點。 }
{ fresh: 你來得正好，剛收到新的稿子。 -> news }
{ night: 夜貓子聽眾，歡迎回來。 | 歡迎回來，這裡是白雲電台。 }
-> news

=== first ===
喂？喂……麥克風測試。
啊，窗外有人！失禮了，這裡是白雲電台。
{ modern: 整條街的喇叭都接著這裡，你大概早就聽過我的聲音。 | 還在播的頻率只剩這一個，所以我不敢睡。 }
-> news

=== news ===
{ record > 0: 對了，在屋頂上送稿的就是你吧？{record} 分，我在這裡都聽到掌聲了。 }
{ posts == 0: -> silence }
今天的頭條，{date1}送到的——《{post1}》。要去看嗎？
-> pick

=== pick ===
+ [去看這一篇] 好，稿子釘在布告欄上。我把燈打過去。 # post:1
	-> END
+ { about1 != "" } [先念一段來聽] -> read
+ { posts > 1 } [還有別的嗎] -> older
+ { sky != "" } [外面天氣怎樣] -> outside
+ [先不用] -> bye

=== read ===
咳。「{about1}」
後面的要自己去看，我這裡一次只能播一段。
-> pick

=== outside ===
-> report ->
-> pick

=== report ===
氣象站剛傳來的：台北現在 {degrees} 度，{sky}。
{
	- rain: 天線一直滴水，訊號倒是還好。
	- fog: 霧這麼大，走路看著路燈走。
	- windy: 風把電線吹得嗡嗡叫，你聽。
	- else: {~天線很安靜，適合出門走走。|這種天氣，訊號傳得特別遠。}
}
->->

=== older ===
再往前翻……有這幾篇。
+ [《{post2}》] 這篇我也喜歡。跟著燈走。 # post:2
	-> END
+ { posts > 2 } [《{post3}》] 有點年代了，紙還好好的。 # post:3
	-> END
+ [回到剛剛那篇] 剛剛說的是《{post1}》。
	-> pick

=== silence ===
……今天只有雜訊，部落格的稿子收不到。
{ sky != "": -> report -> }
晚一點再來，我會繼續呼叫。
-> END

=== bye ===
{~那就放首歌吧。|別轉台喔。|路上小心，頻率不變。}
-> END
