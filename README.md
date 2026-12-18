<div align="center">

<img src="assets/readme/banner.png" alt="FRETLINE — Chase the Beat" width="890">

# FRETLINE

**A five-fret rhythm game you can play right in your browser.**

Discover community charts, chase full combos and compete with friends online.

[**Play FRETLINE**](https://guitar-magestic.web.app) · [Source on GitHub](https://github.com/ezepalleros/fretline-project) · [Report an issue](https://github.com/ezepalleros/fretline-project/issues)

**EN** · **ES** · **PT** &nbsp; | &nbsp; HTML · CSS · JavaScript · Web Audio · Firebase

</div>

## Play

Match five colored frets to the incoming notes, hit chords and sustains, build a multiplier, and activate Star Power. Pick a difficulty from the available guitar tracks and play with a keyboard, gamepad or compatible guitar controller.

![Midnight Circuit on Hard with 50 consecutive hits, perfect timing feedback and a maximum multiplier](assets/readme/gameplay-local-demo.png)

A local demonstration chart captured during a 50-note streak.

<details>
<summary><strong>Star Power in action</strong></summary>

<br>

![Star Power active on the same demonstration chart with an eight-times multiplier](assets/readme/gameplay-local-demo-star-power.png)

</details>

### Quick start

1. Open [FRETLINE](https://guitar-magestic.web.app) in your browser.
2. Search for a song on Chorus Encore, pick a chart from **Setlist**, or load your own song files.
3. Select an available guitar difficulty (Easy, Medium, Hard or Expert).
4. Press **Play** and hit the corresponding fret keys as notes reach the hit line.

You can play solo as a guest. Sign in to save additional song lists, sync supported preferences and track your registered scores.

## Find your next song

Search [Chorus Encore](https://www.enchor.us/) by song, artist or charter. Browse results, load a chart on demand, select an available difficulty and check its leaderboard.

![Chorus Encore search for Runaway, with chart information and difficulty selection expanded](assets/readme/chorus-search.png)

Import your own compatible charts using **Files** or **Folder** on the home screen. A local song needs:

- A notes file in `.chart` or `.mid` format.
- Audio in a supported browser-decodable format, such as OGG, Opus, MP3 or WAV.
- Optional `song.ini` metadata and album artwork.

Compatible Chorus Encore packages use the `.sng` format. Packaged audio can include multiple instrument stems, and the available audio mix depends on the downloaded files.

<details>
<summary><strong>Home screen and local song setup</strong></summary>

<br>

**Home and search**

![FRETLINE home screen with navigation, release notes and song search](assets/readme/home-lobby.png)

*Release-panel preview using local change notes and their file dates.*

**Local song loaded**

![La Grange ready to play with four guitar difficulties and the full-mix audio information](assets/readme/local-song-difficulty.png)

</details>

## Explore the Setlist

Browse repertories organized by game, band, album and genre. The curated game shelf includes Guitar Hero, Band Hero and Rock Band catalogs. Chapter, stage and DLC filters depend on the selected game.

![Game shelf featuring Guitar Hero and Rock Band box art](assets/readme/setlist-games.png)

<details>
<summary><strong>Explore the game, band, album and genre views</strong></summary>

<br>

**Game repertoire**

![Guitar Hero III repertoire with career and DLC filters and the first song cards](assets/readme/setlist-guitar-hero-iii.png)

**Band directory**

![Band directory with search, alphabetical filters and song counts](assets/readme/setlist-bands.png)

**Albums and favorites**

![Buckethead repertoire filtered by album with the Add to list menu open](assets/readme/setlist-band-albums.png)

**Genres and subgenres**

![Genre browser with rock subgenres and matching song charts](assets/readme/setlist-genres.png)

</details>

## Multiplayer

Create a public or private room, choose song packs and a difficulty, or join a friend's room with its code. Normal mode supports up to six players across three songs. Everyone votes on the next chart, the game prepares the audio, and scores accumulate over the rounds.

**Battle mode** adds a two-player competition with attacks and effects.

![Multiplayer lobby with join-by-code and room creation options](assets/readme/multiplayer-lobby.png)

<details>
<summary><strong>Song voting and an online run</strong></summary>

<br>

**Song voting**

![Four song candidates and the skip option in a multiplayer voting round](assets/readme/multiplayer-voting.png)

**Online gameplay**

![Midnight Circuit in a two-player demonstration room with a 51-note streak and live round scores](assets/readme/gameplay-multiplayer.png)

*Local multiplayer UI demonstration using simulated room data and a recorded gameplay combo.*

</details>

## Full combos, scores and profiles

Review your score, accuracy, max combo, timing feedback and star rating after a run. Chorus charts have online leaderboards grouped by chart and difficulty, and publishing a score is voluntary. Locally imported songs have browser-local rankings.

![Full combo results with 100 percent accuracy, max combo, five stars and timing feedback](assets/readme/results-full-combo.png)

Registered accounts support a player profile, best-score history and custom song lists. Build a list from Chorus Encore filters or add songs individually from chart cards. Saved lists can also be used as multiplayer packs.

<details>
<summary><strong>Profile scores and personal song lists</strong></summary>

<br>

**Best runs**

![Demo Player profile with example best runs, score, accuracy, rank and sorting controls](assets/readme/profile-scores.png)

*Example profile and fictional score history for documentation.*

**Create a song list**

![Song list creation with artist, album, genre, year and charter filters](assets/readme/profile-create-list.png)

**Manage saved songs**

![Saved song list containing Michael Jackson charts with controls to find or remove songs](assets/readme/profile-saved-lists.png)

</details>

## Controls and customization

### Default keyboard layout

| Action | Key |
| --- | --- |
| 🟢 Green fret | <kbd>A</kbd> |
| 🔴 Red fret | <kbd>S</kbd> |
| 🟡 Yellow fret | <kbd>J</kbd> |
| 🔵 Blue fret | <kbd>K</kbd> |
| 🟠 Orange fret | <kbd>L</kbd> |
| Open note (when enabled) | <kbd>Q</kbd> |
| Star Power | <kbd>Space</kbd> |
| Pause | <kbd>P</kbd> |
| Restart (solo play) | <kbd>R</kbd> |

Open **Settings** to remap your frets and supported controller buttons, adjust the music and effects volumes, and calibrate sound, screen and input timing independently.

Gameplay options include No Fail, open notes, flexible chords, note streaks, hit feedback, and its display position. Solo runs using No Fail are excluded from score publishing.

<details>
<summary><strong>Settings screenshots</strong></summary>

<br>

**Keyboard and controller mapping**

The screenshot shows the default keyboard layout. Legacy fret labels were translated into English for this capture.

<p align="center">
  <img src="assets/readme/settings-controls.png" alt="Settings panel showing default keyboard and gamepad mappings" width="660">
</p>

**Audio and timing calibration**

<p align="center">
  <img src="assets/readme/settings-audio-sync.png" alt="Music and effects volumes, Star Power audio effect and separate sound, screen and input calibration controls" width="660">
</p>

**Gameplay preferences**

<p align="center">
  <img src="assets/readme/settings-gameplay.png" alt="No Fail, open notes, flexible chords, note streaks and hit feedback settings" width="660">
</p>

</details>

## Run locally

FRETLINE is a static web application built with HTML, CSS and vanilla JavaScript. There is no framework, bundler or build step.

Clone the source and serve its root directory:

```bash
git clone https://github.com/ezepalleros/fretline-project.git
cd fretline-project
python -m http.server 8000
```

Open [http://localhost:8000/](http://localhost:8000/) in Chrome or Firefox.

You can also open `index.html` directly for local gameplay. A local HTTP server is recommended for browser cookies, Web Crypto and Firebase features. Keep the `css/`, `js/`, `assets/` and `sound/` directories together.

### Firebase configuration

Online rooms, public rankings and registered accounts use Firebase Authentication and Realtime Database. Local gameplay can run independently of these services.

To connect your own Firebase project:

1. Create a project and a Realtime Database.
2. Enable the Anonymous, Email/Password and Google providers in Firebase Authentication as needed.
3. Add your development and deployment domains to the authorized domains list where required.
4. Publish the rules from [`firebase/database.rules.json`](firebase/database.rules.json).
5. Configure the public web API key and the exact Realtime Database URL in `js/firebase-config.js`. Use `js/firebase-config.example.js` as a starting point if provided by your checkout, or use this template:

   ```js
   const FRETLINE_FIREBASE = {
     apiKey: 'YOUR_FIREBASE_WEB_API_KEY',
     databaseURL: 'YOUR_REALTIME_DATABASE_URL'
   };
   ```

The browser configuration uses public Firebase web identifiers. Keep Admin SDK credentials and service account keys private.

To deploy Hosting and the database rules to your configured Firebase project with the Firebase CLI:

```bash
firebase deploy --only hosting,database --project YOUR_PROJECT_ID
```

### Project structure

```text
fretline-project/
├── index.html         Game screens and ordered script loading
├── css/               Layout, gameplay UI, dialogs and themes
├── js/                Gameplay, chart parsers, audio, catalogs and online features
│   └── lang/          English, Spanish and Portuguese translations
├── assets/            Artwork, icons, fonts and README screenshots
├── sound/             Sound effects
├── firebase/          Realtime Database rules
├── tools/             Standalone Node.js self-tests
└── herramientas/      Catalog research and development utilities
```

JavaScript files run as ordered classic scripts and share dependencies through the global scope. Preserve their loading order when developing. Catalog research tools under `herramientas/` are excluded from Firebase Hosting.

## Storage and online features

- Song charts, audio and downloaded packages live in memory during the session and are cleared when the page closes.
- Settings are saved in cookies when supported by the browser. Registered accounts can sync supported preferences and save lists.
- Each Chorus chart has its own leaderboard identity. Different chart versions can therefore have separate rankings.
- Scores are calculated in the browser. Online rankings are intended for casual play, with limited protection against tampered client-side scores.
- Catalog matches and community metadata can contain errors. A title and artist match alone cannot guarantee the accuracy or provenance of a chart.

## Credits

Developed by **ElequiWeb**.

- [Chorus Encore](https://www.enchor.us/) and its community charters — song charts, setlists and metadata.
- [LaunchBox Games Database](https://gamesdb.launchbox-app.com/) — game box art and cover imagery.
- [OpenMoji](https://openmoji.org/) — emoji and icon assets, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Rajdhani — Indian Type Foundry, licensed under the [SIL Open Font License 1.1](assets/fonts/OFL.txt).

<details>
<summary><strong>Sound effect attributions</strong></summary>

<br>

All four recordings below are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Some recordings have been trimmed, edited or converted to MP3 for the game.

| Recording | Creator |
| --- | --- |
| [Distortion Guitar Power Chord E.wav](https://freesound.org/s/533847/) | tosha73 |
| [boo 01.wav](https://freesound.org/s/336997/) | tim.kahn |
| [Concert Applause 1](https://freesound.org/s/166434/) | ultradust |
| [Power Down.wav](https://freesound.org/s/529558/) | DrMrSir |

</details>

FRETLINE is an independent, non-commercial fan project and is not affiliated with, endorsed, sponsored, or approved by Activision Publishing, Inc., Microsoft, RedOctane, Neversoft, Vicarious Visions, Harmonix Music Systems, Inc., Epic Games, Inc., or MTV Games.

Guitar Hero®, Band Hero®, Rock Band®, and all related titles, logos, and artwork are trademarks of their respective owners.

---

<div align="center">

[**Play FRETLINE**](https://guitar-magestic.web.app) · [GitHub](https://github.com/ezepalleros/fretline-project)

</div>
