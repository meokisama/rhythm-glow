# GNT Rhythm Glow

A real-time audio visualizer desktop app (Electron) that analyzes a sound's frequency spectrum, converts it into **RGB** color values, and sends them over the network to an **RCU** controller to drive light strips that pulse along with the music.

Audio can come from a **microphone** or a loaded **audio file**. The frequency spectrum is split into three bands, each mapped directly to a color channel:

| Frequency band | Color channel | RCU group |
| --- | --- | --- |
| Bass / low | 🔴 Red | 23 |
| Mid | 🟢 Green | 24 |
| Treble / high | 🔵 Blue | 25 |

## Features

- **Two audio sources**: capture live from the microphone or play an audio file (`audio/*`).
- **Visualization**: *Frequency Bars* mode (gradient-colored spectrum bars) and *Waveform* mode.
- **RGB extraction**: averages the energy of three frequency bands (bass/mid/treble) into R/G/B (0–255), with a live color preview and hex code.
- **Light control via RCU**: sends UDP commands to the controller to set the state of each color group.
- **Command throttling**: only sends when the color changes beyond a threshold (`changeThreshold = 5`) and rate-limits to ~20 updates per second.

## How it works

```
Microphone / Audio file
      │
      ▼
Web Audio API (AnalyserNode, FFT 1024)
      │
      ├──► Canvas visualizer (bars / waveform)
      │
      ▼
Split spectrum into 3 bands → average → R, G, B
      │
      ▼  window.electronAPI.setMultipleGroupStates([[23,r],[24,g],[25,b]])
IPC (preload → main process)
      │
      ▼  UDP packet (with CRC checksum)
RCU controller (192.168.2.7:1234)
```

### RCU protocol

Commands are packed in [`src/services/controller.js`](src/services/controller.js) and sent over UDP:

- 4-byte ID address (little-endian).
- 2-byte length, 2-byte command (`cmd1=10`, `cmd2=62` for setting group state).
- Payload of `[group, value]` pairs.
- 2-byte CRC (sum of all bytes, lower 16 bits).

## Tech stack

- [Electron](https://www.electronjs.org/) + [Electron Forge](https://www.electronforge.io/) (Vite plugin)
- [React 19](https://react.dev/) + [Vite](https://vitejs.dev/)
- [Tailwind CSS 4](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/) (Radix, lucide-react, sonner)
- Web Audio API, Canvas 2D
- Node.js `dgram` (UDP)

## Requirements

- Node.js (LTS recommended) and [Yarn](https://yarnpkg.com/)
- An RCU controller reachable on the LAN (defaults to `192.168.2.7:1234`)

## Getting started

```bash
# Install dependencies
yarn install

# Run in development mode (DevTools open)
yarn start
```

## Packaging & publishing

```bash
# Package the app (no installer)
yarn package

# Create an installer for the current platform
yarn make

# Publish
yarn publish
```

Maker configuration (Squirrel for Windows, ZIP for macOS, deb/rpm for Linux) lives in [`forge.config.js`](forge.config.js).

## Configuration

The RCU controller address and port are set in [`src/main.js`](src/main.js):

```js
rcu = new RCUController("192.168.2.7", 1234);
```

Color groups and the send threshold/rate can be tuned in [`src/components/visualizer.jsx`](src/components/visualizer.jsx):

```js
const FFT_SIZE = 1024;        // FFT size
const SMOOTH_RATE = 0.1;      // smoothingTimeConstant
const changeThreshold = 5;    // minimum RGB change before sending
const minSendInterval = 50;   // minimum gap between commands (ms)
```

## Project structure

```
src/
├── main.js                 # Electron main process: window, IPC handlers, RCU init
├── preload.js              # Secure bridge exposing window.electronAPI
├── renderer.js             # Renderer entry point
├── app.jsx                 # Root React component
├── components/
│   ├── visualizer.jsx      # Audio analysis, visualizer drawing, RGB compute & send
│   └── ui/                 # shadcn/ui components (button, input, sonner)
├── services/
│   └── controller.js       # RCUController: builds & sends UDP packets
└── lib/utils.js            # Utilities (cn)
```

## License

MIT
