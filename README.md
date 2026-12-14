# Mage Duel

Online 2–6 player free-for-all mage arena in the style of *Rounds*. Play: https://gkeezy.github.io/mage-duel/

- **Create game** → share the link (`?room=CODE`) → friends open it and join automatically → host clicks **Start match**.
- Last mage standing wins the round; first to 5 round wins takes the match.
- Controls: A/D move · W/Space jump (double jump) · S drop through platforms · mouse aim · click cast · Shift blink.

## Upgrade draft (after every round)
- Cards shown = players + 3 (5 in a 1v1, up to 9 with 6 players).
- Players are ordered by round wins, lowest first. The lowest player picks 1, then bans 1, then everyone else picks 1 from lowest to highest score.
- Tied players at the same score race: 3-second countdown, then the fastest click takes the card; the remaining tied players race again for the next card (the last one left just picks). If the tied group is the lowest group, the first race winner also does the ban.
- Everyone's cursor is shown live during the draft. Idle turns auto-pick after 20 s.

## Tech
Fully static. Peer-to-peer over WebRTC using PeerJS (vendored `peerjs.min.js`, public PeerJS cloud broker for signaling). Host-authoritative: the host simulates and broadcasts state at 30 Hz, guests send inputs and interpolate. Race clicks are latency-compensated with a per-guest clock offset.

Testing tip: `?net=local` uses an in-browser BroadcastChannel loopback (multiple tabs, same browser) and `&debug` exposes test hooks.
