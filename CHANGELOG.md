# Changelog

## [Unreleased] - 2026-03-12

### Added
- **Detailed Key Encryption Logs**: The ECC engine now provides step-by-step logs of the key encryption process (Ephemeral key generation, ECDH, HKDF, AES wrapping). These logs are included in the encryption proof and API response.
- **Performance Benchmarking**: Added `src/scripts/benchmark-rsa-vs-ecc.js` to demonstrate the performance advantage of ECC over RSA.
- **Security**: Implemented `authMiddleware` for HTTP and WebSocket servers. API endpoints and WebSocket connections now require an authorization token (default: `ecc-secret-key-123`).

### Changed
- **KeyEncryptor**: updated `encryptSymmetricKey` to return a `logs` array.
- **HybridManager**: updated `encryptFile` to capture and emit key encryption logs.
- **HTTPServer**: Protected `/keys/generate`, `/encrypt`, and `/decrypt` endpoints with `authMiddleware`.
- **WebSocketServer**: Added token-based authentication to the `authenticate` event.
