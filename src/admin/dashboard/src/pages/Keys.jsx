import { useState, useEffect } from 'react'

function Keys({ addFeedItem, onRefreshStats }) {
    const [keys, setKeys] = useState([])
    const [loading, setLoading] = useState(true)

    const API_BASE = '/api'

    useEffect(() => {
        loadKeys()
    }, [])

    const loadKeys = async () => {
        setLoading(true)
        try {
            const res = await fetch(`${API_BASE}/keys`)
            const data = await res.json()
            if (data.success && data.keys) {
                setKeys(data.keys)
            }
        } catch (e) {
            console.error('Failed to load keys:', e)
        }
        setLoading(false)
    }

    const generateKey = async () => {
        const name = prompt('Enter key name:')
        if (!name) return

        try {
            const res = await fetch(`${API_BASE}/keys/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name })
            })
            const data = await res.json()

            if (data.success) {
                addFeedItem('🔐', 'Key Generated', `${name} - ${new Date().toLocaleTimeString()}`, 'green')
                loadKeys()
                onRefreshStats()
                alert(`Key "${name}" generated successfully!`)
            } else {
                alert('Failed to generate key: ' + (data.error || 'Unknown error'))
            }
        } catch (e) {
            alert('Error: ' + e.message)
        }
    }

    return (
        <div>
            <h1 className="page-title">🔑 Key Management</h1>

            {/* Stats */}
            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-icon purple">🔐</div>
                    <div className="stat-value">{keys.length}</div>
                    <div className="stat-label">Total Keys</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon green">✅</div>
                    <div className="stat-value">secp256k1</div>
                    <div className="stat-label">ECC Curve</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon cyan">🔒</div>
                    <div className="stat-value">256-bit</div>
                    <div className="stat-label">Key Size</div>
                </div>
            </div>

            {/* Keys Table */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">📋 ECC Key Pairs</h3>
                    <button className="btn btn-primary" onClick={generateKey}>
                        ➕ Generate New Key
                    </button>
                </div>
                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Key ID</th>
                                <th>Curve</th>
                                <th>Public Key</th>
                                <th>Created</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        Loading keys...
                                    </td>
                                </tr>
                            ) : keys.length === 0 ? (
                                <tr>
                                    <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        No keys found. Generate a new key pair!
                                    </td>
                                </tr>
                            ) : (
                                keys.map((key, index) => (
                                    <tr key={index}>
                                        <td><strong>{key.name}</strong></td>
                                        <td>
                                            <code style={{ fontSize: '0.75rem' }}>
                                                {(key.keyId || 'N/A').substring(0, 8)}...
                                            </code>
                                        </td>
                                        <td>secp256k1</td>
                                        <td>
                                            <code style={{ fontSize: '0.75rem' }}>
                                                {(key.publicKey || 'N/A').substring(0, 16)}...
                                            </code>
                                        </td>
                                        <td>{key.createdAt ? new Date(key.createdAt).toLocaleString() : 'N/A'}</td>
                                        <td>
                                            <button
                                                className="btn btn-secondary"
                                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                                            >
                                                Export
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* CLI Commands */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">💻 CLI Commands</h3>
                </div>
                <div style={{ fontFamily: 'monospace', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Generate a new key pair</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js keygen --name "MyKey"</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># View all keys</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js keyinfo</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Export a public key</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js export-key --name "MyKey"</p>
                </div>
            </div>
        </div>
    )
}

export default Keys
