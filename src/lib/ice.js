// Serveurs ICE (STUN / TURN) pour WebRTC.
//  - STUN : permet à chaque navigateur de découvrir son adresse publique (gratuit, serveurs publics Google par défaut).
//  - TURN : relais obligatoire derrière certains réseaux (4G/5G en CGNAT, pare-feux d'entreprise). Sans TURN, certains
//    appels n'aboutiront pas. Configurez-le via VITE_ICE_SERVERS (tableau JSON), voir Setup/SETUP_V2_CALLS.md.
const DEFAULT_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]

export function parseIceServers(raw) {
  if (!raw) return DEFAULT_SERVERS
  try {
    const v = JSON.parse(raw)
    if (Array.isArray(v) && v.length && v.every((s) => s && s.urls)) return v
  } catch { /* JSON invalide : on retombe sur les valeurs par défaut */ }
  return DEFAULT_SERVERS
}

export const getIceServers = () => parseIceServers(import.meta.env?.VITE_ICE_SERVERS)

export const hasTurn = (servers) => servers.some((s) => [].concat(s.urls).some((u) => /^turns?:/i.test(u)))
