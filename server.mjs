import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const mime = { html: 'text/html', js: 'application/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', glb: 'model/gltf-binary' }

http.createServer((req, res) => {
  let file = req.url === '/' ? 'index.html' : req.url.slice(1)
  file = path.join(dir, file)
  try {
    const content = fs.readFileSync(file)
    const ext = path.extname(file).slice(1)
    res.writeHead(200, { 'Content-Type': mime[ext] || 'text/plain' })
    res.end(content)
  } catch {
    res.writeHead(404)
    res.end('404')
  }
}).listen(8000, () => console.log('http://localhost:8000'))
