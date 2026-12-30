# REMNANTS Security Spec (Payload-First TDD)

## 1. Data Invariants
1. Public commander profiles (`playerProfiles/{userId}`) and leaderboard rows (`leaderboard/{userId}`) NEVER store PII (`email`, `phone`, `address`).
2. Private account metadata (`playerPrivate/{userId}`) is strictly readable and writable ONLY by `request.auth.uid == userId`.
3. Every write enforces `isValid[Entity](incoming())` with strict `keys().hasAll(...)` + `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
4. `mmr` is bounded to `[0, 4000]` and updates cannot jump unreasonably in a single unverified client call (`mmr` delta `<= 80`).
5. `createdAt` / `updatedAt` timestamps must match `request.time`.
6. Match results (`matchResults/{matchId}`) are immutable once created (`allow update, delete: if false;`) except owner deletion.
7. List queries are strictly bounded by resource checks (`isPublic == true` or `ownerUid == request.auth.uid`).

## 2. Dirty Dozen Attack Payloads
1. Profile spoofing: Create `/playerProfiles/alice` with `uid: "bob"`. -> DENIED
2. Shadow field injection: Create `/playerProfiles/alice` with extra `isAdmin: true`. -> DENIED
3. PII leak read: User `bob` reads `/playerPrivate/alice`. -> DENIED
4. Unbounded callsign: Create `/playerProfiles/alice` with 2000-char `callsign`. -> DENIED
5. Poisoned doc ID: Write `/playerProfiles/../../bad!id`. -> DENIED
6. Fake timestamp: Create `/matchResults/m1` with backdated `createdAt`. -> DENIED
7. Invalid MMR jump: Update `/leaderboard/alice` changing `mmr` from `1000` to `3999`. -> DENIED
8. Invalid FPS enum: Update `/playerProfiles/alice` with `preferredFps: 999`. -> DENIED
9. Forged match result owner: Create `/matchResults/m2` with `ownerUid: "otherUser"`. -> DENIED
10. Modifying immutable match result: Update `/matchResults/m1` to flip `victory: true`. -> DENIED
11. Unauthenticated replay write: Anonymous user creates `/replays/r1`. -> DENIED
12. Oversized replay payload: Create `/replays/r2` with 200KB `commandsJson`. -> DENIED
