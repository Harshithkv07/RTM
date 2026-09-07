# Ride the Markets — Project Context

## What this is
A 2D bike-riding game where terrain is generated from stock market data.
Players ride historical crashes, live daily charts, or upload their own graphs.

## Tech stack
- Phaser 3.80+ with Matter.js physics
- TypeScript strict mode
- Vite for dev/build
- No global state libraries — Phaser scenes hold state
- Assets in `/public/assets`
- Game code in `/src`

## Structure
- `/src/scenes` — Phaser scenes (Boot, Menu, Play, Results)
- `/src/systems` — Terrain gen, physics, camera, input
- `/src/data` — Preset stock data (JSON)
- `/src/ui` — HUD, menus (DOM overlays over canvas)
- `/src/lib` — Utilities, math, curve fitting

## Coding rules
- Types over `any` — always
- Every system exports a single class with clear inputs/outputs
- No magic numbers — tunable values live in `/src/config/tuning.ts`
- Physics tuning values are sacred — never change without asking the user
- Prefer composition over inheritance
- Tests only for pure functions (terrain gen, curve fitting)

## Current phase
[Update this each phase — Claude Code checks it]
Phase: 1 — Foundation & Scaffolding
