import { error } from 'console';
import pkg from 'webapi-parser';
import { ramlToHtml } from './ramlToHtml.js';
const { WebApiParser } = pkg;

export default async function validateRaml(ramlText) {

  let validateRamlReport = {
    isValid: false,
    message: "",
    errors: []
  };

  try {
    // await each async step
    const model = await WebApiParser.raml10.parse(ramlText, "in-memory.raml");
    const resolved = await WebApiParser.raml10.resolve(model);
    const report = await WebApiParser.raml10.validate(resolved);

    if (report.conforms) {
      reportOut.isValid = true;
      reportOut.message = 'RAML is valid.';
      return reportOut;
    }

    // Build structured error list
    const results = report.results || [];
    reportOut.errors = results.map(r => {
      const line = r.position?.startLine ?? null;
      return {
        severity: r.severity,
        message: r.message,
        line
      };
    });
    reportOut.message = reportOut.errors
      .map(e => `${e.severity}: ${e.message}${e.line ? ` (line ${e.line})` : ''}`)
      .join('\n') || 'Validation failed';
    return reportOut;

  } catch (error) {
    reportOut.isValid = false;
    reportOut.message = `Validation error: ${err?.message ?? String(err)}`;
    reportOut.errors = [{ severity: 'fatal', message: err?.message ?? String(err) }];
    return reportOut;
  }
}

// Example usage (top-level await is supported in ESM with Node v23+)
// const result = await validateRaml(`#%RAML 1.0
// title: Sample API
// version: v1
// baseUri: http://api.sample.com/{version}
// mediaType: application/json

// types:
//   User:
//     type: object
//     properties:
//       id: integer
//       name: string

// /users:
//   get:
//     responses:
//       200:
//         body:
//           application/json:
//             type: User[]
// `);
// console.log(result);

// ramlToHtml(`#%RAML 1.0
// title: Sample API
// version: v1
// baseUri: http://api.sample.com/{version}
// mediaType: application/json

// types:
//   User:
//     type: object
//     properties:
//       id: integer
//       name: string

// /users:
//   get:
//     responses:
//       200:
//         body:
//           application/json:
//             type: User[]
// `).then(html => {
//   console.log("Generated HTML:", html);
// }).catch(err => {
//   console.error("Error generating HTML:", err);
// });
