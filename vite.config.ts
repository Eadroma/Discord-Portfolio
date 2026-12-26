import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const readBody = async (req: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

// Vite re-imports this file on every restart, so the start-up environment is kept on globalThis.
const devGlobals = globalThis as { shellEnv?: NodeJS.ProcessEnv };

/**
 * Copies .env into process.env for the api functions. loadEnv lets process.env win over the file,
 * so the keys an earlier call copied in are dropped first: without that, editing .env (which
 * restarts Vite) kept the old values. Variables set in the shell still win, as in Vite.
 */
export function loadServerEnv(mode: string, envDir: string) {
  const shell = (devGlobals.shellEnv ??= { ...process.env });
  for (const key of Object.keys(process.env))
    if (!(key in shell)) Reflect.deleteProperty(process.env, key);
  Object.assign(process.env, loadEnv(mode, envDir, ''));
}

/**
 * Serves api/<path>.ts in `npm run dev` the way Vercel does in production: the file's export
 * named after the HTTP method gets a Web Request and returns a Response. Dev only.
 */
function apiRoutes(): Plugin {
  return {
    name: 'api-routes',
    apply: 'serve',
    configureServer(server) {
      if (process.env.VITEST) return;
      // Server-only variables (no VITE_ prefix) are not exposed by Vite; the functions read process.env.
      loadServerEnv(server.config.mode, process.cwd());

      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
        // Letters, digits, - and / only: no "..", no "_lib" helpers.
        const file = path.join(import.meta.dirname, `${url.pathname}.ts`);
        if (!/^\/api(\/[a-z0-9-]+)+$/i.test(url.pathname) || !existsSync(file)) {
          next();
          return;
        }

        void (async () => {
          try {
            const module = (await server.ssrLoadModule(file)) as Record<string, unknown>;
            const handler = module[req.method ?? 'GET'];
            if (typeof handler !== 'function') {
              res.statusCode = 405;
              res.end();
              return;
            }
            const headers = new Headers();
            for (const [key, value] of Object.entries(req.headers)) {
              if (typeof value === 'string') headers.set(key, value);
              else value?.forEach((v) => headers.append(key, v));
            }
            const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
            const request = new Request(url, {
              method: req.method,
              headers,
              body: hasBody ? await readBody(req) : undefined,
            });
            const response = await (handler as (r: Request) => Promise<Response> | Response)(
              request,
            );

            res.statusCode = response.status;
            response.headers.forEach((value, key) => {
              if (key !== 'set-cookie') res.setHeader(key, value);
            });
            const cookies = response.headers.getSetCookie();
            if (cookies.length) res.setHeader('set-cookie', cookies);
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch (error) {
            server.config.logger.error(`[api] ${url.pathname}: ${String(error)}`);
            res.statusCode = 500;
            res.end();
          }
        })();
      });
    },
  };
}

interface VercelHeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

/**
 * The response headers vercel.json gives a path: every rule whose source matches, in file order,
 * a later rule overriding an earlier one for the same key, as on Vercel. Only literal paths and
 * `(.*)` groups are read (what path-to-regexp means by them, a `.` staying a dot); any other
 * syntax (`:param`, `*`, other groups) throws so it cannot be silently misread.
 */
export function vercelHeaders(rules: readonly VercelHeaderRule[], pathname: string) {
  const headers: Record<string, string> = {};
  for (const rule of rules) {
    const literals = rule.source.split('(.*)');
    if (!rule.source.startsWith('/') || literals.some((part) => !/^[\w./-]*$/.test(part)))
      throw new Error(`vercel.json: unsupported header source ${rule.source}`);
    const pattern = literals.map((part) => part.replaceAll('.', '\\.')).join('(.*)');
    if (!new RegExp(`^${pattern}$`).test(pathname)) continue;
    for (const { key, value } of rule.headers) headers[key] = value;
  }
  return headers;
}

/**
 * `vite preview` sends the headers of vercel.json (CSP, cache), so the e2e tests run the build
 * under the production policy. Set just before the response is written, so they win over sirv's.
 */
function vercelPreviewHeaders(): Plugin {
  return {
    name: 'vercel-preview-headers',
    configurePreviewServer(server) {
      const { headers: rules = [] } = JSON.parse(
        readFileSync(path.join(import.meta.dirname, 'vercel.json'), 'utf8'),
      ) as { headers?: VercelHeaderRule[] };
      server.middlewares.use((req, res, next) => {
        const headers = vercelHeaders(rules, new URL(req.url ?? '/', 'http://localhost').pathname);
        const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => typeof res;
        res.writeHead = (...args: unknown[]) => {
          // sirv passes its own headers (Cache-Control: no-cache) here; those would win over setHeader.
          const passed = args.find((arg) => typeof arg === 'object' && arg !== null) ?? {};
          for (const [key, value] of Object.entries(headers)) {
            for (const name of Object.keys(passed))
              if (name.toLowerCase() === key.toLowerCase()) Reflect.deleteProperty(passed, name);
            res.setHeader(key, value);
          }
          return writeHead(...args);
        };
        next();
      });
    },
  };
}

/**
 * Never inline fonts as data: URLs: the CSP has font-src 'self', so a small subset (JetBrains Mono
 * extended Cyrillic is under 4 KB) would be blocked. Other assets keep Vite's default (undefined).
 */
export const assetsInlineLimit = (filePath: string) =>
  /\.woff2?$/i.test(filePath) ? false : undefined;

// https://vite.dev/config/
export default defineConfig({
  build: { assetsInlineLimit },
  plugins: [react(), tailwindcss(), apiRoutes(), vercelPreviewHeaders()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
});
