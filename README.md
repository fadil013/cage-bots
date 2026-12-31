<div align="center">

<img src="android/icon-512.png" width="110" alt="Cage Bots icon">

# Cage Bots

**Five robots, one steel cage, five rounds.**

A 3D fighting game for Android, made without a game engine.<br>
The robots, arena, crowd and sounds are all made in code.

[**Download the APK**](https://github.com/fadil013/cage-bots/releases/latest) · Android 7.0 or newer · Works offline

<img src="screenshots/3-freeze.png" alt="Frost freezes Blaze in a block of ice">

</div>

## Overview

Pick one of five robots and fight a rival. All five rounds are played, and whoever wins three or more is the champion.

| Robot | Weapon | Style |
|---|---|---|
| **BLAZE** | Flamethrower | Burns from a distance |
| **FROST** | Ice hammer | Slower, hits hard and freezes |
| **VOLT** | Lightning | The fastest, zaps from range |
| **RIPPER** | Giant saw | Gets close and cuts deep |
| **TITAN** | Tank cannon | The slowest, shoots across the cage |

Every robot has 220 health and its own special attack. They are tuned to be even: in simulated fights at equal skill, each wins about half.

## Screenshots

From version 1.0, with Blaze and Frost. Version 1.1 adds the other three robots, brighter lights and a bigger crowd.

| Choose your robot | Flamethrower |
|---|---|
| ![Menu with both robots](screenshots/6-menu.png) | ![Blaze burns Frost](screenshots/1-fire.png) |
| **Fire storm** | **Ice hammer** |
| ![Blaze spins with fire](screenshots/2-storm.png) | ![Frost swings the hammer](screenshots/4-hammer.png) |
| **K.O.** | **Champion** |
| ![Knockout](screenshots/5-ko.png) | ![Champion screen](screenshots/7-champion.png) |

## How a match goes

```mermaid
flowchart TD
    A([Menu]) --> B[Choose your robot]
    B --> V[Versus screen]
    V --> C[Round intro]
    C --> D[Fight, 60 seconds]
    D --> E{How does it end?}
    E -->|Health hits zero| F[K.O.]
    E -->|Time runs out| G[More health left wins]
    F --> H{Round 5 done?}
    G --> H
    H -->|No| C
    H -->|Yes| I{Won 3 or more?}
    I -->|Yes| J([Champion])
    I -->|No| K([Defeated])
    J --> L[Rematch or menu]
    K --> L
    classDef red fill:#c8202a,stroke:#ff6b6b,color:#fff
    classDef blue fill:#1f4fd8,stroke:#7ea2ff,color:#fff
    classDef gold fill:#ffb81f,stroke:#ffd980,color:#111
    class D,F red
    class B,V,C blue
    class J gold
```

### The five rounds

| Round | Name | What changes |
|---|---|---|
| 1 | Warm Up | Just the two robots |
| 2 | Fire Jets | Flames shoot from the floor vents |
| 3 | Saw Blades | Blades rise from the floor |
| 4 | Power Rush | Crates keep dropping |
| 5 | Final Rage | More damage, with jets and saws together |

## How to win

```mermaid
flowchart TD
    A[You attack] --> B{Where does it land?}
    B -->|Front| C[Armoured: x0.6]
    B -->|Side| D[x1.45]
    B -->|Back| E[x1.9]
    C --> F{Is the enemy open?}
    D --> F
    E --> F
    F -->|Stunned, frozen, overheated or mid-swing| G[Counter: extra x1.55]
    F -->|No| H[Normal hit]
    G --> I[Damage charges your special]
    H --> I
    I --> J{Special full?}
    J -->|Yes| K[Use your robot's special]
    J -->|No| A
    classDef red fill:#c8202a,stroke:#ff6b6b,color:#fff
    classDef blue fill:#1f4fd8,stroke:#7ea2ff,color:#fff
    classDef gold fill:#ffb81f,stroke:#ffd980,color:#111
    class A red
    class C,D,E blue
    class G,K gold
```

- **Watch the ring on the attack button.** A full ring hits harder. An empty one overheats your weapon.
- **Don't ram head-on.** It gets blocked and stuns you. Ram the side or back.
- **Grab the crates.** They repair you or charge your special.

**Controls:** drag on the left to drive. Attack, Ram and Special are on the right.

## How it works

```mermaid
flowchart LR
    T[Touch input] --> M[main.js<br>game loop, camera, HUD]
    M --> S[sim.js<br>fight rules and computer opponent]
    S -->|positions and events| M
    M --> B[bots.js<br>robots]
    M --> R[arena.js<br>cage, lights, crowd]
    M --> X[fx.js<br>fire, ice, sparks]
    M --> U[audio.js<br>sounds]
    B --> G[Three.js and WebGL2]
    R --> G
    X --> G
    classDef red fill:#c8202a,stroke:#ff6b6b,color:#fff
    classDef blue fill:#1f4fd8,stroke:#7ea2ff,color:#fff
    classDef gold fill:#ffb81f,stroke:#ffd980,color:#111
    class M red
    class S blue
    class G gold
```

The fight rules know nothing about graphics, so the same code runs in Node.js to simulate fights and check the balance.

| Part | Made with |
|---|---|
| 3D graphics | Three.js 0.170, WebGL2 |
| Game code | JavaScript |
| Menus and buttons | HTML, CSS |
| Sounds | Generated with Python and NumPy |
| Android app | Kotlin, WebView |
| Build | esbuild, Gradle, R8 |

## Build it yourself

You need Node.js, JDK 21 and the Android SDK (API 36).

```mermaid
flowchart TD
    A[src/*.js] -->|npm run build| B[web/game.js]
    B -->|Gradle| C[Android app]
    K[Your signing key] --> C
    C --> D[APK to install]
    C --> E[AAB for Google Play]
    classDef red fill:#c8202a,stroke:#ff6b6b,color:#fff
    classDef blue fill:#1f4fd8,stroke:#7ea2ff,color:#fff
    classDef gold fill:#ffb81f,stroke:#ffd980,color:#111
    class A,B blue
    class C red
    class D,E gold
```

```bash
npm install
npm run build
cd android
./gradlew assembleRelease bundleRelease
```

Signing needs your own `android/keystore.properties` and key. They are not in this repo.

**Check the balance**

```bash
node even.mjs 200     # every robot against every other one, target about 50%
node skill.mjs 50     # button masher, weak, average and strong players
node tune.mjs blaze frost   # find the damage factor that makes a pair even
```
