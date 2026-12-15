# Security Specification — FT Samarinda AMT Scheduling App

## 1. Data Invariants
1. **Owner-Only Isolation**: Every dispatcher's `/users/{userId}` document and `/users/{userId}/schedules/{scheduleId}` subcollection documents are strictly readable and writable only by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Sync**: Operations on `/users/{userId}/schedules/{scheduleId}` require that the parent `/users/{userId}` document exists (created on sign-in) and that `userId == request.auth.uid`.
3. **Immutability**: `ownerId`, `id`, and `createdAt` cannot be modified after document creation.
4. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Bounded Sizes & Regex Hardening**: Document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), `targetDate` matches `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`, `rows` list `<= 80` items, `standbyPool` list `<= 140` items, and all string fields enforce explicit `maxLength` bounds.
6. **Zero PII Exposure**: No email, phone, or address fields are stored publicly; `/users/{userId}` is strictly owner-only.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Attempt to read/write `/users/uid1/schedules/plan-2026-12-16` with `auth == null`. -> Expect `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a schedule. -> Expect `PERMISSION_DENIED`.
3. **Cross-User Read (PII/Data Leak)**: User `uid2` attempts `get` or `list` on `/users/uid1/schedules`. -> Expect `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User `uid1` creates a schedule under `/users/uid1/schedules/s1` with `ownerId: "uid2"`. -> Expect `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: User `uid1` adds `isAdmin: true` or `role: "superadmin"` to `UserProfile` or `DailyScheduleDoc`. -> Expect `PERMISSION_DENIED`.
6. **ID Poisoning Attack**: User `uid1` creates a schedule with a 500-character or special-character document ID `../../admin`. -> Expect `PERMISSION_DENIED`.
7. **Unbounded Array / Denial-of-Wallet**: User `uid1` writes `rows` with 150 items (> 80 max) or `standbyPool` with 200 items (> 140 max). -> Expect `PERMISSION_DENIED`.
8. **Type Poisoning on Update**: User `uid1` updates `documentTitle` with a boolean `true` or 500-character string. -> Expect `PERMISSION_DENIED`.
9. **Immutable Field Tampering**: User `uid1` modifies `createdAt` or `ownerId` during an update. -> Expect `PERMISSION_DENIED`.
10. **Client-Spoofed Timestamp**: User `uid1` writes a backdated timestamp instead of `serverTimestamp()` (`request.time`). -> Expect `PERMISSION_DENIED`.
11. **Malformed Target Date**: User `uid1` writes `targetDate: "16/12/2026"` instead of `YYYY-MM-DD`. -> Expect `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: User `uid1` creates `/users/uid1/schedules/s1` when parent `/users/uid1` does not exist. -> Expect `PERMISSION_DENIED`.
