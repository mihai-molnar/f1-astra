// The same preset drives the simulation, braking guide and presentation.
export const conditions = {
  dry: { label: 'Dry', wetness: 0, traction: 1, braking: 1, grip: 1 },
  rain: { label: 'Rain', wetness: 0.55, traction: 0.87, braking: 0.8, grip: 0.81 },
  'heavy-rain': { label: 'Heavy rain', wetness: 1, traction: 0.74, braking: 0.63, grip: 0.65 },
}

// Keep existing dry links, records, replay storage and live rooms intact.
export function trackQuery(seed, weather) {
  return '?seed=' + seed + (weather === 'dry' ? '' : '&weather=' + weather)
}

export function boardKey(seed, weather) {
  return weather === 'dry' ? seed : seed + ':' + weather
}
