# Afterburn

From the repository root, install with `npm install --prefix astra` and launch with `npm start`. Open http://127.0.0.1:8081 in a WebGL 2 desktop browser. The original Babylon.js simulator remains in src and dist. Its webpack build does not build Afterburn.

Afterburn uses Three.js graphics and an Ammo.js port of the original F/A-18 rigid body and raycast suspension. Throttle holds its setting. Release Shift to hold power, tap Space to reduce it and counter-roll to level the wings. Use B for optional afterburner at full throttle with the gear retracted. Right-drag to look around. All pilots start stopped on the 2 km runway. After the manual start below, hold Shift, tap S at 260 km/h, then retract the landing gear with G. V toggles the cockpit. For landing, use the runway bearing and approach on heading 000 or 180, gear down, 260–300 km/h, wings level, descent around 2–3 m/s. Brake with Space. Choose Controls on the menu for key bindings. In solo dogfight or multiplayer, ten cannon hits win. Terrain, water and leaving the 60 km radius end your flight. The forest is scenery. Escape pauses solo flight and leaves multiplayer.

Choose **Solo vs AI** for a dogfight. Combat defaults to running engines on the runway. Clear the checkbox to perform a manual start. Follow the red diamond and hold F within 1.8 km. Press M or click the radar for the north-up chart. Flight continues while the map is open. The heading-up scope covers 10 km, pinning distant contacts to its edge. Bearings are measured from north.

For a local two-player match choose **Multiplayer**, leave the code empty, select Join Room and copy the invite into another tab. The second pilot selects Join Room too. Keep both windows visible. For separate computers on trusted Wi-Fi, run `node astra/lan.js` from the repository root and open the printed address on port 8082. Create the room there and share its link. The server handles damage but trusts pilot positions. Rooms are for casual play and have no accounts or anti-cheat.

Run `node astra/systems.test.js` for startup and interlocks. Run `node astra/flight.test.js` to check runway handling. Run `node astra/match.test.js` against the running local server to test a two-client round.

## Public deployment

[Deploy the release branch on Render](https://render.com/deploy?repo=https://github.com/mohammedkhadirkhadrijk8-max/F18FlightSimulator-ammojs/tree/afterburn-release). The blueprint runs one Node service for HTTP and WebSockets. Use one instance because room state is held in memory. Restarts disconnect active rounds. The free tier sleeps after inactivity. Start the game from the service URL and use Multiplayer to copy a room link.

For a different Node host, build with `npm ci --prefix astra --omit=dev --ignore-scripts`, set `HOST=0.0.0.0` and use `node astra/server.js` from the repo root. Keep the original browser Host header when forwarding WebSockets. Check `/healthz`, then run `GAME_URL=https://your-service.example node astra/match.test.js` locally with the real service origin and no trailing slash.

## Assets

The F/A-18 and water normal map come from the existing fork. Check upstream asset permissions and event requirements before publishing. The airport uses the original map with a rescaled and levelled runway. The cockpit and instrument panel are custom approximations. The surrounding mountain chains use procedural ridged noise and erosion masks. The [Kloofendal 48d Partly Cloudy Pure Sky HDRI](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) is from Poly Haven (CC0).

The mountain relief is adapted from Mapzen Terrain Tiles (Terrarium zoom 10, x 533–534, y 362–363). Elevations from the Swiss Alps are resampled, scaled and blended with procedural ridges, valleys and coastal masks in a fictional archipelago. See [data credits](TERRAIN.md).

## Flight model

The player uses the Ammo.js build in dist/script and ports the mass, inertia, compound airframe, controls, speed-dependent damping, lift and thrust from src/vehicleObject/f18/f18Physics.ts. Flight updates run at 60 Hz with four Bullet substeps for wheel contact. The ground uses a triangle runway with progressive suspension stops and automatic parking brakes. Terrain collision uses the rendered height grid. Afterburner is an optional extension for supersonic effects. The original lift and damping are simplified and change at 150 and 300 km/h. The computer opponent uses scripted steering. The cockpit uses the simulated velocity, throttle, attitude, gear travel and vertical acceleration.

## Cockpit

Play starts with both engines off. This simplified sequence is for the game only. Click the highlighted controls or press `[` for the 3D left console and `]` for the right. Press the same bracket again to face forward. C toggles the startup panel.

1. Turn on BATT, then APU. Wait for RDY.
2. Click R CRANK, then R IDLE once the right RPM reaches 15%. The starter drops out automatically.
3. Repeat with L CRANK and L IDLE. Leave both generator switches on.
4. Switch off APU, turn on INS and wait for alignment. Release PARK to enable throttle.
5. To shut down while stationary at zero throttle, engage PARK, switch both IDLE controls off and turn off BATT.

Press V to switch views. Hold Z for the left wing or X for the right, or drag with the right mouse button for free look. Click a display to cycle between flight controls, attitude, navigation and engine data. The HUD and FLOOD toggles control the projection and lighting. The BRT knob changes display brightness. Numeric keys feed the scratchpad, CLR and ENT clear it. The right console includes display power, panel illumination, audio and lamp test switches. The flight stick, throttles, landing gear handle and instruments follow the simulation.

The visual arrangement references the [F/A-18C cockpit guide, pages 40–50](https://www.digitalcombatsimulator.com/upload/iblock/8d7/2s3e89jqknz7xmti8hrhe1bjt2uw1s3e/DCS%20FA-18C%20Early%20Access%20Guide%20EN.pdf#page=40). All panel geometry and graphics are procedural.
