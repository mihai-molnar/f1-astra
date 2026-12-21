// Vite loads the game stylesheet with main.js, keeping both off the first paint.
async function boot() {
  const loading = document.querySelector('#loading')
  try {
    await import('./main.js')
  } catch (error) {
    console.error(error)
    document.querySelector('#loadingMeter').hidden = true
    document.querySelector('#loadingStatus').textContent = 'Couldn’t load the game.'
    document.querySelector('#retryLoad').hidden = false
    return
  }

  document.querySelector('header').inert = false
  document.querySelector('main').inert = false
  loading.inert = true
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await loading.animate([{ opacity: 1 }, { opacity: 0 }], 160).finished
  }
  loading.remove()
}

boot()
