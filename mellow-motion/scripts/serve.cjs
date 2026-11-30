// Servidor estático mínimo para abrir la vista previa (o usarlo desde render.cjs). Uso: node scripts/serve.cjs [puerto]
const http = require('http')
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '..')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' }
function start(port = 4321) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    const file = path.join(ROOT, url === '/' ? 'index.html' : url)
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end('No encontrado')
      return
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(port, () => resolve(server)))
}
module.exports = { start }
if (require.main === module) {
  const port = Number(process.argv[2] || 4321)
  start(port).then(() => console.log(`Vista previa: http://localhost:${port}/  (renderFrame en ?frame=N)`))
}
