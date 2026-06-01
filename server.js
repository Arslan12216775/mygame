const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const HTML_DIR = __dirname;
const ASSET_DIR = 'D:\\asset';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.bin': 'application/octet-stream',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.css': 'text/css',
    '.json': 'application/json',
};

function serveFile(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const stream = fs.createReadStream(filePath);
    stream.on('open', () => {
        res.writeHead(200, { 'Content-Type': mime, 'Access-Control-Allow-Origin': '*' });
        stream.pipe(res);
    });
    stream.on('error', () => {
        res.writeHead(404);
        res.end('Not found');
    });
}

const server = http.createServer((req, res) => {
    let url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/') url = '/catalog.html';

    // Try HTML_DIR first
    let filePath = path.join(HTML_DIR, url);
    if (fs.existsSync(filePath)) {
        return serveFile(res, filePath);
    }

    // Try ASSET_DIR — strip leading slash and map directly
    let assetPath = url.startsWith('/') ? url.slice(1) : url;
    filePath = path.join(ASSET_DIR, assetPath);
    if (fs.existsSync(filePath)) {
        return serveFile(res, filePath);
    }

    res.writeHead(404);
    res.end('Not found');
});

server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Serving HTML from: ${HTML_DIR}`);
    console.log(`Serving assets from: ${ASSET_DIR}`);
});
