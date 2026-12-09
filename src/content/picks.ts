// 學長精選：組員直接編輯這個檔案；id 要對應 public/data/shops.json，npm run validate:data 會檢查
// reason（推薦理由）可省略；有填時顯示在店家資訊面板

export interface ShopPick {
  id: string;
  reason?: string;
}

export const PICKS: ShopPick[] = [
  { id: 'bafang-dumpling-2755478333' }, // 八方雲集 林森南店
  { id: 'takumi' }, // 巧之味手工水餃
  { id: 'yoshinoya-6068468865' }, // 吉野家
  { id: 'you-join-dumpling-house-9504544773' }, // 有煎餃子館 北市忠杭館
  { id: 'sushi-express-12076385684' }, // 爭鮮
  { id: 'ching-shin-9504544772' }, // 清心福全
  { id: 'osm-n9505062138' }, // 雅加達早餐店
  { id: 'mos-burger-2386458515' }, // 摩斯漢堡
  { id: 'osm-n3622985422' }, // 鬍鬚張魯肉飯 台北華山店
  { id: 'dumplimg' }, // 又一村
  { id: 'osm-n4344542425' }, // 又一村水餃 林森店
  { id: 'osm-n3908055731' }, // 五十嵐
  { id: 'osm-n2755478355' }, // 好吃雞肉飯
  { id: 'osm-n7732638668' }, // 青島早點
  { id: 'starbucks-8189249399' }, // 星巴克
  { id: 'osm-n5123847388' }, // 烤司院嘆烤土司專賣店
  { id: 'mcdonald-s-2730516050' }, // 麥當勞 林森二店
  { id: 'osm-n3851546379' }, // 雅竹鐵板料理
  { id: 'osm-n3851546381' }, // 順口牛肉麵
  { id: 'osm-n7732638669' }, // 黑糖早餐吧
  { id: 'coco-fresh-tea-juice-2755478354' }, // CoCo都可 青島門市
  { id: 'sukiya-2747611279' }, // すき家 林森南路店
  { id: 'osm-n12110041190' }, // 一碗來TaiwanMama
  { id: 'osm-n10720636687' }, // 巧福PLUS
  { id: 'osm-n11873796956' }, // 好想見麵 台北長安店
  { id: 'chun-shui-tang-12234805477' }, // 春水堂人文茶館 華山店
  { id: 'osm-n4463327691' }, // 昭和台灣
  { id: 'osm-n4198249690' }, // 香港世運燒臘店
  { id: 'osm-n3846132953' }, // 拿坡里
  { id: 'my-warn-day-care-brunch-6682102620' }, // 麥味登
  { id: 'osm-n4334083605' }, // 無冬烏龍麵所 台北松江店
  { id: 'ita-cham-caffe' }, // 義獎咖啡
  { id: 'osm-n2079699833' }, // 義麵坊
  { id: 'louisa-coffee-11311415372' }, // 路易莎咖啡
  { id: 'osm-n11977465985' }, // 龜記
  { id: 'osm-n11873796953' }, // 響樂牛排
  { id: 'osm-n12222056226' }, // 麵擔仔
  { id: 'osm-n4325694162' }, // 2派客脆皮雞排
  { id: 'osm-n3944643424' }, // 小川咖哩
  { id: 'osm-n2690921407' }, // 丹堤
  { id: 'osm-n4031296868' }, // 天津豆漿
  { id: 'kebuke-4325693933' }, // 可不可熟成紅茶 忠孝新生店
  { id: 'osm-n8493244396' }, // 名將鐵板燒
  { id: 'osm-n4384259011' }, // 有記名茶
  { id: 'osm-n9249920775' }, // 玖五川味牛肉麵
  { id: 'laya-burger' }, // 拉亞漢堡
  { id: 'liang-she-han-buy-food' }, // 梁社漢排骨
  { id: 'osm-n4325693922' }, // 楊記大餛飩
  { id: 'osm-n4245896141' }, // 滿面全豆花
  { id: 'osm-n7277460626' }, // 雞肉本家
  { id: 'osm-n3881540591' }, // 人从众厚切牛排館
  { id: 'mercuries-food' }, // 三商巧福
  { id: 'mercuries-food-2901335305' }, // 三商巧福 重南二門市
  { id: 'osm-n2756655304' }, // 上頂皇家素食水煎包
  { id: 'marugame-seimen' }, // 丸亀製麺
  { id: 'osm-n11428723696' }, // 小南門傳統豆花
  { id: 'yamazaki-baking' }, // 山崎麵包
  { id: 'tenren-s-tea' }, // 天仁茗茶
  { id: 'osm-n6153674638' }, // 勺勺客陝西料理
  { id: 'osm-n8976426715' }, // 小李便當店
  { id: 'yonghe-soy-milk' }, // 永和豆漿
  { id: 'osm-n7699687692' }, // 佳味排骨麵
  { id: 'osm-n2755478369' }, // 莫名福州乾拌麵 華山店
  { id: 'osm-n11986708727' }, // 溫咖哩 Wen Curry
  { id: 'osm-n7836888722' }, // 青島便當
  { id: 'osm-n2751198281' }, // 皇家牛肉麵
  { id: 'osm-n2751198282' }, // 基隆麵食館
  { id: 'bafang-dumpling-4837986513' }, // 八方雲集 松江長安店
  { id: 'mcdonald-s-4031296852' }, // 麥當勞 台北松江二餐廳
  { id: 'coco-ichibanya' }, // CoCo壱番屋
  { id: '72-beef-noodles' }, // 七十二牛肉麵
  { id: 'osm-n9249920781' }, // 又一村水餃麵食
  { id: 'osm-n12844397890' }, // 永和豆漿大王
  { id: 'osm-n4325693461' }, // 咖食堂
  { id: 'osm-n7153752260' }, // 紅燒牛肉麵
  { id: 'mcdonald-s' }, // 麥當勞
  { id: 'osm-n4245896142' }, // 鼎吾記牛肉麵
  { id: 'jinan-beef-noodles' }, // 濟南牛肉麵
  { id: 'formosa-chang' }, // 鬍鬚張
  { id: 'ippudo' }, // 一風堂
  { id: 'osm-n4462652046' }, // 九湯屋日本拉麵 中正店
  { id: 'kebuke' }, // 可不可熟成紅茶
  { id: 'yoshinoya' }, // 吉野家
  { id: 'osm-n13531591601' }, // 京都勝牛 台北京站店
  { id: 'osm-n12331466153' }, // 東北盒飯
  { id: 'osm-n3824673528' }, // 金色三麥 京站店
  { id: 'hawaii-poke-box-10564349069' }, // 夏威魚 北車店
  { id: 'milkshop' }, // 迷客夏
  { id: 'ching-shin' }, // 清心福全
  { id: 'osm-n13338995385' }, // 猛男雞雞叫
  { id: 'mcdonald-s-taipei-guanqian-branch' }, // 麥當勞 台北館前店
  { id: 'osm-n7320973057' }, // 勝十蘭
  { id: 'get-power' }, // 給力盒子
  { id: 'osm-n5326874321' }, // 豪記水餃專賣店
  { id: 'osm-n3881540558' }, // 餃匠
  { id: 'osm-n4298897638' }, // 築地市場生魚片蓋飯 站前重慶店
  { id: 'saizeriya' }, // 薩莉亞
  { id: 'osm-n4241241690' }, // 雞肉本家
  { id: 'mister-donut-7151865710' }, // Mister Donut 微風台北車站店
  { id: 'osm-n6323106740' }, // Mo-Mo Paradise
  { id: 'osm-n3536201194' }, // Subway
  { id: 'sukiya-8419076891' }, // すき家 台北站前店
];

const byId = new Map(PICKS.map((p) => [p.id, p]));
export const getPick = (id: string) => byId.get(id);
export const isPick = (id: string) => byId.has(id);
