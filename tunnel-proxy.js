// يمرّر /portal/* إلى الموقع الساكن على المنفذ 3000 مع إزالة البادئة
const http = require('http');
const PORT = 3100;
const TARGET_PORT = 3000;

http.createServer(function(req, res) {
  let path = req.url || '/';

  // /portal  ->  /portal/  حتى تُحلّ المسارات النسبية بشكل صحيح
  if (path === '/portal') {
    res.writeHead(302, { Location: '/portal/' });
    return res.end();
  }

  if (path.indexOf('/portal/') === 0) path = path.slice('/portal'.length);
  if (!path) path = '/';

  const opts = {
    hostname: '127.0.0.1',
    port: TARGET_PORT,
    path: path,
    method: req.method,
    headers: Object.assign({}, req.headers, { host: '127.0.0.1:' + TARGET_PORT })
  };

  const upstream = http.request(opts, function(r) {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  upstream.on('error', function() {
    res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end('Portal server is not running');
  });
  req.pipe(upstream);
}).listen(PORT, '127.0.0.1', function() {
  console.log('Portal tunnel proxy listening on http://127.0.0.1:' + PORT);
});
