# Security policy

## Reporting a vulnerability

Please **do not** disclose suspected vulnerabilities in public issues, discussions, or pull requests.

Report them privately to the repository owner via GitHub's **Security → Report a vulnerability** feature (private vulnerability reporting) for:

`https://github.com/testkiddo00-oss/CareFlow-Hospital-Management-System`

Include:

- A short description of the issue and affected endpoint/component.
- Steps to reproduce (use synthetic test data only).
- Potential impact.
- Any suggested fix or mitigation.

Please never include real patient information, production credentials, or live tokens in a report.

## Supported versions

This is a demo/educational project maintained on the `main` branch. Security fixes are applied there; no long-term release branches are promised.

## Scope and known caveats

- CareFlow is **not** certified for clinical use or regulatory compliance (HIPAA, GDPR, etc.). Do not deploy it with real patient data without an independent security, privacy, and compliance review.
- Demo accounts created by `SEED_DEMO_DATA=true` use publicly documented passwords and must never be enabled in production.
- Credentials that were committed in earlier revisions of this public repository must be treated as compromised and rotated; see [docs/security-audit.md](docs/security-audit.md#history-remediation-and-required-owner-actions). The exposed admin password has been rotated locally and the sensitive files/values were purged from public Git history, but third-party keys (such as the old analytics key) still need provider-side revocation.
- `POST /api/public/emergency` creates an internal alert only. It does not dispatch ambulances, SMS, or external emergency services.

## Safe harbour

We support good-faith security research that avoids privacy violations, service disruption, data destruction, and testing against real user/patient accounts. Use only accounts and data you create yourself or synthetic demo data.
