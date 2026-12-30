# Flash Loan — Privacy Policy

**Status: publication draft. Complete every bracketed field and verify the backend data-retention details before submitting the app to any store.**  
**Last updated:** 30 December 2026  
**App:** Flash Loan for Android  
**Package:** `io.bullx.console`

## 1. Who is responsible for the data?

**Legal publisher / data controller:** [FULL LEGAL NAME OR REGISTERED BUSINESS]  
**Registered address:** [FULL POSTAL ADDRESS, COUNTRY]  
**Privacy contact:** [PRIVACY EMAIL ADDRESS]  
**Support contact:** [SUPPORT EMAIL ADDRESS]

Do not publish this policy until the fields above are completed and the legal publisher has approved it.

## 2. Information the app processes

**Distribution difference:** the Google Play edition is read-only and disables WalletConnect initialization, wallet deep links and transaction requests. The alternative-store edition may establish an optional external-wallet session and process public wallet address/session metadata and transaction request details as described below. The Data safety declaration for each store must match the specific binary submitted.

Flash Loan is a multi-chain DeFi market-analysis and transaction-interface app. Depending on which features a user chooses, it may process:

- **Access code:** an app access code entered by the user. The Android app stores it locally using AES/GCM encryption with a key held by Android Keystore. When a protected service is used, the code is transmitted over HTTPS in the `x-bullx-access-code` request header to the API host configured in the app.
- **Market and scan inputs:** selected chain, token symbols or contract addresses, trading pair, amount, and other parameters the user submits for a quote or scan.
- **AI conversations:** messages typed into the optional AI assistant and, when the user chooses to attach a report, the selected report context. Do not enter passwords, seed phrases, private keys, or other secrets into the assistant.
- **Wallet connection information:** if the user chooses to connect an external wallet, the Reown AppKit / WalletConnect integration may process the public wallet address, selected chain, connection/session metadata and transaction request details needed to establish the session and present a transaction to the user's wallet.
- **Transaction and blockchain information:** a transaction request is sent to the wallet only after the user initiates the action in the app. The external wallet controls signing. If the user signs and broadcasts a transaction, its blockchain data may be public and generally cannot be removed or reversed by the app operator.
- **Technical request information:** when the app contacts the API or website, the hosting provider and service operator may receive ordinary connection and request metadata such as IP address, request time, app/service endpoint and diagnostic data. The exact server log fields and retention periods must be confirmed by the operator before publication.

The Android app does **not** ask the user to enter or store a seed phrase or private wallet key. The app's current manifest requests only Internet and network-state permissions. It does not request SMS, contacts, call logs, location, accessibility-service or notification-listener access.

## 3. Why this information is used

Information is processed only as needed to provide the feature the user requests, including:
- retrieving service and network status;
- returning market scan, token and provider-capacity data;
- validating an access code for protected API features;
- responding to AI messages submitted by the user;
- establishing an optional external-wallet session and preparing a transaction request the user has chosen to review.

The Flash Loan provider-capacity screen is read-only in the current Android release. It does not itself issue a consumer loan or execute a flash loan. The separate Live Trading interface can prepare a transaction request for an external wallet; the wallet displays its own confirmation and controls signing.

## 4. Service providers and sharing

Depending on the feature used, information may be processed by:
- the operator's configured Cloudflare Worker/API and Pages website;
- Reown / WalletConnect services used for optional external-wallet connectivity;
- the AI provider configured by the service operator, when the AI assistant is used;
- blockchain RPC and wallet providers involved in a user-requested network query or wallet session;
- hosting, security and infrastructure providers that support these services.

**Before store submission, the operator must identify the currently configured AI provider, RPC providers, relevant service-provider roles, and any additional recipients, and ensure the Data safety declaration matches the actual deployed services.** This policy must be updated if those providers change.

The app operator does not receive a user's private key or recovery phrase through the app's documented wallet-connect flow. Public wallet addresses and signed/broadcast transaction data may be visible to wallet, relay and blockchain services as part of the user's chosen transaction.

## 5. Storage and retention

- The access code is stored on the device in encrypted form using Android Keystore and can be cleared from the app's Settings screen.
- The app disables Android Auto Backup for its application data.
- Market and AI requests are sent to the configured API. Server-side storage, diagnostic logging and retention are controlled by the service operator and its providers.

**Operator must complete before publication:**
- API request/log retention: [NUMBER OF DAYS OR "NOT STORED", SUPPORTED BY CONFIGURATION]
- AI conversation retention: [NUMBER OF DAYS OR "NOT STORED", SUPPORTED BY CONFIGURATION]
- Access-code validity/revocation policy: [DETAILS]
- How a user requests deletion of server-side records: [URL OR EMAIL]
- Whether analytics, crash reporting or other telemetry is enabled: [LIST OR "NONE", VERIFIED FROM PRODUCTION CONFIGURATION]

Do not state that server-side data is never retained unless the deployed Worker, AI provider and hosting logs have been checked.

## 6. Security

The Android app uses HTTPS-only API URL validation, disables cleartext network traffic and Android Auto Backup, and encrypts the locally stored access code with Android Keystore. Users should keep their device secure, protect their access code and review every transaction in their external wallet before signing.

No technical measure can guarantee absolute security. Users should never send private keys, recovery phrases or passwords to support staff or the AI assistant.

## 7. User choices and rights

Users can:
- decline to connect an external wallet;
- choose not to use the AI assistant;
- clear the locally stored access code in Settings;
- stop using the app and uninstall it;
- request access, correction or deletion of personal data held by the service operator, where applicable law grants that right, by contacting [PRIVACY EMAIL ADDRESS].

Clearing the local access code does not automatically delete records already held by the API, AI provider, WalletConnect provider or public blockchain. The operator must provide a working deletion request process for any server-side personal data it controls.

If the service creates user accounts, add an in-app account-deletion flow and a public web deletion request page before publication where required by store policy.

## 8. Children

Flash Loan is intended for adults and is not designed for children. Do not make it available to children or target it to children.

## 9. International processing

Service providers may process information in countries other than the user's country. The operator must identify the relevant providers, transfer mechanisms and safeguards applicable to its target markets, including the European Economic Area where relevant.

## 10. Changes

This policy may be updated when the app, its service providers or data practices change. The latest policy will be available at the public URL listed in the app's store listing.

## 11. Contact

Privacy questions and requests: **[PRIVACY EMAIL ADDRESS]**  
Legal publisher: **[FULL LEGAL NAME]**  
Postal address: **[FULL POSTAL ADDRESS, COUNTRY]**
