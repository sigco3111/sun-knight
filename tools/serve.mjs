import http from 'node:http';
import { createReadStream } from 'node:fs';
const port = Number(process.env.PORT || 4173);
const host = '127.0.0.1';
http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const comparison = url.pathname === '/preview/Archer-Compare.html';
    if (!comparison && !['/', '/index.html'].includes(url.pathname)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    createReadStream(comparison ? 'preview/Archer-Compare.html' : 'index.html')
      .on('error', () => {
        res.statusCode = 500;
        res.end('Run npm run build first.');
      })
      .pipe(res);
  })
  .listen(port, host, () => console.log('Sun Knight  http://' + host + ':' + port));
