## Security and integrity review

- [ ] This change does not add secrets, keystores, private keys, tokens or production configuration.
- [ ] Workflow permissions are least-privilege and no untrusted pull-request code receives secrets.
- [ ] Android changes preserve release signing, certificate pinning, R8 shrinking and permission minimization.
- [ ] Any changed release artifact is built and its checksum/signing certificate is verified.
- [ ] No Android source archive or signing-required source bundle is attached to a public artifact.
- [ ] Security-sensitive changes have been reviewed by the CODEOWNERS owner.

## Validation

Describe tests, workflow runs and any remaining risk:
