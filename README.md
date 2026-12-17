# WinterWave

A Christmas theme for LastWave Desktop. Santa red, evergreen, candy-cane white, warm cream and champagne gold sit over hand-built storybook Christmas scenes, with fairy lights, falling snow, a decorated music tree, a snow globe, a countdown, a gift box and a glowing Christmas Eve clock.

- Type: theme (CSS + script)
- Version: 2.1.0
- API version: 1
- Minimum app version: LastWave 3.0.0
- Variants: Evergreen Night (dark, default) and Snowlight (light)
- Custom page: Santa's Workshop at `/app/winterwave`

## Screenshots

![WinterWave home screen](previews/home.png)

![Santa's Workshop](previews/deck.png)

![WinterWave statistics](previews/stats.png)

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Theme identity, tags, swatches, variants and preview list |
| `theme.css` | Tokens, festive styling for every screen, embedded SVG scenes, contrast rules and motion guards |
| `theme.js` | Preferences, festive icon pack, snowfall, countdown, clock, snow globe, visualisers, home wonderland, Workshop page, custom mini player |
| `previews/` | 1280 x 800 screenshots of the theme |

## What you get

- Five storybook scenes: Santa's Village (default), The Workshop, Candy Cane Lane, Reindeer Hill and Frozen Lake. Snowlight swaps them for the bright Snow Day scene. Every scene is vector art in `theme.css`, and no extra image files load.
- Palette: Santa red `#c81e33`, evergreen `#14532d`, festive green `#1e9b63`, gold `#f8c24a`, cream `#fff6e4`, navy night `#0e1f44` and burgundy `#7a0f22`. Album art keeps its own colours.
- Home has a large scene hero with a string of fairy lights, the Music Tree, the snow globe and the countdown. Below it are a gift cracker that opens, a live Christmas Eve clock and quick links to Library, Search, Now Playing, Statistics and Santa's Workshop.
- The Music Tree is an audio-reactive Christmas tree with light garlands, baubles, snow rims, a gold star and gifts. It follows live audio from `LastWave.player.onSpectrum`.
- The Fairy Light Equalizer draws the spectrum as strands of festive bulbs in Santa's Workshop. A small garland of live bulbs also hangs in the player bar and follows the music. Both hide when the Fairy lights switch is off.
- The snow globe has a lamp-lit cabin, a pine and drifting flakes under glass, with a North Pole plate.
- The gift cracker opens on click with a Christmas message and chips that switch snow, fairy lights and the scene.
- The countdown shows days, hours, minutes and seconds to December 25 at 00:00 local time. It rolls to the next year after Christmas Day.
- Snowfall is a light canvas layer. It pauses in Performance Mode, in daylight, when the tab is hidden, or when motion is reduced.
- Santa's Workshop has a house-and-star icon in the side rail and on the Home button. There you can pick a scene, switch snowfall, fairy lights, countdown, snow globe, Music Tree and festive motion on or off, and watch the live visuals.
- Every screen uses cream Christmas-card panels, candy-cane card borders, red and green frames, holly headings and a candy-striped player bar with a gold play button and a candy-cane progress bar. This covers Library, Playlists, Albums, Artists, Search, Now Playing, Queue, Statistics, Settings and the Store.
- The queue panel has cream dotted paper with a gold edge, a red ticket for the now-playing track and gold equalizer bars. Rows get a soft peach hover, and the filter field is a white pill.
- The mini player is a WinterWave card with round gold-ring artwork, a display-font title, a candy-cane seek bar you can click or drag, like, previous, gold play/pause and next buttons, and a line with the Christmas countdown. It has a layout for all five mini player styles (classic, compact, card, ambient, lyrics).
- Cream cards carry dark ink and dark panels carry light ink. Statistic bars are solid red and gold, and every label on the Statistics cards is dark, including tile notes, card subtitles, axis labels and the average line. The player dock fits the default bar height.
- All playback, seek, volume, queue, search and navigation controls stay clear of decorations, and decorative layers ignore pointer events.

## Install

1. Copy `themes/winterwave/` into the LastWave plugins folder, or enable it from the Plugin Store.
2. Pick **WinterWave** in Settings > Themes, or pick a variant from the Store card.
3. Open **Santa's Workshop** from the sidebar or the Home quick links to change scenes and switches.
4. To show the custom mini player, turn on **Settings > Appearance > Mini player > Use theme for mini player**.

## Notes

- Tested on Windows 11 and on Linux (Ubuntu in WSL) with LastWave 3.1.0. On Linux, the app opened with WinterWave enabled and showed the Home page with the hero, countdown, gift card, clock and player bar.
- The theme needs LastWave 3.0.0 or newer (theme API 1).
- The theme script makes no external network requests. Fonts load from Google Fonts through `@import` in `theme.css` and fall back to system fonts when offline.
- Preferences are stored with `LastWave.storage(pluginId)` under the key `prefs`.
- The script returns a cleanup function from its top level and removes all listeners, observers, timers and injected nodes.
