// Identité de l'application (un seul endroit à modifier)
export const APP_NAME = "Ndao'Iresaka"
export const APP_AUTHOR = 'Rijaniaina Andriamandimby'
export const APP_YEAR = 2026

// __APP_VERSION__ est injecté par Vite depuis package.json ; on affiche « major.minor » (ex. 1.0.0 -> V1.0)
const full = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.0.0'
export const APP_VERSION = `V${full.split('.').slice(0, 2).join('.')}`
