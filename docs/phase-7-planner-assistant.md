# MySpace Local Planner and Legacy Recovery

MySpace is permanently AI-free unless the developer explicitly changes that product decision.
All planning uses local deterministic rules, user estimates, priorities, calendar occupancy and capacity calculations.
No API key, AI billing account, model, provider backend or external AI request is required.

## Current implementation

- Daily plans use src/lib/planner.js and src/hooks/usePlanning.js.
- Plans remain local-only, user-scoped and revision-checked.
- Existing capacity checks, locks, rearrangement reviews, ICS exports and recovery are preserved.
- Provider clients, backend endpoints, key-configuration helpers and the ai:server launch script have been removed.
- Environment files are left untouched. Old provider variables, if present, are unused by application code.

## Legacy data compatibility

The myspace-planning database stays at version 1. Its plans, requests, backups and restores stores are retained.
The requests store is legacy data only; no operation can create a provider request, retry one or dispatch it.
Checkpoints retain original legacy records and unknown legacy fields. Existing inspection and JSON exports remain available.
Recovery creates separate local plan/history copies, checks ownership and prevents restoring the same checkpoint twice.
Recovered legacy history is marked recovered and has no execution path.
Do not drop stores, rewrite old checkpoint payloads or delete user history as part of removing integration code.

## Safety boundaries

Tasks retain their existing Supabase synchronization. Plans and legacy history remain local-only.
Clearing site/profile storage can remove local records and checkpoints together. Keep exports outside the app for an independent copy.
This does not establish portable import support or cloud synchronization.
Collaboration is a separate permissions/database design requiring its own approval; it introduces no AI phase.

## Validation

Planning tests seed synthetic historical records directly into isolated IndexedDB rather than using removed request APIs.
They verify original preservation, owner isolation, unknown-field retention, repeat-restore prevention and checkpoint rollback.
The UI suite verifies legacy inspection/recovery and monitors for forbidden network requests.
The AI-free source test checks that provider/dispatch code and the backend launch script cannot return unnoticed.
