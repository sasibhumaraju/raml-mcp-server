# RAML Generator

A complete Node.js + React application for generating RAML (RESTful API Modeling Language) specifications from database schemas using AI. The application uses Qwen2.5 via Ollama (default) or OpenAI as a fallback.

## Features

- **Schema Editor**: Interactive UI to define database tables, fields, and data types
- **AI-Powered Generation**: Uses Qwen2.5 (via Ollama) or OpenAI to generate RAML specifications
- **RAML Editor**: Monaco-based editor for viewing and editing generated RAML
- **HTML Preview**: Side-by-side preview of the generated RAML as HTML
- **Validation**: Built-in RAML validation with error reporting
- **Auto-Fix**: AI-powered error correction for invalid RAML

## Prerequisites

- Node.js 18+ and npm
- Ollama (for default Qwen2.5 model) OR OpenAI API key

## Setup

### 1. Install Ollama (Recommended)

Download and install Ollama from [https://ollama.ai](https://ollama.ai)

Pull the Qwen2.5 model:
```bash
ollama pull qwen2.5
```

Start Ollama (it should run automatically, but if not):
```bash
ollama serve
```

### 2. Install Dependencies

From the project root:
```bash
npm run install:all
```

This installs dependencies for both the server and client.

### 3. Configure Environment

Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Edit `.env` if needed:
- `USE_OLLAMA=true` - Use Ollama (default) or set to `false` for OpenAI
- `OLLAMA_URL=http://127.0.0.1:11434` - Ollama server URL
- `MODEL_NAME=qwen2.5` - Model name for Ollama
- `OPENAI_API_KEY=` - Your OpenAI API key (if using OpenAI fallback)
- `PORT=3001` - Server port

## Running the Application

### Option 1: Run Separately (Recommended for Development)

**Terminal 1 - Start the server:**
```bash
npm run dev:server
# or
npm start
```

**Terminal 2 - Start the client:**
```bash
npm run dev:client
```

The server will run on `http://localhost:3001` and the client on `http://localhost:3000`.

### Option 2: Use Process Manager

You can use a process manager like `concurrently` or `pm2` to run both together. Add to root `package.json`:

```json
"dev": "concurrently \"npm run dev:server\" \"npm run dev:client\""
```

Then run:
```bash
npm run dev
```

## Usage

1. **Open the application** in your browser at `http://localhost:3000`

2. **Define your schema**:
   - Click "Add Table" to create a new table
   - Enter a table name
   - Click "Add Field" to add fields to the table
   - Select field types from the dropdown (varchar, text, integer, bigint, decimal, boolean, timestamp, date, float)

3. **Generate RAML**:
   - Click "Generate RAML" button
   - The system will:
     - Extract entity map from your schema using AI
     - Generate RAML specification
     - Validate the RAML
     - Attempt corrections if validation fails
     - Display the result in the RAML editor and HTML preview

4. **Validate and Fix**:
   - Click "Validate" to check the current RAML
   - If errors are found, click "Fix Errors" to attempt automatic correction
   - Errors will be displayed in the errors panel at the bottom

5. **Download**:
   - Click "Download RAML" to save the generated RAML file

## Example Schema

Here's an example schema you can create in the UI:

**Users Table:**
- id (integer)
- name (varchar)
- email (varchar)
- created_at (timestamp)

**Posts Table:**
- id (integer)
- title (varchar)
- content (text)
- user_id (integer)
- created_at (timestamp)

This will generate a RAML specification with:
- Type definitions for User and Post
- RESTful endpoints for CRUD operations
- Request/response schemas

## Project Structure

```
raml-generator-cursor/
├── package.json              # Root package.json
├── .env.example              # Environment variables template
├── .gitignore
├── README.md
├── server/
│   ├── index.js              # Express server with /generate, /validate, /fix endpoints
│   ├── modelClient.js        # Ollama/OpenAI client abstraction
│   └── ramlFormatter.js      # RAML generation and HTML conversion
└── client/
    ├── package.json
    ├── vite.config.js        # Vite configuration with proxy
    ├── index.html
    └── src/
        ├── main.jsx          # React entry point
        ├── App.jsx           # Main app component
        ├── styles.css        # Global styles
        └── components/
            ├── SchemaEditor.jsx   # Table/field editor UI
            ├── RamlEditor.jsx     # Monaco editor for RAML
            └── HtmlPreview.jsx    # HTML preview iframe
```

## API Endpoints

### POST /generate
Generate RAML from schema data.

**Request:**
```json
{
  "uiData": {
    "tables": [
      {
        "name": "User",
        "fields": [
          { "name": "id", "type": "integer" },
          { "name": "name", "type": "varchar" }
        ]
      }
    ],
    "relations": []
  },
  "maxRetries": 3
}
```

**Response:**
```json
{
  "success": true,
  "raml": "#%RAML 1.0\n...",
  "html": "<!DOCTYPE html>..."
}
```

### POST /validate
Validate RAML content.

**Request:**
```json
{
  "raml": "#%RAML 1.0\n..."
}
```

**Response:**
```json
{
  "valid": true,
  "errors": []
}
```

### POST /fix
Attempt to fix RAML errors using AI.

**Request:**
```json
{
  "raml": "#%RAML 1.0\n...",
  "errors": [...],
  "maxRetries": 3
}
```

**Response:**
```json
{
  "success": true,
  "raml": "#%RAML 1.0\n...",
  "errors": []
}
```

## Troubleshooting

### Ollama Connection Issues

If you see "Cannot connect to Ollama" errors:
1. Ensure Ollama is running: `ollama serve`
2. Check that the model is pulled: `ollama list`
3. Verify the URL in `.env` matches your Ollama instance
4. Set `USE_OLLAMA=false` and provide `OPENAI_API_KEY` to use OpenAI instead

### Port Already in Use

If port 3001 or 3000 is already in use:
- Change `PORT` in `.env` for the server
- Change `port` in `client/vite.config.js` for the client

### Model Response Issues

If the model returns invalid JSON or RAML:
- The system will attempt retries automatically
- Check the console logs for detailed error messages
- Try reducing the schema complexity or splitting into smaller tables

## Development Notes

- The server uses `raml-1-parser` for validation
- Temperature is set to 0.0 for deterministic generation
- The system uses a 2-step approach: extract entity map, then format to RAML
- Error correction loops up to `maxRetries` times (default: 3)

## License

MIT

