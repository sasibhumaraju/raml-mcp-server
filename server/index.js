// server.js (ESM)
import express from 'express';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
dotenv.config();

// import the two tool modules you attached (must export the named functions)
import validateRaml from './tools/validateRaml.js';    // expected: async function validateRaml(ramlText) -> { isValid, message, errors[] }
import { ramlToHtml } from './tools/ramlToHtml.js';        // expected: async function ramlToHtml(ramlText, {theme}) -> html string

// Try to import the official SDK
let MCP;
try {
  MCP = await import('@modelcontextprotocol/sdk');
} catch (err) {
  console.error('Failed to import @modelcontextprotocol/sdk. Make sure it is installed.');
  throw err;
}

/**
 * NOTE:
 * Different SDK releases might export different names (createServer, MCPServer, default, etc).
 * Below we try to use the most common API patterns:
 * - sdk.createServer(...) returning server instance with registerTool(...) and handleHttp(...)
 * - or sdk.MCPServer constructor
 * If your SDK has a different signature, adapt the creation part accordingly.
 */

function createSdkServerInstance(sdk) {
  // 1) If sdk.createServer exists
  if (typeof sdk.createServer === 'function') {
    return sdk.createServer({ name: 'raml-mcp-server', description: 'RAML validate + raml2html tools' });
  }

  // 2) If default export is a constructor function / class
  const maybeDefault = sdk.default ?? sdk;
  if (typeof maybeDefault === 'function') {
    // try to instantiate
    try {
      return new maybeDefault({ name: 'raml-mcp-server', description: 'RAML validate + raml2html tools' });
    } catch (e) {
      // ignore and continue
    }
  }

  // 3) If named constructor present
  if (typeof sdk.MCPServer === 'function') {
    return new sdk.MCPServer({ name: 'raml-mcp-server' });
  }

  // When in doubt return null and we'll fall back to the JSON-RPC shim
  return null;
}

const sdkServer = createSdkServerInstance(MCP);

const app = express();
app.use(bodyParser.json({ limit: '2mb' }));

// Health-check to avoid 404 HTML that VSCode sees
app.get('/', (req, res) => res.status(200).send('OK'));

// Helper to normalise serializable results
function serial(x) {
  try { return JSON.parse(JSON.stringify(x)); } catch(e) { return String(x); }
}

async function registerToolsOnSdk(serverInstance) {
  // Expect the SDK-provided server instance to have a registerTool(...) method
  if (typeof serverInstance.registerTool === 'function') {
    // Two tools: validateRaml and ramlToHtml
    serverInstance.registerTool({
      id: 'validateRaml',
      name: 'Validate RAML',
      description: 'Validate RAML 1.0 text and return structured report.',
      async handler(context) {
        // SDKs pass arguments differently: adapt by checking common places
        const params = context.params ?? context.arguments ?? context;
        const raml = params?.raml;
        if (!raml) throw new Error('Missing "raml" parameter for validateRaml');
        const report = await validateRaml(raml);
        return { report: serial(report) };
      }
    });

    serverInstance.registerTool({
      id: 'raml2html',
      name: 'Render RAML to HTML (CLI)',
      description: 'Validate RAML then render to HTML using raml2html (CLI).',
      async handler(context) {
        const params = context.params ?? context.arguments ?? context;
        const raml = params?.raml;
        const theme = params?.theme ?? null;
        if (!raml) throw new Error('Missing "raml" parameter for raml2html');
        const validation = await validateRaml(raml);
        if (!validation.isValid) return { error: 'RAML invalid', validation: serial(validation) };
        const html = await ramlToHtml(raml, { theme });
        return { html: serial(html) };
      }
    });

    return true;
  }

  return false;
}

async function mountSdkHandler(serverInstance) {
  // Many SDKs expose a HTTP handler like server.handleHttp(req) or server.handleRequest(body)
  if (typeof serverInstance.handleHttp === 'function') {
    app.post('/mcp', async (req, res) => {
      try {
        const reply = await serverInstance.handleHttp(req);
        // If handler returns an object that should be proxied, send it
        if (reply && typeof reply === 'object') return res.json(reply);
        return res.send(reply);
      } catch (err) {
        console.error('SDK.handleHttp error', err);
        return res.status(500).json({ error: err?.message ?? String(err) });
      }
    });
    return true;
  }

  if (typeof serverInstance.handleRequest === 'function') {
    app.post('/mcp', async (req, res) => {
      try {
        const reply = await serverInstance.handleRequest(req.body);
        return res.json(reply);
      } catch (err) {
        console.error('SDK.handleRequest error', err);
        return res.status(500).json({ error: err?.message ?? String(err) });
      }
    });
    return true;
  }

  // Some SDKs may expose express middleware factory
  if (typeof serverInstance.middleware === 'function') {
    app.use('/mcp', serverInstance.middleware());
    return true;
  }

  return false;
}

/* ----------------------------
   Flow: prefer SDK registration; otherwise, fallback to JSON-RPC shim
   ---------------------------- */

(async function init() {
  // try to register tools on SDK server instance
  let sdkIntegrationOk = false;
  if (sdkServer) {
    try {
      sdkIntegrationOk = await registerToolsOnSdk(sdkServer);
      const mounted = await mountSdkHandler(sdkServer);
      if (!mounted) {
        console.warn('SDK server created but no HTTP handler detected; falling back to shim below.');
        sdkIntegrationOk = false;
      } else {
        console.log('SDK-backed MCP server mounted at POST /mcp');
      }
    } catch (err) {
      console.warn('Error while integrating with SDK:', err?.message ?? err);
      // fall through to shim
      sdkIntegrationOk = false;
    }
  }

  // If SDK integration failed, mount a JSON-RPC shim that directly calls your tools.
  if (!sdkIntegrationOk) {
    console.log('Mounting JSON-RPC shim (SDK integration not available). POST /mcp will accept JSON-RPC messages.');

    const toolsList = [
      { name: 'validateRaml', description: 'Validate RAML 1.0', inputSchema: {} },
      { name: 'raml2html', description: 'Render RAML to HTML (CLI)', inputSchema: {} }
    ];

    app.post('/mcp', async (req, res) => {
      const body = req.body || {};
      const id = body.id ?? null;
      const method = body.method;

      if (!method) {
        return res.json({ jsonrpc: '2.0', id, error: { code: -32600, message: 'Missing method' } });
      }

      try {
        if (method === 'mcp.discover') {
          return res.json({ jsonrpc: '2.0', id, result: { tools: toolsList } });
        }

        if (method === 'tools.invoke') {
          const params = body.params || {};
          const name = params.name;
          const args = params.arguments || {};

          if (!name) return res.json({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Missing tool name' } });

          if (name === 'validateRaml') {
            const raml = args.raml;
            if (!raml) return res.json({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Missing raml argument' } });
            const report = await validateRaml(raml);
            return res.json({ jsonrpc: '2.0', id, result: { content: { report: serial(report) } } });
          }

          if (name === 'raml2html') {
            const raml = args.raml;
            const theme = args.theme ?? null;
            if (!raml) return res.json({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Missing raml argument' } });
            const validation = await validateRaml(raml);
            if (!validation.isValid) {
              return res.json({ jsonrpc: '2.0', id, result: { content: { error: 'RAML invalid', validation: serial(validation) } } });
            }
            const html = await ramlToHtml(raml, { theme });
            return res.json({ jsonrpc: '2.0', id, result: { content: { html: serial(html) } } });
          }

          return res.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${name}` } });
        }

        return res.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
      } catch (err) {
        console.error('JSON-RPC handler error', err);
        return res.json({ jsonrpc: '2.0', id, error: { code: -32000, message: err?.message ?? String(err) } });
      }
    });
  }

  const PORT = process.env.PORT || 8080;
  app.listen(PORT, () => {
    console.log(`MCP server listening on http://localhost:${PORT}/mcp`);
    console.log('Health: GET / returns 200 OK.');
  });
})();
