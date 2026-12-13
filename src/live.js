// The socket is read-only. Driver credentials only travel in HTTPS headers.
export function subscribe(endpoint, seed, refresh, onLap) {
  const url = new URL(endpoint)
  url.searchParams.set('seed', seed)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const badge = document.createElement('span')
  badge.id = 'live'
  document.querySelector('.boardTitle').append(badge)
  let socket,
    retry,
    delay = 1000
  function connect() {
    clearTimeout(retry)
    if (socket) return
    badge.textContent = 'Linking'
    const ws = (socket = new WebSocket(url))
    ws.onopen = () => {
      badge.textContent = 'Live'
      badge.classList.add('online')
      delay = 1000
      refresh()
    }
    ws.onmessage = (e) => onLap(JSON.parse(e.data))
    ws.onclose = () => {
      if (socket !== ws) return
      socket = null
      badge.textContent = 'Retrying'
      badge.classList.remove('online')
      retry = setTimeout(connect, delay)
      delay = Math.min(30000, delay * 2)
    }
  }
  window.addEventListener('pagehide', () => {
    clearTimeout(retry)
    socket?.close()
    socket = null
  })
  window.addEventListener('pageshow', connect)
  window.addEventListener('online', connect)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      connect()
      refresh()
    }
  })
  connect()
}
