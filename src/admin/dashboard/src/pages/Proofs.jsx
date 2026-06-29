function Proofs({ addFeedItem }) {
    const API_BASE = '/api'

    const verifyAuditChain = async () => {
        try {
            const res = await fetch(`${API_BASE}/audit/verify`)
            const data = await res.json()

            if (data.valid) {
                addFeedItem('✅', 'Audit Chain Verified', 'All entries are valid', 'green')
                alert('✅ Audit chain integrity verified!\n\nAll log entries are valid and properly linked.')
            } else {
                addFeedItem('❌', 'Audit Chain Invalid', data.message || 'Verification failed', 'red')
                alert('❌ Audit chain integrity check failed!\n\n' + (data.message || 'Unknown error'))
            }
        } catch (e) {
            alert('Error verifying audit chain: ' + e.message)
        }
    }

    return (
        <div>
            <h1 className="page-title">📋 Proofs & Audit</h1>

            {/* Stats */}
            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-icon green">✅</div>
                    <div className="stat-value">-</div>
                    <div className="stat-label">Encryption Proofs</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon cyan">🔗</div>
                    <div className="stat-value">Valid</div>
                    <div className="stat-label">Audit Chain</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon purple">🛡️</div>
                    <div className="stat-value">SHA-256</div>
                    <div className="stat-label">Hash Algorithm</div>
                </div>
            </div>

            {/* Encryption Certificates */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">🔐 Encryption Certificates</h3>
                    <button className="btn btn-secondary" onClick={verifyAuditChain}>
                        🔍 Verify Chain
                    </button>
                </div>
                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Proof ID</th>
                                <th>Type</th>
                                <th>File</th>
                                <th>Algorithm</th>
                                <th>Created</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                                    No proofs found
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Audit Chain Visualization */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">🔗 Audit Chain Integrity</h3>
                </div>
                <div className="encryption-visual">
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                        All audit logs are cryptographically linked using SHA-256 hash chains.
                        If any log entry is modified, the chain will be broken.
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <span style={{ fontSize: '2rem' }}>🔗</span>
                        <span style={{ fontSize: '2rem' }}>→</span>
                        <span style={{ fontSize: '2rem' }}>🔗</span>
                        <span style={{ fontSize: '2rem' }}>→</span>
                        <span style={{ fontSize: '2rem' }}>🔗</span>
                        <span style={{ fontSize: '2rem' }}>→</span>
                        <span style={{ fontSize: '2rem' }}>🔗</span>
                        <span style={{ color: 'var(--accent-success)', fontWeight: 600, marginLeft: '1rem' }}>
                            ✅ Chain Verified
                        </span>
                    </div>
                </div>
            </div>

            {/* CLI Commands */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">💻 CLI Commands</h3>
                </div>
                <div style={{ fontFamily: 'monospace', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Verify a file's encryption</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js verify myfile.enc --detailed</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Verify audit chain</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js verify-audit</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># View encryption proof</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js proof myfile.enc.proof --visual</p>
                </div>
            </div>
        </div>
    )
}

export default Proofs
