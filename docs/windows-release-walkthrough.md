# Windows release walkthrough

Use the NSIS installer from `src-tauri/target/release/bundle/nsis/`, a Windows test account with WebView2 installed, a physical Xbox-compatible controller, and disposable MP3 and WAV files. Use a fresh test profile for first-run checks. Run the screen map once with the keyboard and once with the controller. Repeat with networking disconnected after provisioning WebView2.

| Check | Walkthrough and expected result |
| --- | --- |
| Startup | Let the original clip finish. Home highlights Music. Relaunch and hold A, B, Enter, or Escape to skip; Home remains on Music until a new press. The clip keeps its aspect ratio. |
| Memory | Open Memory → Xbox Hard Disk → a save → Remove Save. Cancel is focused; Confirm-on-Cancel and Back preserve the save. Confirm removal, check the next surviving row, then remove the rest and relaunch to verify the empty state persists. Back restores the original Home row. |
| Music | From the empty collection, cancel Add Tracks, then add an MP3 and a WAV. Try Play, Pause, Stop, Previous, and Next. Back stops playback and restores Soundtrack focus. Relaunch and play the saved references. Move a test file, reenter the player, verify Unavailable, locate the moved file, then remove the reference and confirm the source file still exists. |
| Xbox Live | Open from Home. The camera dips around the Home orb into the curved green shell; the Xbox Live mark, offline text, and Back prompt stay readable when shown. Check there is no account form or connection attempt, then Back along the same path to the focused Xbox Live row. Repeat in the browser, with reduced motion, and with WebGL disabled to check that the mark and offline panel still work. |
| Settings | Change Clock format, Language, Audio volume/mute, and Video settings; check System Info. Relaunch and verify the choices persist. With reduced motion, startup goes directly to Home, orb and background stay still, and route changes use a short fade. With mute on, listen for silence during startup, navigation, and local playback. |
| Window and idle | Toggle F11 on a nested screen and toggle Window Mode with the controller in Video; the same control should stay focused. Relaunch in fullscreen. In windowed mode try 16:9 and a taller window; the stage stays centered with bars and artwork retains its proportions. Watch the idle orb and background with motion enabled, minimize and restore, and verify route and focus have not moved. |
| Three.js Home and Memory | With motion enabled, focus Memory on Home. Hold A until the camera settles on the device selector, release, then hold B to return. Check that Back retraces the entry path, cues line up, no extra action fires, and Memory is still focused. Capture both directions against the [retail references](../reference/released-dashboard-contact-sheet.jpg). Measure idle and transition frame pacing at 1080p in WebView2 against the 60 fps target. Repeat with reduced motion and check for still art and short fades. |
| Three.js Music | Open Music from Home and add an MP3 and a WAV with quiet and loud sections. Open Soundtrack and check that the same orb stays on the left across both views. Play both tracks: the magenta core brightens in the loud sections, settles on Pause, Stop, zero volume, Mute, or an unavailable track, and stays subdued in Track Options and its confirmation. Back restores Soundtrack and then Music focus. Repeat in the browser, with reduced motion, and with WebGL disabled; the picker and playback controls still work. |
| Three.js Saved Games | Select Xbox Hard Disk. The orb moves left to clear the list and holds that position when opening and backing out of Save Actions. The removal dialog fades over dimmed, still art. Check that Back restores the focused row and its scroll position, and that the empty and read-error messages remain readable. In the Windows test profile, use the lock procedure below with `memory.lock` while opening Xbox Hard Disk, then release it and select Try again. Repeat with reduced motion and with WebGL disabled. |
| Three.js Settings | Open Settings from Home. The camera rises over the Home orb on a different path from Memory, lands on the clock beside the list, and Back retraces it to the focused Settings row. Compare the clock's hands with the PC clock and the readout; switch 12/24-hour and check that only the readout changes. Open each category: the globe, speaker, display, and console fade in place while the list stays put, and Back restores the originating row. Change volume, mute, window mode, and reduced motion and confirm they apply immediately. With reduced motion the hands jump once a minute and nothing else moves. With WebGL disabled, the clock still appears on every Settings screen. |
| Held input | Hold a direction, check the 300/120 ms repeat and stop at an edge. Hold A or B through a scene transition. Disconnect or minimize while holding a direction, then reconnect or restore; held input is ignored until neutral. Check the stick around the 55% engage and 40% release thresholds. |

## Persistence failure

After changing a setting at least once, use PowerShell in the test account to hold the dashboard lock. Toggle Window Mode from Video; it should return to its previous mode, keep focus, and show an error. Once the lock is released, retry and verify it persists after relaunch.

```powershell
$path = Join-Path $env:LOCALAPPDATA 'com.xboxmenu.dashboard\dashboard.lock'
$lock = [IO.File]::Open($path, 'Open', 'ReadWrite', 'None')
try { Read-Host 'Exercise the failed setting update, then press Enter here' }
finally { $lock.Dispose() }
```

`npm test` covers the startup media failure path, held input, and directional navigation. `cargo test --manifest-path src-tauri/Cargo.toml` covers persistence and selected-file boundaries.
