# PLCLab 3D: Ladder Logic Simulator

An interactive, offline-ready **3D Industrial PLC Ladder Logic Simulator** built with React 19, TypeScript, Vite, Tailwind CSS 4, Three.js, and Capacitor (Android). Designed for engineering students, automation technicians, and educators to program, debug, and test deterministic 40 Hz PLC logic against realistic 3D factory equipment.

## Features

- **Deterministic 40 Hz (25 ms) PLC Scan Engine** (`src/engine/PLCScanEngine.ts`):
  - **Contacts / Conditions**: `NO`, `NC`, `P_TRIG` (rising edge), `N_TRIG` (falling edge), `CMP` (numeric compare).
  - **Coils & Control**: `OTE`, `SET`, `RESET`, `RES`.
  - **Timers**: `TON` (On-Delay), `TOF` (Off-Delay), `TP` (Pulse), `RTO` (Retentive On-Delay).
  - **Counters**: `CTU` (Count Up), `CTD` (Count Down).
  - **Analog / Process / Math**: `MOVE`, `MATH` (`ADD`, `SUB`, `MUL`, `DIV`), `SCALE`, `LIMIT`, `PID` (with anti-windup).
  - **Addressing**: Digital `I0.0–I0.7`, `Q0.0–Q0.7`, Memory `M0.0–M0.15`, Timers `T0–T7`, Counters `C0–C7`, Analog `IW0–IW3`, `QW0–QW1`, Data Registers `D0–D15`.
- **Single-Step Scan & Live Debugging**:
  - **1-STEP** mode runs exactly one deterministic scan cycle while paused so learners can trace `P_TRIG`, `N_TRIG`, counters, and scan order frame by frame.
  - **Rung Bypass (Mute)**, **Duplicate**, **Move Up / Down** with 50-step Undo/Redo.
  - **Double-Coil Warning** (`src/engine/ladderDiagnostics.ts`) highlights duplicate `OTE` or mixed `OTE`+`SET`/`RESET` writes on the same address.
  - **Tag Cross-Reference** (`src/components/CrossRefDialog.tsx`) lists every `READ`/`WRITE` occurrence with one-click jump & highlight.
- **5 Interactive 3D Factory Scenes**: Conveyor, Tank & Pump, Motorized Gate, Traffic Intersection, and PLC Cabinet.
- **7 Pre-Built Demos & 9 Challenge Missions**: Includes Seal-In Latch, Counter/Pusher, Traffic Sequencer, Tank Hysteresis, Safe Gate, Metal Sorter, PID Tank Hold (65%), Smart Traffic Sequencer, and Fault Diagnostics Lab.
- **Industrial Fault Injection Lab**: 6 realistic field faults (wire break, shorted/dirty lens, welded E-Stop, jammed pusher, pump cavitation, misaligned sensor).
- **Multi-Format Export & Lab Reports**:
  - Arduino C++ (`.ino`) sketch export
  - IEC 61131-3 Structured Text (`.st`) export
  - Printable Ladder Diagram & I/O Tag Table (Print/PDF & PNG download)
  - Project JSON backup (`.plclab.json`) & URL `#p=` sharing
- **Hardware Bridges**:
  - USB Web Serial (`src/engine/WebSerialBridge.ts`) at 115200 baud
  - ESP32 Wi-Fi WebSocket bridge (`src/engine/WebSocketHardwareBridge.ts`) for desktop & Android
- **Bilingual UI (EN / हिंदी)**: Toggle seamlessly in the top header with `localStorage` persistence.
- **Offline PWA**: Service worker (`public/sw.js`) caches the app shell for offline lab use.

## Architecture Map

```
src/
├── App.tsx                           # Main workbench, 40Hz scan loop, history, persistence
├── main.tsx                          # Entry point & production SW registration
├── i18n/
│   └── translations.ts               # EN / HI translation dictionaries
├── engine/
│   ├── PLCScanEngine.ts              # Deterministic scan engine & stepOnce()
│   ├── ladderDiagnostics.ts          # Double-coil detection & tag cross-reference
│   ├── missionProgress.ts            # Mission attempts, 1-3 star grading & hidden faults
│   ├── missionRules.ts               # Behaviour-based pass rule for each mission
│   ├── crateSequence.ts              # Unpredictable metal/cardboard crate order
│   ├── ArduinoCodeExporter.ts        # Ladder -> Arduino C++ (.ino)
│   ├── StructuredTextExporter.ts     # Ladder -> IEC 61131-3 ST (.st)
│   ├── ProjectShare.ts               # #p= URL hash & JSON import/export
│   ├── WebSerialBridge.ts            # USB Web Serial bridge
│   ├── WebSocketHardwareBridge.ts    # Wi-Fi WebSocket ESP32 bridge
│   ├── PLCAudioSynth.ts              # Web Audio industrial sound effects
│   └── HapticsBridge.ts              # Capacitor haptic feedback
├── data/
│   └── PLCProjects.ts                # 7 demos & 9 challenge missions
├── three/
│   ├── FactoryScenes3D.ts            # 5 Three.js interactive factory scenes
│   └── realism.ts                    # Procedural material textures & scene surroundings
├── components/
│   ├── LadderEditor.tsx              # Rung editor, bypass/reorder/duplicate, inspector
│   ├── WorkbenchHUD.tsx              # Top bar, Fault Lab, Quick I/O, export dialogs
│   ├── CrossRefDialog.tsx            # Tag cross-reference modal
│   ├── DiagramPrintView.tsx          # Print/PDF/PNG schematic exporter
│   ├── LogicAnalyzer.tsx             # 40Hz waveform timing scope
│   ├── IOWatchTable.tsx              # Live I/O & register watch table
│   └── ErrorBoundary.tsx             # Scoped React error boundary
└── __tests__/                        # Vitest unit tests
```

## Development & Build Commands

```bash
# Install dependencies
npm install

# Run unit tests
npm test

# Start local dev server
npm run dev

# Type-check & production build
npm run build

# Preview production build
npm run preview
```

## Capacitor Android Build

```bash
npm run build
npm run cap:sync
npx cap open android
```

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Z` / `Cmd+Z` | Undo ladder edit (up to 50 steps) |
| `Ctrl+Y` / `Cmd+Shift+Z` | Redo ladder edit |
| `ArrowLeft` / `ArrowRight` | Resize desktop split divider (when focused) |
