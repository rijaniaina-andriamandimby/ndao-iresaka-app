// Sonneries générées par WebAudio (aucun fichier audio à charger).
let ctx = null
let timer = null

function tone(freq, at, dur, vol = 0.18) {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = 'sine'
  o.frequency.value = freq
  g.gain.setValueAtTime(0, ctx.currentTime + at)
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.03)
  g.gain.linearRampToValueAtTime(0, ctx.currentTime + at + dur)
  o.connect(g).connect(ctx.destination)
  o.start(ctx.currentTime + at)
  o.stop(ctx.currentTime + at + dur + 0.05)
}

// 'incoming' : double sonnerie rapide (appel reçu) ; 'outgoing' : tonalité d'attente (appel émis)
export function startRingtone(kind = 'incoming') {
  stopRingtone()
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    ctx.resume?.()
    const play = () => {
      if (kind === 'incoming') { tone(880, 0, 0.25); tone(660, 0.3, 0.25); tone(880, 0.9, 0.25); tone(660, 1.2, 0.25) }
      else tone(425, 0, 1.0, 0.1)
    }
    play()
    timer = setInterval(play, kind === 'incoming' ? 2600 : 3500)
    if (kind === 'incoming') navigator.vibrate?.([400, 200, 400, 1500])
  } catch { /* audio indisponible : l'appel reste utilisable */ }
}

export function stopRingtone() {
  clearInterval(timer); timer = null
  navigator.vibrate?.(0)
  if (ctx) { ctx.close().catch(() => {}); ctx = null }
}
