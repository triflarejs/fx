import http from 'node:http';

export interface ProjectServer {
  port: number;
  projectUrl: string;
  editorUrl: string;
  update(data: Uint8Array): void;
  close(): Promise<void>;
}

export interface ProjectServerOptions {
  data: Uint8Array;
  filename: string;
  host: string;
  port: number;
  strictPort: boolean;
}

function listen(server: http.Server, host: string, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      server.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const address = server.address();
      resolve(typeof address === 'object' && address !== null ? address.port : port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

export async function startProjectServer(options: ProjectServerOptions): Promise<ProjectServer> {
  let data = options.data;
  const filename = options.filename;
  const server = http.createServer((request, response) => {
    const url = request.url?.split('?')[0] ?? '/';
    if (url === '/project.pmp' || url === `/${filename}` || url === '/project.sb3') {
      response.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': String(data.length),
        'cache-control': 'no-store',
        'access-control-allow-origin': '*',
      });
      response.end(Buffer.from(data));
      return;
    }
    if (url === '/' || url === '/index.html') {
      const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${filename}</title>
<style>body{font-family:system-ui,sans-serif;margin:3rem auto;max-width:40rem;line-height:1.5;padding:0 1rem}p{color:#444}</style></head>
<body>
<h1>${filename}</h1>
<p>This local server serves the latest Fx build.</p>
<p><a href="/project.pmp">Download project.pmp</a></p>
<p>Open it in the <a href="https://penguinmod.com/editor">PenguinMod editor</a>.</p>
</body>
</html>`;
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(html);
      return;
    }
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found\n');
  });

  let port = options.port;
  let bound = -1;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      bound = await listen(server, options.host, port);
      break;
    } catch (error: any) {
      if (error?.code === 'EADDRINUSE' && !options.strictPort) {
        port = port === 0 ? 0 : port + 1;
        continue;
      }
      throw error;
    }
  }
  if (bound < 0) throw new Error(`Could not bind ${options.host}:${options.port}`);
  const displayHost = options.host === '0.0.0.0' ? '127.0.0.1' : options.host;
  const projectUrl = `http://${displayHost}:${bound}/project.pmp`;
  return {
    port: bound,
    projectUrl,
    editorUrl: `https://penguinmod.com/editor?project_url=${encodeURIComponent(projectUrl)}`,
    update(next: Uint8Array) {
      data = next;
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
