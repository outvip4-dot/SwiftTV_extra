export const DEMO_PLAYLIST_NAME = '示例测试订阅（含多分组演示源）';
export const DEMO_PLAYLIST_URL = 'https://demo.swifttv.local/sample-channels.m3u';

export const DEMO_M3U_CONTENT = `#EXTM3U x-tvg-url="https://demo.swifttv.local/epg.xml"
#EXTINF:-1 tvg-id="cctv1" group-title="央视",CCTV-1 综合
demo://broadcast/cctv1?ratio=16:9&res=1080p
#EXTINF:-1 tvg-id="cctv1" group-title="央视",CCTV-1 综合
demo://broadcast/cctv1-backup?ratio=16:9&res=720p
#EXTINF:-1 tvg-id="cctv5" group-title="央视",CCTV-5 体育
demo://broadcast/cctv5?ratio=16:9&res=1080p
#EXTINF:-1 tvg-id="cctv6" group-title="央视",CCTV-6 电影
demo://broadcast/cctv6?ratio=21:9&res=1080p
#EXTINF:-1 tvg-id="cctv13" group-title="央视",CCTV-13 新闻
demo://broadcast/cctv13?ratio=4:3&res=576i
#EXTINF:-1 tvg-id="hunan" group-title="卫视",湖南卫视
demo://broadcast/hunan?ratio=16:9&res=1080p
#EXTINF:-1 tvg-id="zhejiang" group-title="卫视",浙江卫视
demo://broadcast/zhejiang?ratio=16:9&res=1080p
#EXTINF:-1 tvg-id="dragon" group-title="卫视",东方卫视
demo://broadcast/dragon?ratio=16:9&res=1080p
#EXTINF:-1 tvg-id="esports" group-title="体育赛事",英超直播信号
demo://broadcast/epl?ratio=16:9&res=1080p
#EXTINF:-1 tvg-id="nba" group-title="体育赛事",NBA 赛事频道
demo://broadcast/nba?ratio=16:9&res=1080p
#EXTINF:-1 tvg-id="cartoons" group-title="少儿动画",经典动画剧场 (4:3 复古片源)
demo://broadcast/cartoon-43?ratio=4:3&res=480p
#EXTINF:-1 tvg-id="kids" group-title="少儿动画",少儿科普频道
demo://broadcast/kids?ratio=16:9&res=720p
#EXTINF:-1 tvg-id="shopping1" group-title="购物频道",居家优选购物
demo://broadcast/shop1?ratio=4:3&res=576i
#EXTINF:-1 tvg-id="shopping2" group-title="购物频道",精选生活频道
demo://broadcast/shop2?ratio=4:3&res=576i
#EXTINF:-1 tvg-id="nasa-hls" group-title="测试频道",公开测试流 · Big Buck Bunny (HLS)
https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8
#EXTINF:-1 tvg-id="bipbop" group-title="测试频道",Apple 4:3 测试信号 (HLS)
https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8
`;

export const DEMO_EPG_MAP: Record<string, { title: string; next: string; time: string }> = {
  'cctv-1': { title: '焦点访谈 / 晚间黄金剧场', next: '新闻联播重播', time: '20:00 - 21:15' },
  'cctv-5': { title: '体育新闻 · 赛事集锦', next: '冠军欧洲专题', time: '20:30 - 21:30' },
  'cctv-6': { title: '21:9 超宽银幕佳片有约', next: '电影世界周刊', time: '20:15 - 22:10' },
  'cctv-13': { title: '24小时新闻直播间', next: '东方时空', time: '21:00 - 22:00' },
  hunan: { title: '黄金档综艺现场直播', next: '夜间剧场', time: '20:10 - 22:00' },
  zhejiang: { title: '卫视精选高清剧场', next: '新闻深一度', time: '19:35 - 21:20' },
  dragon: { title: '东方高清直播剧场', next: '晚间新闻', time: '19:30 - 21:15' },
  'name:经典动画剧场 (4:3 复古片源)': { title: '4:3 经典动画修复版', next: '睡前故事会', time: '20:00 - 20:45' },
};
