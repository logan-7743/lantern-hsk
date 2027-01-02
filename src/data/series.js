// 玉米地来的老外, the animated series. The app plays the version without captions in the picture (public/series, not in the
// repo) with its own subtitles below; public/watch has the captioned version for sharing. scripts/series.mjs builds the files.
export const SERIES_TITLE = { zh: '玉米地来的老外', en: 'The Foreigner from the Cornfield' }
const f = (n, x) => `/series/ep0${n}${x}`
export const SERIES = [
  [1, '听懂了', 'Totally Got It', '9:20'], [2, '八千八', '8,888', '5:17'], [3, '星期五', 'Friday', '6:01'],
  [4, '没人要', 'Nobody Wants Us', '8:09'], [5, '四川（上）', 'Sichuan, Part 1', '6:51'], [6, '四川（下）', 'Sichuan, Part 2', '12:05'], [7, '踢馆', 'Kicking the Gym', '9:58'], [8, '天台', 'The Rooftop', '10:32'], [9, '陪练', 'The Sparring Partner', '8:14'],
].map(([n, zh, title, len]) => ({
  id: `series-ep0${n}`, series: true, n, zh, title, len, rating: 'TV-14', captioned: `/watch/ep0${n}.html`,
  video: { src: f(n, '.mp4'), poster: `/theater-video/series-ep0${n}.jpg`, subs: `/theater-video/series-ep0${n}.subs.json`, label: 'TV-14' },
}))
