<div align="center">

<a href="https://guitar-magestic.web.app">
  <img src="assets/readme/banner.png" alt="FRETLINE — Chase the Beat" width="890">
</a>

# Five frets. Endless music.

**A free, browser-based guitar rhythm game built for music discovery, friendly competition, and the thrill of a full combo.**

Inspired by the golden age of Guitar Hero and Rock Band, FRETLINE brings the five-lane rhythm experience to your keyboard or compatible guitar controller.

<a href="https://guitar-magestic.web.app">
  <img src="assets/readme/play-now.png" width="225" alt="Play FRETLINE now">
</a>

**Solo play · Online multiplayer · Battle mode**

English · Español · Português

[Play online](https://guitar-magestic.web.app) · [GitHub](https://github.com/ezepalleros/fretline-project) · [Feedback & issues](https://github.com/ezepalleros/fretline-project/issues)

</div>

---

## Get in the groove

Hit the notes, build your streak, and unleash Star Power. Every chord, sustain and perfectly timed press brings you closer to that elusive full combo. Choose from four guitar difficulties and make the highway your own.

![Midnight Circuit with a 50-note streak, perfect hit feedback and maximum multiplier](assets/readme/gameplay-local-demo.png)

<details>
<summary>See Star Power in action</summary>

<br>

![Star Power active at a 60-note streak with an eight-times multiplier](assets/readme/gameplay-local-demo-star-power.png)

</details>

## Find your next anthem

Revisit the soundtracks that shaped rhythm gaming, discover new artists, or dig into your favorite band's discography. FRETLINE combines curated Guitar Hero, Rock Band and Band Hero setlists with the vast community chart library of [Chorus Encore](https://www.enchor.us/).

![Game collection featuring Guitar Hero and Rock Band](assets/readme/setlist-games.png)

- Explore songs by game, artist, album or genre.
- Search community charts by song, artist or charter.
- Bring compatible local charts and audio, and build your own favorites and playlists.

<details>
<summary>Explore the song library</summary>

<br>

**Chorus Encore search**

![Runaway in Chorus Encore search, with chart details and available difficulties](assets/readme/chorus-search.png)

**Curated game setlists**

![Guitar Hero III repertoire with career and DLC filters](assets/readme/setlist-guitar-hero-iii.png)

**Artists and albums**

![Band directory with song counts and album filters](assets/readme/setlist-bands.png)

![Buckethead album browsing and the Add to list menu](assets/readme/setlist-band-albums.png)

**Genres**

![Genre browser with rock subgenres and matching songs](assets/readme/setlist-genres.png)

**Home and local songs**

![FRETLINE home screen with a local release-note preview and song search](assets/readme/home-lobby.png)

*Release-panel preview using local change notes and their file dates.*

![La Grange loaded with available guitar difficulties](assets/readme/local-song-difficulty.png)

</details>

## The stage is yours. Bring your friends.

Jump into a public or private room and share the repertoire. Up to **six players** vote on songs and compete across **three rounds**, with live scores and a final ranking.

Want a duel? **Battle mode** puts two players head-to-head with attacks and gameplay effects.

![Two-player multiplayer demonstration with a 51-note streak and live round scores](assets/readme/gameplay-multiplayer.png)

*Local multiplayer demonstration with simulated room data and an actual gameplay streak.*

<details>
<summary>Take a look inside the multiplayer lobby</summary>

<br>

![Public and private room options, game packs and difficulty selection](assets/readme/multiplayer-lobby.png)

![Multiplayer song voting with four candidates and a skip option](assets/readme/multiplayer-voting.png)

</details>

## Chase the perfect run

Every song is another chance to beat your best. Review your precision, stars, longest combo and timing after each performance. Publish eligible scores to online chart leaderboards, or sign in to build your personal profile and song collections.

![Full combo results with 100 percent accuracy and five stars](assets/readme/results-full-combo.png)

<details>
<summary>Profiles, personal records and playlists</summary>

<br>

![Demo profile with best runs, accuracy, score and rank](assets/readme/profile-scores.png)

*Example profile and fictional score history for documentation.*

![Create a custom song list with Chorus Encore filters](assets/readme/profile-create-list.png)

![Manage a saved song list](assets/readme/profile-saved-lists.png)

</details>

## Your game, your way

Play with five customizable keyboard frets, a gamepad, or a compatible guitar controller. Start on Easy, push yourself to Expert, and dial in your timing with independent audio, screen and input calibration.

**No Fail · Flexible chords · Open notes · Custom hit feedback · Light and dark themes**

<details>
<summary>Default controls and settings gallery</summary>

<br>

| Green | Red | Yellow | Blue | Orange |
| --- | --- | --- | --- | --- |
| <kbd>A</kbd> | <kbd>S</kbd> | <kbd>J</kbd> | <kbd>K</kbd> | <kbd>L</kbd> |

**Open note** <kbd>Q</kbd> · **Star Power** <kbd>Space</kbd> · **Pause** <kbd>P</kbd> · **Restart (solo)** <kbd>R</kbd>

<p align="center">
  <img src="assets/readme/settings-controls.png" alt="Default keyboard and controller mappings" width="660">
</p>

*Legacy fret labels were translated into English for this capture.*

<p align="center">
  <img src="assets/readme/settings-audio-sync.png" alt="Music and effects volumes and separate audio, screen and input calibration" width="660">
</p>

<p align="center">
  <img src="assets/readme/settings-gameplay.png" alt="No Fail, open notes, flexible chords, note streaks and hit feedback" width="660">
</p>

</details>

---

<div align="center">

## Ready to play?

Pick a song, turn up the volume and see how far your streak can go.

<a href="https://guitar-magestic.web.app"><img src="assets/readme/play-now.png" alt="Play FRETLINE now" width="225"></a>

</div>

---

## About the project

FRETLINE is an independent, non-commercial fan project developed by **ElequiWeb**. It is built with vanilla JavaScript, HTML, CSS, Web Audio and Firebase Realtime Database. Song charts and audio remain in memory during gameplay, with preferences, lists and scores handled separately.

<details>
<summary><strong>For developers — local setup and supported formats</strong></summary>

<br>

Clone the source and serve the project directory using a static HTTP server.

```bash
git clone https://github.com/ezepalleros/fretline-project.git
cd fretline-project
python -m http.server 8000
```

Visit [localhost:8000](http://localhost:8000/). Local gameplay also works by opening `index.html` directly. A local HTTP server is recommended for cookies and Web Crypto.

- **Chart formats:** `.chart`, `.mid` and compatible Chorus Encore `.sng` packages.
- **Audio:** OGG, Opus, MP3 and WAV, subject to browser support. Compatible packages can contain multiple instrument stems.
- **Optional files:** `song.ini` metadata and album artwork.
- **Architecture:** static HTML, CSS and ordered classic scripts, with no bundler or build step.
- **Firebase:** online rooms, accounts and public rankings use Firebase Authentication and Realtime Database. Copy `js/firebase-config.example.js` to `js/firebase-config.js` and configure a public web API key and database URL for your own project. Enable the appropriate sign-in providers and configure secure database rules before using online features.

Local songs remain playable without Firebase. Their scores are stored in browser-local rankings. Chorus scores are calculated client-side and online rankings are intended for casual play. Solo runs using No Fail are excluded from publishing.

The catalog can include community chart matches and metadata with varying levels of accuracy or provenance.

</details>

## Credits

- [Chorus Encore](https://www.enchor.us/) and its community charters — song charts, metadata and setlists.
- [LaunchBox Games Database](https://gamesdb.launchbox-app.com/) — game box art and cover imagery.
- [OpenMoji](https://openmoji.org/) — icons and emoji under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Rajdhani by Indian Type Foundry — [SIL Open Font License 1.1](assets/fonts/OFL.txt).

<details>
<summary>Sound effects</summary>

<br>

The following Freesound recordings are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recordings may have been trimmed, edited or converted to MP3.

| Recording | Creator |
| --- | --- |
| [Distortion Guitar Power Chord E.wav](https://freesound.org/s/533847/) | tosha73 |
| [boo 01.wav](https://freesound.org/s/336997/) | tim.kahn |
| [Concert Applause 1](https://freesound.org/s/166434/) | ultradust |
| [Power Down.wav](https://freesound.org/s/529558/) | DrMrSir |

</details>

FRETLINE is not affiliated with, endorsed, sponsored, or approved by Activision Publishing, Inc., Microsoft, RedOctane, Neversoft, Vicarious Visions, Harmonix Music Systems, Inc., Epic Games, Inc., or MTV Games. Guitar Hero®, Band Hero®, Rock Band®, and all related titles, logos and artwork are trademarks of their respective owners.
