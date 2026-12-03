# Security Specification — RupeeLedger Firestore Rules

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: All borrower PII (`email`, `phone`, `dob`, `panNumber`, `aadhaarLast4`, `address`, `monthlyIncome`) resides under `/users/{userId}/private/profile` and is readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Email Verification Mandate**: Every read and write operation requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Creation Timestamps**: `uid` and `createdAt` cannot be modified after document creation, and `createdAt`/`updatedAt` must equal `request.time`.
4. **Strict Field Allowlisting & Boundary Checks**: Every write validates exact key membership (`keys().hasAll(...) && keys().hasOnly(...)`), string length caps, regex validation on IDs/PAN/Aadhaar last 4/dates, and numeric bounds (`principalAmount`, `annualInterestRate`, `tenureMonths`, `emiDueDay`, `paidEmis <= tenureMonths`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/uid1/private/profile` -> `PERMISSION_DENIED`.
2. Cross-user read on `/users/victimUid/private/profile` by `attackerUid` -> `PERMISSION_DENIED`.
3. Unverified email user writing `/users/uid1/loans/loan1` -> `PERMISSION_DENIED`.
4. Ghost field injection (`isAdmin: true`) on `/users/uid1/private/profile` -> `PERMISSION_DENIED`.
5. Spoofing `uid` (`uid: "victimUid"`) inside `/users/attackerUid/loans/loan1` -> `PERMISSION_DENIED`.
6. Invalid PAN format (`panNumber: "INVALID123"`) -> `PERMISSION_DENIED`.
7. Full 12-digit Aadhaar injection (`aadhaarLast4: "123456789012"`) -> `PERMISSION_DENIED`.
8. Oversized string DoS (`address` > 300 chars or `loanId` > 128 chars) -> `PERMISSION_DENIED`.
9. Client-forged `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`.
10. Mutating immutable `uid` or `createdAt` on update -> `PERMISSION_DENIED`.
11. `paidEmis > tenureMonths` or negative `principalAmount` -> `PERMISSION_DENIED`.
12. Unscoped `list` query on `/users/victimUid/loans` by another user -> `PERMISSION_DENIED`.
