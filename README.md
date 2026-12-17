<div align="center">

<img src="assets/icons/icon-512.png" alt="FRETLINE logo" width="160" />

# FRETLINE

**5-lane rhythm game. In your browser. Built for precision.**

[![Play Live](https://img.shields.io/badge/Play_Live-guitar--magestic.web.app-7c5cff?style=for-the-badge&logo=firebase&logoColor=white)](https://guitar-magestic.web.app)
[![Platform](https://img.shields.io/badge/Platform-Web_%2F_PWA-1f2937?style=for-the-badge&logo=googlechrome&logoColor=white)](https://guitar-magestic.web.app)
[![Languages](https://img.shields.io/badge/Languages-EN_%7C_ES_%7C_PT-0f766e?style=for-the-badge)](#)
[![Built With](https://img.shields.io/badge/Built_With-JS_%2F_Canvas_%2F_Web_Audio-f59e0b?style=for-the-badge&logo=javascript&logoColor=111827)](#tech-stack)

<br />

**[Play Now →](https://guitar-magestic.web.app)**

</div>

---

## What is FRETLINE?

**FRETLINE** is a browser-based 5-lane rhythm game inspired by classic guitar rhythm gameplay. It runs entirely on the web with no install required: load a chart, hit the notes on time, build streaks, and chase Full Combos.

Play instantly online, search community charts through Chorus Encore, load your own local songs, compete in online rooms, and keep your progress with optional Firebase-backed accounts.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎯 Precision Engine</h3>
      <p>A timing-focused highway built on HTML5 Canvas with configurable audio/video sync, hit windows, and responsive keyboard or gamepad input.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📚 Setlists & Discovery</h3>
      <p>Browse curated game, band, and genre catalogs, or find community charts through Chorus Encore search and advanced filters.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚔️ Online Multiplayer</h3>
      <p>Create or join public/private rooms, vote on songs, and play live matches powered by Firebase Realtime Database.</p>
    </td>
    <td width="50%" valign="top">
      <h3>👤 Profile & Custom Lists</h3>
      <p>Sign in to save settings, build filtered song lists, keep favorites, and track your best runs across difficulties.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🎛️ Full Customization</h3>
      <p>Remap controls, tune calibration, adjust gameplay/audio options, and switch between English, Spanish, and Portuguese.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📦 Local & PWA</h3>
      <p>Play local chart files directly in the browser, or install FRETLINE as a Progressive Web App for an app-like experience.</p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="assets/readme/image1.png" alt="FRETLINE home screen" width="900" />
  <p><em>Home screen with news, quick access, and the main play flow.</em></p>
</div>

---

## Gameplay & Results

FRETLINE's gameplay is built around a clean 5-lane highway, readable note patterns, sustains, streak feedback, and a results screen that makes every run feel earned.

<table>
  <tr>
    <td width="52%" valign="top">
      <img src="assets/readme/image16.png" alt="In-game standard match playing Slow Ride" width="100%" />
      <p align="center"><em>Standard gameplay — hit notes, hold sustains, and keep your streak alive.</em></p>
    </td>
    <td width="48%" valign="middle">
      <h3>Built for the run</h3>
      <ul>
        <li><strong>5-lane guitar gameplay</strong> with open notes and Star Power support.</li>
        <li><strong>Real-time feedback</strong> for hits, streaks, score, and rock meter.</li>
        <li><strong>Configurable timing</strong> with audio/video calibration and input offset controls.</li>
        <li><strong>Smooth browser performance</strong> using Canvas rendering and Web Audio playback.</li>
      </ul>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="48%" valign="middle">
      <h3>Results that matter</h3>
      <ul>
        <li><strong>Detailed post-song breakdown</strong> with score, accuracy, and hit tiers.</li>
        <li><strong>Full Combo tracking</strong> for perfect 100% runs.</li>
        <li><strong>Difficulty-aware performance</strong> across Easy, Medium, Hard, and Expert.</li>
        <li><strong>Leaderboard-ready scores</strong> when Firebase is configured and signed in.</li>
      </ul>
    </td>
    <td width="52%" valign="top">
      <img src="assets/readme/image15.png" alt="Full Combo results screen showing a perfect score" width="100%" />
      <p align="center"><em>Full Combo results screen — chase the clean run.</em></p>
    </td>
  </tr>
</table>

---

## Setlists & Song Discovery

Browse a large historical repertoire, jump into curated game setlists, explore bands and genres, or pull charts directly from the community.

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="assets/readme/image5.png" alt="Setlist showing Guitar Hero and Rock Band game list" width="100%" />
      <p align="center"><em>Game catalog across Guitar Hero & Rock Band eras.</em></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/readme/image2.png" alt="Setlist showing Guitar Hero III songs" width="100%" />
      <p align="center"><em>Drill into a game and pick a chart-ready track.</em></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/readme/image8.png" alt="Setlist showing genre browsing" width="100%" />
      <p align="center"><em>Browse by genre when you want a vibe, not a title.</em></p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/readme/image6.png" alt="Setlist showing the bands list" width="100%" />
      <p align="center"><em>Band browsing for artist-focused sessions.</em></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/readme/image7.png" alt="Buckethead band view with a song added to favorites" width="100%" />
      <p align="center"><em>Open a band profile and save favorites to your lists.</em></p>
    </td>
  </tr>
</table>

### Chorus Encore search + local charts

Find community charts online or load your own files. The search flow supports quick queries and advanced filters, while local mode accepts common chart/audio formats.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/readme/image3.png" alt="Chorus Encore search showing Runaway searched online" width="100%" />
      <p align="center"><em>Search Chorus Encore online and load a chart instantly.</em></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/readme/image4.png" alt="Chorus Encore search showing La Grange loaded locally" width="100%" />
      <p align="center"><em>Load local charts from your own files/folder.</em></p>
    </td>
  </tr>
</table>

> **Local format support:** `.chart` or `.mid` + audio (`.ogg`, `.opus`, `.mp3`, `.wav`). Optional `song.ini` metadata is supported. Extract ZIP packages before loading.

---

## Online Multiplayer & Battle Mode

Take FRETLINE online with room-based multiplayer. Create a room, share a code, vote on the next song, and compete in real time.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/readme/image9.png" alt="FRETLINE multiplayer lobby page for creating or joining a room" width="100%" />
      <p align="center"><em>Lobby — create/join public or private rooms (up to 6 players).</em></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/readme/image10.png" alt="FRETLINE multiplayer song voting screen" width="100%" />
      <p align="center"><em>Song voting — pick the next track together.</em></p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="48%" valign="middle">
      <h3>Built for live sessions</h3>
      <ul>
        <li><strong>Public & private rooms</strong> with shareable room codes.</li>
        <li><strong>Pack-based selection</strong> (mixes, games, bands, genres, and custom lists) with difficulty-aware filtering.</li>
        <li><strong>Real-time multiplayer flow</strong> for lobby, voting, and in-match play.</li>
        <li><strong>Battle mode</strong> available for 2-player head-to-head rooms.</li>
      </ul>
      <p><sub>Online rooms, accounts, and leaderboards require Firebase configuration.</sub></p>
    </td>
    <td width="52%" valign="top">
      <img src="assets/readme/image11.png" alt="In-game FRETLINE multiplayer match" width="100%" />
      <p align="center"><em>Live multiplayer match in action.</em></p>
    </td>
  </tr>
</table>

---

## Profile, Custom Lists & Scores

Build your own song collections and keep track of the runs that matter.

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="assets/readme/image17.png" alt="Creating a Michael Jackson song list with filters from profile" width="100%" />
      <p align="center"><em>Create filtered custom lists from Chorus searches.</em></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/readme/image18.png" alt="Viewing the Michael Jackson song list from profile" width="100%" />
      <p align="center"><em>Save and revisit your personal song lists.</em></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/readme/image19.png" alt="Viewing saved scores from profile" width="100%" />
      <p align="center"><em>Review your best scores and FCs by difficulty.</em></p>
    </td>
  </tr>
</table>

---

## Controls & Settings

Tune the game to your hands and your setup. FRETLINE includes remappable controls, audio/gameplay options, and a dedicated sync calibration flow.

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="assets/readme/image12.png" alt="Settings screen showing control customization options" width="100%" />
      <p align="center"><em>Control customization.</em></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/readme/image13.png" alt="Settings screen showing sound effects and sync options" width="100%" />
      <p align="center"><em>Sound, music, and sync options.</em></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/readme/image14.png" alt="Settings screen showing gameplay options" width="100%" />
      <p align="center"><em>Gameplay and visual preferences.</em></p>
    </td>
  </tr>
</table>

### Default keybinds

| Action | Default key | Notes |
|---|---|---|
| Lane 1 (Green) | `A` | Frets 1–5 are fully remappable |
| Lane 2 (Red) | `S` |  |
| Lane 3 (Yellow) | `J` |  |
| Lane 4 (Blue) | `K` |  |
| Lane 5 (Orange) | `L` |  |
| Open note | `Q` | Used when open notes are enabled / charted |
| Star Power / Battle power | `Space` | Activates Star Power; sends Battle attack in Battle mode |
| Pause | `P` | Reserved |
| Restart | `R` | Reserved during a run |

> Controls can be rebound in **Settings → Controls**. Gamepad/guitar controller mappings are also supported.

---

## Quick Start

### Play online

The fastest way to play:

**[https://guitar-magestic.web.app](https://guitar-magestic.web.app)**

### Run locally

```bash
git clone https://github.com/ezepalleros/fretline-project.git
cd fretline-project

# Serve the folder with any static server
python -m http.server 8000
# or
npx serve .
```

Then open `http://localhost:8000`.

> **Firebase note:** Single-player gameplay and local chart loading work without `js/firebase-config.js`.  
> Online accounts, leaderboards, custom cloud-synced lists, and multiplayer are disabled until you create `js/firebase-config.js` from `js/firebase-config.example.js`.

<details>
<summary><strong>Optional: enable Firebase features</strong></summary>

1. Copy the example config:
   - `js/firebase-config.example.js` → `js/firebase-config.js`
2. Fill in your Firebase web app values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, `measurementId`, `databaseURL`).
3. Serve the project over `http://localhost` (recommended) or HTTPS.

The real `js/firebase-config.js` is intentionally ignored by Git.

</details>

---

## Project Structure & Tech Stack

### Tech stack

| Layer | Details |
|---|---|
| Frontend | HTML5, CSS, vanilla JavaScript (no build step) |
| Rendering | HTML5 Canvas highway/render loop |
| Audio | Web Audio API (music, stems/mix, SFX, calibration) |
| Charts | `.chart` / `.mid` parsing, `song.ini` metadata, local files & Chorus Encore downloads |
| Backend (optional) | Firebase Realtime Database + Firebase Auth for accounts, leaderboards, multiplayer |
| PWA | `manifest.webmanifest` + `sw.js` service worker |
| i18n | Built-in English, Spanish, Portuguese (`js/lang/`) |

### Repository layout

```text
.
├── index.html                  # App shell and UI screens
├── manifest.webmanifest        # PWA manifest
├── sw.js                       # Service worker
├── favicon.ico
├── css/                        # UI, gameplay, dialogs, multiplayer, theme styles
├── js/                         # Game logic, parsers, audio, UI, multiplayer, catalogs
│   ├── core.js                 # Shared state/constants
│   ├── controls.js             # Input/render bindings helpers
│   ├── song-loader.js          # Local/remote song loading
│   ├── chorus.js               # Chorus Encore integration
│   ├── multiplayer.js          # Online rooms/game flow
│   ├── firebase-config.example.js
│   └── lang/                   # en/es/pt translations
├── assets/                     # Icons, covers, fonts, readme images
└── sound/                      # Sound effects
```

---

## Credits, Privacy & Disclaimer

### Credits & attributions

- **[Chorus Encore](https://www.enchor.us/)** — community chart search/index used for song discovery and downloads.
- **[LaunchBox Games Database](https://gamesdb.launchbox-app.com/)** — game box art / cover imagery used in catalog visuals.
- **[Freesound](https://freesound.org/)** — sound effects (see in-app Credits for individual attributions/licenses).
- **[OpenMoji](https://openmoji.org/)** — emoji/icon artwork (CC BY-SA 4.0).
- **[Rajdhani](https://fonts.google.com/specimen/Rajdhani)** — UI font (SIL Open Font License; see `assets/fonts/OFL.txt`).
- Additional vendored browser libraries are included under `js/vendor/` (e.g., Joypad).

### Privacy / local behavior

- Loaded songs, charts, and audio stay in memory during the session.
- Local preferences (settings/language/theme) are stored in browser cookies when available.
- Firebase is optional and only used for the features that need it (accounts, scores/leaderboards, multiplayer).

### Disclaimer

FRETLINE is an independent, non-commercial fan project. It is **not affiliated with, endorsed, sponsored, or approved by** Activision Publishing, Inc., Microsoft, RedOctane, Neversoft, Vicarious Visions, Harmonix Music Systems, Inc., Epic Games, Inc., or MTV Games. *Guitar Hero*, *Band Hero*, *Rock Band*, and all related titles, logos, and artwork are trademarks of their respective owners.

---

<div align="center">

**[Play Live](https://guitar-magestic.web.app)** · **[Source Code](https://github.com/ezepalleros/fretline-project)** · **[Report an Issue](https://github.com/ezepalleros/fretline-project/issues)**

Made with passion for rhythm games.

</div>
