# Security Policy

## Reporting a vulnerability

Do not publish exploit details, credentials, signing material, private keys or unpatched vulnerabilities in a public issue or discussion.

Use GitHub's **Report a vulnerability** option in the repository Security tab to submit a private vulnerability report. Include the affected version, a concise impact description, and reproducible steps that do not expose real user data or secrets.

## Release trust

- Only install releases published by the repository owner through the approved distribution channels.
- Verify the SHA-256 checksum and signing-certificate fingerprint published for each release.
- The Android app checks its expected release signing certificate before enabling WalletConnect.
- Report an unexpected signing-certificate change or suspicious release through a private report.

## Secrets

Never commit keystores, signing bundles, passwords, API keys, wallet keys, recovery phrases, session tokens or production environment files. Use GitHub Actions Secrets or the production secret manager. Rotate any credential that is accidentally exposed; deleting a log does not undo prior access.

## Scope and limitations

R8 obfuscation and signature pinning raise the cost of repackaging but do not prevent copying, decompilation or patching of a client APK. Authorization for sensitive operations must be enforced by trusted server-side code.
