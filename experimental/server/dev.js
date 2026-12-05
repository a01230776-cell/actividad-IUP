import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import handler from '../api/study.js';

const root = resolve('public');

http
  .createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/api/study') {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 32000) {
          res.writeHead(413).end();
          return;
        }
      }
      try {
        req.body = body ? JSON.parse(body) : {};
      } catch {
        res.writeHead(400).end('{"error":"JSON inválido"}');
        return;
      }
      req.query = Object.fromEntries(u.searchParams);
      res.status = (n) => {
        res.statusCode = n;
        return res;
      };
      res.json = (v) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(v));
      };
      await handler(req, res);
      return;
    }

    const path = resolve(root, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!path.startsWith(root + '/')) {
      res.writeHead(403).end();
      return;
    }
    try {
      res.setHeader(
        'Content-Type',
        {
          '.html': 'text/html; charset=utf-8',
          '.js': 'text/javascript; charset=utf-8',
          '.css': 'text/css; charset=utf-8'
        }[extname(path)] || 'application/octet-stream'
      );
      res.end(await readFile(path));
    } catch {
      res.writeHead(404).end('No encontrado');
    }
  })
  .listen(3000, '127.0.0.1', () => console.log('Evently v1.1: http://127.0.0.1:3000'));
