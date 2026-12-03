/**
 * Preloaded by scripts/run-all-tests.cjs (node -r) for every tests/*.cjs suite.
 *
 * Since Node 19 the global HTTP agent keeps sockets alive. When a suite pauses for more than the
 * server's keepAliveTimeout (5 s) between requests (e.g. during a heavy DB check), the next request
 * can be sent on a socket the server is closing, which fails with "read ECONNRESET".
 * The suites were written for one-connection-per-request behaviour, so restore exactly that.
 */
const http = require('http');
const https = require('https');

http.globalAgent = new http.Agent({ keepAlive: false });
https.globalAgent = new https.Agent({ keepAlive: false });
