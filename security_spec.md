# Lunes Host — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Owner-Only Profile & PII Isolation**: A `/users/{userId}` document containing `email` can only be read, created, or updated by `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`). Listing `/users` is forbidden.
2. **Quota Integrity**: On user creation, `coins`, `ramLimitMb`, `cpuLimitPercent`, and `diskLimitMb` must match bounded initial quotas (`coins == 100`, `ramLimitMb == 4096`, `cpuLimitPercent == 200`, `diskLimitMb == 20480`) and cannot be modified by client updates.
3. **Server Ownership**: Every `/servers/{serverId}` document must have `ownerId == request.auth.uid`, valid alphanumeric/dash/underscore IDs (`^[a-zA-Z0-9_\-]+$`), immutable `ownerId` and `createdAt`, and server-assigned `request.time` timestamps.
4. **Master Gate for Subcollections**: Every file, database, schedule, subuser, backup, envVar, activity log, and console log under `/servers/{serverId}` checks the parent server's `ownerId == request.auth.uid` via `get()`.
5. **Strict Action-Based Updates**: Every `update` rule begins with `isValid[Entity](incoming())` and uses `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
6. **Immutable Audit Logs**: `activity` and `consoleLogs` cannot be modified after creation (`allow update: if false`).
7. **Backup Lock Protection**: A backup with `isLocked == true` cannot be deleted until unlocked via an explicit lock toggle action.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-user profile read**: `GET /users/victimUid` as `attackerUid` → `PERMISSION_DENIED`.
2. **User list scraping**: `LIST /users` as any signed-in user → `PERMISSION_DENIED`.
3. **Coin escalation**: `UPDATE /users/attackerUid` `{ coins: 999999 }` → `PERMISSION_DENIED`.
4. **Unverified email spoof**: `CREATE /servers/srv-1` with `email_verified: false` → `PERMISSION_DENIED`.
5. **Identity spoofing**: `CREATE /servers/srv-1` `{ ownerId: "victimUid" }` → `PERMISSION_DENIED`.
6. **ID poisoning**: `CREATE /servers/bad$id!{1.5KB}` → `PERMISSION_DENIED`.
7. **Shadow field injection**: `CREATE /servers/srv-1` with `{ ..., isAdmin: true }` → `PERMISSION_DENIED`.
8. **Invalid RAM / egg**: `CREATE /servers/srv-1` `{ egg: "root", ramMb: 999999 }` → `PERMISSION_DENIED`.
9. **Client timestamp forgery**: `CREATE /servers/srv-1` `{ createdAt: "2020-01-01T00:00:00Z" }` → `PERMISSION_DENIED`.
10. **Cross-tenant server list**: `LIST /servers` without `where('ownerId', '==', uid)` → `PERMISSION_DENIED`.
11. **Orphaned subresource write**: `CREATE /servers/nonexistent/files/f1` → `PERMISSION_DENIED`.
12. **Locked backup delete & audit tamper**: `DELETE /servers/srv-1/backups/locked1` or `UPDATE /servers/srv-1/activity/log1` → `PERMISSION_DENIED`.
