# ECC-FT CLI Command Reference

A comprehensive guide to all available commands in the ECC-Based Hybrid File Transfer System.

---

## Quick Start

```bash
# Navigate to the project directory
cd E:\ECC

# Run CLI commands
node src/cli/index.js <command> [options]

# Or use the npm script
npm run cli <command> [options]
```

---

## 🔑 Key Management Commands

### Generate a New Key Pair

Creates a new ECC (secp256k1) key pair for encryption/decryption.

```bash
# Interactive mode (prompts for name)
node src/cli/index.js keygen

# With name specified
node src/cli/index.js keygen --name "MyKey"

# With passphrase protection
node src/cli/index.js keygen --name "SecureKey" --passphrase "mySecretPassword"

# Without visual display
node src/cli/index.js keygen --name "MyKey" --no-visualize
```

**Options:**
| Option | Description |
|--------|-------------|
| `--name, -n <name>` | Name for the key pair |
| `--passphrase, -p <pass>` | Passphrase to encrypt the private key |
| `--no-visualize` | Disable visual output |

**Output:** Creates two files:
- `keys/public/<name>.pub` - Public key (shareable)
- `keys/private/<name>.key` - Private key (keep secret!)

---

### View Key Information

List all keys or view details of a specific key.

```bash
# List all keys
node src/cli/index.js keyinfo

# View specific key details
node src/cli/index.js keyinfo --name "MyKey"

# Show full public key (not truncated)
node src/cli/index.js keyinfo --name "MyKey" --full
```

**Options:**
| Option | Description |
|--------|-------------|
| `--name, -n <name>` | Specific key to view |
| `--full` | Show full public key |

---

### Export a Key

Export a public key to share with others.

```bash
# Export to default location
node src/cli/index.js export-key --name "MyKey"

# Export to specific file
node src/cli/index.js export-key --name "MyKey" --output "./shared/MyKey.pub"

# Export as JSON
node src/cli/index.js export-key --name "MyKey" --format json
```

**Options:**
| Option | Description |
|--------|-------------|
| `--name, -n <name>` | Name of key to export |
| `--output, -o <path>` | Output file path |
| `--format <type>` | Format: `pem`, `hex`, or `json` |

---

### Import a Key

Import a public key from someone else.

```bash
# Import from file
node src/cli/index.js import-key --file "./received/TheirKey.pub" --name "Alice"

# Import from hex string
node src/cli/index.js import-key --key "04abc123..." --name "Bob"
```

**Options:**
| Option | Description |
|--------|-------------|
| `--file, -f <path>` | Path to key file |
| `--key, -k <hex>` | Public key in hex format |
| `--name, -n <name>` | Name for the imported key |

---

## 🔒 Encryption Commands

### Encrypt a File

Encrypt a file using hybrid encryption (ECC + AES/3DES/ECDH).

```bash
# Interactive mode (select recipient and algorithm)
node src/cli/index.js encrypt myfile.txt

# Specify recipient by key name
node src/cli/index.js encrypt myfile.txt --recipient "Alice"

# Specify algorithm
node src/cli/index.js encrypt myfile.txt --recipient "Alice" --algo aes-256

# Full example with all options
node src/cli/index.js encrypt document.pdf \
  --recipient "Alice" \
  --algo aes-256 \
  --output ./encrypted/document.pdf.enc \
  --sender "Bob"
```

**Available Algorithms:**
| Algorithm | Description | Recommended |
|-----------|-------------|-------------|
| `aes-256` | AES-256-GCM (default) | ✅ Yes |
| `aes-128` | AES-128-GCM | For speed |
| `3des` | Triple DES (legacy) | Legacy only |
| `dh-aes` | ECDH + AES-256-GCM | High security |

**Options:**
| Option | Description |
|--------|-------------|
| `--recipient, -r <name>` | Recipient's key name |
| `--algo, -a <algorithm>` | Encryption algorithm |
| `--output, -o <path>` | Output file path |
| `--sender, -s <name>` | Sender name (for proof) |
| `--no-visual` | Disable visual progress |

**Output Files:**
- `<file>.enc` - Encrypted file
- `<file>.enc.key` - ECC-encrypted symmetric key
- `<file>.enc.proof` - Encryption certificate

---

### Decrypt a File

Decrypt an ECC-encrypted file.

```bash
# Interactive mode (select your key)
node src/cli/index.js decrypt myfile.txt.enc

# Specify your private key
node src/cli/index.js decrypt myfile.txt.enc --key "MyKey"

# With passphrase (if key is protected)
node src/cli/index.js decrypt myfile.txt.enc --key "MyKey" --passphrase "mySecret"

# Specify output location
node src/cli/index.js decrypt document.pdf.enc \
  --key "MyKey" \
  --output ./decrypted/document.pdf
```

**Options:**
| Option | Description |
|--------|-------------|
| `--key, -k <name>` | Your private key name |
| `--passphrase, -p <pass>` | Key passphrase |
| `--output, -o <path>` | Output file path |
| `--key-package <path>` | Path to key package file |
| `--no-visual` | Disable visual progress |

---

## ✅ Verification Commands

### Verify Encrypted File

Verify the integrity of an encrypted file.

```bash
# Basic verification
node src/cli/index.js verify myfile.txt.enc

# Detailed verification with proof display
node src/cli/index.js verify myfile.txt.enc --detailed

# Check against original file
node src/cli/index.js verify myfile.txt.enc --original myfile.txt
```

**Options:**
| Option | Description |
|--------|-------------|
| `--detailed, -d` | Show detailed verification |
| `--original, -o <path>` | Path to original file |
| `--proof, -p <path>` | Path to proof file |

---

### View Encryption History

View history of encryption operations.

```bash
# View last 10 operations
node src/cli/index.js history

# View specific number of entries
node src/cli/index.js history --limit 20

# Filter by type
node src/cli/index.js history --type encryption

# Filter by date
node src/cli/index.js history --date 2024-12-29
```

**Options:**
| Option | Description |
|--------|-------------|
| `--limit, -l <n>` | Number of entries to show |
| `--type, -t <type>` | Filter: `encryption`, `decryption`, `all` |
| `--date, -d <date>` | Filter by date (YYYY-MM-DD) |

---

### View Proof Certificate

Display a detailed encryption proof certificate.

```bash
# View proof for encrypted file
node src/cli/index.js proof myfile.txt.enc.proof

# ASCII art visualization
node src/cli/index.js proof myfile.txt.enc.proof --visual

# Export proof as JSON
node src/cli/index.js proof myfile.txt.enc.proof --export ./proof.json
```

**Options:**
| Option | Description |
|--------|-------------|
| `--visual, -v` | ASCII art display |
| `--export, -e <path>` | Export proof to file |

---

## 📤 Transfer Commands

### Send an Encrypted File

Send an encrypted file to a remote server via WebSocket.

```bash
# Send to remote server
node src/cli/index.js send myfile.txt.enc --to ws://server:8081

# With authentication
node src/cli/index.js send myfile.txt.enc \
  --to ws://server:8081 \
  --auth-key "your-auth-token"

# Resume interrupted transfer
node src/cli/index.js send myfile.txt.enc \
  --to ws://server:8081 \
  --resume
```

**Options:**
| Option | Description |
|--------|-------------|
| `--to, -t <url>` | WebSocket server URL |
| `--auth-key, -a <key>` | Authentication key |
| `--resume` | Resume interrupted transfer |
| `--chunk-size <size>` | Chunk size in KB |

---

### Receive Files

Start a receiving server for incoming transfers.

```bash
# Start receiver on default port (8081)
node src/cli/index.js receive

# Specify port
node src/cli/index.js receive --listen 9000

# Specify output directory
node src/cli/index.js receive --output ./received

# With authentication required
node src/cli/index.js receive --listen 8081 --require-auth
```

**Options:**
| Option | Description |
|--------|-------------|
| `--listen, -l <port>` | Port to listen on |
| `--output, -o <path>` | Output directory |
| `--require-auth` | Require authentication |

---

### View Transfer History

View history of file transfers.

```bash
# View all transfers
node src/cli/index.js transfers

# View only sent files
node src/cli/index.js transfers --type sent

# View only received files  
node src/cli/index.js transfers --type received
```

**Options:**
| Option | Description |
|--------|-------------|
| `--type, -t <type>` | Filter: `sent`, `received`, `all` |
| `--limit, -l <n>` | Number of entries |

---

## 📊 Status & Monitoring Commands

### View System Status

View encryption statistics and system status.

```bash
# View current status
node src/cli/index.js status

# Filter by days
node src/cli/index.js status --days 30

# JSON output
node src/cli/index.js status --json
```

**Options:**
| Option | Description |
|--------|-------------|
| `--days, -d <n>` | Stats for last N days |
| `--json` | Output as JSON |

---

### Monitor in Real-Time

Watch encryption operations in real-time.

```bash
# Start real-time monitor
node src/cli/index.js monitor

# Press Ctrl+C to stop
```

---

### Test Cryptographic Algorithms

Test all encryption algorithms.

```bash
# Test all algorithms
node src/cli/index.js test-crypto

# Test specific algorithm
node src/cli/index.js test-crypto --ecc    # Test ECC only
node src/cli/index.js test-crypto --aes    # Test AES only
node src/cli/index.js test-crypto --des    # Test 3DES only
node src/cli/index.js test-crypto --dh     # Test ECDH only
```

**Options:**
| Option | Description |
|--------|-------------|
| `--ecc` | Test ECC key encryption |
| `--aes` | Test AES file encryption |
| `--des` | Test 3DES encryption |
| `--dh` | Test ECDH key exchange |

---

### Verify Audit Chain

Verify the integrity of audit logs.

```bash
# Verify today's audit chain
node src/cli/index.js verify-audit

# Verify specific date
node src/cli/index.js verify-audit --date 2024-12-29
```

**Options:**
| Option | Description |
|--------|-------------|
| `--date, -d <date>` | Date to verify (YYYY-MM-DD) |

---

## 🖥️ Server Commands

### Start the Server

Start both HTTP and WebSocket servers.

```bash
# Start server
npm start

# Or directly
node src/index.js
```

**Server Endpoints:**
- HTTP API: `http://localhost:8080/api`
- WebSocket: `ws://localhost:8081`
- Admin Dashboard: `http://localhost:8080/admin`

---

## 🔧 Global Options

These options work with most commands:

| Option | Description |
|--------|-------------|
| `--help, -h` | Show command help |
| `--version, -V` | Show version |
| `--quiet, -q` | Minimal output |
| `--key-path <path>` | Custom key storage path |

---

## 📋 Complete Workflow Example

### Scenario: Alice sends encrypted file to Bob

**Step 1: Bob generates his key pair**
```bash
node src/cli/index.js keygen --name "Bob" --passphrase "bobsSecret"
```

**Step 2: Bob exports and shares his public key**
```bash
node src/cli/index.js export-key --name "Bob" --output ./bob_public.pub
# Share bob_public.pub with Alice
```

**Step 3: Alice imports Bob's public key**
```bash
node src/cli/index.js import-key --file ./bob_public.pub --name "Bob"
```

**Step 4: Alice encrypts file for Bob**
```bash
node src/cli/index.js encrypt secret_document.pdf \
  --recipient "Bob" \
  --algo aes-256 \
  --sender "Alice"
```

**Step 5: Alice sends encrypted file to Bob**
```bash
# Option A: Direct transfer
node src/cli/index.js send secret_document.pdf.enc --to ws://bob-server:8081

# Option B: Share files manually
# Share: secret_document.pdf.enc, secret_document.pdf.enc.key
```

**Step 6: Bob decrypts the file**
```bash
node src/cli/index.js decrypt secret_document.pdf.enc \
  --key "Bob" \
  --passphrase "bobsSecret"
```

**Step 7: Bob verifies the file**
```bash
node src/cli/index.js verify secret_document.pdf.enc --detailed
```

---

## 🛠️ Troubleshooting

### Common Issues

**"Key not found"**
```bash
# Check available keys
node src/cli/index.js keyinfo
```

**"Decryption failed"**
```bash
# Ensure you have the correct private key
# Check if key package (.key) file exists alongside encrypted file
```

**"Module not found"**
```bash
# Install dependencies
npm install
```

---

## 📚 More Information

- **Project README**: See `README.md`
- **API Documentation**: Start server and visit `/api`
- **Project Specification**: See `Project.md`
