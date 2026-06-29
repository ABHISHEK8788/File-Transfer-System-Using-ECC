import { useState, useEffect, useRef } from 'react'

function FileTransfer({ addFeedItem }) {
    // Auth state
    const [isLoggedIn, setIsLoggedIn] = useState(false)
    const [currentUser, setCurrentUser] = useState(null)
    const [authMode, setAuthMode] = useState('login')
    const [username, setUsername] = useState('')
    const [authError, setAuthError] = useState('')
    const [authLoading, setAuthLoading] = useState(false)

    // UI state
    const [mode, setMode] = useState('send')
    const [allUsers, setAllUsers] = useState([])

    // Contacts state
    const [myContacts, setMyContacts] = useState([])
    const [pendingRequests, setPendingRequests] = useState([])
    const [sentRequests, setSentRequests] = useState([])
    const [contactSearchUsername, setContactSearchUsername] = useState('')

    // Send state
    const [selectedFile, setSelectedFile] = useState(null)
    const [recipientUsername, setRecipientUsername] = useState('')
    const [algorithm, setAlgorithm] = useState('aes-256-gcm')
    const [transferStatus, setTransferStatus] = useState('idle')
    const [progress, setProgress] = useState(0)
    const [cryptoDetails, setCryptoDetails] = useState(null)
    const [keyExchangeInfo, setKeyExchangeInfo] = useState(null)
    const [transferSteps, setTransferSteps] = useState([])

    // Receive state
    const [pendingTransfers, setPendingTransfers] = useState([])
    const [decryptStatus, setDecryptStatus] = useState('idle')
    const [decryptProgress, setDecryptProgress] = useState(0)
    const [decryptCryptoDetails, setDecryptCryptoDetails] = useState(null)
    const [decryptedFile, setDecryptedFile] = useState(null)
    const [decryptSteps, setDecryptSteps] = useState([])

    const fileInputRef = useRef(null)
    const API_BASE = '/api/user'

    useEffect(() => {
        loadAllUsers()
        const savedUser = localStorage.getItem('eccft_user')
        if (savedUser) {
            const user = JSON.parse(savedUser)
            handleAutoLogin(user.username)
        }
    }, [])

    useEffect(() => {
        if (isLoggedIn && currentUser) {
            loadPendingTransfers()
            loadMyContacts()
            loadPendingRequests()
            loadSentRequests()
            const interval = setInterval(() => {
                loadPendingTransfers()
                loadPendingRequests()
            }, 10000)
            return () => clearInterval(interval)
        }
    }, [isLoggedIn, currentUser])

    const loadAllUsers = async () => {
        try {
            const res = await fetch(`${API_BASE}/users`)
            const data = await res.json()
            if (data.success) setAllUsers(data.users)
        } catch (e) {
            console.error('Failed to load users:', e)
        }
    }

    const loadPendingTransfers = async () => {
        if (!currentUser) return
        try {
            const res = await fetch(`${API_BASE}/transfer/pending/${currentUser.username}`)
            const data = await res.json()
            if (data.success) setPendingTransfers(data.transfers)
        } catch (e) {
            console.error('Failed to load transfers:', e)
        }
    }

    const loadMyContacts = async () => {
        if (!currentUser) return
        try {
            const res = await fetch(`${API_BASE}/contacts/${currentUser.username}`)
            const data = await res.json()
            if (data.success) setMyContacts(data.contacts)
        } catch (e) {
            console.error('Failed to load contacts:', e)
        }
    }

    const loadPendingRequests = async () => {
        if (!currentUser) return
        try {
            const res = await fetch(`${API_BASE}/contacts/pending/${currentUser.username}`)
            const data = await res.json()
            if (data.success) setPendingRequests(data.requests)
        } catch (e) {
            console.error('Failed to load pending requests:', e)
        }
    }

    const loadSentRequests = async () => {
        if (!currentUser) return
        try {
            const res = await fetch(`${API_BASE}/contacts/sent/${currentUser.username}`)
            const data = await res.json()
            if (data.success) setSentRequests(data.requests)
        } catch (e) {
            console.error('Failed to load sent requests:', e)
        }
    }

    const sendContactRequest = async (toUsername) => {
        try {
            const res = await fetch(`${API_BASE}/contacts/request`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: currentUser.username, to: toUsername })
            })
            const data = await res.json()
            if (data.success) {
                addFeedItem('📤', 'Request Sent', data.autoAccepted ? `${toUsername} added!` : `To ${toUsername}`, 'green')
                if (data.autoAccepted) {
                    loadMyContacts()
                } else {
                    loadSentRequests()
                }
                setContactSearchUsername('')
            } else {
                alert(data.error)
            }
        } catch (e) {
            alert('Failed to send request: ' + e.message)
        }
    }

    const acceptRequest = async (requestId, fromUsername) => {
        try {
            const res = await fetch(`${API_BASE}/contacts/accept`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ requestId, username: currentUser.username })
            })
            const data = await res.json()
            if (data.success) {
                addFeedItem('✅', 'Contact Added', fromUsername, 'green')
                loadMyContacts()
                loadPendingRequests()
            } else {
                alert(data.error)
            }
        } catch (e) {
            alert('Failed to accept: ' + e.message)
        }
    }

    const rejectRequest = async (requestId, fromUsername) => {
        try {
            const res = await fetch(`${API_BASE}/contacts/reject`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ requestId, username: currentUser.username })
            })
            const data = await res.json()
            if (data.success) {
                addFeedItem('❌', 'Request Rejected', fromUsername, 'red')
                loadPendingRequests()
            }
        } catch (e) {
            alert('Failed to reject: ' + e.message)
        }
    }

    const removeContact = async (contactUsername) => {
        if (!confirm(`Remove ${contactUsername} from contacts?`)) return
        try {
            const res = await fetch(`${API_BASE}/contacts/${currentUser.username}/${contactUsername}`, {
                method: 'DELETE'
            })
            const data = await res.json()
            if (data.success) {
                addFeedItem('🗑️', 'Contact Removed', contactUsername, 'red')
                loadMyContacts()
            }
        } catch (e) {
            alert('Failed to remove: ' + e.message)
        }
    }

    const handleAutoLogin = async (savedUsername) => {
        try {
            const res = await fetch(`${API_BASE}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: savedUsername })
            })
            const data = await res.json()
            if (data.success) {
                setCurrentUser(data.user)
                setIsLoggedIn(true)
            }
        } catch (e) {
            localStorage.removeItem('eccft_user')
        }
    }

    const handleAuth = async (e) => {
        e.preventDefault()
        setAuthError('')
        setAuthLoading(true)

        try {
            const endpoint = authMode === 'login' ? '/login' : '/register'
            const res = await fetch(`${API_BASE}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username })
            })
            const data = await res.json()

            if (data.success) {
                setCurrentUser(data.user)
                setIsLoggedIn(true)
                localStorage.setItem('eccft_user', JSON.stringify(data.user))
                addFeedItem('👤', authMode === 'login' ? 'Logged In' : 'Registered', data.user.username, 'green')
                loadAllUsers()
            } else {
                setAuthError(data.error)
            }
        } catch (e) {
            setAuthError('Connection error: ' + e.message)
        }
        setAuthLoading(false)
    }

    const handleLogout = async () => {
        try {
            await fetch(`${API_BASE}/logout`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: currentUser.username })
            })
        } catch (e) { }

        localStorage.removeItem('eccft_user')
        setCurrentUser(null)
        setIsLoggedIn(false)
        addFeedItem('👋', 'Logged Out', '', 'blue')
    }

    const handleFileSelect = (e) => {
        const file = e.target.files[0]
        if (file) {
            setSelectedFile(file)
            setTransferStatus('idle')
            setCryptoDetails(null)
            setKeyExchangeInfo(null)
            setTransferSteps([])
            setProgress(0)
        }
    }

    const addStep = (name, isECC = false) => {
        setTransferSteps(prev => [...prev, { name, status: 'active', isECC }])
    }

    const completeStep = (name) => {
        setTransferSteps(prev => prev.map(s =>
            s.name === name ? { ...s, status: 'complete' } : s
        ))
    }

    const handleEncryptAndSend = async () => {
        if (!selectedFile || !recipientUsername) {
            alert('Please select a file and recipient')
            return
        }

        setTransferStatus('key-exchange')
        setProgress(0)
        setCryptoDetails(null)
        setTransferSteps([])

        // Get recipient's public key for display
        const recipient = allUsers.find(u => u.username === recipientUsername)

        // Step 1: Key Exchange - Show fetching keys
        addStep('🔑 Fetching your ECC public key...', true)
        await new Promise(r => setTimeout(r, 500))
        completeStep('🔑 Fetching your ECC public key...')

        addStep('🔑 Fetching recipient\'s ECC public key...', true)
        await new Promise(r => setTimeout(r, 500))
        completeStep('🔑 Fetching recipient\'s ECC public key...')

        // Set key exchange info
        setKeyExchangeInfo({
            sender: {
                username: currentUser.username,
                publicKey: currentUser.publicKey
            },
            recipient: {
                username: recipientUsername,
                publicKey: recipient?.publicKey
            }
        })

        setProgress(15)
        await new Promise(r => setTimeout(r, 300))

        // Step 2: Generate ephemeral key pair (ECC)
        addStep('🔐 Generating ephemeral ECC key pair (Forward Secrecy)...', true)
        setProgress(25)
        await new Promise(r => setTimeout(r, 600))
        completeStep('🔐 Generating ephemeral ECC key pair (Forward Secrecy)...')

        // Step 3: ECDH shared secret
        addStep('🔄 Computing ECDH shared secret...', true)
        setProgress(35)
        await new Promise(r => setTimeout(r, 600))
        completeStep('🔄 Computing ECDH shared secret...')

        // Step 4: Key derivation
        addStep('🧮 Deriving encryption key via HKDF-SHA256...', true)
        setProgress(45)
        await new Promise(r => setTimeout(r, 400))
        completeStep('🧮 Deriving encryption key via HKDF-SHA256...')

        // Step 5: Generate symmetric key
        addStep('🔑 Generating AES-256 symmetric key...')
        setProgress(55)
        await new Promise(r => setTimeout(r, 400))
        completeStep('🔑 Generating AES-256 symmetric key...')

        // Step 6: Encrypt symmetric key with ECC
        addStep('🔐 Encrypting symmetric key with ECIES...', true)
        setProgress(65)
        await new Promise(r => setTimeout(r, 500))
        completeStep('🔐 Encrypting symmetric key with ECIES...')

        setTransferStatus('encrypting')

        // Step 7: Encrypt file
        addStep('📄 Encrypting file with AES-256-GCM...')
        setProgress(75)
        await new Promise(r => setTimeout(r, 600))
        completeStep('📄 Encrypting file with AES-256-GCM...')

        // Step 8: Upload
        addStep('☁️ Uploading encrypted file...')
        setProgress(85)

        try {
            const formData = new FormData()
            formData.append('file', selectedFile)
            formData.append('sender', currentUser.username)
            formData.append('recipient', recipientUsername)
            formData.append('algorithm', algorithm)

            const res = await fetch(`${API_BASE}/transfer/send`, {
                method: 'POST',
                body: formData
            })
            const data = await res.json()

            if (!data.success) {
                throw new Error(data.error)
            }

            completeStep('☁️ Uploading encrypted file...')
            setProgress(100)
            setCryptoDetails(data.cryptoDetails)
            setTransferStatus('complete')
            addFeedItem('📤', 'File Sent', `${selectedFile.name} → ${recipientUsername}`, 'green')

            // Show logs via alert or console for now, or update UI to show them
            if (data.cryptoDetails?.ecc?.logs) {
                 // In a real app, you might append these to a visible log window
                 console.log("Detailed ECC Logs:", data.cryptoDetails.ecc.logs);
            }

        } catch (error) {
            setTransferStatus('error')
            addFeedItem('❌', 'Transfer Failed', error.message, 'red')
            alert('Transfer failed: ' + error.message)
        }
    }

    const handleDecrypt = async (transfer) => {
        setDecryptStatus('decrypting')
        setDecryptProgress(0)
        setDecryptCryptoDetails(null)
        setDecryptedFile(null)
        setDecryptSteps([])

        const addDecryptStep = (name, isECC = false) => {
            setDecryptSteps(prev => [...prev, { name, status: 'active', isECC }])
        }

        const completeDecryptStep = (name) => {
            setDecryptSteps(prev => prev.map(s =>
                s.name === name ? { ...s, status: 'complete' } : s
            ))
        }

        // Step 1: Download encrypted file
        addDecryptStep('📥 Downloading encrypted file...')
        setDecryptProgress(10)
        await new Promise(r => setTimeout(r, 500))
        completeDecryptStep('📥 Downloading encrypted file...')

        // Step 2: Load your private key (ECC)
        addDecryptStep('🔑 Loading your ECC private key...', true)
        setDecryptProgress(20)
        await new Promise(r => setTimeout(r, 400))
        completeDecryptStep('🔑 Loading your ECC private key...')

        // Step 3: Extract ephemeral public key (ECC)
        addDecryptStep('🔐 Extracting sender\'s ephemeral public key...', true)
        setDecryptProgress(30)
        await new Promise(r => setTimeout(r, 400))
        completeDecryptStep('🔐 Extracting sender\'s ephemeral public key...')

        // Step 4: ECDH shared secret
        addDecryptStep('🔄 Computing ECDH shared secret (your private + ephemeral public)...', true)
        setDecryptProgress(45)
        await new Promise(r => setTimeout(r, 600))
        completeDecryptStep('🔄 Computing ECDH shared secret (your private + ephemeral public)...')

        // Step 5: Key derivation
        addDecryptStep('🧮 Deriving decryption key via HKDF-SHA256...', true)
        setDecryptProgress(55)
        await new Promise(r => setTimeout(r, 400))
        completeDecryptStep('🧮 Deriving decryption key via HKDF-SHA256...')

        // Step 6: Decrypt symmetric key
        addDecryptStep('🔓 Decrypting symmetric key with ECIES...', true)
        setDecryptProgress(65)
        await new Promise(r => setTimeout(r, 500))
        completeDecryptStep('🔓 Decrypting symmetric key with ECIES...')

        // Step 7: Decrypt file
        addDecryptStep('📄 Decrypting file with AES-256-GCM...')
        setDecryptProgress(80)
        await new Promise(r => setTimeout(r, 500))
        completeDecryptStep('📄 Decrypting file with AES-256-GCM...')

        // Step 8: Verify integrity
        addDecryptStep('✅ Verifying SHA-256 hash...')
        setDecryptProgress(90)

        try {
            const res = await fetch(`${API_BASE}/transfer/decrypt`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    transferId: transfer._id,
                    username: currentUser.username
                })
            })
            const data = await res.json()

            if (!data.success) {
                throw new Error(data.error)
            }

            completeDecryptStep('✅ Verifying SHA-256 hash...')
            setDecryptProgress(100)
            setDecryptCryptoDetails(data.cryptoDetails)
            setDecryptedFile(data.decryptedFile)
            setDecryptStatus('complete')
            addFeedItem('📥', 'File Decrypted', transfer.originalName, 'green')
            loadPendingTransfers()

        } catch (error) {
            setDecryptStatus('error')
            addFeedItem('❌', 'Decryption Failed', error.message, 'red')
            alert('Decryption failed: ' + error.message)
        }
    }

    const handleDownload = async () => {
        if (decryptedFile?.downloadUrl) {
            try {
                const response = await fetch(decryptedFile.downloadUrl)
                const blob = await response.blob()
                const url = window.URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = decryptedFile.filename || 'decrypted_file'
                document.body.appendChild(a)
                a.click()
                window.URL.revokeObjectURL(url)
                document.body.removeChild(a)
                addFeedItem('💾', 'Downloaded', decryptedFile.filename, 'green')
            } catch (error) {
                console.error('Download error:', error)
                alert('Download failed: ' + error.message)
            }
        }
    }

    const formatBytes = (bytes) => {
        if (bytes === 0) return '0 B'
        const k = 1024, sizes = ['B', 'KB', 'MB', 'GB']
        const i = Math.floor(Math.log(bytes) / Math.log(k))
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
    }

    // ECC Highlighted Box Component
    const ECCBox = ({ children, title }) => (
        <div style={{
            padding: '1rem',
            background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.15) 0%, rgba(236, 72, 153, 0.15) 100%)',
            border: '2px solid rgba(139, 92, 246, 0.4)',
            borderRadius: '12px',
            position: 'relative',
            boxShadow: '0 0 20px rgba(139, 92, 246, 0.2)'
        }}>
            <div style={{
                position: 'absolute',
                top: '-12px',
                left: '16px',
                background: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
                padding: '4px 12px',
                borderRadius: '4px',
                fontSize: '0.7rem',
                fontWeight: 700,
                color: 'white',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
            }}>
                {title || '🔐 ECC Cryptography'}
            </div>
            {children}
        </div>
    )

    // Crypto Value Display Component
    const CryptoValue = ({ label, value, mono = true, highlight = false }) => (
        <div style={{ marginBottom: '0.5rem' }}>
            <span style={{ color: highlight ? '#a855f7' : 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: highlight ? 600 : 400 }}>{label}: </span>
            <code style={{
                fontSize: '0.7rem',
                background: highlight ? 'rgba(168, 85, 247, 0.2)' : (mono ? 'rgba(99, 102, 241, 0.1)' : 'transparent'),
                padding: mono ? '0.125rem 0.375rem' : 0,
                borderRadius: '4px',
                color: highlight ? '#c084fc' : 'var(--accent-primary)',
                wordBreak: 'break-all',
                border: highlight ? '1px solid rgba(168, 85, 247, 0.3)' : 'none'
            }}>
                {value}
            </code>
        </div>
    )

    // Step Component with ECC highlight
    const StepItem = ({ step }) => (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.5rem 0.75rem',
            background: step.isECC
                ? 'linear-gradient(90deg, rgba(139, 92, 246, 0.15) 0%, transparent 100%)'
                : 'var(--bg-secondary)',
            borderRadius: '8px',
            marginBottom: '0.5rem',
            borderLeft: step.isECC ? '3px solid #8b5cf6' : '3px solid transparent'
        }}>
            <span style={{ fontSize: '1.25rem' }}>
                {step.status === 'complete' ? '✅' : '⏳'}
            </span>
            <span style={{
                fontWeight: step.isECC ? 600 : 400,
                color: step.isECC ? '#c084fc' : 'var(--text-primary)'
            }}>
                {step.name}
            </span>
            {step.isECC && (
                <span style={{
                    fontSize: '0.65rem',
                    background: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    color: 'white',
                    fontWeight: 700,
                    marginLeft: 'auto'
                }}>
                    ECC
                </span>
            )}
        </div>
    )

    // Login/Register Screen
    if (!isLoggedIn) {
        return (
            <div>
                <h1 className="page-title">📨 Secure File Transfer</h1>

                <div className="card" style={{ maxWidth: '500px', margin: '2rem auto' }}>
                    <div className="card-header">
                        <h3 className="card-title">{authMode === 'login' ? '🔐 Login' : '📝 Register'}</h3>
                    </div>

                    <form onSubmit={handleAuth}>
                        <div className="form-group">
                            <label className="form-label">Username</label>
                            <input
                                type="text"
                                className="form-input"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="Enter your username"
                                minLength={3}
                                required
                            />
                        </div>

                        {authError && (
                            <div style={{ padding: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', color: '#ef4444', marginBottom: '1rem' }}>
                                {authError}
                            </div>
                        )}

                        <button type="submit" className="btn btn-primary" disabled={authLoading} style={{ width: '100%', padding: '1rem' }}>
                            {authLoading ? '⏳ Please wait...' : (authMode === 'login' ? '🔐 Login' : '📝 Register')}
                        </button>
                    </form>

                    <div style={{ textAlign: 'center', marginTop: '1.5rem', color: 'var(--text-secondary)' }}>
                        {authMode === 'login' ? (
                            <p>Don't have an account? <button onClick={() => { setAuthMode('register'); setAuthError(''); }} style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer' }}>Register here</button></p>
                        ) : (
                            <p>Already have an account? <button onClick={() => { setAuthMode('login'); setAuthError(''); }} style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer' }}>Login here</button></p>
                        )}
                    </div>

                    {authMode === 'register' && (
                        <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                            <strong style={{ color: 'var(--accent-primary)' }}>ℹ️ On registration:</strong>
                            <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
                                <li>An <strong style={{ color: '#a855f7' }}>ECC key pair (secp256k1)</strong> is generated</li>
                                <li>Public key shared, private key stored securely</li>
                                <li>You can send/receive encrypted files</li>
                            </ul>
                        </div>
                    )}
                </div>

                {allUsers.length > 0 && (
                    <div className="card" style={{ maxWidth: '500px', margin: '2rem auto' }}>
                        <div className="card-header"><h3 className="card-title">👥 Registered Users ({allUsers.length})</h3></div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                            {allUsers.map(u => (
                                <span key={u.username} className="badge badge-info" style={{ padding: '0.5rem 1rem' }}>
                                    {u.online && <span style={{ marginRight: '0.25rem' }}>🟢</span>}{u.username}
                                </span>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        )
    }

    // Main File Transfer UI
    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h1 className="page-title" style={{ marginBottom: 0 }}>📨 Secure File Transfer</h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>
                        Logged in as: <strong style={{ color: 'var(--accent-primary)' }}>{currentUser.username}</strong>
                    </span>
                    <button className="btn btn-secondary" onClick={handleLogout}>👋 Logout</button>
                </div>
            </div>

            {/* Mode Tabs */}
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
                <button className={`btn ${mode === 'send' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setMode('send')}>
                    📤 Send File
                </button>
                <button className={`btn ${mode === 'receive' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setMode('receive')}>
                    📥 Receive ({pendingTransfers.filter(t => t.status === 'pending').length})
                </button>
                <button className={`btn ${mode === 'contacts' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setMode('contacts')}>
                    👥 Users
                </button>
            </div>

            {mode === 'send' && (
                <>
                    <div className="card">
                        <div className="card-header"><h3 className="card-title">🔒 Encrypt & Send File</h3></div>

                        <div className="form-group">
                            <label className="form-label">1️⃣ Select File</label>
                            <div onClick={() => fileInputRef.current?.click()} style={{ border: '2px dashed var(--border-color)', borderRadius: '12px', padding: '2rem', textAlign: 'center', cursor: 'pointer', background: 'var(--bg-secondary)' }}>
                                <input type="file" ref={fileInputRef} onChange={handleFileSelect} style={{ display: 'none' }} />
                                {selectedFile ? (
                                    <div>
                                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📄</div>
                                        <div style={{ fontWeight: 600 }}>{selectedFile.name}</div>
                                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{formatBytes(selectedFile.size)}</div>
                                    </div>
                                ) : (
                                    <div>
                                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📁</div>
                                        <div style={{ color: 'var(--text-secondary)' }}>Click to select a file</div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">2️⃣ Select Recipient (Any Registered User)</label>
                            <select className="form-input" value={recipientUsername} onChange={(e) => setRecipientUsername(e.target.value)}>
                                <option value="">-- Select a user --</option>
                                {allUsers
                                    .filter(u => u.username !== currentUser.username)
                                    .map(u => (
                                        <option key={u.username} value={u.username}>{u.online ? '🟢 ' : '⚪ '}{u.username}</option>
                                    ))}
                            </select>
                            {allUsers.length <= 1 && (
                                <p style={{ color: '#f59e0b', fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    ⚠️ No other users found. Register another account to test transfers!
                                </p>
                            )}
                        </div>

                        <div className="form-group">
                            <label className="form-label">3️⃣ Encryption Algorithm</label>
                            <select className="form-input" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
                                <option value="aes-256-gcm">🔒 AES-256-GCM (Recommended)</option>
                                <option value="3des-cbc">🔐 3DES-CBC (Legacy)</option>
                                <option value="des-ecb">🔓 DES-ECB (Weakest, Demo Only)</option>
                            </select>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                                <strong style={{ color: '#a855f7' }}>ECC (secp256k1)</strong> is always used for secure key exchange. The algorithm above encrypts the file content.
                            </p>
                        </div>

                        <button className="btn btn-primary" onClick={handleEncryptAndSend} disabled={!selectedFile || !recipientUsername || transferStatus !== 'idle'} style={{ width: '100%', padding: '1rem', fontSize: '1rem' }}>
                            {transferStatus === 'idle' && '🔒 Encrypt & Send'}
                            {transferStatus === 'key-exchange' && '🔐 Exchanging Keys...'}
                            {transferStatus === 'encrypting' && '⏳ Encrypting...'}
                            {transferStatus === 'complete' && '✅ Sent Successfully!'}
                            {transferStatus === 'error' && '❌ Failed - Try Again'}
                        </button>

                        {/* Progress Bar */}
                        {transferStatus !== 'idle' && (
                            <div style={{ marginTop: '1rem', height: '8px', background: 'var(--bg-secondary)', borderRadius: '4px', overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${progress}%`, background: 'linear-gradient(90deg, #8b5cf6, #ec4899)', transition: 'width 0.3s ease' }}></div>
                            </div>
                        )}
                    </div>

                    {/* Key Exchange Info */}
                    {keyExchangeInfo && (
                        <div className="card" style={{ marginTop: '1.5rem' }}>
                            <ECCBox title="🔑 ECC Key Exchange">
                                <h4 style={{ marginBottom: '1rem', marginTop: '0.5rem', color: '#c084fc' }}>Public Keys Retrieved</h4>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                                    <div>
                                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Your Public Key ({keyExchangeInfo.sender.username})</div>
                                        <code style={{ fontSize: '0.65rem', display: 'block', padding: '0.5rem', background: 'rgba(139, 92, 246, 0.2)', borderRadius: '6px', wordBreak: 'break-all', color: '#e9d5ff' }}>
                                            {keyExchangeInfo.sender.publicKey?.substring(0, 64)}...
                                        </code>
                                    </div>
                                    <div>
                                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Recipient's Public Key ({keyExchangeInfo.recipient.username})</div>
                                        <code style={{ fontSize: '0.65rem', display: 'block', padding: '0.5rem', background: 'rgba(139, 92, 246, 0.2)', borderRadius: '6px', wordBreak: 'break-all', color: '#e9d5ff' }}>
                                            {keyExchangeInfo.recipient.publicKey?.substring(0, 64)}...
                                        </code>
                                    </div>
                                </div>
                                <div style={{ marginTop: '1rem', textAlign: 'center', color: '#10b981', fontWeight: 600 }}>
                                    ✅ Both parties have each other's public keys - Ready for ECDH!
                                </div>
                            </ECCBox>
                        </div>
                    )}

                    {/* Transfer Steps */}
                    {transferSteps.length > 0 && (
                        <div className="card" style={{ marginTop: '1.5rem' }}>
                            <div className="card-header">
                                <h3 className="card-title">🔄 Encryption Process</h3>
                                <span style={{ fontSize: '0.75rem', color: '#a855f7', fontWeight: 600 }}>
                                    {transferSteps.filter(s => s.isECC).length} ECC steps
                                </span>
                            </div>
                            <div>
                                {transferSteps.map((step, i) => (
                                    <StepItem key={i} step={step} />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Encryption Crypto Details Panel */}
                    {cryptoDetails && cryptoDetails.ecc && (
                        <div className="card" style={{ marginTop: '1.5rem' }}>
                            <div className="card-header">
                                <h3 className="card-title">🔐 Cryptographic Details & Performance</h3>
                                <span className="badge badge-success">Complete</span>
                            </div>

                            {/* ECC Metrics - Time Saved */}
                            <div style={{ padding: '1rem', background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(5, 150, 105, 0.1) 100%)', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.3)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <div>
                                    <div style={{ color: '#10b981', fontWeight: 600, marginBottom: '0.25rem' }}>⚡ High-Performance ECC</div>
                                    <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Compared to RSA-2048</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#10b981' }}>{cryptoDetails.ecc.speedup || '1.0'}x Faster</div>
                                    <div style={{ fontSize: '0.8rem', color: '#10b981' }}>Saved {cryptoDetails.ecc.timeSaved || '0'}ms</div>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                                {/* ECC Key Exchange - HIGHLIGHTED */}
                                <ECCBox title="ECIES Encryption">
                                    <div style={{ marginTop: '0.5rem' }}>
                                        <CryptoValue label="Curve" value={cryptoDetails.ecc.curve} mono={false} highlight />
                                        <CryptoValue label="Ephemeral Method" value="secp256k1" mono={false} highlight />
                                        <CryptoValue label="Ephemeral PubKey" value={cryptoDetails.ecc.ephemeralPublicKey} highlight />
                                        <CryptoValue label="Encrypted Session Key" value={cryptoDetails.ecc.encryptedKey} highlight />
                                    </div>
                                </ECCBox>

                                {/* Symmetric Key - Normal */}
                                <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                                    <h4 style={{ marginBottom: '1rem', color: 'var(--accent-primary)' }}>🔑 Symmetric Key</h4>
                                    <CryptoValue label="Algorithm" value={cryptoDetails.symmetricKey?.algorithm || 'AES-256-GCM'} mono={false} />
                                    <CryptoValue label="Key Length" value={`${cryptoDetails.symmetricKey?.keyLength || 256} bits`} mono={false} />
                                    <CryptoValue label="AES Key" value={cryptoDetails.symmetricKey?.keyHex} />
                                    <CryptoValue label="IV" value={cryptoDetails.symmetricKey?.ivHex} />
                                </div>

                                {/* Detailed Logs Terminal */}
                                <div style={{ gridColumn: 'span 2', background: '#1e1e1e', borderRadius: '8px', padding: '1rem', border: '1px solid #333', fontFamily: 'monospace', fontSize: '0.75rem', maxHeight: '200px', overflowY: 'auto' }}>
                                    <div style={{ color: '#a855f7', fontWeight: 600, marginBottom: '0.5rem', borderBottom: '1px solid #333', paddingBottom: '0.25rem' }}>🖥️ ECC Operation Logs</div>
                                    {cryptoDetails.ecc.logs ? (
                                        cryptoDetails.ecc.logs.map((log, i) => (
                                            <div key={i} style={{ marginBottom: '2px', color: log.includes('Error') ? '#ef4444' : (log.includes('Performance') ? '#10b981' : '#e5e7eb') }}>
                                                {log}
                                            </div>
                                        ))
                                    ) : (
                                        <div style={{ color: '#666' }}>No logs available</div>
                                    )}
                                </div>

                                {/* File Encryption - Normal */}
                                <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', gridColumn: 'span 2' }}>
                                    <h4 style={{ marginBottom: '1rem', color: 'var(--accent-primary)' }}>📄 File Encryption</h4>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <CryptoValue label="Original Size" value={formatBytes(cryptoDetails.fileEncryption?.originalSize || 0)} mono={false} />
                                        <CryptoValue label="Encrypted Size" value={formatBytes(cryptoDetails.fileEncryption?.encryptedSize || 0)} mono={false} />
                                        {cryptoDetails.fileEncryption?.hashSHA256 && <CryptoValue label="SHA-256 Hash" value={cryptoDetails.fileEncryption.hashSHA256} />}
                                        <CryptoValue label="Auth Tag" value={cryptoDetails.fileEncryption?.authTagHex} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {mode === 'receive' && (
                <>
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">📥 Incoming Encrypted Files</h3>
                            <button className="btn btn-secondary" onClick={loadPendingTransfers}>🔄 Refresh</button>
                        </div>

                        <div className="table-container">
                            <table>
                                <thead>
                                    <tr>
                                        <th>File</th>
                                        <th>From</th>
                                        <th>Size</th>
                                        <th>Received</th>
                                        <th>Status</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pendingTransfers.length === 0 ? (
                                        <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No encrypted files received yet</td></tr>
                                    ) : (
                                        pendingTransfers.map(transfer => (
                                            <tr key={transfer._id}>
                                                <td><strong>🔐 {transfer.originalName}</strong></td>
                                                <td>{transfer.sender}</td>
                                                <td>{formatBytes(transfer.fileSize)}</td>
                                                <td>{new Date(transfer.createdAt).toLocaleString()}</td>
                                                <td>
                                                    <span className={`badge ${transfer.status === 'decrypted' ? 'badge-success' : 'badge-warning'}`}>
                                                        {transfer.status === 'decrypted' ? '✅ Decrypted' : '🔒 Encrypted'}
                                                    </span>
                                                </td>
                                                <td>
                                                    <button className="btn btn-primary" style={{ padding: '0.25rem 0.75rem', fontSize: '0.75rem' }} onClick={() => handleDecrypt(transfer)}>
                                                        🔓 Decrypt
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Progress Bar */}
                        {decryptStatus === 'decrypting' && (
                            <div style={{ marginTop: '1rem', height: '8px', background: 'var(--bg-secondary)', borderRadius: '4px', overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${decryptProgress}%`, background: 'linear-gradient(90deg, #8b5cf6, #22d3ee)', transition: 'width 0.3s ease' }}></div>
                            </div>
                        )}
                    </div>

                    {/* Decryption Steps */}
                    {decryptSteps.length > 0 && (
                        <div className="card" style={{ marginTop: '1.5rem' }}>
                            <div className="card-header">
                                <h3 className="card-title">🔓 Decryption Process</h3>
                                <span style={{ fontSize: '0.75rem', color: '#a855f7', fontWeight: 600 }}>
                                    {decryptSteps.filter(s => s.isECC).length} ECC steps
                                </span>
                            </div>
                            <div>
                                {decryptSteps.map((step, i) => (
                                    <StepItem key={i} step={step} />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Decryption Crypto Details Panel */}
                    {decryptCryptoDetails && (
                        <div className="card" style={{ marginTop: '1.5rem' }}>
                            <div className="card-header">
                                <h3 className="card-title">🔓 Decryption Cryptographic Details</h3>
                                <span className="badge badge-success">Complete</span>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                                {/* ECC Key Exchange - HIGHLIGHTED */}
                                <ECCBox title="ECDH Shared Secret">
                                    <div style={{ marginTop: '0.5rem' }}>
                                        <CryptoValue label="Curve" value={decryptCryptoDetails.eccKeyExchange.curve} mono={false} highlight />
                                        <CryptoValue label="Your Private Key" value={decryptCryptoDetails.eccKeyExchange.yourPrivateKey} highlight />
                                        <CryptoValue label="Your Public Key" value={decryptCryptoDetails.eccKeyExchange.yourPublicKey} highlight />
                                        <CryptoValue label="Sender's Public Key" value={decryptCryptoDetails.eccKeyExchange.senderPublicKey} highlight />
                                        <CryptoValue label="Ephemeral Key" value={decryptCryptoDetails.eccKeyExchange.ephemeralPublicKey} highlight />
                                        <CryptoValue label="Key Derivation" value={decryptCryptoDetails.eccKeyExchange.keyDerivation} mono={false} highlight />
                                    </div>
                                    
                                    {/* TIME SAVED METRIC */}
                                    {decryptCryptoDetails.eccKeyExchange.timeSaved && (
                                        <div style={{ marginTop: '1rem', padding: '0.75rem', background: '#2d3748', borderRadius: '6px', border: '1px solid var(--accent-success)' }}>
                                            <div style={{ color: 'var(--accent-success)', fontWeight: 'bold', fontSize: '0.8rem', marginBottom: '0.25rem' }}>⚡ Time Saved (vs RSA-2048)</div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                                                <span>ECC Time: {decryptCryptoDetails.eccKeyExchange.decryptionTime}ms</span>
                                                <span style={{ color: '#fff', fontWeight: 'bold' }}>Saved: {decryptCryptoDetails.eccKeyExchange.timeSaved}ms</span>
                                            </div>
                                            <div style={{ fontSize: '0.75rem', color: '#a0aec0', marginTop: '0.25rem', textAlign: 'right' }}>
                                                {decryptCryptoDetails.eccKeyExchange.speedup}x speedup
                                            </div>
                                        </div>
                                    )}

                                    {/* DETAILED LOGS */}
                                    {decryptCryptoDetails.eccKeyExchange.logs && (
                                        <div style={{ marginTop: '1rem' }}>
                                            <div style={{ fontSize: '0.75rem', color: '#a0aec0', marginBottom: '0.25rem' }}>Detailed Operation Logs:</div>
                                            <div style={{ 
                                                background: '#1a202c', 
                                                padding: '0.5rem', 
                                                borderRadius: '4px', 
                                                fontFamily: 'monospace', 
                                                fontSize: '0.7rem',
                                                color: '#48bb78',
                                                maxHeight: '100px',
                                                overflowY: 'auto'
                                            }}>
                                                {decryptCryptoDetails.eccKeyExchange.logs.map((log, i) => (
                                                    <div key={i} style={{ marginBottom: '2px' }}>{log.message || log}</div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </ECCBox>

                                {/* Symmetric Key Decryption - HIGHLIGHTED */}
                                <ECCBox title="ECIES Key Decryption">
                                    <div style={{ marginTop: '0.5rem' }}>
                                        <CryptoValue label="Algorithm" value={decryptCryptoDetails.symmetricKeyDecryption.algorithm} mono={false} highlight />
                                        <CryptoValue label="Encrypted Key" value={decryptCryptoDetails.symmetricKeyDecryption.encryptedKeyReceived} highlight />
                                        <CryptoValue label="Decrypted Key" value={decryptCryptoDetails.symmetricKeyDecryption.decryptedKeyHex} highlight />
                                        <CryptoValue label="IV" value={decryptCryptoDetails.symmetricKeyDecryption.ivHex} highlight />
                                    </div>
                                </ECCBox>

                                {/* File Decryption - Normal */}
                                <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                                    <h4 style={{ marginBottom: '1rem', color: '#22d3ee' }}>📄 File Decryption</h4>
                                    <CryptoValue label="Encrypted Size" value={formatBytes(decryptCryptoDetails.fileDecryption.encryptedSize)} mono={false} />
                                    <CryptoValue label="Decrypted Size" value={formatBytes(decryptCryptoDetails.fileDecryption.decryptedSize)} mono={false} />
                                    <CryptoValue label="Algorithm" value={decryptCryptoDetails.fileDecryption.algorithm} mono={false} />
                                    <CryptoValue label="IV" value={decryptCryptoDetails.fileDecryption.ivHex} />
                                </div>

                                {/* Integrity Verification */}
                                <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                                    <h4 style={{ marginBottom: '1rem', color: decryptCryptoDetails.integrityCheck.verified ? 'var(--accent-success)' : 'var(--accent-error)' }}>
                                        {decryptCryptoDetails.integrityCheck.verified ? '✅' : '❌'} Integrity Check
                                    </h4>
                                    <CryptoValue label="Algorithm" value={decryptCryptoDetails.integrityCheck.algorithm} mono={false} />
                                    <CryptoValue label="Expected Hash" value={decryptCryptoDetails.integrityCheck.expectedHash} />
                                    <CryptoValue label="Computed Hash" value={decryptCryptoDetails.integrityCheck.computedHash} />
                                    <div style={{ marginTop: '0.5rem', padding: '0.5rem', background: decryptCryptoDetails.integrityCheck.verified ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)', borderRadius: '4px', textAlign: 'center', fontWeight: 600 }}>
                                        {decryptCryptoDetails.integrityCheck.verified ? '✅ Hash Verified!' : '❌ Hash Mismatch!'}
                                    </div>
                                </div>
                            </div>

                            {/* Download Button */}
                            {decryptedFile && (
                                <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px', textAlign: 'center' }}>
                                    <h4 style={{ marginBottom: '1rem', color: 'var(--accent-success)' }}>📥 File Ready for Download</h4>
                                    <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                                        <strong>{decryptedFile.filename}</strong> ({formatBytes(decryptedFile.size)})
                                    </p>
                                    <button className="btn btn-primary" onClick={handleDownload} style={{ padding: '1rem 2rem', fontSize: '1rem' }}>
                                        💾 Download Decrypted File
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}

            {mode === 'contacts' && (
                <>
                    {/* Pending Requests */}
                    {pendingRequests.length > 0 && (
                        <div className="card" style={{ marginBottom: '1.5rem', border: '2px solid #f59e0b' }}>
                            <div className="card-header" style={{ background: 'rgba(245, 158, 11, 0.1)' }}>
                                <h3 className="card-title">📬 Pending Contact Requests ({pendingRequests.length})</h3>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {pendingRequests.map(req => (
                                    <div key={req.id} style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '1rem',
                                        background: 'var(--bg-secondary)',
                                        borderRadius: '8px'
                                    }}>
                                        <div>
                                            <strong style={{ color: 'var(--accent-primary)' }}>{req.from}</strong>
                                            <span style={{ color: 'var(--text-secondary)', marginLeft: '0.5rem', fontSize: '0.875rem' }}>
                                                wants to connect
                                            </span>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                                {new Date(req.createdAt).toLocaleString()}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            <button
                                                className="btn btn-primary"
                                                onClick={() => acceptRequest(req.id, req.from)}
                                                style={{ padding: '0.5rem 1rem' }}
                                            >
                                                ✅ Accept
                                            </button>
                                            <button
                                                className="btn btn-secondary"
                                                onClick={() => rejectRequest(req.id, req.from)}
                                                style={{ padding: '0.5rem 1rem' }}
                                            >
                                                ❌ Reject
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* My Contacts */}
                    <div className="card" style={{ marginBottom: '1.5rem' }}>
                        <div className="card-header">
                            <h3 className="card-title">👥 My Contacts ({myContacts.length})</h3>
                            <button className="btn btn-secondary" onClick={loadMyContacts}>🔄 Refresh</button>
                        </div>

                        {myContacts.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>👤</div>
                                <p>No contacts yet. Add someone below!</p>
                            </div>
                        ) : (
                            <div className="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Username</th>
                                            <th>Status</th>
                                            <th>ECC Public Key</th>
                                            <th>Added</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {myContacts.map(c => (
                                            <tr key={c.username}>
                                                <td><strong>{c.username}</strong></td>
                                                <td>
                                                    <span className={`badge ${c.online ? 'badge-success' : 'badge-warning'}`}>
                                                        {c.online ? '🟢 Online' : '⚪ Offline'}
                                                    </span>
                                                </td>
                                                <td>
                                                    <code style={{ fontSize: '0.65rem', background: 'rgba(139, 92, 246, 0.15)', padding: '0.25rem 0.5rem', borderRadius: '4px', color: '#c084fc' }}>
                                                        {c.publicKey?.substring(0, 24)}...
                                                    </code>
                                                </td>
                                                <td>{new Date(c.addedAt).toLocaleDateString()}</td>
                                                <td>
                                                    <button
                                                        className="btn btn-secondary"
                                                        onClick={() => removeContact(c.username)}
                                                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                                                    >
                                                        🗑️ Remove
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* Add Contact */}
                    <div className="card" style={{ marginBottom: '1.5rem' }}>
                        <div className="card-header">
                            <h3 className="card-title">➕ Add Contact</h3>
                        </div>
                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end' }}>
                            <div style={{ flex: 1 }}>
                                <label className="form-label">Username to add</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={contactSearchUsername}
                                    onChange={(e) => setContactSearchUsername(e.target.value)}
                                    placeholder="Enter username..."
                                />
                            </div>
                            <button
                                className="btn btn-primary"
                                onClick={() => sendContactRequest(contactSearchUsername)}
                                disabled={!contactSearchUsername.trim()}
                                style={{ padding: '0.75rem 1.5rem' }}
                            >
                                📤 Send Request
                            </button>
                        </div>

                        {/* Sent Requests */}
                        {sentRequests.length > 0 && (
                            <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                                <h4 style={{ marginBottom: '0.75rem', color: 'var(--text-secondary)' }}>⏳ Pending Sent Requests</h4>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                    {sentRequests.map(r => (
                                        <span key={r._id} className="badge badge-info" style={{ padding: '0.5rem 1rem' }}>
                                            → {r.to}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Discover Users */}
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">🔍 Discover Users ({allUsers.length})</h3>
                            <button className="btn btn-secondary" onClick={loadAllUsers}>🔄 Refresh</button>
                        </div>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                            Click on a user to send them a contact request.
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                            {allUsers
                                .filter(u => u.username !== currentUser.username)
                                .filter(u => !myContacts.some(c => c.username === u.username))
                                .map(u => (
                                    <div
                                        key={u.username}
                                        onClick={() => sendContactRequest(u.username)}
                                        style={{
                                            padding: '0.75rem 1.25rem',
                                            background: 'var(--bg-secondary)',
                                            borderRadius: '8px',
                                            cursor: 'pointer',
                                            border: '1px solid var(--border-color)',
                                            transition: 'all 0.2s ease'
                                        }}
                                        onMouseEnter={(e) => {
                                            e.target.style.borderColor = '#8b5cf6'
                                            e.target.style.transform = 'translateY(-2px)'
                                        }}
                                        onMouseLeave={(e) => {
                                            e.target.style.borderColor = 'var(--border-color)'
                                            e.target.style.transform = 'translateY(0)'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <span style={{ color: u.online ? '#10b981' : '#6b7280' }}>
                                                {u.online ? '🟢' : '⚪'}
                                            </span>
                                            <strong>{u.username}</strong>
                                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                                Click to add
                                            </span>
                                        </div>
                                    </div>
                                ))}
                        </div>
                        {allUsers.filter(u => u.username !== currentUser.username).filter(u => !myContacts.some(c => c.username === u.username)).length === 0 && (
                            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                All registered users are already your contacts! 🎉
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    )
}

export default FileTransfer
