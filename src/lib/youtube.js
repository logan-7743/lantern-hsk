// YouTube's iframe API, loaded once. Rejects when it can't be loaded (offline, blocked); calling again retries.
let ready = null
export function loadYT(wait = 12000) {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  return (ready ||= new Promise((res, rej) => {
    const sc = document.createElement('script')
    const fail = () => { clearTimeout(timer); ready = null; sc.remove(); rej(new Error('YouTube did not load')) }
    const timer = setTimeout(fail, wait)
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); prev?.(); res(window.YT) }
    sc.onerror = fail
    sc.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(sc)
  }))
}

// Plays short stretches of videos in one player, so a tap that allowed sound once covers the whole session.
//   on.state(s)  'loading' | 'playing' | 'ended' (the stretch is over) | 'blocked' (not started: an ad, or the browser wants a tap on the video itself)
//   on.fail(why) 'load' (YouTube unreachable) | 'video' (this one can't be played here)
// The player reports its position only a few times a second, so the time in between is worked out from the clock.
export function clipPlayer(host, on) {
  let player, want = null, armed = false, dead = false, raw = -1, at = 0, asked = 0, blocked = false, loaded = null
  const fail = why => { if (!want || dead) return; want = null; loaded = null; try { player?.pauseVideo?.() } catch { /* gone */ } on.fail(why) }
  const state = () => { try { return player.getPlayerState() } catch { return -1 } }
  function tick() {
    if (!want || !player) return
    const st = state(), now = performance.now(), waited = now - asked
    if (st === 1) {
      const t = player.getCurrentTime()
      if (t !== raw) { raw = t; at = now }
      const est = raw + Math.min(0.6, (now - at) / 1000) * want.rate
      if (!armed) {
        if (raw < want.from - 1 || raw >= want.to) { // still at the old place, or the learner's own tap started it elsewhere
          if (waited > 1500) { asked = now; player.seekTo(want.from, true) }
          return
        }
        armed = true; blocked = false
        try { player.setPlaybackRate(want.rate); player.unloadModule?.('captions') } catch { /* not offered */ }
        return on.state('playing')
      }
      if (est >= want.to - 0.05) { want = null; player.pauseVideo(); on.state('ended') }
      return
    }
    if (armed && st === 0) { want = null; on.state('ended') } // the video itself ended first
    else if (!navigator.onLine && waited > 3000) fail('load')
    else if (!armed && !blocked && st !== 3 && waited > 10000) { blocked = true; on.state('blocked') }
    else if (!blocked && waited > 25000) fail('video')
  }
  const timer = setInterval(tick, 40)
  function go() {
    asked = performance.now(); raw = -1
    if (loaded === want.id) { player.setPlaybackRate(want.rate); player.seekTo(want.from, true); player.playVideo() }
    else { loaded = want.id; player.loadVideoById({ videoId: want.id, startSeconds: want.from }) }
  }
  let opening = null
  function open() {
    opening ||= loadYT().then(YT => new Promise((res, rej) => {
      if (dead) return
      const el = document.createElement('div') // YouTube swaps this for its frame
      host.replaceChildren(el)
      const slow = setTimeout(() => rej(new Error('player')), 15000)
      const p = new YT.Player(el, {
        width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com',
        playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, origin: location.origin },
        events: {
          onReady: () => { clearTimeout(slow); player = p; res() },
          onError: () => fail('video'), // 2, 5: broken; 100: removed; 101, 150: the owner doesn't allow it outside YouTube
        },
      })
    })).catch(e => { opening = null; throw e })
    return opening
  }
  return {
    play(id, from, to, rate = 1) {
      want = { id, from, to, rate }; armed = false; blocked = false
      asked = performance.now()
      on.state('loading')
      const mine = want
      open().then(() => { if (!dead && want === mine) go() }, () => { if (want === mine) fail('load') })
    },
    stop() { want = null; try { player?.pauseVideo?.() } catch { /* gone */ } },
    destroy() { dead = true; want = null; clearInterval(timer); try { player?.destroy?.() } catch { /* gone */ } },
  }
}
