
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execP = promisify(exec);

export async function ramlToHtml(ramlText, { theme = null, timeoutMs = 30_000 } = {}) {
  
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'raml-html-'));
  const ramlFile = path.join(tmpDir, 'api.raml');
  const htmlFile = path.join(tmpDir, 'api.html');

  try {
    await fs.writeFile(ramlFile, ramlText, 'utf8');

    // Construct the npx command. Using --yes to avoid prompts.
    // Quote paths to be safe on Windows / spaces.
    let cmd = `npx --yes raml2html -i "${ramlFile}" -o "${htmlFile}"`;
    if (theme) cmd += ` -t "${theme}"`;

    // exec with a timeout (safety)
    const { stdout, stderr } = await execP(cmd, { timeout: timeoutMs });

    // read produced HTML
    const html = await fs.readFile(htmlFile, 'utf8');
    return { html, stdout, stderr };
  } catch (err) {
    // bubble error with some context
    const message = err?.message ?? String(err);
    throw new Error(`raml2html CLI failed: ${message}`);
  } finally {
    // best-effort cleanup
    try { await fs.rm(tmpDir, { recursive: true, force: true }); } catch (e) {}
  }
}
