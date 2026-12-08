# Cognoscenti Study Hub

Static learning project bringing the Cognoscenti study prototypes into one launch point. Course content and each workspace's study interactions remain available in `apps/`.

## Included learning features

- Subject and lesson progression, including focused lesson parts
- Searchable long-form course guides and a multi-subject library
- Active-recall flashcards and interactive teacher coaching
- Practice flows, score history, and browser-saved progress
- Responsive neo-brutalist UI with light and dark themes
- Cog5 entry flow with Cog1-inspired sign-in and subject index

## Run locally

Serve this folder over HTTP, then open `http://localhost:8000`:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000` in your browser. Direct `file://` opening is not recommended; browsers may restrict local storage or embedded assets.

## Publish

This is a static site. Push the repository to a Git host, then configure its static hosting to publish the repository root. No build step or package installation required.

## Data and privacy

The learning workspaces store preferences and progress in browser local storage. No server or account service is configured.

## Project layout

```text
index.html                 Study Hub launcher
apps/                      Preserved learning workspaces and Cog5 integration
models/                    Companion SVG artwork
assets/                    Supplied classroom character scene
```
