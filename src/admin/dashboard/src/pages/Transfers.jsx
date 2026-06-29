function Transfers() {
    return (
        <div>
            <h1 className="page-title">📤 File Transfers</h1>

            {/* Stats */}
            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-icon cyan">📤</div>
                    <div className="stat-value">0</div>
                    <div className="stat-label">Outgoing</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon green">📥</div>
                    <div className="stat-value">0</div>
                    <div className="stat-label">Incoming</div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon purple">🔒</div>
                    <div className="stat-value">Encrypted</div>
                    <div className="stat-label">Transfer Mode</div>
                </div>
            </div>

            {/* Transfer Lists */}
            <div className="grid-2">
                <div className="card">
                    <div className="card-header">
                        <h3 className="card-title">📤 Outgoing Transfers</h3>
                    </div>
                    <div style={{ minHeight: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <p style={{ color: 'var(--text-secondary)' }}>No outgoing transfers</p>
                    </div>
                </div>

                <div className="card">
                    <div className="card-header">
                        <h3 className="card-title">📥 Incoming Transfers</h3>
                    </div>
                    <div style={{ minHeight: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <p style={{ color: 'var(--text-secondary)' }}>No incoming transfers</p>
                    </div>
                </div>
            </div>

            {/* WebSocket Status */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">🌐 WebSocket Connection</h3>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div className="status-badge">
                        <span className="status-dot"></span>
                        Connected to ws://localhost:8081
                    </div>
                    <span style={{ color: 'var(--text-secondary)' }}>
                        Ready for real-time encrypted file transfers
                    </span>
                </div>
            </div>

            {/* CLI Commands */}
            <div className="card">
                <div className="card-header">
                    <h3 className="card-title">💻 CLI Commands</h3>
                </div>
                <div style={{ fontFamily: 'monospace', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Send an encrypted file</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js send myfile.enc --to ws://server:8081</p>
                    <br />
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}># Start a receiving server</p>
                    <p style={{ color: 'var(--accent-success)' }}>node src/cli/index.js receive --listen 8081</p>
                </div>
            </div>
        </div>
    )
}

export default Transfers
